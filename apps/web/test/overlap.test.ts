// SPDX-License-Identifier: GPL-3.0-or-later
// Bodies that lie in each other while a model is being built: all drawn and pickable, the shared part outlined.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pictureMesh } from '../src/lib/engine/picture.ts';
import { loops, overlapSays } from '../src/lib/engine/overlap.ts';
import { along, bodiesAt } from '../src/lib/gfx/view-ops.ts';
import { Scene } from '../src/lib/post/scene.ts';
import { namesIn } from '../src/lib/state/pick.ts';
import { fitting, wordsOf } from '../src/lib/ui/names.ts';

type Shape = { id: string; type: string; settings: Record<string, unknown> };
const mm = (x: number) => `${x} mm`;
const box = (id: string, x: number, s = 1): Shape => ({ id, type: 'box', settings: { size: [mm(s), mm(s), mm(s)], center: [mm(x), '0 mm', '0 mm'] } });
const rect = (id: string, x: number, s = 1): Shape => ({ id, type: 'rect', settings: { size: [mm(s), mm(s)], center: [mm(x), '0 mm'] } });
const cyl = (id: string, x: number): Shape => ({ id, type: 'cylinder', settings: { radius: '0.3 mm', height: '2 mm', base: [mm(x), '0 mm', '-1 mm'], axis: 'z' } });
const draw = (dim: number, features: Shape[]) => pictureMesh({ geometry: { dim, features }, params: {}, materials: [], physics: [], studies: [], mesh: { size: {} } });
const pairs = (p: ReturnType<typeof draw>) => p.picture.overlap.map((o) => [o.a, o.b].sort().join(' ')).sort();
const span = (L: Float64Array, dim: number) => Array.from({ length: dim }, (_, k) => { const v = [...L].filter((_x, i) => i % dim === k).map((x) => x * 1e3); return [Math.min(...v), Math.max(...v)].map((x) => Math.round(x * 1e6) / 1e6); });
const whole = (p: ReturnType<typeof draw>) => { const m = p.mesh, n = m.nodes.length / m.dim; for (const a of [m.cells.conn, m.facets.conn]) for (const x of a) assert.ok(x >= 0 && x < n); assert.ok([...m.facets.boundary].every((b) => m.entities.boundaries[b])); assert.equal(new Set(m.cells.domain).size, m.entities.domains.length); };

test('flat shapes: every one is drawn, each pair is named once, with the outline of its shared part', () => {
	const p = draw(2, [rect('a', 0), rect('b', 0.5), rect('c', -0.5), rect('d', 0, 0.2)]);
	whole(p);
	assert.deepEqual(p.picture.left, []);
	assert.deepEqual(p.mesh.entities.domains.map((d) => d.id).sort(), ['dom:a', 'dom:b', 'dom:c', 'dom:d']);
	assert.deepEqual(pairs(p), ['a b', 'a c', 'a d', 'b d', 'c d']);
	assert.deepEqual(span(p.picture.overlap.find((o) => o.b === 'b' || (o.a === 'b' && o.b === 'a'))!.lines, 2), [[0, 0.5], [-0.5, 0.5]]);
	// the smallest is on top, and the ones behind it are found at the same place
	const at = bodiesAt(p.mesh, 0.05e-3, 0.01e-3).map((d) => p.mesh.entities.domains[d]!.id);
	assert.equal(at[0], 'dom:d'); assert.deepEqual([...at].sort(), ['dom:a', 'dom:b', 'dom:d']);
	for (const o of p.picture.overlap) for (const r of loops(o.lines)) assert.deepEqual(r.slice(0, 2), r.slice(-2), 'a closed outline');
});

test('a shape made from others, and what it is made from, stay together', () => {
	const p = draw(2, [rect('plate', 0, 0.5), rect('outer', 0, 3), rect('hole', 1, 0.2), { id: 'air', type: 'difference', settings: { base: 'outer', tools: ['hole'] } }]);
	assert.deepEqual(p.mesh.entities.domains.map((d) => d.id).sort(), ['dom:air', 'dom:plate']);
	assert.deepEqual(pairs(p), ['air plate']);
	const q = draw(2, [rect('big', 0, 3), rect('base', 0, 1), rect('hole', 0, 0.2), { id: 'ring', type: 'difference', settings: { base: 'base', tools: ['hole'] } }]);
	assert.deepEqual(q.mesh.entities.domains.map((d) => d.id).sort(), ['dom:big', 'dom:ring']);
});

test('boxes, cylinders and the parts of a layer', () => {
	const two = draw(3, [box('a', 0), box('b', 0.5)]);
	whole(two); assert.equal(two.mesh.cells.type, 'hex8'); assert.deepEqual(pairs(two), ['a b']);
	assert.deepEqual(span(two.picture.overlap[0]!.lines, 3), [[0, 0.5], [-0.5, 0.5], [-0.5, 0.5]]);
	const mixed = draw(3, [box('a', 0), cyl('b', 0.5)]);
	whole(mixed); assert.equal(mixed.mesh.cells.type, 'tet4'); assert.equal(mixed.mesh.entities.domains.length, 2);
	assert.deepEqual(span(mixed.picture.overlap[0]!.lines, 3).map((x) => x[1]), [0.5, 0.3, 0.5]);
	const layers = draw(3, [rect('a', 0), rect('b', 0.5), { id: 'e', type: 'extrude', settings: { layers: [{ id: 'l0', thickness: '1 mm', sketch: ['a', 'b'] }, { id: 'l1', thickness: '1 mm', sketch: ['a'] }] } }]);
	whole(layers);
	assert.deepEqual(layers.mesh.entities.domains.map((d) => d.id).sort(), ['dom:a.l0', 'dom:a.l1', 'dom:b.l0']);
	assert.deepEqual(span(layers.picture.overlap[0]!.lines, 3), [[0, 0.5], [-0.5, 0.5], [0, 1]]);
});

test('the order of the shapes does not matter: a cylinder before two boxes', () => {
	const at = (x: number, s: number, id: string): Shape => box(id, x, s), rod: Shape = { id: 'rod', type: 'cylinder', settings: { radius: '0.3 mm', height: '2 mm', base: ['0 mm', '0 mm', '-1 mm'], axis: 'z' } };
	for (const F of [[rod, at(0, 2, 'a'), at(1, 2, 'b')], [at(0, 2, 'a'), rod, at(1, 2, 'b')], [at(0, 2, 'a'), at(1, 2, 'b'), rod]]) {
		const p = draw(3, F);
		whole(p); assert.deepEqual(p.mesh.entities.domains.map((d) => d.id).sort(), ['dom:a', 'dom:b', 'dom:rod'], F.map((f) => f.id).join(' '));
	}
});

test('of two faces in one plane the same one is hit every time, whatever the rounding', () => {
	const pin: Shape = { id: 'pin', type: 'circle', settings: { radius: '1.5 mm', center: ['2.5 mm', '0 mm'] } };
	const m = draw(3, [rect('plate', 0, 6), pin, { id: 'e', type: 'extrude', settings: { layers: [{ id: 'l0', thickness: '1 mm', sketch: ['plate', 'pin'] }] } }]).mesh;
	const sc = new Scene(m), mid = (sc as unknown as { c0: number[] }).c0, E = { dom: m.entities.domains, bnd: m.entities.boundaries }, n = Math.hypot(0.5, 0.4, 0.75), d = [-0.5 / n, -0.4 / n, -0.75 / n];
	for (let i = 0; i < 40; i++) {
		const q = [1.3e-3 + 0.035e-3 * i, -0.7e-3 + 0.035e-3 * i, 1e-3].map((x, k) => x - mid[k]!), seen = new Set<string>();
		for (let j = 0; j < 12; j++) seen.add(along(E as never, sc.pick(q.map((x, k) => x - 0.03 * d[k]! + (((7 * j + 5 * k) % 12) / 12 - 0.5) * 1e-13) as never, d as never), 'dom').join());
		assert.equal(seen.size, 1, [...seen].join(' | '));
	}
});

test('bodies that only touch are no overlap, sketches over each other are only drawn', () => {
	for (const p of [draw(2, [rect('a', 0), rect('b', 1)]), draw(3, [box('a', 0), box('b', 1)])]) assert.deepEqual(p.picture.overlap, []);
	const s = draw(3, [rect('a', 0), rect('b', 0.5)]);
	assert.equal(s.picture.sketch, true); assert.deepEqual(s.picture.left, []); assert.deepEqual(s.picture.overlap, []); assert.equal(s.mesh.entities.domains.length, 2);
});

test('the words for a pair name what can be done with such bodies', () => {
	const o = { a: 'air', b: 'rod', lines: new Float64Array() };
	assert.match(overlapSays(o, { geometry: { dim: 2, features: [rect('air', 0), rect('rod', 0)] } }), /^lies in air: take one out/);
	assert.match(overlapSays(o, { geometry: { dim: 3, features: [box('air', 0), box('rod', 0)] } }), /only touch/);
});

test('a body in several parts is taken by its own name', () => {
	const p = draw(2, [rect('p', -2), rect('q', 2), { id: 'lo', type: 'union', settings: { inputs: ['p', 'q'] } }]), names = namesIn(p.mesh.entities);
	assert.deepEqual(p.mesh.entities.domains.map((d) => d.id), ['dom:lo#1', 'dom:lo#2']);
	assert.deepEqual(wordsOf('lo', names, ['dom']), ['dom:lo']);
	assert.equal(fitting('dom:lo', names, ['dom']), null);
});
