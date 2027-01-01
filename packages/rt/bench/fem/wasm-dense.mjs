// SPDX-License-Identifier: GPL-3.0-or-later
// GPU study (DevLog-100, job 0D): cache-blocked C -= A B^T in WebAssembly SIMD on one core, 32 and 64 bit, as the fair
// opponent of the GPU kernel (the engine's own kernel is measured beside it). Tile of 3 vectors x 4 columns, 16 registers.
import { Fn, buildModule, I32, V128, uleb } from '/packages/core/src/la/wasm/encoder.mjs';

/** kern(pA, pB, pC, kc, ldc in bytes): C[3v x 4] -= sum_c A[:, c] B[:, c]^T on packed panels; fma: relaxed multiply-add */
function kernel(f32, fma) {
  const f = new Fn('kern', [I32, I32, I32, I32, I32]), [pA, pB, pC, kc, ldc] = [0, 1, 2, 3, 4], sz = f32 ? 4 : 8;
  const fd = (c, ...r) => f.op(0xfd, ...uleb(c), ...r);
  const c = Array.from({ length: 4 }, () => f.local(I32)), acc = Array.from({ length: 12 }, () => f.local(V128)), a = [0, 1, 2].map(() => f.local(V128)), b = f.local(V128);
  f.get(pC).set(c[0]); for (let j = 1; j < 4; j++) f.get(c[j - 1]).get(ldc).add().set(c[j]);
  for (let j = 0; j < 4; j++) for (let v = 0; v < 3; v++) f.get(c[j]).vload(16 * v).set(acc[3 * j + v]);
  f.loop();
  for (let v = 0; v < 3; v++) f.get(pA).vload(16 * v).set(a[v]);
  for (let j = 0; j < 4; j++) {
    f.get(pB); fd(f32 ? 0x09 : 0x0a, 0, ...uleb(sz * j)); f.set(b);
    for (let v = 0; v < 3; v++) {
      if (fma) { f.get(a[v]).get(b).get(acc[3 * j + v]); fd(f32 ? 0x106 : 0x108); }
      else { f.get(acc[3 * j + v]).get(a[v]).get(b); fd(f32 ? 230 : 242); fd(f32 ? 229 : 241); }
      f.set(acc[3 * j + v]);
    }
  }
  f.get(pA).i32(48).add().set(pA); f.get(pB).i32(4 * sz).add().set(pB);
  f.get(kc).i32(1).sub().tee(kc).brIf(0).end();
  for (let j = 0; j < 4; j++) for (let v = 0; v < 3; v++) f.get(c[j]).get(acc[3 * j + v]).vstore(16 * v);
  return f;
}

/** C (n x n, lower tiles only when `lower`) -= A (n x k) B^T, all column-major. Returns {C, A, B, run}. n: multiple of 12. */
export function denseUpdate(n, k, { f32 = true, fma = false, lower = true } = {}) {
  const sz = f32 ? 4 : 8, MR = f32 ? 12 : 6, NR = 4, KC = 256, MC = MR * 16, T = f32 ? Float32Array : Float64Array;
  const oC = 0, oA = n * n, oB = oA + n * k, oPA = oB + n * k, oPB = oPA + (MC + MR) * KC, end = oPB + (n + NR) * KC;
  const memory = new WebAssembly.Memory({ initial: Math.ceil((end * sz) / 65536) + 1 });
  const { kern } = new WebAssembly.Instance(new WebAssembly.Module(buildModule([kernel(f32, fma)])), { env: { memory } }).exports;
  const H = new T(memory.buffer);
  const run = () => {
    for (let c0 = 0; c0 < k; c0 += KC) {
      const kc = Math.min(KC, k - c0);
      for (let j = 0, z = oPB; j < n; j += NR) for (let c = 0; c < kc; c++) { const s = oB + (c0 + c) * n + j; H[z++] = H[s]; H[z++] = H[s + 1]; H[z++] = H[s + 2]; H[z++] = H[s + 3]; }
      for (let i0 = 0; i0 < n; i0 += MC) {
        const i1 = Math.min(n, i0 + MC);
        for (let i = i0, z = oPA; i < i1; i += MR) for (let c = 0; c < kc; c++) { const s = oA + (c0 + c) * n + i; for (let r = 0; r < MR; r++) H[z++] = H[s + r]; }
        for (let j = 0; j < (lower ? i1 : n); j += NR) for (let i = i0; i < i1; i += MR) {
          if (lower && i + MR <= j) continue;
          kern((oPA + (i - i0) * kc) * sz, (oPB + j * kc) * sz, (oC + j * n + i) * sz, kc, n * sz);
        }
      }
    }
  };
  return { H, oC, oA, oB, run, bytes: memory.buffer.byteLength };
}
