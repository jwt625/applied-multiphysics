// SPDX-License-Identifier: GPL-3.0-or-later
// Eigenpairs of K x = lambda M x nearest a shift for complex matrices without symmetry of their values, on a symmetric
// pattern: one cell of an absorbing body at a wavevector (lane wave8-a, 2026-12-28). There K(k)^T = K(-k), so K is
// neither symmetric nor Hermitian. The solves go through a complex symmetric matrix all the same: with S = (A + A^T) / 2
// and T = (A - A^T) / 2, the stationary point of (p - q)^T A (p + q) - b^T (p - q) is
//   [[S, T], [T^T, -S]] [p; q] = [b; -b] / 2,   A (p + q) = b,   A^T (p - q) = 0,
// factored by the supernodal complex LDL^T with twice the unknowns. Where T = 0 (no wavevector, or neighbours in
// opposite phase) A itself is factored. The search is the block Arnoldi of wave2d/arnoldi-complex.ts.
// With a term i omega D (open faces of a fluid) the problem K x + i omega D x = omega^2 M x is solved in the pair
// (x, v = omega x / w), w = search frequency: its shifted inverse is y = Q(w)^-1 [w^2 M (v + x) - i w D x], (y, x + y),
// with values w / (omega - w), and needs the factor of Q(w) = K + i w D - w^2 M alone.

import { analyze } from '@amp/core/la/sparse';
import { makeFactor } from '@amp/core/la/ldlt-select';
import { FRESH } from '@amp/spec/fresh';
import type { ModeSearch } from '../common/convergence.ts';
import { embedding, type CVec } from '../common/bloch.ts';
import type { Csr } from '../common/scalar.ts';
import { caxpy, cabs, cdiv, cspmv, hdot, searchNear } from '../wave2d/arnoldi-complex.ts';

type Cx = [number, number];
const size = (x: CVec): number => Math.sqrt(hdot(x, x)[0]);

/** For every entry (i, j) the place of (j, i); an error when the pattern is not symmetric. */
function mirror(p: Csr): Int32Array {
  const next = Int32Array.from(p.rowptr.subarray(0, p.n)), out = new Int32Array(p.nnz);
  // rows in rising order meet the entries of every row j in rising column order as well
  for (let i = 0; i < p.n; i++) for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) { const j = p.colidx[q]!, z = next[j]!++; if (p.colidx[z] !== i) throw new Error('general-modes: the pattern is not symmetric'); out[q] = z; }
  return out;
}

export interface GeneralSolver { solve(b: CVec): CVec; /** twice the unknowns were factored */ doubled: boolean; nPerturbed: number }
/** Factor of a complex matrix on a symmetric pattern with sorted rows. */
export function generalSolver(pat: Csr, A: CVec, signal?: AbortSignal): GeneralSolver {
  const n = pat.n, nnz = pat.nnz, at = mirror(pat), Sr = new Float64Array(nnz), Si = new Float64Array(nnz), Tr = new Float64Array(nnz), Ti = new Float64Array(nnz);
  let skew = 0, top = 0;
  for (let q = 0; q < nnz; q++) {
    const z = at[q]!;
    Sr[q] = (A.re[q]! + A.re[z]!) / 2; Si[q] = (A.im[q]! + A.im[z]!) / 2; Tr[q] = (A.re[q]! - A.re[z]!) / 2; Ti[q] = (A.im[q]! - A.im[z]!) / 2;
    skew = Math.max(skew, Math.abs(Tr[q]!), Math.abs(Ti[q]!)); top = Math.max(top, Math.abs(Sr[q]!), Math.abs(Si[q]!));
  }
  const doubled = skew > 1e-13 * top;
  let P = pat, re = Sr, im = Si;
  if (doubled) {
    const e = embedding(pat);
    P = e.pat; re = new Float64Array(P.nnz); im = new Float64Array(P.nnz);
    for (let q = 0; q < nnz; q++) {
      re[e.topL[q]!] = Sr[q]!; im[e.topL[q]!] = Si[q]!; re[e.botR[q]!] = -Sr[q]!; im[e.botR[q]!] = -Si[q]!;
      re[e.topR[q]!] = Tr[q]!; im[e.topR[q]!] = Ti[q]!; re[e.botL[q]!] = -Tr[q]!; im[e.botL[q]!] = -Ti[q]!;   // T^T = -T
    }
  }
  const fac = makeFactor('wasm', analyze(P)), fr = fac.factor(re, im);
  if (!fr.ok) throw new Error('modes: the factorization at the search frequency failed; change the search frequency slightly');
  const once = (b: CVec): CVec => {
    if (!doubled) return fac.solve(b.re, b.im) as CVec;
    const br = new Float64Array(2 * n), bi = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) { br[i] = b.re[i]! / 2; bi[i] = b.im[i]! / 2; br[n + i] = -br[i]!; bi[n + i] = -bi[i]!; }
    const y = fac.solve(br, bi) as CVec;
    return { re: Float64Array.from({ length: n }, (_, i) => y.re[i]! + y.re[n + i]!), im: Float64Array.from({ length: n }, (_, i) => y.im[i]! + y.im[n + i]!) };
  };
  return {
    ...FRESH, doubled, nPerturbed: fr.nPerturbed,
    solve(b) {
      if (signal?.aborted) throw new Error('run cancelled');
      const x = once(b), nb = size(b);
      // the pivots are not chosen by size: the rest of the load is solved again until rounding is reached
      for (let k = 0, last = Infinity; k < 4; k++) {
        const r = cspmv(pat, A, x);
        for (let i = 0; i < n; i++) { r.re[i] = b.re[i]! - r.re[i]!; r.im[i] = b.im[i]! - r.im[i]!; }
        const now = size(r);
        if (!(now > 1e-14 * nb) || now > 0.5 * last) break;
        last = now; caxpy(x, [1, 0], once(r));
      }
      return x;
    },
  };
}

export interface GeneralModes { pairs: Array<{ lambda: Cx; /** omega of a quadratic problem */ root?: Cx; x: CVec; residual: number }>; converged: boolean; basis: number; doubled: boolean }
/** The nWant eigenpairs nearest sigma, sorted by distance to it. */
export function generalModes(p: { pat: Csr; K: CVec; M: CVec }, o: { sigma: number; nWant: number; tol: number; record?: ModeSearch | null; signal?: AbortSignal }): GeneralModes {
  const { pat, K, M } = p, n = pat.n, F = generalSolver(pat, { re: K.re.map((v, q) => v - o.sigma * M.re[q]!), im: K.im.map((v, q) => v - o.sigma * M.im[q]!) }, o.signal);
  const r = searchNear(n, (x) => F.solve(cspmv(pat, M, x)), { sigma: o.sigma, nWant: o.nWant, tol: o.tol, ...(o.record ? { record: o.record } : {}) });
  const pairs = r.X.map((x) => {
    // the value with the smallest residual for this vector
    const Kx = cspmv(pat, K, x), Mx = cspmv(pat, M, x), lambda = cdiv(hdot(Mx, Kx) as Cx, [hdot(Mx, Mx)[0], 0]) as Cx, nk = size(Kx), nm = size(Mx);
    caxpy(Kx, [-lambda[0], -lambda[1]], Mx);
    return { ...FRESH, lambda, x, residual: size(Kx) / (nk + cabs(lambda) * nm) };
  });
  const d = (z: Cx): number => Math.hypot(z[0] - o.sigma, z[1]);
  pairs.sort((a, b) => d(a.lambda) - d(b.lambda));
  return { ...FRESH, pairs, converged: r.converged, basis: r.basis, doubled: F.doubled };
}

/** The nWant solutions of K x + i omega D x = omega^2 M x nearest omega = w; `lambda` of the pairs is omega^2. */
export function quadraticModes(p: { pat: Csr; K: CVec; M: CVec; D: CVec }, o: { w: number; nWant: number; tol: number; record?: ModeSearch | null; signal?: AbortSignal }): GeneralModes {
  const { pat, K, M, D } = p, n = pat.n, w = o.w, w2 = w * w;
  const F = generalSolver(pat, { re: K.re.map((v, q) => v - w * D.im[q]! - w2 * M.re[q]!), im: K.im.map((v, q) => v + w * D.re[q]! - w2 * M.im[q]!) }, o.signal);
  const op = (z: CVec): CVec => {
    const x = { re: z.re.subarray(0, n), im: z.im.subarray(0, n) }, s = { re: x.re.map((v, i) => v + z.re[n + i]!), im: x.im.map((v, i) => v + z.im[n + i]!) }, a = cspmv(pat, M, s), b = cspmv(pat, D, x);
    const y = F.solve({ re: a.re.map((v, i) => w2 * v + w * b.im[i]!), im: a.im.map((v, i) => w2 * v - w * b.re[i]!) }), out = { re: new Float64Array(2 * n), im: new Float64Array(2 * n) };
    out.re.set(y.re); out.im.set(y.im);
    for (let i = 0; i < n; i++) { out.re[n + i] = x.re[i]! + y.re[i]!; out.im[n + i] = x.im[i]! + y.im[i]!; }
    return out;
  };
  const r = searchNear(2 * n, op, { sigma: 0, nWant: o.nWant, tol: o.tol, ...(o.record ? { record: o.record } : {}) });
  const pairs = r.X.map((z, j) => {
    const x = { re: z.re.slice(0, n), im: z.im.slice(0, n) }, om: Cx = [w * (1 + r.approx[j]![0]), w * r.approx[j]![1]], lambda: Cx = [om[0] ** 2 - om[1] ** 2, 2 * om[0] * om[1]];
    const R = cspmv(pat, K, x), Dx = cspmv(pat, D, x), Mx = cspmv(pat, M, x), all = size(R) + cabs(om) * size(Dx) + cabs(lambda) * size(Mx);
    caxpy(R, [-om[1], om[0]], Dx); caxpy(R, [-lambda[0], -lambda[1]], Mx);
    return { ...FRESH, lambda, root: om, x, residual: size(R) / all };
  });
  return { ...FRESH, pairs, converged: r.converged, basis: r.basis, doubled: F.doubled };
}
