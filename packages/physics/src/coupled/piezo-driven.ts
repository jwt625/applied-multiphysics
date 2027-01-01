// SPDX-License-Identifier: GPL-3.0-or-later
// Driven piezoelectric response over frequency: complex displacement and potential, and per terminal the voltage, the
// charge, the current and the admittance matrix. Same assembly, unknowns and models as piezo.ts; time factor
// exp(+i omega t), all values are peak amplitudes:
//   [[K_uu (1 + i eta) - omega^2 M, K_uV], [K_uV^T, -K_VV (1 - i tanD)]] [u; V] = [F; -Q].
// Per frequency the matrix is factored once with the voltage of every electrode given. One volt on each terminal in turn
// (the others at 0 V, forces off) gives the charges C_ij(omega) of the body and Y = i omega C; one more solve holds the
// forces, given displacements and given potentials. The drives and the lumped elements (terminals.ts) then fix the
// terminal voltages in a dense system of the size of the number of terminals, and the fields are the sum with these
// voltages. The elements never enter the matrix of the body; the eigen study takes them into its matrix instead, so the
// two are independent of each other. Without losses the matrix is real (LDL^T), and Y is imaginary exactly.
// Periodic sides (periodic.ts), absorbing layers (layer.ts), a damped density (damped.ts; its power counts in P_loss) and stresses (stress.ts) are optional. With a wavevector the
// matrix is neither symmetric nor Hermitian: complex LU of the periodic 2D waves. A solid without potential is the same
// problem without dielectric cells. A fluid around the body adds its pressure to the same matrix (fluid.ts).

import { analyze } from '@amp/core/la/sparse';
import { SupernodalLDLT } from '@amp/core/la/ldlt';
import { makeFactor } from '@amp/core/la/ldlt-select';
import { FRESH } from '@amp/spec/fresh';
import type { FieldData, RunContext, Solution } from '@amp/spec/types';
import { requireHeld } from '../common/determined.ts';
import { facetNodes, facetsOn, nNodes } from '../common/mesh.ts';
import { tellFactor } from '../common/memory.ts';
import { cellOrder, restrict, type Csr } from '../common/scalar.ts';
import { StageTimer, attachMesh, checkAbort, makeSolution, scalar } from '../common/solution.ts';
import { endDirect, freqSteps, tellDirect, tellStep } from '../common/step-results.ts';
import { jacobiScale, scaleSym } from './assemble.ts';
import { EnvelopeLU } from '../wave2d/lu.ts';
import { addFluid, requireDryLayers, type DrivenFluid } from './fluid.ts';
import { assembleLayers, LAYER_SLOPE, bodyWeight, layerFlux, layerFrame, layerPatterns, layerSlope, layersBack } from './layer.ts';
import { assemblePiezo, centrePotential, holdPotentials, type PiezoProblem } from './piezo.ts';
import { drivenStress } from './stress.ts';
import { DECAYING_MODES, sectionModes, sectionOf, type Section, type SectionMode, type SolidPort } from './section-modes.ts';
import { cadd, cmul, parallelY, seriesZ, solveDense, type Cx, type Rlc } from './terminals.ts';

/** Largest residual, relative to the load, that a solve may leave. */
const LIMIT = 1e-8;
export const PIEZO_DRIVEN_NORMALIZATION = 'peak amplitudes of the time factor exp(+i omega t); terminal currents flow into the electrode';

/** Terminal of a driven run. Exactly one of V, Q, I, or none (no source); `phase` (rad): the source is V exp(i phase). 2D: charges, currents and elements per metre. */
export interface DrivenTerminal { id: string; select: string[]; V?: number; Q?: number; I?: number; phase?: number; series?: Rlc; parallel?: Rlc }
/** Share of the power of the wave that comes in up to which the sum over all modes may differ from it without a note. */
const POWER_GAP = 0.01;
export interface PiezoDrivenProblem extends Omit<PiezoProblem, 'floating' | 'study' | 'strains'> {
  terminals: DrivenTerminal[];
  freqs: number[];
  /** out-of-plane length (m) of a 2D body: charges, currents and admittances are reported for it; absent: per metre */
  length?: number;
  /** also return the complex stress: all components, or those named (sxx, ...) */
  stress?: boolean | string[];
  ports?: SolidPort[];
  /** fluid that touches the body: pressure, absorbing layers, incident plane wave */
  fluid?: DrivenFluid;
  /** name in messages (default piezo) */
  who?: string;
  progress?: RunContext['progress'];
}

/** Voltages of the terminals from the charges of the body, Q = C V + Q0, and what is connected to them. */
export function terminalVoltages(ts: readonly DrivenTerminal[], C: Cx[][], Q0: readonly Cx[], w: number): Cx[] {
  return solveDense(ts.map((t, i) => {
    const Yp = parallelY(t.parallel ?? {}, w);
    if (t.V !== undefined) {
      // V + Zs (i w Q + Yp V) = source
      const Zs = seriesZ(t.series ?? {}, w), f = cmul(Zs, [0, w]), one = cadd([1, 0], cmul(Zs, Yp));
      return ts.map((_, j) => { const a = cmul(f, C[i]![j]!); return i === j ? cadd(one, a) : a; });
    }
    // Q + Yp V / (i w) = charge of the source
    const p = cmul(Yp, [0, -1 / w]);
    return ts.map((_, j) => (i === j ? cadd(C[i]![j]!, p) : C[i]![j]!));
  }), ts.map((t, i): Cx => {
    const q0 = Q0[i]!, c = t.phase ? Math.cos(t.phase) : 1, s = t.phase ? Math.sin(t.phase) : 0;
    if (t.V !== undefined) { const f = cmul(cmul(seriesZ(t.series ?? {}, w), [0, w]), q0); return [t.V * c - f[0], t.V * s - f[1]]; }
    const q = t.I !== undefined ? -t.I / w : 0;   // I = i w Q
    return [(t.Q ?? 0) * c - q * s - q0[0], (t.Q ?? 0) * s + q * c - q0[1]];
  }));
}

const PREFIX: Array<[number, string]> = [[1e9, 'GHz'], [1e6, 'MHz'], [1e3, 'kHz'], [1, 'Hz']];
/** the first frequencies of a list, in units that read well */
const places = (at: readonly number[]): string => `${at.slice(0, 5).map((f) => { const [v, u] = PREFIX.find((x) => f >= x[0] * (1 - 1e-9)) ?? PREFIX[3]!; return `${Number((f / v).toPrecision(5))} ${u}`; }).join(', ')}${at.length > 5 ? ` and ${at.length - 5} more frequencies` : ''}`;

/** The end face of a port; refusals. */
function portSection(p: PiezoDrivenProblem, s: ReturnType<typeof assemblePiezo>, o: SolidPort, who: string): Section {
  const S = sectionOf(p, s, o.id, o.select, who), m = p.mesh;
  for (const v of facetNodes(m, S.facets)) if (s.floatOf[v]! >= 0) throw new Error(`${who}: port '${o.id}' touches the terminal '${p.terminals[s.floatOf[v]!]!.id}'; end the electrode before the port (ground may go on through it)`);
  for (const c of S.cells) {
    if (p.layers && p.layers.of[c]! >= 0) throw new Error(`${who}: port '${o.id}' ends an absorbing layer (pml), which already takes up the waves there. Remove the port, or remove the layer`);
    const mt = p.mats[p.matOf[c]!]!;
    if ((mt.eta ?? 0) > 0 || (mt.tanD ?? 0) > 0) throw new Error(`${who}: port '${o.id}' ends a material with losses; the waves of a port are those of a guide without loss. Set the loss there to 0, or use an absorbing layer`);
  }
  return S;
}
interface Guide { modes: SectionMode[]; travelling: number; proved: boolean; come: { q: CVec2; f: CVec2; amp: Cx } | null }
interface CVec2 { re: Float64Array; im: Float64Array }
function portModes(S: Section, o: SolidPort, w: number, len: number, who: string, signal?: AbortSignal): Guide {
  const r = sectionModes(S, w, o.decaying ?? DECAYING_MODES, signal), c = o.incident;
  if (!c) return { ...r, come: null };
  const m = r.modes[c.mode - 1];
  if (!m?.travelling) throw new Error(`${who}: port '${o.id}': mode ${c.mode} is to come in, but ${r.travelling === 0 ? 'no mode travels' : r.travelling === 1 ? 'only 1 mode travels' : `only ${r.travelling} modes travel`} at ${places([w / (2 * Math.PI)])}`);
  const h = Math.sqrt(c.P / len), amp: Cx = [h * Math.cos(c.phase ?? 0), h * Math.sin(c.phase ?? 0)], by = (x: CVec2): CVec2 => ({ re: x.re.map((v, i) => v * amp[0] - x.im[i]! * amp[1]), im: x.im.map((v, i) => v * amp[0] + x.re[i]! * amp[1]) });
  return { ...r, come: { q: by(m.q0), f: by(m.f0), amp } };
}

/** Adds the waves of the ports to solutions with free end faces. On each face the load is sum a_n f_n + f_in, and for every mode m
 *  f_-m^T (u - sum a_n q_n - q_in) = 0 (section-modes.ts). Returns the amplitudes for each solution. */
function endWaves(S: readonly Section[], G: readonly Guide[], sols: Array<{ x: Float64Array; y: Float64Array }>, loadedAt: number, solve: (re: Float64Array, im: Float64Array) => [Float64Array, Float64Array],
  b: { row: (i: number, x: Float64Array, y: Float64Array) => Cx; inv: Int32Array; scale: Float64Array; n: number; load: (k: number) => CVec2 | null }): { a: Cx[][]; residual: number } {
  const nf = b.inv.length, list = G.flatMap((g, k) => g.modes.map((m) => ({ ...FRESH, m, k })));
  const full = (re: Float64Array, im: Float64Array): { x: Float64Array; y: Float64Array } => { const br = new Float64Array(nf), bi = new Float64Array(nf); for (let j = 0; j < nf; j++) { br[j] = re[b.inv[j]!]! * b.scale[j]!; bi[j] = im[b.inv[j]!]! * b.scale[j]!; } const [u, v] = solve(br, bi), x = new Float64Array(b.n), y = new Float64Array(b.n); for (let j = 0; j < nf; j++) { x[b.inv[j]!] = u[j]! * b.scale[j]!; y[b.inv[j]!] = v[j]! * b.scale[j]!; } return { x, y }; };
  const add = (re: Float64Array, im: Float64Array, dofs: Int32Array, c: Cx, v: CVec2): void => { for (let i = 0; i < dofs.length; i++) { re[dofs[i]!]! += c[0] * v.re[i]! - c[1] * v.im[i]!; im[dofs[i]!]! += c[0] * v.im[i]! + c[1] * v.re[i]!; } };
  /** f_-m^T on the values of the body, or on a vector of the face */
  const test = (m: SectionMode, x: Float64Array, y: Float64Array, dofs?: Int32Array): Cx => { let r = 0, s = 0; for (let i = 0; i < m.f0.re.length; i++) { const j = dofs ? dofs[i]! : i, u = m.f0.re[i]!, v = m.f0.im[i]!; r += u * x[j]! - v * y[j]!; s += u * y[j]! + v * x[j]!; } return [r, s]; };
  const waves = list.map(({ m, k }) => { const re = new Float64Array(b.n), im = new Float64Array(b.n); add(re, im, S[k]!.dofs, [1, 0], m.f); return full(re, im); });
  const own = list.map((t) => list.map((o): Cx => (t.k === o.k ? test(t.m, o.m.q.re, o.m.q.im) : [0, 0])));
  const A = list.map((t, i) => waves.map((v, j): Cx => { const c = test(t.m, v.x, v.y, S[t.k]!.dofs); return [own[i]![j]![0] - c[0], own[i]![j]![1] - c[1]]; }));
  // rows of the decaying modes and of the travelling ones differ in size
  const size = A.map((r) => 1 / Math.max(...r.map((v) => Math.hypot(...v))));
  let residual = 0;
  const a = sols.map((X, k) => {
    const come = k === loadedAt, amp = list.map((): Cx => [0, 0]);
    let last = Infinity;
    for (let pass = 0; pass < 4; pass++) {
      const rhs = list.map((t, i): Cx => {
        let c = test(t.m, X.x, X.y, S[t.k]!.dofs);
        const g = G[t.k]!.come;
        if (come && g) { const v = test(t.m, g.q.re, g.q.im); c = [c[0] - v[0], c[1] - v[1]]; }
        for (let j = 0; j < list.length; j++) { const v = cmul(own[i]![j]!, amp[j]!); c = [c[0] - v[0], c[1] - v[1]]; }
        return [c[0] * size[i]!, c[1] * size[i]!];
      });
      const d = solveDense(A.map((r, i) => r.map((v): Cx => [v[0] * size[i]!, v[1] * size[i]!])), rhs);
      d.forEach((c, j) => { amp[j] = cadd(amp[j]!, c); const v = waves[j]!; for (let i = 0; i < b.n; i++) { X.x[i]! += c[0] * v.x[i]! - c[1] * v.y[i]!; X.y[i]! += c[0] * v.y[i]! + c[1] * v.x[i]!; } });
      // near a resonance of the body with free ends large parts cancel: what is left of the load is solved again
      const f = b.load(k), re = f ? f.re.slice() : new Float64Array(b.n), im = f?.im ? f.im.slice() : new Float64Array(b.n);
      list.forEach((o, j) => add(re, im, S[o.k]!.dofs, amp[j]!, o.m.f));
      let top = 0, left = 0;
      for (let j = 0; j < nf; j++) { const i = b.inv[j]!, r = b.row(i, X.x, X.y); top += (re[i]! ** 2 + im[i]! ** 2) * b.scale[j]! ** 2; re[i]! -= r[0]; im[i]! -= r[1]; left += (re[i]! ** 2 + im[i]! ** 2) * b.scale[j]! ** 2; }
      const now = Math.sqrt(left / (top || 1));
      if (pass === 3 || now < 1e-12 || now > 0.3 * last) { residual = Math.max(residual, Math.min(now, last)); break; }
      last = now;
      const c = full(re, im);
      for (let i = 0; i < b.n; i++) { X.x[i]! += c.x[i]!; X.y[i]! += c.y[i]!; }
    }
    return amp;
  });
  return { ...FRESH, a, residual };
}

export async function solvePiezoDriven(p: PiezoDrivenProblem): Promise<Solution & { detail: Record<string, unknown> }> {
  const timer = new StageTimer(), m = p.mesh, dim = m.dim, nn = nNodes(m), nComp = dim + 1, ts = p.terminals, nt = ts.length, who = p.who ?? 'piezo';
  for (const f of p.freqs) if (!(f > 0)) throw new Error(`${who}: a frequency study needs frequencies above zero; use a stationary study for the static response`);
  for (const t of ts) if ([t.V, t.Q, t.I].filter((x) => x !== undefined).length > 1) throw new Error(`terminal '${t.id}': give one of V, Q and I`);
  for (const t of ts) if (t.series && t.V === undefined) throw new Error(`terminal '${t.id}': elements in series lie between a voltage source and the terminal; give V (0 V for a connection to ground)`);
  timer.start('assemble');
  const dry = assemblePiezo({ ...p, floating: ts.map((t) => ({ id: t.id, select: t.select })), study: { kind: 'frequency' } });
  // the sections of the ports come first: they need the potential without a held node
  const ports = p.ports ?? [];
  if (ports.length && (dry.turn || p.fluid || p.damped)) throw new Error(`${who}: ${dry.turn ? 'ports of a solid cannot be used with periodic sides at a wavevector' : p.fluid ? "ports of a solid cannot be used while a fluid touches it: the waves of a port are those of a guide in vacuum, and part of the wave would run on in the fluid. End the guide with an absorbing layer (pml), or leave the fluid out of the study" : 'ports of a solid need a body without loss, so they cannot be used with a damped density'}`);
  const sections = ports.map((o) => portSection(p, dry, o, who));
  const taken = new Map<number, string>();
  sections.forEach((S, k) => { for (const e of S.facets) { const o = taken.get(e); if (o !== undefined) throw new Error(`${who}: ports '${o}' and '${ports[k]!.id}' cover the same face; every end of the body takes one port`); taken.set(e, ports[k]!.id); } });
  // a potential without any electrode is free by a constant: with a potential that does not repeat at every wavevector, with ports always
  const bodies = (p.openPotential && dry.turn) || (ports.length && !nt) ? holdPotentials(p, dry) : null;
  if (p.fluid && p.layers) requireDryLayers(m, p.fluid, p.solid, p.layers);
  const W = p.fluid ? addFluid(m, p.solid, dry, p.fluid) : null, s = W ? W.sys : dry;
  const { map, n, pat, K, KI, M, MI, F, FI, val, valI, elect, turn } = s, fixed = Uint8Array.from(s.fixed);
  for (const g of s.floatDof) fixed[g] = 1;
  // every separate dielectric body needs a tie to ground: an electrode with a voltage, or a terminal with an element to ground
  const held = new Uint8Array(nn);
  for (let v = 0; v < nn; v++) { const g = map[nComp * v + dim]!, t = s.floatOf[v]!; if (g >= 0 && (t >= 0 ? ts[t]!.V !== undefined || !!ts[t]!.parallel : fixed[g])) held[v] = 1; }
  if (!turn) requireHeld(m, p.dielectric, held, (place) => `piezo: nothing fixes the potential${place}: no ground, potential, terminal with a voltage or terminal with a parallel element touches it`, ts.map((t) => facetNodes(m, facetsOn(m, t.select))));
  const free = Uint8Array.from(fixed, (f) => (f ? 0 : 1)), R = restrict(pat, K, free), nf = R.pat.n;
  const L = p.layers ?? null, frame = L ? layerFrame(p, L, s.ties?.lattice ?? [], [{ id: 'ground', select: p.ground, V: 0 }, ...p.potentials, ...ts.map((t) => ({ id: t.id, select: t.select }))]) : null;
  const on = L ? layerPatterns(p, s, L) : [];
  // the scale takes the layer at the first frequency along, and the fluid; without them it is that of K
  const dsc = jacobiScale(R.pat, L || W ? restrict(pat, [...(L ? assembleLayers(p, turn, on, L, frame!, 2 * Math.PI * p.freqs[0]!).map((l) => ({ ...FRESH, on: l.on, re: l.Kr })) : []), ...(W ? W.parts(2 * Math.PI * p.freqs[0]!) : [])].reduce((a, l) => { l.on.src.forEach((g, z) => { a[g]! += l.re[z]!; }); return a; }, K.slice()), free).val : R.val), Ks = scaleSym(R.pat, R.val, dsc), Ms = scaleSym(R.pat, restrict(pat, M, free).val, dsc);
  const Is = KI ? scaleSym(R.pat, restrict(pat, KI, free).val, dsc) : null, Js = MI ? scaleSym(R.pat, restrict(pat, MI, free).val, dsc) : null;
  timer.stop('assemble');
  const sym = turn ? null : timer.time('analyze', () => analyze(R.pat)), lu = turn ? timer.time('analyze', () => new EnvelopeLU(R.pat)) : null, complex = !!KI || !!L || !!W;
  // L and U of the whole envelope, two doubles per entry
  if (lu) tellFactor(nf, 32 * lu.envelope + 16 * nf);
  // the solve behind the forces, given displacements and potentials, when there are any
  const loaded = !!p.fluid?.wave || ports.some((o) => o.incident) || [F, FI].some((v) => v?.some((x) => x !== 0)) || [val, valI].some((v) => v?.some((x, i) => x !== 0 && fixed[i] === 1));
  const given: Float64Array[] = s.floatDof.map((g) => { const x = new Float64Array(n); x[g] = 1; return x; });
  if (loaded) given.push(val);

  const steps = p.freqs, multi = steps.length > 1, len = p.length ?? 1, per = dim === 2 && p.length === undefined ? '/m' : '';
  const space = cellOrder(m) === 2 ? 'H1P2' : 'H1P1', tagU = p.tags ? { physics: p.tags.u } : {}, tagV = p.tags ? { physics: p.tags.V } : {};
  const fields: FieldData[] = [], scalars: Solution['scalars'] = {}, notes: string[] = [];
  const matrices: Array<{ f: number; Y: Cx[][]; V: Cx[] }> = [];
  let worst = 0, near = 0, soft = 0;
  const gaps: Array<{ f: number; gap: number }> = [];
  const few2 = new Set<string>();   // ports whose list of waves is not proved complete
  const grid = freqSteps(steps);
  const back = new Map<string, number[]>(), loose: Array<{ f: number; u: number; P: number; p: number }> = [], few = new Set<string>(), layerIds = [...(L ? L.ids : []), ...(W ? W.ids : [])], body = layerIds.length ? bodyWeight(p, L ?? { of: new Int32Array(p.solid.length).fill(-1) }) : null;   // layers that let power in; that shape the result
  // work arrays of all frequencies: the matrix, the share of the layers in it, the factor
  const Ar = new Float64Array(Ks.length), Ai = complex ? new Float64Array(Ks.length) : null, sum = L || W ? { ...FRESH, re: new Float64Array(pat.nnz), im: new Float64Array(pat.nnz) } : null;
  const real = complex ? null : new SupernodalLDLT(sym!), cplx = complex && !lu ? makeFactor('wasm', sym!) : null;
  for (let fi = 0; fi < steps.length; fi++) {
    checkAbort(p.signal);
    p.progress?.('solve', fi / steps.length, `frequency ${fi + 1} of ${steps.length}`, { of: steps.length });
    const f = steps[fi]!, w = 2 * Math.PI * f, w2 = w * w;
    for (let z = 0; z < Ar.length; z++) { Ar[z] = Ks[z]! - w2 * Ms[z]!; if (Ai) Ai[z] = Is ? (Js ? Is[z]! - w2 * Js[z]! : Is[z]!) : 0; }
    // share of the layers in the matrix: each condition and their sum
    const wave = W?.load(w) ?? null, guides = sections.map((S, k) => portModes(S, ports[k]!, w, p.length ?? 1, who, p.signal)), Fr = wave ? F.map((v, i) => v + wave.re[i]!) : guides.length ? F.slice() : F, Fi = wave ? wave.im : guides.length ? FI?.slice() ?? new Float64Array(n) : FI;
    guides.forEach((g, k) => { if (g.come) sections[k]!.dofs.forEach((i, j) => { Fr[i]! += g.come!.f.re[j]!; Fi![i]! += g.come!.f.im[j]!; }); });
    const parts = L || W ? timer.time('assemble', () => [...(!L ? [] : assembleLayers(p, turn, on, L, frame!, w).map((l) => { for (let z = 0; z < l.Kr.length; z++) { l.Kr[z] = l.Kr[z]! - w2 * l.Mr[z]!; l.Ki[z] = l.Ki[z]! - w2 * l.Mi[z]!; } return { ...FRESH, on: l.on, re: l.Kr, im: l.Ki }; })), ...(W ? W.parts(w) : [])]) : null;
    if (sum) {
      sum.re.fill(0); sum.im.fill(0);
      for (const l of parts!) for (let z = 0; z < l.re.length; z++) { const g = l.on.src[z]!; sum.re[g]! += l.re[z]!; sum.im[g]! += l.im[z]!; }
      for (let i = 0; i < nf; i++) for (let z = R.pat.rowptr[i]!; z < R.pat.rowptr[i + 1]!; z++) { const g = R.src[z]!, d = dsc[R.pat.colidx[z]!]!; Ar[z]! += dsc[i]! * sum.re[g]! * d; Ai![z]! += dsc[i]! * sum.im[g]! * d; }
    }
    /** row i of the full matrix (all unknowns, given ones too) times x + i y */
    const row = (i: number, x: Float64Array, y: Float64Array): Cx => {
      let a = 0, b = 0;
      for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const c = pat.colidx[z]!, k = K[z]! - w2 * M[z]! + (sum ? sum.re[z]! : 0), h = (KI ? KI[z]! : 0) - (MI ? w2 * MI[z]! : 0) + (sum ? sum.im[z]! : 0); a += k * x[c]! - h * y[c]!; b += k * y[c]! + h * x[c]!; }
      return [a, b];
    };
    const t0 = performance.now();
    const fr = lu ? (lu.factor(Ar, Ai!), { ...FRESH, ok: true, nPerturbed: lu.nPerturbed }) : real ? real.factor(Ar, { ...FRESH, inertia: false }) : cplx!.factor(Ar, Ai!);
    if (!fr.ok) throw new Error(`${who}: the factorization failed at ${f} Hz`);
    if (fr.nPerturbed) near++;
    timer.add('factor', performance.now() - t0);
    const t1 = performance.now(), zero = new Float64Array(n);
    let left = 0;
    const sols = given.map((x0, k) => {
      const load = k === nt, br = new Float64Array(nf), bi = new Float64Array(nf);
      const y0 = load && valI ? valI : zero;
      for (let j = 0; j < nf; j++) { const i = R.inv[j]!, a = row(i, x0, y0); br[j] = ((load ? Fr[i]! : 0) - a[0]) * dsc[j]!; bi[j] = ((load && Fi ? Fi[i]! : 0) - a[1]) * dsc[j]!; }
      const x = Float64Array.from(x0), y = Float64Array.from(y0);
      let res: number, zr: Float64Array, zi: Float64Array | null = null;
      if (real) {
        const r = real.solveRefined(R.pat, Ar, br, {}), c = guides.length && bi.some((v) => v !== 0) ? real.solveRefined(R.pat, Ar, bi, {}) : null;
        res = Math.max(r.relResidual, c?.relResidual ?? 0); zr = r.x; zi = c ? c.x : null;
        for (let j = 0; j < nf; j++) { x[R.inv[j]!] = r.x[j]! * dsc[j]!; if (c) y[R.inv[j]!] = c.x[j]! * dsc[j]!; }
      }
      else { const r = lu ? lu.solveRefined(Ar, Ai!, br, bi) : cplx!.solveRefined(R.pat, Ar, Ai!, br, bi, {}); res = r.relResidual; zr = r.re; zi = r.im; for (let j = 0; j < nf; j++) { x[R.inv[j]!] = r.re[j]! * dsc[j]!; y[R.inv[j]!] = r.im[j]! * dsc[j]!; } }
      // a soft body (a thin fibre at 1 kHz) moves so much under its load that rounding alone leaves more than 1e-8 of the load.
      // Then the error of the displacement itself decides: the answer to what is left of the load, against the displacement
      const error = (): number => {
        const qr = br.slice(), qi = bi.slice();
        let d = 0, z = 0;
        for (let i = 0; i < nf; i++) for (let e = R.pat.rowptr[i]!; e < R.pat.rowptr[i + 1]!; e++) { const c = R.pat.colidx[e]!, a = Ar[e]!, b = Ai ? Ai[e]! : 0, u = zr[c]!, v = zi ? zi[c]! : 0; qr[i]! -= a * u - b * v; qi[i]! -= a * v + b * u; }
        const r = lu ? lu.solveRefined(Ar, Ai!, qr, qi) : real ? { ...FRESH, re: real.solveRefined(R.pat, Ar, qr, {}).x, im: null } : cplx!.solveRefined(R.pat, Ar, Ai!, qr, qi, {});
        for (let i = 0; i < nf; i++) { d += r.re[i]! ** 2 + (r.im ? r.im[i]! ** 2 : 0); z += zr[i]! ** 2 + (zi ? zi[i]! ** 2 : 0); }
        return Math.sqrt(d / z);
      };
      if (!(res < LIMIT)) { const e = res < 1e-4 ? error() : Infinity; if (e < 1e-5) soft = Math.max(soft, e); else { tellDirect(grid, fi, res, LIMIT); throw new Error(`${who}: the solve at ${f} Hz left a residual of ${res.toExponential(1)}. Without losses this happens on a resonance; add a loss factor or move the frequency`); } }
      worst = Math.max(worst, res); left = Math.max(left, res);
      return { ...FRESH, x, y };
    });
    // the ports: every solution so far has free end faces; the modes of the ports are added so that each face carries outgoing waves (and the given one)
    const out = guides.length ? endWaves(sections, guides, sols, nt, (br, bi) => {
      const f = br.length, a = new Float64Array(f), b = new Float64Array(f);
      if (real) { a.set(real.solveRefined(R.pat, Ar, br, {}).x); b.set(real.solveRefined(R.pat, Ar, bi, {}).x); }
      else { const r = cplx!.solveRefined(R.pat, Ar, Ai!, br, bi, {}); a.set(r.re); b.set(r.im); }
      return [a, b];
    }, { row, inv: R.inv, scale: dsc, n, load: (k) => (k === nt ? { re: Fr, im: Fi! } : null) }) : null;
    timer.add('solve', performance.now() - t1);
    tellDirect(grid, fi, left, LIMIT);
    /** size of the power that sources and forces exchange with the body, in or out */
    const apparent = (x: Float64Array, y: Float64Array): number => { let a = 0; for (let i = 0; i < n; i++) { const r = fixed[i] ? row(i, x, y) : [Fr[i]!, Fi ? Fi[i]! : 0]; a += Math.hypot(x[i]!, y[i]!) * Math.hypot(r[0]!, r[1]!); } return 0.5 * w * a; };
    const charge = (dofs: readonly number[], x: Float64Array, y: Float64Array): Cx => { let a = 0, b = 0; for (const g of dofs) { const q = row(g, x, y); a -= q[0]; b -= q[1]; } return [a, b]; };
    const C = ts.map((_, i) => ts.map((__, j) => charge([s.floatDof[i]!], sols[j]!.x, sols[j]!.y)));
    const Q0 = ts.map((_, i): Cx => (loaded ? charge([s.floatDof[i]!], sols[nt]!.x, sols[nt]!.y) : [0, 0]));
    const V = nt ? terminalVoltages(ts, C, Q0, w) : [];
    const x = loaded ? Float64Array.from(sols[nt]!.x) : new Float64Array(n), y = loaded ? Float64Array.from(sols[nt]!.y) : new Float64Array(n);
    for (let j = 0; j < nt; j++) { const [a, b] = V[j]!, X = sols[j]!; for (let i = 0; i < n; i++) { x[i]! += a * X.x[i]! - b * X.y[i]!; y[i]! += a * X.y[i]! + b * X.x[i]!; } }

    const put = (name: string, unit: string, v: Cx): void => {
      const tag = multi ? `_${fi}` : '';
      if (Object.hasOwn(scalars, `${name}_re${tag}`)) throw new Error(`piezo: two results are called ${name}; rename a terminal or potential`);
      scalars[`${name}_re${tag}`] = scalar(v[0], unit); scalars[`${name}_im${tag}`] = scalar(v[1], unit);
      scalars[`${name}_abs${tag}`] = scalar(Math.hypot(v[0], v[1]), unit); scalars[`${name}_phase${tag}`] = scalar(Math.atan2(v[1], v[0]), 'rad');
    };
    scalars[multi ? `freq_${fi}` : 'freq'] = scalar(f, 'Hz');
    const iw = (q: Cx): Cx => [-w * q[1], w * q[0]], big = (q: Cx): Cx => [q[0] * len, q[1] * len];
    const Y = C.map((r) => r.map((c) => big(iw(c))));
    matrices.push({ ...FRESH, f, Y, V });
    ts.forEach((t, i) => {
      const Q = big(ts.reduce((a, _, j) => cadd(a, cmul(C[i]![j]!, V[j]!)), Q0[i]!));
      put(`V_${t.id}`, 'V', V[i]!); put(`Q_${t.id}`, `C${per}`, Q); put(`I_${t.id}`, `A${per}`, iw(Q));
      ts.forEach((o, j) => put(i === j ? `Y_${t.id}` : `Y_${t.id}_${o.id}`, `S${per}`, Y[i]![j]!));
      if (t.V !== undefined && (t.series || t.parallel)) {
        // seen by the source of this terminal, with the other sources off: I = i w Q + Yp V
        const only = ts.map((o, j): DrivenTerminal => { const { V: v, Q: _q, I: _i, phase: _p, ...rest } = o; return v === undefined ? rest : { ...rest, V: j === i ? 1 : 0 }; });
        const U = terminalVoltages(only, C, ts.map((): Cx => [0, 0]), w), q = ts.reduce<Cx>((a, _, j) => cadd(a, cmul(C[i]![j]!, U[j]!)), [0, 0]);
        put(`Yin_${t.id}`, `S${per}`, big(cadd(iw(q), cmul(parallelY(t.parallel ?? {}, w), U[i]!))));
      }
    });
    if (out) {
      const unit = dim === 2 && p.length === undefined ? 'W/m' : 'W', tag = multi ? `_${fi}` : '', given = guides.flatMap((g, k) => (g.come ? [k] : []));
      left = Math.max(left, out.residual); worst = Math.max(worst, out.residual);
      // amplitude of the modes for the voltages found
      const amp = out.a[0]!.map((_, i): Cx => { let t: Cx = loaded ? out.a[nt]![i]! : [0, 0]; for (let j = 0; j < nt; j++) t = cadd(t, cmul(V[j]!, out.a[j]![i]!)); return t; });
      let at = 0, sum = 0;
      guides.forEach((g, k) => {
        const id = ports[k]!.id;
        g.modes.forEach((o, i) => {
          const a = amp[at++]!;
          if (!o.travelling) return;
          const P = (a[0] ** 2 + a[1] ** 2) * len;
          sum += P;
          scalars[`P_${id}_${i + 1}${tag}`] = scalar(P, unit); scalars[`beta_${id}_${i + 1}${tag}`] = scalar(o.beta[0], '1/m');
          if (given.length === 1) { const c = guides[given[0]!]!.come!.amp, h = c[0] ** 2 + c[1] ** 2; put(`S_${id}_${i + 1}`, '1', [(a[0] * c[0] + a[1] * c[1]) / h, (a[1] * c[0] - a[0] * c[1]) / h]); }
        });
        scalars[`modes_${id}${tag}`] = scalar(g.travelling, '1');
        if (!g.proved) few2.add(id);
      });
      scalars[`P_ports${tag}`] = scalar(sum, unit);
      const came = given.reduce((t, k) => t + guides[k]!.come!.amp[0] ** 2 + guides[k]!.come!.amp[1] ** 2, 0) * len;
      if (!KI && !L) {
        // what terminals, given displacements and forces put into the body leaves in the waves too
        let into = 0;
        for (let i = 0; i < n; i++) { const r = fixed[i] ? row(i, x, y) : [F[i]!, FI ? FI[i]! : 0]; into += x[i]! * r[1]! - y[i]! * r[0]!; }
        // sources that only push energy to and fro send out next to nothing: no share of that is worth a note
        const gap = (sum - came - 0.5 * w * into * len) / Math.max(sum, came, 1e-6 * len * (apparent(x, y) + V.reduce((t, v, i) => t + 0.5 * w * Math.hypot(...C[i]![i]!) * (v[0] ** 2 + v[1] ** 2), 0)));
        if (Math.abs(gap) > POWER_GAP) gaps.push({ ...FRESH, f, gap });
      }
    }
    let power = 0;   // into the body, per metre in 2D
    if (parts || p.damped) {
      // time-averaged power: into the body, from sources and forces; into each layer; the losses of the materials. x^H A x
      /** 0.5 w Im(x^H A x) over the rows of a pattern; `of`: unknown of a row */
      const at = (P: Csr, re: Float64Array, im: Float64Array, of?: Int32Array): number => { let t = 0; for (let r = 0; r < P.n; r++) { const i = of ? of[r]! : r; let a = 0, b = 0; for (let z = P.rowptr[r]!; z < P.rowptr[r + 1]!; z++) { const c = P.colidx[z]!, j = of ? of[c]! : c, u = re[z]!, v = im[z]!; a += u * x[j]! - v * y[j]!; b += u * y[j]! + v * x[j]!; } t += x[i]! * b - y[i]! * a; } return 0.5 * w * t * len; };
      const pw = (name: string, v: number): void => { scalars[multi ? `${name}_${fi}` : name] = scalar(v, dim === 2 && p.length === undefined ? 'W/m' : 'W'); };
      let into = 0;
      for (let i = 0; i < n; i++) { const r = fixed[i] ? row(i, x, y) : [Fr[i]!, Fi ? Fi[i]! : 0]; into += x[i]! * r[1]! - y[i]! * r[0]!; }
      const each = (parts ?? []).map((l) => at(l.on.pat, l.re, l.im, l.on.dof));
      pw('P_in', 0.5 * w * into * len); pw('P_loss', KI ? at(pat, K.map((v, z) => v - w2 * M[z]!), MI ? KI.map((v, z) => v - w2 * MI[z]!) : KI) + (W ? each[L ? L.ids.length : 0]! : 0) : W ? each[L ? L.ids.length : 0]! : 0);
      if (W) each.splice(L ? L.ids.length : 0, 1);   // the fluid outside the layers: a loss, if anything
      [...layerIds, ...(W ? W.open : [])].forEach((id, i) => pw(`P_${id}`, each[i]!));
      power = 0.5 * w * into;
    }
    // with a wavevector the row of an unknown belongs to the lowest node of its class; the charge to the node on the electrode
    for (const e of elect) put(`Q_${e.id}`, `C${per}`, big(turn ? e.dofs.reduce<Cx>((a, g, i) => { const j = nComp * e.nodes[i]! + dim; return cadd(a, cmul([turn.re[j]!, turn.im[j]!], charge([g], x, y))); }, [0, 0]) : charge(e.dofs, x, y)));

    const ur = new Float64Array(nn * dim), ui = new Float64Array(nn * dim), un = new Float64Array(nn), Vr = new Float64Array(nn).fill(NaN), Vi = new Float64Array(nn).fill(NaN), Va = new Float64Array(nn).fill(NaN);
    let umax = 0;
    const node = (i: number, g: number): Cx => (turn ? cmul([turn.re[i]!, turn.im[i]!], [x[g]!, y[g]!]) : [x[g]!, y[g]!]);
    for (let v = 0; v < nn; v++) {
      let a = 0;
      for (let d = 0; d < dim; d++) { const g = map[nComp * v + d]!; if (g >= 0) { const [b, c] = node(nComp * v + d, g); ur[dim * v + d] = b; ui[dim * v + d] = c; a += b ** 2 + c ** 2; } }
      un[v] = Math.sqrt(a); umax = Math.max(umax, un[v]!);
      const g = map[nComp * v + dim]!; if (g >= 0) { const [b, c] = node(nComp * v + dim, g); Vr[v] = b; Vi[v] = c; Va[v] = Math.hypot(b, c); }
    }
    if (bodies) { centrePotential(m, bodies, Vr); centrePotential(m, bodies, Vi); for (let v = 0; v < nn; v++) Va[v] = Math.hypot(Vr[v]!, Vi[v]!); }
    const pr = W ? new Float64Array(nn).fill(NaN) : null, pi = W ? new Float64Array(nn).fill(NaN) : null;
    if (W) for (let v = 0; v < nn; v++) { const g = W.at[v]!; if (g >= 0) { const [a, b] = W.turn ? cmul([W.turn.re[v]!, W.turn.im[v]!], [x[g]!, y[g]!]) : [x[g]!, y[g]!]; pr![v] = a; pi![v] = b; } }
    if (layerIds.length) {
      const v0 = Vr.map((v) => v || 0), v1 = Vi.map((v) => v || 0);   // NaN outside the dielectric
      if (L) for (const id of layersBack(layerFlux(p, L, frame!, w, ur, ui, v0, v1), power)) back.set(id, [...(back.get(id) ?? []), f]);
      const t2 = performance.now(), app = apparent(x, y), nL = L ? L.ids.length : 0;
      /** relative change of the displacement of the body and of the power taken in, per relative change of the strength of one layer or of all */
      const slope = (only = -1): { u: number; P: number; p: number } => {
        const d = L && only < nL ? layerSlope(p, L, frame!, w, ur, ui, v0, v1, only) : null, g2 = W && W.ids.length && (only < 0 || only >= nL) ? W.slope(w, x, y, only < 0 ? -1 : only - nL) : null, gr = g2 ? g2.re : new Float64Array(n), gi = g2 ? g2.im : new Float64Array(n);
        if (d) for (let i = 0; i < map.length; i++) { const g = map[i]!; if (g < 0) continue; const [a, b] = turn ? cmul([turn.re[i]!, -turn.im[i]!], [d.re[i]!, d.im[i]!]) : [d.re[i]!, d.im[i]!]; gr[g]! += a; gi[g]! += b; }
        const br = new Float64Array(nf), bi = new Float64Array(nf), X = new Float64Array(n), Y = new Float64Array(n);
        for (let j = 0; j < nf; j++) { const i = R.inv[j]!; br[j] = -gr[i]! * dsc[j]!; bi[j] = -gi[i]! * dsc[j]!; }
        const r = lu ? lu.solveRefined(Ar, Ai!, br, bi) : cplx!.solveRefined(R.pat, Ar, Ai!, br, bi, {});
        for (let j = 0; j < nf; j++) { X[R.inv[j]!] = r.re[j]! * dsc[j]!; Y[R.inv[j]!] = r.im[j]! * dsc[j]!; }
        let up = 0, all = 0, P = 0, dp = 0, ap = 0;
        for (let v = 0; v < nn; v++) if (body![v]! > 0) for (let c = 0; c < dim; c++) { const g = map[nComp * v + c]!; if (g >= 0) up += body![v]! * (X[g]! ** 2 + Y[g]! ** 2); all += body![v]! * (ur[dim * v + c]! ** 2 + ui[dim * v + c]! ** 2); }
        for (let i = 0; i < n; i++) if (fixed[i]) { const q = row(i, X, Y); P += x[i]! * (q[1] + gi[i]!) - y[i]! * (q[0] + gr[i]!); } else P += X[i]! * (Fi ? Fi[i]! : 0) - Y[i]! * Fr[i]!;
        if (W) for (let v = 0; v < nn; v++) { const g = W.at[v]!, h = W.weight[v]!; if (g >= 0 && h > 0) { dp += h * (X[g]! ** 2 + Y[g]! ** 2); ap += h * (x[g]! ** 2 + y[g]! ** 2); } }
        // a body that takes in no power worth the name has no share of it to compare
        return { ...FRESH, u: all > 0 ? Math.sqrt(up / all) : 0, P: Math.abs(power) > 1e-6 * app ? Math.abs((0.5 * w * P) / power) : 0, p: ap > 0 ? Math.sqrt(dp / ap) : 0 };
      };
      const all = slope();
      if (Math.max(all.u, all.P, all.p) > LAYER_SLOPE) {
        const each = layerIds.map((_, l) => (layerIds.length > 1 ? slope(l) : all)), top = Math.max(...each.map((s) => Math.max(s.u, s.P, s.p)));
        loose.push({ ...FRESH, f, ...all });
        layerIds.forEach((id, l) => { if (Math.max(each[l]!.u, each[l]!.P, each[l]!.p) >= Math.min(LAYER_SLOPE, top)) few.add(id); });
      }
      timer.add('check', performance.now() - t2);
    }
    scalars[multi ? `u_max_${fi}` : 'u_max'] = scalar(umax, 'm');
    const field = (name: string, unit: string, components: 1 | 2 | 3, data: Float64Array, tag: object): void => { fields.push({ name, unit, space, components, data, step: fi, ...tag }); };
    field('u_re', 'm', dim as 2 | 3, ur, tagU); field('u_im', 'm', dim as 2 | 3, ui, tagU); field('normu', 'm', 1, un, tagU);
    if (p.dielectric.some((c) => c === 1)) { field('V_re', 'V', 1, Vr, tagV); field('V_im', 'V', 1, Vi, tagV); field('V_abs', 'V', 1, Va, tagV); }
    if (W) {
      const tagP = p.tags ? { physics: p.fluid!.id } : {}, put = (name: string, a: Float64Array, b: Float64Array): void => { field(`${name}_re`, 'Pa', 1, a, tagP); field(`${name}_im`, 'Pa', 1, b, tagP); field(`${name}_abs`, 'Pa', 1, a.map((v, i) => Math.hypot(v, b[i]!)), tagP); };
      if (p.fluid!.wave) { const a = pr!.slice(), b = pi!.slice(); for (let v = 0; v < nn; v++) if (W.at[v]! >= 0) { const q = W.incident(w, v); a[v]! += q[0]; b[v]! += q[1]; } put('p', a, b); put('p_sc', pr!, pi!); }
      else put('p', pr!, pi!);
    }
    if (p.stress) for (const c of drivenStress(p, ur, ui, Vr, Vi, Array.isArray(p.stress) ? p.stress : undefined)) fields.push({ ...FRESH, name: c.name, unit: 'Pa', space, components: 1, data: c.data, elementNodal: c.element, cellGroup: c.group, step: fi, ...tagU });
    tellStep(p.progress, grid, fi, scalars);
  }
  endDirect();
  if (soft) notes.push(`${who}: the body is so soft that rounding limits its displacement to a relative error of about ${soft.toExponential(0)}`);
  if (near) notes.push(`${who}: at ${near} of ${steps.length} frequencies the matrix is nearly singular; without losses the response has no bound on a resonance`);
  for (const [id, at] of back) notes.push(`${who}: the absorbing layer '${id}' does not stand for an open body at ${places(at)}: more than 0.1 % of the power runs from it back into the body. A wave there carries its energy against its phase, and no layer of this kind absorbs it, however thick`);
  if (loose.length) {
    const u = Math.max(...loose.map((x) => x.u)), P = Math.max(...loose.map((x) => x.P)), pf = Math.max(...loose.map((x) => x.p)), part = (name: string, v: number): string[] => (v > LAYER_SLOPE ? [`the ${name} by ${v < 10 ? `${Number((10 * v).toPrecision(2))} %` : 'more than its own size'}`] : []), many = few.size > 1;
    notes.push(`${who}: the absorbing layer${many ? 's' : ''} ${[...few].map((id) => `'${id}'`).join(', ')} may not stand for an open body at ${places(loose.map((x) => x.f))}: layers 10 % stronger would change ${[...part('displacement in the body', u), ...part('power taken in', P), ...part('pressure in the fluid', pf)].join(' and ')}. A slow wave that comes back from the outer end, a wave with its energy against its phase, or the static field of electrodes near a layer does this. Compare with thicker layers farther away`);
  }
  if (gaps.length) notes.push(`${who}: the power that leaves through the ports differs from the power that comes in, by waves and from sources, by up to ${Number((100 * Math.max(...gaps.map((x) => Math.abs(x.gap)))).toPrecision(2))} % at ${places(gaps.map((x) => x.f))}, though nothing is lost in the body: the mesh is too coarse at a port, or a port stands too close to a step`);
  sections.forEach((S, k) => {
    if (S.fieldBeside) notes.push(`${who}: beside port '${ports[k]!.id}' the electric field reaches the end of a space that the port leaves out, and that end carries no charge. Choose the end faces of the space there for the port as well`);
  });
  if (few2.size) notes.push(`${who}: the list of travelling waves of port ${[...few2].map((id) => `'${id}'`).join(', ')} could not be proved complete: a wave without a place there comes back from the face. The powers that leave then do not add up to those that come in`);
  if (!KI && !layerIds.length && !W?.open.length && !ports.length) notes.push(`${who}: no losses are given, so the response has no bound on a resonance; state loss_factor${p.dielectric.some((c) => c === 1) ? ' or tan_delta' : ''} of a material for finite peaks`);
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { module: 'piezoelectric-driven', model: p.model, freqs: p.freqs, mesh: m.hash } }),
    fields, steps: grid, scalars,
    stats: { ...FRESH, dof: nf, nnz: R.pat.nnz, residual: worst, solver: `${lu ? 'complex LU of a periodic cell' : `${complex ? 'complex ' : ''}LDL^T (supernodal)`} + refinement, one factorization per frequency` }, timer,
  });
  attachMesh(sol, m);
  const out = sol as Solution & { notes?: string[]; normalization?: string };
  out.normalization = PIEZO_DRIVEN_NORMALIZATION;
  if (notes.length) out.notes = notes;
  return Object.assign(sol, { detail: { n, nFree: nf, matrices } });
}
