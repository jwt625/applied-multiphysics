// SPDX-License-Identifier: GPL-3.0-or-later
// Eigenvalues of largest modulus of an operator that is symmetric in the inner product x^T M y, e.g. (K - sigma M)^-1 M of
// a symmetric pencil: block Lanczos with full reorthogonalisation and thick restart (K. Wu, H. Simon, SIAM J. Matrix Anal.
// Appl. 22, 602 (2000)), basis orthonormal in M. The projected matrix is symmetric, so its eigenvalues are real and equal
// ones come with independent vectors. A projection with plain dot products (la/arnoldi.mjs) is not symmetric: equal or
// close eigenvalues come out as complex pairs, and a search that keeps real values only loses modes.

import { FRESH } from '@amp/spec/fresh';
import { seededRandom } from '@amp/core/la/arnoldi';
import type { ModeSearch } from './convergence.ts';
import { symEig } from '../wave2d/dense.ts';

export interface LanczosOptions {
  nWant: number; blockSize: number; maxBasis: number; maxRestarts: number; seed: number;
  /** residual in the norm of M over the modulus of the eigenvalue */
  tol: number;
  /** removes a null space, applied to every new vector */
  project?: (x: Float64Array) => void;
  /** Called at a restart with the wanted eigenvalues as known so far; true: the operator was changed, the search starts anew from the vectors found. */
  onRestart?: (mu: number[]) => boolean;
  /** record of the residuals */
  record?: ModeSearch | null;
}
export interface LanczosResult { mu: number[]; vecs: Float64Array[]; restarts: number; converged: boolean; /** the eigenvalues that follow, as far as the search has them within NEXT_TOL; `error`: bound, share of the value */ next: Array<{ mu: number; error: number }> }
/** Following eigenvalues given along with the wanted ones, and their largest residual (over the modulus of the value). */
const NEXT = 4, NEXT_TOL = 1e-6;

const dot = (a: Float64Array, b: Float64Array): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };

/** `apply`: the operator, given the vectors M x (and x itself); `mass`: M x, written to `out` when given. */
export function symmetricLanczos(n: number, apply: (Mx: Float64Array[], x: Float64Array[]) => Float64Array[], mass: (x: Float64Array, out?: Float64Array) => Float64Array, o: LanczosOptions): LanczosResult {
  const rnd = seededRandom(o.seed), b = o.blockSize, most = Math.min(n, Math.max(o.maxBasis, o.nWant + 3 * b)), nKeep = Math.max(1, Math.min(2 * o.nWant, o.nWant + 40, most - 2 * b)), ld = most + b;
  // the eigenvalues of a large projected matrix cost more than many steps: a long list is looked at after every tenth of its length
  const every = o.nWant > 100 ? Math.ceil(o.nWant / 10) : 1;
  let V: Float64Array[] = [], MV: Float64Array[] = [], T = new Float64Array(ld * ld), col = 0, restarts = 0, tried = 0;
  const random = (): Float64Array => { const w = Float64Array.from({ ...FRESH, length: n }, rnd); o.project?.(w); return w; };
  /** Adds w, made orthonormal in M to the basis; its coefficients go into column c of T. Nothing is added once the basis spans the space. */
  const add = (w0: Float64Array, c: number): void => {
    for (let tries = 0, w = w0; tries < 4; tries++, w = random()) {
      let Mw = mass(w), before = Math.sqrt(Math.max(0, dot(w, Mw))), size = before;
      const first = before;
      for (let pass = 0; pass < 4; pass++) {
        for (let i = 0; i < V.length; i++) {
          const h = dot(MV[i]!, w), v = V[i]!;
          if (!tries && c >= 0) T[i * ld + c]! += h;
          for (let q = 0; q < n; q++) w[q]! -= h * v[q]!;
        }
        // the rounding of what was taken off can hold the null space, which the product does not see: it would grow with every step
        if (pass) o.project?.(w);
        Mw = mass(w, Mw); size = Math.sqrt(Math.max(0, dot(w, Mw)));
        if (size > 0.7 * before) break;
        before = size;
      }
      // a dependent vector is replaced by a random one, coupling 0
      if (V.length >= n) return;
      if (!(size > 1e-13 * first)) continue;
      for (let q = 0; q < n; q++) { w[q]! /= size; Mw[q]! /= size; }
      if (!tries && c >= 0) T[V.length * ld + c] = size;
      V.push(w); MV.push(Mw);
      return;
    }
  };
  const start = (xs: Float64Array[]): void => { V = []; MV = []; T = new Float64Array(ld * ld); col = 0; for (let k = 0; k < Math.min(b, n); k++) add(xs[k] ?? random(), -1); };
  start([]);
  for (;;) {
    while (col < most && col < V.length) {
      const nb = Math.min(b, most - col, V.length - col), W = apply(MV.slice(col, col + nb), V.slice(col, col + nb));
      W.forEach((w, c) => add(w, col + c));
      col += nb; tried += nb;
      if (col < o.nWant + b && col < V.length) continue;
      if (col < most && col < V.length && (col - o.nWant - b) % every >= nb) continue;
      const got = ritz(o.nWant);
      o.record?.step(tried, got.at.map((c) => left(got.d, got.Y, c)));
      // a basis that takes no further vector spans everything the operator reaches
      if (got.converged || col >= V.length) return done(got, true);
    }
    const all = ritz(nKeep);
    if (restarts >= o.maxRestarts) return done(ritz(o.nWant), false);
    if (o.onRestart) {
      const got = ritz(o.nWant);
      if (o.onRestart(got.at.map((c) => got.d[c]!))) {
        // all found vectors folded into one block
        const X = combine(V, got, col);
        restarts++;
        start(Array.from({ ...FRESH, length: Math.min(b, X.length) }, (_, k) => { const x = X[k]!; for (let j = k + b; j < X.length; j += b) for (let q = 0; q < n; q++) x[q]! += X[j]![q]!; return x; }));
        continue;
      }
    }
    // thick restart: the leading Ritz vectors, then the block that follows the basis
    restarts++;
    const k = all.at.length, m = col, next = new Float64Array(ld * ld), rest = V.length - m;
    const U = combine(V, all, m), MU = combine(MV, all, m);
    for (let c = 0; c < k; c++) {
      next[c * ld + c] = all.d[all.at[c]!]!;
      for (let r = 0; r < rest; r++) { let s = 0; for (let j = 0; j < m; j++) s += T[(m + r) * ld + j]! * all.Y[j * m + all.at[c]!]!; next[(k + r) * ld + c] = s; next[c * ld + k + r] = 0; }
    }
    T = next; V = [...U, ...V.slice(m)]; MV = [...MU, ...MV.slice(m)]; col = k;
  }

  function ritz(want: number): { d: Float64Array; Y: Float64Array; at: number[]; converged: boolean } {
    const m = col, H = new Float64Array(m * m);
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) H[i * m + j] = 0.5 * (T[i * ld + j]! + T[j * ld + i]!);
    const { d, V: Y } = symEig(H, m), at = Array.from({ ...FRESH, length: m }, (_, i) => i).sort((p, q) => Math.abs(d[q]!) - Math.abs(d[p]!)).slice(0, want);
    const converged = at.length === want && at.every((c) => left(d, Y, c) < o.tol);
    return { d, Y, at, converged };
  }
  /** Residual of a value of the projected matrix over its modulus. */
  function left(d: Float64Array, Y: Float64Array, c: number): number {
    const m = d.length; let r2 = 0;
    for (let r = m; r < V.length; r++) { let s = 0; for (let j = 0; j < m; j++) s += T[r * ld + j]! * Y[j * m + c]!; r2 += s * s; }
    return Math.sqrt(r2) / Math.abs(d[c]!);
  }
  function next(): LanczosResult['next'] {
    const { d, Y, at } = ritz(o.nWant + NEXT), out = at.slice(o.nWant).map((c) => ({ ...FRESH, mu: d[c]!, error: left(d, Y, c) })), end = out.findIndex((x) => !(x.error < NEXT_TOL));
    return end < 0 ? out : out.slice(0, end);
  }
  function combine(B: Float64Array[], r: { Y: Float64Array; at: number[] }, m: number): Float64Array[] {
    return r.at.map((c) => { const x = new Float64Array(n); for (let j = 0; j < m; j++) { const t = r.Y[j * m + c]!, v = B[j]!; if (t) for (let q = 0; q < n; q++) x[q]! += t * v[q]!; } return x; });
  }
  function done(r: ReturnType<typeof ritz>, converged: boolean): LanczosResult { o.record?.end(converged); return { ...FRESH, mu: r.at.map((c) => r.d[c]!), vecs: combine(V, r, col), restarts, converged, next: next() }; }
}
