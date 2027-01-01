// SPDX-License-Identifier: GPL-3.0-or-later
// Faces, layers and points of a body, as they are chosen in its picture, in mesh.refine: the sketch below them is refined.
// Names of the sketch keep their meaning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh } from '@amp/geom';
import { meshFromSpec } from '../src/spec.ts';

const body = (refine: unknown[], last: object) => ({
  params: {}, mesh: { size: { hmax: '10 mm' }, refine },
  geometry: { dim: 3, features: [
    { id: 'plate', type: 'rect', settings: { size: ['40 mm', '40 mm'], center: ['30 mm', '0 mm'] } },
    { id: 'pin', type: 'circle', settings: { center: ['30 mm', '0 mm'], radius: '8 mm' } },
    { id: 'rest', type: 'difference', settings: { base: 'plate', tools: ['pin'], keepTools: true } }, last] },
});
const stack = { id: 'st', type: 'extrude', settings: { layers: [{ id: 'low', thickness: '5 mm', sketch: ['rest', 'pin'] }, { id: 'up', thickness: '5 mm', sketch: ['pin'] }] } };
const ring = { id: 'ring', type: 'revolve', settings: { sketch: ['rest', 'pin'], angle: '90 deg' } };
const made = (select: string[], last: object = stack): Mesh => meshFromSpec(body(select.length ? [{ select, h: '1 mm' }] : [], last));
const same = (a: Mesh, b: Mesh) => { assert.deepEqual(a.nodes, b.nodes); assert.deepEqual(a.cells.conn, b.cells.conn); };
const count = (m: Mesh) => m.cells.domain.length;

test('a wall of an extrusion refines its curve, like the name of the curve', () => {
  const by = made(['bnd:pin.edge']);
  same(made(['bnd:pin.edge.up']), by);
  same(made(['bnd:pin.edge.low', 'bnd:pin.edge.up']), by);
  assert.ok(count(by) > 1.5 * count(made([])));
});

test('a cap or a body of one layer refines the area below it', () => {
  const area = made(['dom:pin']);
  same(made(['bnd:pin.up.top']), area);
  same(made(['dom:pin.up']), area);
  assert.notDeepEqual(made(['bnd:rest.low.top']).nodes, area.nodes);
});

test('a corner of an extrusion refines the point of the sketch', () => same(made(['pnt:plate.p0.low.top']), made(['pnt:plate.p0'])));

test('sides and ends of a turned body', () => {
  same(made(['bnd:pin.edge.ring'], ring), made(['bnd:pin.edge'], ring));
  same(made(['bnd:pin.ring.start'], ring), made(['dom:pin'], ring));
  same(made(['dom:pin.ring'], ring), made(['dom:pin'], ring));
});

test('a name that the body does not have is refused', () => assert.throws(() => made(['bnd:pin.edge.middle']), /'bnd:pin.edge.middle' matches no boundary/));

test('a single cylinder takes a refinement on its faces, the growth and the budget; without them its mesh stays', () => {
  const rod = (mesh: Record<string, unknown>, axis = 'z') => meshFromSpec({ params: {}, geometry: { dim: 3, features: [{ id: 'rod', type: 'cylinder', settings: { radius: '1 mm', height: '2 mm', base: ['0 mm', '0 mm', '0 mm'], axis } }] }, mesh: { size: { hmax: '0.5 mm' }, ...mesh } });
  const at = (select: string, h = '0.1 mm') => ({ refine: [{ select: [select], h }] }), plain = rod({});
  for (const axis of ['z', 'x']) for (const s of ['bnd:rod.side', 'bnd:rod.top', 'dom:rod']) assert.ok(rod(at(s), axis).cells.domain.length > 2 * plain.cells.domain.length, `${s} ${axis}`);
  assert.ok(rod(at('bnd:rod.side')).cells.domain.length < rod(at('bnd:rod.top')).cells.domain.length);
  assert.ok(rod({ size: { hmax: '0.5 mm', grading: 0.1 }, ...at('bnd:rod.side') }).cells.domain.length > rod({ size: { hmax: '0.5 mm', grading: 1 }, ...at('bnd:rod.side') }).cells.domain.length);
  assert.throws(() => rod({ ...at('bnd:rod.side'), budget: { maxNodes: 50 } }), /can be built in a sketch/);
  assert.throws(() => rod(at('bnd:rod.lid')), /rod\.lid/);
});
