// SPDX-License-Identifier: GPL-3.0-or-later
// WebAssembly SIMD kernel for element matrices by quadrature:  A_ij = sum over points q of B_i(q) . T(q) B_j(q)  for real vector
// functions B and a symmetric complex 3 x 3 tensor T with the weight of the point in it; upper triangle only. Used by the cells of
// the matched layer and the curved cells of the 3D waves, where the product over 64 points and 210 pairs is most of the assembly.

import { Fn, buildModule, I32, V128, simdSupported } from './encoder.mjs';

const geS = (f) => f.op(0x4e);
const shl = (f, s) => f.i32(s).op(0x74);
const splat64 = (f, off = 0) => f.op(0xfd, 0x0a, 3, off);
function whileNot(f, exit, body) { f.block().loop(); exit(); f.brIf(1); body(); f.br(0).end().end(); }

/** form(pB, pT, pA, nq, nb): B[3 (q nb + i) + d]; T[q]: 9 pairs (re, im); A[nb i + j], j >= i: pairs, added to */
function buildForm() {
  const f = new Fn('form', [I32, I32, I32, I32, I32]), [pB, pT, pA, nq, nb] = [0, 1, 2, 3, 4];
  const q = f.local(I32), i = f.local(I32), bi = f.local(I32), b = f.local(I32), end = f.local(I32), a = f.local(I32), row = f.local(I32);
  const V = [0, 1, 2].map(() => f.local(V128)), b0 = [0, 1, 2].map(() => f.local(V128));
  f.i32(0).set(q);
  whileNot(f, () => { f.get(q).get(nq); geS(f); }, () => {
    f.get(pB).get(nb).i32(24).mul().add().set(end);
    f.get(pB).set(bi); f.get(pA).set(row); f.i32(0).set(i);
    whileNot(f, () => { f.get(i).get(nb); geS(f); }, () => {
      for (let d = 0; d < 3; d++) { f.get(bi); splat64(f, 8 * d); f.set(b0[d]); }
      // T is symmetric: column r is row r
      for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) { f.get(pT).vload(16 * (3 * r + c)).get(b0[c]).vmul(); if (c) f.vadd(); } f.set(V[r]); }
      f.get(bi).set(b); f.get(row).get(i); shl(f, 4); f.add().set(a);
      whileNot(f, () => { f.get(b).get(end); geS(f); }, () => {
        f.get(a); f.get(a).vload();
        for (let d = 0; d < 3; d++) { f.get(b); splat64(f, 8 * d); f.get(V[d]).vmul().vadd(); }
        f.vstore();
        f.get(a).i32(16).add().set(a); f.get(b).i32(24).add().set(b);
      });
      f.get(bi).i32(24).add().set(bi); f.get(row).get(nb); shl(f, 4); f.add().set(row); f.get(i).i32(1).add().set(i);
    });
    f.get(end).set(pB); f.get(pT).i32(144).add().set(pT); f.get(q).i32(1).add().set(q);
  });
  return f;
}
function jsForm(H) {
  return (pB, pT, pA, nq, nb) => {
    const B = pB / 8, T = pT / 8, A = pA / 8, v = new Float64Array(6);
    for (let q = 0; q < nq; q++) for (let i = 0; i < nb; i++) {
      const o = B + 3 * (q * nb + i), t = T + 18 * q;
      for (let r = 0; r < 3; r++) { let x = 0, y = 0; for (let c = 0; c < 3; c++) { x += H[t + 2 * (3 * r + c)] * H[o + c]; y += H[t + 2 * (3 * r + c) + 1] * H[o + c]; } v[2 * r] = x; v[2 * r + 1] = y; }
      for (let j = i; j < nb; j++) { const p = B + 3 * (q * nb + j), a = A + 2 * (nb * i + j), b0 = H[p], b1 = H[p + 1], b2 = H[p + 2]; H[a] += b0 * v[0] + b1 * v[2] + b2 * v[4]; H[a + 1] += b0 * v[1] + b1 * v[3] + b2 * v[5]; }
    }
  };
}
let compiled = null, blocked = false;
export function wasmTensorFormSupported() {
  if (compiled || blocked) return !blocked;
  try { if (!simdSupported()) throw new Error('no SIMD'); compiled = new WebAssembly.Module(buildModule([buildForm()])); } catch { blocked = true; }
  return !blocked;
}
/** Room for nb functions at nq points; run() leaves the upper triangle of the matrix in A (pairs). */
export function tensorForm(nq, nb, kind = 'wasm') {
  const nB = 3 * nq * nb + (nq * nb) % 2, nT = 18 * nq, nA = 2 * nb * nb, bytes = 8 * (nB + nT + nA), wasm = kind === 'wasm' && wasmTensorFormSupported();
  const memory = wasm ? new WebAssembly.Memory({ initial: Math.ceil(bytes / 65536) }) : null, buffer = memory ? memory.buffer : new ArrayBuffer(bytes);
  const B = new Float64Array(buffer, 0, 3 * nq * nb), T = new Float64Array(buffer, 8 * nB, nT), A = new Float64Array(buffer, 8 * (nB + nT), nA);
  const form = wasm ? new WebAssembly.Instance(compiled, { env: { memory } }).exports.form : jsForm(new Float64Array(buffer));
  return { kind: wasm ? 'wasm' : 'js', B, T, A, run() { A.fill(0); form(0, 8 * nB, 8 * (nB + nT), nq, nb); return A; } };
}
