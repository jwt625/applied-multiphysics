// SPDX-License-Identifier: GPL-3.0-or-later
// Shifted solves of a large periodic cell at many wavevectors (lane wave-machine, 2026-12-27). The wavevector enters only
// through the unknowns on the periodic sides, u_i = p_i u_root. With A = K - sigma M of the cell before the reduction
// (real), I the unknowns with no partner and F those on the sides, A_II is factored once, in real numbers, and
//   Sigma = A_FF - A_FI A_II^-1 A_IF   (dense, real, the same for every wavevector)
// is formed once. Each wavevector then needs the small dense S = P^H Sigma P, and a solve is
//   y = A_II^-1 b_I,  S x_R = b_R - P^H A_FI y,  x_I = y - A_II^-1 A_IF P x_R.
// The result is the solution of the same reduced system, without the factor of a real matrix of twice the size.

import { FRESH } from '@amp/spec/fresh';
import { SparseCholesky } from '@amp/core/la/sparse';
import type { Csr } from './scalar.ts';
import type { BlochReduction, CVec } from './bloch.ts';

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
    const face = new Int32Array(N).fill(-1), fr: number[] = [], fn: number[] = [];
    for (let i = 0; i < N; i++) { const r = red.red[i]!; if (r >= 0 && count[r]! > 1) { face[i] = fr.length; fr.push(at[r]!); fn.push(Math.floor(i / red.nComp)); } }
    this.faceRed = Int32Array.from(fr); this.faceNode = Int32Array.from(fn);
    const nI = inner.length, nF = this.nF = fr.length;
    // inner block and its coupling to the sides
    const ptr = new Int32Array(nI + 1), pf = new Int32Array(nI + 1);
    for (let i = 0; i < nI; i++) {
      const u = red.at[inner[i]!]!;
      let a = 0, b = 0;
      for (let q = full.rowptr[u]!; q < full.rowptr[u + 1]!; q++) { const c = full.colidx[q]!; if (red.red[c]! < 0) continue; if (face[c]! >= 0) b++; else a++; }
      ptr[i + 1] = ptr[i]! + a; pf[i + 1] = pf[i]! + b;
    }
    const col = new Int32Array(ptr[nI]!), val = new Float64Array(ptr[nI]!), cf = new Int32Array(pf[nI]!), vf = new Float64Array(pf[nI]!), sig = new Float64Array(nF * nF);
    for (let i = 0; i < nI; i++) {
      const u = red.at[inner[i]!]!;
      let a = ptr[i]!, b = pf[i]!;
      for (let q = full.rowptr[u]!; q < full.rowptr[u + 1]!; q++) { const c = full.colidx[q]!, r = red.red[c]!; if (r < 0) continue; if (face[c]! >= 0) { cf[b] = face[c]!; vf[b++] = A[q]!; } else { col[a] = at[r]!; val[a++] = A[q]!; } }
    }
    for (let u = 0; u < N; u++) { const f = face[u]!; if (f < 0) continue; for (let q = full.rowptr[u]!; q < full.rowptr[u + 1]!; q++) { const g = face[full.colidx[q]!]!; if (g >= 0) sig[f * nF + g]! += A[q]!; } }
    this.IF = { ptr: pf, col: cf, val: vf };
    this.chol = new SparseCholesky({ ...FRESH, n: nI, rowptr: ptr, colidx: col, nnz: col.length });
    if (!this.chol.factor(val)) throw new Error('periodic cell: the shifted matrix is not positive definite');
    this.nnzL = Number(this.chol.nnzL);
    // columns of A_IF
    const byCol: Array<Array<[number, number]>> = Array.from({ length: nF }, () => []);
    for (let i = 0; i < nI; i++) for (let q = pf[i]!; q < pf[i + 1]!; q++) byCol[cf[q]!]!.push([i, vf[q]!]);
    const step = 8;
    for (let f0 = 0; f0 < nF; f0 += step) {
      const list = Array.from({ length: Math.min(step, nF - f0) }, (_, j) => f0 + j).filter((f) => byCol[f]!.length);
      if (!list.length) continue;
      const xs = this.chol.solveMany(list.map((f) => { const b = new Float64Array(nI); for (const [i, v] of byCol[f]!) b[i] = v; return b; }));
      list.forEach((f, j) => { const x = xs[j]!; for (let g = 0; g < nF; g++) { let s = 0; for (const [i, v] of byCol[g]!) s += v * x[i]!; sig[g * nF + f]! -= s; } });
    }
    for (let f = 0; f < nF; f++) for (let g = 0; g < f; g++) { const s = 0.5 * (sig[f * nF + g]! + sig[g * nF + f]!); sig[f * nF + g] = s; sig[g * nF + f] = s; }
    this.sigma = sig;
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
