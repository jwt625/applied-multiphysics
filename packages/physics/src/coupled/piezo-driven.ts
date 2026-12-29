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
import { cadd, cmul, parallelY, seriesZ, solveDense, type Cx, type Rlc } from './terminals.ts';

/** Largest residual, relative to the load, that a solve may leave. */
const LIMIT = 1e-8;
export const PIEZO_DRIVEN_NORMALIZATION = 'peak amplitudes of the time factor exp(+i omega t); terminal currents flow into the electrode';

/** Terminal of a driven run. Exactly one of V, Q, I, or none (no source); `phase` (rad): the source is V exp(i phase). 2D: charges, currents and elements per metre. */
export interface DrivenTerminal { id: string; select: string[]; V?: number; Q?: number; I?: number; phase?: number; series?: Rlc; parallel?: Rlc }
export interface PiezoDrivenProblem extends Omit<PiezoProblem, 'floating' | 'study' | 'strains'> {
  terminals: DrivenTerminal[];
  freqs: number[];
  /** out-of-plane length (m) of a 2D body: charges, currents and admittances are reported for it; absent: per metre */
  length?: number;
  /** also return the complex stress: all components, or those named (sxx, ...) */
  stress?: boolean | string[];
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

export async function solvePiezoDriven(p: PiezoDrivenProblem): Promise<Solution & { detail: Record<string, unknown> }> {
  const timer = new StageTimer(), m = p.mesh, dim = m.dim, nn = nNodes(m), nComp = dim + 1, ts = p.terminals, nt = ts.length, who = p.who ?? 'piezo';
  for (const f of p.freqs) if (!(f > 0)) throw new Error(`${who}: a frequency study needs frequencies above zero; use a stationary study for the static response`);
  for (const t of ts) if ([t.V, t.Q, t.I].filter((x) => x !== undefined).length > 1) throw new Error(`terminal '${t.id}': give one of V, Q and I`);
  for (const t of ts) if (t.series && t.V === undefined) throw new Error(`terminal '${t.id}': elements in series lie between a voltage source and the terminal; give V (0 V for a connection to ground)`);
  timer.start('assemble');
  const dry = assemblePiezo({ ...p, floating: ts.map((t) => ({ id: t.id, select: t.select })), study: { kind: 'frequency' } });
  const bodies = p.openPotential && dry.turn ? holdPotentials(p, dry) : null;   // free by a constant at every wavevector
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
  const loaded = !!p.fluid?.wave || [F, FI].some((v) => v?.some((x) => x !== 0)) || [val, valI].some((v) => v?.some((x, i) => x !== 0 && fixed[i] === 1));
  const given: Float64Array[] = s.floatDof.map((g) => { const x = new Float64Array(n); x[g] = 1; return x; });
  if (loaded) given.push(val);

  const steps = p.freqs, multi = steps.length > 1, len = p.length ?? 1, per = dim === 2 && p.length === undefined ? '/m' : '';
  const space = cellOrder(m) === 2 ? 'H1P2' : 'H1P1', tagU = p.tags ? { physics: p.tags.u } : {}, tagV = p.tags ? { physics: p.tags.V } : {};
  const fields: FieldData[] = [], scalars: Solution['scalars'] = {}, notes: string[] = [];
  const matrices: Array<{ f: number; Y: Cx[][]; V: Cx[] }> = [];
  let worst = 0, near = 0, soft = 0;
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
    const wave = W?.load(w) ?? null, Fr = wave ? F.map((v, i) => v + wave.re[i]!) : F, Fi = wave ? wave.im : FI;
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
    const fr = lu ? (lu.factor(Ar, Ai!), { ...FRESH, ok: true, nPerturbed: lu.nPerturbed }) : real ? real.factor(Ar) : cplx!.factor(Ar, Ai!);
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
      if (real) { const r = real.solveRefined(R.pat, Ar, br, {}); res = r.relResidual; zr = r.x; for (let j = 0; j < nf; j++) x[R.inv[j]!] = r.x[j]! * dsc[j]!; }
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
  if (!KI && !layerIds.length && !W?.open.length) notes.push(`${who}: no losses are given, so the response has no bound on a resonance; state loss_factor${p.dielectric.some((c) => c === 1) ? ' or tan_delta' : ''} of a material for finite peaks`);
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
