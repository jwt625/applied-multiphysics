// SPDX-License-Identifier: GPL-3.0-or-later
// Shift-invert eigen driver for the u-p acoustic-structure pencil K x = lambda M x with
//   K = [[K_s, C], [0, K_f]],  M = [[M_s, 0], [-C^T, M_f]]   (coupled/fsi.ts; s: solid, f: fluid unknowns).
// - S = diag(s(sigma)) (K - sigma M) is symmetric (fluid rows over sigma): factored once by supernodal LDL^T, so the
//   operator is op(x) = (K - sigma M)^-1 M x = S^-1 diag(s) M x.
// - M^-1 K, and so op, is symmetric in the product x^T G y with G = diag(K_s, M_f): G M^-1 K = [[K_s M_s^-1 K_s,
//   K_s M_s^-1 C], [C^T M_s^-1 K_s, K_f + C^T M_s^-1 C]]. Block Lanczos in G (common/lanczos.ts) therefore finds real
//   values, and equal ones with independent vectors. With sigma < 0 the product is x^T G op y: it can be formed without K_s. G is 0 for the motions that leave the solid without strain. Those
//   are eigenvectors at lambda = 0 themselves (K x = 0): they are kept out of the search and added to its list.
// - The number of eigenvalues below theta > 0 is the number of negative pivots of S(theta): S falls as theta rises, so
//   each eigenvalue adds one, those at 0 included. The list is compared with that count (completeSearch).
// The residual ||K x - lambda M x|| / (||K x|| + |lambda| ||M x||) of the diag(M)^-1/2-scaled pencil is reported per pair.

import { analyze, jacobiEigen } from '@amp/core/la/sparse';
import { SupernodalLDLT } from '@amp/core/la/ldlt';
import { MODE_TOL } from '@amp/core/la/solver32';
import type { Csr } from '../common/scalar.ts';
import { csrMv, jacobiScale, scaleSym } from './assemble.ts';
import { FRESH } from '@amp/spec/fresh';
import { AGAIN, modeSearch } from '../common/convergence.ts';
import { symmetricLanczos } from '../common/lanczos.ts';
import { completeSearch } from '../common/count.ts';
import { INERTIA_PIVOT, steady, type EigenCheck } from '../common/eigen.ts';

export interface NsEigenInput {
  pat: Csr;
  /** K and M on `pat` (full storage, values need not be symmetric) */
  K: Float64Array;
  M: Float64Array;
  /** row scale of K - sigma M that makes it symmetric */
  rowScale: (sigma: number) => Float64Array;
  /** 1 at the unknowns of the fluid */
  fluid: Uint8Array;
  /** motions that leave the solid without strain (unknowns of the fluid 0) */
  still: readonly Float64Array[];
  /** 1 at the unknowns of each closed region of the fluid */
  closed: readonly Float64Array[];
  /** number of eigenvalues 0; both sides of K x = lambda M x are then rounding, so their residual says nothing */
  nZero: number;
  sigma: number;
  nWant: number;
  tol?: number;
  maxBasis?: number;
  maxRestarts?: number;
  seed?: number;
  signal?: AbortSignal;
}

export interface NsEigenResult {
  lambda: Float64Array;
  vecs: Float64Array[];
  residual: Float64Array;
  /** 1: one of the nZero eigenvalues 0 */
  zero: Uint8Array;
  stats: { n: number; nnz: number; nnzL: number; nNegative: number | null; nPerturbed: number; asymmetry: number; factorMs: number; arnoldiMs: number; refineMs: number; opApplications: number; restarts: number; converged: boolean; check: EigenCheck };
}

/** A mode at 0 has a residual above this, or its value is 0 itself. */
const AT_ZERO = 0.02;
/** A mode with a residual above this does not count as found. */
const SETTLED = 1e-3;

export function shiftInvertEigenNs(o: NsEigenInput): NsEigenResult {
  const { pat, sigma } = o, n = pat.n;
  if (sigma === 0) throw new Error('eigen-ns: sigma must be non-zero');
  // the whole driver runs on the pencil scaled by D = diag(M)^-1/2 (K' = D K D, M' = D M D, x = D x'): the solid and
  // fluid unknowns differ by orders of magnitude in SI, and Arnoldi's Euclidean orthogonalisation and the residuals
  // need comparable blocks; eigenvalues are unchanged, residuals are those of the scaled pencil
  const Dm = new Float64Array(n).fill(1);
  {
    const dk = jacobiScale(pat, o.K);
    for (let i = 0; i < n; i++) {
      Dm[i] = dk[i]!;
      for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) if (pat.colidx[q] === i && o.M[q]! !== 0) Dm[i] = 1 / Math.sqrt(Math.abs(o.M[q]!));
    }
  }
  const K = scaleSym(pat, o.K, Dm), M = scaleSym(pat, o.M, Dm);
  const s = o.rowScale(sigma);
  const shifted = (t: number): Float64Array => { const S = new Float64Array(pat.nnz), d = o.rowScale(t); for (let i = 0; i < n; i++) for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) S[q] = d[i]! * (K[q]! - t * M[q]!); return S; };
  const S = shifted(sigma);
  // symmetry check of the scaled matrix (max |S_ij - S_ji| / max |S|)
  let asym = 0, smax = 0;
  for (let i = 0; i < n; i++) for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) {
    const j = pat.colidx[q]!;
    smax = Math.max(smax, Math.abs(S[q]!));
    if (j <= i) continue;
    let lo = pat.rowptr[j]!, hi = pat.rowptr[j + 1]! - 1, v = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1, c = pat.colidx[mid]!; if (c === i) { v = S[mid]!; break; } if (c < i) lo = mid + 1; else hi = mid - 1; }
    asym = Math.max(asym, Math.abs(S[q]! - v));
  }
  const asymmetry = asym / (smax || 1);
  if (asymmetry > 1e-10) throw new Error(`eigen-ns: scaled shifted matrix is not symmetric (${asymmetry})`);
  // Jacobi scaling S' = D S D (solid and fluid blocks differ by many orders of magnitude in SI)
  const dsc = jacobiScale(pat, S), Ss = scaleSym(pat, S, dsc);
  const t0 = performance.now();
  const sym = analyze(pat), f = new SupernodalLDLT(sym);
  const r = f.factor(Ss);
  if (!r.ok) throw new Error('eigen-ns: LDL^T of the scaled K - sigma M failed (sigma on an eigenvalue?)');
  const factorMs = performance.now() - t0;
  if (f.single) f.single.tol = MODE_TOL;
  const tmp = new Float64Array(n);
  let opApps = 0;
  const op1 = (x: Float64Array): Float64Array => {
    csrMv(pat, M, x, tmp);
    for (let i = 0; i < n; i++) tmp[i]! *= s[i]! * dsc[i]!;
    opApps++;
    const y = f.single ? f.single.quick([tmp], () => [f.solve(tmp, new Float64Array(n))])[0]! : f.solve(tmp, new Float64Array(n));
    for (let i = 0; i < n; i++) y[i]! *= dsc[i]!;
    return y;
  };
  const op = (X: Float64Array[]): Float64Array[] => {
    if (o.signal?.aborted) throw new Error('run cancelled');
    return X.map(op1);
  };
  const t1 = performance.now();
  // G = diag(K_s, M_f), and an orthonormal basis of the motions without strain
  const G = new Float64Array(pat.nnz), N: Float64Array[] = [];
  for (let i = 0; i < n; i++) for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) { const j = pat.colidx[q]!; if (o.fluid[i] === o.fluid[j]) G[q] = o.fluid[i] ? M[q]! : K[q]!; }
  const dot = (x: Float64Array, y: Float64Array): number => { let t = 0; for (let i = 0; i < n; i++) t += x[i]! * y[i]!; return t; };
  const project = (x: Float64Array, of: readonly Float64Array[] = N): void => { for (const r of of) { const t = dot(r, x); for (let i = 0; i < n; i++) x[i]! -= t * r[i]!; } };
  for (const u of o.still) { const x = u.map((v, i) => v / Dm[i]!); project(x); project(x); const l = Math.sqrt(dot(x, x)); if (l > 0) N.push(x.map((v) => v / l)); }
  // Search below 0: x^T G op y, positive as well. G op x = [M_s (x_s + sigma y_s) - C y_f, M_f y_f] with y = op x needs no
  // K_s, whose rounding exceeds the strain energy of the slowest motions of a slender solid.
  const product = (x: Float64Array, out?: Float64Array): Float64Array => {
    const z = out ?? new Float64Array(n);
    if (sigma > 0) { csrMv(pat, G, x, z); return z; }
    const y = op1(x);
    for (let i = 0; i < n; i++) {
      let t = 0;
      for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) { const j = pat.colidx[q]!; t += o.fluid[i] ? (o.fluid[j] ? M[q]! * y[j]! : 0) : o.fluid[j] ? -K[q]! * y[j]! : M[q]! * (x[j]! + sigma * y[j]!); }
      z[i] = t;
    }
    return z;
  };
  const nMax = n - N.length, seed = o.seed ?? 20261107;
  let other: SupernodalLDLT | null = null;
  const Kx = new Float64Array(n), Mx = new Float64Array(n);
  /** Scales x to length 1; its residual, and how much of one the rounding of K x alone can leave. */
  const settle = (lam: number, x: Float64Array): { res: number; floor: number } => {
    const nm = Math.sqrt(dot(x, x));
    for (let i = 0; i < n; i++) x[i]! /= nm;
    csrMv(pat, K, x, Kx); csrMv(pat, M, x, Mx);
    let rr = 0, kk = 0, mm = 0; for (let i = 0; i < n; i++) { rr += (Kx[i]! - lam * Mx[i]!) ** 2; kk += Kx[i]! ** 2; mm += Mx[i]! ** 2; }
    let ff = 0;
    for (let i = 0; i < n; i++) { let t = 0; for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) t += Math.abs(K[q]! * x[pat.colidx[q]!]!); ff += t * t; }
    const size = Math.sqrt(kk) + Math.abs(lam) * Math.sqrt(mm) || 1;
    return { ...FRESH, res: Math.sqrt(rr) / size, floor: (Number.EPSILON * Math.sqrt(ff)) / size };
  };
  /**
   * Takes the shares of the other vectors out of those with a large residual. A solve near sigma returns the slow motions
   * of a slender solid with an error of 1e-16 |K| / |lambda - sigma|; the residual shows them far more exactly. Left
   * eigenvectors: rowScale(lambda) x. The share of a motion without strain follows from the balance of forces along it,
   * that of a uniform pressure from the volume of its region, which no mode above 0 Hz changes against its pressure.
   */
  const purify = (all: ReadonlyArray<{ lam: number; x: Float64Array }>, at: Array<{ res: number; floor: number }>, at0: ReadonlySet<number>): void => {
    let still: ((x: Float64Array) => void) | null = null;
    const uniform = (): ((x: Float64Array) => void) => {
      const Z = all.flatMap((p, i) => (at0.has(i) && p.lam !== 0 ? [p.x] : [])), Y = o.closed.map((c) => c.map((v, i) => v / Dm[i]!)), k = Z.length;
      if (!k || !Y.length) return () => {};
      const rows = Z.map((z) => (csrMv(pat, M, z, Mx), Y.map((y) => dot(y, Mx)))), { values, vectors } = jacobiEigen(rows.flatMap((a) => rows.map((b) => a.reduce((t, v, r) => t + v * b[r]!, 0))), k), top = Math.max(...values);
      return (x) => {
        csrMv(pat, M, x, Mx);
        const b = Y.map((y) => dot(y, Mx)), g = rows.map((a) => a.reduce((t, v, r) => t + v * b[r]!, 0));
        for (let e = 0; e < k; e++) if (values[e]! > 1e-10 * top) { let t = 0; for (let i = 0; i < k; i++) t += vectors[i * k + e]! * g[i]!; t /= values[e]!; Z.forEach((z, i) => { const c = t * vectors[i * k + e]!; for (let q = 0; q < n; q++) x[q]! -= c * z[q]!; }); }
      };
    };
    let left: Array<{ i: number; y: Float64Array }> | null = null, moves: Float64Array[] | null = null;
    const inertia = (x: Float64Array, y: Float64Array): number => { csrMv(pat, M, y, Mx); let t = 0; for (let i = 0; i < n; i++) if (!o.fluid[i]) t += x[i]! * Mx[i]!; return t; };
    for (let pass = 0; pass < 2; pass++) all.forEach(({ lam, x }, j) => {
      if (lam === 0 || at0.has(j) || at[j]!.res < 1e-6) return;
      left ??= all.flatMap((p, i) => { if (p.lam === 0 || at0.has(i)) return []; const d = o.rowScale(p.lam), y = p.x.map((v, q) => d[q]! * v), t = (csrMv(pat, M, p.x, Mx), dot(y, Mx)); return t !== 0 ? [{ ...FRESH, i, y: y.map((v) => v / t) }] : []; });
      const old = x.slice();
      (still ??= uniform())(x);
      csrMv(pat, K, x, Kx); csrMv(pat, M, x, Mx);
      let r = Kx.map((v, q) => v - lam * Mx[q]!);
      moves ??= N.reduce<Float64Array[]>((done, u) => { const w = u.slice(); for (let k = 0; k < 2; k++) for (const v of done) { const t = inertia(v, w); for (let q = 0; q < n; q++) w[q]! -= t * v[q]!; } const l = Math.sqrt(inertia(w, w)); return l > 0 ? [...done, w.map((v) => v / l)] : done; }, []);
      if (moves.length) {
        for (const u of moves) { const c = dot(u, r) / lam; for (let q = 0; q < n; q++) x[q]! += c * u[q]!; }
        csrMv(pat, K, x, Kx); csrMv(pat, M, x, Mx);
        r = Kx.map((v, q) => v - lam * Mx[q]!);
      }
      for (const { i, y } of left) if (i !== j && Math.abs(all[i]!.lam - lam) > 1e-6 * Math.abs(lam)) { const c = dot(y, r) / (all[i]!.lam - lam), z = all[i]!.x; for (let q = 0; q < n; q++) x[q]! -= c * z[q]!; }
      const now = settle(lam, x);
      if (now.res < at[j]!.res) at[j] = now; else x.set(old);
    });
  };
  interface List { lam: number[]; vecs: Float64Array[]; res: number[]; floor: number[]; zero: boolean[]; restarts: number; converged: boolean }
  /** The nWant nearest to sigma, the motions without strain among them. */
  const search = (nWant: number, blockSize: number, maxBasis: number, start: number, note = ''): List => {
    const want = Math.min(nWant, nMax), tol = o.tol ?? 1e-10, record = modeSearch({ ...FRESH, modes: Math.min(o.nWant, want), tol, note });
    const L = symmetricLanczos(n, (_, X) => op(X).map((x) => { project(x); return x; }), product, { nWant: want, blockSize, maxBasis: Math.min(maxBasis, nMax), tol, record, maxRestarts: o.maxRestarts ?? 60, seed: start, project });
    const list = L.mu.map((mu, j) => {
      // one step of the operator; it also brings in the share of the motions without strain (their value of op is -1 / sigma)
      project(L.vecs[j]!);
      const x = op1(L.vecs[j]!);
      if (Math.abs(mu + 1 / sigma) > 1e-9 * Math.abs(mu)) for (const r of N) { const t = dot(r, x) / (mu + 1 / sigma) - dot(r, x) / mu; for (let i = 0; i < n; i++) x[i]! += t * mu * r[i]!; }
      return { ...FRESH, lam: sigma + 1 / mu, x };
    });
    const all = [...list, ...N.map((x) => ({ ...FRESH, lam: 0, x: x.slice() }))].sort((p, q) => Math.abs(p.lam - sigma) - Math.abs(q.lam - sigma)).slice(0, nWant);
    const lam = all.map((p) => p.lam), at = all.map((p) => settle(p.lam, p.x));
    const at0 = new Set(lam.map((_, i) => i).sort((p, q) => Math.abs(lam[p]!) - Math.abs(lam[q]!)).filter((i) => lam[i] === 0 || at[i]!.res > AT_ZERO).slice(0, o.nZero));
    purify(all, at, at0);
    const res = at.map((p) => p.res);
    return { ...FRESH, lam, vecs: all.map((p) => p.x), res, floor: at.map((p) => p.floor), zero: lam.map((_, i) => at0.has(i)), restarts: L.restarts, converged: L.converged };
  };
  const basis = (nWant: number, b: number): number => Math.max(o.maxBasis ?? 30, 2 * nWant + 12, 3 * nWant * (b > 1 ? 1 : 0) + 6 * b);
  const { result: ar, check } = completeSearch({
    ...FRESH, first: search(o.nWant, 1, basis(o.nWant, 1), seed), keep: Math.min(o.nWant, n), sigma,
    look: (a) => ({ lambda: a.lam, settled: a.converged && !(sigma < 0 && a.lam.some((l) => l < sigma / 2)) && !a.res.some((r, i) => i < o.nWant && !a.zero[i] && !(r <= Math.max(SETTLED, 10 * a.floor[i]!))) }),   // no eigenvalue lies below 0
    count: (t) => {
      if (t <= 0) return 0;   // no eigenvalue lies below 0
      const B = shifted(t), Bs = scaleSym(pat, B, jacobiScale(pat, B)), g = (other ??= new SupernodalLDLT(sym)), c = g.factor(Bs, { ...FRESH, pivotTol: INERTIA_PIVOT });
      return c.ok && !c.nPerturbed && steady(pat, Bs, g.D, sym.pinv) ? Number(c.nNeg) : null;
    },
    again: (k, lacking, more) => { const b = Math.min(16, 1 + Math.max(k, lacking)), nWant = o.nWant + more; return search(nWant, b, basis(nWant, b), seed + k, AGAIN); },
  });
  const arnoldiMs = performance.now() - t1;
  const t2 = performance.now(), pairs = ar.vecs.slice(0, o.nWant).map((x, j) => ({ ...FRESH, lam: ar.lam[j]!, x, res: ar.res[j]!, zero: ar.zero[j]! })).sort((p, q) => p.lam - q.lam);
  const refineMs = performance.now() - t2;
  return {
    zero: Uint8Array.from(pairs, (p) => (p.zero ? 1 : 0)), lambda: Float64Array.from(pairs, (p) => p.lam), vecs: pairs.map((p) => Float64Array.from(p.x, (v, i) => v * Dm[i]!)), residual: Float64Array.from(pairs, (p) => p.res),
    stats: { ...FRESH, n, nnz: pat.nnz, nnzL: Number(f.sym.nnzL), nNegative: r.nNeg ?? null, nPerturbed: r.nPerturbed ?? 0, asymmetry, factorMs, arnoldiMs, refineMs, opApplications: opApps, restarts: ar.restarts, converged: ar.converged, check },
  };
}
