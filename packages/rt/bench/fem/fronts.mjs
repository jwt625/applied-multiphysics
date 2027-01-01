// SPDX-License-Identifier: GPL-3.0-or-later
// GPU study (DevLog-100, job 0D): where the work of a direct factor lies, by size of the front, and what one front at a
// time on the GPU would give. Symbolic only. Rates are those measured by page.mjs (M4 Pro, 2026-12-31); the sums are estimates.
// node fronts.mjs <folder written by prep.ts or prep-em.ts> [complex] [graph]: order by dissection of the graph (study 0C) instead of AMD
import { readFileSync } from 'node:fs';
import { analyze } from '../../../core/src/la/sparse.mjs';
import { graphDissection } from '../../../core/bench/scale/nd.mjs';
const dir = process.argv[2], cx = process.argv.includes('complex'), meta = JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8')), c = cx ? 4 : 1;
const ints = (k) => { const b = readFileSync(`${dir}/${k}.bin`); return new Int32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const t0 = performance.now(), pat = { n: meta.n, rowptr: ints('rowptr'), colidx: ints('colidx'), nnz: meta.nnz }, s = analyze(pat, process.argv.includes('graph') ? { perm: graphDissection(pat) } : {}), edges = [0, 256, 512, 1024, 2048, 4096, 1e9], h = edges.slice(1).map(() => ({ fronts: 0, gflop: 0 }));
// seconds for a front of m rows and nc pivots; f flops. CPU rates in GFlop/s by rows: DevLog/research/factor-study.md section 2;
// 8 threads: 32 bit fused times 5.05 (its simulation of split fronts)
const at = (m, t) => { let i = 0; while (i < t.length - 2 && m > t[i + 1][0]) i++; const [a, b] = [t[i], t[i + 1]], x = Math.min(1, Math.max(0, (Math.log(m) - Math.log(a[0])) / (Math.log(b[0]) - Math.log(a[0])))); return 1e9 * (a[1] + x * (b[1] - a[1])); };
const today = c > 1 ? [[24, 4.3], [48, 9.9], [100, 14.7], [200, 21.7], [400, 25], [3000, 28.7]] : [[24, 1.7], [48, 3.2], [100, 6], [200, 10.4], [400, 15.8], [800, 19.6], [1600, 23.6], [3000, 26.5]];
const fused = c > 1 ? [[24, 3.3], [48, 10.2], [100, 21.3], [200, 38.8], [400, 52.1], [800, 73.5], [1600, 85.5], [3000, 91.5]] : [[24, 1.2], [48, 4.1], [100, 9.5], [200, 20], [400, 34.5], [800, 53], [1600, 68.8], [3000, 79.9]];
const one = (f, m) => f / at(m, today), eight = (f, m) => f / (5.05 * at(m, fused)), up = 0.15e-9, down = 0.05e-9; // s per byte, large buffers
const gpuKept = (m, nc, f) => 3e-4 * Math.ceil(nc / 32) + f / (c > 1 ? 1.8e12 : 1.05e12), gpuTrip = (m, nc, f) => gpuKept(m, nc, f) + 3e-4 + (c > 1 ? 8 : 4) * (m * m * up + m * m * down);
const T = { oneCore: 0, eightCores: 0, gpuWithTransfers: 0, gpuKept: 0, gpuWithTransfersElse8: 0, gpuKeptElse8: 0 };
for (let k = 0; k < s.nsuper; k++) {
  const nc = s.superStart[k + 1] - s.superStart[k], m = s.Sp[k + 1] - s.Sp[k], r = m - nc, f = (c * (m ** 3 - r ** 3)) / 3, i = edges.findIndex((e, q) => m < edges[q + 1]); h[i].fronts++; h[i].gflop += f / 1e9;
  const a = one(f, m), e = eight(f, m), g = gpuTrip(m, nc, f), q = gpuKept(m, nc, f); T.oneCore += a; T.eightCores += e; T.gpuWithTransfers += Math.min(a, g); T.gpuKept += Math.min(a, q); T.gpuWithTransfersElse8 += Math.min(e, g); T.gpuKeptElse8 += Math.min(e, q);
}
console.log(JSON.stringify({ sim: meta.sim, order: process.argv.includes('graph') ? 'graph' : 'AMD', n: meta.n, analyseMs: Math.round(performance.now() - t0), maxFront: s.maxFront, storedGB64: +((s.nnzLStored * 8 * (c > 1 ? 2 : 1)) / 1e9).toFixed(2), gflop: +h.reduce((a, b) => a + b.gflop, 0).toFixed(1), byFront: Object.fromEntries(h.map((x, i) => [`${edges[i]}-${edges[i + 1]}`, [x.fronts, +x.gflop.toFixed(2)]])), estimateSeconds: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, +v.toFixed(3)])) }));
