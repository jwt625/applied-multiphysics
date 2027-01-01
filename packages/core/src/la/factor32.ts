// SPDX-License-Identifier: GPL-3.0-or-later
// Multifrontal LDL^T in 32 bit, real or complex-symmetric, on the symbolic analysis of ./sparse.mjs, and the matrix it
// belongs to in 64 bit. Such a factor only preconditions: results come from ./solver32.ts, which corrects them.
//
// Scaling: A is replaced by S A S with S a diagonal of powers of two, so the 64 bit values stay exact and lie near 1
// whatever the units are (32 bit ends at 1e38 and 1e-38). Both classes work in the order of the factor and with scaled
// vectors: unknowns S^-1 x, right-hand sides S b.
import type { SymbolicAnalysis } from './types.d.mts';
import { frontKernels, NB, type FrontKernels } from './wasm/front32.ts';
import { solveKernels, type Layout, type SolveKernels } from './wasm/solve32.ts';

/** Lower half of S A S in the order of the factor, 64 bit. */
export class ScaledMatrix {
  readonly sym: SymbolicAnalysis;
  readonly n: number;
  /** scale per unknown, in the order of the factor */
  readonly s: Float64Array;
  re: Float64Array;
  im: Float64Array | null;
  /** unknowns without any entry; their diagonal is set to 1 */
  readonly empty: number[] = [];
  /** false when a value is not a finite number */
  readonly finite: boolean;
  constructor(sym: SymbolicAnalysis, re: Float64Array, im: Float64Array | null) {
    const { n, lowerP, lowerI, lowerSrc } = sym, nz = lowerP[n]!, diag = new Int32Array(n).fill(-1);
    this.sym = sym; this.n = n;
    const a = (p: number): number => { const q = lowerSrc[p]!, x = Math.abs(re[q]!); return im ? Math.max(x, Math.abs(im[q]!)) : x; };
    // the diagonal gives the start, then sweeps towards rows with largest entry 1 (Ruiz 2001); each halves the distance
    const e = new Float64Array(n), top = new Float64Array(n);
    let ok = true;
    for (let j = 0; j < n; j++) for (let p = lowerP[j]!; p < lowerP[j + 1]!; p++) { const v = a(p), i = lowerI[p]!; if (!Number.isFinite(v)) ok = false; if (i === j) { diag[j] = p; e[j] = v > 0 ? -Math.log2(v) / 2 : 0; } if (v > top[j]!) top[j] = v; if (v > top[i]!) top[i] = v; }
    this.finite = ok;
    for (let j = 0; j < n; j++) { if (top[j] === 0) this.empty.push(j); else if (diag[j]! < 0 || a(diag[j]!) === 0) e[j] = -Math.log2(top[j]!) / 2; }
    for (let k = 0; k < 12; k++) {
      top.fill(-Infinity);
      for (let j = 0; j < n; j++) for (let p = lowerP[j]!; p < lowerP[j + 1]!; p++) { const v = a(p); if (v === 0) continue; const i = lowerI[p]!, g = Math.log2(v) + e[i]! + e[j]!; if (g > top[j]!) top[j] = g; if (g > top[i]!) top[i] = g; }
      let worst = 0;
      for (let j = 0; j < n; j++) if (top[j] !== -Infinity) { worst = Math.max(worst, Math.abs(top[j]!)); e[j]! -= top[j]! / 2; }
      if (worst < 2) break;
    }
    const s = this.s = new Float64Array(n);
    for (let j = 0; j < n; j++) s[j] = 2 ** Math.round(e[j]!);
    this.re = new Float64Array(nz); this.im = im ? new Float64Array(nz) : null;
    for (let j = 0; j < n; j++) for (let p = lowerP[j]!; p < lowerP[j + 1]!; p++) { const f = s[j]! * s[lowerI[p]!]!, q = lowerSrc[p]!; this.re[p] = re[q]! * f; if (im) this.im![p] = im[q]! * f; }
    for (const j of this.empty) if (diag[j]! >= 0) this.re[diag[j]!] = 1;
  }
  /** y = S A S x; complex vectors hold all real parts, then all imaginary parts. */
  multiply(x: Float64Array, y: Float64Array): void {
    const { n, re, im } = this, { lowerP, lowerI } = this.sym;
    y.fill(0);
    if (!im) {
      for (let j = 0; j < n; j++) {
        const xj = x[j]!;
        let t = 0, p = lowerP[j]!;
        for (const e = lowerP[j + 1]!; p < e; p++) { const i = lowerI[p]!, a = re[p]!; if (i === j) t += a * xj; else { t += a * x[i]!; y[i] = y[i]! + a * xj; } }
        y[j] = y[j]! + t;
      }
      return;
    }
    for (let j = 0; j < n; j++) {
      const xr = x[j]!, xi = x[n + j]!;
      let t = 0, u = 0, p = lowerP[j]!;
      for (const e = lowerP[j + 1]!; p < e; p++) {
        const i = lowerI[p]!, a = re[p]!, b = im[p]!;
        if (i === j) { t += a * xr - b * xi; u += a * xi + b * xr; continue; }
        const vr = x[i]!, vi = x[n + i]!;
        t += a * vr - b * vi; u += a * vi + b * vr;
        y[i] = y[i]! + (a * xr - b * xi); y[n + i] = y[n + i]! + (a * xi + b * xr);
      }
      y[j] = y[j]! + t; y[n + j] = y[n + j]! + u;
    }
  }
  /** Lets the values go; the scales stay. For a factor that only preconditions. */
  drop(): void { for (const a of [this.re, this.im]) (a?.buffer as { transfer?: (n: number) => unknown } | undefined)?.transfer?.(0); this.re = new Float64Array(0); this.im = null; }
  /** The values without scale, as `factor` of the 64 bit classes reads them (lower half only). */
  values(): { re: Float64Array; im: Float64Array | null } {
    const { n, s } = this, { lowerP, lowerI, lowerSrc } = this.sym;
    let len = 0;
    for (let p = 0; p < lowerSrc.length; p++) if (lowerSrc[p]! >= len) len = lowerSrc[p]! + 1;
    len = Math.max(len, Number(this.sym.patternKey?.split(':')[1]) || 0);
    const re = new Float64Array(len), im = this.im ? new Float64Array(len) : null, none = new Set(this.empty);
    for (let j = 0; j < n; j++) for (let p = lowerP[j]!; p < lowerP[j + 1]!; p++) { const f = s[j]! * s[lowerI[p]!]!, q = lowerSrc[p]!; re[q] = none.has(j) ? 0 : this.re[p]! / f; if (im) im[q] = this.im![p]! / f; }
    return { re, im };
  }
}

/** Numbers on the packed stack of update matrices at most. */
function packedStack(sym: SymbolicAnalysis): number {
  const { nsuper, superStart, Sp, childHead, childNext } = sym, at = new Float64Array(nsuper);
  let top = 0, max = 0;
  for (let s = 0; s < nsuper; s++) {
    for (let ch = childHead[s]!; ch !== -1; ch = childNext[ch]!) top = at[ch]!;
    at[s] = top;
    const mu = Sp[s + 1]! - Sp[s]! - (superStart[s + 1]! - superStart[s]!);
    top += (mu * (mu + 1)) / 2;
    if (top > max) max = top;
  }
  return max;
}

const LIMIT = 2 ** 32 - 2 ** 16, up = (x: number, a: number): number => Math.ceil(x / a) * a;
function frontBytes(sym: SymbolicAnalysis, cx: boolean): { ld: number; W: number; A: number; map: number; stack: number; stackIm: number; total: number } {
  const c = cx ? 2 : 1, mf = sym.maxFront, ld = up(mf, 8), width = (ld + 8) * NB * 4 * c;
  const W = up(ld * (mf + 1) * 4 * c, 64), A = W + 64 + width, map = A + width, D = map + 4 * mf + 64, stack = D + 8 * (mf + 8), one = up(packedStack(sym) * 4, 64) + 64;
  return { ld, W, A, map, stack, stackIm: one, total: stack + one * c };
}
function solveBytes(sym: SymbolicAnalysis, cx: boolean): Layout & { total: number } {
  const c = cx ? 2 : 1, n = sym.n, L = 0, dinv = up(sym.Lxp[sym.nsuper]! * 4 * c, 16) + 16, y = dinv + up(4 * n * c, 16), yIm = 16 * n, t = y + yIm * c, tIm = 16 * (sym.maxFront + 4);
  const start = t + tIm * c, sp = start + 4 * (sym.nsuper + 1), si = sp + 4 * (sym.nsuper + 1), lp = si + 4 * sym.Si.length;
  return { L, dinv, y, t, start, sp, si, lp, n, nsuper: sym.nsuper, tIm, yIm, total: lp + 4 * (sym.nsuper + 1) + 64 };
}
/** Bytes of a 32 bit factor and of the work memory while it is made; `fits`: both stay below the limit of a memory. */
export function bytes32(sym: SymbolicAnalysis, cx: boolean): { factor: number; work: number; fits: boolean } {
  const factor = solveBytes(sym, cx).total, work = frontBytes(sym, cx).total;
  return { factor, work, fits: factor < LIMIT && work < LIMIT };
}

// Work memory of the last factor, kept for the next one when it is small: new memory has to be cleared by the system.
const KEEP = 2 ** 26;
const kept: Array<{ buf: ArrayBuffer; ex: FrontKernels } | null> = [null, null];
export function releaseWork32(): void { kept[0] = kept[1] = null; }

export interface Factor32Result { ok: boolean; reason?: string; nNeg: number; nPerturbed: number; /** smallest pivot by size */ minPivot: number }

export class Factor32 {
  readonly sym: SymbolicAnalysis;
  readonly cx: boolean;
  readonly n: number;
  private lay: Layout & { total: number };
  private ex: SolveKernels;
  private H: Float32Array;
  /** work memory of this factor alone, with `keepWork` */
  private work: { buf: ArrayBuffer; ex: FrontKernels } | null = null;
  private readonly keepWork: boolean;
  /** keepWork: the work memory stays with this factor, and `idle` lends it out between two factorisations. */
  constructor(sym: SymbolicAnalysis, cx: boolean, keepWork = false) {
    this.keepWork = keepWork;
    this.sym = sym; this.cx = cx; this.n = sym.n;
    const lay = this.lay = solveBytes(sym, cx), { buf, ex } = solveKernels(lay.total, cx);
    this.ex = ex; this.H = new Float32Array(buf, 0, buf.byteLength >> 2);
    const I = new Int32Array(buf, 0, buf.byteLength >> 2), U = new Uint32Array(buf, 0, buf.byteLength >> 2);
    I.set(sym.superStart, lay.start / 4); I.set(sym.Sp, lay.sp / 4); I.set(sym.Si, lay.si / 4); U.set(sym.Lxp, lay.lp / 4);
  }
  /** `positive`: every pivot has to be above the limit. `onProgress`: share of the work done, 0 to 1. */
  factor(A: ScaledMatrix, { positive = false, pivotTol = 1e-7, onProgress = null }: { positive?: boolean; pivotTol?: number; onProgress?: ((x: number) => void) | null } = {}): Factor32Result {
    const { sym, cx, lay, H: S } = this, { nsuper, superStart, Sp, Si, Lxp, lowerP, lowerI, childHead, childNext } = sym, parts = cx ? 2 : 1;
    const B = frontBytes(sym, cx), old = this.keepWork ? this.work : kept[Number(cx)];
    const K = old && old.buf.byteLength >= B.total ? old : frontKernels(B.total, cx);
    if (this.keepWork) this.work = K; else kept[Number(cx)] = B.total <= KEEP ? K : null;
    const F = new Float32Array(K.buf, 0, K.buf.byteLength >> 2), I = new Int32Array(K.buf, 0, K.buf.byteLength >> 2), { ex } = K;
    const pD = B.map + up(4 * sym.maxFront + 16, 16), pDi = pD + 4 * (sym.maxFront + 4), pTau = pDi + 4 * (sym.maxFront + 2), D = pD / 4, Di = pDi / 4, map = B.map / 4;
    F[pTau / 4] = pivotTol;
    const rel = new Int32Array(sym.n), at = new Float64Array(nsuper), fail = (reason: string, nNeg: number, nPerturbed: number): Factor32Result => ({ ok: false, reason, nNeg, nPerturbed, minPivot: 0 });
    let top = 0, nNeg = 0, nPert = 0, least = Infinity, work = 0, done = 0, told = 0;
    if (onProgress) for (let s = 0; s < nsuper; s++) work += (superStart[s + 1]! - superStart[s]!) * (Sp[s + 1]! - Sp[s]!) ** 2;
    for (let s = 0; s < nsuper; s++) {
      const f = superStart[s]!, nc = superStart[s + 1]! - f, r0 = Sp[s]!, m = Sp[s + 1]! - r0, ld = up(m, 8), im = ld * m, mu = m - nc;
      for (let r = 0; r < m; r++) rel[Si[r0 + r]!] = r;
      F.fill(0, 0, im * parts);
      for (let c = 0; c < nc; c++) for (let p = lowerP[f + c]!, e = lowerP[f + c + 1]!; p < e; p++) { const q = rel[lowerI[p]!]! + c * ld; F[q] = F[q]! + A.re[p]!; if (cx) F[im + q] = F[im + q]! + A.im![p]!; }
      for (let ch = childHead[s]!; ch !== -1; ch = childNext[ch]!) {
        const cr = Sp[ch]! + superStart[ch + 1]! - superStart[ch]!, mc = Sp[ch + 1]! - cr;
        top = at[ch]!;
        if (mc === 0) continue;
        for (let r = 0; r < mc; r++) I[map + r] = rel[Si[cr + r]!]!;
        for (let k = 0; k < parts; k++) ex.extadd(B.stack + 4 * top + k * B.stackIm, B.map, mc, 4 * im * k, ld);
      }
      ex.front(0, 4 * im, ld, m, nc, pD, pDi, pTau, B.W, B.A);
      nPert += I[B.W / 4]!;
      const d = lay.dinv / 4 + f;
      for (let c = 0; c < nc; c++) {
        const a = F[D + c]!;
        if (!cx) { if (!Number.isFinite(a)) return fail('range', nNeg, nPert); if (a < 0) nNeg++; if (Math.abs(a) < least) least = Math.abs(a); S[d + c] = 1 / a; }
        else { const b = F[Di + c]!, g = a * a + b * b; if (!Number.isFinite(g)) return fail('range', 0, nPert); if (g < least) least = g; S[d + c] = a / g; S[d + sym.n + c] = -b / g; }
      }
      if (positive && (nNeg || nPert)) return fail('pivot', nNeg, nPert);
      at[s] = top;
      const lo = Lxp[s]! * parts, len = m * nc;
      for (let k = 0; k < parts; k++) {
        if (mu) ex.push(4 * im * k, ld, m, nc, B.stack + 4 * top + k * B.stackIm);
        ex.pack(4 * im * k, ld, m, nc);
        if (len < 32) for (let q = 0; q < len; q++) S[lo + k * len + q] = F[k * im + q]!;
        else S.set(F.subarray(k * im, k * im + len), lo + k * len);
      }
      top += (mu * (mu + 1)) / 2;
      if (onProgress) { done += nc * m * m; const now = performance.now(); if (now - told > 200) { told = now; onProgress(done / work); } }
    }
    return { ok: true, nNeg, nPerturbed: nPert, minPivot: cx ? Math.sqrt(least) : least };
  }
  /** The work memory as 64 bit numbers, free until the next factorisation (with `keepWork`). */
  idle(): Float64Array[] { return this.work ? [new Float64Array(this.work.buf, 0, this.work.buf.byteLength >> 3)] : []; }
  /** z_k = M^-1 r_k in the order and scale of the factor; any number of vectors. */
  apply(r: readonly Float64Array[], z: readonly Float64Array[]): void {
    for (let k = 0; k < r.length;) { const q = r.length - k >= 2 ? 4 : 1, e = Math.min(r.length, k + q); this.sweep(r.slice(k, e), z.slice(k, e), q); k = e; }
  }
  private sweep(r: Float64Array[], z: Float64Array[], q: 1 | 4): void {
    const { lay, H, n, cx, ex } = this, parts = cx ? 2 : 1, Y = lay.y / 4, step = lay.yIm / 4, size = new Float64Array(q);
    if (r.length < q) H.fill(0, Y, Y + n * q); if (r.length < q && cx) H.fill(0, Y + step, Y + step + n * q);
    r.forEach((v, k) => {
      let a = 0; for (let i = 0; i < n * parts; i++) { const x = Math.abs(v[i]!); if (x > a) a = x; }
      size[k] = a; const g = a > 0 ? 1 / a : 0;
      for (let p = 0; p < parts; p++) for (let i = 0, o = Y + p * step + k; i < n; i++, o += q) H[o] = v[p * n + i]! * g;
    });
    const go = (f: SolveKernels['fwd1']): void => f(lay.L, lay.dinv, lay.y, lay.t, lay.start, lay.sp, lay.si, lay.lp, n, lay.nsuper, lay.tIm, lay.yIm);
    if (q === 1) { go(ex.fwd1); go(ex.bwd1); } else { go(ex.fwd4); go(ex.bwd4); }
    z.forEach((v, k) => { const g = size[k]!; for (let p = 0; p < parts; p++) for (let i = 0, o = Y + p * step + k; i < n; i++, o += q) v[p * n + i] = H[o]! * g; });
  }
}
