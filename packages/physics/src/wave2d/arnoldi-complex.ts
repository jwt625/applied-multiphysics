// SPDX-License-Identifier: GPL-3.0-or-later
// Eigenpairs of a complex symmetric pencil K x = lambda M x nearest a shift sigma (DevLog-071): block Arnoldi in complex
// arithmetic on (K - sigma M)^-1 M with the supernodal complex LDL^T of @amp/core, full reorthogonalisation, a growing
// basis (no restart), then one inverse iteration and a Rayleigh-Ritz step in the unconjugated product x^T M y. Modes of a
// round resonator come in pairs with equal eigenvalues (exp(+-j m phi)); each travelling member has x^T M x = 0, so a
// cluster gets a basis that is orthonormal in that product (standing waves) before the quotient is taken.

import { FRESH } from '@amp/spec/fresh';
import { CMat, cmatEig } from '@amp/core/la/dense';
import { makeFactor, type FactorKind } from '@amp/core/la/ldlt-select';
import type { SymbolicAnalysis } from '@amp/core/la/types';
import type { ModeSearch } from '../common/convergence.ts';
import type { Csr, Cx } from './kernel.ts';

export interface CVec { re: Float64Array; im: Float64Array }
export interface CMatrix { re: Float64Array; im: Float64Array }
export interface Pencil { pat: Csr; sym: SymbolicAnalysis; K: CMatrix; M: CMatrix }
export interface CEigenPair { lambda: Cx; x: CVec; residual: number }

export function cspmv(p: Csr, A: CMatrix, x: CVec): CVec {
  const n = p.n, yr = new Float64Array(n), yi = new Float64Array(n), rp = p.rowptr, ci = p.colidx, ar = A.re, ai = A.im, xr = x.re, xi = x.im;
  for (let i = 0; i < n; i++) {
    let sr = 0, si = 0;
    for (let k = rp[i]!; k < rp[i + 1]!; k++) { const j = ci[k]!, a = ar[k]!, b = ai[k]!; sr += a * xr[j]! - b * xi[j]!; si += a * xi[j]! + b * xr[j]!; }
    yr[i] = sr; yi[i] = si;
  }
  return { re: yr, im: yi };
}
/** x^T y (unconjugated) */
export function bdot(x: CVec, y: CVec): Cx {
  let r = 0, i = 0;
  for (let k = 0; k < x.re.length; k++) { const a = x.re[k]!, b = x.im[k]!, c = y.re[k]!, d = y.im[k]!; r += a * c - b * d; i += a * d + b * c; }
  return [r, i];
}
/** x^H y */
export function hdot(x: CVec, y: CVec): Cx {
  let r = 0, i = 0;
  for (let k = 0; k < x.re.length; k++) { const a = x.re[k]!, b = x.im[k]!, c = y.re[k]!, d = y.im[k]!; r += a * c + b * d; i += a * d - b * c; }
  return [r, i];
}
/** y += c x */
export function caxpy(y: CVec, c: Cx, x: CVec): void {
  const [r, i] = c;
  for (let k = 0; k < y.re.length; k++) { const a = x.re[k]!, b = x.im[k]!; y.re[k]! += r * a - i * b; y.im[k]! += r * b + i * a; }
}
export function cscaleVec(x: CVec, c: Cx): void {
  for (let k = 0; k < x.re.length; k++) { const a = x.re[k]!, b = x.im[k]!; x.re[k] = c[0] * a - c[1] * b; x.im[k] = c[0] * b + c[1] * a; }
}
export const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cdiv = (a: Cx, b: Cx): Cx => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
/** principal root */
export function csqrt(z: Cx): Cx {
  const r = Math.hypot(z[0], z[1]);
  if (r === 0) return [0, 0];
  if (z[0] >= 0) { const a = Math.sqrt((r + z[0]) / 2); return [a, z[1] / (2 * a)]; }
  const b = Math.sqrt((r - z[0]) / 2) * (z[1] < 0 ? -1 : 1);
  return [z[1] / (2 * b), b];
}
export const cabs = (z: Cx) => Math.hypot(z[0], z[1]);
const normOf = (x: CVec) => Math.sqrt(hdot(x, x)[0]);

export interface CArnoldiOptions {
  sigma: number; nWant: number; block?: number; tol?: number; maxBasis?: number; /** vectors beyond maxBasis for a search that has not reached its tolerance there */ limit?: number; seed?: number;
  start?: CVec[]; factor?: FactorKind | null; signal?: AbortSignal;
  /** 1 = unknown whose row of K is zero: M x is held at zero there, which keeps the null vectors of K (lambda = 0) out of the search */
  noNull?: Uint8Array;
  /** record of the residuals */
  record?: ModeSearch | null;
}
export interface CArnoldiResult { pairs: CEigenPair[]; converged: boolean; /** largest residual of the search over the size of its value */ worst: number; basis: number; nPerturbed: number }

/** The nWant eigenpairs nearest sigma, sorted by distance to it. */
export function complexShiftInvert(p: Pencil, o: CArnoldiOptions): CArnoldiResult {
  const { pat, K, M } = p, n = pat.n, b = o.block ?? 2, tol = o.tol ?? 1e-9;
  const Ar = new Float64Array(pat.nnz), Ai = new Float64Array(pat.nnz);
  for (let q = 0; q < pat.nnz; q++) { Ar[q] = K.re[q]! - o.sigma * M.re[q]!; Ai[q] = K.im[q]! - o.sigma * M.im[q]!; }
  const fac = makeFactor(o.factor ?? null, p.sym), fr = fac.factor(Ar, Ai);
  if (!fr.ok) throw new Error('resonances: the factorisation at the search frequency failed; change the search frequency slightly');
  const op = (x: CVec): CVec => {
    if (o.signal?.aborted) throw new Error('run cancelled');
    const y = cspmv(pat, M, x), z = o.noNull;
    if (z) for (let i = 0; i < n; i++) if (z[i]) { y.re[i] = 0; y.im[i] = 0; }
    return (fr.nPerturbed > 0 ? fac.solveRefined(pat, Ar, Ai, y.re, y.im, { maxSteps: 3, tol: 1e-13 }) : fac.solve(y.re, y.im)) as CVec;
  };
  const { X, approx, converged, worst, basis } = searchNear(n, op, o, b, tol);
  // clusters of equal eigenvalues
  const used = new Set<number>(), pairs: CEigenPair[] = [];
  for (let i = 0; i < X.length; i++) {
    if (used.has(i)) continue;
    const cl = [i];
    for (let j = i + 1; j < X.length; j++) if (!used.has(j) && cabs([approx[j]![0] - approx[i]![0], approx[j]![1] - approx[i]![1]]) < 1e-5 * cabs(approx[i]!)) cl.push(j);
    cl.forEach((j) => used.add(j));
    pairs.push(...cluster(p, cl.map((j) => X[j]!)));
  }
  const d = (z: Cx) => Math.hypot(z[0] - o.sigma, z[1]);
  pairs.sort((x, y) => d(x.lambda) - d(y.lambda));
  return { ...FRESH, pairs, converged, worst, basis, nPerturbed: fr.nPerturbed };
}

/** Block Arnoldi on op = (K - sigma M)^-1 M: the nWant values nearest sigma and their vectors after one more application, scaled to length 1. */
export function searchNear(n: number, op: (x: CVec) => CVec, o: CArnoldiOptions, b = o.block ?? 2, tol = o.tol ?? 1e-9): { X: CVec[]; approx: Cx[]; converged: boolean; worst: number; basis: number } {
  let s = (o.seed ?? 20261226) >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 - 0.5; };
  const random = (): CVec => ({ re: Float64Array.from({ length: n }, rnd), im: Float64Array.from({ length: n }, rnd) });
  const V: CVec[] = [];
  const H: Cx[][] = [];   // H[col][row]
  /** orthonormalise w against V, append it, return the coefficients */
  const add = (w: CVec): Cx[] => {
    const h: Cx[] = V.map(() => [0, 0] as Cx), n0 = normOf(w);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < V.length; i++) { const c = hdot(V[i]!, w); h[i]![0] += c[0]; h[i]![1] += c[1]; caxpy(w, [-c[0], -c[1]], V[i]!); }
    let nw = normOf(w);
    if (!(nw > 1e-13 * n0)) {   // dependent: go on with a random direction
      w = random();
      for (let pass = 0; pass < 2; pass++) for (const v of V) { const c = hdot(v, w); caxpy(w, [-c[0], -c[1]], v); }
      cscaleVec(w, [1 / normOf(w), 0]); nw = 0;
    } else cscaleVec(w, [1 / nw, 0]);
    V.push(w); h.push([nw, 0]);
    return h;
  };
  for (let c = 0; c < b; c++) {
    const w = random();
    if (o.start?.length) { cscaleVec(w, [1e-3 / normOf(w), 0]); for (let j = c; j < o.start.length; j += b) { const x = o.start[j]!; caxpy(w, [1 / normOf(x), 0], x); } }
    // the first application removes the parts on fixed nodes
    add(op(w));
  }
  const nw = Math.min(o.nWant, n), cap = Math.min(n - b, o.maxBasis ?? Math.max(60, 6 * nw + 40));
  // a search that is not done at the usual size goes on to half as much again
  const most = Math.max(cap, Math.min(n - b, o.limit ?? cap));
  let m = 0, Y: CMat | null = null, mu: Cx[] = [], ord: number[] = [], converged = false, worst = Infinity;
  while (m < most) {
    for (let c = 0; c < b; c++) { H.push(add(op(V[m]!))); m++; }
    if (m < nw + 2 * b || (m % (4 * b) !== 0 && m !== cap && m < most)) continue;
    const S = new CMat(m, m, new Float64Array(m * m), new Float64Array(m * m));
    for (let c = 0; c < m; c++) for (let r = 0; r < Math.min(m, H[c]!.length); r++) { S.re[r * m + c] = H[c]![r]![0]; S.im[r * m + c] = H[c]![r]![1]; }
    const e = cmatEig(S, { tolCluster: 1e-13 });
    mu = Array.from(e.values.re, (r, i) => [r, e.values.im[i]!] as Cx);
    ord = mu.map((_, i) => i).sort((i, j) => cabs(mu[j]!) - cabs(mu[i]!)).slice(0, nw);
    Y = e.vectors as CMat;
    // residual of a Ritz pair: the rows of H below m applied to y
    const left = (k: number): number => {
      let r2 = 0;
      for (let r = m; r < m + b; r++) {
        const t: Cx = [0, 0];
        for (let c = Math.max(0, m - b); c < m; c++) { const h = H[c]![r]; if (!h) continue; const z = cmul(h, [Y!.re[c * m + k]!, Y!.im[c * m + k]!]); t[0] += z[0]; t[1] += z[1]; }
        r2 += t[0] ** 2 + t[1] ** 2;
      }
      return Math.sqrt(r2);
    };
    const res = ord.map((k) => left(k) / cabs(mu[k]!));
    worst = Math.max(...res); o.record?.step(m, res);
    converged = ord.every((k) => left(k) <= tol * cabs(mu[k]!));
    if (converged) break;
  }
  o.record?.end(converged);
  // Ritz vectors, one inverse iteration
  let X = ord.map((k) => { const x: CVec = { re: new Float64Array(n), im: new Float64Array(n) }; for (let c = 0; c < m; c++) caxpy(x, [Y!.re[c * m + k]!, Y!.im[c * m + k]!], V[c]!); return x; });
  V.length = 0;
  X = X.map((x) => { const y = op(x); cscaleVec(y, [1 / normOf(y), 0]); return y; });
  const approx = ord.map((k) => { const t = cdiv([1, 0], mu[k]!); return [t[0] + o.sigma, t[1]] as Cx; });
  return { ...FRESH, X, approx, converged, worst, basis: m };
}

/** Rayleigh-Ritz of one cluster in the unconjugated product: x^T M x = 1, x_i^T M x_j = 0. */
function cluster(p: Pencil, X: CVec[]): CEigenPair[] {
  const n = p.pat.n, comb = (vs: CVec[], c: Cx[]): CVec => { const x: CVec = { re: new Float64Array(n), im: new Float64Array(n) }; vs.forEach((v, i) => { if (c[i]![0] !== 0 || c[i]![1] !== 0) caxpy(x, c[i]!, v); }); return x; };
  let rest = X, B: CVec[] = [];
  while (rest.length) {
    // candidate with the largest |x^T M x| / x^H x among the vectors and their pairwise sums and differences
    const cand: Cx[][] = [];
    for (let i = 0; i < rest.length; i++) { cand.push(rest.map((_, k) => [k === i ? 1 : 0, 0] as Cx)); for (let j = i + 1; j < rest.length; j++) for (const s of [1, -1]) cand.push(rest.map((_, k) => [k === i ? 1 : k === j ? s : 0, 0] as Cx)); }
    let best: CVec | null = null, bn: Cx = [0, 0], bv = -1, bc = 0;
    cand.forEach((c) => { const x = comb(rest, c), g = bdot(x, cspmv(p.pat, p.M, x)), v = cabs(g) / hdot(x, x)[0]; if (v > bv) { bv = v; best = x; bn = g; bc = c.findIndex((z) => z[0] !== 0); } });
    const x = best!;
    cscaleVec(x, cdiv([1, 0], csqrt(bn)));
    const Mx = cspmv(p.pat, p.M, x);
    B.push(x);
    rest = rest.filter((_, k) => k !== bc).map((v) => { const c = bdot(Mx, v), w = { re: Float64Array.from(v.re), im: Float64Array.from(v.im) }; caxpy(w, [-c[0], -c[1]], x); const q = normOf(w); cscaleVec(w, [1 / (q || 1), 0]); return w; });
  }
  const k = B.length;
  if (k > 1) {
    // rotate to the eigenvectors when the pair is split by the mesh; keep the basis when it is not
    const KB = B.map((x) => cspmv(p.pat, p.K, x)), A = new CMat(k, k, new Float64Array(k * k), new Float64Array(k * k));
    let tr: Cx = [0, 0];
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const v = bdot(B[i]!, KB[j]!); A.re[i * k + j] = v[0]; A.im[i * k + j] = v[1]; if (i === j) tr = [tr[0] + v[0] / k, tr[1] + v[1] / k]; }
    for (let i = 0; i < k; i++) { A.re[i * k + i]! -= tr[0]; A.im[i * k + i]! -= tr[1]; }
    const e = cmatEig(A), Q = e.vectors as CMat, R = Array.from({ length: k }, (_, c) => comb(B, Array.from({ length: k }, (_, r) => [Q.re[r * k + c]!, Q.im[r * k + c]!] as Cx)));
    const g = R.map((x) => bdot(x, cspmv(p.pat, p.M, x)));
    if (g.every((z) => cabs(z) > 0.1)) { R.forEach((x, i) => cscaleVec(x, cdiv([1, 0], csqrt(g[i]!)))); B = R; }
  }
  return B.map((x) => {
    const Kx = cspmv(p.pat, p.K, x), Mx = cspmv(p.pat, p.M, x), lambda = cdiv(bdot(x, Kx), bdot(x, Mx));
    const nk = normOf(Kx), nm = normOf(Mx);
    caxpy(Kx, [-lambda[0], -lambda[1]], Mx);
    return { ...FRESH, lambda, x, residual: normOf(Kx) / (nk + cabs(lambda) * nm) };
  });
}
