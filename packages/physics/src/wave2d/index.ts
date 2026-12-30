// SPDX-License-Identifier: GPL-3.0-or-later
// wave2d: driven frequency-domain scalar waves on 2D meshes (lane S1, DevLog-042), one kernel (kernel.ts) for
//  - `emw-2d`: in-plane electromagnetic waves, TM (out-of-plane E_z, a = 1/mu_r, m = k0^2 eps_r) or TE (out-of-plane
//    H_z, a = 1/eps_r, m = k0^2 mu_r);
//  - `acoustics` with a `frequency` study: pressure p, a = 1/rho, m = omega^2 / (rho c^2).
// Time convention exp(+j omega t): passive loss has Im(eps_r) < 0; eps_r = eps' (1 - j tan_delta); from a complex index
// N = n - j kappa (kappa >= 0 for loss): eps_r = N^2. Conditions: pml (domains), plane-wave (scattered field; select =
// background domains), port (modal, S-parameters), scattering (first-order absorbing), pec / pmc (EM), sound-hard /
// pressure / normal-velocity (acoustics), impedance (both).

import { endDirect, freqSteps, tellDirect, tellStep } from '../common/step-results.ts';
import { dimOf } from '@amp/spec';
import type { FieldData, Mesh, PhysicsModule, RunContext, Solution, Spec, StudyNode } from '@amp/spec/types';
import { NPC, nCells, nNodes, facetsOn, selectEntities } from '../common/mesh.ts';
import { physicsNode, q, bcsOf, specReadiness, type BcLike } from '../common/ctx.ts';
import { StageTimer, makeSolution, attachMesh, checkAbort } from '../common/solution.ts';
import { gatherX, physGrad, shape, shapeTable } from '../common/lagrange.ts';
import { EPS0, MU0 } from '../electrostatics/index.ts';
import { Wave2DSolver, coeffAt, csqrtOut, type Coeffs, type Cx, type FacetBc, type FreqResult, type PortDef } from './kernel.ts';
import { buildPml, buildRing, cellBox, type PmlModel } from './pml.ts';
import { drivenOnly, graded, gradedOf, type Graded } from './graded.ts';
import { beamAt, beamOf, beamReasons, type Beam } from './beam.ts';
import { locate } from './probe.ts';
import { boxDistance, farField, shrink } from './farfield.ts';
import { permittivityFields } from '../em3d/fields.ts';
import { media, type Kind, type Media } from './media.ts';
import { solvedStudy } from '../studies.ts';
import { pathReasons } from '../common/bloch.ts';
import { PeriodicMap, type V2 } from './bloch.ts';
import { solveEmwEigen, EIGEN_BC_TYPES } from './bands.ts';
import { solveResonances, RESONANCE_BC_TYPES } from './resonance.ts';
import { OrderPorts, orderKey } from './orders.ts';
import { addBeside, besideProblem, mixedBackground, sideProblems, type Beside } from './sides.ts';
import type { FactorKind } from '@amp/core/la/ldlt-select';

/** Speed of light in vacuum, m/s (SI defining constant, exact). */
export const C0 = 299792458;

export { WAVE2D_REGISTRATIONS, RESULT_NAMES_WAVE2D } from './spec.ts';

export const WAVE2D_NORMALIZATION = 'complex amplitudes, time convention exp(+j omega t) (instantaneous field = Re(u exp(j omega t))); ports: incident power per unit depth `power` (default 1 W/m), S-parameters power-normalised; plane wave: amplitude as given';

type Pol = 'TM' | 'TE';

/** Frequencies (Hz) of a frequency study: settings.values (Hz) or settings.wavelengths (vacuum, m; EM only). */
export function studyFrequencies(spec: Spec, study: RunContext['study'], kind: Kind): number[] {
  if (study.type !== 'frequency') throw new Error(`study '${study.id}' is '${study.type}'; driven waves need a 'frequency' study`);
  const s = (study.settings ?? {}) as { values?: unknown[]; wavelengths?: unknown[] };
  if (s.values && s.wavelengths) throw new Error('frequency study: give values or wavelengths, not both');
  if (s.values) return s.values.map((v, i) => q(spec, v, `study ${study.id} values[${i}]`));
  if (s.wavelengths) {
    if (kind !== 'emw') throw new Error('frequency study: wavelengths (vacuum) apply to electromagnetic physics only; give values in Hz');
    return s.wavelengths.map((v, i) => C0 / q(spec, v, `study ${study.id} wavelengths[${i}]`));
  }
  throw new Error(`frequency study '${study.id}' needs values (Hz) or wavelengths (m)`);
}

const BC_TYPES: Record<Kind, string[]> = {
  emw: ['pml', 'plane-wave', 'port', 'scattering', 'pec', 'pmc', 'impedance', 'periodic', 'line-current'],
  acoustics: ['pml', 'plane-wave', 'port', 'scattering', 'sound-hard', 'pressure', 'impedance', 'normal-velocity'],
};

const hasPml = (bcs: readonly { type: string }[] | undefined) => !!bcs?.some((b) => b.type === 'pml');

export function wave2dReadiness(spec: Spec, physicsId: string, kind: Kind, study?: StudyNode): string[] {
  const reasons: string[] = [];
  const p = physicsNode(spec, physicsId);
  const st = (spec.studies ?? []).filter((s) => !(s as { physics?: string[] }).physics || (s as { physics?: string[] }).physics!.includes(physicsId));
  // a path that the cell cannot take: said for the study about to be solved
  const asked = study && solvedStudy(spec, study), directions = ((p.bcs ?? []) as BcLike[]).filter((b) => b.type === 'periodic').length;
  const noPair = 'a bands study needs periodic conditions (one or two pairs of opposite cell sides)';
  if (asked?.type === 'bands' && !directions) reasons.push(noPair);
  if (asked?.type === 'bands' && directions) reasons.push(...pathReasons((asked.settings as { kPath?: unknown } | undefined)?.kPath, directions));
  if (kind === 'emw' && st.length && st.every((s) => s.type === 'eigen' || s.type === 'bands')) {
    // open structure: complex resonances with an absorbing layer (DevLog-071)
    if (hasPml(p.bcs as BcLike[] | undefined) && st.every((s) => s.type === 'eigen')) {
      for (const b of (p.bcs ?? []) as BcLike[]) if (!RESONANCE_BC_TYPES.includes(b.type)) reasons.push(`BC '${b.id}': type '${b.type}' is not supported together with an absorbing layer in an eigen study (${RESONANCE_BC_TYPES.join(', ')})`);
      for (const s of st) if ((s.settings as { shift?: unknown } | undefined)?.shift === undefined) reasons.push(`study '${s.id}': resonances of an open structure need settings.shift, a frequency near the expected resonance`);
      reasons.push(...drivenOnly(spec, physicsId), ...specReadiness(spec, physicsId, { props: [] }));
      return reasons;
    }
    // eigenproblems only (DevLog-050): lossless conditions
    for (const b of (p.bcs ?? []) as BcLike[]) if (!EIGEN_BC_TYPES.includes(b.type)) reasons.push(`BC '${b.id}': type '${b.type}' is not supported by the eigen and band studies (${EIGEN_BC_TYPES.join(', ')})`);
    if (!study && !directions && st.some((s) => s.type === 'bands')) reasons.push(noPair);
    reasons.push(...drivenOnly(spec, physicsId), ...specReadiness(spec, physicsId, { props: [] }));
    return reasons;
  }
  for (const b of (p.bcs ?? []) as BcLike[]) if (!BC_TYPES[kind].includes(b.type)) reasons.push(`BC '${b.id}': type '${b.type}' is not supported by the frequency-domain solver (${BC_TYPES[kind].join(', ')})`);
  const bcs = (p.bcs ?? []) as BcLike[];
  if (bcs.filter((b) => b.type === 'plane-wave').length > 1) reasons.push('at most one plane-wave condition');
  if (bcs.some((b) => b.type === 'plane-wave') && bcs.some((b) => b.type === 'port')) reasons.push('plane-wave and port in one physics are not supported');
  for (const b of bcs) if ((b.settings as { vector?: unknown } | undefined)?.vector !== undefined || (b.type === 'scattering' && ((b.settings as { center?: unknown[] } | undefined)?.center?.length ?? 2) !== 2)) reasons.push(`BC '${b.id}': a direction or centre with three components belongs to 3D models of a solid in a fluid`);
  for (const b of bcs) if (b.type === 'scattering' && (b.settings as { order?: unknown } | undefined)?.order === 2) reasons.push(`BC '${b.id}': order 2 is solved for a fluid next to a solid; use an absorbing layer (pml) here`);
  reasons.push(...driveProblems(bcs, st));
  reasons.push(...cellPortProblems(bcs));
  reasons.push(...sourceProblems(spec, physicsId, kind));
  reasons.push(...sideProblems(spec, physicsId, kind).reasons);
  if (kind === 'acoustics') reasons.push(...specReadiness(spec, physicsId, { props: ['c', 'rho'] }));
  else reasons.push(...specReadiness(spec, physicsId, { props: [] }));
  return reasons;
}

type PortSettings = { angle?: unknown; excite?: boolean; nModes?: number; power?: unknown; phase?: unknown };
/** Ports that drive the field output: those marked `excite`, or the first one. */
const drivenPorts = (ports: readonly BcLike[]): BcLike[] => { const m = ports.filter((b) => (b.settings as PortSettings | undefined)?.excite === true); return m.length ? m : ports.slice(0, 1); };

/** Settings of ports and plane waves that would have no effect, or two lists of steps at once. */
function driveProblems(bcs: readonly BcLike[], studies: readonly StudyNode[]): string[] {
  const out: string[] = [], ports = bcs.filter((b) => b.type === 'port'), driven = drivenPorts(ports);
  const cell = bcs.some((b) => b.type === 'periodic');   // its ports have their own sentence for power
  for (const b of ports) for (const k of ['phase', 'power'] as const) if ((b.settings as PortSettings | undefined)?.[k] !== undefined && !driven.includes(b) && !(cell && k === 'power')) out.push(`port '${b.id}': ${k} applies to an excited port; set excite: true`);
  const n = (bcs.find((b) => b.type === 'plane-wave')?.settings as { directions?: unknown[] } | undefined)?.directions?.length ?? 1;
  for (const s of studies) { const t = (s.settings ?? {}) as { values?: unknown[]; wavelengths?: unknown[] }; if (n > 1 && (t.values ?? t.wavelengths ?? []).length > 1) out.push(`study '${s.id}': several directions of the plane wave and several frequencies in one study are not supported; give one of the two lists`); }
  return out;
}

/** Line currents, incoming beams, rings and media with a formula: what they cannot be combined with. */
function sourceProblems(spec: Spec, physicsId: string, kind: Kind): string[] {
  const out: string[] = [], bcs = bcsOf(spec, physicsId), has = (t: string) => bcs.some((b) => b.type === t), pmls = bcs.filter((b) => b.type === 'pml');
  const pol = (physicsNode(spec, physicsId).settings as { polarization?: Pol } | undefined)?.polarization;
  for (const b of bcs) {
    const s = (b.settings ?? {}) as { center?: unknown; incoming?: unknown };
    if (b.type === 'line-current' && pol === 'TE') out.push(`line-current '${b.id}': a current along the line out of the plane drives the electric field out of the plane; set polarization: TM`);
    if (b.type === 'line-current' && has('plane-wave')) out.push(`line-current '${b.id}': together with a plane wave it is not solved; use two studies`);
    if (b.type === 'scattering' && s.incoming !== undefined) out.push(...beamReasons(b.id, s, has('plane-wave')));
  }
  if (pmls.length > 1 && pmls.some((b) => (b.settings as { center?: unknown } | undefined)?.center !== undefined)) out.push('pml: a ring (with center) must be the only pml condition; select all of its domains in it');
  if (gradedOf(spec, physicsId).length && has('port') && has('periodic')) out.push(`${physicsId}: a medium that follows a formula is not solved in a periodic cell with ports`);
  if (kind === 'acoustics' && gradedOf(spec, physicsId).length && (spec.geometry as { dim?: number }).dim !== 2) out.push(...drivenOnly(spec, physicsId));
  return out;
}

/** What the plane-wave ports of a periodic cell do not support, and settings that only they have. */
function cellPortProblems(bcs: readonly BcLike[]): string[] {
  const out: string[] = [];
  const ports = bcs.filter((b) => b.type === 'port'), per = bcs.filter((b) => b.type === 'periodic');
  const set = (b: BcLike) => (b.settings ?? {}) as PortSettings & { k?: unknown };
  if (!ports.length) return out;
  if (!per.length) {
    for (const b of ports) if (set(b).angle !== undefined) out.push(`port '${b.id}': angle applies to a cell with periodic sides only; elsewhere the port excites its fundamental mode`);
    return out;
  }
  if (per.length > 1) out.push('ports in a periodic cell: the cell must be periodic in one direction only (one periodic condition); the ports close the other one');
  if (ports.length > 2) out.push(`ports in a periodic cell: at most two ports, one on each open end (got ${ports.length})`);
  const excited = drivenPorts(ports)[0]!;
  if (drivenPorts(ports).length > 1) out.push('ports in a periodic cell: at most one port with excite: true');
  for (const b of ports) if (set(b).phase !== undefined) out.push(`port '${b.id}': phase does not apply in a periodic cell; one plane wave comes in`);
  for (const b of ports) {
    if (b !== excited && set(b).angle !== undefined) out.push(`port '${b.id}': only the excited port takes an angle; the other side follows from it`);
    if (b !== excited && set(b).power !== undefined) out.push(`port '${b.id}': only the excited port takes a power`);
    if (set(b).nModes !== undefined) out.push(`port '${b.id}': nModes does not apply in a periodic cell; every propagating diffraction order is reported`);
  }
  for (const b of per) if (set(b).k !== undefined) out.push(`periodic condition '${b.id}': k follows from the angle of the excited port; remove it`);
  for (const b of bcs) if (b.type === 'pml' || b.type === 'scattering') out.push(`BC '${b.id}': type '${b.type}' together with ports in a periodic cell is not supported; the ports absorb every order themselves (put a port on each open end)`);
  return out;
}

function coeffsAt(md: Media, kind: Kind, pol: Pol, omega: number, grade: Graded | null, pmlCell: Uint8Array): Coeffs {
  const nc = md.mask.length;
  const C: Coeffs = { aRe: new Float64Array(nc), aIm: new Float64Array(nc), mRe: new Float64Array(nc), mIm: new Float64Array(nc), kPml: new Float64Array(nc) };
  const k0 = omega / C0;
  for (let c = 0; c < nc; c++) {
    if (!md.mask[c]) continue;
    if (kind === 'acoustics') {
      C.aRe[c] = 1 / md.rho[c]!; C.mRe[c] = (omega * omega) / (md.rho[c]! * md.c[c]! * md.c[c]!); C.kPml[c] = omega / md.c[c]!;
      continue;
    }
    const er = md.epsRe[c]!, ei = md.epsIm[c]!, mu = md.mu[c]!;
    if (pol === 'TM') { C.aRe[c] = 1 / mu; C.mRe[c] = k0 * k0 * er; C.mIm[c] = k0 * k0 * ei; }
    else { const d = er * er + ei * ei; C.aRe[c] = er / d; C.aIm[c] = -ei / d; C.mRe[c] = k0 * k0 * mu; }
    const n2 = er * mu;
    C.kPml[c] = n2 > 0 ? k0 * Math.sqrt(n2) : k0;
  }
  if (grade) {
    // one strength for the whole layer, from its longest wave: a strength that varies along the layer would itself reflect
    let kMin = Infinity;
    for (let c = 0; c < nc; c++) if (grade.cell[c] && pmlCell[c]) kMin = Math.min(kMin, C.kPml[c]!);
    for (let c = 0; c < nc; c++) if (grade.cell[c] && pmlCell[c]) C.kPml[c] = kMin;
    C.point = { cell: grade.cell, at: (c, x, y) => {
      const v = grade.at(c, x, y);
      if (kind === 'acoustics') return { a: [1 / v.rho, 0], m: [(omega * omega) / (v.rho * v.c * v.c), 0] };
      const e = v.n * v.n, mu = md.mu[c]!;
      return pol === 'TM' ? { a: [1 / mu, 0], m: [k0 * k0 * e, 0] } : { a: [1 / e, 0], m: [k0 * k0 * mu, 0] };
    } };
  }
  return C;
}

/** Spec -> kernel problem, all frequencies, C5 Solution. */
export async function solveWave2D(ctx: RunContext, kind: Kind, opts: { factor?: FactorKind | null; envelopeMaxBytes?: number } = {}): Promise<Solution & { wave2d: unknown; notes?: string[]; normalization?: string }> {
  const timer = new StageTimer();
  const { spec, mesh } = ctx;
  const phys = physicsNode(spec, ctx.physicsId);
  const pol: Pol = kind === 'emw' ? ((phys.settings as { polarization?: Pol } | undefined)?.polarization ?? (() => { throw new Error('emw-2d: settings.polarization (TM or TE) is required'); })()) : 'TM';
  const freqs = studyFrequencies(spec, ctx.study, kind);
  timer.start('assemble');
  // wavelength bound for the material table: one frequency (prepareRun evaluates at c0 / f) or per-frequency tables
  const atLambda = (ctx as RunContext & { materialsAt?: (lambda: number, notes?: string[]) => RunContext['materials'] }).materialsAt;
  // several frequencies: the masks and the background test read the materials at the first one
  const md = media(kind === 'emw' && freqs.length > 1 && atLambda ? { ...ctx, materials: atLambda(C0 / freqs[0]!, []) } : ctx, kind, { wavelength: freqs.length === 1 || !!atLambda });
  const notes = [...md.notes];
  const grade = graded(ctx, kind, md);
  if (grade) notes.push(`${ctx.physicsId}: ${gradedOf(spec, ctx.physicsId).flatMap((e) => e.select).join(', ')}: ${kind === 'emw' ? 'the refractive index follows' : 'density and speed of sound follow'} the formula of the model; values of the material are used only for what has no formula`);
  const nc = nCells(mesh), nn = nNodes(mesh);
  const bcs = bcsOf(spec, ctx.physicsId);
  const unknown = bcs.filter((b) => !BC_TYPES[kind].includes(b.type));
  if (unknown.length) throw new Error(`unsupported BC types for the frequency-domain solver: ${unknown.map((b) => `${b.id} (${b.type})`).join(', ')}`);
  const cellPorts = bcs.some((b) => b.type === 'periodic') && bcs.some((b) => b.type === 'port');
  const centre = sideProblems(spec, ctx.physicsId, kind, 'centres');
  const portWhy = [...driveProblems(bcs, [ctx.study]), ...cellPortProblems(bcs), ...sourceProblems(spec, ctx.physicsId, kind), ...centre.reasons];
  if (portWhy.length) throw new Error(portWhy.join('; '));
  notes.push(...centre.notes);
  // PML cells
  const pmlCell = new Uint8Array(nc), R0 = new Float64Array(nc), ordArr = new Float64Array(nc);
  for (const b of bcs.filter((x) => x.type === 'pml')) {
    const doms = new Set(selectEntities(mesh.entities, 'domains', b.select));
    const s = (b.settings ?? {}) as { R0?: unknown; order?: number };
    const r0 = s.R0 !== undefined ? q(spec, s.R0, `${b.id}.R0`) : 1e-6, po = s.order ?? 2;
    for (let c = 0; c < nc; c++) if (md.mask[c] && doms.has(mesh.cells.domain[c]!)) { pmlCell[c] = 1; R0[c] = r0; ordArr[c] = po; }
  }
  const ringSet = (bcs.find((b) => b.type === 'pml')?.settings as { center?: unknown[] } | undefined)?.center;
  const ringAt = ringSet ? ([q(spec, ringSet[0], 'pml.center[0]'), q(spec, ringSet[1], 'pml.center[1]')] as const) : null;
  const pml: PmlModel | null = pmlCell.some((v) => v) ? (ringAt ? buildRing(mesh, md.mask, pmlCell, R0, ordArr, ringAt) : buildPml(mesh, md.mask, pmlCell, R0, ordArr)) : null;
  // plane wave
  const pwBc = bcs.find((b) => b.type === 'plane-wave');
  let pwDirs = [0], pwAmp = 0, bgCell = -1;
  if (pwBc) {
    const s = pwBc.settings as { direction?: unknown; directions?: unknown[]; amplitude: unknown };
    pwDirs = s.directions ? s.directions.map((d, i) => q(spec, d, `${pwBc.id}.directions[${i}]`)) : [q(spec, s.direction, `${pwBc.id}.direction`)];
    const ampUnit = kind === 'acoustics' ? 'Pa' : pol === 'TM' ? 'V/m' : 'A/m';
    const ampQ = s.amplitude;
    const unitStr = typeof ampQ === 'object' && ampQ !== null && 'unit' in ampQ ? String((ampQ as { unit: string }).unit) : null;
    if (unitStr && dimOf(unitStr).join() !== dimOf(ampUnit).join()) throw new Error(`${pwBc.id}.amplitude: unit '${unitStr}' is not ${ampUnit}`);
    pwAmp = q(spec, ampQ, `${pwBc.id}.amplitude`);
    const doms = new Set(selectEntities(mesh.entities, 'domains', pwBc.select));
    const mats = new Set<number>();
    for (let c = 0; c < nc; c++) if (md.mask[c] && doms.has(mesh.cells.domain[c]!)) { if (bgCell < 0) bgCell = c; mats.add(c); }
    if (bgCell < 0) throw new Error(`${pwBc.id}: the background selection has no cells of the physics`);
    if (grade && [...mats].some((c) => grade.cell[c])) throw new Error(mixedBackground(pwBc.id));
    for (const c of mats) {
      const same = kind === 'acoustics' ? md.rho[c] === md.rho[bgCell] && md.c[c] === md.c[bgCell] : md.epsRe[c] === md.epsRe[bgCell] && md.epsIm[c] === md.epsIm[bgCell] && md.mu[c] === md.mu[bgCell];
      if (!same) throw new Error(mixedBackground(pwBc.id));
    }
  }
  // facets per BC, Dirichlet facets
  const facetsOf = (b: BcLike) => facetsOn(mesh, b.select);
  const isDir = (b: BcLike) => (kind === 'acoustics' ? b.type === 'pressure' : (pol === 'TM' && b.type === 'pec') || (pol === 'TE' && b.type === 'pmc'));
  const dirFacets = bcs.filter(isDir).flatMap(facetsOf);
  if (pwBc) checkOpenBoundaries(mesh, md, kind, pmlCell, bgCell, bcs.filter((b) => b.type !== 'pml' && b.type !== 'plane-wave').flatMap(facetsOf), bcs.filter((b) => b.type === 'scattering').flatMap(facetsOf));
  // periodic (Floquet) cell: node classes of the periodic conditions (DevLog-050)
  const perBcs = bcs.filter((b) => b.type === 'periodic');
  const periodic = perBcs.length ? new PeriodicMap(mesh, perBcs.map((b) => {
    const sk = (b.settings as { k?: unknown } | undefined)?.k;
    return { id: b.id, facets: facetsOf(b), ...(sk !== undefined ? { k: q(spec, sk, `${b.id}.k`) } : {}) };
  })) : null;
  if (periodic && pwBc && periodic.kSetting.some((v) => v !== undefined)) notes.push('periodic: the plane wave sets the Bloch wave vector; the k settings of the periodic conditions are not used');
  const portBcs = bcs.filter((b) => b.type === 'port');
  const driven = drivenPorts(portBcs), exciteIdx = Math.max(0, portBcs.indexOf(driven[0]!));
  const portDefs: PortDef[] = portBcs.map((b) => {
    const s = (b.settings ?? {}) as PortSettings;
    return { id: b.id, facets: facetsOf(b), nModes: s.nModes ?? 1, power: s.power !== undefined ? q(spec, s.power, `${b.id}.power`) : 1, excite: driven.includes(b), ...(s.phase !== undefined ? { phase: q(spec, s.phase, `${b.id}.phase`) } : {}) };
  });
  if (grade || pml?.ring) for (const p of portDefs) for (const c of besideFacets(mesh, md.mask, p.facets)) {
    if (grade?.cell[c]) throw new Error(`port '${p.id}': it touches a medium that follows a formula; put a uniform piece of guide in front of the port`);
    if (pml?.ring && pmlCell[c]) throw new Error(`port '${p.id}': it reaches into an absorbing ring; ports end before a ring, or in layers on the sides of a box`);
  }
  // line currents: the cell that holds the point, and the shape functions there
  const lines = bcs.filter((b) => b.type === 'line-current').map((b) => {
    const s = b.settings as { at: [unknown, unknown]; I: unknown; phase?: unknown }, x = q(spec, s.at[0], `${b.id}.at[0]`), y = q(spec, s.at[1], `${b.id}.at[1]`);
    const doms = new Set(selectEntities(mesh.entities, 'domains', b.select)), hit = locate(mesh, x, y, md.mask.map((v, c) => (v && doms.has(mesh.cells.domain[c]!) ? 1 : 0)));
    if (!hit) throw new Error(`line-current '${b.id}': the point (${x.toPrecision(4)}, ${y.toPrecision(4)}) m does not lie in the selected domains`);
    if (pmlCell[hit.cell]) throw new Error(`line-current '${b.id}': the point lies in an absorbing layer`);
    const k = NPC[mesh.cells.type], N = new Float64Array(k);
    shape(mesh.cells.type, hit.xi, N, new Float64Array(2 * k));
    return { cell: hit.cell, N, I: q(spec, s.I, `${b.id}.I`), phase: s.phase !== undefined ? q(spec, s.phase, `${b.id}.phase`) : 0 };
  });
  // beams that enter through an open side: one uniform medium along it
  const beams = new Map<string, Beam & { cell: number }>();
  for (const b of bcs) if (b.type === 'scattering' && (b.settings as { incoming?: unknown } | undefined)?.incoming !== undefined) {
    const cells = besideFacets(mesh, md.mask, facetsOf(b)), c0 = cells[0]!, same = (c: number) => (kind === 'acoustics' ? md.rho[c] === md.rho[c0] && md.c[c] === md.c[c0] : md.epsRe[c] === md.epsRe[c0] && md.mu[c] === md.mu[c0]);
    if (cells.some((c) => grade?.cell[c] || pmlCell[c] || md.epsIm[c] !== 0 || !same(c))) throw new Error(`scattering '${b.id}': an incoming beam needs one uniform medium without loss along the whole side, outside absorbing layers`);
    beams.set(b.id, { ...beamOf(spec, b.id, (b.settings as { incoming: Record<string, unknown> }).incoming, kind === 'acoustics' ? 'Pa' : pol === 'TM' ? 'V/m' : 'A/m'), cell: c0 });
  }
  timer.stop('assemble');
  // pattern (cells + dense port blocks) and nested-dissection symbolic analysis, shared by all frequencies
  const solver = timer.time('analyze', () => new Wave2DSolver(mesh, md.mask, pml, portDefs, dirFacets, { factor: opts.factor ?? null, periodic, ...(opts.envelopeMaxBytes !== undefined ? { envelopeMaxBytes: opts.envelopeMaxBytes } : {}) }));
  const orderPorts = cellPorts ? new OrderPorts(mesh, solver, portDefs, periodic!, bcs.filter((b) => b.type !== 'port' && b.type !== 'periodic').flatMap(facetsOf)) : null;
  const portAngle = (() => { const a = (portBcs[exciteIdx]?.settings as { angle?: unknown } | undefined)?.angle; return a !== undefined ? q(spec, a, `${portBcs[exciteIdx]!.id}.angle`) : 0; })();
  const fields: FieldData[] = [];
  const scalars: Solution['scalars'] = {};
  const extra: Array<Record<string, unknown>> = [];
  const U = kind === 'acoustics' ? 'p' : pol === 'TM' ? 'Ez' : 'Hz';
  const uUnit = kind === 'acoustics' ? 'Pa' : pol === 'TM' ? 'V/m' : 'A/m';
  const space = mesh.cells.type === 'tri6' ? 'H1P2' : 'H1P1';
  const multi = freqs.length > 1, turns = pwDirs.length > 1, nSteps = Math.max(freqs.length, pwDirs.length);
  if (kind === 'emw' && multi) notes.push(atLambda ? `materials: library values evaluated at lambda = c0 / f for each of the ${freqs.length} frequencies` : 'materials: one material evaluation for all frequencies (no per-wavelength evaluation available in this context)');
  const sfx = (i: number) => (nSteps > 1 ? `_${i}` : '');
  const noWave: string[] = []; let noWaveSteps = 0;
  let dofMax = 0, resMax = 0;
  const statsSolver = `complex supernodal LDL^T (${opts.factor ?? 'default'} front kernel, nested dissection, iterative refinement)`;
  const steps = turns ? { kind: 'param' as const, name: 'direction', values: Float64Array.from(pwDirs, (d) => (d * 180) / Math.PI), unit: 'deg' } : freqSteps(freqs);
  for (let fi = 0; fi < nSteps; fi++) {
    checkAbort(ctx.signal);
    const pwDir = pwDirs[turns ? fi : 0]!, f = freqs[turns ? 0 : fi]!;
    ctx.progress?.('solve', fi / nSteps, turns ? `direction ${((pwDir * 180) / Math.PI).toFixed(2)} deg` : `f = ${f.toPrecision(6)} Hz`, { of: nSteps });
    const omega = 2 * Math.PI * f;
    // several frequencies: library material values (n, kappa) re-evaluated at lambda = c0 / f (prepareRun materialsAt);
    // a single frequency keeps ctx.materials (already bound at c0 / f by prepareRun)
    let mdF = md;
    if (kind === 'emw' && multi && atLambda) {
      const mn: string[] = [];
      mdF = media({ ...ctx, materials: atLambda(C0 / f, mn) }, kind, { wavelength: true });
      for (const n of [...mn, ...mdF.notes]) if (!notes.includes(n)) notes.push(n);
    }
    if (mdF !== md && grade) for (let c = 0; c < nc; c++) if (grade.cell[c]) { mdF.epsRe[c] = md.epsRe[c]!; mdF.epsIm[c] = 0; }
    const C = coeffsAt(mdF, kind, pol, omega, grade, pmlCell);
    const fbcs: FacetBc[] = [];
    for (const b of bcs) {
      const fs = () => facetsOf(b);
      const s = (b.settings ?? {}) as Record<string, unknown>;
      switch (b.type) {
        case 'pml': case 'plane-wave': case 'port': case 'periodic': case 'line-current': break;
        case 'pec': case 'pmc': case 'pressure': {
          if (isDir(b)) {
            const val = b.type === 'pressure' ? q(spec, s.p, `${b.id}.p`) : 0;
            fbcs.push({ kind: 'dirichlet', id: b.id, facets: fs(), value: () => [val, 0], wall: true });
          } else fbcs.push({ kind: 'wall', id: b.id, facets: fs() });
          break;
        }
        case 'sound-hard': fbcs.push({ kind: 'wall', id: b.id, facets: fs() }); break;
        case 'scattering': {
          const o = (s.center as unknown[] | undefined)?.map((v, i) => q(spec, v, `${b.id}.center[${i}]`));
          const coef = (c: number, x: number, y: number): Cx => {
            // + j k a with k^2 = m / a of the medium there (complex); waves that spread from a centre: + (j k + 1 / (2 r)) a
            const { a, m } = coeffAt(C, c, x, y), kc = csqrtOut(cdivC(m, a)), jka = cmulC([0, 1], cmulC(kc, a));
            if (!o) return jka;
            const h = 1 / (2 * Math.hypot(x - o[0]!, y - o[1]!));
            return [jka[0] + h * a[0], jka[1] + h * a[1]];
          };
          const beam = beams.get(b.id), kB = beam ? Math.sqrt(C.mRe[beam.cell]! / C.aRe[beam.cell]!) : 0;
          // the condition holds for the field minus the beam: a dn u + coef u = a dn u_beam + coef u_beam
          fbcs.push({ kind: 'robin', id: b.id, facets: fs(), wall: false, coef, ...(beam ? { g: (c: number, x: number, y: number, nx: number, ny: number): Cx => {
            const f = beamAt(beam, kB, x, y), cu = cmulC(coef(c, x, y), f.u), a = C.aRe[c]!;
            return [a * (f.gx[0] * nx + f.gy[0] * ny) + cu[0], a * (f.gx[1] * nx + f.gy[1] * ny) + cu[1]];
          } } : {}) });
          break;
        }
        case 'impedance': {
          let coef: Cx;
          if (kind === 'acoustics') coef = [0, omega / q(spec, s.Z, `${b.id}.Z`)];
          else {
            const Zs: Cx = s.sigma !== undefined ? (() => { const r = Math.sqrt((omega * MU0) / (2 * q(spec, s.sigma, `${b.id}.sigma`))); return [r, r] as Cx; })()
              : [s.R !== undefined ? q(spec, s.R, `${b.id}.R`) : 0, s.X !== undefined ? q(spec, s.X, `${b.id}.X`) : 0];
            coef = pol === 'TM' ? cdivC([0, omega * MU0], Zs) : cmulC([0, omega * EPS0], Zs);
          }
          fbcs.push({ kind: 'robin', id: b.id, facets: fs(), wall: true, coef: () => coef });
          break;
        }
        case 'normal-velocity': {
          const v = q(spec, s.v, `${b.id}.v`);
          fbcs.push({ kind: 'neumann', id: b.id, facets: fs(), g: () => [0, omega * v] });
          break;
        }
        default: throw new Error(`BC '${b.id}': type '${b.type}' not supported`);
      }
    }
    const planeWave = pwBc ? { dir: pwDir, amp: pwAmp, aB: [C.aRe[bgCell]!, C.aIm[bgCell]!] as Cx, mB: [C.mRe[bgCell]!, C.mIm[bgCell]!] as Cx } : undefined;
    const powerC = kind === 'acoustics' ? 1 : pol === 'TM' ? MU0 : EPS0;
    // Bloch wave vector of a periodic cell: the incident plane wave's (tangential phase matching), else the conditions' k
    let bloch: { kRe: V2; kIm: V2 } | undefined;
    const cell = orderPorts ? orderPorts.at(C, omega, powerC, portAngle, notes) : null;
    if (cell) {
      bloch = { kRe: cell.kRe, kIm: [0, 0] };
      if (fi === 0) notes.push('periodic cell with ports: the wave vector along the period follows from the angle, the frequency and the index at the excited port; R + T + A = 1 holds on any mesh and is no measure of the discretisation error');
    } else if (periodic) {
      if (planeWave) {
        const kb = csqrtOut(cdivC(planeWave.mB, planeWave.aB)), cd = Math.cos(pwDir), sd = Math.sin(pwDir);
        bloch = { kRe: [kb[0] * cd, kb[0] * sd], kIm: [kb[1] * cd, kb[1] * sd] };
      } else bloch = { kRe: periodic.kFromReduced(periodic.kSetting.map((v) => v ?? 0)), kIm: [0, 0] };
      if (fi === 0) notes.push(`periodic cell: Bloch wave vector (${bloch.kRe[0].toPrecision(6)}, ${bloch.kRe[1].toPrecision(6)}) 1/m at the first frequency${planeWave ? ' (from the plane wave)' : ''}; reduced system solved by an envelope LU`);
    }
    const r = solver.solve({ omega, coeffs: C, bcs: fbcs, ports: cell ? [] : portDefs, ...(cell ? { portBlocks: cell.blocks } : {}), ...(planeWave ? { planeWave } : {}), ...(lines.length ? { points: lines.map((l) => ({ cell: l.cell, N: l.N, value: [omega * MU0 * l.I * Math.sin(l.phase), -omega * MU0 * l.I * Math.cos(l.phase)] as Cx })) } : {}), powerC, ...(bloch ? { bloch } : {}), ...(turns && fi < nSteps - 1 ? { keepFactor: true } : {}) });
    timer.add('assemble', r.timing.assemble); if (r.timing.ports > 0 && portDefs.length) timer.add('ports', r.timing.ports); timer.add('factor', r.timing.factor); timer.add('solve', r.timing.solve);
    for (const n of r.notes) if (!notes.includes(n)) notes.push(n);
    // a sweep across a cutoff keeps the steps that guide a wave; a study without any is refused
    if (r.noWave) { noWave.push(...r.noWave); if (++noWaveSteps === nSteps) throw new Error(noWave[0]!); }
    dofMax = Math.max(dofMax, nn); resMax = Math.max(resMax, r.relResidual);
    tellDirect(steps, fi, r.relResidual);
    if (r.nPerturbed > 0) notes.push(`f = ${f} Hz: ${r.nPerturbed} pivots perturbed in the ${periodic ? 'envelope LU' : 'LDL^T'} factor (refined residual ${r.relResidual.toExponential(2)})`);
    timer.start('post');
    const push = (name: string, unit: string, data: Float64Array, sp: FieldData['space'] = space, comps: 1 | 2 = 1) => fields.push({ name, unit, space: sp, components: comps, data, step: fi });
    push(`${U}_re`, uUnit, r.uRe); push(`${U}_im`, uUnit, r.uIm); push(`${U}_abs`, uUnit, Float64Array.from(r.uRe, (v, i) => Math.hypot(v, r.uIm[i]!)));
    if (r.usRe && r.usIm) { const a = r.usRe, b = r.usIm; push(`${U}_sc_re`, uUnit, a); push(`${U}_sc_im`, uUnit, b); push(`${U}_sc_abs`, uUnit, Float64Array.from(a, (v, i) => Math.hypot(v, b[i]!))); }
    // derived DG0 vectors from grad u at the cell centroid
    const der = derived(mesh, md.mask, C, r, kind, pol, omega);
    const [Dn, Du] = kind === 'acoustics' ? ['v', 'm/s'] : pol === 'TM' ? ['H', 'A/m'] : ['E', 'V/m'];
    push(`${Dn}_re`, Du, der.re, 'DG0', 2); push(`${Dn}_im`, Du, der.im, 'DG0', 2); push(`norm${Dn === 'v' ? 'V' : Dn}`, Du, der.norm, 'DG0');
    if (kind === 'emw') fields.push(...permittivityFields(md.epsRe, md.epsIm, md.mask, fi));
    scalars[`freq${sfx(fi)}`] = { value: f, unit: 'Hz' };
    if (turns) scalars[`direction${sfx(fi)}`] = { value: (pwDir * 180) / Math.PI, unit: 'deg' };
    // power per unit depth that each line current gives to the field, -Re(E conj(I)) / 2: finite, although E itself is not
    lines.forEach((l, i) => {
      let er = 0, ei = 0;
      l.N.forEach((v, a) => { const n = mesh.cells.conn[NPC[mesh.cells.type] * l.cell + a]!; er += v * r.uRe[n]!; ei += v * r.uIm[n]!; });
      scalars[`P_line_${i + 1}${sfx(fi)}`] = { value: -(l.I * (er * Math.cos(l.phase) + ei * Math.sin(l.phase))) / 2, unit: 'W/m' };
    });
    const rec: Record<string, unknown> = { f, ...(turns ? { direction: pwDir } : {}) };
    // ports
    r.ports.forEach((pr, pi) => pr.modes.slice(0, portDefs[pi]!.nModes).forEach((m, k) => {
      scalars[`beta_${pi + 1}_${k}${sfx(fi)}`] = { value: m.beta[0], unit: '1/m' };
      if (kind === 'emw') scalars[`neff_${pi + 1}_${k}${sfx(fi)}`] = { value: m.beta[0] / (omega / C0), unit: '1' };
    }));
    if (cell) {
      const o = cell.read(r.uRe, r.uIm, r.lossForm!);
      const put = (name: string, value: number, unit = '1') => { scalars[`${name}${sfx(fi)}`] = { value, unit }; };
      put('R', o.R); if (o.T !== null) put('T', o.T); put('A', o.A);
      put('kx', o.kt, '1/m'); put('P_in', o.Pin, 'W/m');
      const shown = new Set([-1, 0, 1]);
      for (const p of o.ports) for (const x of p.orders) if (x.propagating) shown.add(x.m);
      for (const p of o.ports) {
        const n = p.excited ? 'R' : 'T', zero = p.orders.find((x) => x.m === 0)!;
        for (const x of p.orders) if (shown.has(x.m)) put(`${n}_${orderKey(x.m)}`, x.power);
        put(`${n.toLowerCase()}_re`, zero.amp[0]); put(`${n.toLowerCase()}_im`, zero.amp[1]);
      }
      rec.orders = { ...o, ports: o.ports.map((p) => ({ ...p, orders: p.orders.filter((x) => shown.has(x.m)) })) };
    }
    if (r.S) {
      const nk = r.S.keys.length;
      for (let i = 0; i < nk; i++) for (let j = 0; j < nk; j++) {
        const a = r.S.keys[i]!, b = r.S.keys[j]!;
        const base = `S${a.port + 1}${b.port + 1}${a.mode || b.mode ? `_${a.mode}${b.mode}` : ''}`;
        const re = r.S.re[i * nk + j]!, im = r.S.im[i * nk + j]!, ab = Math.hypot(re, im);
        scalars[`${base}_re${sfx(fi)}`] = { value: re, unit: '1' };
        scalars[`${base}_im${sfx(fi)}`] = { value: im, unit: '1' };
        scalars[`${base}_abs${sfx(fi)}`] = { value: ab, unit: '1' };
        scalars[`${base}_dB${sfx(fi)}`] = { value: 20 * Math.log10(ab), unit: '1' };
        scalars[`${base}_phase${sfx(fi)}`] = { value: Math.atan2(im, re), unit: 'rad' };
      }
      if (r.Pin !== undefined) scalars[`P_in${sfx(fi)}`] = { value: r.Pin, unit: 'W/m' };
      if (r.Pout) {
        r.Pout.forEach((P, pi) => { scalars[`P_out_${pi + 1}${sfx(fi)}`] = { value: P, unit: 'W/m' }; });
        scalars[`P_rest${sfx(fi)}`] = { value: r.Pin! - r.Pout.reduce((a, b) => a + b, 0), unit: 'W/m' };
      }
      if (r.srcPower) r.srcPower.forEach((P, pi) => { scalars[`P_src_${pi + 1}${sfx(fi)}`] = { value: P, unit: 'W/m' }; });
      rec.S = { keys: r.S.keys.map((k) => ({ port: portDefs[k.port]!.id, mode: k.mode })), re: Array.from(r.S.re), im: Array.from(r.S.im) };
      rec.beta = r.ports.map((pr) => pr.modes.slice(0, 8).map((m) => m.beta));
      if (r.srcPower) rec.srcPower = r.srcPower;
    }
    // scattering width
    if (planeWave && r.usRe && r.usIm && periodic && fi === 0) notes.push('scattering width: not computed in a periodic cell');
    if (planeWave && r.usRe && r.usIm && !periodic) {
      const kb = csqrtOut(cdivC(planeWave.mB, planeWave.aB));
      if (Math.abs(kb[1]) > 1e-12 * kb[0]) notes.push('scattering width: lossy background, not computed');
      else {
        const nAng = 360;
        const angles = new Float64Array(nAng + 2);
        for (let i = 0; i < nAng; i++) angles[i] = (2 * Math.PI * i) / nAng;
        angles[nAng] = pwDir; angles[nAng + 1] = pwDir + Math.PI;
        const box = pml ? pml.inner : cellBox(mesh, md.mask)!;
        // an absorbing boundary that is not a box (a circle): the integration band must close inside it
        const t = Math.min(1, ...fbcs.filter((b) => b.kind === 'robin' && !b.wall).flatMap((b) => b.facets).map((f) => { const kf = NPC[mesh.facets.type]; return Math.min(...Array.from({ length: kf }, (_, a) => { const n = mesh.facets.conn[kf * f + a]!; return boxDistance(box, mesh.nodes[2 * n]!, mesh.nodes[2 * n + 1]!); })); }));
        // the same for an absorbing ring: its points closest to the box centre
        let tr = t;
        if (pml?.ring) for (let c = 0; c < nc; c++) if (pmlCell[c]) for (let a = 0; a < 3; a++) { const n = mesh.cells.conn[NPC[mesh.cells.type] * c + a]!; tr = Math.min(tr, boxDistance(box, mesh.nodes[2 * n]!, mesh.nodes[2 * n + 1]!)); }
        const inner = tr > 1 - 1e-6 ? box : shrink(box, tr);
        const scat: number[] = [];
        const kk = NPC[mesh.cells.type];
        const differs = (c: number) => !!grade?.cell[c] || C.aRe[c] !== planeWave.aB[0] || C.aIm[c] !== planeWave.aB[1] || C.mRe[c] !== planeWave.mB[0] || C.mIm[c] !== planeWave.mB[1];
        for (let c = 0; c < nc; c++) if (md.mask[c] && !pmlCell[c] && differs(c)) for (let a = 0; a < 3; a++) { const n = mesh.cells.conn[kk * c + a]!; scat.push(mesh.nodes[2 * n]!, mesh.nodes[2 * n + 1]!); }
        for (const fb of fbcs) if (fb.kind !== 'robin' || fb.wall) for (const fct of fb.facets) {
          const kf = NPC[mesh.facets.type];
          for (let a = 0; a < kf; a++) { const n = mesh.facets.conn[kf * fct + a]!; const x = mesh.nodes[2 * n]!, y = mesh.nodes[2 * n + 1]!; if (x > inner.x0 && x < inner.x1 && y > inner.y0 && y < inner.y1) scat.push(x, y); }
        }
        if (!scat.length) notes.push('scattering width: no scatterer found (no cells differ from the background and no walls inside the non-PML box)');
        else {
          let ff: ReturnType<typeof farField> | null = null;
          try { ff = farField({ mesh, active: md.mask, notBackground: (c) => !!pmlCell[c] || differs(c), usRe: r.usRe, usIm: r.usIm, k: kb[0], amp: pwAmp, inner, scatPts: Float64Array.from(scat), angles }); }
          catch (e) { const msg = `${(e as Error).message}; scattering width not computed`; if (!notes.includes(msg)) notes.push(msg); }
          if (ff) {
            let tot = 0; for (let i = 0; i < nAng; i++) tot += ff.sigma[i]!;
            scalars[`sigma2d_fwd${sfx(fi)}`] = { value: ff.sigma[nAng]!, unit: 'm' };
            scalars[`sigma2d_back${sfx(fi)}`] = { value: ff.sigma[nAng + 1]!, unit: 'm' };
            scalars[`sigma2d_total${sfx(fi)}`] = { value: tot / nAng, unit: 'm' };
            rec.farField = { phi: Array.from(angles.subarray(0, nAng)), sigma2d: Array.from(ff.sigma.subarray(0, nAng)), band: ff.bandQ, bandCells: ff.nBandCells };
          }
        }
      }
    }
    extra.push(rec);
    timer.stop('post');
    tellStep(ctx.progress, steps, fi, scalars);
  }
  endDirect();
  const sol = await makeSolution({
    mesh, spec, fields, steps, scalars,
    stats: { dof: dofMax, nnz: solver.pat.nnz, residual: resMax, solver: statsSolver },
    timer,
  });
  attachMesh(sol, mesh);
  const out = sol as Solution & { wave2d: unknown; notes?: string[]; normalization?: string };
  out.wave2d = { kind, polarization: kind === 'emw' ? pol : undefined, field: U, freqs, perFrequency: extra, pml: pml ? { inner: pml.inner, outer: pml.outer } : null };
  if (notes.length) out.notes = notes;
  out.normalization = WAVE2D_NORMALIZATION;
  return out;
}

/**
 * Plane wave (scattered field): an exterior boundary of the physics without a condition acts on the scattered field,
 * which is consistent only next to the background medium (DevLog-042 s.7.7, O7). Next to another medium (outside PML)
 * it is rejected: the user must say what the boundary is.
 */
function checkOpenBoundaries(mesh: Mesh, md: Media, kind: Kind, pmlCell: Uint8Array, bgCell: number, listed: number[], absorbing: number[] = []): void {
  const k = NPC[mesh.cells.type], nc = nCells(mesh), nn = nNodes(mesh);
  const key = (v0: number, v1: number) => Math.min(v0, v1) * nn + Math.max(v0, v1);
  const edgeCell = new Map<number, number>();   // edge -> adjacent active cell, -1 when shared by two
  for (let c = 0; c < nc; c++) {
    if (!md.mask[c]) continue;
    for (let a = 0; a < 3; a++) {
      const e = key(mesh.cells.conn[k * c + a]!, mesh.cells.conn[k * c + ((a + 1) % 3)]!);
      edgeCell.set(e, edgeCell.has(e) ? -1 : c);
    }
  }
  const covered = new Set(listed);
  const sameMedium = (c: number) => (kind === 'acoustics' ? md.rho[c] === md.rho[bgCell] && md.c[c] === md.c[bgCell]
    : md.epsRe[c] === md.epsRe[bgCell] && md.epsIm[c] === md.epsIm[bgCell] && md.mu[c] === md.mu[bgCell]);
  const kf = NPC[mesh.facets.type], nf = mesh.facets.boundary.length;
  const bad: Beside = new Map();
  for (let f = 0; f < nf; f++) {
    if (covered.has(f)) continue;
    const c = edgeCell.get(key(mesh.facets.conn[kf * f]!, mesh.facets.conn[kf * f + 1]!));
    if (c === undefined || c < 0 || pmlCell[c] || sameMedium(c)) continue;
    const b = mesh.entities.boundaries[mesh.facets.boundary[f]!]?.id ?? `#${mesh.facets.boundary[f]}`;
    const d = mesh.entities.domains[mesh.cells.domain[c]!]?.id ?? `#${mesh.cells.domain[c]}`;
    addBeside(bad, b, d);
  }
  // first-order absorbing (scattering) facets next to another medium: the condition acts on the scattered field with
  // that medium's wavenumber, but there u_s also carries the incident-field correction of the cell: ill-posed
  // (DevLog-050 s.1.7), so it is rejected like an open boundary
  const absorbBad: Beside = new Map();
  for (const f of absorbing) {
    const c = edgeCell.get(key(mesh.facets.conn[kf * f]!, mesh.facets.conn[kf * f + 1]!));
    if (c === undefined || c < 0 || pmlCell[c] || sameMedium(c)) continue;
    const b = mesh.entities.boundaries[mesh.facets.boundary[f]!]?.id ?? `#${mesh.facets.boundary[f]}`;
    const d = mesh.entities.domains[mesh.cells.domain[c]!]?.id ?? `#${mesh.cells.domain[c]}`;
    addBeside(absorbBad, b, d);
  }
  const why = besideProblem(absorbBad, bad, kind);
  if (why) throw new Error(why);
}

const cmulC = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdivC = (a: Cx, b: Cx): Cx => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };

/** Active cells beside the facets, one per facet. */
function besideFacets(mesh: Mesh, mask: Uint8Array, facets: readonly number[]): number[] {
  const k = NPC[mesh.cells.type], kf = NPC[mesh.facets.type], nn = nNodes(mesh), key = (a: number, b: number) => Math.min(a, b) * nn + Math.max(a, b);
  const want = new Set(facets.map((f) => key(mesh.facets.conn[kf * f]!, mesh.facets.conn[kf * f + 1]!))), out: number[] = [];
  for (let c = 0; c < mask.length; c++) if (mask[c]) for (let a = 0; a < 3; a++) if (want.has(key(mesh.cells.conn[k * c + a]!, mesh.cells.conn[k * c + ((a + 1) % 3)]!))) out.push(c);
  return out;
}

/** DG0 derived vectors from grad u at the centroid: TM H = (j a / (omega mu0)) (du/dy, -du/dx); TE E = (-j a / (omega eps0)) (du/dy, -du/dx); acoustics v = (j a / omega) grad p. */
function derived(mesh: Mesh, mask: Uint8Array, C: Coeffs, r: FreqResult, kind: Kind, pol: Pol, omega: number): { re: Float64Array; im: Float64Array; norm: Float64Array } {
  const k = NPC[mesh.cells.type], nc = nCells(mesh);
  const rule = { dim: 2, n: 1, pts: Float64Array.of(1 / 3, 1 / 3), wts: Float64Array.of(0.5) };
  const tab = shapeTable(mesh.cells.type, rule);
  const X = new Float64Array(2 * k), G = new Float64Array(2 * k);
  const re = new Float64Array(2 * nc), im = new Float64Array(2 * nc), norm = new Float64Array(nc);
  for (let c = 0; c < nc; c++) {
    if (!mask[c]) continue;
    gatherX(mesh.nodes, 2, mesh.cells.conn, c, k, X);
    physGrad(tab, 0, X, 2, G);
    let gxr = 0, gxi = 0, gyr = 0, gyi = 0;
    for (let a = 0; a < k; a++) {
      const n = mesh.cells.conn[k * c + a]!;
      gxr += G[2 * a]! * r.uRe[n]!; gxi += G[2 * a]! * r.uIm[n]!; gyr += G[2 * a + 1]! * r.uRe[n]!; gyi += G[2 * a + 1]! * r.uIm[n]!;
    }
    const a: Cx = [C.aRe[c]!, C.aIm[c]!];
    let fac: Cx, vx: Cx, vy: Cx;
    if (kind === 'acoustics') { fac = cmulC([0, 1 / omega], a); vx = [gxr, gxi]; vy = [gyr, gyi]; }
    else { fac = cmulC([0, pol === 'TM' ? 1 / (omega * MU0) : -1 / (omega * EPS0)], a); vx = [gyr, gyi]; vy = [-gxr, -gxi]; }
    const ex = cmulC(fac, vx), ey = cmulC(fac, vy);
    re[2 * c] = ex[0]; im[2 * c] = ex[1]; re[2 * c + 1] = ey[0]; im[2 * c + 1] = ey[1];
    norm[c] = Math.hypot(ex[0], ex[1], ey[0], ey[1]);
  }
  return { re, im, norm };
}

export const emw2dModule: PhysicsModule = {
  type: 'emw-2d',
  dims: ['2d'],
  readiness(spec, physicsId, study) {
    let reasons: string[] = [];
    try { reasons = wave2dReadiness(spec as Spec, physicsId, 'emw', study); } catch (e) { reasons = [(e as Error).message]; }
    return { ready: reasons.length === 0, reasons };
  },
  async run(ctx: RunContext) { if (ctx.study.type !== 'frequency') { const no = drivenOnly(ctx.spec, ctx.physicsId); if (no.length) throw new Error(no.join('; ')); } return ctx.study.type === 'eigen' && hasPml(physicsNode(ctx.spec, ctx.physicsId).bcs as BcLike[] | undefined) ? solveResonances(ctx) : ctx.study.type === 'eigen' || ctx.study.type === 'bands' ? solveEmwEigen(ctx) : solveWave2D(ctx, 'emw'); },
};

/** Acoustics frequency study (dispatched from acoustics/index.ts). */
export const solveAcousticsFrequency = (ctx: RunContext) => solveWave2D(ctx, 'acoustics');
