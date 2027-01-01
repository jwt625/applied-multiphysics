// SPDX-License-Identifier: GPL-3.0-or-later
// A single cylinder is solved on the mesh that its refinement asks for, the same as in the picture of the mesh. Uniform heat
// Q with the side held at T0: the axis is Q R^2 / (4 k) warmer, in every section when the ends let no heat through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meshFromSpec } from '@amp/mesh/spec';
import { prepareRun, runStudy } from '../src/index.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const rod = (order: 1 | 2, mesh: object): Any => ({ schema: 'amp-spec/0', id: 'rod', title: 'rod', params: {},
  geometry: { dim: 3, features: [{ id: 'rod', type: 'cylinder', settings: { radius: '1 mm', height: '1 mm', base: ['0 mm', '0 mm', '0 mm'], axis: 'z' } }] },
  materials: [{ id: 's', override: { k: '1 W/(m*K)', rho: '1 kg/m^3', cp: '1 J/(kg*K)' }, select: ['dom:rod'] }],
  physics: [{ id: 'h', type: 'heat', select: ['dom:rod'], settings: { order }, bcs: [{ id: 'q', type: 'heat-source', select: ['dom:rod'], settings: { Q: '4e6 W/m^3' } }, { id: 'c', type: 'temperature', select: ['bnd:rod.side'], settings: { T: '300 K' } }] }],
  mesh: { size: { hmax: '0.5 mm' }, ...mesh }, studies: [{ id: 'st', type: 'stationary', physics: ['h'] }] });
const fine = { refine: [{ select: ['bnd:rod.side'], h: '0.1 mm' }] };
const solved = async (spec: Any, hFactor = 1) => {
  const ctx: Any = await prepareRun({ spec, library: null, hFactor } as Any), s: Any = await runStudy(ctx), T = s.fields.find((f: Any) => f.name === 'T').data as Float64Array;
  return { ctx, cells: ctx.mesh.cells.domain.length as number, rise: T.reduce((a, b) => Math.max(a, b), 0) - 300 };
};

for (const order of [1, 2] as const) test(`refinement on the side of a cylinder reaches the solve, order ${order}`, async () => {
  const a = await solved(rod(order, {})), b = await solved(rod(order, fine)), c = await solved(rod(order, fine), 0.5);
  assert.ok(b.cells > 3 * a.cells, `${a.cells} and ${b.cells} cells`);
  assert.equal(b.ctx.mesh.hash, meshFromSpec(rod(order, fine), { order }).hash);
  assert.equal(b.ctx.mesh.cells.type, order === 2 ? 'tet10' : 'tet4');
  assert.equal(c.cells, 8 * b.cells);
  // exact: Q R^2 / (4 k) = 1 K
  const off = [b, c].map((x) => Math.abs(x.rise - 1));
  assert.ok(off[1]! < off[0]! / 2 && off[1]! < 0.01, off.join(' '));
  assert.ok(!b.ctx.notes.some((x: string) => /no effect/.test(x)), b.ctx.notes.join('\n'));
});

test('without a refinement the cylinder keeps its mesh, and a setting for layers is named', async () => {
  const p: Any = await prepareRun({ spec: rod(2, { size: { hmax: '0.5 mm', maxLayerAspect: 3 } }), library: null } as Any), q: Any = await prepareRun({ spec: rod(2, {}), library: null } as Any);
  assert.equal(p.mesh.hash, q.mesh.hash);
  assert.ok(p.notes.some((x: string) => /no effect on this 3D geometry: the limit for thin layers/.test(x)));
  // a cell size along z is for boxes: the run stops and names it, with a refinement and without
  for (const more of [{}, fine]) await assert.rejects(async () => prepareRun({ spec: rod(2, { size: { hmax: '0.5 mm', hmaxZ: '0.1 mm' }, ...more }), library: null } as Any), /an element size along z works in geometries made of boxes only/);
});
