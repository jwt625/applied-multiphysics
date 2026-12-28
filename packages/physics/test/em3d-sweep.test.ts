// SPDX-License-Identifier: GPL-3.0-or-later
// Sweep of the driven 3D waves from a few full solutions (em3d/reduced.ts) against a full solution at every frequency.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { c, rect, runSpec, stackSpec } from './em3d-common.ts';

// line between two plates with a stub that is short at its end, a filling with loss, one side open; ports of 150 ohm
const f = Array.from({ length: 21 }, (_, i) => (10 + 2 * i) * 1e9);
const line = (settings: object, port: object = { mode: 'lumped', direction: 'z', Z0: '150 ohm' }) => stackSpec({ features: [rect('p', [0, 6], [0, 1]), rect('s', [2, 3], [1, 2.5]), rect('o', [0, 6], [-1, 0])], layers: [['g', 0.4, ['p', 's', 'o']]], hmax: 1, f, settings,
  materials: [{ id: 'fill', select: ['dom:p', 'dom:s'], override: { eps_r: { value: 4.5, unit: '1' }, sigma: { value: 0.05, unit: 'S/m' } } }, { id: 'air', select: ['dom:o'], override: { eps_r: { value: 1, unit: '1' } } }],
  bcs: [{ id: 'm', type: 'pec', select: ['p', 's', 'o'].flatMap((n) => [`bnd:${n}.g.bottom`, `bnd:${n}.g.top`]).concat('bnd:s.top.g') }, { id: 'open', type: 'scattering', select: ['bnd:o.bottom.g'] },
    { id: 'wall', type: 'impedance', select: ['bnd:s.left.g'], settings: { sigma: '1e4 S/m' } }, { id: 'p1', type: 'port', select: ['bnd:p.left.g'], settings: port }, { id: 'p2', type: 'port', select: ['bnd:p.right.g'], settings: port }] });

test('a sweep from a few full solutions gives S, powers and fields of the full one', async () => {
  const all = await runSpec(line({})), few = await runSpec(line({ sweep: 'reduced' }));
  const n = few.stats.solvedFrequencies as number, swing = f.map((_, i) => all.v(`S21_abs_${i}`));
  assert.ok(n < f.length - 4, `${n} full solutions`); assert.ok(Math.max(...swing) - Math.min(...swing) > 0.3);
  assert.match((few.notes ?? []).join(' '), new RegExp(`sweep: ${n} of 21 frequencies solved in full`));
  let worst = 0;
  f.forEach((_, i) => {
    for (const s of ['S11', 'S21', 'S12', 'S22']) worst = Math.max(worst, c.abs(c.sub([all.v(`${s}_re_${i}`), all.v(`${s}_im_${i}`)], [few.v(`${s}_re_${i}`), few.v(`${s}_im_${i}`)])));
    for (const p of ['P_loss', 'P_wall', 'P_open', 'P_rest_1']) assert.ok(Math.abs(all.v(`${p}_${i}`) - few.v(`${p}_${i}`)) < 1e-3, `${p} at ${f[i]}`);
    assert.ok(Math.abs(few.v(`P_balance_${i}`)) < 1e-3);
  });
  assert.ok(worst < 1e-6, `largest difference of S ${worst}`);
});

test('a sweep from a few full solutions is refused for ports with modes', async () => {
  await assert.rejects(runSpec(line({ sweep: 'reduced' }, { mode: 'numeric' })), /sweep: reduced works with lumped ports.*'p1' is a port with modes/);
});
