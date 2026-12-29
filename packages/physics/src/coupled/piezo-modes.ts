// SPDX-License-Identifier: GPL-3.0-or-later
// Eigen studies of a piezoelectric body that need complex arithmetic (lane transducer-cells, 2026-12-27): one cell of a
// periodic body at a wavevector other than 0 (Hermitian pencil, common/bloch.ts), and an open body with an absorbing
// layer or a damped density, with or without a wavevector (complex pencil, general-modes.ts). The stretching of a layer
// belongs to the search frequency and is held, so the problem stays linear in omega^2; time factor exp(+i omega t), so a mode that
// loses energy has Im omega > 0 and Q = Re omega / (2 Im omega). The layer has modes of its own; the share of the kinetic
// energy in the layer (layer_<k>) tells them from the modes of the body. The rest of the setting is that of piezo.ts.

import { FRESH } from '@amp/spec/fresh';
import type { FieldData, Solution } from '@amp/spec/types';
import { analyze } from '@amp/core/la/sparse';
import { hermitianEigen, hermitianMul, cdotc, type CVec, type HermitianResult } from '../common/bloch.ts';
import { MODE_MAY_BE_MISSING, eigenCheckNote, markOpen } from '../common/eigen.ts';
import { modeSearch } from '../common/convergence.ts';
import { nNodes } from '../common/mesh.ts';
import { hertz } from '../common/rigid.ts';
import { cellOrder, restrict } from '../common/scalar.ts';
import { StageTimer, attachMesh, makeSolution, scalar } from '../common/solution.ts';
import { complexShiftInvert, csqrt } from '../wave2d/arnoldi-complex.ts';
import { jacobiScale, scaleSym } from './assemble.ts';
import { absorberShare } from './damped.ts';
import { addFluid, requireDryLayers } from './fluid.ts';
import { generalModes, quadraticModes } from './general-modes.ts';
import { assembleLayers, layerFrame, layerPatterns } from './layer.ts';
import { assemblePiezo, centrePotential, holdPotentials, type FreeBody, type PiezoProblem, type PiezoSystem } from './piezo.ts';

export const PIEZO_WAVES_NORMALIZATION = 'int rho |u|^2 dV = 1 outside absorbing layers (SI numbers, kg m^2; 2D per unit thickness), the largest component real and positive; V scaled with u; time factor exp(+i omega t), u(x + a) = u(x) exp(-i k.a)';

/** The free unknowns of an assembled cell, scaled to a unit diagonal. */
export function freeSystem(s: PiezoSystem, K: CVec, M: CVec, /** real matrix that sets the scale, K if absent */ by = K.re): { free: Uint8Array; R: ReturnType<typeof restrict>; d: Float64Array; cut(A: Float64Array): Float64Array; K: CVec; M: CVec } {
  const free = Uint8Array.from(s.fixed, (f) => (f ? 0 : 1)), R = restrict(s.pat, by, free), d = jacobiScale(R.pat, R.val);
  const cut = (A: Float64Array): Float64Array => scaleSym(R.pat, restrict(s.pat, A, free).val, d);
  return { free, R, d, cut, K: { re: cut(K.re), im: cut(K.im) }, M: { re: cut(M.re), im: cut(M.im) } };
}

/** Shift for a search of the lowest modes, below all of them: fastest wave over the bounding box, as in piezo.ts. */
export function belowSpectrum(p: PiezoProblem): number {
  const m = p.mesh, dim = m.dim, nn = nNodes(m);
  let c2 = 0, diag2 = 0;
  for (let e = 0; e < p.solid.length; e++) if (p.solid[e]) { const mt = p.mats[p.matOf[e]!]!; for (let i = 0; i < 6; i++) c2 = Math.max(c2, mt.C![i]![i]! / mt.rho); }
  for (let c = 0; c < dim; c++) { let lo = Infinity, hi = -Infinity; for (let v = 0; v < nn; v++) { const x = m.nodes[dim * v + c]!; lo = Math.min(lo, x); hi = Math.max(hi, x); } diag2 += (hi - lo) ** 2; }
  return (-0.01 * Math.PI ** 2 * c2) / diag2;
}

/** Reasons why the list of modes of a Hermitian search is not proved complete. */
export function openReasons(r: HermitianResult): string[] {
  const c = eigenCheckNote(r.check);
  return [...(c ? [c] : []), ...(r.unpaired ? [`${MODE_MAY_BE_MISSING}: ${r.unpaired} of the listed modes came without the partner that every mode has in the solver, so one of several modes of equal frequency may be missing. Try another search frequency or more modes`] : [])];
}

/** Displacement and potential of one mode in SI units, `energy` = x^H M x of the body. `factor`: what each unknown was multiplied with. */
export function modeFields(p: PiezoProblem, s: PiezoSystem, of: { free: Uint8Array; index: ArrayLike<number>; d: Float64Array }, x: CVec, energy: number, step: number, /** dielectrics whose potential is known up to a constant: their mean is 0 */ bodies: readonly FreeBody[] | null = null): { fields: FieldData[]; factor: [number, number] } {
  const m = p.mesh, dim = m.dim, nn = nNodes(m), nComp = dim + 1, { map, turn } = s, { free, d } = of, fields: FieldData[] = [];
  const space = cellOrder(m) === 2 ? 'H1P2' as const : 'H1P1' as const, tagU = p.tags ? { physics: p.tags.u } : {}, tagV = p.tags ? { physics: p.tags.V } : {};
  const at = (v: number, c: number): [number, number] => {
    const q = map[nComp * v + c]!;
    if (q < 0 || !free[q]) return [0, 0];
    const j = of.index[q]!, a = x.re[j]! * d[j]!, b = x.im[j]! * d[j]!, pr = turn ? turn.re[nComp * v + c]! : 1, pi = turn ? turn.im[nComp * v + c]! : 0;
    return [pr * a - pi * b, pr * b + pi * a];
  };
  let big = -1, br = 1, bi = 0;
  for (let v = 0; v < nn; v++) for (let c = 0; c < dim; c++) { const [a, b] = at(v, c), t = a * a + b * b; if (t > big * (1 + 1e-9)) { big = t; br = a; bi = b; } }
  const h = Math.hypot(br, bi) || 1, s1 = 1 / Math.sqrt(energy > 0 ? energy : 1), cr = (br / h) * s1, ci = (-bi / h) * s1;
  const ur = new Float64Array(nn * dim), ui = new Float64Array(nn * dim), un = new Float64Array(nn), Vr = new Float64Array(nn).fill(NaN), Vi = new Float64Array(nn).fill(NaN), Va = new Float64Array(nn).fill(NaN);
  for (let v = 0; v < nn; v++) {
    let t = 0;
    for (let c = 0; c < dim; c++) { const [a, b] = at(v, c), y = a * cr - b * ci, z = a * ci + b * cr; ur[dim * v + c] = y; ui[dim * v + c] = z; t += y * y + z * z; }
    un[v] = Math.sqrt(t);
    if (map[nComp * v + dim]! >= 0) { const [a, b] = at(v, dim); Vr[v] = a * cr - b * ci; Vi[v] = a * ci + b * cr; Va[v] = Math.hypot(Vr[v]!, Vi[v]!); }
  }
  if (bodies) { centrePotential(m, bodies, Vr); centrePotential(m, bodies, Vi); for (let v = 0; v < nn; v++) Va[v] = Math.hypot(Vr[v]!, Vi[v]!); }
  const put = (name: string, unit: string, components: 1 | 2 | 3, data: Float64Array, tag: object): void => { fields.push({ ...FRESH, name, unit, space, components, data, step, ...tag }); };
  put('u_re', 'm', dim as 2 | 3, ur, tagU); put('u_im', 'm', dim as 2 | 3, ui, tagU); put('normu', 'm', 1, un, tagU);
  if (p.dielectric.some((c) => c === 1)) { put('V_re', 'V', 1, Vr, tagV); put('V_im', 'V', 1, Vi, tagV); put('V_abs', 'V', 1, Va, tagV); }
  return { fields, factor: [cr, ci] };
}

export async function solvePiezoWaves(p: PiezoProblem): Promise<Solution & { detail: Record<string, unknown> }> {
  const timer = new StageTimer(), m = p.mesh, dim = m.dim, who = p.who ?? 'piezo', st = p.study as { nModes: number; shiftHz?: number | null };
  if (p.floating.some((f) => f.branches?.length)) throw new Error(`${who}: capacitors and inductors on a terminal are not solved in an eigen study with a wavevector or an absorbing layer; remove them or use a frequency study`);
  const L = p.layers;
  if (L && !(st.shiftHz && st.shiftHz > 0)) throw new Error(`${who}: an eigen study with an absorbing layer needs the frequency to search near (settings.shift): the strength of the layer belongs to it`);
  timer.start('assemble');
  // a potential that does not repeat is free by a constant at every wavevector
  const s0 = assemblePiezo(p), bodies = p.openPotential ? holdPotentials(p, s0) : null;
  if (p.fluid && L) requireDryLayers(m, p.fluid, p.solid, L);
  const W = p.fluid ? addFluid(m, p.solid, s0, p.fluid) : null, s = W ? W.sys : s0, { pat, K, KI, M, MI, floatDof, ties, turn } = s, damp = s0.damp, lossy = !!L || !!damp || !!W;
  if (W && !(st.shiftHz && st.shiftHz > 0)) throw new Error(`${who}: an eigen study of this solid in a fluid needs the frequency to search near (settings.shift)`);
  const w = 2 * Math.PI * (st.shiftHz ?? 0), Kr = K.slice(), Ki = KI ? KI.slice() : new Float64Array(pat.nnz), Mr = M.slice(), Mi = MI ? MI.slice() : new Float64Array(pat.nnz);
  if (L) for (const l of assembleLayers(p, turn, layerPatterns(p, s, L), L, layerFrame(p, L, ties?.lattice ?? [], [{ id: 'ground', select: p.ground, V: 0 }, ...p.potentials.map((x) => ({ ...x, V: 0 })), ...p.floating.map((x) => ({ id: x.id, select: x.select }))]), w)) l.on.src.forEach((g, z) => { Kr[g]! += l.Kr[z]!; Ki[g]! += l.Ki[z]!; Mr[g]! += l.Mr[z]!; Mi[g]! += l.Mi[z]!; });
  // entries of the solid come first in each row of the system with a fluid
  if (damp) for (let i = 0; i < s0.n; i++) for (let q = s0.pat.rowptr[i]!, z = pat.rowptr[i]!; q < s0.pat.rowptr[i + 1]!; q++, z++) { Mr[z]! += damp.re[q]!; Mi[z]! += damp.im[q]!; }
  // rows of the fluid: K_f p + i omega D p = omega^2 (M_f p + C^T u), here over w^2, so that the matrix at omega = w is that of a frequency study
  const w2 = w * w, F = W?.split(w) ?? null, D = F?.D ? { re: new Float64Array(pat.nnz), im: new Float64Array(pat.nnz) } : null;
  if (F) {
    for (let i = s0.n; i < s.n; i++) for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) if (pat.colidx[z]! < s0.n) { Mr[z]! -= Kr[z]! / w2; Mi[z]! -= Ki[z]! / w2; Kr[z] = 0; Ki[z] = 0; }
    F.on.src.forEach((g, z) => { Kr[g]! += F.K.re[z]! / w2; Ki[g]! += F.K.im[z]! / w2; Mr[g]! += F.M.re[z]! / w2; Mi[g]! += F.M.im[z]! / w2; if (D) { D.re[g]! += F.D!.re[z]! / w2; D.im[g]! += F.D!.im[z]! / w2; } });
  }
  const { free, R, d, cut, K: A, M: B } = freeSystem(s, { re: Kr, im: Ki }, { re: Mr, im: Mi }, W ? Kr.map((v, z) => v - w2 * Mr[z]!) : undefined), n = R.pat.n;
  const body = { re: cut(M), im: MI ? cut(MI) : new Float64Array(R.pat.nnz) };
  timer.stop('assemble');
  timer.start('solve');
  const notes: string[] = [], open: string[] = [];
  let lam: Array<readonly [number, number]>, vecs: CVec[], solver: string, iterations = 0, residual: number[];
  if (lossy) {
    const problem = { pat: R.pat, K: A, M: B }, common = { ...FRESH, sigma: w > 0 ? w * w : belowSpectrum(p), nWant: st.nModes, tol: 1e-10, record: modeSearch({ ...FRESH, modes: st.nModes, tol: 1e-10 }), ...(p.signal ? { signal: p.signal } : {}) };
    const { sigma: _, ...rest } = common, r = D ? quadraticModes({ ...problem, D: { re: cut(D.re), im: cut(D.im) } }, { ...rest, w }) : turn || W ? generalModes(problem, common) : { ...complexShiftInvert({ ...problem, sym: analyze(R.pat) }, { ...FRESH, ...common, factor: 'wasm' }), doubled: false };
    const near = r.pairs.slice(0, st.nModes).sort((a, b) => a.lambda[0] - b.lambda[0]);
    lam = near.map((x) => x.lambda); vecs = near.map((x) => x.x); residual = near.map((x) => x.residual); iterations = r.basis;
    solver = `complex ${turn ? 'pencil of one periodic cell' : 'symmetric pencil'}, shift-invert block Arnoldi, LDL^T (supernodal${r.doubled ? ', of twice the size' : ''})`;
    if (r.converged) notes.push(`${who}: the list of modes near the search frequency is not proved complete: no count of modes exists with an absorber or an open side`);
    else { open.push(`${MODE_MAY_BE_MISSING}: the search near the frequency did not converge fully. Ask for fewer modes or search at another frequency`); notes.push(...open); }
  } else {
    const r = hermitianEigen({ ...FRESH, pat: R.pat, K: A, M: B, sigma: w > 0 ? w * w : belowSpectrum(p), want: st.nModes, tol: 1e-10, ...(p.signal ? { signal: p.signal } : {}) });
    lam = r.lambda.map((l) => [l, 0]); vecs = r.vecs; residual = r.residual; iterations = r.applications;
    solver = `Hermitian pencil of one periodic cell, shift-invert block Arnoldi, ${r.factor} (supernodal)`;
    open.push(...openReasons(r));
    notes.push(...open);
    r.rounded.forEach((x, i) => { if (x > 1e-2 * Math.abs(r.lambda[i]!)) notes.push(`${who}: rounding limits the frequency of mode ${i + 1}; use a larger wavevector`); });
  }
  timer.stop('solve');
  const fields: FieldData[] = [], scalars: Solution['scalars'] = {}, freqs = new Float64Array(vecs.length), imag = new Float64Array(vecs.length);
  vecs.forEach((x, i) => {
    const om = csqrt([lam[i]![0], lam[i]![1]]), f = lossy ? om[0] / (2 * Math.PI) : hertz(lam[i]![0]);
    freqs[i] = f;
    scalars[`f_${i}`] = scalar(f, 'Hz');
    const e = cdotc(x, hermitianMul(R.pat, body, x))[0], shape = modeFields(p, s, { free, index: R.map, d }, x, e, i, bodies), [cr, ci] = shape.factor;
    if (lossy) {
      const g = absorberShare(p, shape.fields[0]!.data as Float64Array, shape.fields[1]!.data as Float64Array);   // the rest of the solid holds 1 - g.damped
      imag[i] = om[1] / (2 * Math.PI);
      scalars[`fIm_${i}`] = scalar(imag[i]!, 'Hz'); scalars[`Q_${i}`] = scalar(om[0] / (2 * om[1]), '1'); scalars[`layer_${i}`] = scalar((g.layers + g.damped) / (1 + g.layers), '1');
    }
    fields.push(...shape.fields);
    if (W) {
      const pr = new Float64Array(nNodes(m)).fill(NaN), pi = pr.slice(), tag = p.tags ? { physics: p.fluid!.id } : {}, space = cellOrder(m) === 2 ? 'H1P2' as const : 'H1P1' as const;
      for (let v = 0; v < pr.length; v++) {
        const g = W.at[v]!, j = g >= 0 ? R.map[g]! : -1; if (g < 0) continue;
        const x0 = j < 0 ? 0 : x.re[j]! * d[j]!, y0 = j < 0 ? 0 : x.im[j]! * d[j]!, tr = W.turn ? W.turn.re[v]! : 1, ti = W.turn ? W.turn.im[v]! : 0, x1 = tr * x0 - ti * y0, y1 = tr * y0 + ti * x0;
        pr[v] = x1 * cr - y1 * ci; pi[v] = x1 * ci + y1 * cr;
      }
      for (const [name, data] of [['p_re', pr], ['p_im', pi], ['p_abs', pr.map((v, i) => Math.hypot(v, pi[i]!))]] as const) fields.push({ ...FRESH, name, unit: 'Pa', space, components: 1, data, step: i, ...tag });
      // kinetic energy: 1 in the solid (its normalisation) against int |grad p|^2 / (rho |omega|^4) in the fluid outside its layers
      scalars[`solid_${i}`] = scalar(1 / (1 + W.gradient(pr, pi) / (lam[i]![0] ** 2 + lam[i]![1] ** 2)), '1');
    }
    p.floating.forEach((q, j) => { const a = x.re[R.map[floatDof[j]!]!]! * d[R.map[floatDof[j]!]!]!, b = x.im[R.map[floatDof[j]!]!]! * d[R.map[floatDof[j]!]!]!; scalars[`V_${q.id}_re_${i}`] = scalar(a * cr - b * ci, 'V'); scalars[`V_${q.id}_im_${i}`] = scalar(a * ci + b * cr, 'V'); });
  });
  if (ties) ['x', 'y', 'z'].slice(0, dim).forEach((c, i) => { scalars[`k${c}`] = scalar(ties.k[i]!, '1/m'); });
  if (damp) notes.push(`${who}: layer_<k> is the share of the kinetic energy of a mode that lies where the density is damped${L ? ' or in the absorbing layer' : ''}. Modes with most of it there belong to the absorber, not to the body. Whether the damping rises gently enough is not checked here: change its strength by a factor of two and compare fIm`);
  if (L) notes.push(`${who}: the absorbing layer is set for ${(st.shiftHz! / 1e9).toPrecision(4)} GHz; layer_<k> is the share of the kinetic energy of a mode that lies in the layer. Modes with most of it there belong to the layer, not to the body, and change with its thickness. Whether the layer absorbs every wave is not checked here; a frequency study near the mode does it`);
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { ...FRESH, module: 'piezoelectric-waves', model: p.model, study: p.study, k: ties?.k ?? null, layer: !!L, ...(damp ? { damped: p.damped!.ids } : {}), mesh: m.hash } }),
    fields, steps: { kind: 'eigen', values: freqs, unit: 'Hz', ...(lossy ? { imag } : {}) }, scalars,
    stats: { ...FRESH, dof: n, nnz: R.pat.nnz, iterations, residual: Math.max(...residual), solver }, timer,
  });
  attachMesh(sol, m);
  const o = sol as Solution & { notes?: string[]; normalization?: string };
  o.normalization = PIEZO_WAVES_NORMALIZATION;
  if (notes.length) o.notes = [...new Set(notes)];
  markOpen(sol, open);
  return Object.assign(sol, { detail: { ...FRESH, n, residual, lambda: lam } });
}
