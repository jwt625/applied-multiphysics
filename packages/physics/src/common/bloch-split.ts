// SPDX-License-Identifier: GPL-3.0-or-later
// Shifted solves of a large periodic cell at many wavevectors (lane wave-machine, 2026-12-27). The wavevector enters only
// through the unknowns on the periodic sides, u_i = p_i u_root. With A = K - sigma M of the cell before the reduction
// (real), I the unknowns with no partner and F those on the sides, A_II is factored once, in real numbers, and
//   Sigma = A_FF - A_FI A_II^-1 A_IF   (dense, real, the same for every wavevector)
// is formed once. Each wavevector then needs the small dense S = P^H Sigma P, and a solve is
//   y = A_II^-1 b_I,  S x_R = b_R - P^H A_FI y,  x_I = y - A_II^-1 A_IF P x_R.
// The result is the solution of the same reduced system, without the factor of a real matrix of twice the size.
// Sigma comes from one L D L^T of the whole cell with F last. The signs of its pivots and of the reduced Sigma also count
// the eigenvalues below any shift (E. V. Haynsworth, Linear Algebra Appl. 1, 73 (1968)): the check that no mode is missing.

import { FRESH } from '@amp/spec/fresh';
import { analyze, SparseCholesky, type SymbolicAnalysis } from '@amp/core/la/sparse';
import { SupernodalLDLT } from '@amp/core/la/ldlt';
import type { Csr } from './scalar.ts';
import type { BlochReduction, CVec } from './bloch.ts';
import { INERTIA_PIVOT, steady } from './eigen.ts';

/** Solve of the reduced system at one wavevector: vectors (real part, imaginary part) of length 2 n, m of them. */
export type SplitSolve = (b: Float64Array, m: number) => Float64Array;

/** L L^T of a dense symmetric positive definite matrix (row-major, n x n), in place. */
function denseCholesky(A: Float64Array, n: number): boolean {
  for (let j = 0; j < n; j++) {
    let d = A[j * n + j]!;
    for (let k = 0; k < j; k++) d -= A[j * n + k]! ** 2;
    if (!(d > 0)) return false;
    const l = Math.sqrt(d);
    A[j * n + j] = l;
    for (let i = j + 1; i < n; i++) { let s = A[i * n + j]!; for (let k = 0; k < j; k++) s -= A[i * n + k]! * A[j * n + k]!; A[i * n + j] = s / l; }
  }
  return true;
}
function denseSolve(L: Float64Array, n: number, x: Float64Array): void {
  for (let i = 0; i < n; i++) { let s = x[i]!; for (let k = 0; k < i; k++) s -= L[i * n + k]! * x[k]!; x[i] = s / L[i * n + i]!; }
  for (let i = n - 1; i >= 0; i--) { const t = x[i]! / L[i * n + i]!; x[i] = t; for (let k = 0; k < i; k++) x[k]! -= L[i * n + k]! * t; }
}

/** Number of negative eigenvalues of the Hermitian matrix Sr + j Si (row-major, n x n, destroyed), by L D L^H with the largest diagonal entry as pivot; null when no safe pivot is left. */
export function hermitianNegatives(Sr: Float64Array, Si: Float64Array, n: number): number | null {
  // scaled to a unit diagonal, which keeps the signs
  const s = Float64Array.from({ ...FRESH, length: n }, (_, i) => 1 / Math.sqrt(Math.abs(Sr[i * n + i]!) || 1));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const t = s[i]! * s[j]!; Sr[i * n + j]! *= t; Si[i * n + j]! *= t; }
  const at = Int32Array.from({ ...FRESH, length: n }, (_, i) => i), ur = new Float64Array(n), ui = new Float64Array(n);
  let neg = 0;
  for (let k = 0; k < n; k++) {
    let q = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(Sr[at[i]! * n + at[i]!]!) > Math.abs(Sr[at[q]! * n + at[q]!]!)) q = i;
    const t = at[k]!; at[k] = at[q]!; at[q] = t;
    const p = at[k]! * n, d = Sr[p + at[k]!]!;
    let off = 0;
    for (let i = k + 1; i < n; i++) { const c = at[i]!; ur[c] = Sr[p + c]!; ui[c] = Si[p + c]!; off = Math.max(off, Math.abs(ur[c]!), Math.abs(ui[c]!)); }
    if (!(Math.abs(d) > 1e-6 * off) || d === 0) return null;
    if (d < 0) neg++;
    for (let i = k + 1; i < n; i++) {
      const r = at[i]!, a = ur[r]! / d, b = -ui[r]! / d, o = r * n;   // l = conj(u_r) / d
      if (!a && !b) continue;
      for (let j = k + 1; j < n; j++) { const c = at[j]!, x = ur[c]!, y = ui[c]!; Sr[o + c]! -= a * x - b * y; Si[o + c]! -= a * y + b * x; }
    }
  }
  return neg;
}

export class SideSplit {
  /** unknowns on the periodic sides, before the reduction */
  readonly nF: number;
  readonly nnzL: number;
  private readonly red: BlochReduction;
  private readonly inner: Int32Array;          // reduced unknown of each inner one
  private readonly faceRed: Int32Array;        // per side unknown: its place among the reduced side unknowns
  private readonly faceNode: Int32Array;       // per side unknown: its node
  private readonly sideRed: Int32Array;        // reduced unknowns with a partner
  private readonly IF: { ptr: Int32Array; col: Int32Array; val: Float64Array };
  private readonly sigma: Float64Array;
  private readonly chol: SparseCholesky;
  /** pattern of the inner unknowns, then those on the sides; `src`: place of each entry in the full pattern */
  private readonly both: Csr;
  private readonly src: Int32Array;
  private readonly sym: SymbolicAnalysis;

  /** Unknowns on the periodic sides (before the reduction). */
  static sides(red: BlochReduction): number { let n = 0; for (const c of SideSplit.members(red)) if (c > 1) n += c; return n; }
  private static members(red: BlochReduction): Int32Array { const c = new Int32Array(red.n); for (const r of red.red) if (r >= 0) c[r]!++; return c; }

  /** `A`: values of the shifted matrix on the pattern before the reduction; positive definite. */
  constructor(red: BlochReduction, full: Csr, A: Float64Array) {
    this.red = red;
    const N = full.n, count = SideSplit.members(red), at = new Int32Array(red.n).fill(-1);
    const inner: number[] = [], side: number[] = [];
    for (let r = 0; r < red.n; r++) { if (count[r] === 1) { at[r] = inner.length; inner.push(r); } else { at[r] = side.length; side.push(r); } }
    this.inner = Int32Array.from(inner); this.sideRed = Int32Array.from(side);
    const nI = inner.length, place = new Int32Array(N).fill(-1), fr: number[] = [], fn: number[] = [], who: number[] = inner.map((r) => red.at[r]!);
    for (let i = 0; i < N; i++) { const r = red.red[i]!; if (r < 0) continue; if (count[r]! > 1) { place[i] = nI + fr.length; fr.push(at[r]!); fn.push(Math.floor(i / red.nComp)); who.push(i); } else place[i] = at[r]!; }
    this.faceRed = Int32Array.from(fr); this.faceNode = Int32Array.from(fn);
    const nF = this.nF = fr.length, n = nI + nF;
    const rows = new Int32Array(n + 1), cols: number[] = [], src: number[] = [];
    for (let i = 0; i < n; i++) {
      const u = who[i]!, row: Array<[number, number]> = [];
      for (let q = full.rowptr[u]!; q < full.rowptr[u + 1]!; q++) { const c = place[full.colidx[q]!]!; if (c >= 0) row.push([c, q]); }
      row.sort((x, y) => x[0] - y[0]);
      for (const [c, q] of row) { cols.push(c); src.push(q); }
      rows[i + 1] = cols.length;
    }
    this.both = { ...FRESH, n, rowptr: rows, colidx: Int32Array.from(cols), nnz: cols.length }; this.src = Int32Array.from(src);
    // inner block and its coupling to the sides
    const P = this.both, ptr = new Int32Array(nI + 1), pf = new Int32Array(nI + 1);
    for (let i = 0; i < nI; i++) { let a = 0, b = 0; for (let q = P.rowptr[i]!; q < P.rowptr[i + 1]!; q++) if (P.colidx[q]! < nI) a++; else b++; ptr[i + 1] = ptr[i]! + a; pf[i + 1] = pf[i]! + b; }
    const col = new Int32Array(ptr[nI]!), val = new Float64Array(ptr[nI]!), cf = new Int32Array(pf[nI]!), vf = new Float64Array(pf[nI]!);
    for (let i = 0; i < nI; i++) { let a = ptr[i]!, b = pf[i]!; for (let q = P.rowptr[i]!; q < P.rowptr[i + 1]!; q++) { const c = P.colidx[q]!, v = A[this.src[q]!]!; if (c < nI) { col[a] = c; val[a++] = v; } else { cf[b] = c - nI; vf[b++] = v; } } }
    this.IF = { ptr: pf, col: cf, val: vf };
    const own: Csr = { ...FRESH, n: nI, rowptr: ptr, colidx: col, nnz: col.length };
    this.chol = new SparseCholesky(own);
    if (!this.chol.factor(val)) throw new Error('periodic cell: the shifted matrix is not positive definite');
    this.nnzL = Number(this.chol.nnzL);
    const order = new Int32Array(n);
    order.set(this.chol.perm);
    for (let f = 0; f < nF; f++) order[nI + f] = nI + f;
    this.sym = analyze(P, { perm: order });
    const c = this.condensed(A);
    if (!c || c.negatives) throw new Error('periodic cell: the shifted matrix is not positive definite');
    this.sigma = c.sigma;
  }

  /**
   * Sigma of a shifted matrix `A` (on the pattern before the reduction) and the number of negative eigenvalues of its
   * inside, from one L D L^T of the cell with the sides last: Sigma = L_FF D_F L_FF^T. Null when a pivot came so close to
   * 0 that the signs are not certain.
   */
  private condensed(A: Float64Array): { sigma: Float64Array; negatives: number } | null {
    const { nF, sym } = this, nI = this.both.n - nF, f = new SupernodalLDLT(sym), v = new Float64Array(this.src.length);
    for (let q = 0; q < v.length; q++) v[q] = A[this.src[q]!]!;
    const r = f.factor(v, { ...FRESH, pivotTol: INERTIA_PIVOT });
    if (!r.ok || r.nPerturbed || !steady(this.both, v, f.D, sym.pinv)) return null;
    let negatives = 0;
    for (let i = 0; i < nI; i++) if (f.D[sym.pinv[i]!]! < 0) negatives++;
    // rows of L_FF in the order of elimination
    const at = Int32Array.from({ ...FRESH, length: nF }, (_, i) => sym.pinv[nI + i]!), seq = Int32Array.from(at.keys()).sort((a, b) => at[a]! - at[b]!), rank = new Map(Array.from(seq, (i, k) => [at[i]!, k])), L = new Float64Array(nF * nF), d = new Float64Array(nF);
    for (let k = 0; k < nF; k++) {
      const j = at[seq[k]!]!, s = sym.colSuper[j]!, c = j - sym.superStart[s]!, r0 = sym.Sp[s]!, m = sym.Sp[s + 1]! - r0, o = sym.Lxp[s]! + c * m;
      d[k] = f.D[j]!; L[k * nF + k] = 1;
      for (let i = c + 1; i < m; i++) L[rank.get(sym.Si[r0 + i]!)! * nF + k] = f.Lx[o + i]!;
    }
    const sigma = new Float64Array(nF * nF), w = new Float64Array(nF);
    for (let i = 0; i < nF; i++) {
      for (let k = 0; k <= i; k++) w[k] = L[i * nF + k]! * d[k]!;
      const a = seq[i]!;
      for (let j = 0; j <= i; j++) { let s = 0; const o = j * nF; for (let k = 0; k <= j; k++) s += w[k]! * L[o + k]!; const b = seq[j]!; sigma[a * nF + b] = s; sigma[b * nF + a] = s; }
    }
    return { ...FRESH, sigma, negatives };
  }

  /** Eigenvalues of the reduced pencil below a shift, at the phases `p`; `A`: K - shift M before the reduction. Null: not certain. */
  below(A: Float64Array, p: CVec): number | null {
    const c = this.condensed(A);
    if (!c) return null;
    const { nF, faceRed, faceNode } = this, nR = this.sideRed.length, Sr = new Float64Array(nR * nR), Si = new Float64Array(nR * nR);
    for (let f = 0; f < nF; f++) {
      const r = faceRed[f]!, a = p.re[faceNode[f]!]!, b = p.im[faceNode[f]!]!;
      for (let g = 0; g < nF; g++) { const v = c.sigma[f * nF + g]!, x = p.re[faceNode[g]!]!, y = p.im[faceNode[g]!]!, s = faceRed[g]!; Sr[r * nR + s]! += v * (a * x + b * y); Si[r * nR + s]! += v * (a * y - b * x); }
    }
    const k = hermitianNegatives(Sr, Si, nR);
    return k === null ? null : c.negatives + k;
  }

  /** The solver at the phases `p` (per node). */
  at(p: CVec): SplitSolve {
    const { nF, faceRed, faceNode, sigma, chol, inner, sideRed, IF } = this, nR = sideRed.length, nI = inner.length, n = this.red.n, d = 2 * nR;
    // S = P^H Sigma P as a real matrix [[Sr, -Si], [Si, Sr]]
    const S = new Float64Array(d * d);
    for (let f = 0; f < nF; f++) {
      const r = faceRed[f]!, a = p.re[faceNode[f]!]!, b = p.im[faceNode[f]!]!;
      for (let g = 0; g < nF; g++) {
        const v = sigma[f * nF + g]!, c = p.re[faceNode[g]!]!, e = p.im[faceNode[g]!]!, s = faceRed[g]!;
        const re = v * (a * c + b * e), im = v * (a * e - b * c);
        S[r * d + s]! += re; S[(nR + r) * d + nR + s]! += re; S[r * d + nR + s]! -= im; S[(nR + r) * d + s]! += im;
      }
    }
    if (!denseCholesky(S, d)) throw new Error('periodic cell: the shifted matrix of the sides is not positive definite');
    const inside = (vs: Float64Array[]): Float64Array[] => chol.solveMany(vs);
    return (b, m) => {
      const out = new Float64Array(2 * n * m), rhs: Float64Array[] = [];
      for (let c = 0; c < 2 * m; c++) { const v = new Float64Array(nI), o = c * n; for (let i = 0; i < nI; i++) v[i] = b[o + inner[i]!]!; rhs.push(v); }
      const y = inside(rhs), second: Float64Array[] = [];
      for (let c = 0; c < m; c++) {
        const yr = y[2 * c]!, yi = y[2 * c + 1]!, tr = new Float64Array(nF), ti = new Float64Array(nF), x = new Float64Array(d), o = 2 * c * n;
        for (let i = 0; i < nI; i++) for (let q = IF.ptr[i]!; q < IF.ptr[i + 1]!; q++) { const f = IF.col[q]!, v = IF.val[q]!; tr[f]! += v * yr[i]!; ti[f]! += v * yi[i]!; }
        for (let r = 0; r < nR; r++) { x[r] = b[o + sideRed[r]!]!; x[nR + r] = b[o + n + sideRed[r]!]!; }
        for (let f = 0; f < nF; f++) { const r = faceRed[f]!, a = p.re[faceNode[f]!]!, e = p.im[faceNode[f]!]!; x[r]! -= a * tr[f]! + e * ti[f]!; x[nR + r]! -= a * ti[f]! - e * tr[f]!; }
        denseSolve(S, d, x);
        for (let r = 0; r < nR; r++) { out[o + sideRed[r]!] = x[r]!; out[o + n + sideRed[r]!] = x[nR + r]!; }
        for (let f = 0; f < nF; f++) { const r = faceRed[f]!, a = p.re[faceNode[f]!]!, e = p.im[faceNode[f]!]!; tr[f] = a * x[r]! - e * x[nR + r]!; ti[f] = a * x[nR + r]! + e * x[r]!; }
        const zr = new Float64Array(nI), zi = new Float64Array(nI);
        for (let i = 0; i < nI; i++) { let s = 0, t = 0; for (let q = IF.ptr[i]!; q < IF.ptr[i + 1]!; q++) { const f = IF.col[q]!, v = IF.val[q]!; s += v * tr[f]!; t += v * ti[f]!; } zr[i] = s; zi[i] = t; }
        second.push(zr, zi);
      }
      const z = inside(second);
      for (let c = 0; c < 2 * m; c++) { const o = c * n, u = y[c]!, w = z[c]!; for (let i = 0; i < nI; i++) out[o + inner[i]!] = u[i]! - w[i]!; }
      return out;
    };
  }
}
