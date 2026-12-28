// SPDX-License-Identifier: GPL-3.0-or-later
// A field between two leaning walls: heat between two cones with one apex, T a function of the polar angle alone
// (lane solids-a, 2026-12-28).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStack } from '@amp/geom';
import { meshStack } from '@amp/mesh';
import { solveHeat } from '../src/heat/index.ts';
import { nCells } from '../src/common/mesh.ts';

test('heat between two cones with a common apex: heat flow and temperature of the closed form', async () => {
  // apex at z = 0, layer from z = 1 to 2 m; the outline is drawn at the bottom, radii z tan(angle)
  const A = (20 * Math.PI) / 180, B = (45 * Math.PI) / 180, k = 3, L = (t: number) => Math.log(Math.tan(t / 2)), D = L(B) - L(A);
  const st = buildStack({ id: 's', z0: 1, layers: [{ id: 'f', thickness: 1, nz: 3, drawn: 'bottom', slopes: [{ of: 'ring', angle: B, walls: ['big.edge'] }, { of: 'ring', angle: -A, walls: ['hole.edge'] }],
    features: [{ id: 'big', type: 'circle', c: [0, 0], r: Math.tan(B) }, { id: 'hole', type: 'circle', c: [0, 0], r: Math.tan(A) }, { id: 'ring', type: 'difference', target: 'big', tools: ['hole'] }] }] });
  const m = meshStack(st, { mesh2d: { hmax: 0.2 }, order: 2 }), ids = m.entities.boundaries.map((b) => b.id), named = (s: string) => ids.filter((i) => i.includes(s));
  const T = (x: ArrayLike<number>) => (L(Math.atan2(Math.hypot(x[0]!, x[1]!), x[2]!)) - L(A)) / D;
  // dT/dz on the caps: -sin(t) / r of dT/dt = 1 / (D sin t), so q into the body is -k / (r D) at the top and + at the bottom
  const cap = (s: number) => (x: ArrayLike<number>) => (-s * k) / (D * Math.hypot(x[0]!, x[1]!, x[2]!));
  const s = await solveHeat({ mesh: m, k: new Float64Array(nCells(m)).fill(k), balance: true, bcs: [
    { type: 'temperature', id: 'cold', select: named('hole.edge'), T: 0 }, { type: 'temperature', id: 'hot', select: named('big.edge'), T: 1 },
    { type: 'heat-flux', select: ['bnd:s.top'], q: cap(1) }, { type: 'heat-flux', select: ['bnd:s.bottom'], q: cap(-1) }] } as never);
  let e = 0; const F = s.fields.find((f) => f.name === 'T')!.data;
  for (let v = 0; v < F.length; v++) e = Math.max(e, Math.abs(F[v]! - T(m.nodes.subarray(3 * v, 3 * v + 3))));
  const P = (id: string) => s.scalars[`P_fixed_${id}`]!.value, flow = (t: number) => (2 * Math.PI * k) / (D * Math.cos(t));
  assert.ok(e < 4e-3, `temperature off by ${e}`);
  assert.ok(Math.abs(P('hot') / flow(B) - 1) < 2e-4 && Math.abs(-P('cold') / flow(A) - 1) < 2e-4, `${P('hot')} ${flow(B)}, ${P('cold')} ${flow(A)}`);
});
