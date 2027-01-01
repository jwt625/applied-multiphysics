// SPDX-License-Identifier: GPL-3.0-or-later
// WebAssembly SIMD kernels for the far field of the driven 3D waves (@amp/physics em3d/open.ts): sources given at points are
// spread over a regular grid, and the grid is summed along lines with the phases of a direction. A grid point holds 12
// numbers: two complex vectors, each as 3 real and 3 imaginary parts.

import { Fn, buildModule, I32, V128, simdSupported } from './encoder.mjs';


const geS = (f) => f.op(0x4e);
function whileNot(f, exit, body) { f.block().loop(); exit(); f.brIf(1); body(); f.br(0).end().end(); }

/** spread(pG, pRow, pWeights, sx, sy): G[i sx + j sy + m] += w[8 i + j] row[m], i, j < 8, m < 96; sx, sy in bytes */
function buildSpread() {
  const f = new Fn('spread', [I32, I32, I32, I32, I32]), [pG, pR, pW, sx, sy] = [0, 1, 2, 3, 4];
  const i = f.local(I32), j = f.local(I32), o = f.local(I32), g = f.local(I32), m = f.local(I32), r = f.local(I32), w = f.local(V128);
  f.get(pG).set(g); f.i32(0).set(i);
  whileNot(f, () => { f.get(i).i32(8); geS(f); }, () => {
    f.get(g).set(o); f.i32(0).set(j);
    whileNot(f, () => { f.get(j).i32(8); geS(f); }, () => {
      f.get(pW).fload(0).vsplat().set(w);
      f.i32(0).set(m);
      whileNot(f, () => { f.get(m).i32(768); geS(f); }, () => {
        f.get(pR).get(m).add().set(r);
        for (let q = 0; q < 4; q++) {
          f.get(o).get(m).add(); f.get(o).get(m).add().vload(16 * q); f.get(r).vload(16 * q).get(w).vmul().vadd().vstore(16 * q);
        }
        f.get(m).i32(64).add().set(m);
      });
      f.get(pW).i32(8).add().set(pW); f.get(o).get(sy).add().set(o); f.get(j).i32(1).add().set(j);
    });
    f.get(g).get(sx).add().set(g); f.get(i).i32(1).add().set(i);
  });
  return f;
}
/** line(pG, pE, n, pOut): out = sum over l < n of (e[2 l] + j e[2 l + 1]) G[l] */
function buildLine() {
  const f = new Fn('line', [I32, I32, I32, I32]), [pG, pE, n, pO] = [0, 1, 2, 3];
  const c = f.local(V128), s = f.local(V128), v = f.local(V128), A = [0, 1, 2, 3, 4, 5].map(() => f.local(V128)), B = [0, 1, 2, 3, 4, 5].map(() => f.local(V128)), k = f.local(I32);
  for (const a of [...A, ...B]) f.vzero().set(a);
  f.i32(0).set(k);
  whileNot(f, () => { f.get(k).get(n); geS(f); }, () => {
    f.get(pE).fload(0).vsplat().set(c); f.get(pE).fload(8).vsplat().set(s);
    for (let q = 0; q < 6; q++) { f.get(pG).vload(16 * q).set(v); f.get(A[q]).get(v).get(c).vmul().vadd().set(A[q]); f.get(B[q]).get(v).get(s).vmul().vadd().set(B[q]); }
    f.get(pG).i32(96).add().set(pG); f.get(pE).i32(16).add().set(pE); f.get(k).i32(1).add().set(k);
  });
  // real parts: cos sum less sin sum of the imaginary parts; imaginary parts: cos sum and sin sum of the real parts
  const lane = (X, d) => f.get(X[d >> 1]).vextract(d & 1);
  for (let b = 0; b < 12; b += 6) for (let d = b; d < b + 3; d++) {
    f.get(pO); lane(A, d); lane(B, d + 3); f.fsub().fstore(8 * d);
    f.get(pO); lane(A, d + 3); lane(B, d); f.fadd().fstore(8 * (d + 3));
  }
  return f;
}


function jsKernels(buffer) {
  const H = new Float64Array(buffer);
  return {
    spread(pG, pR, pW, sx, sy) { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const w = H[(pW >> 3) + 8 * i + j], o = (pG + i * sx + j * sy) / 8, r = pR >> 3; for (let m = 0; m < 96; m++) H[o + m] += w * H[r + m]; } },
    line(pG, pE, n, pO) {
      const t = new Float64Array(12);
      for (let l = 0; l < n; l++) { const g = pG / 8 + 12 * l, c = H[pE / 8 + 2 * l], s = H[pE / 8 + 2 * l + 1]; for (let b = 0; b < 12; b += 6) for (let d = b; d < b + 3; d++) { const x = H[g + d], y = H[g + d + 3]; t[d] += c * x - s * y; t[d + 3] += c * y + s * x; } }
      H.set(t, pO / 8);
    },
  };
}
let compiled = null, blocked = false;
export function wasmGridSumsSupported() {
  if (compiled || blocked) return !blocked;
  try { if (!simdSupported()) throw new Error('no SIMD'); compiled = new WebAssembly.Module(buildModule([buildSpread(), buildLine()])); } catch { blocked = true; }
  return !blocked;
}
/** Memory for n numbers, filled with zeros, and the kernels on it (byte offsets as arguments); 'js': the loops in JavaScript. */
export function gridSums(n, kind = 'wasm') {
  const bytes = 8 * n + 64;
  if (kind === 'wasm' && wasmGridSumsSupported()) {
    const memory = new WebAssembly.Memory({ initial: Math.ceil(bytes / 65536) });
    return { kind, H: new Float64Array(memory.buffer, 0, n), ex: new WebAssembly.Instance(compiled, { env: { memory } }).exports };
  }
  const buffer = new ArrayBuffer(bytes);
  return { kind: 'js', H: new Float64Array(buffer, 0, n), ex: jsKernels(buffer) };
}
