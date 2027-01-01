// SPDX-License-Identifier: GPL-3.0-or-later
// Factor and solve of captured matrices with the engine's classes and with the prototype, same order (DevLog-100, job 0C,
// question 2); the time of every front goes to a file for simulate.mjs. Run in a timing slot.
//   node packages/core/bench/scale/whole.mjs FILE [--runs 5] [--order graph|own|amd] [--kinds today,js,b64,b64f,b32,b32f] [--save FILE]
import { readMatrix } from './read.mjs';
import { graphDissection, smallStack } from './nd.mjs';
import { Factor, unitScale } from './mf.mjs';
import { writeFileSync } from 'node:fs';
import { analyze, SparseCholesky } from '../../src/la/sparse.mjs';
import { SupernodalLDLT, updateStackSize } from '../../src/la/ldlt.mjs';
import { WasmComplexLDLT } from '../../src/la/ldlt-wasm.mjs';
import { BlockedComplexLDLT } from '../../src/la/ldlt-blocked.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const file = process.argv[2], M = readMatrix(file), { pat, re, im } = M, cplx = !!im, runs = Number(arg('runs', 5)), order = arg('order', 'graph'), name = file.split('/').pop().slice(0, -4);
const sym = order === 'graph' ? smallStack(pat, analyze(pat, { perm: graphDissection(pat, { leaf: 200 }) })) : analyze(pat, order === 'own' ? { perm: M.perm } : {});
const flops = sym.flops * (cplx ? 4 : 1), b = M.b ?? new Float64Array(pat.n).fill(1), bi = cplx ? M.bi ?? new Float64Array(pat.n) : null, s = unitScale(pat, re, im);
const make = {
  today: () => (cplx ? new WasmComplexLDLT(sym) : M.meta.kind === 'cholesky' ? new SparseCholesky(pat, null, { sym }) : new SupernodalLDLT(sym)), js: () => new BlockedComplexLDLT(sym),
  ...Object.fromEntries([64, 32].flatMap((bits) => [false, true].map((fma) => [`b${bits}${fma ? 'f' : ''}`, () => new Factor(sym, { bits, cplx, fma, time: true, scale: bits === 32 ? s : null })]))),
};
const mid = (v) => [...v].sort((p, q) => p - q)[v.length >> 1], kinds = arg('kinds', cplx ? 'today,js,b64,b64f,b32,b32f' : 'today,b64,b64f,b32,b32f').split(',');
// old and new in turn; one factor object alive at a time
const ms = new Map(kinds.map((k) => [k, { factor: [], solve: [], front: [], join: [] }])); let best = {};
for (let r = 0; r < runs; r++) for (const k of kinds) {
  const F = make[k](), o = ms.get(k), proto = F instanceof Factor; let t = performance.now();
  const q = proto ? F.factor(pat, re, im) : cplx ? F.factor(re, im) : F.factor(re); o.factor.push(performance.now() - t); if (q === false || q.ok === false) throw new Error(`${k}: no factor`);
  t = performance.now(); if (proto || cplx) F.solve(b, bi); else F.solve(b); o.solve.push(performance.now() - t); if (proto) { o.front.push(q.frontMs); o.join.push(q.joinMs); best[k] = { front: Array.from(F.frontMs, (v) => +v.toFixed(4)), join: Array.from(F.joinMs, (v) => +v.toFixed(4)) }; }
}
for (const k of kinds) { const o = ms.get(k), f = mid(o.factor), v = mid(o.solve); console.log(JSON.stringify({ name, sim: M.meta.sim, h: M.meta.h, n: pat.n, complex: cplx, order, kind: k, stored: sym.nnzLStored, front: sym.maxFront, stack: updateStackSize(sym), factorMs: +f.toFixed(0), least: +Math.min(...o.factor).toFixed(0), most: +Math.max(...o.factor).toFixed(0), GFlops: +(flops / f / 1e6).toFixed(1), ...(o.front.length ? { frontMs: +mid(o.front).toFixed(0), joinMs: +mid(o.join).toFixed(0), frontGFlops: +(flops / mid(o.front) / 1e6).toFixed(1) } : {}), solveMs: +v.toFixed(0), solveGFlops: +(((cplx ? 16 : 4) * sym.nnzL) / v / 1e6).toFixed(1) })); }
if (arg('save')) writeFileSync(arg('save'), JSON.stringify({ name, complex: cplx, n: pat.n, superStart: Array.from(sym.superStart), Sp: Array.from(sym.Sp), superParent: Array.from(sym.superParent), times: best }));
