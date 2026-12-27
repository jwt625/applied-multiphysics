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
// Periodic sides (periodic.ts), absorbing layers (layer.ts) and stresses (stress.ts) are optional. With a wavevector the
// matrix is neither symmetric nor Hermitian: complex LU of the periodic 2D waves. A solid without potential is the same
// problem without dielectric cells.

import { analyze } from '@amp/core/la/sparse';
import { SupernodalLDLT } from '@amp/core/la/ldlt';
import { makeFactor } from '@amp/core/la/ldlt-select';
import { FRESH } from '@amp/spec/fresh';
import type { FieldData, Solution } from '@amp/spec/types';
import { requireHeld } from '../common/determined.ts';
import { facetNodes, facetsOn, nNodes } from '../common/mesh.ts';
import { tellFactor } from '../common/memory.ts';
import { cellOrder, restrict } from '../common/scalar.ts';
import { StageTimer, attachMesh, checkAbort, makeSolution, scalar } from '../common/solution.ts';
import { jacobiScale, scaleSym } from './assemble.ts';
import { EnvelopeLU } from '../wave2d/lu.ts';
import { assembleLayers, layerFaults, layerFlux, layerFrame } from './layer.ts';
import { assemblePiezo, type PiezoProblem } from './piezo.ts';
import { drivenStress } from './stress.ts';
import { cadd, cmul, parallelY, seriesZ, solveDense, type Cx, type Rlc } from './terminals.ts';

export const PIEZO_DRIVEN_NORMALIZATION = 'peak amplitudes of the time factor exp(+i omega t); terminal currents flow into the electrode';

/** Terminal of a driven run. Exactly one of V, Q, I, or none (no source); `phase` (rad): the source is V exp(i phase). 2D: charges, currents and elements per metre. */
export interface DrivenTerminal { id: string; select: string[]; V?: number; Q?: number; I?: number; phase?: number; series?: Rlc; parallel?: Rlc }
export interface PiezoDrivenProblem extends Omit<PiezoProblem, 'floating' | 'study' | 'strains'> {
  terminals: DrivenTerminal[];
  freqs: number[];
  /** out-of-plane length (m) of a 2D body: charges, currents and admittances are reported for it; absent: per metre */
  length?: number;
  /** also return the complex stress components */
  stress?: boolean;
  /** name in messages (default piezo) */
  who?: string;
  progress?: (stage: string, frac: number) => void;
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

export async function solvePiezoDriven(p: PiezoDrivenProblem): Promise<Solution & { detail: Record<string, unknown> }> {
  const timer = new StageTimer(), m = p.mesh, dim = m.dim, nn = nNodes(m), nComp = dim + 1, ts = p.terminals, nt = ts.length, who = p.who ?? 'piezo';
  for (const f of p.freqs) if (!(f > 0)) throw new Error(`${who}: a frequency study needs frequencies above zero; use a stationary study for the static response`);
  for (const t of ts) if ([t.V, t.Q, t.I].filter((x) => x !== undefined).length > 1) throw new Error(`terminal '${t.id}': give one of V, Q and I`);
  for (const t of ts) if (t.series && t.V === undefined) throw new Error(`terminal '${t.id}': elements in series lie between a voltage source and the terminal; give V (0 V for a connection to ground)`);
  timer.start('assemble');
  const s = assemblePiezo({ ...p, floating: ts.map((t) => ({ id: t.id, select: t.select })), study: { kind: 'frequency' } });
  const { map, n, pat, K, KI, M, MI, F, FI, val, valI, elect, turn } = s, fixed = Uint8Array.from(s.fixed);
  for (const g of s.floatDof) fixed[g] = 1;
  // every separate dielectric body needs a tie to ground: an electrode with a voltage, or a terminal with an element to ground
  const held = new Uint8Array(nn);
  for (let v = 0; v < nn; v++) { const g = map[nComp * v + dim]!, t = s.floatOf[v]!; if (g >= 0 && (t >= 0 ? ts[t]!.V !== undefined || !!ts[t]!.parallel : fixed[g])) held[v] = 1; }
  if (!turn) requireHeld(m, p.dielectric, held, (place) => `piezo: nothing fixes the potential${place}: no ground, potential, terminal with a voltage or terminal with a parallel element touches it`, ts.map((t) => facetNodes(m, facetsOn(m, t.select))));
  const free = Uint8Array.from(fixed, (f) => (f ? 0 : 1)), R = restrict(pat, K, free), nf = R.pat.n;
  const L = p.layers ?? null, frame = L ? layerFrame(p, L, s.ties?.lattice ?? [], [{ id: 'ground', select: p.ground, V: 0 }, ...p.potentials, ...ts.map((t) => ({ id: t.id, select: t.select }))]) : null;
  // the scale takes the layer at the first frequency along; without a layer it is that of K
  const dsc = jacobiScale(R.pat, L ? restrict(pat, assembleLayers(p, s, L, frame!, 2 * Math.PI * p.freqs[0]!).reduce((a, l) => { for (let z = 0; z < a.length; z++) a[z]! += l.Kr[z]!; return a; }, K.slice()), free).val : R.val), Ks = scaleSym(R.pat, R.val, dsc), Ms = scaleSym(R.pat, restrict(pat, M, free).val, dsc);
  const Is = KI ? scaleSym(R.pat, restrict(pat, KI, free).val, dsc) : null, Js = MI ? scaleSym(R.pat, restrict(pat, MI, free).val, dsc) : null;
  timer.stop('assemble');
  const sym = turn ? null : timer.time('analyze', () => analyze(R.pat)), lu = turn ? timer.time('analyze', () => new EnvelopeLU(R.pat)) : null, complex = !!KI || !!L;
  // L and U of the whole envelope, two doubles per entry
  if (lu) tellFactor(nf, 32 * lu.envelope + 16 * nf);
  // the solve behind the forces, given displacements and potentials, when there are any
  const loaded = [F, FI].some((v) => v?.some((x) => x !== 0)) || [val, valI].some((v) => v?.some((x, i) => x !== 0 && fixed[i] === 1));
  const given: Float64Array[] = s.floatDof.map((g) => { const x = new Float64Array(n); x[g] = 1; return x; });
  if (loaded) given.push(val);

  const steps = p.freqs, multi = steps.length > 1, len = p.length ?? 1, per = dim === 2 && p.length === undefined ? '/m' : '';
  const space = cellOrder(m) === 2 ? 'H1P2' : 'H1P1', tagU = p.tags ? { physics: p.tags.u } : {}, tagV = p.tags ? { physics: p.tags.V } : {};
  const fields: FieldData[] = [], scalars: Solution['scalars'] = {}, notes: string[] = [];
  const matrices: Array<{ f: number; Y: Cx[][]; V: Cx[] }> = [];
  let worst = 0, near = 0;
  const wrong = new Map<string, number[]>();   // layer: frequencies at which it does not absorb
  for (let fi = 0; fi < steps.length; fi++) {
    checkAbort(p.signal);
    p.progress?.('solve', fi / steps.length);
    const f = steps[fi]!, w = 2 * Math.PI * f, w2 = w * w;
    const Ar = Float64Array.from(Ks, (v, z) => v - w2 * Ms[z]!), Ai = Is ? Js ? Float64Array.from(Is, (v, z) => v - w2 * Js[z]!) : L ? Is.slice() : Is : L ? new Float64Array(Ks.length) : null;
    // share of the layers in the matrix: sum and each condition
    const parts = L ? timer.time('assemble', () => assembleLayers(p, s, L, frame!, w).map((l) => ({ ...FRESH, re: l.Kr.map((v, z) => v - w2 * l.Mr[z]!), im: l.Ki.map((v, z) => v - w2 * l.Mi[z]!) }))) : null;
    const sum = parts ? parts.reduce((a, l) => { for (let z = 0; z < a.re.length; z++) { a.re[z]! += l.re[z]!; a.im[z]! += l.im[z]!; } return a; }, { ...FRESH, re: new Float64Array(pat.nnz), im: new Float64Array(pat.nnz) }) : null;
    if (sum) { const a = scaleSym(R.pat, restrict(pat, sum.re, free).val, dsc), b = scaleSym(R.pat, restrict(pat, sum.im, free).val, dsc); for (let z = 0; z < a.length; z++) { Ar[z]! += a[z]!; Ai![z] = (Is ? Ai![z]! : 0) + b[z]!; } }
    /** row i of the full matrix (all unknowns, given ones too) times x + i y */
    const row = (i: number, x: Float64Array, y: Float64Array): Cx => {
      let a = 0, b = 0;
      for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const c = pat.colidx[z]!, k = K[z]! - w2 * M[z]! + (sum ? sum.re[z]! : 0), h = (KI ? KI[z]! : 0) - (MI ? w2 * MI[z]! : 0) + (sum ? sum.im[z]! : 0); a += k * x[c]! - h * y[c]!; b += k * y[c]! + h * x[c]!; }
      return [a, b];
    };
    const t0 = performance.now(), real = complex ? null : new SupernodalLDLT(sym!), cplx = complex && !lu ? makeFactor('wasm', sym!) : null;
    const fr = lu ? (lu.factor(Ar, Ai!), { ...FRESH, ok: true, nPerturbed: lu.nPerturbed }) : real ? real.factor(Ar) : cplx!.factor(Ar, Ai!);
    if (!fr.ok) throw new Error(`${who}: the factorization failed at ${f} Hz`);
    if (fr.nPerturbed) near++;
    timer.add('factor', performance.now() - t0);
    const t1 = performance.now(), zero = new Float64Array(n);
    const sols = given.map((x0, k) => {
      const load = k === nt, br = new Float64Array(nf), bi = new Float64Array(nf);
      const y0 = load && valI ? valI : zero;
      for (let j = 0; j < nf; j++) { const i = R.inv[j]!, a = row(i, x0, y0); br[j] = ((load ? F[i]! : 0) - a[0]) * dsc[j]!; bi[j] = ((load && FI ? FI[i]! : 0) - a[1]) * dsc[j]!; }
      const x = Float64Array.from(x0), y = Float64Array.from(y0);
      let res: number;
      if (real) { const r = real.solveRefined(R.pat, Ar, br, {}); res = r.relResidual; for (let j = 0; j < nf; j++) x[R.inv[j]!] = r.x[j]! * dsc[j]!; }
      else { const r = lu ? lu.solveRefined(Ar, Ai!, br, bi) : cplx!.solveRefined(R.pat, Ar, Ai!, br, bi, {}); res = r.relResidual; for (let j = 0; j < nf; j++) { x[R.inv[j]!] = r.re[j]! * dsc[j]!; y[R.inv[j]!] = r.im[j]! * dsc[j]!; } }
      if (!(res < 1e-8)) throw new Error(`${who}: the solve at ${f} Hz left a residual of ${res.toExponential(1)}. Without losses this happens on a resonance; add a loss factor or move the frequency`);
      worst = Math.max(worst, res);
      return { ...FRESH, x, y };
    });
    timer.add('solve', performance.now() - t1);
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
    if (parts) {
      // time-averaged power: into the body, from sources and forces; into each layer; the losses of the materials. x^H A x
      const at = (A: (z: number) => Cx): number => { let t = 0; for (let i = 0; i < n; i++) { let a = 0, b = 0; for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const j = pat.colidx[z]!, [u, v] = A(z); a += u * x[j]! - v * y[j]!; b += u * y[j]! + v * x[j]!; } t += x[i]! * b - y[i]! * a; } return 0.5 * w * t * len; };
      const pw = (name: string, v: number): void => { scalars[multi ? `${name}_${fi}` : name] = scalar(v, dim === 2 && p.length === undefined ? 'W/m' : 'W'); };
      let into = 0;
      for (let i = 0; i < n; i++) { const r = fixed[i] ? row(i, x, y) : [F[i]!, FI ? FI[i]! : 0]; into += x[i]! * r[1]! - y[i]! * r[0]!; }
      const each = parts.map((l) => at((z) => [l.re[z]!, l.im[z]!]));
      pw('P_in', 0.5 * w * into * len); pw('P_loss', KI ? at((z) => [K[z]! - w2 * M[z]!, KI[z]! - (MI ? w2 * MI[z]! : 0)]) : 0);
      each.forEach((v, i) => pw(`P_${L!.ids[i]}`, v));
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
    if (L) for (const id of layerFaults(layerFlux(p, L, frame!, w, ur, ui, Vr, Vi), power)) wrong.set(id, [...(wrong.get(id) ?? []), f]);
    scalars[multi ? `u_max_${fi}` : 'u_max'] = scalar(umax, 'm');
    const field = (name: string, unit: string, components: 1 | 2 | 3, data: Float64Array, tag: object): void => { fields.push({ name, unit, space, components, data, step: fi, ...tag }); };
    field('u_re', 'm', dim as 2 | 3, ur, tagU); field('u_im', 'm', dim as 2 | 3, ui, tagU); field('normu', 'm', 1, un, tagU);
    if (p.dielectric.some((c) => c === 1)) { field('V_re', 'V', 1, Vr, tagV); field('V_im', 'V', 1, Vi, tagV); field('V_abs', 'V', 1, Va, tagV); }
    if (p.stress) for (const c of drivenStress(p, ur, ui, Vr, Vi)) fields.push({ ...FRESH, name: c.name, unit: 'Pa', space, components: 1, data: c.data, elementNodal: c.element, cellGroup: c.group, step: fi, ...tagU });
  }
  if (near) notes.push(`${who}: at ${near} of ${steps.length} frequencies the matrix is nearly singular; without losses the response has no bound on a resonance`);
  for (const [id, at] of wrong) notes.push(`${who}: the absorbing layer '${id}' does not absorb all waves at ${at.slice(0, 5).map((f) => `${Number(f.toPrecision(6))} Hz`).join(', ')}${at.length > 5 ? ` and ${at.length - 5} more frequencies` : ''}: a wave there carries its energy against its phase, or travels so slowly or so flat along the layer that it reaches the outer end. The solution is not that of an open body; for the second cause a thicker layer helps, for the first it does not`);
  if (!KI && !L) notes.push(`${who}: no losses are given, so the response has no bound on a resonance; state loss_factor${p.dielectric.some((c) => c === 1) ? ' or tan_delta' : ''} of a material for finite peaks`);
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { module: 'piezoelectric-driven', model: p.model, freqs: p.freqs, mesh: m.hash } }),
    fields, steps: { kind: 'freq', values: Float64Array.from(steps), unit: 'Hz' }, scalars,
    stats: { ...FRESH, dof: nf, nnz: R.pat.nnz, residual: worst, solver: `${lu ? 'complex LU of a periodic cell' : `${complex ? 'complex ' : ''}LDL^T (supernodal)`} + refinement, one factorization per frequency` }, timer,
  });
  attachMesh(sol, m);
  const out = sol as Solution & { notes?: string[]; normalization?: string };
  out.normalization = PIEZO_DRIVEN_NORMALIZATION;
  if (notes.length) out.notes = notes;
  return Object.assign(sol, { detail: { n, nFree: nf, matrices } });
}
