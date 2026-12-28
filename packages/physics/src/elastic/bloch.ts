// SPDX-License-Identifier: GPL-3.0-or-later
// Elastic waves in periodic bodies (lane solid-periodic, 2026-12-27): modes u(x) = w(x) exp(-j k.x) with w periodic, at
// one real wavevector (eigen study) or along a path (bands study, the form of wave2d/bands.ts). Plane stress, plane
// strain and 3D, isotropic or with a stiffness tensor; one to three periodic directions; the other boundaries fixed,
// free, on rollers. K and M are those of modal.ts; the reduction to one cell side, the Hermitian eigenproblem and the
// mode following are common/bloch.ts. Time convention exp(+j omega t).
// Modes at 0 Hz: the motions without strain that the supports leave free and that repeat with the factor of the
// wavevector (shifts, and the turn about the axis of a bar) are found from the geometry, not from a small eigenvalue:
// the slowest bending waves of a thin beam lie many decades below the other modes.

import { FRESH } from '@amp/spec/fresh';
import type { FieldData, Mesh, RunContext, Solution, StudyNode } from '@amp/spec/types';
import { jacobiEigen } from '@amp/core/la/sparse';
import { facetsOn, nCells, nNodes } from '../common/mesh.ts';
import { cellOrder } from '../common/scalar.ts';
import { eigenCheckNote, rigidModeResiduals } from '../common/eigen.ts';
import { LOSSY, freeMotions, hertz, ritz, roundUp } from '../common/rigid.ts';
import { StageTimer, attachMesh, checkAbort, makeSolution } from '../common/solution.ts';
import { BlochReduction, ModeFollower, PeriodicNodes, bandPath, pathReasons, cdotc, clusterVectors, embedValues, embedding, hermitianEigen, hermitianMul, type CVec, type Embedding } from '../common/bloch.ts';
import { dofPattern, isoD, solidConstraints, voigtSize, type SolidModel } from '../coupled/assemble.ts';
import { turnMatrix, turnVector, type NodeFrames } from '../coupled/frames.ts';
import { lawOf } from './crystal.ts';
import { solidMask, withNotes, type ElasticProblem } from './index.ts';
import { assembleSolid, solidDofMap, solidLambdaScale, strainEnergies } from './modal.ts';

export const ELASTIC_BLOCH_NORMALIZATION = 'int rho |u|^2 dV = 1 over one cell (SI numbers, kg m^2; 2D per unit thickness), the largest component real and positive; time convention exp(+j omega t), u(x + a) = u(x) exp(-j k.a)';

export interface SolidPeriodic { id: string; select: string[]; /** k.a / (2 pi) along this pair */ k?: number; /** nothing varies between the two sides (coupled/periodic.ts) */ uniform?: boolean }
/** Path of a bands study: k in units of the reciprocal vectors of the periodic conditions, in their order. */
export interface SolidPath { kPath: Array<{ label: string; k: number[] }>; interpolate: number }

export interface BlochProblem extends ElasticProblem {
  rho: Float64Array;
  periodic: SolidPeriodic[];
  nModes: number;
  /** absent: one wavevector, from the `k` of the conditions */
  path?: SolidPath;
  shiftHz?: number | null;
  signal?: AbortSignal;
  progress?: RunContext['progress'];
}

/** Same meaning as BandsData of wave2d, wavevectors with dim components. */
export interface SolidBands {
  labels: Array<{ index: number; label: string }>;
  k: number[][]; kReduced: number[][];
  /** path length (1/m) */
  distance: number[];
  /** Hz, per wavevector in rising order */
  f: number[][];
  /** per wavevector: position in f of the mode that started as number b at the first one, -1 once it has left the list */
  follow: number[][];
  lattice: { a: number[][]; b: number[][] };
  fieldSteps: Array<{ step: number; label: string; k: number; band: number }>;
}
export type BlochSolution = Solution & { detail: { vecs: CVec[][]; residual: number[][]; orthogonality: number; weakestShare: number } };

/** What a periodic body cannot be; the same sentences for readiness and run. */
export function periodicReasons(o: { study: string; axisym: boolean; periodic: number; path?: unknown; /** a solid alone in an eigen or bands study: its solver does not tie the nodes between the sides */ uniform?: boolean }): string[] {
  const out: string[] = [];
  if (o.uniform && o.study !== 'frequency') out.push(`a periodic pair with uniform: true is solved in frequency studies, and in eigen studies with a piezoelectric coupling; the ${o.study} study of a solid alone would ignore it`);
  if (o.periodic && o.axisym) out.push('periodic conditions are not supported in an axisymmetric model');
  if (o.periodic && o.study !== 'eigen' && o.study !== 'bands' && o.study !== 'frequency') out.push(`periodic conditions of a solid are used by eigen, bands and frequency studies; a ${o.study} study would ignore them`);
  if (!o.periodic && o.study === 'bands') out.push('a bands study needs a cell with one or more periodic conditions');
  if (o.periodic && o.study === 'bands') out.push(...pathReasons(o.path, o.periodic));
  return out;
}

/**
 * Motions without strain that go on from cell to cell with the factor `p`: combinations of the free motions of the
 * bodies whose two sides fit. Reduced unknowns, orthonormal in M.
 */
function motionsAt(free: readonly Float64Array[], dim: number, pm: PeriodicNodes, red: BlochReduction, p: CVec, M: CVec): CVec[] {
  const m = free.length;
  if (!m) return [];
  // mismatch d_i = u_i - p u_root of combination c = (c_r, c_i): |sum c d|^2 as a real quadratic form of twice the size
  const H = new Float64Array(4 * m * m), a = new Float64Array(m), b = new Float64Array(m);
  let size = 0;
  for (let v = 0; v < pm.nn; v++) {
    const r = pm.root[v]!;
    if (r === v) continue;
    for (let d = 0; d < dim; d++) {
      for (let i = 0; i < m; i++) { const u = free[i]![dim * v + d]!, w = free[i]![dim * r + d]!; a[i] = u - p.re[v]! * w; b[i] = -p.im[v]! * w; size += u * u + w * w; }
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
        const s = a[i]! * a[j]! + b[i]! * b[j]!, t = a[i]! * b[j]! - b[i]! * a[j]!;   // conj(d_i) d_j
        H[2 * m * i + j]! += s; H[2 * m * (m + i) + m + j]! += s; H[2 * m * i + m + j]! -= t; H[2 * m * (m + i) + j]! += t;
      }
    }
  }
  const e = jacobiEigen(H, 2 * m), xs: Float64Array[] = [], n = red.n;
  for (let q = 0; q < 2 * m; q++) {
    if (e.values[q]! > 1e-14 * size) continue;
    const x = new Float64Array(2 * n);
    for (let i = 0; i < m; i++) { const cr = e.vectors[2 * m * i + q]!, ci = e.vectors[2 * m * (m + i) + q]!; for (let t = 0; t < n; t++) { const u = free[i]![red.at[t]!]!; x[t]! += cr * u; x[n + t]! += ci * u; } }
    xs.push(x);
  }
  return clusterVectors(xs, n, red.pat, M, xs.length / 2).map((v) => { const s = 1 / Math.sqrt(cdotc(v, hermitianMul(red.pat, M, v))[0]); return { re: v.re.map((t) => t * s), im: v.im.map((t) => t * s) }; });
}

/**
 * A wavevector with the same motions without strain as `k`, at which the others are far from being one: the phase of a
 * long wave differs so little from 1 that rounding would hide it. Components alike in size keep their ratio.
 */
function apart(k: readonly number[]): number[] {
  const d = k.map((v) => { const t = v - Math.round(v); return Math.abs(t) > 1e-14 ? t : 0; });
  return d.map((t) => { if (!t) return 0; const big = Math.max(...d.map(Math.abs).filter((v) => v <= 100 * Math.abs(t))); return big < 0.05 ? (t * 0.05) / big : t; });
}

/** Largest difference (share of the frequency) of two searches up to which a frequency counts as known. */
const KNOWN = 0.01;
/** Rounding of the matrix over an eigenvalue from which the two searches can agree on a wrong value (against plate theory: off by up to 0.06 % below it, 1 % and more above, with a difference between them of 0.04 %). */
const BLIND = 1e12;

export async function solveElasticBloch(p: BlochProblem): Promise<BlochSolution> {
  const timer = new StageTimer(), m: Mesh = p.mesh, dim = m.dim, nn = nNodes(m), nc = nCells(m), model = p.model as SolidModel;
  const what = p.path ? 'bands' : 'eigen';
  const bad = periodicReasons({ study: what, axisym: !!m.axisym || model === 'axisym', periodic: p.periodic.length });
  if (bad.length) throw new Error(`elastic: ${bad.join('; ')}`);
  if ((dim === 3) !== (model === '3d')) throw new Error(`elastic: model ${model} on a ${dim}D mesh`);
  const mask = solidMask(p);
  for (let e = 0; e < nc; e++) if (mask[e] && !(p.rho[e]! > 0)) throw new Error(`elastic ${what}: density missing or not positive on cell ${e}`);
  timer.start('assemble');
  const laws = new Map<string, Float64Array>();
  const D = (e: number) => { const law = lawOf(p.crystal, model, e); if (law) return law.D; const key = `${p.E[e]},${p.nu[e]}`; let v = laws.get(key); if (!v) { v = isoD(model, p.E[e]!, p.nu[e]!); laws.set(key, v); } return v; };
  const { dm, active } = solidDofMap(m, mask), pat = dofPattern(m, dm);
  const K = new Float64Array(pat.nnz), M = new Float64Array(pat.nnz);
  assembleSolid({ mesh: m, model, mask, D, rho: p.rho, uDof: dm.map, pat, K, M });
  const frames: NodeFrames = new Map(), { fixed } = solidConstraints(m, model, p.bcs, frames);
  const pm = new PeriodicNodes(m, p.periodic.map((c) => ({ id: c.id, facets: facetsOn(m, c.select), ...(c.k !== undefined ? { k: c.k } : {}) })));
  if (frames.size) {
    for (let v = 0; v < nn; v++) { const a = frames.get(v), b = frames.get(pm.root[v]!); if (!!a !== !!b || a?.some((t, i) => Math.abs(t - b![i]!) > 1e-9)) throw new Error('elastic: a roller at an angle meets only one of two periodic sides; give both sides the same supports'); }
    turnMatrix(frames, pat, K, dim); turnMatrix(frames, pat, M, dim);
  }
  const held = Uint8Array.from(fixed, (f, i) => (f || !active[Math.floor(i / dim)] ? 1 : 0));
  const red = new BlochReduction(m, pm, pat, held, dim), free = freeMotions(m, mask, fixed, frames);
  timer.stop('assemble');
  if (!red.n) throw new Error('elastic: no free unknowns (every node is held)');
  // wavevectors
  const path = p.path ? bandPath(p.path.kPath, p.path.interpolate) : { k: [pm.kSetting.map((v) => v ?? 0)], label: ['k'] as Array<string | null> };
  const kVec = path.k.map((k) => pm.kFromReduced(k)), nb = Math.min(p.nModes, red.n);
  const scale = solidLambdaScale(m, mask, D, p.rho, voigtSize(model)), near = !!p.shiftHz && p.shiftHz > 0;
  const sigma = near ? (2 * Math.PI * p.shiftHz!) ** 2 : -0.01 * scale;
  const f: number[][] = [], residual: number[][] = [], all: CVec[][] = [], fields: FieldData[] = [], fieldSteps: SolidBands['fieldSteps'] = [], stepF: number[] = [];
  const notes: string[] = [...(p.notes ?? [])], scalars: Solution['scalars'] = {}, said = new Set<string>(), emb: { current: Embedding | null } = { current: null };
  const space = cellOrder(m) === 2 ? 'H1P2' as const : 'H1P1' as const, axes = ['x', 'y', 'z'].slice(0, dim);
  const say = (s: string | null) => { if (s && !said.has(s)) { said.add(s); notes.push(s); } };
  const M0 = red.reduce(pat, M, null, pm.phases(new Array<number>(dim).fill(0)));
  const rootX = new Float64Array(dim * red.n).map((_, i) => m.nodes[dim * Math.floor(red.at[Math.floor(i / dim)]! / dim) + i % dim]!);
  const follower = new ModeFollower(red.pat, M0, rootX, dim);
  let ortho = 0, applications = 0, factor = '', zeroRes = 0;
  const seen = new Set<string>();
  /** Modes in the span of `xs` without the motions `still`, eigenvalues from the strain energy, in rising order. */
  const strained = (xs: readonly CVec[], still: readonly CVec[], ph: CVec, Mk: CVec): Array<{ l: number; x: CVec }> => {
    const n = red.n, em = (emb.current ??= embedding(red.pat)), Me = embedValues(em, Mk);
    // a complex vector and j times it, as real vectors of twice the size
    const pair = (v: CVec): Float64Array[] => { const a = new Float64Array(2 * n), b = new Float64Array(2 * n); a.set(v.re); a.set(v.im, n); b.set(v.im.map((t) => -t)); b.set(v.re, n); return [a, b]; };
    const energy = (vs: Float64Array[]): Float64Array => {
      const at = vs.map((v) => { const re = new Float64Array(nn * dim), im = new Float64Array(nn * dim); red.expand(v.subarray(0, n), v.subarray(n), ph, re, im); turnVector(frames, dim, re); turnVector(frames, dim, im); return [re, im] as const; });
      const a = strainEnergies({ mesh: m, model, mask, D }, at.map((t) => t[0])), b = strainEnergies({ mesh: m, model, mask, D }, at.map((t) => t[1]));
      return a.map((t, i) => t + b[i]!);
    };
    const all = ritz(em.pat, Me, still.flatMap(pair), xs.flatMap(pair), energy), out: Array<{ x: CVec; Mx: CVec }> = [];
    // every mode comes twice, as v and j v: a vector that is new counts
    all.vecs.slice(all.vecs.length - 2 * xs.length).forEach((v, i, list) => {
      if (out.length >= xs.length) return;
      const x: CVec = { re: v.slice(0, n), im: v.slice(n) };
      for (const o of out) { const [a, b] = cdotc(o.Mx, x); for (let t = 0; t < n; t++) { x.re[t]! -= a * o.x.re[t]! - b * o.x.im[t]!; x.im[t]! -= a * o.x.im[t]! + b * o.x.re[t]!; } }
      const Mx = hermitianMul(red.pat, Mk, x), size = cdotc(x, Mx)[0];
      if (size < 1e-3 && list.length - i > xs.length - out.length) return;
      const s = 1 / Math.sqrt(size), y: CVec = { re: x.re.map((t) => t * s), im: x.im.map((t) => t * s) };
      out.push({ x: y, Mx: hermitianMul(red.pat, Mk, y) });
    });
    return out.map(({ x }) => ({ ...FRESH, l: energy([pair(x)[0]!])[0]!, x })).sort((a, b) => a.l - b.l);
  };
  for (let ki = 0; ki < kVec.length; ki++) {
    checkAbort(p.signal);
    p.progress?.('solve', ki / kVec.length, `wavevector ${ki + 1} of ${kVec.length}`, { of: kVec.length });
    timer.start('solve');
    const ph = pm.phases(kVec[ki]!), Kk = red.reduce(pat, K, null, ph), Mk = red.reduce(pat, M, null, ph);
    const search = (seed?: number) => hermitianEigen({ pat: red.pat, K: Kk, M: Mk, sigma, want: nb, kPsd: true, emb, ...(seed !== undefined ? { seed } : {}), ...(p.signal ? { signal: p.signal } : {}) });
    let e = search();
    applications += e.applications; factor = e.factor;
    // at 0 Hz: modes whose energy lies in the motions without strain
    const still = motionsAt(free, dim, pm, red, pm.phases(pm.kFromReduced(apart(path.k[ki]!))), Mk), Ms = still.map((v) => hermitianMul(red.pat, Mk, v));
    const isStill = (x: CVec) => { let s = 0; for (const y of Ms) { const [a, b] = cdotc(y, x); s += a * a + b * b; } return s > 0.5; };
    let zero = e.vecs.map(isStill), lam = e.lambda.map((l, i) => (zero[i] ? 0 : l));
    // long bending waves: rounding of the matrix is no longer small against the eigenvalue. The frequency then comes from
    // the strain energy of the shape, for two searches; their difference tells how well it is known
    const lossy = e.rounded.some((r, i) => !zero[i] && r > LOSSY * Math.abs(e.lambda[i]!));
    if (lossy) {
      const one = strained(e.vecs.filter((_, i) => !zero[i]), still, ph, Mk), e2 = search(20261227), zero2 = e2.vecs.map(isStill);
      const two = strained(e2.vecs.filter((_, i) => !zero2[i]), still, ph, Mk), rounded = Math.max(...e2.rounded.filter((_, i) => !zero2[i]));
      applications += e2.applications;
      const all2 = [...e2.vecs.flatMap((x, i) => (zero2[i] ? [{ ...FRESH, l: 0, x }] : [])), ...two].sort((a, b) => a.l - b.l), nz = zero2.filter((z) => z).length;
      const far = two.map((t, i) => (one[i] ? Math.abs(Math.sqrt(one[i]!.l / t.l) - 1) : 1)), blind = two.map((t) => rounded > BLIND * t.l), place = (ok: (i: number) => boolean) => two.flatMap((_, i) => (ok(i) ? [nz + i + 1] : [])).join(', ');
      const lost = place((i) => far[i]! > KNOWN || blind[i]!), rough = place((i) => far[i]! > 1e-3 && far[i]! <= KNOWN && !blind[i]!);
      const where = `at k = (${path.k[ki]!.join(', ')}), in units of the reciprocal vectors,`;
      if (lost) say(`elastic: ${where} the frequency of mode ${lost} is not resolved: the wave is so long that rounding hides what resists it. The value shown is the best estimate and can be wrong; it is not 0 Hz. Use a larger wavevector: far below the first bending mode the frequency goes with its square`);
      if (rough) say(`elastic: ${where} rounding limits the frequency of mode ${rough}: two independent searches differ by ${roundUp(100 * Math.max(...far.filter((v, i) => v <= KNOWN && !blind[i])))} %`);
      e = { ...e2, vecs: all2.map((t) => t.x) }; lam = all2.map((t) => t.l); zero = lam.map((l) => l === 0);
    }
    timer.stop('solve');
    timer.start('post');
    say(eigenCheckNote(e.check));
    if (!near && zero.filter((z) => z).length < Math.min(still.length, nb)) say(`elastic: at wavevector ${ki + 1} fewer modes at 0 Hz were found than the ${still.length} motions without strain of the cell; the lowest frequencies there may be mixtures`);
    if (e.unpaired) say(`elastic: ${e.unpaired} mode(s) at wavevector ${ki + 1} were found without their partner in the solver; one of several modes of equal frequency may be missing`);
    const fk = lam.map((l) => (l === 0 ? 0 : hertz(l))), rr = rigidModeResiduals(fk, e.residual);
    zeroRes = Math.max(zeroRes, rr.elastic ?? 0);
    f.push(fk); residual.push(e.residual); all.push(e.vecs);
    const MX = e.vecs.map((v) => hermitianMul(red.pat, Mk, v));
    for (let i = 0; i < MX.length; i++) for (let j = 0; j < i; j++) ortho = Math.max(ortho, Math.hypot(...cdotc(e.vecs[i]!, MX[j]!)));
    follower.add(kVec[ki]!, e.vecs, lam);
    fk.forEach((v, b) => { scalars[p.path ? `f_${b}_${ki}` : `f_${b}`] = { ...FRESH, value: v, unit: 'Hz' }; });
    if (!p.path) axes.forEach((x, d) => { scalars[`k${x}`] = { ...FRESH, value: kVec[ki]![d]!, unit: '1/m' }; });
    // shapes at every named point of the path
    const label = path.label[ki], key = path.k[ki]!.map((v) => v.toFixed(12)).join(',');
    if (label !== null && label !== undefined && !seen.has(key)) {
      seen.add(key);
      e.vecs.forEach((x, b) => {
        const re = new Float64Array(nn * dim), im = new Float64Array(nn * dim);
        red.expand(x.re, x.im, ph, re, im);
        turnVector(frames, dim, re); turnVector(frames, dim, im);
        let at = 0, big = -1;
        for (let i = 0; i < re.length; i++) { const s = re[i]! ** 2 + im[i]! ** 2; if (s > big * (1 + 1e-9)) { big = s; at = i; } }
        const s = Math.sqrt(big) || 1, c = re[at]! / s, d = -im[at]! / s;
        for (let i = 0; i < re.length; i++) { const u = re[i]!, v = im[i]!; re[i] = u * c - v * d; im[i] = u * d + v * c; }
        const step = stepF.length;
        // numbered by shape, as the table of modes reads them
        if (p.path) axes.forEach((x, d) => { scalars[`k${x}_${step}`] = { ...FRESH, value: kVec[ki]![d]!, unit: '1/m' }; });
        stepF.push(fk[b]!); fieldSteps.push({ ...FRESH, step, label, k: ki, band: b });
        fields.push({ ...FRESH, name: 'u_re', unit: 'm', space, components: dim as 2 | 3, data: re, step }, { ...FRESH, name: 'u_im', unit: 'm', space, components: dim as 2 | 3, data: im, step },
          { ...FRESH, name: 'normU', unit: 'm', space, components: 1, data: new Float64Array(nn).map((_, v) => { let t = 0; for (let d2 = 0; d2 < dim; d2++) t += re[dim * v + d2]! ** 2 + im[dim * v + d2]! ** 2; return Math.sqrt(t); }), step });
      });
    }
    timer.stop('post');
  }
  if (p.path) {
    for (let b = 0; b < nb; b++) { const col = f.map((r) => r[b]!); scalars[`fmax_${b}`] = { ...FRESH, value: Math.max(...col), unit: 'Hz' }; scalars[`fmin_${b}`] = { ...FRESH, value: Math.min(...col), unit: 'Hz' }; }
    follower.at.forEach((r, ki) => r.forEach((j, b) => { if (j >= 0) scalars[`follow_${b}_${ki}`] = { ...FRESH, value: f[ki]![j]!, unit: 'Hz' }; }));
  }
  const distance = [0];
  for (let i = 1; i < kVec.length; i++) distance.push(distance[i - 1]! + Math.hypot(...kVec[i]!.map((v, d) => v - kVec[i - 1]![d]!)));
  const bands: SolidBands = {
    labels: path.label.flatMap((l, index) => (l === null ? [] : [{ index, label: l }])), k: kVec, kReduced: path.k, distance, f, follow: follower.at, lattice: { a: pm.lattice, b: pm.reciprocal() }, fieldSteps,
  };
  const sol = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { ...FRESH, module: 'elastic-bloch', model, nModes: p.nModes, shiftHz: p.shiftHz ?? null, k: path.k, bcs: p.bcs.map((b) => b.type), mesh: m.hash } }),
    fields, steps: { kind: 'eigen', values: Float64Array.from(stepF), unit: 'Hz' }, scalars,
    stats: { ...FRESH, dof: red.n, nnz: red.pat.nnz, iterations: applications, residual: zeroRes, solver: `Hermitian pencil of one periodic cell, shift-invert block Arnoldi, ${factor} (supernodal)` },
    timer,
  });
  attachMesh(sol, m);
  const loads = p.bcs.filter((b) => b.type === 'traction' || b.type === 'pressure').length;
  if (loads) notes.push(`elastic: ${loads} load condition(s) have no effect on the eigenfrequencies (loads do not prestress the body in this study)`);
  const at = (k: readonly number[]) => k.map((v) => v.toPrecision(6)).join(', ');
  notes.push(p.path ? `bands: ${kVec.length} wavevectors, ${nb} bands in rising frequency; shapes at the named points of the path, in its order` : `eigen: ${nb} modes at the wavevector (${at(kVec[0]!)}) 1/m`);
  const lost = p.path ? follower.at.at(-1)!.filter((j) => j < 0).length : 0;
  if (lost) notes.push(`bands: ${lost} of the ${nb} modes of the first wavevector could not be followed to the end of the path (they leave the ${nb} lowest, or change shape by more than half between two points); more bands or more points follow them further`);
  withNotes(sol, notes);
  (sol as Solution & { normalization?: string }).normalization = ELASTIC_BLOCH_NORMALIZATION;
  Object.assign(sol, { wave2d: { kind: 'elastic', field: 'u', study: what, bands } });
  return Object.assign(sol, { detail: { ...FRESH, vecs: all, residual, orthogonality: ortho, weakestShare: follower.weakest } });
}

/** Settings of a bands study for a solid. */
export function solidPath(study: StudyNode): { path: SolidPath; nModes: number } {
  const s = (study.settings ?? {}) as { kPath?: SolidPath['kPath']; interpolate?: number; nBands?: number };
  return { path: { kPath: s.kPath ?? [], interpolate: s.interpolate ?? 4 }, nModes: s.nBands ?? 8 };
}
