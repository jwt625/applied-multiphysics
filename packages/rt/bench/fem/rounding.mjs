// SPDX-License-Identifier: GPL-3.0-or-later
// GPU study (DevLog-100, job 0D): what rounding the stored matrix of a solid to 32 bit does to the answer, everything else
// in 64 bit. node rounding.mjs <folder of one solid written by prep.ts>
import { readFileSync } from 'node:fs';
import { buildAMGSA, buildTwoLevel } from '../../../core/src/la/amg-sa.mjs';
import { makeCsrKernels } from '../../../core/src/la/wasm/csr.mjs';
const dir = process.argv[2], meta = JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8')), M = { ...meta };
for (const [k, a] of Object.entries(meta.arrays)) { const b = readFileSync(`${dir}/${k}.bin`); M[k] = new globalThis[a.type](b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
const n = M.n, A = { n, rowptr: M.rowptr, colidx: M.colidx, val: M.val };
const two = buildTwoLevel(A, { n, m: M.ncoarse, rowptr: M.prow, colidx: M.pcol, val: M.pval }, (C) => buildAMGSA(C, { nodeOf: M.nodeOf, nNodes: M.nNodesC, B: M.modes, nB: 6 }));
const solve = (val) => {
  const K = makeCsrKernels(A, val), x = new Float64Array(n), r = Float64Array.from(M.b), z = new Float64Array(n), q = new Float64Array(n), dot = (a, b) => { let s = 0; for (let i = 0; i < n; i++) s += a[i] * b[i]; return s; }, b2 = dot(r, r);
  two.cycle(r, z); const p = z.slice(); let rz = dot(r, z), it = 0;
  for (; it < 300 && dot(r, r) > 1e-22 * b2; it++) { K.spmv(p, q); const a = rz / dot(p, q); for (let i = 0; i < n; i++) { x[i] += a * p[i]; r[i] -= a * q[i]; } two.cycle(r, z); const t = dot(r, z), be = t / rz; rz = t; for (let i = 0; i < n; i++) p[i] = z[i] + be * p[i]; }
  return { x, it };
};
const t = solve(M.val).x, diff = (x) => { let d = 0, s = 0; for (let i = 0; i < n; i++) { d += (x[i] - t[i]) ** 2; s += t[i] ** 2; } return Math.sqrt(d / s); };
const all = Float64Array.from(M.val, Math.fround), a = solve(all); console.log('all entries rounded to 32 bit: error', diff(a.x).toExponential(2), 'steps', a.it);
// diagonal block of each node keeps 64 bit and takes up the rounding of its row, so that a shift of the body still costs nothing
const kept = all.slice(); for (let i = 0; i < n; i++) { const gi = M.inv[i], node = Math.floor(gi / 3), e = [0, 0, 0], slot = [-1, -1, -1]; for (let q = M.rowptr[i]; q < M.rowptr[i + 1]; q++) { const g = M.inv[M.colidx[q]]; if (Math.floor(g / 3) === node) { slot[g % 3] = q; kept[q] = M.val[q]; } else e[g % 3] += M.val[q] - all[q]; } for (let c = 0; c < 3; c++) if (slot[c] >= 0) kept[slot[c]] += e[c]; }
const b = solve(kept); console.log('rounded, row sums kept in 64 bit diagonal blocks: error', diff(b.x).toExponential(2), 'steps', b.it);
