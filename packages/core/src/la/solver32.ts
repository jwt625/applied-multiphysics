// SPDX-License-Identifier: GPL-3.0-or-later
// Solutions in 64 bit from a factor in 32 bit. M = L D L^T (./factor32.ts) is close to A, and the residual b - A x is
// computed in 64 bit: x is corrected by M^-1 (b - A x) until this correction is below 1e-7 of x. Positive systems use
// conjugate gradients with M as preconditioner; the others add the correction, and go on with GMRES when it shrinks
// slowly. null instead of a solution: 32 bit is not enough here, and the caller factors in 64 bit.
//
// A correction z = M^-1 A e is smaller than the error e itself where M is a poor picture of A (soft modes of a badly
// conditioned system). So the limit is multiplied by the smallest eigenvalue (singular value) of M^-1 A that the Krylov
// method has seen.
import type { SymbolicAnalysis } from './types.d.mts';
import { Factor32, ScaledMatrix, type Factor32Result } from './factor32.ts';
import { isLarge, noteFactor, noteSolve, wornAfter } from './precision.ts';

export const CORRECTION_TOL = 1e-7;
/** Last correction where vectors themselves are the result (modes). */
export const MODE_TOL = 1e-9;
const MAX_ROUNDS = 40, RESTART = 25, CYCLES = 3;
/** Below this pivot (the matrix has diagonal 1) a positive system may be singular: it is looked at before it is solved. A free body of 5,000 unknowns leaves pivots of 1.3e-4 by rounding. */
const SMALL_PIVOT = 1e-2;
/** Error of the solves in a search, relative to the solution. */
const SEARCH_ERROR = 1e-9;

export interface Solved { x: Float64Array[]; rounds: number; correction: number }
type Vec = Float64Array;
const dot = (a: Vec, b: Vec): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };
const norm = (a: Vec): number => Math.sqrt(dot(a, a));
const axpy = (y: Vec, a: number, x: Vec): void => { for (let i = 0; i < y.length; i++) y[i] = y[i]! + a * x[i]!; };

export class Solver32 {
  readonly sym: SymbolicAnalysis;
  readonly positive: boolean;
  private readonly N: number;
  private readonly cx: boolean;
  private A: ScaledMatrix | null = null;
  private M: Factor32 | null = null;
  /** largest last correction, relative to the solution */
  tol = CORRECTION_TOL;
  /** right-hand sides solved with the present factor */
  private solved = 0;
  /** rounds of `quick`; 0: not chosen yet, -1: every solve has to be corrected until it is right */
  private rounds = 0;
  /**
   * So many right-hand sides were solved with one factor (time steps) that one in 64 bit, which needs one pass instead of
   * about three, would have cost less. A large one is in 32 bit for its memory, and is kept ten times longer. Counted in operations, not in time, so that a run repeats itself.
   */
  get worn(): boolean { return this.solved > wornAfter(this.sym) * (isLarge(this.sym, this.cx) ? 10 : 1); }
  private readonly keepWork: boolean;
  constructor(sym: SymbolicAnalysis, o: { positive?: boolean; complex?: boolean; keepWork?: boolean } = {}) { this.sym = sym; this.keepWork = !!o.keepWork; this.cx = !!o.complex; this.positive = !!o.positive; this.N = sym.n * (this.cx ? 2 : 1); }

  /**
   * false: not possible in 32 bit. `inertia`: nNeg is asked for, and has to be certain: when the correction with M
   * contracts for every start, A + t (M - A) is regular for t from 0 to 1, and A has as many negative eigenvalues as M.
   */
  factor(re: Vec, im: Vec | null, o: { inertia?: boolean; onProgress?: ((x: number) => void) | null } = {}): (Factor32Result & { empty: number }) | null {
    const A = this.A = new ScaledMatrix(this.sym, re, im);
    if (!A.finite || (this.positive && A.empty.length)) return null;
    let M: Factor32;
    try { M = this.M ??= new Factor32(this.sym, this.cx, this.keepWork); } catch { return null; }   // no memory
    const r = M.factor(A, { positive: this.positive, onProgress: o.onProgress ?? null });
    if (!r.ok) return null;
    if (this.positive && r.minPivot < SMALL_PIVOT && !(this.contraction(3) < 0.9)) return null;
    if (o.inertia && (r.nPerturbed || !(this.contraction(6) < 0.3))) return null;
    noteFactor(32); this.solved = this.rounds = 0;
    return { ...r, empty: A.empty.length };
  }
  /** The matrix in 64 bit, for the factor that replaces this one; the 32 bit one is let go. */
  leave(): { re: Vec; im: Vec | null } { this.M = null; const v = this.A!.values(); this.A = null; return v; }

  /** Estimate of the largest eigenvalue of I - M^-1 A by size, from `steps` products with a fixed start. */
  contraction(steps: number): number {
    const { N } = this, v = new Float64Array(N), r = new Float64Array(N), z = new Float64Array(N);
    let seed = 20261231, last = 0;
    for (let i = 0; i < N; i++) { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; v[i] = seed / 2 ** 30 - 1; }
    let size = norm(v);
    for (let k = 0; k < steps; k++) {
      this.A!.multiply(v, r); this.M!.apply([r], [z]);
      for (let i = 0; i < N; i++) v[i] = v[i]! - z[i]!;
      const s = norm(v); last = s / size; size = s;
      if (!(size > 0)) return Number.isNaN(size) ? NaN : 0;
      // large and growing already: no need to look further
      if (last > 2) return last;
    }
    return last;
  }

  /** b (original order; complex: bi beside it) -> x, or null. */
  solve(b: readonly Vec[], bi: readonly Vec[] | null = null, out: readonly (Vec | null | undefined)[] | null = null, outI: readonly Vec[] | null = null): (Solved & { xi: Vec[] | null }) | null {
    const { sym, N, cx } = this, n = sym.n, { perm } = sym, A = this.A!, s = A.s, B: Vec[] = [];
    for (let k = 0; k < b.length; k++) {
      const v = new Float64Array(N), p = b[k]!, q = bi?.[k];
      for (let i = 0; i < n; i++) { v[i] = s[i]! * p[perm[i]!]!; if (cx) v[n + i] = s[i]! * q![perm[i]!]!; }
      for (const i of A.empty) if (v[i] !== 0 || (cx && v[n + i] !== 0)) return null;   // a load where there is no equation
      B.push(v);
    }
    const r = this.positive ? this.cg(B) : correct(this.A!, this.M!, N, B, this.tol);
    if (!r) return null;
    noteSolve(r.rounds, r.correction); this.solved += b.length;
    const re = r.x.map((v, k) => { const o = out?.[k] ?? new Float64Array(n); for (let i = 0; i < n; i++) o[perm[i]!] = s[i]! * v[i]!; return o; });
    const xi = cx ? r.x.map((v, k) => { const o = outI?.[k] ?? new Float64Array(n); for (let i = 0; i < n; i++) o[perm[i]!] = s[i]! * v[n + i]!; return o; }) : null;
    return { x: re, xi, rounds: r.rounds, correction: r.correction };
  }

  /** One application of a complex factor to re + j im, without correction; `v` holds 2 n numbers and is overwritten. */
  precondition(br: Vec, bi: Vec, v: Vec, out: { re: Vec; im: Vec }): void {
    const { n, perm } = this.sym, s = this.A!.s;
    for (let i = 0; i < n; i++) { const p = perm[i]!; v[i] = s[i]! * br[p]!; v[n + i] = s[i]! * bi[p]!; }
    this.M!.apply([v], [v]);
    for (let i = 0; i < n; i++) { const p = perm[i]!; out.re[p] = s[i]! * v[i]!; out.im[p] = s[i]! * v[n + i]!; }
  }
  /** The factor will only precondition: its matrix is let go. */
  preconditionOnly(): void { this.A!.drop(); }
  /** Memory that only the factorisation uses (with `keepWork`). */
  idle(): Float64Array[] { return this.M?.idle() ?? []; }

  /**
   * For the many solves of a search (eigenvalues) whose result is checked in another way: the looks at the size of the
   * correction are saved. The first solve is `exact`, and is compared with 1, 2 and 3 fixed rounds; the fewest that agree
   * to SEARCH_ERROR are used from then on. `clean` is applied to every vector first (a null space that the caller removes;
   * `exact` returns clean vectors), `size` is the norm of the comparison.
   */
  quick(b: readonly Vec[], exact: () => Vec[], clean: (x: Vec) => void = () => {}, size: (x: Vec) => number = norm): Vec[] {
    const rough = (k: number): Vec[] => { const xs = this.rough(b, k); xs.forEach(clean); return xs; };
    if (this.rounds > 0) return rough(this.rounds);
    const X = exact();
    if (this.rounds === 0 && this.M) {
      this.rounds = -1;
      for (let k = 1; k <= 3 && this.rounds < 0; k++) if (rough(k).every((v, c) => { const x = X[c]!, of = size(x); axpy(v, -1, x); return size(v) <= SEARCH_ERROR * of; })) this.rounds = k;
    }
    return X;
  }
  /** `rounds` applications of the factor with a correction between them. */
  private rough(b: readonly Vec[], rounds: number): Vec[] {
    const { sym, N, cx } = this, n = sym.n, { perm } = sym, A = this.A!, s = A.s;
    if (cx) throw new Error('rough: real systems only');
    const B = b.map((p) => { const v = new Float64Array(N); for (let i = 0; i < n; i++) v[i] = s[i]! * p[perm[i]!]!; return v; }), x = B.map(() => new Float64Array(N)), r = B.map(() => new Float64Array(N));
    this.M!.apply(B, x);
    for (let k = 1; k < rounds; k++) {
      x.forEach((v, c) => { const R = r[c]!, f = B[c]!; A.multiply(v, R); for (let i = 0; i < N; i++) R[i] = f[i]! - R[i]!; });
      this.M!.apply(r, r);
      x.forEach((v, c) => axpy(v, 1, r[c]!));
    }
    return x.map((v) => { const o = new Float64Array(n); for (let i = 0; i < n; i++) o[perm[i]!] = s[i]! * v[i]!; return o; });
  }

  /** Conjugate gradients, all right-hand sides in step; each ends on its own. */
  private cg(B: Vec[]): Solved | null {
    const { N, tol } = this, A = this.A!, M = this.M!, x = B.map(() => new Float64Array(N)), r = B, z = B.map(() => new Float64Array(N)), p = B.map(() => new Float64Array(N)), q = new Float64Array(N);
    const rz = B.map(() => 0), al = B.map(() => [] as number[]), be = B.map(() => [] as number[]);
    let open = B.map((_, k) => k), rounds = 0, correction = 0;
    for (; rounds < MAX_ROUNDS && open.length; rounds++) {
      M.apply(open.map((k) => r[k]!), open.map((k) => z[k]!));
      const still: number[] = [];
      for (const k of open) {
        const X = x[k]!, R = r[k]!, Z = z[k]!, P = p[k]!, size = norm(Z), of = norm(X);
        if (!Number.isFinite(size)) return null;
        if (size === 0) continue;
        if (of > 0 && size <= tol * of && size <= tol * of * lowest(al[k]!, be[k]!)) { axpy(X, 1, Z); correction = Math.max(correction, size / of); continue; }
        const g = dot(R, Z); if (!(g > 0)) return null;
        if (al[k]!.length) { const b = g / rz[k]!; be[k]!.push(b); for (let i = 0; i < N; i++) P[i] = Z[i]! + b * P[i]!; } else P.set(Z);
        rz[k] = g;
        A.multiply(P, q);
        const w = dot(P, q); if (!(w > 0)) return null;
        const a = g / w; al[k]!.push(a);
        for (let i = 0; i < N; i++) { X[i] = X[i]! + a * P[i]!; R[i] = R[i]! - a * q[i]!; }
        still.push(k);
      }
      open = still;
    }
    return open.length ? null : { x, rounds, correction };
  }
}

/** y = A x and z_k = M^-1 r_k on plain vectors. */
export interface Operator { multiply(x: Vec, y: Vec): void }
export interface Inverse { apply(r: readonly Vec[], z: readonly Vec[]): void }

/** x := x + M^-1 (b - A x) for all right-hand sides, then GMRES for those that shrink slowly. */
export function correct(A: Operator, M: Inverse, N: number, B: readonly Vec[], tol = CORRECTION_TOL): Solved | null {
  const x = B.map(() => new Float64Array(N)), r = B.map(() => new Float64Array(N));
  M.apply(B, x);
  let open = B.map((_, k) => k), rounds = 1, correction = 0;
  const last = B.map(() => Infinity), slow: number[] = [];
  while (open.length) {
    for (const k of open) { const R = r[k]!; A.multiply(x[k]!, R); for (let i = 0; i < N; i++) R[i] = B[k]![i]! - R[i]!; }
    M.apply(open.map((k) => r[k]!), open.map((k) => r[k]!));
    rounds++;
    const still: number[] = [];
    for (const k of open) {
      const size = norm(r[k]!), of = norm(x[k]!), d = size === 0 ? 0 : size / of;
      if (!Number.isFinite(size) || !Number.isFinite(of)) return null;
      // a correction that does not shrink is not added
      if (d > 0.3 * last[k]! || d > 0.5) { if (d <= tol && d <= last[k]!) { correction = Math.max(correction, d); continue; } slow.push(k); continue; }
      axpy(x[k]!, 1, r[k]!); last[k] = d;
      if (d <= tol) correction = Math.max(correction, d); else still.push(k);
    }
    open = still;
  }
  for (const k of slow) {
    const g = gmres(A, M, N, B[k]!, x[k]!, tol);
    if (!g) return null;
    rounds += g.rounds; correction = Math.max(correction, g.correction);
  }
  return { x, rounds, correction };
}

/** GMRES for M^-1 A x = M^-1 b from the given x: its residual is the correction. */
function gmres(A: Operator, M: Inverse, N: number, b: Vec, x: Vec, tol: number): { rounds: number; correction: number } | null {
  const t = new Float64Array(N);
  let rounds = 0, least = 1;
  for (let cycle = 0; cycle <= CYCLES; cycle++) {
    const z = new Float64Array(N);
    A.multiply(x, t); for (let i = 0; i < N; i++) t[i] = b[i]! - t[i]!;
    M.apply([t], [z]); rounds++;
    const size = norm(z), of = norm(x);
    if (!Number.isFinite(size)) return null;
    if (size === 0 || (of > 0 && size <= tol * of * Math.min(1, least))) { axpy(x, 1, z); return { rounds, correction: size ? size / of : 0 }; }
    if (cycle === CYCLES) return null;
    const V = [z], H: number[][] = [], cs: number[] = [], sn: number[] = [], g = [size], raw: number[][] = [];
    for (let i = 0; i < N; i++) z[i] = z[i]! / size;
    const goal = 0.1 * tol * Math.max(of, of === 0 ? size : 0) * Math.min(1, least);
    for (let j = 0; j < RESTART; j++) {
      const w = new Float64Array(N), h: number[] = [];
      A.multiply(V[j]!, t); M.apply([t], [w]); rounds++;
      for (let pass = 0; pass < 2; pass++) for (let i = 0; i <= j; i++) { const c = dot(V[i]!, w); h[i] = (h[i] ?? 0) + c; axpy(w, -c, V[i]!); }
      const e = norm(w); raw.push([...h, e]);
      for (let i = 0; i < j; i++) { const u = cs[i]! * h[i]! + sn[i]! * h[i + 1]!; h[i + 1] = -sn[i]! * h[i]! + cs[i]! * h[i + 1]!; h[i] = u; }
      const d = Math.hypot(h[j]!, e); if (!(d > 0)) return null;
      cs[j] = h[j]! / d; sn[j] = e / d; h[j] = d; H.push(h);
      g[j + 1] = -sn[j]! * g[j]!; g[j] = cs[j]! * g[j]!;
      if (Math.abs(g[j + 1]!) <= goal || e <= 1e-14 * d || j === RESTART - 1) break;
      for (let i = 0; i < N; i++) w[i] = w[i]! / e;
      V.push(w);
    }
    const k = H.length, y = new Array<number>(k).fill(0);
    for (let i = k - 1; i >= 0; i--) { let s = g[i]!; for (let j = i + 1; j < k; j++) s -= H[j]![i]! * y[j]!; y[i] = s / H[i]![i]!; }
    y.forEach((c, i) => axpy(x, c, V[i]!));
    least = Math.min(least, leastSingular(raw));
  }
  return null;
}

/** Smallest eigenvalue of M^-1 A seen by conjugate gradients (Lanczos matrix of its steps), at most 1. */
function lowest(al: number[], be: number[]): number {
  const k = al.length; if (k < 2) return 1;
  const d = al.map((a, i) => 1 / a + (i ? be[i - 1]! / al[i - 1]! : 0)), e = be.slice(0, k - 1).map((b, i) => b / (al[i]! * al[i]!));   // squares of the off-diagonal
  let lo = 0, hi = 1;
  for (let it = 0; it < 30; it++) {
    const m = (lo + hi) / 2; let q = d[0]! - m, neg = q < 0 ? 1 : 0;
    for (let i = 1; i < k; i++) { q = d[i]! - m - e[i - 1]! / (q || 1e-300); if (q < 0) neg++; }
    if (neg) hi = m; else lo = m;
  }
  return hi;
}
/** Smallest singular value of the Hessenberg matrix with the given columns. */
function leastSingular(cols: number[][]): number {
  const k = cols.length, G = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => { let s = 0; for (let r = 0; r <= Math.min(i, j) + 1; r++) s += cols[i]![r]! * cols[j]![r]!; return s; }));
  // inverse iteration on G = H^T H by its Cholesky factor
  for (let j = 0; j < k; j++) { for (let p = 0; p < j; p++) for (let i = j; i < k; i++) G[i]![j]! -= G[i]![p]! * G[j]![p]!; const d = Math.sqrt(Math.max(G[j]![j]!, 1e-30)); for (let i = j; i < k; i++) G[i]![j]! /= d; }
  let v = new Array<number>(k).fill(1), s = 1;
  for (let it = 0; it < 8; it++) {
    for (let i = 0; i < k; i++) { for (let p = 0; p < i; p++) v[i]! -= G[i]![p]! * v[p]!; v[i]! /= G[i]![i]!; }
    for (let i = k - 1; i >= 0; i--) { for (let p = i + 1; p < k; p++) v[i]! -= G[p]![i]! * v[p]!; v[i]! /= G[i]![i]!; }
    s = Math.hypot(...v); v = v.map((a) => a / s);
  }
  return Math.min(1, 1 / Math.sqrt(s));
}
