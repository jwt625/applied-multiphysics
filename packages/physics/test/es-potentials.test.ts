// SPDX-License-Identifier: GPL-3.0-or-later
// Electrostatics: the potential of a model without terminals is `V`, as the result list says; beside terminals `V` stays
// the potential at 1 V on each of them and the given potentials are `V_applied`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../src/index.ts';

const model = (bcs: unknown[]) => ({
  schema: 'amp-spec/0', id: 'plates', title: 'two plates',
  geometry: { dim: 2, features: [{ id: 'gap', type: 'rect', settings: { center: ['5 mm', '1 mm'], size: ['10 mm', '2 mm'] } }] },
  materials: [{ id: 'air', select: ['dom:gap'], override: { eps_r: 1 } }],
  physics: [{ id: 'es', type: 'electrostatics', select: ['dom:gap'], bcs }],
  mesh: { size: { hmax: '1 mm' } }, studies: [{ id: 's', type: 'stationary', physics: ['es'] }],
});
const fields = async (bcs: unknown[]) => {
  const sol = await runStudy(await prepareRun({ spec: model(bcs), physicsId: 'es', studyId: 's' }), {});
  return sol.fields.map((f) => ({ name: f.name, hi: Math.max(...Array.from(f.data as Float64Array)) }));
};
const g = { id: 'g', type: 'ground', select: ['bnd:gap.bottom'] };

test('given potentials only: the field is V', async () => {
  const f = await fields([g, { id: 'up', type: 'potential', select: ['bnd:gap.top'], settings: { V: '5 V' } }]);
  assert.deepEqual(f.map((x) => x.name), ['V']);
  assert.ok(Math.abs(f[0]!.hi - 5) < 1e-12);
});

test('beside a terminal the given potentials keep their own name', async () => {
  const f = await fields([g, { id: 't', type: 'terminal', select: ['bnd:gap.top'] }, { id: 'side', type: 'potential', select: ['bnd:gap.left'], settings: { V: '3 V' } }]);
  assert.deepEqual(f.map((x) => x.name), ['V', 'V_applied']);
  assert.ok(Math.abs(f[0]!.hi - 1) < 1e-12 && Math.abs(f[1]!.hi - 3) < 1e-12);
});
