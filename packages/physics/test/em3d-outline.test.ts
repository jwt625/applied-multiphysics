// SPDX-License-Identifier: GPL-3.0-or-later
// Lumped port whose sheet is a part of its faces: resistance of a flat sheet between two parallel edges, power, and what
// is refused. References: length / width for a rectangle; for a sheet with sloping sides, 6 mm wide at one plate and 2 mm
// at the other, 2 mm apart, 0.6435 of the sheet value (independent 2D solution with linear triangles, 0.63858, 0.64150 and
// 0.64271 on three grids, extrapolated).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rect, runSpec, stackSpec } from './em3d-common.ts';

type P = [number, number];
const slope: P[] = [[-3, 0], [3, 0], [1, 2], [-1, 2]], box: P[] = [[-1.5, 0], [1.5, 0], [1.5, 2], [-1.5, 2]];
/** Two plates 2 mm apart; an even sheet at x = 0 drives, the outlined one stands at x = 3 mm. */
const plates = (outline: P[] | null, o: { nz?: number; h?: number; f?: number; open?: boolean; metal?: P; x?: number } = {}) => {
  const y = [-4, -3, -1, 1, 3, 4], parts = y.slice(1).map((b, i) => rect(`s${i}`, [0, 3], [y[i]!, b])), each = (s: string) => parts.map((p) => `bnd:${p.id}.${s}`);
  const top = parts.filter((_, i) => !o.metal || (y[i]! >= o.metal[0] && y[i + 1]! <= o.metal[1])).map((p) => `bnd:${p.id}.a.top`);
  return runSpec(stackSpec({ features: parts, layers: [['a', 2, parts.map((p) => p.id), o.nz ?? 2]], hmax: o.h ?? 1, f: o.f ?? 1e8, bcs: [
    { id: 'm', type: 'pec', select: [...each('a.bottom'), ...top] }, ...(o.open ? [{ id: 'out', type: 'scattering', select: ['bnd:s0.bottom', 'bnd:s4.top'] }] : []),
    { id: 'p1', type: 'port', select: o.metal ? ['bnd:s2.left.a'] : each('left.a'), settings: { mode: 'lumped', direction: 'z', Z0: '50 ohm' } },
    { id: 'p2', type: 'port', select: each('right.a'), settings: { mode: 'lumped', direction: 'z', Z0: '50 ohm', ...(outline ? { outline: outline.map(([a, b]) => ({ value: [o.x ?? 3, a, b], unit: 'mm' })) } : {}) } }] }));
};
/** Resistance between the plates over the sheet value 50 ohm x area / length^2 at a frequency where the box is 0.005 wavelengths. */
const ratio = (s: Awaited<ReturnType<typeof plates>>, area: number): number => { const a = s.v('Zin_1_re'), b = s.v('Zin_1_im'); return (a * a + b * b) / a / ((50 * area) / 4); };

test('resistance of a part of the faces: a rectangle is exact, sloping sides converge to the plane solution', async () => {
  assert.ok(Math.abs(ratio(await plates(box), 6) / (2 / 3) - 1) < 5e-4);
  assert.ok(Math.abs(ratio(await plates(null), 16) / (2 / 8) - 1) < 5e-4 && Math.abs(ratio(await plates([[-4, 0], [4, 0], [4, 2], [-4, 2]]), 16) / (2 / 8) - 1) < 5e-4);
  const e: number[] = [];
  for (const [nz, h] of [[1, 1], [2, 1], [4, 0.5]] as const) e.push(ratio(await plates(slope, { nz, h }), 8) / 0.6435 - 1);
  assert.ok(e[0]! > -0.1 && Math.abs(e[1]!) < 0.04 && Math.abs(e[2]!) < 0.015 && Math.abs(e[2]!) < Math.abs(e[1]!), e.join(' '));
});

test('sloping sheet beside open space: reflected power, power in both sheets and radiated power make up the power sent in', async () => {
  const s = await plates(slope, { f: 20e9, open: true });
  const parts = [s.v('S11_abs') ** 2, s.v('S21_abs') ** 2 + s.v('P_rest_2'), s.v('P_rest_1'), s.v('P_open')];
  assert.ok(s.v('P_open') > 0.05 && parts[1]! > 0.05 && s.v('P_rest_2') > 0.005, parts.join(' '));
  assert.ok(Math.abs(parts.reduce((a, b) => a + b) - s.v('P_in')) < 1e-9 * s.v('P_in'), parts.join(' '));
});

test('an outline that leaves the faces, is not convex, not flat, or does not reach metal is refused', async () => {
  await assert.rejects(plates([[-5, 0], [5, 0], [1, 2], [-1, 2]]), /port 'p2': its outline leaves the selected faces \(they hold 9\d/);
  await assert.rejects(plates(slope, { x: 2.5 }), /its outline leaves the selected faces/);
  await assert.rejects(plates([[-3, 0], [3, 0], [0, 1], [1, 2], [-1, 2]]), /its outline must be convex/);
  await assert.rejects(plates([[-3, 0], [1, 2], [3, 0], [-1, 2]]), /its outline must be convex|enclose no area/);
  await assert.rejects(plates([[-3, 0], [3, 0], [1.5, 2], [-1.5, 2]], { metal: [-1, 1] }), /both ends of its outline must lie on conducting surfaces/);
  await assert.rejects(plates([[-3, 0], [3, 0], [1, 1.5], [-1, 1.5]]), /both ends of its outline must lie on conducting surfaces/);
});

test('cells of neighbouring layers that differ much in height are told, in one material only', async () => {
  const told = async (low: number, nz: number, eps: number) => (await runSpec(stackSpec({ features: [rect('g', [0, 2.54], [0, 1.27])], layers: [['a', low, ['g']], ['b', 1.2, ['g'], nz]], hmax: 0.6, f: 90e9,
    materials: [{ id: 'air', select: ['dom:g.b'], override: { eps_r: { value: 1, unit: '1' } } }, { id: 'low', select: ['dom:g.a'], override: { eps_r: { value: eps, unit: '1' } } }],
    bcs: [{ id: 'w', type: 'pec', select: ['bottom', 'right', 'top', 'left'].map((x) => `bnd:g.${x}`) }, ...['a.bottom', 'b.top'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:g.${e}`] }))] }))).notes!.filter((n) => /times as high/.test(n));
  const n = await told(0.1, 1, 1);
  assert.equal(n.length, 1); assert.match(n[0]!, /^warning: the cells of layer 'b' are 12 times as high as those of layer 'a' beside it \(1\.2 and 0\.10 mm\) in the same material; .*split 'b' into layers of rising thickness/);
  assert.deepEqual([await told(0.1, 1, 2), await told(0.1, 3, 1), await told(0.3, 1, 1)], [[], [], []]);
});
