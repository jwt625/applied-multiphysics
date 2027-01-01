// SPDX-License-Identifier: GPL-3.0-or-later
// GPU study (DevLog-100, job 0D): the same kernels in Node through node-gpu.ts, as a check that the browser is not needed
// to test them. node node-check.ts <folder of one solid written by prep.ts>
import { readFileSync } from 'node:fs';
import { nodeGpu, nodeGpuError } from '../../src/node-gpu.ts';
import { Gpu, frontSteps, solidOperator } from './gpu-fem.mjs';

const g = await nodeGpu(); if (!g) { console.log('no device:', nodeGpuError()); process.exit(1); }
console.log(JSON.stringify({ node: process.version, adapter: g.adapterInfo, limits: g.limits }));
const G = new Gpu(g.device), dir = process.argv[2]!, meta = JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8')), M: any = { ...meta };
for (const k of ['conn', 'geo64', 'map', 'inv', 'rowptr', 'colidx', 'val']) { const b = readFileSync(`${dir}/${k}.bin`); M[k] = new (globalThis as any)[meta.arrays[k].type](b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); } M.geo = M.geo64;
const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]!;
const run = async (name: string, ops: unknown[], inner: number) => { G.submit(ops as never); await G.done(); const t: number[] = []; for (let r = 0; r < 7; r++) { const t0 = performance.now(); for (let q = 0; q < inner; q++) G.submit(ops as never); await G.done(); t.push((performance.now() - t0) / inner); } G.check(name); console.log(name, med(t).toFixed(3), 'ms'); };
const x = new Float64Array(M.n).map((_, i) => Math.sin(1 + i * 0.37)), N = 3 * M.nn, xf = new Float32Array(N), y = new Float64Array(N); for (let i = 0; i < M.n; i++) xf[M.inv[i]] = x[i]!;
for (let i = 0; i < M.n; i++) { let s = 0; for (let q = M.rowptr[i]; q < M.rowptr[i + 1]; q++) s += M.val[q] * x[M.colidx[q]]!; y[M.inv[i]] = s; }
const X = G.buf(xf), Y = G.buf(4 * N), O = solidOperator(G, M, 'gather'); await run(`product, ${M.n} unknowns`, O.make(X, Y), 20);
const r = await G.read(Y, 4 * N); let d = 0, s = 0; for (let i = 0; i < N; i++) if (M.map[i] >= 0) { d += (r[i]! - y[i]!) ** 2; s += y[i]! ** 2; } console.log('error', Math.sqrt(d / s).toExponential(2));
const m = 1024, A = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = j; i < m; i++) A[i + j * m] = Math.exp(-(i - j) / 50) + (i === j ? 1 : 0);
const F = G.buf(A), { ops } = frontSteps(G, F, m, m); await run('front 1024', ops, 1);
process.exit(0);
