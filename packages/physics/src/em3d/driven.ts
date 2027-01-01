// SPDX-License-Identifier: GPL-3.0-or-later
// `emw` with a frequency study: driven electromagnetic waves in 3D. Reads the model, sets up ports (ports.ts), sheets,
// matched layers and the plane wave (open.ts), solves every frequency (solver.ts) and returns fields, S parameters, a
// power budget and the far field. Time convention exp(+j omega t), peak amplitudes.

import { endDirect, freqSteps, tellDirect, tellStep } from '../common/step-results.ts';
import type { FieldData, Mesh, RunContext, Solution, Spec, StudyNode } from '@amp/spec/types';
import { FRESH } from '@amp/spec/fresh';
import { nCells, facetsOn, selectEntities } from '../common/mesh.ts';
import { physicsNode, optionalCellProp, bcsOf, q, qVec, specReadiness, type BcLike } from '../common/ctx.ts';
import { StageTimer, makeSolution, attachMesh, checkAbort } from '../common/solution.ts';
import { EPS0, MU0 } from '../electrostatics/index.ts';
import { media, type Media } from '../wave2d/media.ts';
import { mediaGroups, nodalFields } from './index.ts';
import { C0, inCellOrder } from './base.ts';
import { cellForm, energyFields, energyOf, magnetic, magneticFields, norm3, permittivityFields, volumes } from './fields.ts';
import { cabs, cadd, cdiv, cmul, cscale, csqrtOut, type Cx } from './elements.ts';
import { COMBINED_RESIDUAL, ReducedSweep, type SweepFrame } from './reduced.ts';
import type { SweepStore } from './keep.ts';
import { solveOrder } from './reuse.ts';
import { KEPT_FIELDS } from './start.ts';
import { evenSteps, FIELD_MEMORY, neededSteps } from './kept-steps.ts';
import { DIRECT_REFUSE, DIRECT_WARN, DrivenSolver, LowRank, axpy, cvec, dotT, type CVec, type Layer, type Sheet } from './solver.ts';
import { coaxialPort, lumpedPort, numericPort, portFrame, portMedium, propagating, rectangularPort, toReference, type LinePath, type PortModel } from './ports.ts';
import { heightJumps, openEdges, portInLayer, portsInLayer } from './layer-ports.ts';
import { endsInLayer, FarField, incident, layerGeometry, layerTensors, oneCellThick, pattern, planeWaveSource, tooLarge, transition, type Band, type LayerGeometry, type LayerSpec, type Mirror, type PlaneWaveSource } from './open.ts';

export const DRIVEN_BC_TYPES = ['pec', 'pmc', 'impedance', 'port', 'scattering', 'pml', 'plane-wave'] as const;
export const DRIVEN_NORMALIZATION = 'peak amplitudes, time convention exp(+j omega t) (instantaneous field = Re(E exp(j omega t))); an excited port sends its power (default 1 W) into the model, a plane wave has its stated amplitude';

type PortSettings = { mode?: 'rectangular' | 'coaxial' | 'numeric' | 'lumped'; nModes?: number; excite?: boolean; excitedMode?: number; power?: unknown; phase?: unknown; shift?: unknown; neff?: number; direction?: 'x' | 'y' | 'z' | 'radial'; outline?: unknown[]; gaps?: 1 | 2; Z0?: unknown; voltagePath?: unknown };
const ps = (b: BcLike): PortSettings => (b.settings ?? {}) as PortSettings;

/** Reasons why a model cannot be solved in a frequency study, as sentences. */
export function drivenReadiness(spec: Spec, physicsId: string): string[] {
  const out: string[] = [], p = physicsNode(spec, physicsId), bcs = (p.bcs ?? []) as BcLike[];
  if ((spec.geometry as { dim?: number } | undefined)?.dim !== 3) out.push('emw needs a 3D geometry');
  for (const b of bcs) if (!(DRIVEN_BC_TYPES as readonly string[]).includes(b.type)) out.push(`condition '${b.id}': type '${b.type}' is not supported by the frequency study of emw (${DRIVEN_BC_TYPES.join(', ')})`);
  const waves = bcs.filter((b) => b.type === 'plane-wave'), ports = bcs.filter((b) => b.type === 'port');
  if (!waves.length && !ports.length) out.push(`'${physicsId}' has no source: a frequency study needs a port or a plane wave`);
  if (waves.length > 1) out.push('at most one plane-wave condition');
  if (waves.length && ports.length) out.push('a plane wave and ports in one physics are not supported');
  if (waves.length && !bcs.some((b) => b.type === 'pml' || b.type === 'scattering')) out.push('a plane wave needs an open boundary around the scatterer (condition pml or scattering)');
  for (const b of ports) {
    const s = ps(b);
    if (s.mode === 'lumped' && s.Z0 === undefined) out.push(`port '${b.id}': a lumped port needs its reference impedance Z0`);
    if (s.mode === 'lumped' && s.direction === undefined) out.push(`port '${b.id}': a lumped port needs the direction of its voltage (x, y, z or radial)`);
    if (s.outline !== undefined && (s.mode !== 'lumped' || s.direction === 'radial')) out.push(`port '${b.id}': an outline belongs to a lumped port with its voltage along x, y or z`);
    if (s.gaps !== undefined && s.mode !== 'lumped') out.push(`port '${b.id}': gaps belongs to a lumped port`);
    if (s.gaps === 2 && (s.direction === 'radial' || s.outline !== undefined)) out.push(`port '${b.id}': gaps: 2 needs a voltage along x, y or z and the whole faces of both gaps`);
    if (s.mode !== 'lumped' && s.direction !== undefined) out.push(`port '${b.id}': direction belongs to a lumped port`);
    if ((s.mode ?? 'rectangular') === 'rectangular' && s.Z0 !== undefined) out.push(`port '${b.id}': a rectangular guide has no line impedance; Z0 belongs to a coaxial, numeric or lumped port`);
    if (s.voltagePath !== undefined && s.mode !== 'numeric') out.push(`port '${b.id}': voltagePath belongs to a numeric port`);
    if (s.mode === 'lumped' && (s.nModes !== undefined || s.shift !== undefined)) out.push(`port '${b.id}': nModes and shift do not apply to a lumped port`);
    if (s.mode === 'coaxial' && (s.nModes ?? 1) > 1) out.push(`port '${b.id}': a coaxial port has the TEM mode only; use mode: numeric for more`);
    if ((s.excitedMode ?? 0) >= (s.nModes ?? 1)) out.push(`port '${b.id}': excitedMode ${s.excitedMode} is not among its ${s.nModes ?? 1} mode(s) (counted from 0)`);
    if (s.neff !== undefined && s.mode !== 'numeric') out.push(`port '${b.id}': neff belongs to a numeric port`);
  }
  if (bcs.filter((b) => b.type === 'pml').length > 1) out.push('put all domains of the matched layer in one pml condition');
  for (const b of waves) try { waveVectors(spec, b); } catch (e) { out.push((e as Error).message); }
  if (!out.length) out.push(...portsInLayer(spec, bcs));
  if ((p.settings as { sweep?: string } | undefined)?.sweep === 'reduced') for (const b of bcs) if (b.type === 'pml' || b.type === 'plane-wave' || (b.type === 'port' && ps(b).mode !== 'lumped')) out.push(`emw: sweep: reduced works with lumped ports, walls and scattering faces; '${b.id}' is ${b.type === 'pml' ? 'a matched layer' : b.type === 'port' ? 'a port with modes' : 'a plane wave'}. Use sweep: each`);
  out.push(...specReadiness(spec, physicsId, { props: [] }));
  return out;
}

const voltagePath = (v: number[]): LinePath => ({ from: v.slice(0, 3), to: v.slice(3) });

/** Frequencies of the study, Hz. */
function frequencies(spec: Spec, study: StudyNode): number[] {
  const s = (study.settings ?? {}) as { values?: unknown[]; wavelengths?: unknown[] };
  const f = s.values ? s.values.map((v, i) => q(spec, v, `study ${study.id} values[${i}]`)) : (s.wavelengths ?? []).map((v, i) => C0 / q(spec, v, `study ${study.id} wavelengths[${i}]`));
  if (!f.length || f.some((x) => !(x > 0))) throw new Error(`frequency study '${study.id}' needs values (Hz) or wavelengths (m) above zero`);
  return f;
}

/** A flat boundary normal to a coordinate axis, or null. */
function flatPlane(s: DrivenSolver, facets: readonly number[]): { axis: 0 | 1 | 2; at: number } | null {
  const nd = s.mesh.nodes, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const f of facets) for (const v of s.faces.vertices(f)) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d]!, nd[3 * v + d]!); hi[d] = Math.max(hi[d]!, nd[3 * v + d]!); }
  const ext = hi.map((x, d) => x - lo[d]!), span = Math.max(...ext), axis = ext.findIndex((x) => x <= 1e-9 * span);
  return axis < 0 ? null : { ...FRESH, axis: axis as 0 | 1 | 2, at: lo[axis]! };
}

/** Up to this many frequencies each one is solved, also with sweep: reduced. */
const REDUCED_FROM = 4;

interface OpenRegion { band: Band | null; why: string; cell: number; mirrors: Mirror[]; grounds: number; symmetric: number }

export async function solveDriven(ctx: RunContext): Promise<Solution & { notes?: string[]; normalization?: string; wave3d: unknown }> {
  const timer = new StageTimer(), { spec, mesh } = ctx, notes: string[] = [];
  const note = (t: string): void => { if (!notes.includes(t)) notes.push(t); };
  const why = drivenReadiness(spec, ctx.physicsId);
  if (why.length) throw new Error(why.join('; '));
  const phys = physicsNode(spec, ctx.physicsId), set = (phys.settings ?? {}) as { order?: 1 | 2; farField?: boolean; solver?: 'auto' | 'direct' | 'iterative'; sweep?: 'each' | 'reduced'; sweepTolerance?: number; sweepFields?: boolean }, order = set.order ?? 2;
  const freqs = frequencies(spec, ctx.study), multi = freqs.length > 1, bcs = bcsOf(spec, ctx.physicsId), nc = nCells(mesh);
  const atLambda = (ctx as RunContext & { materialsAt?: (lambda: number, notes?: string[]) => RunContext['materials'] }).materialsAt;
  const mediaAt = (f: number): Media => {
    const own: string[] = [], c = multi && atLambda ? { ...ctx, materials: atLambda(C0 / f, own) } : ctx, m = media(c, 'emw', { wavelength: !multi || !!atLambda });
    const sig = optionalCellProp(c, 'sigma', m.mask);
    for (let t = 0; t < nc; t++) if (m.mask[t] && Number.isFinite(sig[t]!)) m.epsIm[t]! -= sig[t]! / (2 * Math.PI * f * EPS0);
    for (const n of [...own, ...m.notes]) note(n.replaceAll('emw-2d', 'emw'));
    return m;
  };
  const md0 = mediaAt(freqs[0]!), mask = md0.mask;

  timer.start('assemble');
  const facetsOf = (b: BcLike): number[] => facetsOn(mesh, b.select), of = (type: string): BcLike[] => bcs.filter((b) => b.type === type);
  // cells of the matched layer
  const layerCell = new Uint8Array(nc), pmls = of('pml');
  if (pmls.length > 1) throw new Error('emw: put all domains of the matched layer in one pml condition');
  if (pmls[0]) { const doms = new Set(selectEntities(mesh.entities, 'domains', pmls[0].select)); for (let t = 0; t < nc; t++) if (mask[t] && doms.has(mesh.cells.domain[t]!)) layerCell[t] = 1; }
  const store = (ctx as RunContext & { store?: SweepStore }).store, top = Math.max(store?.top ?? 0, ...freqs);
  const waves = Float64Array.from(md0.epsRe, (e, t) => ((2 * Math.PI * top) / C0) * Math.sqrt(cabs([e, md0.epsIm[t]!]) * md0.mu[t]!));
  const conductors = of('pec').flatMap(facetsOf), newSolver = (): DrivenSolver => new DrivenSolver(mesh, order, mask, conductors, set.solver ?? 'auto', layerCell, waves, ctx.memory);
  const s = store?.solverOf(mesh, { physics: phys, order, solver: set.solver ?? 'auto', mask, conductors, layer: layerCell }, waves, newSolver, ctx.memory) ?? newSolver(), held = !!store?.holds(s);
  const leaner = s.fit(ctx.memory, multi || held);
  if (leaner) note(leaner);
  if (held) {
    // the other waves of this study come to stand beside it: known now, so that not too many points are started at once
    const waiting = Math.max(0, ctx.study.physics.filter((id) => spec.physics?.some((p) => p.id === id && p.type === 'emw')).length - store!.size);
    ctx.progress?.('memory', 0, undefined, { ...FRESH, bytes: Math.min(s.footprint() + waiting * s.held, Math.max(s.footprint(), (ctx.memory?.limit ?? Infinity) - (ctx.memory?.used ?? 0))) });
  }
  timer.stop('assemble');
  const { hm } = s;
  // condition of every facet, for what is left without one
  const owner = new Map<number, string>();
  for (const b of bcs) if (b.type !== 'pml' && b.type !== 'plane-wave') for (const f of facetsOf(b)) {
    const had = owner.get(f);
    if (had) throw new Error(`conditions '${had}' and '${b.id}' hold the same face; give each face one condition`);
    owner.set(f, b.id);
  }
  const sheetBcs = [...of('impedance'), ...of('scattering')];
  for (const b of sheetBcs) for (const f of facetsOf(b)) if (s.faces.cellsOf(f, mask).length !== 1) throw new Error(`condition '${b.id}': ${b.type} acts on the outer surface of the solved domains; this selection has faces ${s.faces.cellsOf(f, mask).length ? 'inside them (for a metal, leave its domain out of the physics)' : 'away from them'}`);
  const wallEdge = new Uint8Array(hm.nEdges); wallEdge.set(s.fixedEdge);
  for (const b of of('impedance')) for (const f of facetsOf(b)) { const v = s.faces.vertices(f); for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) wallEdge[hm.edgeIndex(v[i], v[j])!] = 1; }
  const wall = (e: number): boolean => wallEdge[e] === 1;

  // normals of the stated magnetic walls at their edges
  const magnetic = new Map<number, number[][]>();
  for (const b of of('pmc')) for (const f of facetsOf(b)) { const v = s.faces.vertices(f), n = Array.from(s.faces.at(f).n.subarray(0, 3)); for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) { const e = hm.edgeIndex(v[i], v[j])!, h = magnetic.get(e); if (h) h.push(n); else magnetic.set(e, [n]); } }

  for (const j of heightJumps(spec, mesh, mask, (t, u) => md0.epsRe[t] === md0.epsRe[u] && md0.epsIm[t] === md0.epsIm[u] && md0.mu[t] === md0.mu[u]))
    note(`warning: the cells of layer '${j.thick}' are ${(j.hThick / j.hThin).toPrecision(2)} times as high as those of layer '${j.thin}' beside it (${(j.hThick * 1e3).toPrecision(2)} and ${(j.hThin * 1e3).toPrecision(2)} mm) in the same material; such a jump can change S by a few hundredths. Let the heights grow in steps of about 3: split '${j.thick}' into layers of rising thickness, or give it more cells`);

  // matched layer
  let layerSpec: LayerSpec | null = null, layerGeo: LayerGeometry | null = null;
  if (pmls[0]) {
    const b = pmls[0], x = (b.settings ?? {}) as { R0?: unknown; order?: number; shape?: 'box' | 'cylinder' | 'sphere'; center?: unknown };
    layerSpec = { ...FRESH, cell: layerCell, shape: x.shape ?? 'box', center: (x.center !== undefined ? qVec(spec, x.center, `${b.id}.center`) : [0, 0, 0]) as [number, number, number], R0: x.R0 !== undefined ? q(spec, x.R0, `${b.id}.R0`) : 1e-6, order: x.order ?? 2 };
    layerGeo = layerGeometry(mesh, s, layerSpec);
    const cut = endsInLayer(mesh, s, layerSpec, layerGeo, (t, u) => md0.epsRe[t] === md0.epsRe[u] && md0.epsIm[t] === md0.epsIm[u] && md0.mu[t] === md0.mu[u]);
    if (cut.length) note(`warning: ${cut.map((d) => `'${d}'`).join(', ')} ${cut.length > 1 ? 'go' : 'goes'} on from the model into the matched layer '${b.id}' but ${cut.length > 1 ? 'end' : 'ends'} inside it; a wave guided there comes back from the end. Let the material run to the outer side of the layer`);
    if (oneCellThick(mesh, s, layerSpec, layerGeo)) note(`warning: the matched layer '${b.id}' is only one cell thick in places; the wave that comes back changes S by up to about 0.1 (0.01 with two cells, measured in a guide) and the radiated power by several percent. Use at least two cells across it (more cells through its layers, smaller elements, or a thicker layer)`);
  }
  for (const b of of('port')) if (pmls[0] && facetsOf(b).some((f) => s.faces.cellsOf(f, mask).some((t) => layerCell[t]))) throw new Error(portInLayer(b.id, pmls[0].id));
  const waveBc = of('plane-wave')[0];
  const region = openRegion(s, md0, bcs, layerCell, facetsOf, owner);
  if (waveBc) {
    if (!region.band) throw new Error(`plane wave '${waveBc.id}': ${region.why}`);
    const doms = new Set(selectEntities(mesh.entities, 'domains', waveBc.select));
    if (!doms.has(mesh.cells.domain[region.cell]!)) throw new Error(`plane wave '${waveBc.id}': its selection must be the background domains around the scatterer; the medium at the open boundary is in '${mesh.entities.domains[mesh.cells.domain[region.cell]!]!.id}'`);
  }

  const scalars: Solution['scalars'] = {}, extra: Array<Record<string, unknown>> = [], fieldsAt: FieldData[][] = freqs.map(() => []), scalarsAt: Array<Solution['scalars']> = freqs.map(() => ({ ...FRESH }));
  if (multi || held) s.sweep();
  const ports = of('port');
  const steps = freqSteps(freqs);
  let residual = 0, iterations = 0, goneBefore = 0;
  /** media, ports, sheets and layer at frequency fi */
  const frameAt = (fi: number) => {
    const f = freqs[fi]!, omega = 2 * Math.PI * f, k0 = omega / C0, wmu = omega * MU0;
    const md = fi ? mediaAt(f) : md0;
    checkCells(s, md, layerCell, omega, k0, order, note);
    timer.start('ports');
    const models: PortModel[] = ports.map((b): PortModel => {
      const x = ps(b), fc = facetsOf(b), mode = x.mode ?? 'rectangular';
      if (mode === 'lumped') return lumpedPort(s, b.id, fc, x.direction === 'radial' ? 'radial' : [0, 1, 2].map((d) => (d === 'xyz'.indexOf(x.direction!) ? 1 : 0)), q(spec, x.Z0, `${b.id}.Z0`), wmu, wall, x.outline?.map((p, i) => qVec(spec, p, `${b.id}.outline[${i}]`)), x.gaps ?? 1);
      const F = portFrame(s, b.id, fc);
      if (mode === 'numeric') return numericPort(s, b.id, F, md, k0, wmu, x.nModes ?? 1, wall, x.neff, ctx.signal, x.voltagePath !== undefined ? voltagePath(qVec(spec, x.voltagePath, `${b.id}.voltagePath`)) : undefined, openEdges(s, fc, wall, magnetic), pmls[0]?.id);
      const m = portMedium(s, b.id, fc, md, mode);
      return mode === 'coaxial' ? coaxialPort(s, b.id, F, m, k0, wmu, wall) : rectangularPort(s, b.id, F, m, k0, wmu, x.nModes ?? 1, wall);
    });
    for (const m of models) m.notes.forEach(note);
    timer.stop('ports');
    const sheets: Array<{ kind: 'wall' | 'open' | 'port'; sheet: Sheet }> = sheetBcs.map((b) => ({ kind: b.type === 'impedance' ? 'wall' : 'open', sheet: { facets: facetsOf(b), gamma: sheetGamma(spec, b, s, md, k0, omega, wmu, note) } }));
    for (const m of models) sheets.push({ kind: 'port', sheet: m.sheet });
    const layer: Layer | null = layerSpec && layerGeo ? layerTensors(layerSpec, layerGeo, layerWavenumber(md, layerCell, mask, k0)) : null;
    // modal terms of all ports, block diagonal
    const V = models.flatMap((m) => m.V), base: number[] = []; let at = 0;
    for (const m of models) { base.push(at); at += m.V.length; }
    const K: Cx[][] = V.map(() => V.map(() => [0, 0] as Cx));
    models.forEach((m, p) => m.K.forEach((row, i) => row.forEach((v, j) => { K[base[p]! + i]![base[p]! + j] = v; })));
    const chans = models.flatMap((m, p) => m.channels.map((c, k) => ({ port: p, mode: k, c, at: base[p]! + c.col })));
    return { ...FRESH, f, omega, k0, wmu, md, models, sheets, layer, V, K, base, chans };
  };
  type Frame = ReturnType<typeof frameAt>;
  /** assemble and factor at one frequency; the solver of its sources */
  const full1 = (fr: Frame, last = false): LowRank => { matrix(fr, last); return solverOf(fr); };
  const matrix = (fr: Frame, last = false): void => timer.time('assemble', () => s.assemble(fr.k0, fr.md, fr.sheets.map((x) => x.sheet), fr.layer, last));
  const solverOf = (fr: Frame): LowRank => {
    checkAbort(ctx.signal);
    timer.time('factor', () => s.factor(fr.k0, fr.chans.length)); if (s.solves) s.solves.late = 0;
    pivots(fr);
    return new LowRank(s, fr.V, fr.K);
  };
  const pivots = (fr: Frame): void => { if (s.direct && s.nPerturbed) note(`f = ${fr.f} Hz: ${s.nPerturbed} pivots were changed in the factor; the solution was refined against the unchanged matrix`); };
  /** a factor made while the solves ran counts as one */
  const factorTime = (): void => { const ms = s.solves?.late ?? 0; if (!ms) return; s.solves!.late = 0; timer.add('factor', ms); timer.add('solve', -ms); };
  /** S at the reference planes and what follows from it, as values of one frequency; `S`: at the ports */
  const putS = (chans: Frame['chans'], models: PortModel[], S: Cx[][], put: (name: string, value: number, unit: string) => void): Cx[][] => {
    // reference planes: shift > 0 moves the plane of a port into the model
    const turn = chans.map(({ port, c }): Cx => { const d = ps(ports[port]!).shift; if (d === undefined || !c.beta) return [1, 0]; const L = q(spec, d, `${ports[port]!.id}.shift`), e = Math.exp(-c.beta[1] * L); return [e * Math.cos(c.beta[0] * L), e * Math.sin(c.beta[0] * L)]; });
    const name = (i: number, j: number): string => { const a = chans[i]!, b = chans[j]!; return `S${a.port + 1}${b.port + 1}${a.mode || b.mode ? `_${a.mode}${b.mode}` : ''}`; };
    const ref = S.map((row, i) => row.map((v, j) => cmul(v, cmul(turn[i]!, turn[j]!))));
    // stated impedances of line ports: S at the reference planes from the waves of the lines
    const zr = chans.map(({ port, mode, c }) => { const b = ports[port]!; if (!c.beta || mode || ps(b).Z0 === undefined) return null; if (!c.Zc) throw new Error(`port '${b.id}': Z0 needs a mode with a voltage between two conductors of its section; this one has none`); return { Zc: c.Zc, Zr: q(spec, ps(b).Z0, `${b.id}.Z0`) }; });
    const said = zr.some((z) => z) ? toReference(ref, zr) : ref;
    zr.forEach((z, i) => { if (z) put(`Z0_${chans[i]!.port + 1}`, z.Zr, 'ohm'); });
    said.forEach((row, i) => row.forEach((v, j) => { const n = name(i, j); put(`${n}_re`, v[0], '1'); put(`${n}_im`, v[1], '1'); put(`${n}_abs`, cabs(v), '1'); put(`${n}_dB`, 20 * Math.log10(cabs(v)), 'dB'); put(`${n}_phase`, Math.atan2(v[1], v[0]), 'rad'); }));
    models.forEach((m, p) => { if (m.channels[0]!.beta) return; const i = chans.findIndex((c) => c.port === p), Z = cscale(cdiv(cadd([1, 0], S[i]![i]!), [1 - S[i]![i]![0], -S[i]![i]![1]]), m.Z0!); put(`Zin_${p + 1}_re`, Z[0], 'ohm'); put(`Zin_${p + 1}_im`, Z[1], 'ohm'); });
    return said;
  };
  // sweep from a few full solutions (reduced.ts)
  let sweep: ReducedSweep | null = null; const frames: Array<SweepFrame & { fr: Frame }> = [];
  if (set.sweep === 'reduced' && freqs.length > REDUCED_FROM) {
    if (freqs.some((f, i) => i > 0 && !(f > freqs[i - 1]!))) throw new Error('emw: sweep: reduced needs the frequencies in rising order');
    freqs.forEach((_, i) => {
      const fr = frameAt(i), one = frames[0]?.fr;
      // the port vectors are the same at every frequency: keep them once
      if (one) { fr.V = one.V; fr.models.forEach((m, p) => { m.V = one.models[p]!.V; }); }
      frames.push({ ...FRESH, fr, k0: fr.k0, md: fr.md, sheets: fr.sheets.map((x) => x.sheet), V: fr.V, read: fr.chans.map((c) => c.c.read), src: fr.chans.map((c) => c.c.src) });
    });
    let done = 0; const tol = set.sweepTolerance ?? 1e-4;
    const inFull = (i: number, low: () => LowRank): Array<{ x: CVec; p: Cx[] }> => {
      checkAbort(ctx.signal);
      const { fr } = frames[i]!;
      // the number of full solutions is not known before: about ten
      const of = Math.max(10, done + 2);
      ctx.progress?.('solve', done / of, `f = ${fr.f.toPrecision(6)} Hz, ${s.pat.n} unknowns, full solution ${++done} for a sweep of ${freqs.length} frequencies`, { of });
      const with1 = low(), cols = timer.time('solve', () => fr.chans.map((c) => with1.column(c.at))); factorTime();
      residual = Math.max(residual, s.residual); iterations = Math.max(iterations, s.iterations);
      if (!s.iterative) tellDirect(steps, i, s.residual, DIRECT_REFUSE);
      if (!s.iterative && s.residual > DIRECT_WARN) note(`warning: the direct solver left a relative residual of ${s.residual.toExponential(1)} at ${fr.f.toPrecision(6)} Hz; S and fields may be off by as much or more`);
      // S of a frequency solved in full is known now; its other values follow with all frequencies
      const one: Solution['scalars'] = {}, put = (name: string, value: number, unit: string): void => { one[`${name}_${i}`] = { value, unit }; };
      put('freq', fr.f, 'Hz');
      putS(fr.chans, fr.models, fr.chans.map((a, ci) => fr.chans.map((j, cj): Cx => { const b = cmul(cmul(a.c.read, cols[cj]!.p[a.at]!), j.c.src); return ci === cj ? [b[0] - 1, b[1]] : b; })), put);
      tellStep(ctx.progress, steps, i, one);
      return cols;
    };
    const r = sweep = ReducedSweep.build(s, frames, tol, (i) => inFull(i, () => full1(frames[i]!.fr)));
    // the search looks at S, whose error is the product of two field errors; powers and gain follow the field itself. So every
    // field that is combined is put into the equations of its frequency, and solved when it does not meet them
    let rough = 0;
    for (const i of solveOrder(freqs.length)) {
      if (r.solved.includes(i)) continue;
      checkAbort(ctx.signal);
      const { fr } = frames[i]!; matrix(fr);
      const rest = timer.time('solve', () => Math.max(...fr.chans.map((c, j) => s.residualOf(r.column(frames[i]!, j).x, fr.V[c.at]!, fr.V, fr.K))));
      if (rest <= COMBINED_RESIDUAL) { rough = Math.max(rough, rest); r.hold(frames[i]!); continue; }
      const xs = inFull(i, () => solverOf(fr)).map((z) => z.x); r.add(xs, fr.V); r.hold(frames[i]!, xs); r.solved.push(i);
    }
    const all = sweep.solved.length === freqs.length;
    note(`sweep: ${sweep.solved.length} of ${freqs.length} frequencies solved in full (${[...sweep.solved].sort((a, b) => a - b).map((i) => Number((freqs[i]! / 1e9).toPrecision(6))).join(', ')} GHz)${all ? '' : `; the others are combined from these fields and meet the equations of their own frequency to a relative residual of ${rough.toExponential(1)} or better`}`);
  }
  /** frequencies whose fields are kept; null: not limited */
  let kept: Set<number> | null = null;
  // solved in an order that puts every point between solved ones; told and returned by the place in the list
  const turns = sweep ? freqs.map((_, i) => i) : solveOrder(freqs.length), lastOne = turns.at(-1);
  for (const [done, fi] of turns.entries()) {
    checkAbort(ctx.signal);
    const sfx = multi ? `_${fi}` : '', own: Solution['scalars'] = scalarsAt[fi]!, put = (name: string, value: number, unit: string): void => { own[`${name}${sfx}`] = { value, unit }; };
    if (!sweep) ctx.progress?.('solve', done / freqs.length, `f = ${freqs[fi]!.toPrecision(6)} Hz, ${s.pat.n} unknowns${multi ? `, frequency ${done + 1} of ${freqs.length}` : ''}`, { of: freqs.length });
    const fr = sweep ? frames[fi]!.fr : frameAt(fi), { f, k0, wmu, md, models, sheets, layer, chans } = fr, low = sweep ? null : full1(fr, fi === lastOne && !held);
    timer.start('solve');
    const rec: Record<string, unknown> = { f };
    const x = cvec(s.pat.n), waves: Cx[] = chans.map(() => [0, 0]);
    let S: Cx[][] = [], wave: PlaneWaveSource | null = null;
    if (chans.length) {
      // drive of each channel: power wave a with |a|^2 = power
      const listed = ports.map((b, i) => ({ b, i })).filter(({ b }) => ps(b).excite === true), driven = listed.length ? listed : [{ b: ports[0]!, i: 0 }];
      for (const { b, i } of driven) {
        const c = chans.findIndex((z) => z.port === i && z.mode === (ps(b).excitedMode ?? 0));
        if (c < 0) throw new Error(`port '${b.id}': the mode to excite does not propagate at ${f.toPrecision(6)} Hz`);
        const A = Math.sqrt(ps(b).power !== undefined ? q(spec, ps(b).power, `${b.id}.power`) : 1), ph = ps(b).phase !== undefined ? q(spec, ps(b).phase, `${b.id}.phase`) : 0;
        waves[c] = [A * Math.cos(ph), A * Math.sin(ph)];
      }
      S = chans.map(() => []);
      chans.forEach((j, cj) => {
        const { x: col, p } = low ? low.column(j.at) : sweep!.column(frames[fi]!, cj);
        chans.forEach((i, ci) => { const b = cmul(cmul(i.c.read, p[i.at]!), j.c.src); S[ci]![cj] = ci === cj ? [b[0] - 1, b[1]] : b; });
        if (cabs(waves[cj]!) > 0) axpy(x, cmul(j.c.src, waves[cj]!), col);
      });
    } else if (waveBc) {
      wave = readWave(spec, waveBc, md, region, k0);
      const b = planeWaveSource(s, region.band!, wave, 1 / md.mu[region.cell]!); axpy(x, [1, 0], s.solve(b)); if (!s.iterative) s.check(x, b, [], []);
    }
    timer.stop('solve'); factorTime(); pivots(fr);
    if (!sweep && !s.iterative && s.residual > DIRECT_WARN) note(`warning: the direct solver left a relative residual of ${s.residual.toExponential(1)} at ${f.toPrecision(6)} Hz; S and fields may be off by as much or more`);
    residual = Math.max(residual, s.residual); iterations = Math.max(iterations, s.iterations);
    if (fi === lastOne && !held) { goneBefore = s.solves?.kept?.dropped ?? 0; s.release(); }

    timer.start('post');
    put('freq', f, 'Hz');
    const full = s.expand(x);
    models.forEach((m, p) => { m.channels.forEach((c, k) => { if (c.beta) { put(`beta_${p + 1}_${k}`, c.beta[0], '1/m'); put(`neff_${p + 1}_${k}`, c.beta[0] / k0, '1'); if (c.beta[1]) put(`alpha_${p + 1}_${k}`, -c.beta[1], '1/m'); } if (c.Zc) { put(`Zline_${p + 1}_${k}_re`, c.Zc[0], 'ohm'); put(`Zline_${p + 1}_${k}_im`, c.Zc[1], 'ohm'); } }); if (m.Z0 !== undefined) put(`Z0_${p + 1}`, m.Z0, 'ohm'); });
    let pIn = 0, pBack = 0;
    if (chans.length) {
      const out = chans.map((_, i) => chans.reduce((a: Cx, __, j) => cadd(a, cmul(S[i]![j]!, waves[j]!)), [0, 0]));
      waves.forEach((a) => { pIn += cabs(a) ** 2; }); out.forEach((b) => { pBack += cabs(b) ** 2; });
      const said = putS(chans, models, S, put);
      rec.S = { keys: chans.map((c) => ({ port: ports[c.port]!.id, mode: c.mode, label: c.c.label })), re: said.flat().map((v) => v[0]), im: said.flat().map((v) => v[1]) };
      put('P_in', pIn, 'W'); put('P_ports', pBack, 'W');
    }
    // power budget of the unknown: media and walls (their field is the total one), then what leaves through the open boundary
    const loss = s.cellPower(full, k0, wmu, md, layer, (t) => !layerCell[t]), walls = sheets.filter((z) => z.kind === 'wall').reduce((a, z) => a + s.sheetPower(full, wmu, z.sheet), 0);
    const open = sheets.filter((z) => z.kind === 'open').reduce((a, z) => a + s.sheetPower(full, wmu, z.sheet), 0) + (layer ? s.cellPower(full, k0, wmu, md, layer, (t) => layerCell[t] === 1) : 0);
    // each port: what goes out through its faces apart from the reported waves. It is the power that the sheet of a lumped
    // port loses to the uneven part of the field, or that leaves a wave port in modes that are not reported.
    let rest = 0;
    models.forEach((m, p) => {
      const conj: CVec = { re: x.re, im: x.im.map((v) => -v) }, a = m.V.map((v) => dotT(v, x)), b = m.V.map((v) => dotT(v, conj));
      let q = 2 * wmu * s.sheetPower(full, wmu, m.sheet);
      m.K.forEach((row, i) => row.forEach((k, j) => { q += cmul(cmul(b[i]!, k), a[j]!)[1]; }));
      let into = 0, back = 0;
      chans.forEach((c, i) => { if (c.port !== p) return; const w = waves[i]!; q -= cmul(b[c.c.col]!, cmul(c.c.src, w))[1]; into += cabs(w) ** 2; const o = chans.reduce((z: Cx, _, j) => cadd(z, cmul(S[i]![j]!, waves[j]!)), [0, 0]); back += cabs(o) ** 2; });
      const own = into - back + q / (2 * wmu); rest += own; put(`P_rest_${p + 1}`, own, 'W');
      if (m.channels[0]!.beta && Math.abs(own) > 0.01 * pIn) note(`warning: port '${m.id}': ${((100 * Math.abs(own)) / pIn).toPrecision(2)} % of the input power passes its faces outside the reported modes; S is uncertain by about that much. Put the port farther from the next change of the section${m.notes.length ? ' or raise nModes' : ''}, or use smaller cells`);
    });
    if (chans.length) put('P_accepted', pIn - pBack, 'W');
    put('P_loss', loss, 'W'); put('P_wall', walls, 'W');
    if (region.cell >= 0 || open) put('P_open', open, 'W');
    if (chans.length) put('P_balance', (pIn - pBack - rest - loss - walls - open) / pIn, '1');
    if (region.band && set.farField !== false) radiation(s, region, md, k0, full, wave, { pIn, pBack, absorbed: loss + walls, open }, note, put, rec);
    else if (region.why && set.farField !== false) note(`far field: not computed: ${region.why}`);
    // fields for drawing and probes
    if (kept ? kept.has(fi) : !multi || set.sweepFields !== false) writeFields(s, full, mask, md, fr.omega, wave, region, fi, fieldsAt[fi]!);
    // a reduced sweep makes long lists cheap; their fields are kept as far as memory goes
    if (sweep && fi === 0 && set.sweepFields === undefined && fieldsAt[0]!.length && ctx.study.physics.length === 1) {
      const fields = fieldsAt[0]!, each = fields.reduce((n, f) => n + f.data.byteLength + (f.elementNodal?.byteLength ?? 0), 0), room = Math.floor(FIELD_MEMORY.bytes / each), GB = (n: number): string => `${Number(((n * each) / 1e9).toPrecision(2))} GB`;
      if (room < freqs.length) {
        const need = neededSteps(spec, ctx.study.id, freqs, [...new Set(fields.map((f) => f.name))]);
        if (need === 'all') note(`fields: an evaluation or a curve reads the field at every frequency, so all ${freqs.length} are kept, ${GB(freqs.length)}. State steps there to save memory`);
        else {
          kept = evenSteps(freqs.length, need, room);
          if (kept.size < freqs.length) note(`fields: kept at ${kept.size} of ${freqs.length} frequencies (${[...kept].sort((a, b) => a - b).map((i) => Number((freqs[i]! / 1e9).toPrecision(6))).join(', ')} GHz), ${GB(kept.size)} instead of ${GB(freqs.length)}: those that plots and evaluations name, the first, the last, and an even choice. S, powers and other single values are there for all. To see the field at another frequency, name it in a plot and compute again; sweepFields: true keeps all`);
        }
      }
    }
    extra[fi] = rec;
    timer.stop('post');
    if (!sweep && !s.iterative) tellDirect(steps, fi, s.residual, DIRECT_REFUSE);
    tellStep(ctx.progress, steps, fi, own);
  }
  endDirect();
  const gone = s.solves?.kept?.dropped ?? goneBefore;
  if (gone) note(`the fields of earlier frequencies, from which the next ones start, filled the memory set aside for them (${(KEPT_FIELDS.bytes / 1e6).toFixed(0)} MB); some were let go. The results are the same, later frequencies take longer`);
  const fields = fieldsAt.flat(); Object.assign(scalars, ...scalarsAt);
  if (multi && set.sweepFields === false) note('sweepFields: false: the fields at these frequencies are not kept; S, powers and other single values are');
  const bare = bareBoundaries(s, owner, layerCell);
  if (bare.length) note(`no condition on ${bare.slice(0, 6).map((b) => `'${b}'`).join(', ')}${bare.length > 6 ? ` and ${bare.length - 6} more` : ''}: these faces act as perfect magnetic conductors`);
  if (ports.length) note('P_rest_<port> is power that leaves through the faces of a port outside its reported waves: other modes and the mesh error of a wave port, or, on the resistive sheet of a lumped port, the loss by the part of the field that is not even across the gap. It counts as accepted (P_accepted = P_in - P_ports), so gain = 4 pi U / P_accepted includes it as a loss; realized gain = 4 pi U / P_in');
  const sol = await makeSolution({ mesh, spec, fields, steps, scalars,
    stats: { ...FRESH, dof: s.pat.n, nnz: s.pat.nnz, residual, solver: s.iterative ? `GMRES, at most ${iterations} steps; direct solve of order 1 between Gauss-Seidel sweeps` : 'complex supernodal LDL^T (nested dissection, iterative refinement), modal port terms by low-rank update', ...(sweep ? { solvedFrequencies: sweep.solved.length } : {}) }, timer });
  sol.run.solver = s.iterative ? { ...FRESH, kind: 'gmres', rtol: 1e-6, iterations, residual } : { ...FRESH, kind: 'direct', rtol: null, iterations: null, residual };
  attachMesh(sol, mesh);
  return Object.assign(sol, { wave3d: { freqs, perFrequency: extra }, normalization: DRIVEN_NORMALIZATION, ...(notes.length ? { notes } : {}) });
}

const crossOf = (a: readonly number[], b: readonly number[]): number[] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const dotOf = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** Unit vectors of a plane wave: direction of travel and electric field. */
function waveVectors(spec: Spec, b: BcLike): { dir: number[]; pol: number[] } {
  const w = b.settings as { direction: unknown; polarization?: unknown };
  const unit = (v: number[], what: string): number[] => { const l = Math.hypot(...v); if (v.length !== 3 || !(l > 0)) throw new Error(`plane wave '${b.id}': ${what} must be a vector of three numbers, not all zero`); return v.map((c) => c / l); };
  const dir = unit(qVec(spec, w.direction, `${b.id}.direction`), 'direction'), pol = unit(qVec(spec, w.polarization, `${b.id}.polarization`), 'polarization');
  if (Math.abs(dotOf(dir, pol)) > 1e-6) throw new Error(`plane wave '${b.id}': the polarization must be normal to the direction`);
  return { dir, pol };
}

function readWave(spec: Spec, b: BcLike, md: Media, region: OpenRegion, k0: number): PlaneWaveSource {
  const w = b.settings as { amplitude: unknown }, { dir, pol } = waveVectors(spec, b);
  const h = crossOf(dir, pol);
  for (const M of region.mirrors) if (Math.abs(Math.abs((M.kind === 'pec' ? pol : h)[M.axis]!) - 1) > 1e-6) throw new Error(`plane wave '${b.id}': the ${M.kind} plane normal to ${'xyz'[M.axis]} is no symmetry plane of this wave: the incident ${M.kind === 'pec' ? 'electric' : 'magnetic'} field must be normal to it`);
  return { ...FRESH, dir, pol, amp: q(spec, w.amplitude, `${b.id}.amplitude`), k: k0 * Math.sqrt(md.epsRe[region.cell]! * md.mu[region.cell]!) };
}

/** Far field: pattern over directions; cross-sections of a plane wave, or directivity and gain of an antenna. */
function radiation(s: DrivenSolver, region: OpenRegion, md: Media, k0: number, full: CVec, wave: PlaneWaveSource | null, p: { pIn: number; pBack: number; absorbed: number; open: number }, note: (t: string) => void, put: (n: string, v: number, u: string) => void, rec: Record<string, unknown>): void {
  const er = md.epsRe[region.cell]!, mu = md.mu[region.cell]!, k = k0 * Math.sqrt(er * mu), eta = Math.sqrt((MU0 * mu) / (EPS0 * er));
  const far = new FarField(s, region.band!, full, k, region.mirrors, wave), large = tooLarge(far);
  if (large) { note(`far field: not computed: ${large}`); return; }
  // behind a ground plane there is no field: the pattern is that of the image there and is set to zero
  const above = (t: number, f: number): boolean => region.mirrors.every((m) => m.ground === undefined || m.ground * [Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f), Math.cos(t)][m.axis]! > -1e-9);
  const P = pattern(far, above), parts = 2 ** region.mirrors.length, sym = 2 ** region.symmetric, grounds = 2 ** region.grounds;
  const grid = { theta: P.theta, phi: P.phi };
  const table = (g: (v: number) => number): number[] => Array.from(P.F2, (v, o) => (above(P.theta[Math.floor(o / P.phi.length)]!, P.phi[o % P.phi.length]!) ? g(v) : 0));
  if (wave) {
    const A2 = wave.amp ** 2, dirOf = (d: readonly number[]) => far.at(Math.acos(Math.max(-1, Math.min(1, d[2]!))), Math.atan2(d[1]!, d[0]!));
    const sigma = (d: readonly number[]): number => { const F = dirOf(d); return (4 * Math.PI * (cabs(F.th) ** 2 + cabs(F.ph) ** 2)) / A2; };
    const fw = dirOf(wave.dir), th = Math.acos(Math.max(-1, Math.min(1, wave.dir[2]!))), ph = Math.atan2(wave.dir[1]!, wave.dir[0]!);
    const ct = dotOf([Math.cos(th) * Math.cos(ph), Math.cos(th) * Math.sin(ph), -Math.sin(th)], wave.pol), cp = dotOf([-Math.sin(ph), Math.cos(ph), 0], wave.pol);
    put('rcs_back', sigma(wave.dir.map((v) => -v)), 'm^2'); put('rcs_fwd', sigma(wave.dir), 'm^2');
    
    // over a ground plane only the half above it is real, for the scattered power as for the optical theorem
    put('sigma_sca', P.total / A2 / grounds, 'm^2'); put('sigma_abs', (p.absorbed * sym * 2 * eta) / A2, 'm^2');
    // optical theorem for exp(+j omega t)
    put('sigma_ext', (-(4 * Math.PI) / k / grounds) * ((fw.th[1] * ct + fw.ph[1] * cp) / wave.amp), 'm^2');
    rec.farField = { ...grid, rcs: table((v) => (4 * Math.PI * v) / A2) };
    return;
  }
  // P.total counts the mirrored copies: all of space for symmetry planes, one half per ground plane
  const whole = P.total / (2 * eta), per = (total: number) => (v: number): number => (4 * Math.PI * v) / (2 * eta) / total;
  const D = per(whole / grounds), G = per((p.pIn - p.pBack) * sym), R = per(p.pIn * sym), dB = (v: number): number => 10 * Math.log10(v);
  put('P_rad', whole / parts, 'W');
  const off = whole / parts / p.open - 1;
  if (Math.abs(off) > 0.02) note(`warning: the radiated power from the far field is ${(100 * Math.abs(off)).toPrecision(2)} % ${off > 0 ? 'above' : 'below'} the power that leaves through the open boundary; gain and directivity are uncertain by about that much. Move the open boundary farther out, use a matched layer in place of an absorbing boundary, or use smaller cells`);
  put('D_max', D(P.max), '1'); put('D_max_dBi', dB(D(P.max)), 'dB'); put('G_max', G(P.max), '1'); put('G_max_dBi', dB(G(P.max)), 'dB'); put('Gr_max', R(P.max), '1'); put('Gr_max_dBi', dB(R(P.max)), 'dB');
  put('theta_max', P.thetaMax, 'rad'); put('phi_max', P.phiMax, 'rad');
  rec.farField = { ...grid, directivity: table(D), gain: table(G), realizedGain: table(R) };
}

/** gamma of an impedance wall or an absorbing boundary. */
function sheetGamma(spec: Spec, b: BcLike, s: DrivenSolver, md: Media, k0: number, omega: number, wmu: number, note: (t: string) => void): (f: number) => Cx {
  if (b.type === 'scattering') return (f) => { const t = s.faces.cellsOf(f, s.mask)[0]!; return cmul([0, k0], csqrtOut(cscale([md.epsRe[t]!, md.epsIm[t]!], 1 / md.mu[t]!))); };
  const x = (b.settings ?? {}) as { R?: unknown; X?: unknown; sigma?: unknown };
  let Z: Cx;
  if (x.sigma !== undefined) {
    const sg = q(spec, x.sigma, `${b.id}.sigma`), r = Math.sqrt(wmu / (2 * sg)); Z = [r, r];
    note(`condition '${b.id}': surface resistance ${r.toPrecision(4)} ohm, skin depth ${(Math.sqrt(2 / (wmu * sg)) * 1e6).toPrecision(4)} um at ${(omega / (2 * Math.PI * 1e9)).toPrecision(6)} GHz; the metal must be several skin depths thick`);
  } else Z = [x.R !== undefined ? q(spec, x.R, `${b.id}.R`) : 0, x.X !== undefined ? q(spec, x.X, `${b.id}.X`) : 0];
  if (cabs(Z) === 0) throw new Error(`condition '${b.id}': a surface impedance of zero is a perfect conductor; use pec`);
  if (Z[0] < 0) throw new Error(`condition '${b.id}': a negative surface resistance would create power`);
  const g = cdiv([0, wmu], Z);
  return () => g;
}

/** Smallest wavenumber of the media in the matched layer. */
function layerWavenumber(md: Media, layer: Uint8Array, mask: Uint8Array, k0: number): number {
  let k = Infinity;
  for (let t = 0; t < layer.length; t++) if (layer[t] && mask[t]) { const n2 = md.epsRe[t]! * md.mu[t]!; k = Math.min(k, n2 > 0 ? k0 * Math.sqrt(n2) : k0); }
  return k;
}
/** Electrical size k h of the largest cell below which a run is refused, and below which it is told (numerical limits of double precision). */
const LOW_REFUSE = 3e-6, LOW_WARN = 2e-5;
/** Metals solved as volumes, and cells too large for the wave in them. */
function checkCells(s: DrivenSolver, md: Media, layer: Uint8Array, omega: number, k0: number, order: 1 | 2, note: (t: string) => void): void {
  const m = s.mesh, worst = new Map<number, number>(), want = order === 2 ? 2.5 : 8; let large = 0;
  for (let t = 0; t < s.hm.nTets; t++) {
    if (!s.mask[t] || layer[t]) continue;
    if (!(md.mu[t]! > 0)) throw new Error(`domain '${m.entities.domains[m.cells.domain[t]!]!.id}': mu_r = ${md.mu[t]} is not above zero`);
    const n = csqrtOut(cscale([md.epsRe[t]!, md.epsIm[t]!], md.mu[t]!)), h = s.longest(t), d = m.cells.domain[t]!;
    if (-n[1] > 0.5 * n[0] && -n[1] * k0 * h > 3) throw new Error(`domain '${m.entities.domains[d]!.id}': the field decays within ${(1e6 / (-n[1] * k0)).toPrecision(3)} um in it, much less than its cells (${(h * 1e6).toPrecision(3)} um). Leave a metal out of the physics and give its surface a pec or impedance condition`);
    large = Math.max(large, k0 * cabs(n) * h);
    const per = (2 * Math.PI) / (k0 * cabs(n) * h); if (per < (worst.get(d) ?? Infinity)) worst.set(d, per);
  }
  // the electric part of the equation falls with (k h)^2 against the curl part. Measured on a coaxial line (cells 0.35 mm,
  // direct solver): phase error 3e-4 at k h = 7e-6, 6e-3 at 2e-6, 0.4 at 7e-7
  const GHz = (omega / (2 * Math.PI * 1e9)).toPrecision(4), tiny = `cells at ${GHz} GHz are far smaller than the wavelength (1/${Number(((2 * Math.PI) / large).toPrecision(1))} of it at most)`;
  if (large < LOW_REFUSE) throw new Error(`emw: the ${tiny}; the electric field cannot be computed to a useful accuracy with this method. Use a higher frequency, or an electrostatic and a magnetostatic model`);
  if (large < LOW_WARN) note(`warning: the ${tiny}; phases and small reflections lose accuracy at so low a frequency (error of the phase up to about ${Number(((1.6e-12 / large ** 2)).toPrecision(1))} %)`);
  const low = [...worst].filter(([, per]) => per < want); s.coarse = low.map(([d, per]) => `${per.toPrecision(2)} per wavelength in '${m.entities.domains[d]!.id}', about ${want} are needed`).join(', ');
  for (const [d, per] of low) note(`warning: '${m.entities.domains[d]!.id}' has only ${per.toPrecision(2)} cells per wavelength at ${(omega / (2 * Math.PI * 1e9)).toPrecision(6)} GHz; order ${order} needs about ${want} or more`);
}

/** Outer faces of the solved domains without a condition, by boundary id (the outside of a matched layer is expected). */
function bareBoundaries(s: DrivenSolver, owner: ReadonlyMap<number, string>, layer: Uint8Array): string[] {
  const m = s.mesh, out = new Set<string>();
  for (let f = 0; f < m.facets.boundary.length; f++) { if (owner.has(f)) continue; const c = s.faces.cellsOf(f, s.mask); if (c.length === 1 && !layer[c[0]!]) out.add(m.entities.boundaries[m.facets.boundary[f]!]!.id); }
  return [...out];
}

/** Why a wall that touches the open boundary cannot stand for an endless plane, or null: its faces must be outer faces that close one whole side of the model. */
function openSide(s: DrivenSolver, b: BcLike, fc: readonly number[], pl: { axis: 0 | 1 | 2; at: number }, far: Uint8Array, near: Uint8Array, owner: ReadonlyMap<number, string>, bcs: readonly BcLike[]): string | null {
  const hm = s.hm, nd = s.mesh.nodes, sym = (b.settings as { symmetry?: boolean } | undefined)?.symmetry === true, what = sym ? 'symmetry plane' : 'metal or magnetic wall';
  const lead = `the ${what} '${b.id}' touches the open boundary`, end = `Let it end at least one layer of cells before the open boundary, or let it close that whole side of the model`;
  let lo = Infinity, hi = -Infinity;
  for (let t = 0; t < hm.nTets; t++) if (s.mask[t]) for (let i = 0; i < 4; i++) { const x = nd[3 * hm.tets[4 * t + i]! + pl.axis]!; lo = Math.min(lo, x); hi = Math.max(hi, x); }
  const tol = 1e-9 * (hi - lo);
  if (fc.some((f) => s.faces.cellsOf(f, s.mask).length !== 1) || (pl.at > lo + tol && pl.at < hi - tol)) return `${lead} but does not end the model: there is space on both sides of it. ${end}`;
  const kind = new Map(bcs.map((x) => [x.id, x.type]));
  for (let f = 0; f < s.mesh.facets.boundary.length; f++) {
    const id = owner.get(f); if (id === b.id || (id !== undefined && kind.get(id) === b.type)) continue;
    const v = s.faces.vertices(f); if (!v.every((n) => Math.abs(nd[3 * n + pl.axis]! - pl.at) <= tol) || s.faces.cellsOf(f, s.mask).length !== 1) continue;
    // another face in the same plane: an opening in the wall, which belongs to the antenna
    if (v.some((n) => far[n])) return `${lead} but covers only a part of its side of the model. ${end}`;
    for (const n of v) near[n] = 1;
  }
  return null;
}

/** Background around the model: transition band between scatterer or antenna and the open boundary, mirror planes. */
function openRegion(s: DrivenSolver, md: Media, bcs: readonly BcLike[], layer: Uint8Array, facetsOf: (b: BcLike) => number[], owner: ReadonlyMap<number, string>): OpenRegion {
  const hm = s.hm, far = new Uint8Array(hm.nNodes), near = new Uint8Array(hm.nNodes), none = (why: string, cell = -1): OpenRegion => ({ band: null, why, cell, mirrors: [], grounds: 0, symmetric: 0 });
  const same = (a: number, b: number): boolean => md.epsRe[a] === md.epsRe[b] && md.epsIm[a] === md.epsIm[b] && md.mu[a] === md.mu[b];
  const mixed = 'the open boundary touches more than one material';
  let cell = -1;
  for (let t = 0; t < hm.nTets; t++) if (s.mask[t] && layer[t]) { if (cell < 0) cell = t; else if (!same(t, cell)) return none(mixed, cell); for (let i = 0; i < 4; i++) far[hm.tets[4 * t + i]!] = 1; }
  for (const b of bcs) if (b.type === 'scattering') for (const f of facetsOf(b)) { const t = s.faces.cellsOf(f, s.mask)[0]!; if (layer[t]) continue; if (cell < 0) cell = t; else if (!same(t, cell)) return none(mixed, cell); for (const v of s.faces.vertices(f)) far[v] = 1; }
  if (cell < 0) return none('');
  if (md.epsIm[cell] !== 0 || !(md.epsRe[cell]! * md.mu[cell]! > 0)) return none('the medium at the open boundary has loss', cell);
  for (let t = 0; t < hm.nTets; t++) if (s.mask[t] && !layer[t] && !same(t, cell)) for (let i = 0; i < 4; i++) near[hm.tets[4 * t + i]!] = 1;
  const mirrors: Mirror[] = []; let grounds = 0, symmetric = 0;
  for (const b of bcs) {
    if (b.type === 'pml' || b.type === 'plane-wave' || b.type === 'scattering') continue;
    const fc = facetsOf(b), wall = b.type === 'pec' || b.type === 'pmc', sym = wall && (b.settings as { symmetry?: boolean } | undefined)?.symmetry === true;
    // faces that only close the outside of a matched layer
    if (wall && !sym && fc.every((f) => { const c = s.faces.cellsOf(f, s.mask); return c.length === 1 && layer[c[0]!]; })) continue;
    if (wall && (sym || fc.some((f) => s.faces.vertices(f).some((v) => far[v])))) {
      const pl = flatPlane(s, fc);
      if (!pl) return none(`'${b.id}' touches the open boundary and is not one plane normal to x, y or z; give every plane its own condition`, cell);
      const gap = openSide(s, b, fc, pl, far, near, owner, bcs);
      if (gap) return none(gap, cell);
      let side = 0; const c = s.faces.cellsOf(fc[0]!, s.mask)[0]; if (c !== undefined) for (let i = 0; i < 4; i++) side += s.mesh.nodes[3 * hm.tets[4 * c + i]! + pl.axis]! - pl.at;
      mirrors.push({ axis: pl.axis, at: pl.at, kind: b.type as 'pec' | 'pmc', ...(sym ? {} : { ground: Math.sign(side) }) }); if (sym) symmetric++; else grounds++;
      continue;
    }
    for (const f of fc) for (const v of s.faces.vertices(f)) near[v] = 1;
  }
  // an outer face of the background without any condition closes it like a magnetic wall: refused at the open boundary, part of the scatterer inside
  for (let f = 0; f < s.mesh.facets.boundary.length; f++) if (!owner.has(f)) { const c = s.faces.cellsOf(f, s.mask); if (c.length !== 1 || layer[c[0]!]) continue; if (!s.faces.vertices(f).some((v) => far[v])) for (const v of s.faces.vertices(f)) near[v] = 1; else return none(`the outer boundary '${s.mesh.entities.boundaries[s.mesh.facets.boundary[f]!]!.id}' has no condition and touches the open boundary; use pml, scattering, or pec / pmc with symmetry: true`, cell); }
  if (new Set(mirrors.map((m) => m.axis)).size !== mirrors.length) return none('two walls or symmetry planes with the same normal touch the open boundary', cell);
  if (!near.some((v) => v)) return none('there is no scatterer, wall or port inside the open boundary', cell);
  const band = transition(s, near, far);
  if (!band || !band.cells.length) return none('the scatterer or antenna touches the open boundary; leave at least one layer of background cells between them', cell);
  return { band, why: '', cell, mirrors, grounds, symmetric };
}

/** E at the nodes, H, energy densities and permittivity in each cell; with a plane wave the total field and the scattered one. With several media E also comes per cell, so that each side of an interface keeps its own value. */
function writeFields(s: DrivenSolver, x: CVec, mask: Uint8Array, md: Media, omega: number, w: PlaneWaveSource | null, region: OpenRegion, step: number, out: FieldData[]): void {
  const m: Mesh = s.mesh, nn = m.nodes.length / 3, space = s.hm.geo10 ? 'H1P2' : 'H1P1', nk = s.hm.geo10 ? 10 : 4, conn = s.hm.geo10 ?? s.hm.tets;
  const cellGroup = mediaGroups((t) => `${md.epsRe[t]} ${md.epsIm[t]}`, mask, s.hm.nTets), nE = cellGroup ? nk * s.hm.nTets : 0, reE = new Float64Array(3 * nE), imE = new Float64Array(3 * nE);
  const re = nodalFields(s.hm, s.order, s.space.tetDofs, x.re, s.useCurved, mask, cellGroup ? reE : undefined), im = nodalFields(s.hm, s.order, s.space.tetDofs, x.im, s.useCurved, mask, cellGroup ? imE : undefined);
  const band = w ? region.band : null, norm = norm3;
  const add = (sfx: '' | '_sc', r: Float64Array, i: Float64Array, rE: Float64Array, iE: Float64Array): void => {
    if (cellGroup) inCellOrder(m, s.hm, rE, iE);
    const per = (v: () => Float64Array): Partial<FieldData> => (cellGroup ? { elementNodal: v(), cellGroup } : {}), n = sfx ? 'E_sc' : 'E';
    out.push({ name: `${n}_re`, unit: 'V/m', space, components: 3, data: r, step, ...per(() => rE) }, { name: `${n}_im`, unit: 'V/m', space, components: 3, data: i, step, ...per(() => iE) }, { name: `norm${n}`, unit: 'V/m', space, components: 1, data: norm(r, i, nn), step, ...per(() => norm(rE, iE, nE)) });
  };
  if (w && band) {
    // chi at the middle nodes of edges: mean of the ends
    const chi = new Float64Array(nn), seen = new Uint8Array(nn), VTK = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]];
    for (let t = 0; t < s.hm.nTets; t++) { if (!mask[t]) continue; for (let i = 0; i < 4; i++) { const v = s.hm.tets[4 * t + i]!; chi[v] = band.chi[v]!; seen[v] = 1; } if (s.hm.geo10) VTK.forEach(([a, b], e) => { const v = s.hm.geo10![10 * t + 4 + e]!; chi[v] = 0.5 * (band.chi[s.hm.tets[4 * t + a!]!]! + band.chi[s.hm.tets[4 * t + b!]!]!); seen[v] = 1; }); }
    // the incident field is continuous: the same step at a node and at every cell value there
    const inc = new Float64Array(6 * nn), scat = (r: Float64Array, i: Float64Array, n: number, at: (k: number) => number): [Float64Array, Float64Array] => {
      const sr = new Float64Array(3 * n), si = new Float64Array(3 * n);
      for (let k = 0; k < n; k++) { const v = at(k); if (!seen[v]) continue; for (let d = 0; d < 3; d++) { const o = 3 * k + d, a = inc[6 * v + d]!, b = inc[6 * v + 3 + d]!; sr[o] = r[o]! - chi[v]! * a; si[o] = i[o]! - chi[v]! * b; r[o] = sr[o]! + a; i[o] = si[o]! + b; } }
      return [sr, si];
    };
    for (let v = 0; v < nn; v++) if (seen[v]) { const i0 = incident(w, m.nodes.subarray(3 * v, 3 * v + 3)); for (let d = 0; d < 3; d++) { inc[6 * v + d] = i0.re[d]!; inc[6 * v + 3 + d] = i0.im[d]!; } }
    add('_sc', ...scat(re, im, nn, (v) => v), ...scat(reE, imE, nE, (k) => conn[k]!));
  }
  add('', re, im, reE, imE);
  // the unknown is U = E_sc + chi E_inc: the total field has (1 - chi) E_inc more
  const { hm } = s, chiOf = (t: number): number[] => [0, 1, 2, 3].map((i) => band!.chi[hm.tets[4 * t + i]!]!);
  /** (1 - chi) curl E_inc - grad chi x E_inc, and (1 - chi) E_inc behind it */
  const lacks = (t: number, L: ArrayLike<number>, x0: ArrayLike<number>, G: ArrayLike<number>, add: Float64Array): void => {
    const chi = chiOf(t); if (chi.every((v) => v === 1)) return;
    const e = incident(w!, x0), g = [0, 0, 0]; let c = 0;
    chi.forEach((v, a) => { c += v * L[a]!; for (let d = 0; d < 3; d++) g[d]! += v * G[3 * a + d]!; });
    const a = crossOf(g, e.re), b = crossOf(g, e.im);
    for (let d = 0; d < 3; d++) { add[d] = (1 - c) * e.cre[d]! - a[d]!; add[3 + d] = (1 - c) * e.cim[d]! - b[d]!; if (add.length > 6) { add[6 + d] = (1 - c) * e.re[d]!; add[9 + d] = (1 - c) * e.im[d]!; } }
  };
  const { ndt, tetDofs } = s.space, H = magnetic({ mesh: m, hm, tetDofs, ndt, mask, mu: md.mu }, s.cell(2), x, omega, band ? lacks : undefined);
  if (w && band) {
    // scattered: less H of the plane wave in the background
    const sc = structuredClone(H), k = 1 / (md.mu[region.cell]! * omega * MU0), hi = new Float64Array(6 * nn);
    for (let v = 0; v < nn; v++) { const e = incident(w, m.nodes.subarray(3 * v, 3 * v + 3)); for (let d = 0; d < 3; d++) { hi[6 * v + d] = -k * e.cim[d]!; hi[6 * v + 3 + d] = k * e.cre[d]!; } }
    const seen = new Uint8Array(nn); m.cells.conn.forEach((v, q) => { if (!mask[Math.floor(q / nk)]) return; seen[v] = 1; for (let d = 0; d < 3; d++) { sc.re!.cell[3 * q + d]! -= hi[6 * v + d]!; sc.im.cell[3 * q + d]! -= hi[6 * v + 3 + d]!; } });
    for (let v = 0; v < nn; v++) if (seen[v]) for (let d = 0; d < 3; d++) { sc.re!.node[3 * v + d]! -= hi[6 * v + d]!; sc.im.node[3 * v + d]! -= hi[6 * v + 3 + d]!; }
    out.push(...magneticFields(hm, sc, step, '_sc'));
  }
  out.push(...magneticFields(hm, H, step));
  // energy: from the element matrices, or point by point where the plane wave is added
  const nT = hm.nTets, V = volumes(hm, s.cell(2), s.cell(4), mask), we = new Float64Array(nT).fill(NaN), wm = new Float64Array(nT).fill(NaN), B = [0, 1, 2, 3].map(() => new Float64Array(ndt * ndt)), work = {}, bare = { ...md, epsIm: new Float64Array(nT) };
  for (let t = 0; t < nT; t++) {
    if (!mask[t]) continue;
    let a = 0, b = 0;
    if (band && chiOf(t).some((v) => v !== 1)) {
      const E = s.cell(4).at(t), add = new Float64Array(12);
      for (let g = 0; g < E.nq; g++) {
        add.fill(0); lacks(t, E.L.subarray(4 * g, 4 * g + 4), E.x.subarray(3 * g, 3 * g + 3), E.G.subarray(12 * g, 12 * g + 12), add);
        for (let i = 0; i < ndt; i++) { const id = tetDofs[ndt * t + i]!, p = x.re[id]!, r = x.im[id]!, o = 3 * (g * ndt + i); for (let d = 0; d < 3; d++) { add[d]! += p * E.C[o + d]!; add[3 + d]! += r * E.C[o + d]!; add[6 + d]! += p * E.N[o + d]!; add[9 + d]! += r * E.N[o + d]!; } }
        for (let d = 0; d < 6; d++) { b += (E.w[g]! / md.mu[t]!) * add[d]! ** 2; a += E.w[g]! * md.epsRe[t]! * add[6 + d]! ** 2; }
      }
    } else { s.element(t, bare, null, B, work); a = cellForm(B[2]!, tetDofs, ndt, t, x); b = cellForm(B[0]!, tetDofs, ndt, t, x); }
    [we[t], wm[t]] = energyOf(a, b, omega, V[t]!);
  }
  out.push(...energyFields(we, wm, step), ...permittivityFields(md.epsRe, md.epsIm, mask, step));
}
