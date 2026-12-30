// SPDX-License-Identifier: GPL-3.0-or-later
// Two-level preconditioner of the driven 3D waves with elements of order 2, for meshes whose direct factor does not fit:
// a direct solve on the unknowns of order 1 (exact Galerkin block, the basis is hierarchical) between symmetric
// Gauss-Seidel sweeps on all unknowns and on their gradients (R. Hiptmair, SIAM J. Numer. Anal. 36, 204 (1998); structure as
// in @amp/core la/pmg.mjs). Unlike there, any further unknowns can join the direct block: inside a matched layer and
// in very flat cells the sweeps hardly reduce the error, so all unknowns there do. The modal port terms V K V^T are in the operator, not
// in the preconditioner.

import { analyze } from '@amp/core/la/sparse';
import { makeFactor } from '@amp/core/la/ldlt-select';
import type { Csr } from '../common/scalar.ts';

/** Sparse matrix with real entries, by rows. */
interface Rows { ptr: Int32Array; col: Int32Array; val: Float64Array }

export interface TwoLevelInput {
  pat: Csr;
  /** unknowns of the direct block, in increasing order */
  coarse: Int32Array;
  /** elimination order (new -> old) of the direct block */
  order: (pat: Csr) => Int32Array;
  /** gradient of each scalar function as rows [unknown -> (function, factor)], and the number of functions */
  grad: Rows; nGrad: number;
}

const diagonal = (p: Csr): Int32Array => Int32Array.from({ length: p.n }, (_, i) => { for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) if (p.colidx[q] === i) return q; throw new Error('emw: a row without a diagonal entry'); });

/** One Gauss-Seidel sweep on A y = b, in place; dir 1 forward, -1 backward. */
function sweep(p: Csr, re: Float64Array, im: Float64Array, diag: Int32Array, br: Float64Array, bi: Float64Array, yr: Float64Array, yi: Float64Array, dir: 1 | -1): void {
  const { rowptr, colidx, n } = p;
  for (let k = 0; k < n; k++) {
    const i = dir > 0 ? k : n - 1 - k, dq = diag[i]!;
    let sr = br[i]!, si = bi[i]!;
    for (let q = rowptr[i]!, e = rowptr[i + 1]!; q < e; q++) { const j = colidx[q]!, a = re[q]!, b = im[q]!, x = yr[j]!, y = yi[j]!; sr -= a * x - b * y; si -= a * y + b * x; }
    const a = re[dq]!, b = im[dq]!, d = a * a + b * b;
    yr[i]! += (sr * a + si * b) / d; yi[i]! += (si * a - sr * b) / d;
  }
}
export function multiply(p: Csr, re: Float64Array, im: Float64Array, xr: Float64Array, xi: Float64Array, yr: Float64Array, yi: Float64Array): void {
  const { rowptr, colidx } = p;
  for (let i = 0; i < p.n; i++) { let sr = 0, si = 0; for (let q = rowptr[i]!, e = rowptr[i + 1]!; q < e; q++) { const j = colidx[q]!, a = re[q]!, b = im[q]!; sr += a * xr[j]! - b * xi[j]!; si += a * xi[j]! + b * xr[j]!; } yr[i] = sr; yi[i] = si; }
}

export class TwoLevel {
  readonly sym: ReturnType<typeof analyze>;
  /** answer of the order-1 block, kept: new ones in every step fill the page until garbage is collected */
  private out: { re: Float64Array; im: Float64Array } | null = null;
  private o: TwoLevelInput; private fac: ReturnType<typeof makeFactor> | null = null;
  private gt: Rows; private apat: Csr; private are: Float64Array; private aim: Float64Array; private fdiag: Int32Array; private adiag: Int32Array;
  private re!: Float64Array; private im!: Float64Array; private w: Float64Array[];
  constructor(o: TwoLevelInput) {
    this.o = o;
    const { pat, coarse, grad: G, nGrad: na } = o, n = pat.n, nc = coarse.length, to = new Int32Array(n).fill(-1);
    coarse.forEach((v, i) => { to[v] = i; });
    const rowptr = new Int32Array(nc + 1); let nnz = 0;
    for (let i = 0; i < nc; i++) { for (let q = pat.rowptr[coarse[i]!]!; q < pat.rowptr[coarse[i]! + 1]!; q++) if (to[pat.colidx[q]!]! >= 0) nnz++; rowptr[i + 1] = nnz; }
    const colidx = new Int32Array(nnz), src = new Int32Array(nnz); nnz = 0;
    for (let i = 0; i < nc; i++) for (let q = pat.rowptr[coarse[i]!]!; q < pat.rowptr[coarse[i]! + 1]!; q++) { const c = to[pat.colidx[q]!]!; if (c >= 0) { colidx[nnz] = c; src[nnz++] = q; } }
    const cpat = { n: nc, rowptr, colidx, nnz } as Csr;
    this.sym = analyze(cpat, { perm: o.order(cpat) });
    // the factorisation reads the entries of the block from the matrix of all unknowns, without a copy
    const from = this.sym.lowerSrc; for (let q = 0; q < from.length; q++) from[q] = src[from[q]!]!;
    // transpose of the gradient, pattern of G^T A G
    const ptr = new Int32Array(na + 1); for (const c of G.col) ptr[c + 1]!++; for (let i = 0; i < na; i++) ptr[i + 1]! += ptr[i]!;
    const at = ptr.slice(0, na), col = new Int32Array(G.col.length), val = new Float64Array(G.col.length);
    for (let i = 0; i < n; i++) for (let p = G.ptr[i]!; p < G.ptr[i + 1]!; p++) { const k = at[G.col[p]!]!++; col[k] = i; val[k] = G.val[p]!; }
    this.gt = { ptr, col, val };
    const arow = new Int32Array(na + 1), acol: number[] = [], mark = new Int32Array(na).fill(-1);
    for (let i = 0; i < na; i++) {
      const row: number[] = [];
      for (let p = ptr[i]!; p < ptr[i + 1]!; p++) for (let q = pat.rowptr[col[p]!]!; q < pat.rowptr[col[p]! + 1]!; q++) { const j = pat.colidx[q]!; for (let t = G.ptr[j]!; t < G.ptr[j + 1]!; t++) { const c = G.col[t]!; if (mark[c] !== i) { mark[c] = i; row.push(c); } } }
      row.sort((a, b) => a - b); for (const c of row) acol.push(c); arow[i + 1] = acol.length;
    }
    this.apat = { n: na, rowptr: arow, colidx: Int32Array.from(acol), nnz: acol.length } as Csr;
    this.are = new Float64Array(acol.length); this.aim = new Float64Array(acol.length);
    this.fdiag = diagonal(pat); this.adiag = diagonal(this.apat);
    this.w = [n, n, na, na, na, na, nc, nc].map((m) => new Float64Array(m));
  }
  factor(re: Float64Array, im: Float64Array): void {
    this.re = re; this.im = im;
    const { apat, are, aim, gt } = this, { pat, grad: G } = this.o;
    // single precision halves the largest array of the page and leaves the steps of GMRES as they are; the answer is checked against the matrix in double
    this.fac ??= makeFactor('wasm', this.sym, { single: true, keepWork: true });
    if (!this.fac.factor(re, im).ok) throw new Error('emw: the factorisation of the order-1 block failed; change the frequency slightly');
    const r = new Float64Array(apat.n), s = new Float64Array(apat.n);
    for (let i = 0; i < apat.n; i++) {
      for (let p = gt.ptr[i]!; p < gt.ptr[i + 1]!; p++) { const g = gt.val[p]!; for (let q = pat.rowptr[gt.col[p]!]!; q < pat.rowptr[gt.col[p]! + 1]!; q++) { const j = pat.colidx[q]!; for (let t = G.ptr[j]!; t < G.ptr[j + 1]!; t++) { const v = g * G.val[t]!; r[G.col[t]!]! += v * re[q]!; s[G.col[t]!]! += v * im[q]!; } } }
      for (let q = apat.rowptr[i]!; q < apat.rowptr[i + 1]!; q++) { const j = apat.colidx[q]!; are[q] = r[j]!; aim[q] = s[j]!; r[j] = 0; s[j] = 0; }
    }
  }
  private residual(br: Float64Array, bi: Float64Array, zr: Float64Array, zi: Float64Array): void {
    const [rr, ri] = this.w as [Float64Array, Float64Array]; multiply(this.o.pat, this.re, this.im, zr, zi, rr, ri);
    for (let i = 0; i < rr.length; i++) { rr[i] = br[i]! - rr[i]!; ri[i] = bi[i]! - ri[i]!; }
  }
  private gradients(br: Float64Array, bi: Float64Array, zr: Float64Array, zi: Float64Array, dir: 1 | -1): void {
    this.residual(br, bi, zr, zi);
    const [rr, ri, xr, xi, yr, yi] = this.w as Float64Array[], { gt } = this, G = this.o.grad;
    for (let i = 0; i < xr!.length; i++) { let a = 0, b = 0; for (let p = gt.ptr[i]!; p < gt.ptr[i + 1]!; p++) { a += gt.val[p]! * rr![gt.col[p]!]!; b += gt.val[p]! * ri![gt.col[p]!]!; } xr![i] = a; xi![i] = b; }
    yr!.fill(0); yi!.fill(0);
    sweep(this.apat, this.are, this.aim, this.adiag, xr!, xi!, yr!, yi!, dir);
    for (let i = 0; i < zr.length; i++) for (let p = G.ptr[i]!; p < G.ptr[i + 1]!; p++) { zr[i]! += G.val[p]! * yr![G.col[p]!]!; zi[i]! += G.val[p]! * yi![G.col[p]!]!; }
  }
  /** `count` pairs of vectors (re, im) in the arrays that only the factorisation uses, as many as fit; valid until the next `factor`. */
  spare(count: number): { Vr: Float64Array[]; Vi: Float64Array[] } {
    const n = this.o.pat.n, v: Float64Array[] = [];
    for (const a of this.fac!.idle()) for (let p = 0; p + n <= a.length && v.length < 2 * count; p += n) v.push(a.subarray(p, p + n));
    const m = v.length >> 1;
    return { Vr: v.slice(0, m), Vi: v.slice(m, 2 * m) };
  }
  /** z = M^-1 b */
  apply(br: Float64Array, bi: Float64Array, zr: Float64Array, zi: Float64Array): void {
    const { pat, coarse } = this.o, [rr, ri, , , , , cr, ci] = this.w as Float64Array[];
    zr.fill(0); zi.fill(0);
    sweep(pat, this.re, this.im, this.fdiag, br, bi, zr, zi, 1);
    this.gradients(br, bi, zr, zi, 1);
    this.residual(br, bi, zr, zi);
    coarse.forEach((v, i) => { cr![i] = rr![v]!; ci![i] = ri![v]!; });
    const e = this.fac!.solve(cr!, ci!, (this.out ??= { re: new Float64Array(coarse.length), im: new Float64Array(coarse.length) })) as { re: Float64Array; im: Float64Array };
    coarse.forEach((v, i) => { zr[v]! += e.re[i]!; zi[v]! += e.im[i]!; });
    this.gradients(br, bi, zr, zi, -1);
    sweep(pat, this.re, this.im, this.fdiag, br, bi, zr, zi, -1);
  }
  multiply(xr: Float64Array, xi: Float64Array, yr: Float64Array, yi: Float64Array): void { multiply(this.o.pat, this.re, this.im, xr, xi, yr, yi); }
}
