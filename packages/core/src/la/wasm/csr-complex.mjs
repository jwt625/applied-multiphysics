// SPDX-License-Identifier: GPL-3.0-or-later
// WebAssembly SIMD kernels for a complex symmetric matrix by rows: products, products with one triangle, Gauss-Seidel
// sweeps from zero. Used by the two-level preconditioner of the driven 3D waves (@amp/physics em3d/twolevel.ts).
//
// Storage: one WebAssembly.Memory that never grows, so views into it stay valid. Values are split (re, im: f64 per
// entry), as the assembly and the factorisation read them; vectors are interleaved (re, im per row), one f64x2 each.
// With x = (xr, xi) and turn(x) = (-xi, xr), a row sum is  sum a x = sum re x + turn(sum im x):  two products and two
// sums per entry and one turn per row. Two entries at a time, so that the sums do not wait for each other.
// Columns of a row are in rising order, so that the entries before the diagonal slot are the lower triangle.

import { Fn, buildModule, I32, V128, simdSupported } from './encoder.mjs';

const vsub = (f) => f.op(0xfd, 0xf1, 0x01);
const vneg = (f) => f.op(0xfd, 0xed, 0x01);
const shl = (f, s) => f.i32(s).op(0x74);
const geS = (f) => f.op(0x4e);
const ltS = (f) => f.op(0x48);
const gtU = (f) => f.op(0x4b);
const geU = (f) => f.op(0x4f);
const i32load = (f, off = 0) => f.op(0x28, 2, off);
/** f64 at the address on the stack, in both lanes */
const splat64 = (f, off = 0) => f.op(0xfd, 0x0a, 3, off);
const swap = (f) => f.op(0xfd, 0x0d, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23);

function whileNot(f, exit, body) {
  f.block().loop();
  exit();
  f.brIf(1);
  body();
  f.br(0).end().end();
}
/** push (-im, re) of local v */
const turn = (f, v) => { f.get(v); vneg(f); f.get(v); swap(f); };

/** Locals and code of the sum over the entries q0 <= q < q1 of one row: leaves sum a x on the stack. `bounds` pushes q0, then q1. */
function rowSum(f, { pC, pRe, pIm, pX }) {
  const c = f.local(I32), ce = f.local(I32), r = f.local(I32), m = f.local(I32);
  const s1 = f.local(V128), s2 = f.local(V128), t1 = f.local(V128), t2 = f.local(V128), x = f.local(V128);
  const term = (k, a, b) => {
    f.get(pX).get(c); i32load(f, 4 * k); shl(f, 4); f.add().vload().set(x);
    f.get(a).get(r); splat64(f, 8 * k); f.get(x).vmul().vadd().set(a);
    f.get(b).get(m); splat64(f, 8 * k); f.get(x).vmul().vadd().set(b);
  };
  return (bounds) => {
    bounds();                                  // q0 q1
    shl(f, 2); f.get(pC).add().set(ce);
    f.tee(r); shl(f, 2); f.get(pC).add().set(c);
    f.get(pIm).get(r); shl(f, 3); f.add().set(m);
    f.get(pRe).get(r); shl(f, 3); f.add().set(r);
    for (const v of [s1, s2, t1, t2]) f.vzero().set(v);
    whileNot(f, () => { f.get(c).i32(8).add().get(ce); gtU(f); }, () => {
      term(0, s1, s2); term(1, t1, t2);
      f.get(c).i32(8).add().set(c); f.get(r).i32(16).add().set(r); f.get(m).i32(16).add().set(m);
    });
    f.block();
    f.get(c).get(ce); geU(f); f.brIf(0);
    term(0, s1, s2);
    f.end();
    f.get(s2).get(t2).vadd().set(s2);
    f.get(s1).get(t1).vadd(); turn(f, s2); f.vadd();
  };
}
const at = (f, p, i, s) => { f.get(p).get(i); shl(f, s); f.add(); };

/** Gauss-Seidel sweep from zero: y = (D + L)^-1 b in rising order, or (D + U)^-1 b in falling order. pI: 1 / diagonal. */
function buildSweep(name, forward) {
  const f = new Fn(name, [I32, I32, I32, I32, I32, I32, I32, I32, I32]);
  const [pR, pC, pD, pRe, pIm, pI, pB, pX, n] = [0, 1, 2, 3, 4, 5, 6, 7, 8], i = f.local(I32), s = f.local(V128), d = f.local(V128);
  const sum = rowSum(f, { pC, pRe, pIm, pX });
  if (forward) f.i32(0).set(i); else f.get(n).i32(1).sub().set(i);
  whileNot(f, () => { if (forward) { f.get(i).get(n); geS(f); } else { f.get(i).i32(0); ltS(f); } }, () => {
    at(f, pB, i, 4); f.vload();
    sum(() => {
      if (forward) { at(f, pR, i, 2); i32load(f); at(f, pD, i, 2); i32load(f); }
      else { at(f, pD, i, 2); i32load(f); f.i32(1).add(); at(f, pR, i, 2); i32load(f, 4); }
    });
    vsub(f); f.set(s);
    at(f, pI, i, 4); f.vload().set(d);
    at(f, pX, i, 4);
    f.get(d).get(d).op(0xfd, 0x0d, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7).get(s).vmul();
    f.get(d).get(d).op(0xfd, 0x0d, 8, 9, 10, 11, 12, 13, 14, 15, 8, 9, 10, 11, 12, 13, 14, 15); turn(f, s); f.vmul().vadd().vstore();
    f.get(i).i32(forward ? 1 : -1).add().set(i);
  });
  return f;
}
/** mul: y = A x; upper: y = -U x; lower: y = y + L x */
function buildProduct(name) {
  const f = new Fn(name, [I32, I32, I32, I32, I32, I32, I32, I32]);
  const [pR, pC, pD, pRe, pIm, pX, pY, n] = [0, 1, 2, 3, 4, 5, 6, 7], i = f.local(I32);
  const sum = rowSum(f, { pC, pRe, pIm, pX });
  f.i32(0).set(i);
  whileNot(f, () => { f.get(i).get(n); geS(f); }, () => {
    at(f, pY, i, 4);
    if (name === 'lower') { at(f, pY, i, 4); f.vload(); }
    sum(() => {
      if (name === 'upper') { at(f, pD, i, 2); i32load(f); f.i32(1).add(); } else { at(f, pR, i, 2); i32load(f); }
      if (name === 'lower') { at(f, pD, i, 2); i32load(f); } else { at(f, pR, i, 2); i32load(f, 4); }
    });
    if (name === 'lower') f.vadd(); else if (name === 'upper') vneg(f);
    f.vstore();
    f.get(i).i32(1).add().set(i);
  });
  return f;
}
/** less: y = y - A x for an x that is zero outside the m rows listed at pL (the matrix is symmetric: its rows are its columns) */
function buildLess() {
  const f = new Fn('less', [I32, I32, I32, I32, I32, I32, I32, I32]);
  const [pR, pC, pRe, pIm, pX, pY, pL, m] = [0, 1, 2, 3, 4, 5, 6, 7];
  const k = f.local(I32), i = f.local(I32), c = f.local(I32), ce = f.local(I32), r = f.local(I32), q = f.local(I32), y = f.local(I32), x = f.local(V128), t = f.local(V128);
  f.i32(0).set(k);
  whileNot(f, () => { f.get(k).get(m); geS(f); }, () => {
    at(f, pL, k, 2); i32load(f); f.set(i);
    at(f, pX, i, 4); f.vload().set(x); turn(f, x); f.set(t);
    at(f, pR, i, 2); i32load(f, 4); shl(f, 2); f.get(pC).add().set(ce);
    at(f, pR, i, 2); i32load(f); f.tee(r); shl(f, 2); f.get(pC).add().set(c);
    at(f, pIm, r, 3); f.set(q);
    at(f, pRe, r, 3); f.set(r);
    whileNot(f, () => { f.get(c).get(ce); geU(f); }, () => {
      f.get(pY).get(c); i32load(f); shl(f, 4); f.add().tee(y);
      f.get(y).vload();
      f.get(r); splat64(f); f.get(x).vmul(); vsub(f);
      f.get(q); splat64(f); f.get(t).vmul(); vsub(f);
      f.vstore();
      f.get(c).i32(4).add().set(c); f.get(r).i32(8).add().set(r); f.get(q).i32(8).add().set(q);
    });
    f.get(k).i32(1).add().set(k);
  });
  return f;
}

let compiled = null, blocked = false;
export function wasmComplexCsrSupported() {
  if (compiled) return true;
  if (blocked) return false;
  try {
    if (!simdSupported()) throw new Error('no SIMD');
    compiled = new WebAssembly.Module(buildModule([buildSweep('fwd', true), buildSweep('bwd', false), buildProduct('mul'), buildProduct('upper'), buildProduct('lower'), buildLess()]));
    return true;
  } catch { blocked = true; return false; }
}

/** Kernels in JavaScript on the same arrays and with the same calls: for browsers without SIMD, and to test against. */
function jsKernels(buf) {
  const I = new Int32Array(buf), H = new Float64Array(buf);
  const sum = (pC, pRe, pIm, pX, a, b, out) => {
    const c = pC >> 2, r = pRe >> 3, m = pIm >> 3, x = pX >> 3; let sr = 0, si = 0;
    for (let q = a; q < b; q++) { const j = x + 2 * I[c + q], u = H[r + q], v = H[m + q], p = H[j], w = H[j + 1]; sr += u * p - v * w; si += u * w + v * p; }
    out[0] = sr; out[1] = si;
  };
  const o = new Float64Array(2);
  const sweep = (dir) => (pR, pC, pD, pRe, pIm, pI, pB, pX, n) => {
    for (let k = 0; k < n; k++) {
      const i = dir > 0 ? k : n - 1 - k, d = I[(pD >> 2) + i];
      if (dir > 0) sum(pC, pRe, pIm, pX, I[(pR >> 2) + i], d, o); else sum(pC, pRe, pIm, pX, d + 1, I[(pR >> 2) + i + 1], o);
      const a = H[(pB >> 3) + 2 * i] - o[0], b = H[(pB >> 3) + 2 * i + 1] - o[1], u = H[(pI >> 3) + 2 * i], v = H[(pI >> 3) + 2 * i + 1];
      H[(pX >> 3) + 2 * i] = u * a - v * b; H[(pX >> 3) + 2 * i + 1] = u * b + v * a;
    }
  };
  const product = (name) => (pR, pC, pD, pRe, pIm, pX, pY, n) => {
    for (let i = 0; i < n; i++) {
      const y = (pY >> 3) + 2 * i, a = name === 'upper' ? I[(pD >> 2) + i] + 1 : I[(pR >> 2) + i], b = name === 'lower' ? I[(pD >> 2) + i] : I[(pR >> 2) + i + 1];
      sum(pC, pRe, pIm, pX, a, b, o);
      if (name === 'lower') { H[y] += o[0]; H[y + 1] += o[1]; } else if (name === 'upper') { H[y] = -o[0]; H[y + 1] = -o[1]; } else { H[y] = o[0]; H[y + 1] = o[1]; }
    }
  };
  const less = (pR, pC, pRe, pIm, pX, pY, pL, m) => {
    for (let k = 0; k < m; k++) {
      const i = I[(pL >> 2) + k], a = H[(pX >> 3) + 2 * i], b = H[(pX >> 3) + 2 * i + 1];
      for (let q = I[(pR >> 2) + i], e = I[(pR >> 2) + i + 1]; q < e; q++) { const j = (pY >> 3) + 2 * I[(pC >> 2) + q], u = H[(pRe >> 3) + q], v = H[(pIm >> 3) + q]; H[j] -= u * a - v * b; H[j + 1] -= u * b + v * a; }
    }
  };
  return { fwd: sweep(1), bwd: sweep(-1), mul: product('mul'), upper: product('upper'), lower: product('lower'), less };
}

const BOTH = 2 ** 32 - 2 ** 16;
/**
 * Memory for matrices and vectors with the kernels on it. `bytes`: what will be taken, each piece rounded up to 16.
 * take.f64(n), take.i32(n): arrays in it; `ex`: the kernels, which take byte offsets. kind 'js' uses the loops above.
 */
export function complexArena(bytes, kind = 'wasm') {
  const need = Math.ceil((bytes + 1024) / 65536) * 65536, wasm = kind === 'wasm' && need <= BOTH && wasmComplexCsrSupported();
  const memory = wasm ? new WebAssembly.Memory({ initial: need / 65536 }) : null, buffer = memory ? memory.buffer : new ArrayBuffer(need);
  let top = 0;
  const room = (n) => { const o = top; top += Math.ceil(n / 16) * 16; if (top > need) throw new Error('complexArena: more taken than asked for'); return o; };
  return {
    kind: wasm ? 'wasm' : 'js',
    f64: (n) => new Float64Array(buffer, room(8 * n), n), i32: (n) => new Int32Array(buffer, room(4 * n), n),
    ex: wasm ? new WebAssembly.Instance(compiled, { env: { memory } }).exports : jsKernels(buffer),
  };
}
/** Bytes that an array of n numbers of `size` bytes takes in an arena. */
export const arenaBytes = (n, size) => Math.ceil((n * size) / 16) * 16;
