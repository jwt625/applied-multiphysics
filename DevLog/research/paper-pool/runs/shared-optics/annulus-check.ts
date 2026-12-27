// SPDX-License-Identifier: GPL-3.0-or-later
// Exact resonances of a silicon ring between two metal walls (radii 1.28 and 1.72 um), no variation along the height,
// field in the ring plane: H'' + H'/r + (k^2 - m^2/r^2) H = 0 with H' = 0 at both walls, k = 2 pi n(L)/L, n from the
// material library. Prints the resonance nearest 1540 nm and the spacing to its neighbours. Run from the repo root:
//   node DevLog/research/paper-pool/runs/shared-optics/annulus-check.ts
import { prepareRun } from '../../../../../packages/physics/src/index.ts';
import { root } from './wavelength-root.ts';

const A = 1.28, B = 1.72;
function slope(k: number, m: number): number {   // H'(B) for H(A) = 1, H'(A) = 0; k in 1/um; Runge-Kutta
  const N = 4000, h = (B - A) / N, g = (r: number, y: number, v: number): number => -v / r - (k * k - m * m / (r * r)) * y;
  let y = 1, v = 0;
  for (let i = 0; i < N; i++) {
    const r = A + i * h, k1 = v, l1 = g(r, y, v), k2 = v + h * l1 / 2, l2 = g(r + h / 2, y + h * k1 / 2, k2), k3 = v + h * l2 / 2, l3 = g(r + h / 2, y + h * k2 / 2, k3), k4 = v + h * l3, l4 = g(r + h, y + h * k3, k4);
    y += h * (k1 + 2 * k2 + 2 * k3 + k4) / 6; v += h * (l1 + 2 * l2 + 2 * l3 + l4) / 6;
  }
  return v;
}
/** Lowest k for order m: the field without a node, k between m/B and m/A. */
function kOf(m: number): number {
  let lo = m / B, hi = lo; const f0 = slope(lo, m);
  while (slope(hi, m) * f0 > 0) { lo = hi; hi *= 1.005; }
  for (let i = 0; i < 60; i++) { const c = (lo + hi) / 2; if (slope(c, m) * f0 > 0) lo = c; else hi = c; }
  return (lo + hi) / 2;
}
const spec = (l: number) => ({
  schema: 'amp-spec/0', id: 'indices', title: 'indices', params: {},
  geometry: { dim: 2, features: [{ id: 'a', type: 'rect', settings: { size: ['1 um', '1 um'], center: ['0 um', '0 um'] } }] },
  materials: [{ id: 'Si', ref: 'materials/silicon', T: { value: 293, unit: 'K' }, select: ['dom:a'] }],
  physics: [{ id: 'ewg', type: 'em-modes', select: ['dom:a'], settings: { order: 1 }, bcs: [] }],
  mesh: { size: { hmax: '1 um' } }, studies: [{ id: 'm', type: 'mode', physics: ['ewg'], settings: { wavelength: { value: l * 1e6, unit: 'um' }, nModes: 1 } }],
});
const n = async (l: number): Promise<number> => (await prepareRun({ spec: spec(l) })).materials.Si!.n!;
const line = (m: number): Promise<number> => { const k = kOf(m); return root(async (l) => l * 1e6 - 2 * Math.PI * (await n(l)) / k, 1.54e-6, 1.55e-6, 1e-14); };
const all: Array<[number, number]> = [];
for (let m = 14; m < 26; m++) { const k = kOf(m), guess = 2 * Math.PI * 3.4766 / k; if (guess > 1.35 && guess < 1.75) all.push([m, 1e9 * await line(m)]); }
all.sort((a, b) => Math.abs(a[1] - 1540) - Math.abs(b[1] - 1540));
const [m, near] = all[0]!, at = (q: number): number => all.find((x) => x[0] === q)![1];
console.log({ order: m, line: near, spacing: at(m - 1) - near, spacing_short: near - at(m + 1) });
