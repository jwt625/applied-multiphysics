// SPDX-License-Identifier: GPL-3.0-or-later
// Adding the update matrix of a child to its parent front: JavaScript as in la/ldlt.mjs, JavaScript with the places looked
// up once, WebAssembly one by one, WebAssembly by runs of neighbouring rows (DevLog-100, job 0C, question 2).
import { Fn, buildModule, I32, V128 } from '../../src/la/wasm/encoder.mjs';
// one(pF, pIx, pU, n): F[ix[a]] += U[a]; run(pF, pU, n): F[a] += U[a]
const one = new Fn('one', [I32, I32, I32, I32]), t = one.local(I32); one.block().loop().get(3).op(0x45).brIf(1).get(0).get(1).op(0x28, 2, 0).i32(3).op(0x74).add().set(t).get(t).get(t).fload().get(2).fload().fadd().fstore().get(1).i32(4).add().set(1).get(2).i32(8).add().set(2).get(3).i32(1).sub().set(3).br(0).end().end();
const run = new Fn('run', [I32, I32, I32]); run.block().loop().get(2).i32(2).ltS().brIf(1).get(0).get(0).vload().get(1).vload().vadd().vstore().get(0).i32(16).add().set(0).get(1).i32(16).add().set(1).get(2).i32(2).sub().set(2).br(0).end().end().block().get(2).op(0x45).brIf(0).get(0).get(0).fload().get(1).fload().fadd().fstore().end();
void V128;
const mem = new WebAssembly.Memory({ initial: 2000 }), ex = new WebAssembly.Instance(new WebAssembly.Module(buildModule([one, run])), { env: { memory: mem } }).exports;
for (const [mu, gap] of [[12, 3], [60, 8], [300, 12], [1000, 40]]) {
  const m = Math.round(mu * 1.4), F = new Float64Array(mem.buffer, 0, m * m), pU = m * m * 8, U = new Float64Array(mem.buffer, pU, mu * mu), pI = pU + mu * mu * 8, ix = new Int32Array(mem.buffer, pI, mu), Si = new Int32Array(mu), rel = new Int32Array(m + 5);
  let r = 0; for (let a = 0; a < mu; a++) { if (a % gap === 0 && r < m - (mu - a)) r += Math.min(m - (mu - a) - r, 1 + (a % 3)); ix[a] = r; Si[a] = r; rel[r] = r; r++; }
  const starts = [0]; for (let a = 1; a < mu; a++) if (ix[a] !== ix[a - 1] + 1) starts.push(a); starts.push(mu);
  const ways = {
    'as today': () => { for (let b = 0; b < mu; b++) { const cb = rel[Si[b]] * m, ub = b * mu; for (let a = b; a < mu; a++) F[rel[Si[a]] + cb] += U[ub + a]; } },
    'looked up once': () => { for (let b = 0; b < mu; b++) { const cb = ix[b] * m, ub = b * mu; for (let a = b; a < mu; a++) F[ix[a] + cb] += U[ub + a]; } },
    'WebAssembly': () => { for (let b = 0; b < mu; b++) ex.one(ix[b] * m * 8, pI + 4 * b, pU + (b * mu + b) * 8, mu - b); },
    'WebAssembly, runs': () => { let g = 0; for (let b = 0; b < mu; b++) { while (starts[g + 1] <= b) g++; const cb = ix[b] * m; for (let k = g; k < starts.length - 1; k++) { const a = Math.max(b, starts[k]); ex.run((cb + ix[a]) * 8, pU + (b * mu + a) * 8, starts[k + 1] - a); } } },
  };
  const n = (mu * (mu + 1)) / 2, rep = Math.ceil(2e7 / n);
  for (const [k, f] of Object.entries(ways)) { const v = []; for (let q = 0; q < 6; q++) { const t0 = performance.now(); for (let i = 0; i < rep; i++) f(); v.push(((performance.now() - t0) * 1e6) / (rep * n)); } v.shift(); v.sort((a, b) => a - b); console.log(`child of ${mu} rows, ${starts.length - 1} runs, ${k.padEnd(18)} ${v[2].toFixed(2)} ns per entry (${v[0].toFixed(2)} to ${v[4].toFixed(2)})`); }
}
