// SPDX-License-Identifier: GPL-3.0-or-later
// Leaning walls (level maps) in a driven wave: a tilted metal plate in a wave along z scatters like a level plate in the
// same wave turned by the tilt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C0, mm, rect, runSpec, stackSpec } from './em3d-common.ts';

test('a metal plate tilted by a level map scatters like the level plate in the turned wave', async () => {
  const f = C0 / 0.1, W = 80, tilt = (20 * Math.PI) / 180, X = 80, Y = 75, P = 40;
  const model = (w: number, dir: number[], rise: number) => {
    // drawn: half of the plate (cut at y = 0) and lines at its sides through the whole space, where the level bends
    const b = w / 2, slabs = [rect('q1', [-X - P, -X], [0, Y + P]), rect('q2', [X, X + P], [0, Y + P]), rect('q3', [-X, -b], [Y, Y + P]), rect('q4', [-b, b], [Y, Y + P]), rect('q5', [b, X], [Y, Y + P])], air = [rect('a1', [-X, -b], [0, Y]), rect('a2', [b, X], [0, Y]), rect('a3', [-b, b], [W / 2, Y]), rect('plate', [-b, b], [0, W / 2])];
    const all = [...slabs, ...air].map((r) => r.id), lid = [...slabs, ...air].map((r) => ({ ...r, id: `${r.id}x` })), ends = lid.map((r) => r.id);
    const m = stackSpec({ f, hmax: 22, features: [...slabs, ...air, ...lid], layers: [['p0', P, ends, 2], ['under', 55, all, 3], ['over', 55, all, 3], ['p1', P, ends, 2]],
      bcs: [{ id: 'sy', type: 'pec', select: ['q1', 'q2', 'a1', 'a2', 'plate'].flatMap((r) => [`bnd:${r}.bottom`, `bnd:${r}x.bottom`]), settings: { symmetry: true } }, { id: 'metal', type: 'pec', select: ['bnd:plate.over.bottom'] },
        { id: 'o', type: 'pml', select: [...ends, ...slabs.map((r) => r.id)].map((r) => `dom:${r}`) }, { id: 'w', type: 'plane-wave', select: ['dom:st'], settings: { direction: dir, polarization: [0, 1, 0], amplitude: '1 V/m' } }] });
    if (rise) m.geometry.features.at(-1).settings.map = [{ at: 'under.top', z: [[-X, 0], [-w / 2, -rise], [w / 2, rise], [X, 0]].map((p) => p.map(mm)) }];
    return m;
  };
  const level = await runSpec(model(W, [-Math.sin(tilt), 0, -Math.cos(tilt)], 0)), tilted = await runSpec(model(W * Math.cos(tilt), [0, 0, -1], (W / 2) * Math.sin(tilt)));
  // plate turned from x towards +z by the tilt: seen from the plate both waves arrive at the same angle
  const off = (n: string) => tilted.v(n) / level.v(n) - 1;
  // measured: 1.1e-3, 7e-4, 2.3e-3 and 7e-3 (backscatter)
  assert.ok(Math.abs(off('sigma_sca')) < 4e-3 && Math.abs(off('sigma_ext')) < 4e-3 && Math.abs(off('rcs_fwd')) < 6e-3 && Math.abs(off('rcs_back')) < 0.015, ['sigma_sca', 'sigma_ext', 'rcs_fwd', 'rcs_back'].map(off).join(' '));
});
