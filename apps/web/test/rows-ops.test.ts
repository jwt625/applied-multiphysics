// SPDX-License-Identifier: GPL-3.0-or-later
// Rows of a list as one operation (state/rows-ops.ts): the names of edges, corners and layers follow, a paste is one step
// of the log, undo and redo bring back the text; a shape added with its settings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createOpLog, parseSpecText } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { treeOpPatch, applyTreeOp } = await import('../src/lib/state/edit-ops.ts');
const { cellsOf, edgePlaces, pasted, sources } = await import('../src/lib/state/rows-ops.ts');
const reg = physicsRegistry();
type O = Record<string, any>;

const FLAT = `schema: amp-spec/0
id: m
title: rows
geometry:
  dim: 2
  features:
    - { id: p, type: polygon, settings: { points: [["0 mm", "0 mm"], ["4 mm", "0 mm"], ["4 mm", "2 mm"], ["0 mm", "2 mm"]] } }
materials:
  - { id: m1, select: [dom:p], ref: Si }
physics:
  - id: h
    type: heat
    select: [dom:p]
    bcs:
      - { id: cold, type: temperature, select: [bnd:p.e3], settings: { T0: 300 K } }
      - { id: hot, type: temperature, select: [bnd:p.e1, bnd:p.e2], settings: { T0: 310 K } }
studies: []
`;
const STACK = `schema: amp-spec/0
id: s
title: layers
geometry:
  dim: 3
  features:
    - { id: base, type: rect, settings: { size: [4 mm, 4 mm], center: [0 mm, 0 mm] } }
    - { id: E, type: extrude, settings: { layers: [{ id: low, thickness: 1 mm, sketch: [base] }, { thickness: 2 mm, sketch: [base] }] } }
materials:
  - { id: m1, select: [dom:base.low], ref: Si }
  - { id: m2, select: [dom:base.L1], ref: Si }
physics:
  - id: h
    type: heat
    select: [dom:base]
    bcs:
      - { id: cold, type: temperature, select: [bnd:base.low.bottom, bnd:base.left.L1], settings: { T0: 300 K } }
studies: []
provenance:
  values:
    geometry.features.1.settings.layers.0.thickness: { basis: assumed }
`;
const PTS = '/geometry/features/0/settings/points';
async function run(text: string, op: O): Promise<{ data: O; r: O; back: O; again: O }> {
	const log = await createOpLog(text, { registry: reg }), r = treeOpPatch(parseSpecText(text, reg).data, op as never, { reg }) as O;
	if (!r.ok) return { data: {}, r, back: {}, again: {} };
	await log.apply(r.patch, { actor: 'user', reason: 'x' });
	const data = parseSpecText(log.text, reg).data as O, after = log.text;
	await log.undo({ actor: 'user', reason: '' });
	assert.equal(log.text, text, 'undo gives the same text');
	assert.equal(await log.undo({ actor: 'user', reason: '' }), null, 'it was one step');
	await log.redo({ actor: 'user', reason: '' });
	assert.equal(log.text, after);
	return { data, r, back: parseSpecText(text, reg).data as O, again: data };
}
const bcs = (d: O) => d.physics[0].bcs.map((b: O) => b.select);
const q = (x: number, y: number) => [`${x} mm`, `${y} mm`];

test('edges follow a point put in, taken out or moved', async () => {
	const P = [q(0, 0), q(4, 0), q(4, 2), q(0, 2)];
	// a point on the right side: both halves are held, the others move on
	assert.deepEqual(bcs((await run(FLAT, { op: 'rows', pointer: PTS, rows: [P[0], P[1], q(4, 1), P[2], P[3]] })).data), [['bnd:p.e4'], ['bnd:p.e1', 'bnd:p.e2', 'bnd:p.e3']]);
	// the last corner out: the left side is the edge that takes its place, the top one too
	const less = await run(FLAT, { op: 'rows', pointer: PTS, rows: [P[0], P[1], P[2]] });
	assert.deepEqual(bcs(less.data), [['bnd:p.e2'], ['bnd:p.e1', 'bnd:p.e2']]);
	// another first point
	assert.deepEqual(bcs((await run(FLAT, { op: 'rows', pointer: PTS, rows: [P[1], P[2], P[3], P[0]], from: [1, 2, 3, 0] })).data), [['bnd:p.e2'], ['bnd:p.e0', 'bnd:p.e1']]);
	// other places of the same points: nothing else changes
	const same = await run(FLAT, { op: 'rows', pointer: PTS, rows: P.map(([x]) => [x, '1 mm']) });
	assert.equal(same.r.patch.length, 1);
	assert.equal(treeOpPatch(parseSpecText(FLAT, reg).data, { op: 'rows', pointer: PTS, rows: P }, { reg }).ok, false);
});

test('an edge that is gone leaves the selections', async () => {
	const r = await run(FLAT, { op: 'rows', pointer: PTS, rows: [q(0, 0), q(4, 0), q(9, 9)], from: [0, null, null] });
	assert.deepEqual(bcs(r.data), [['bnd:p.e2'], []]);
	assert.match(r.r.note, /no longer there: bnd:p\.e1, bnd:p\.e2/);
	assert.deepEqual(edgePlaces([0, 1, 2], [0, 1, 2], 2, false), []);
	assert.deepEqual(sources(['a', 'b', 'c'], ['a', 'x', 'c']), [0, 1, 2]);
	assert.deepEqual(sources(['a', 'b'], ['a', 'x', 'b']), [0, null, 1]);
});

test('layers keep their conditions and materials when they move or are named', async () => {
	const at = '/geometry/features/1/settings/layers', L = (parseSpecText(STACK, reg).data as O).geometry.features[1].settings.layers;
	const mats = (d: O) => d.materials.map((m: O) => m.select[0]);
	const up = await run(STACK, { op: 'rows', pointer: at, rows: [{ thickness: '3 mm', sketch: ['base'] }, ...L], from: [null, 0, 1] });
	assert.deepEqual(mats(up.data), ['dom:base.low', 'dom:base.L2']);
	assert.deepEqual(bcs(up.data)[0], ['bnd:base.low.bottom', 'bnd:base.left.L2']);
	const named = await run(STACK, { op: 'rows', pointer: at, rows: [{ ...L[0], id: 'foot' }, { ...L[1], id: 'top_part' }], from: [0, 1] });
	assert.deepEqual(mats(named.data), ['dom:base.foot', 'dom:base.top_part']);
	assert.deepEqual(bcs(named.data)[0], ['bnd:base.foot.bottom', 'bnd:base.left.top_part']);
});

test('a drawn sketch stands before the stack that takes it', async () => {
	const r = await run(STACK, { op: 'add', parent: '/geometry', type: 'circle', settings: { center: ['0 mm', '0 mm'], radius: '1 mm' } });
	assert.deepEqual(r.data.geometry.features.map((f: O) => f.type), ['rect', 'circle', 'extrude']);
	assert.deepEqual(r.data.geometry.features[1].settings, { center: ['0 mm', '0 mm'], radius: '1 mm' });
	assert.deepEqual(Object.keys(r.data.provenance.values), ['geometry.features.2.settings.layers.0.thickness']);
	assert.equal(treeOpPatch(parseSpecText(STACK, reg).data, { op: 'add', parent: '/physics', type: 'heat', settings: { a: 1 } }, { reg }).ok, false);
});

test('rows of a shape that has none yet, renamed and undone', async () => {
	const text = FLAT.replace(/, settings: \{ points: .*\}\s*\}\n/, ' }\n'), log = await createOpLog(text, { registry: reg });
	const host = { get data() { return parseSpecText(log.text, reg).data; }, apply: async (patch: never[], reason: string) => log.apply(patch, { actor: 'user', reason }) };
	const add = await applyTreeOp(host, { op: 'rows', pointer: PTS, rows: [] }, { reg, make: (op) => ({ ...op, rows: [q(0, 0), q(1, 0), q(0, 1)] }) as never });
	assert.ok(add.ok);
	assert.ok((await applyTreeOp(host, { op: 'rename', pointer: '/geometry/features/0', id: 'plate' }, { reg })).ok);
	await applyTreeOp(host, { op: 'rows', pointer: PTS, rows: [q(5, 5), q(0, 0), q(1, 0), q(0, 1)] }, { reg });
	assert.deepEqual(bcs(host.data as O)[1], ['bnd:plate.e2', 'bnd:plate.e3', 'bnd:plate.e0']);
	await log.undo({ actor: 'user', reason: '' }); await log.undo({ actor: 'user', reason: '' }); await log.undo({ actor: 'user', reason: '' });
	assert.equal(log.text, text);
});

test('cells of the clipboard', async () => {
	const xy = [{ head: 'x', number: true }, { head: 'y', number: true }], cells = (s: string, names?: ReadonlySet<string>, into = xy) => cellsOf(s, into, names)?.cells ?? null;
	assert.deepEqual(cells('1\t2\n3\t4\n'), [['1', '2'], ['3', '4']]);
	assert.deepEqual(cells('x (um)\ty (um)\n1\t2\n3\tw/2'), [['1 um', '2 um'], ['3 um', 'w/2']]);
	assert.deepEqual(cells('1.5; 2\n3; 4'), [['1.5', '2'], ['3', '4']]);
	assert.deepEqual(cells('1 mm, max(a, b)\n2 mm, 3 mm'), [['1 mm', 'max(a, b)'], ['2 mm', '3 mm']]);
	assert.deepEqual(cells('1 2\n3 4'), [['1', '2'], ['3', '4']]);
	assert.deepEqual(cells('[["-X/2", "0 um"], ["w[um]", 3]]'), [['-X/2', '0 um'], ['w[um]', '3']]);
	assert.equal(cells('5 um'), null);
	assert.equal(cellsOf('max(a, b)', xy.slice(1)), null);
	// names of parameters are no head
	assert.deepEqual(cells('X\tY\n1\t2', new Set(['X', 'Y'])), [['X', 'Y'], ['1', '2']]);
	assert.deepEqual(pasted([['a', 'b'], ['c', 'd']], [['1', '2'], ['3', '4']], 1, 0, 2, (row, c, t) => { const o = [...(row ?? ['', ''])]; o[c] = t; return o; }), [['a', 'b'], ['1', '2'], ['3', '4']]);
});

test('a first line is a head only when it names the columns or stands over numbers, and it is told', () => {
	const path = [{ head: 'label', number: false }, { head: 'k', number: true }], xy = [{ head: 'x', number: true }, { head: 'y', number: true }], layers = [{ head: 'name', number: false }, { head: 'thickness', number: true }];
	// words over words are rows
	assert.deepEqual(cellsOf('A\nB', path), { cells: [['A'], ['B']], left: [] });
	assert.deepEqual(cellsOf('low\nhigh', layers), { cells: [['low'], ['high']], left: [] });
	assert.deepEqual(cellsOf('low\tt\nhigh\t2 um', layers), { cells: [['low', 't'], ['high', '2 um']], left: [] });
	// names of the columns, also with a unit
	const a = cellsOf('Name\tThickness (um)\nlow\t1\nhigh\t2', layers)!;
	assert.deepEqual(a.cells, [['low', '1 um'], ['high', '2 um']]);
	assert.match(a.left.join(), /first line.*Name, Thickness/);
	assert.equal(cellsOf('label\nA\nB', path)!.cells.length, 2);
	// words over numbers
	const b = cellsOf('width\theight\n1\t2\n3\t4', xy)!;
	assert.deepEqual([b.cells, b.left.length], [[['1', '2'], ['3', '4']], 1]);
	assert.equal(cellsOf('u\tv\nw\t4', xy)!.cells.length, 2);
	assert.match(cellsOf('A\n\nB', path)!.left.join(), /1 empty line/);
	assert.match(cellsOf('1\t2\t3\n4\t5\t6', xy)!.left.join(), /1 column too many/);
});
