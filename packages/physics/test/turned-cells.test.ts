// SPDX-License-Identifier: GPL-3.0-or-later
// A curved mesh cell that is turned over must stop every 3D solver, not give a number (2026-12-28).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../src/index.ts';

type Any = Record<string, unknown>;
const um = (v: number) => `${v} um`, wall = (s: string) => `bnd:c.${s}`;
const eigen = (p: string[], more: Any = {}) => ({ id: 'st', type: 'eigen', physics: p, settings: { nModes: 2, ...more } }), still = (p: string[]) => ({ id: 'st', type: 'stationary', physics: p });
const CASES: Record<string, { physics: Any[]; study: Any; couplings?: Any[] }> = {
  heat: { physics: [{ id: 'p', type: 'heat', bcs: [{ id: 'a', type: 'temperature', select: [wall('left')], settings: { T: '300 K' } }] }], study: still(['p']) },
  electrostatics: { physics: [{ id: 'p', type: 'electrostatics', bcs: [{ id: 'a', type: 'terminal', select: [wall('left')] }, { id: 'b', type: 'ground', select: [wall('right')] }] }], study: still(['p']) },
  currents: { physics: [{ id: 'p', type: 'currents', bcs: [{ id: 'a', type: 'terminal', select: [wall('left')], settings: { V: '1 V' } }, { id: 'b', type: 'ground', select: [wall('right')] }] }], study: still(['p']) },
  'elastic at rest': { physics: [{ id: 'p', type: 'elastic', settings: { model: '3d' }, bcs: [{ id: 'a', type: 'fixed', select: [wall('left')] }] }], study: still(['p']) },
  'elastic modes': { physics: [{ id: 'p', type: 'elastic', settings: { model: '3d' }, bcs: [{ id: 'a', type: 'fixed', select: [wall('left')] }] }], study: eigen(['p']) },
  'elastic cell': { physics: [{ id: 'p', type: 'elastic', settings: { model: '3d' }, bcs: [{ id: 'a', type: 'periodic', select: [wall('left'), wall('right')], settings: { k: 0.3 } }] }], study: eigen(['p']) },
  'piezoelectric cell': { physics: [{ id: 'p', type: 'elastic', settings: { model: '3d' }, bcs: [{ id: 'a', type: 'periodic', select: [wall('left'), wall('right')], settings: { k: 0.3 } }] }, { id: 'v', type: 'electrostatics' }], couplings: [{ id: 'z', type: 'piezoelectric', from: 'p', to: 'v' }], study: eigen(['p', 'v']) },
  acoustics: { physics: [{ id: 'p', type: 'acoustics' }], study: eigen(['p']) },
  'light, closed cavity': { physics: [{ id: 'p', type: 'emw', bcs: [{ id: 'a', type: 'pec', select: ['bnd:c.left', 'bnd:c.right', 'bnd:c.top', 'bnd:c.bottom', 'bnd:s.bottom', 'bnd:s.top'] }] }], study: eigen(['p']) },
  'light, driven': { physics: [{ id: 'p', type: 'emw', bcs: [{ id: 'a', type: 'port', select: [wall('left')], settings: { excite: true } }, { id: 'w', type: 'pec', select: ['bnd:c.right', 'bnd:c.top', 'bnd:c.bottom', 'bnd:s.bottom', 'bnd:s.top'] }] }], study: { id: 'st', type: 'frequency', physics: ['p'], settings: { values: ['200 THz'] } } },
  'light, periodic cell': { physics: [{ id: 'p', type: 'emw', bcs: [{ id: 'a', type: 'periodic', select: [wall('left'), wall('right')], settings: { k: 0.5 } }] }], study: eigen(['p']) },
};
for (const [name, c] of Object.entries(CASES)) test(`${name}: a turned cell stops the run`, async () => {
  const spec = { schema: 'amp-spec/0', id: 't', title: 't', geometry: { dim: 3, features: [{ id: 'c', type: 'rect', settings: { size: [um(1), um(1)], center: [um(0), um(0)] } }, { id: 'o', type: 'circle', settings: { center: [um(0), um(0)], radius: um(0.25) } }, { id: 'g', type: 'difference', settings: { base: 'c', tools: ['o'], keepTools: false } }, { id: 's', type: 'extrude', settings: { z0: um(0), layers: [{ id: 'l', thickness: um(0.5), sketch: ['g'], nz: 1 }] } }] },
    materials: [{ id: 'M', select: ['dom:s'], override: { k: '1 W/(m K)', eps_r: 2, sigma: '1 S/m', rho: '1000 kg/m^3', c: '1000 m/s', mu_r: 1, C: { symmetry: 'hexagonal-6mm', unit: 'Pa', components: { C11: 3e9, C12: 1e9, C13: 1e9, C33: 3e9, C44: 1e9 } }, e_piezo: { symmetry: 'hexagonal-6mm', unit: 'C/m^2', components: { e31: 0.1, e33: 0.1, e15: 0.1 } } } }],
    physics: c.physics.map((q) => ({ ...q, select: ['dom:s'] })), ...(c.couplings ? { couplings: c.couplings } : {}), mesh: { size: { hmax: um(0.4) } }, studies: [c.study] };
  const p = await prepareRun(spec as never), m = p.mesh;
  assert.equal(m.cells.type, 'tet10');
  assert.ok((await runStudy(p)).stats, 'the sound mesh runs');
  // the middle of one side goes past an opposite corner
  const X = m.nodes, C = m.cells.conn, at = (n: number, d: number) => X[3 * n + d]!;
  let t = 0; while (![0, 1, 2].every((d) => Math.abs(at(C[10 * t + 4]!, d) - 0.5 * (at(C[10 * t]!, d) + at(C[10 * t + 1]!, d))) < 1e-15)) t++;
  const was = X.slice();
  for (let d = 0; d < 3; d++) X[3 * C[10 * t + 4]! + d] = at(C[10 * t + 4]!, d) + 1.5 * (at(C[10 * t + 2]!, d) - at(C[10 * t + 4]!, d));
  // meshes are kept between runs: put the nodes back
  try { await assert.rejects(async () => runStudy(p), /turned over|turns a mesh cell over/); } finally { X.set(was); }
});
