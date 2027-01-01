// SPDX-License-Identifier: GPL-3.0-or-later
// Two-level preconditioner of the driven 3D waves with elements of order 2, for meshes whose direct factor does not fit:
// a direct solve on the unknowns of order 1 (exact Galerkin block, the basis is hierarchical) between symmetric
// Gauss-Seidel sweeps on all unknowns and on their gradients (R. Hiptmair, SIAM J. Numer. Anal. 36, 204 (1998); structure as
// in @amp/core la/pmg.mjs). Unlike there, any further unknowns can join the direct block: inside a matched layer and
// in very flat cells the sweeps hardly reduce the error, so all unknowns there do. The modal port terms V K V^T are in the operator, not
// in the preconditioner.
// Each part of the preconditioner hands on what is left of the right side, r = b - A z, instead of computing it anew from z.
// With A = L + D + U and the last sweep d = (D + U)^-1 r the product with the matrix is then known without another pass:
// A (z + d) = b - r + (r + L d) = b + L d (S. C. Eisenstat, SIAM J. Sci. Stat. Comput. 2, 1 (1981)).

import { analyze } from '@amp/core/la/sparse';
import { makeFactor } from '@amp/core/la/ldlt-select';
import { getPrecision } from '@amp/core/la/precision';
import { arenaBytes, complexArena, type ComplexArena } from '@amp/core/la/wasm/csr-complex';
import type { Basis } from '@amp/core/la/gmres-complex';
import type { Csr } from '../common/scalar.ts';
import type { Base } from './iterate.ts';

/** Sparse matrix with real entries, by rows. */
interface Rows { ptr: Int32Array; col: Int32Array; val: Float64Array }

export interface TwoLevelInput {
  pat: Csr;
  /** unknowns of the direct block, in increasing order */
  coarse: Int32Array;
  /** gradient of each scalar function as rows [unknown -> (function, factor)], and the number of functions */
  grad: Rows; nGrad: number;
}

const diagonal = (p: Csr): Int32Array => Int32Array.from({ length: p.n }, (_, i) => { for (let q = p.rowptr[i]!; q < p.rowptr[i + 1]!; q++) if (p.colidx[q] === i) return q; throw new Error('emw: a row without a diagonal entry'); });

export function multiply(p: Csr, re: Float64Array, im: Float64Array, xr: Float64Array, xi: Float64Array, yr: Float64Array, yi: Float64Array): void {
  const { rowptr, colidx } = p;
  for (let i = 0; i < p.n; i++) { let sr = 0, si = 0; for (let q = rowptr[i]!, e = rowptr[i + 1]!; q < e; q++) { const j = colidx[q]!, a = re[q]!, b = im[q]!; sr += a * xr[j]! - b * xi[j]!; si += a * xi[j]! + b * xr[j]!; } yr[i] = sr; yi[i] = si; }
}

/** A matrix in the arena, with what a sweep needs: places of the diagonal and 1 / diagonal (re, im in turn). */
interface Held { ptr: Int32Array; col: Int32Array; diag: Int32Array; re: Float64Array; im: Float64Array; inv: Float64Array }
const heldBytes = (n: number, nnz: number): number => arenaBytes(n + 1, 4) + arenaBytes(nnz, 4) + arenaBytes(n, 4) + 2 * arenaBytes(nnz, 8) + arenaBytes(2 * n, 8);
function hold(a: ComplexArena, p: Csr): Held {
  const h = { ptr: a.i32(p.n + 1), col: a.i32(p.nnz), diag: a.i32(p.n), re: a.f64(p.nnz), im: a.f64(p.nnz), inv: a.f64(2 * p.n) };
  h.ptr.set(p.rowptr.subarray(0, p.n + 1)); h.col.set(p.colidx.subarray(0, p.nnz)); h.diag.set(diagonal(p));
  return h;
}
function invert({ diag, re, im, inv }: Held): void {
  for (let i = 0; i < diag.length; i++) { const a = re[diag[i]!]!, b = im[diag[i]!]!, d = a * a + b * b; inv[2 * i] = a / d; inv[2 * i + 1] = -b / d; }
}
const at = (v: { byteOffset: number }): number => v.byteOffset;

export class TwoLevel implements Base {
  readonly sym: ReturnType<typeof analyze>;
  /** entries of the matrix by the places of `pat`: to be filled before `take` and `renew` */
  readonly re: Float64Array; readonly im: Float64Array;
  /** answer of the order-1 block, kept: new ones in every step fill the page until garbage is collected */
  private out: { re: Float64Array; im: Float64Array };
  /** with a 32 bit factor: answers of the order-1 block in the steps of a round of GMRES (re, im in turn) */
  private answers: Float32Array[] = [];
  private cr: Float64Array; private ci: Float64Array;
  private o: TwoLevelInput; private fac: ReturnType<typeof makeFactor> | null = null;
  private gt: Rows; private ex: ComplexArena['ex']; private A: Held; private G: Held;
  /** rows of the order-1 block, and rows with a part in a gradient */
  private coarse: Int32Array; private edges: Int32Array;
  private b: Float64Array; private z: Float64Array; private r: Float64Array; private d: Float64Array; private x: Float64Array; private gb: Float64Array; private gx: Float64Array;
  /** the study asks for 64 bit: the factor is kept and GMRES works in it */
  readonly double = getPrecision() === 'double';
  /** `kind` 'js': the same arithmetic without WebAssembly, for tests */
  constructor(o: TwoLevelInput, kind: 'wasm' | 'js' = 'wasm') {
    this.o = o;
    const { pat, coarse, grad: G, nGrad: na } = o, n = pat.n, nc = coarse.length, to = new Int32Array(n).fill(-1);
    coarse.forEach((v, i) => { to[v] = i; });
    const rowptr = new Int32Array(nc + 1); let nnz = 0;
    for (let i = 0; i < nc; i++) { for (let q = pat.rowptr[coarse[i]!]!; q < pat.rowptr[coarse[i]! + 1]!; q++) if (to[pat.colidx[q]!]! >= 0) nnz++; rowptr[i + 1] = nnz; }
    const colidx = new Int32Array(nnz), src = new Int32Array(nnz); nnz = 0;
    for (let i = 0; i < nc; i++) for (let q = pat.rowptr[coarse[i]!]!; q < pat.rowptr[coarse[i]! + 1]!; q++) { const c = to[pat.colidx[q]!]!; if (c >= 0) { colidx[nnz] = c; src[nnz++] = q; } }
    const cpat = { n: nc, rowptr, colidx, nnz } as Csr;
    this.sym = analyze(cpat, { ordering: 'graph' });
    // the factorisation reads the entries of the block from the matrix of all unknowns, without a copy
    const from = this.sym.lowerSrc; for (let q = 0; q < from.length; q++) from[q] = src[from[q]!]!;
    // transpose of the gradient, pattern of G^T A G
    const ptr = new Int32Array(na + 1); for (const c of G.col) ptr[c + 1]!++; for (let i = 0; i < na; i++) ptr[i + 1]! += ptr[i]!;
    const next = ptr.slice(0, na), col = new Int32Array(G.col.length), val = new Float64Array(G.col.length);
    for (let i = 0; i < n; i++) for (let p = G.ptr[i]!; p < G.ptr[i + 1]!; p++) { const k = next[G.col[p]!]!++; col[k] = i; val[k] = G.val[p]!; }
    this.gt = { ptr, col, val };
    const arow = new Int32Array(na + 1), acol: number[] = [], mark = new Int32Array(na).fill(-1);
    for (let i = 0; i < na; i++) {
      const row: number[] = [];
      for (let p = ptr[i]!; p < ptr[i + 1]!; p++) for (let q = pat.rowptr[col[p]!]!; q < pat.rowptr[col[p]! + 1]!; q++) { const j = pat.colidx[q]!; for (let t = G.ptr[j]!; t < G.ptr[j + 1]!; t++) { const c = G.col[t]!; if (mark[c] !== i) { mark[c] = i; row.push(c); } } }
      row.sort((a, b) => a - b); for (const c of row) acol.push(c); arow[i + 1] = acol.length;
    }
    let ne = 0; for (let i = 0; i < n; i++) if (G.ptr[i + 1]! > G.ptr[i]!) ne++;
    const a = complexArena(heldBytes(n, pat.nnz) + heldBytes(na, acol.length) + 5 * arenaBytes(2 * n, 8) + 2 * arenaBytes(2 * na, 8) + arenaBytes(nc, 4) + arenaBytes(ne, 4), kind);
    this.ex = a.ex;
    this.A = hold(a, pat); this.G = hold(a, { n: na, rowptr: arow, colidx: Int32Array.from(acol), nnz: acol.length } as Csr);
    this.re = this.A.re; this.im = this.A.im;
    // one copy of the pattern: that of the arena
    Object.assign(pat, { rowptr: this.A.ptr, colidx: this.A.col });
    this.coarse = a.i32(nc); this.coarse.set(coarse);
    this.edges = a.i32(ne); ne = 0; for (let i = 0; i < n; i++) if (G.ptr[i + 1]! > G.ptr[i]!) this.edges[ne++] = i;
    [this.b, this.z, this.r, this.d, this.x] = [0, 1, 2, 3, 4].map(() => a.f64(2 * n)) as [Float64Array, Float64Array, Float64Array, Float64Array, Float64Array];
    this.gb = a.f64(2 * na); this.gx = a.f64(2 * na);
    this.cr = new Float64Array(nc); this.ci = new Float64Array(nc); this.out = { re: new Float64Array(nc), im: new Float64Array(nc) };
  }
  /** The factor of the order-1 block of the matrix in `re`, `im`. */
  renew(): void {
    // unless the study asks for 64 bit: single precision halves the largest array of the page; GMRES takes the steps of 64 bit as long as it gets the answers as they were (`combine`). The result is checked against the matrix in double
    this.fac ??= makeFactor('wasm', this.sym, { single: !this.double, keepWork: true, ...(this.double ? { precision: 'double' as const } : {}) });
    if (!this.fac.factor(this.re, this.im).ok) throw new Error('emw: the factorisation of the order-1 block failed; change the frequency slightly');
  }
  /** The sweeps follow the matrix in `re`, `im`. */
  take(): void {
    const { re, im, gt, G: H } = this, { pat, grad: G } = this.o, na = this.o.nGrad;
    const r = new Float64Array(na), s = new Float64Array(na);
    for (let i = 0; i < na; i++) {
      for (let p = gt.ptr[i]!; p < gt.ptr[i + 1]!; p++) { const g = gt.val[p]!; for (let q = pat.rowptr[gt.col[p]!]!; q < pat.rowptr[gt.col[p]! + 1]!; q++) { const j = pat.colidx[q]!; for (let t = G.ptr[j]!; t < G.ptr[j + 1]!; t++) { const v = g * G.val[t]!; r[G.col[t]!]! += v * re[q]!; s[G.col[t]!]! += v * im[q]!; } } }
      for (let q = H.ptr[i]!; q < H.ptr[i + 1]!; q++) { const j = H.col[q]!; H.re[q] = r[j]!; H.im[q] = s[j]!; r[j] = 0; s[j] = 0; }
    }
    invert(this.A); invert(H);
  }
  /** One sweep over the gradients: z and r go along. */
  private gradients(forward: boolean): void {
    const { gt, gb, gx, x, z, r, edges, A, G: H } = this, G = this.o.grad, na = this.o.nGrad;
    for (let i = 0; i < na; i++) { let a = 0, b = 0; for (let p = gt.ptr[i]!; p < gt.ptr[i + 1]!; p++) { const v = gt.val[p]!, j = 2 * gt.col[p]!; a += v * r[j]!; b += v * r[j + 1]!; } gb[2 * i] = a; gb[2 * i + 1] = b; }
    this.ex[forward ? 'fwd' : 'bwd'](at(H.ptr), at(H.col), at(H.diag), at(H.re), at(H.im), at(H.inv), at(gb), at(gx), na);
    for (let k = 0; k < edges.length; k++) { const i = edges[k]!; let a = 0, b = 0; for (let p = G.ptr[i]!; p < G.ptr[i + 1]!; p++) { const v = G.val[p]!, j = 2 * G.col[p]!; a += v * gx[j]!; b += v * gx[j + 1]!; } x[2 * i] = a; x[2 * i + 1] = b; z[2 * i]! += a; z[2 * i + 1]! += b; }
    this.ex.less(at(A.ptr), at(A.col), at(A.re), at(A.im), at(x), at(r), at(edges), edges.length);
  }
  /** memory of the matrices and work vectors, bytes */
  get bytes(): number { return this.re.buffer.byteLength; }
  /** vectors of the last solve; from `own` on they are not lent, and serve the next solve too: new ones every time fill the page until garbage is collected */
  private vectors: { Vr: Basis[]; Vi: Basis[]; own: number } | null = null;
  /** `count` pairs of vectors (re, im), in 32 bit or as `double` says, in the arrays that only the factorisation uses, as many as fit, then those the last solve had to make; valid until the next `renew`. */
  spare(count: number): { Vr: Basis[]; Vi: Basis[] } {
    const n = this.o.pat.n, v: Basis[] = [], Kind = this.double ? Float64Array : Float32Array, size = Kind.BYTES_PER_ELEMENT;
    for (const a of this.fac!.idle()) for (let p = 0; size * (p + n) <= a.byteLength && v.length < 2 * count; p += n) v.push(new Kind(a.buffer as ArrayBuffer, a.byteOffset + size * p, n));
    const m = v.length >> 1;
    const w = { Vr: v.slice(0, m), Vi: v.slice(m, 2 * m), own: m }, o = this.vectors;
    if (o) { w.Vr.push(...o.Vr.slice(o.own, o.own + count - m)); w.Vi.push(...o.Vi.slice(o.own, o.own + count - m)); }
    return this.vectors = w;
  }
  /** Answer of the order-1 block to cr, ci in `out`. A 32 bit factor is not the same linear operation every time; its answer to step j is kept, and is exact in 32 bit from then on. */
  private answer(j: number): void {
    const { out, cr, ci, answers } = this, { re, im } = out, fac = this.fac!;
    fac.solve(cr, ci, out);
    if (j < 0 || !(fac as { single?: unknown }).single) return;
    const a = answers[j] ??= new Float32Array(2 * re.length);
    for (let i = 0; i < re.length; i++) { a[2 * i] = re[i]!; a[2 * i + 1] = im[i]!; re[i] = a[2 * i]!; im[i] = a[2 * i + 1]!; }
  }
  /** Sum of y_j times the answer in step j: with it the other parts of the preconditioner, which are linear, give the sum of the steps. */
  private sum(y: Float64Array, m: number): void {
    const { re, im } = this.out; re.fill(0); im.fill(0);
    for (let j = 0; j < m; j++) { const a = this.answers[j]!, p = y[2 * j]!, q = y[2 * j + 1]!; for (let i = 0; i < re.length; i++) { const u = a[2 * i]!, v = a[2 * i + 1]!; re[i]! += p * u - q * v; im[i]! += p * v + q * u; } }
  }
  /** this.z = M^-1 b, and the last sweep in this.d; `order1` leaves the answer of the order-1 block in `out` */
  private run(br: Basis, bi: Basis, order1: () => void): void {
    const { A, b, z, r, d, x, coarse, cr, ci, out, ex } = this, n = br.length, nc = coarse.length, M = [at(A.ptr), at(A.col), at(A.diag), at(A.re), at(A.im)] as const;
    for (let i = 0; i < n; i++) { b[2 * i] = br[i]!; b[2 * i + 1] = bi[i]!; }
    ex.fwd(...M, at(A.inv), at(b), at(z), n); ex.upper(...M, at(z), at(r), n);
    this.gradients(true);
    for (let i = 0; i < nc; i++) { const v = 2 * coarse[i]!; cr[i] = r[v]!; ci[i] = r[v + 1]!; }
    order1();
    for (let i = 0; i < nc; i++) { const v = 2 * coarse[i]!, p = out.re[i]!, q = out.im[i]!; x[v] = p; x[v + 1] = q; z[v]! += p; z[v + 1]! += q; }
    ex.less(M[0], M[1], M[3], M[4], at(x), at(r), at(coarse), nc);
    this.gradients(false);
    ex.bwd(...M, at(A.inv), at(r), at(d), n);
    for (let i = 0; i < 2 * n; i++) z[i]! += d[i]!;
  }
  /** z = M^-1 b */
  apply(br: Float64Array, bi: Float64Array, zr: Float64Array, zi: Float64Array): void {
    this.run(br, bi, () => this.answer(-1)); this.give(zr, zi);
  }
  private give(zr: Float64Array, zi: Float64Array): void { const { z } = this; for (let i = 0; i < zr.length; i++) { zr[i] = z[2 * i]!; zi[i] = z[2 * i + 1]!; } }
  /** z = sum of y_j M^-1 v_j of the first m steps, u the sum of y_j v_j */
  combine(y: Float64Array, m: number, ur: Float64Array, ui: Float64Array, zr: Float64Array, zi: Float64Array): void {
    this.run(ur, ui, () => { if ((this.fac as { single?: unknown }).single) this.sum(y, m); else this.answer(-1); }); this.give(zr, zi);
  }
  /** w = A M^-1 b in step j of a round; M^-1 b itself stays in `last` (re, im in turn) until the next call */
  step(br: Basis, bi: Basis, wr: Float64Array, wi: Float64Array, j = -1): void {
    this.run(br, bi, () => this.answer(j)); const { A, b, d } = this;
    this.ex.lower(at(A.ptr), at(A.col), at(A.diag), at(A.re), at(A.im), at(d), at(b), br.length);
    for (let i = 0; i < br.length; i++) { wr[i] = b[2 * i]!; wi[i] = b[2 * i + 1]!; }
  }
  get last(): Float64Array { return this.z; }
  multiply(xr: Float64Array, xi: Float64Array, yr: Float64Array, yi: Float64Array): void {
    const { A, x, r } = this, n = xr.length;
    for (let i = 0; i < n; i++) { x[2 * i] = xr[i]!; x[2 * i + 1] = xi[i]!; }
    this.ex.mul(at(A.ptr), at(A.col), at(A.diag), at(A.re), at(A.im), at(x), at(r), n);
    for (let i = 0; i < n; i++) { yr[i] = r[2 * i]!; yi[i] = r[2 * i + 1]!; }
  }
}
