// SPDX-License-Identifier: GPL-3.0-or-later
// Shift-invert eigen driver for the symmetric pencil K x = lambda M x (K symmetric, PSD or indefinite; M SPD), on
// @amp/core: the shifted matrix K - sigma M is factored once (supernodal Cholesky when it is SPD, i.e. sigma below the
// spectrum; supernodal LDL^T otherwise, whose negative pivot count gives the Sylvester inertia = number of eigenvalues
// below sigma), the operator is op(x) = (K - sigma M)^-1 M x, block Lanczos in the inner product of M with
// thick restart (lanczos.ts) finds the Ritz values mu of largest modulus, lambda = sigma + 1 / mu. Ritz vectors are
// refined by one inverse-iteration step, eigenvalues recomputed as Rayleigh quotients, clusters M-orthonormalised.
// A projector hook (e.g. removal of a gradient null space) is applied to the start block and after every operator
// application, so null-space eigenvalues never enter the Krylov space.

import { FRESH } from '@amp/spec/fresh';
import { analyze, SparseCholesky } from '@amp/core/la/sparse';
import { SupernodalLDLT } from '@amp/core/la/ldlt';
import { MODE_TOL, type Solver32 } from '@amp/core/la/solver32';
import { AGAIN, modeSearch } from './convergence.ts';
import { symmetricLanczos } from './lanczos.ts';
import { MARGIN, UNSETTLED, checkWindow, type WindowCheck } from './count.ts';
import type { Csr } from './scalar.ts';
import type { Solution } from '@amp/spec/types';

export interface EigenInput {
  pat: Csr;
  /** values of K and M on `pat` (full symmetric storage); empty with `times` */
  K: Float64Array;
  M: Float64Array;
  /**
   * Shift; eigenvalues closest to sigma are found first. One below the spectrum (`kPsd`, sigma < 0) is a first guess: a
   * soft body has its lowest eigenvalues many decades nearer to 0, and seen from far they lie too close together to be
   * told apart. When the first basis does not settle, the shift moves to the size of the eigenvalues found so far.
   */
  sigma: number;
  nWant: number;
  /** in-place projection applied to every Krylov vector (null-space removal) */
  project?: (x: Float64Array) => void;
  tol?: number;
  blockSize?: number;
  maxBasis?: number;
  maxRestarts?: number;
  seed?: number;
  /** 'auto' (default): Cholesky if sigma < 0 and K is PSD by the caller's statement `kPsd`, else LDL^T */
  factor?: 'auto' | 'cholesky' | 'ldlt';
  kPsd?: boolean;
  signal?: AbortSignal;
  /** AMD symbolic analysis of `pat` computed by the caller (reused by the direct factor) */
  sym?: ReturnType<typeof analyze>;
  /**
   * Iterative path (DevLog-054): called once with a function that makes the values of K - sigma M on `pat`; returns the block solve used in
   * place of a direct factor (each column solved to the solver's own tolerance). `factor` is then ignored. With `below`
   * it is called again when the shift moves.
   */
  linearSolver?: (A: () => Float64Array, sigma: number) => { solveMany: (b: Float64Array, m: number) => Float64Array; label: string };
  /** With `linearSolver`: number of eigenvalues below a value, for the completeness check; null: not certain. The shift itself lies below all of them. */
  below?: (theta: number) => number | null;
  /** With `linearSolver` and `below`: products K x and M x into `out`, in place of the values. A Hermitian pencil as a real one of twice the size then needs no matrices of its own. */
  times?: { K: (x: Float64Array, out: Float64Array) => void; M: (x: Float64Array, out: Float64Array) => void };
  /** The caller uses the `keep` eigenvalues nearest to sigma; the rest of `nWant` is a margin, in which the check ends. */
  keep?: number;
  /** Curves of the search in the record of the run: modes asked for (default `keep`), and eigenvalues per mode. */
  show?: { modes: number; per?: number };
  /**
   * Completeness check (DevLog-060; window form DevLog-066): Sylvester inertia of K - theta M (LDL^T, same symbolic
   * analysis) at theta = sigma +- (1 - eps) D, D the largest distance of a computed eigenvalue from sigma: the count on
   * each side of the shift must equal the eigenvalues found there (plus `nullDim` when a projector removes a null space
   * and the interval contains 0), i.e. the computed ones are the nearest to sigma. With `keep`, theta may lie anywhere
   * between the last kept one and the outermost one. A miss is confirmed at a second theta, then the Krylov search is
   * repeated with a larger subspace and another seed, up to EIGEN_CHECK_RETRIES times. 'auto' (default): check when the stored L of K - sigma M has at most
   * EIGEN_CHECK_MAX_NNZL entries (an extra factor of that size per check), else skip; 'inertia': always; 'off': never.
   * Skipped for the iterative path without `below` and for a projector without `nullDim`. When the first search passes, the result is
   * the unchanged first result (bitwise) plus stats.check.
   */
  check?: 'auto' | 'inertia' | 'off';
  /** dimension of the null space removed by `project` (eigenvalue 0, counted by the inertia when theta > 0) */
  nullDim?: number;
  /** Number of negative pivots of K - theta M at every theta < 0, when it follows from the form of the matrices; saves the factor of the check there. Not used when the factor at a shift below 0 has another number. */
  belowZero?: number;
}

/** Result of the completeness check (stats.check). */
export interface EigenCheck {
  status: 'pass' | 'retried' | 'missed' | 'skipped';
  /** why the check was skipped, or what was missed */
  reason?: string;
  /** checked intervals (theta_lo, theta_hi] with the inertia counts and the number of computed eigenvalues inside */
  intervals: Array<{ lo: number; hi: number; count: number; found: number }>;
  /** Krylov searches run (1 = no retry) */
  attempts: number;
  checkMs: number;
}

let defaultCheck: 'auto' | 'inertia' | 'off' = 'auto';
/** Completeness check used when EigenInput.check is not given (default 'auto'); returns the previous value. */
export function setEigenCheckDefault(mode: 'auto' | 'inertia' | 'off'): 'auto' | 'inertia' | 'off' { const p = defaultCheck; defaultCheck = mode; return p; }

let checkListener: ((c: EigenCheck) => void) | null = null;
/** Diagnostics: called with stats.check of every shiftInvertEigen result (null: none); returns the previous listener. */
export function setEigenCheckListener(fn: ((c: EigenCheck) => void) | null): ((c: EigenCheck) => void) | null { const p = checkListener; checkListener = fn; return p; }

/** Plain-words reason of a skipped check; null when nothing needs saying (switched off on purpose, no eigenvalues). */
function skipReason(c: EigenCheck): string | null {
  const r = c.reason ?? '';
  if (r === 'check off' || r === 'no computed eigenvalues') return null;
  if (r.startsWith('factor ')) return 'the model is too large for it';
  if (r.startsWith('iterative')) return 'it needs the direct solver, and this run used an iterative one';
  if (r.startsWith('no level')) return 'no factorization near the end of the list was numerically reliable';
  return r || 'no reason recorded';
}

/** Start of the note about a list of modes that is not proven complete; the graphics view shows such a note as a warning. */
export const MODE_MAY_BE_MISSING = 'eigen: a mode may be missing from the list';

/** Solution note for a list of modes that failed the check or was not checked (null when it passed, also after a repeated search, or was switched off). */
export function eigenCheckNote(c: EigenCheck | undefined): string | null {
  if (!c) return null;
  if (c.status === 'skipped') {
    const why = skipReason(c);
    return why === null ? null : `${MODE_MAY_BE_MISSING}: the count that proves it complete was not made, because ${why}. Compare with a coarser mesh or another search frequency`;
  }
  if (c.status !== 'missed') return null;
  const gap = c.intervals.find((i) => i.count > i.found);
  return `${MODE_MAY_BE_MISSING}: ${gap ? `${gap.count - gap.found} more must lie among those listed, by an independent count` : 'the search did not settle or its count is not certain'} (searches: ${c.attempts}). Try another search frequency, more modes or a coarser mesh`;
}

/** Marks a solution whose list of modes is not proved complete (code 'modes-open'); null texts are left out. */
export function markOpen<T extends Pick<Solution, 'warnings'>>(sol: T, texts: ReadonlyArray<string | null>): T {
  const add = texts.filter((x) => x !== null).map((text) => ({ ...FRESH, code: 'modes-open' as const, text }));
  if (add.length) sol.warnings = [...(sol.warnings ?? []), ...add];
  return sol;
}

/**
 * Residuals of a solid modal solve without its rigid-body modes (freqs exactly 0 Hz): the relative residual of a 0 Hz
 * mode compares two round-off terms and is near 1 whatever the accuracy. `elastic` is the largest residual of the other
 * modes (null when every mode is rigid) and is the residual reported in `stats`; `note` gives that of the rigid modes.
 */
export function rigidModeResiduals(freqs: ArrayLike<number>, residual: ArrayLike<number>): { rigid: number; elastic: number | null; note: string | null } {
  let rigid = 0, rMax = 0, eMax: number | null = null;
  for (let i = 0; i < freqs.length; i++) {
    if (freqs[i] === 0) { rigid++; rMax = Math.max(rMax, residual[i]!); }
    else eMax = Math.max(eMax ?? 0, residual[i]!);
  }
  const note = rigid && rMax > 1e-6
    ? `eigen: ${rigid} rigid-body mode(s) at 0 Hz are left out of the reported residual${eMax === null ? ', and no other mode was found' : ''}: at 0 Hz a relative residual (here ${rMax.toExponential(1)}) has no meaning`
    : null;
  return { rigid, elastic: eMax, note };
}

/** 'auto' completeness check limit on the stored L entries of K - sigma M (8 bytes each: 0.5 GB). */
export const EIGEN_CHECK_MAX_NNZL = 6e7;
/** From this many entries on the factor of the search is given up before that of the check is made: one of them in memory at a time. */
const ONE_FACTOR = 8e6;
/**
 * Pivots of a check count by their sign down to this share of the largest diagonal entry. A limit near the rounding
 * (1e-13) rejects sound counts: one flat element makes the largest entry huge, and a soft body has small pivots.
 */
export const INERTIA_PIVOT = 1e-22;
/** Signs of the pivots D count when no pivot has grown far beyond its diagonal entry (a pivot near 0 came before it). Empty rows do not matter. D null: a 32 bit factor, which has checked its signs in another way (la/solver32.ts). */
export function steady(pat: Csr, A: Float64Array, D: Float64Array | null, pinv: Int32Array, growth = 1e3): boolean {
  if (!D) return true;
  for (let i = 0; i < pat.n; i++) {
    let d = 0, any = false;
    for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) { if (A[q] !== 0) any = true; if (pat.colidx[q] === i) d = A[q]!; }
    if (any && Math.abs(D[pinv[i]!]!) > growth * Math.abs(d)) return false;
  }
  return true;
}
/** Retries of the Krylov search after a missed eigenvalue. */
export const EIGEN_CHECK_RETRIES = 3;

export interface EigenResult {
  lambda: Float64Array;
  vecs: Float64Array[];
  /** relative residual ||K x - lambda M x|| / (||K x|| + |lambda| ||M x||) per pair */
  residual: Float64Array;
  stats: {
    n: number; nnz: number; factor: 'cholesky' | 'ldlt' | 'iterative'; nnzL: number; nNegative: number | null; nPerturbed: number;
    factorMs: number; arnoldiMs: number; refineMs: number; opApplications: number; restarts: number; converged: boolean;
    check?: EigenCheck;
  };
}

function mv(p: Csr, v: Float64Array, x: Float64Array, out: Float64Array): Float64Array {
  for (let i = 0; i < p.n; i++) {
    let s = 0;
    for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) s += v[q]! * x[p.colidx[q]!]!;
    out[i] = s;
  }
  return out;
}
const dot = (a: Float64Array, b: Float64Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };

export function shiftInvertEigen(o: EigenInput): EigenResult {
  const r = shiftInvertEigenChecked(o);
  if (checkListener && r.stats.check) checkListener(r.stats.check);
  return r;
}

function shiftInvertEigenChecked(o: EigenInput): EigenResult {
  const { pat, K, M } = o;
  let sigma = o.sigma;
  const n = pat.n;
  const mulK = o.times ? o.times.K : (x: Float64Array, out: Float64Array) => { mv(pat, K, x, out); }, mulM = o.times ? o.times.M : (x: Float64Array, out: Float64Array) => { mv(pat, M, x, out); };
  const kind: 'cholesky' | 'ldlt' | 'iterative' = o.linearSolver ? 'iterative' : o.factor === 'cholesky' || (o.factor !== 'ldlt' && sigma < 0 && o.kPsd) ? 'cholesky' : 'ldlt';
  const t0 = performance.now();
  let solveMany: ((b: Float64Array, m: number) => Float64Array) | null = null;
  let nnzL = 0, nNegative: number | null = null, nPerturbed = 0;
  // one analysis of the pattern for every factor, also those of the check
  let symbolic: ReturnType<typeof analyze> | null = o.sym ?? null;
  const analysis = (): ReturnType<typeof analyze> => (symbolic ??= analyze(pat));
  /** The 32 bit factor in use, if any. */
  let single: (() => Solver32 | null) | null = null;
  const tight = (f: { single: Solver32 | null }): void => { if (f.single) f.single.tol = MODE_TOL; single = () => f.single; };
  const factorize = (): void => {
    single = null; solveMany = null;   // the factor of an earlier shift is let go first
    const values = (): Float64Array => { const A = new Float64Array(pat.nnz); for (let q = 0; q < A.length; q++) A[q] = K[q]! - sigma * M[q]!; return A; };
    if (kind === 'iterative') {
      solveMany = o.linearSolver!(values, sigma).solveMany;
    } else if (kind === 'cholesky') {
      const ch = new SparseCholesky(pat, null, { sym: analysis() });
      if (!ch.factor(values())) throw new Error('eigen: K - sigma M is not positive definite (sigma not below the spectrum?)');
      nnzL = Number(ch.nnzL); tight(ch);
      solveMany = (b, m) => {
        if (m === 1) return ch.solve(b, new Float64Array(n)) as Float64Array;
        const bs = Array.from({ length: m }, (_, c) => b.subarray(c * n, (c + 1) * n));
        const xs = ch.solveMany(bs) as Float64Array[];
        const out = new Float64Array(n * m);
        xs.forEach((x, c) => out.set(x, c * n));
        return out;
      };
      nNegative = 0;
    } else {
      const sym = analysis();
      const f = new SupernodalLDLT(sym);
      const r = f.factor(values());
      if (!r.ok) throw new Error('eigen: LDL^T of K - sigma M failed (sigma on an eigenvalue?)');
      nnzL = Number(sym.nnzL); nNegative = r.nNeg ?? null; nPerturbed = r.nPerturbed ?? 0; tight(f);
      solveMany = (b, m) => (m === 1 ? f.solve(b, new Float64Array(n)) : f.solveMany(b, m, new Float64Array(n * m))) as Float64Array;
    }
  };
  factorize();
  const factorMs = performance.now() - t0;
  let opApps = 0;
  const mass = (x: Float64Array, out?: Float64Array): Float64Array => { const y = out ?? new Float64Array(n); mulM(x, y); return y; };
  /** (K - sigma M)^-1 applied to the vectors M x */
  const exact = (MX: Float64Array[]): Float64Array[] => {
    if (o.signal?.aborted) throw new Error('run cancelled');
    const m = MX.length, rhs = new Float64Array(n * m);
    MX.forEach((x, c) => rhs.set(x, c * n));
    if (!solveMany) factorize();
    const sol = solveMany!(rhs, m);
    opApps += m;
    return MX.map((_, c) => {
      const y = sol.slice(c * n, (c + 1) * n);
      if (o.project) o.project(y);
      return y;
    });
  };
  /** As `exact` in a search: with a 32 bit factor in fixed rounds (Solver32.quick). The pairs found go through `exact` once more. */
  const apply = (MX: Float64Array[]): Float64Array[] => {
    const f = single?.();
    if (!f) return exact(MX);
    if (o.signal?.aborted) throw new Error('run cancelled');
    const before = opApps, X = f.quick(MX, () => exact(MX), o.project, (v) => Math.sqrt(Math.max(0, dot(v, mass(v)))));
    opApps = before + MX.length;
    return X;
  };
  const b = o.blockSize ?? 1;
  /** Moves a shift that lies more than ten times farther below 0 than the wanted eigenvalues above it. */
  const nearer = (mu: number[]): boolean => {
    const top = Math.max(...mu.map((v) => sigma + 1 / v));
    if (!(top > 0 && sigma < -10 * top)) return false;
    const old = sigma;
    sigma = -top;
    try { factorize(); return true; } catch { sigma = old; factorize(); return false; }   // rounding of K reaches the new shift
  };
  const movable = sigma < 0 && !!o.kPsd && (kind === 'cholesky' || !!o.below);
  /** Values behind those of a search and their errors: the count can end in a gap between them without a longer search. */
  let behind: Array<{ lambda: number; error: number }> = [];
  const search = (nWant: number, maxBasis: number, seed: number, blockSize = b, note = ''): EigenResult => {
    const t1 = performance.now(), tol = o.tol ?? 1e-10, record = modeSearch({ ...FRESH, modes: o.keep ?? o.nWant, ...o.show, tol, note });
    const ar = symmetricLanczos(n, apply, mass, { nWant, blockSize, maxBasis, tol, record, maxRestarts: o.maxRestarts ?? 60, seed, ...(o.project ? { project: o.project } : {}), ...(movable ? { onRestart: nearer } : {}) });
    behind = ar.next.map((x) => ({ lambda: sigma + 1 / x.mu, error: x.error / Math.abs(x.mu) }));
    const arnoldiMs = performance.now() - t1;
    // refine: one inverse-iteration step, Rayleigh quotients, M-orthonormalise clusters
    const t2 = performance.now();
    let vecs = exact(ar.vecs.map((x) => mass(x)));
    const Kx = new Float64Array(n), Mx = new Float64Array(n);
    let lam = vecs.map((x) => { mulK(x, Kx); mulM(x, Mx); return dot(x, Kx) / dot(x, Mx); });
    const order = lam.map((_, i) => i).sort((i, j) => lam[i]! - lam[j]!);
    vecs = order.map((i) => vecs[i]!); lam = order.map((i) => lam[i]!);
    // M-Gram-Schmidt within clusters (relative gap 1e-6), then M-normalise
    const done: Float64Array[] = [];
    for (let i = 0; i < vecs.length; i++) {
      const x = vecs[i]!;
      for (let j = 0; j < i; j++) {
        if (Math.abs(lam[j]! - lam[i]!) > 1e-6 * Math.max(Math.abs(lam[i]!), 1e-300)) continue;
        const y = done[j]!;
        mulM(y, Mx);
        const c = dot(x, Mx);
        for (let q = 0; q < n; q++) x[q]! -= c * y[q]!;
      }
      mulM(x, Mx);
      const nm = Math.sqrt(dot(x, Mx));
      // sign: the first entry within 1 % of the largest one is positive, the same for every solve on one mesh; on another mesh a symmetric shape can come out with the other sign
      let mx = 0;
      for (let q = 0; q < n; q++) mx = Math.max(mx, Math.abs(x[q]!));
      const s = x[x.findIndex((v) => Math.abs(v) >= 0.99 * mx)]! < 0 ? -nm : nm;
      for (let q = 0; q < n; q++) x[q]! /= s;
      done.push(x);
    }
    const residual = new Float64Array(done.length);
    const lambda = new Float64Array(done.length);
    done.forEach((x, i) => {
      mulK(x, Kx); mulM(x, Mx);
      const l = dot(x, Kx) / dot(x, Mx);
      lambda[i] = l;
      let r = 0, a = 0, c = 0;
      for (let q = 0; q < n; q++) { r += (Kx[q]! - l * Mx[q]!) ** 2; a += Kx[q]! ** 2; c += Mx[q]! ** 2; }
      residual[i] = Math.sqrt(r) / (Math.sqrt(a) + Math.abs(l) * Math.sqrt(c) || 1);
    });
    const refineMs = performance.now() - t2;
    return {
      lambda, vecs: done, residual,
      stats: { ...FRESH, n, nnz: pat.nnz, factor: kind, nnzL, nNegative, nPerturbed, factorMs, arnoldiMs, refineMs, opApplications: opApps + 0, restarts: ar.restarts, converged: ar.converged },
    };
  };
  const seed0 = o.seed ?? 20261106;
  const first = search(o.nWant, o.maxBasis ?? Math.max(30, 2 * o.nWant + 12), seed0);
  const mode = o.check ?? defaultCheck;
  const skip = (reason: string): EigenResult => { first.stats.check = { status: first.stats.converged ? 'skipped' : 'missed', reason: first.stats.converged ? reason : UNSETTLED, intervals: [], attempts: 1, checkMs: 0 }; return first; };
  if (mode === 'off') return skip('check off');
  if (kind === 'iterative' && !o.below) return skip('iterative linear solver (no factor for the inertia)');
  if (o.project && o.nullDim === undefined) return skip('projector without a null-space dimension');
  if (mode === 'auto' && nnzL > EIGEN_CHECK_MAX_NNZL) return skip(`factor ${nnzL} stored entries > ${EIGEN_CHECK_MAX_NNZL} (auto)`);
  const tc = performance.now();
  // inertia (number of eigenvalues below theta) by LDL^T of K - theta M; null when pivots were perturbed
  const counts = new Map<number, number | null>();
  // unknowns that no element uses: empty rows, whose pivot 0 is replaced by a small positive one and counts nowhere
  let empty = 0;
  if (!o.below) for (let i = 0; i < n; i++) { let q = pat.rowptr[i]!; while (q < pat.rowptr[i + 1]! && K[q] === 0 && M[q] === 0) q++; if (q === pat.rowptr[i + 1]!) empty++; }
  // other perturbed pivots give no count at the shift; inertia() then makes one with its own pivot limit
  if (o.below) counts.set(sigma, 0);
  else if (nNegative !== null && nPerturbed === empty) counts.set(sigma, nNegative);
  if (nnzL > ONE_FACTOR) { solveMany = null; single = null; }
  const inertia = (theta: number): number | null => {
    if (counts.has(theta)) return counts.get(theta)!;
    if (o.below) { const c = o.below(theta); counts.set(theta, c); return c; }
    if (theta < 0 && o.belowZero !== undefined && !(sigma < 0 && counts.get(sigma) !== o.belowZero)) return o.belowZero;
    const symC = analysis();
    const B = new Float64Array(pat.nnz);
    for (let q = 0; q < pat.nnz; q++) B[q] = K[q]! - theta * M[q]!;
    const f = new SupernodalLDLT(symC);
    const r = f.factor(B, { ...FRESH, pivotTol: INERTIA_PIVOT });
    const c = r.ok && steady(pat, B, f.D, symC.pinv) && (r.nPerturbed ?? 0) === empty && r.nNeg !== undefined && r.nNeg !== null ? Number(r.nNeg) : null;
    counts.set(theta, c);
    return c;
  };
  const nullDim = o.project ? o.nullDim ?? 0 : 0;
  const keep = o.keep ?? o.nWant;
  // the values belong to a symmetric pencil: the residual of the search bounds their error; the rest is rounding (level margins)
  const window = (e: EigenResult, next: typeof behind): WindowCheck => checkWindow({ ...FRESH, lambda: [...e.lambda, ...next.map((x) => x.lambda)], error: [...new Float64Array(e.lambda.length), ...next.map((x) => x.error)], sigma, count: inertia, keep, nullDim, settled: e.stats.converged });
  const verify = (e: EigenResult): WindowCheck => {
    const w = window(e, behind);
    if (!behind.length || (w.ok && !w.open)) return w;
    // one of several equal values may lack behind the list: that says nothing about the list itself
    const own = window(e, []);
    return own;
  };
  let v = verify(first);
  const made = (status: EigenCheck['status'], attempts: number): EigenCheck => ({ status, ...(v.reason && status !== 'pass' && status !== 'retried' ? { reason: v.reason } : {}), intervals: v.intervals, attempts, checkMs: performance.now() - tc });
  if (v.ok && !v.open) { first.stats.check = made(v.intervals.length ? 'pass' : 'skipped', 1); return first; }
  // further searches for more eigenvalues: a missing one is found, or the count ends in a gap behind the wanted ones.
  // The requested number closest to sigma is kept
  let best = first, attempts = 1, lacking = 0;
  for (let a = 1; a <= EIGEN_CHECK_RETRIES; a++) {
    // a value of higher multiplicity than the block needs a wider one
    lacking = Math.max(lacking, v.lacking);
    const nW = Math.min(o.nWant + MARGIN * a, n), wide = Math.min(16, n, b + lacking);
    const e = search(nW, Math.max(o.maxBasis ?? 0, 30, 3 * nW + 2 * wide), seed0 + a, wide, AGAIN);
    attempts++;
    const idx = Array.from(e.lambda, (_, i) => i).sort((i, j) => Math.abs(e.lambda[i]! - sigma) - Math.abs(e.lambda[j]! - sigma)).slice(0, o.nWant).sort((i, j) => e.lambda[i]! - e.lambda[j]!);
    best = { lambda: Float64Array.from(idx, (i) => e.lambda[i]!), vecs: idx.map((i) => e.vecs[i]!), residual: Float64Array.from(idx, (i) => e.residual[i]!), stats: { ...e.stats } };
    v = verify(e);
    if (v.ok && !v.open) break;
    if (nW === n) break;
  }
  best.stats.check = made(v.ok ? (v.open ? 'skipped' : 'retried') : 'missed', attempts);
  return best;
}

// small helper shared by the eigen modules
export { mv as csrMatVec, dot as dotVec };
