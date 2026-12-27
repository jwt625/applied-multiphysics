// SPDX-License-Identifier: GPL-3.0-or-later
// Exact values of the known-answer tests that need the material library: matching wavelengths of an infinitely wide
// lithium niobate film (800 nm, oxide on both sides). Run from the repo root:
//   node DevLog/research/paper-pool/runs/shared-optics/slab-check.ts
import { prepareRun } from '../../../../../packages/physics/src/index.ts';
import { root } from './wavelength-root.ts';
import { slabIndex } from './slab.ts';

const spec = (lambda: number) => ({
  schema: 'amp-spec/0', id: 'indices', title: 'indices', params: {},
  geometry: { dim: 2, features: [{ id: 'a', type: 'rect', settings: { size: ['1 um', '1 um'], center: ['0 um', '0 um'] } }, { id: 'b', type: 'rect', settings: { size: ['1 um', '1 um'], center: ['1 um', '0 um'] } }] },
  materials: [{ id: 'LN', ref: 'materials/linbo3-congruent', T: { value: 294.15, unit: 'K' }, select: ['dom:a'] }, { id: 'SiO2', ref: 'materials/sio2-thermal-oxide', T: { value: 293.15, unit: 'K' }, select: ['dom:b'] }],
  physics: [{ id: 'ewg', type: 'em-modes', select: ['dom:a', 'dom:b'], settings: { order: 1, crystals: [{ material: 'LN', cut: 'x', propagation: 'y' }] }, bcs: [] }],
  mesh: { size: { hmax: '1 um' } }, studies: [{ id: 'm', type: 'mode', physics: ['ewg'], settings: { wavelength: { value: lambda * 1e6, unit: 'um' }, nModes: 1 } }],
});
const n = async (l: number): Promise<number> => {
  const m = (await prepareRun({ spec: spec(l) })).materials, ne = m.LN!['n.par']!, no = m.SiO2!.n!, c: [number, number] = [no * no, 0];
  return slabIndex({ eps: [[ne * ne, 0], c, c], halfCore: 0.4e-6, gap: 0, lambda: l, pol: 'TE' }, ne, no)[0];
};
const P = 475e-9, p = 775e-9;
console.log('harmonic process, L in nm:', 2e9 * await root(async (l) => l / (await n(l)) - P, 0.98e-6, 1.01e-6, 1e-14));
const np = await n(p);
console.log('difference process, signal in nm:', 1e9 * await root(async (s) => np / p + (await n(s)) / s - (await n(1 / (1 / p - 1 / s))) * (1 / p - 1 / s) - 1 / P, 2.0e-6, 2.2e-6, 1e-14));
