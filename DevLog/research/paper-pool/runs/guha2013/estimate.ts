// SPDX-License-Identifier: GPL-3.0-or-later
// Effective-index estimate of the resonance drift (slab of each column, then slab of the columns), no finite elements.
// It gives the entries `simple` and the start values n_shift of setup.yaml. Run from the repo root:
//   node DevLog/research/paper-pool/runs/guha2013/estimate.ts
import { stackIndex } from '../shared-optics/stack.ts';
const e = (n: number): [number, number] => [n * n, 0];
const si = (l: number, T: number): number => 1.000273 * Math.sqrt(11.65168 + 1.02999 / l ** 2) + 1.8e-4 * T;
const ox = (l: number, T: number): number => 1.000273 * Math.sqrt(1 + [[0.6961663, 0.0684043], [0.4079426, 0.1162414], [0.8974794, 9.896161]].reduce((s, [b, c]) => s + b! * l * l / (l * l - c! * c!), 0)) + 1e-5 * T;
const co = (T: number): number => 2.35 - 1e-4 * T;
function index(w: number, pol: 'TE' | 'TM', l: number, T: number): number {
  const v = (layers: Array<[number, number]>, top: number): number => stackIndex({ eps: [e(ox(l, T)), ...layers.map((x) => e(x[0])), e(1)], d: layers.map((x) => x[1]), lambda: l, pol }, top, ox(l, T) + 1e-7)[0];
  const core = v([[si(l, T), 0.22], [co(T), 0.2]], si(l, T)), side = v([[co(T), 0.42]], co(T)), wing = v([[co(T), 0.2]], co(T));
  return stackIndex({ eps: [e(wing), e(side), e(core), e(side), e(wing)], d: [0.2, w, 0.2], lambda: l, pol: pol === 'TE' ? 'TM' : 'TE' }, core, wing + 1e-7)[0];
}
for (const pol of ['TE', 'TM'] as const) for (const w of [0.15, 0.2, 0.25, 0.35, 0.45]) {
  const n = index(w, pol, 1.55, 0), ng = n - 1.55 * (index(w, pol, 1.56, 0) - index(w, pol, 1.54, 0)) / 0.02;
  console.log(pol, w, 'index', n.toFixed(4), 'group', ng.toFixed(4), 'drift nm/K', (1550 / ng * (index(w, pol, 1.55, 10) - n) / 10).toFixed(5));
}
