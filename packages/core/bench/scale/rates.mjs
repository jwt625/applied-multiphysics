// SPDX-License-Identifier: GPL-3.0-or-later
// Flop rate of one core: the most it can do in WebAssembly, one dense front with the engine's kernels and with the
// prototype, by size (DevLog-100, job 0C, question 2). Run in a timing slot.
//   node packages/core/bench/scale/rates.mjs [--part peak|fronts|shape|all] [--runs 5]
import { DenseFront } from './dense.mjs';
import { Factor } from './mf.mjs';
import { SupernodalLDLT } from '../../src/la/ldlt.mjs';
import { WasmComplexLDLT } from '../../src/la/ldlt-wasm.mjs';
import { BlockedComplexLDLT } from '../../src/la/ldlt-blocked.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; }, part = arg('part', 'all'), runs = Number(arg('runs', 5));
const show = (name, v) => { v.sort((a, b) => a - b); console.log(`${name.padEnd(52)} median ${v[v.length >> 1].toFixed(1)}  least ${v[0].toFixed(1)}  most ${v.at(-1).toFixed(1)} GFlop/s`); };
if (part === 'peak' || part === 'all') for (const bits of [64, 32]) for (const fma of [false, true]) {
  const K = new DenseFront(64, { bits, fma }), n = 200000, v = []; K.F[0] = 1.0000001; K.F[1] = 1e-9; for (let i = 0; i < 400; i++) K.ex.peak(0, 20000);
  for (let r = 0; r < 9; r++) { const t = performance.now(); for (let i = 0; i < 20; i++) K.ex.peak(0, n); v.push((20 * n * 20 * K.lanes * (fma ? 2 : 1)) / (performance.now() - t) / 1e6); }
  show(`registers only, ${bits} bit, ${fma ? 'fused' : 'mul and add apart'}`, v);
}
/** one front as a whole matrix: m rows, nc pivots */
function one(m, nc) {
  const lowerP = new Int32Array(nc + 1), lowerI = new Int32Array(m * nc - (nc * (nc - 1)) / 2); let q = 0; for (let j = 0; j < nc; j++) { for (let i = j; i < m; i++) lowerI[q++] = i; lowerP[j + 1] = q; }
  const val = new Float64Array(q), im = new Float64Array(q); for (let p = 0, j = 0; j < nc; j++) for (; p < lowerP[j + 1]; p++) { val[p] = lowerI[p] === j ? m : 0.3 * Math.sin(p); im[p] = 0.3 * Math.cos(p); }
  const P = new Int32Array(m + 1).fill(q); P.set(lowerP); let flops = 0; for (let c = 0; c < nc; c++) flops += (m - c) ** 2;
  return { val, im, flops, sym: { n: m, nsuper: 1, superStart: Int32Array.of(0, nc), Sp: Int32Array.of(0, m), Si: Int32Array.from({ length: m }, (_, i) => i), Lxp: Float64Array.of(0, m * nc), lowerP: P, lowerI, lowerSrc: Int32Array.from({ length: q }, (_, i) => i), childHead: Int32Array.of(-1), childNext: Int32Array.of(-1), maxFront: m, nnzL: q } };
}
const kinds = [
  ['today real 64', false, (s) => new SupernodalLDLT(s)], ['today complex 64', true, (s) => new WasmComplexLDLT(s)], ['plain JavaScript complex 64', true, (s) => new BlockedComplexLDLT(s)],
  ...[false, true].flatMap((cplx) => [64, 32].flatMap((bits) => [false, true].map((fma) => [`blocked ${cplx ? 'complex' : 'real'} ${bits}${fma ? ' fused' : ''}`, cplx, (s) => new Factor(s, { bits, cplx, fma })]))),
];
if (part === 'fronts' || part === 'all') for (const [m, nc] of [[24, 8], [48, 16], [100, 32], [200, 64], [400, 200], [800, 400], [1600, 800], [3000, 1200]]) {
  const A = one(m, nc);
  for (const [name, cplx, make] of kinds) {
    if (m > 1600 && name.includes('JavaScript')) continue;
    const F = make(A.sym), fl = A.flops * (cplx ? 4 : 1), rep = Math.max(1, Math.round(1e8 / fl)), v = [], go = () => (F instanceof Factor ? F.factor(null, A.val, A.im) : cplx ? F.factor(A.val, A.im) : F.factor(A.val));
    for (let i = 0; i < Math.min(rep * 2, 400); i++) go();
    for (let r = 0; r < runs; r++) { const t = performance.now(); for (let i = 0; i < rep; i++) go(); v.push((rep * fl) / (performance.now() - t) / 1e6); }
    show(`front ${m} x ${nc}, ${name}`, v);
  }
}
if (part === 'shape') for (const [cplx, bits] of [[false, 64], [false, 32], [true, 64]]) for (const nv of cplx ? [1, 2, 3] : [2, 3, 4, 5]) for (const nb of [64, 128, 192]) {
  const m = 1600, nc = 800, A = one(m, nc), F = new Factor(A.sym, { bits, cplx, fma: true }); F.K = new DenseFront(m, { bits, cplx, fma: true, nv, nb }); const v = []; for (let r = 0; r < 4; r++) { const t = performance.now(); F.factor(null, A.val, A.im); v.push((A.flops * (cplx ? 4 : 1)) / (performance.now() - t) / 1e6); } v.shift(); show(`${cplx ? 'complex' : 'real'} ${bits} fused, tile of ${nv} vectors, panel ${nb}`, v);
}
