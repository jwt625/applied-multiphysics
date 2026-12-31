// SPDX-License-Identifier: GPL-3.0-or-later
// Lists as tables (ui/table.ts): which lists have one, the unit of a bare number, a row put in between two, and paste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { specJsonSchema } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const T = await import('../src/lib/ui/table.ts'), { SchemaWalker } = await import('../src/lib/schema/form.ts');
const w = new SchemaWalker(specJsonSchema(physicsRegistry()) as never);
type O = Record<string, any>;
const names = new Map([['a', 'mm'], ['f', 'GHz'], ['h', 'um']]);
const doc = (dim: number, type: string, settings: O): O => ({ geometry: { dim, features: [{ id: 's', type, settings }] }, studies: [{ id: 'b', type: 'bands', settings: { kPath: [{ label: '0', k: [0] }] } }] });
const field = (d: O, at: string, key: string, value?: unknown) => { const p = at.split('/').slice(1).reduce((x: any, k) => x?.[k], d); return w.fields(d, at, p ?? value).find((f) => f.key === key)!; };
const table = (dim: number, type: string, key: string, rows: unknown[]) => T.tableOf(field(doc(dim, type, { [key]: rows }), '/geometry/features/0/settings', key), { dim })!;

test('points have two columns in every model, layers and paths their own', () => {
	assert.deepEqual(table(3, 'polygon', 'points', [['0 mm', '0 mm']]).columns.map((c) => c.head), ['x', 'y']);
	assert.deepEqual(table(3, 'extrude', 'layers', [{ thickness: '1 mm', sketch: ['s'] }]).columns.map((c) => c.head), ['name', 'thickness', 'sketches', 'cells']);
	assert.deepEqual(T.tableOf(field(doc(2, 'rect', {}), '/studies/0/settings', 'kPath'), { dim: 2 })!.columns.map((c) => c.head), ['label', 'k']);
	assert.equal(T.tableOf(field(doc(2, 'rect', { size: ['1 mm', '1 mm'] }), '/geometry/features/0/settings', 'size'), { dim: 2 }), null);
});

test('a bare number takes the unit that is meant', () => {
	const t = table(2, 'polygon', 'points', []), type = (rows: unknown[], r: number, c: number, s: string) => T.typeCell(t, r, c, s, names)(rows)!.rows;
	assert.deepEqual(type([['1 um', '0 mm']], 0, 0, '3'), [['3 um', '0 mm']]);
	assert.deepEqual(type([['1 um', '5 nm']], 1, 1, '3'), [['1 um', '5 nm'], ['', '3 nm']]);
	// no number yet: the unit of a length parameter, of one in the formulas first
	assert.equal((type([], 0, 0, '3')[0] as string[])[0], '3 mm');
	assert.deepEqual(type([['h', 'h/2']], 0, 0, '3'), [['3 um', 'h/2']]);
	assert.deepEqual(type([['h', 'h/2']], 0, 1, 'a + h'), [['h', 'a + h']]);
});

test('rows: halfway, moved, deleted, pasted', () => {
	const t = table(2, 'polygon', 'points', []), rows = [['-a/2', '0 mm'], ['a/2', '1 mm']];
	assert.deepEqual(T.between(t, rows, 1), ['0 mm', '0.5 mm']);
	assert.deepEqual(T.insertRow(1, ['a', 'a'])(rows), { rows: [rows[0], ['a', 'a'], rows[1]], from: [0, null, 1] });
	assert.deepEqual(T.moveRow(0, 1)(rows), { rows: [rows[1], rows[0]], from: [1, 0] });
	assert.equal(T.moveRow(1, 1)(rows), null);
	assert.deepEqual(T.removeRow(0)(rows), { rows: [rows[1]], from: [1] });
	const { cells } = T.pasteText(t, 0, 'a/4\t2\n0\t3\n', names)!;
	assert.deepEqual(T.pasteCells(t, 1, 0, cells, names)(rows), { rows: [rows[0], ['a/4', '2 mm'], ['0 mm', '3 mm']], from: [0, 1, null] });
	assert.equal(T.pasteText(t, 0, '5 mm', names), null);
	// names of layers in the first cell: none of them is lost
	assert.deepEqual(T.pasteText(table(3, 'extrude', 'layers', []), 0, 'low\nhigh', names)!.cells, [['low'], ['high']]);
	const l = table(3, 'extrude', 'layers', [{ id: 'low', thickness: { value: 1, unit: 'mm' }, sketch: ['s'], nz: 2 }]), one = [{ id: 'low', thickness: { value: 1, unit: 'mm' }, sketch: ['s'], nz: 2 }];
	assert.deepEqual(T.typeCell(l, 0, 1, '2')(one)!.rows, [{ ...one[0], thickness: '2 mm' }]);
	assert.deepEqual(T.pasteCells(l, 1, 0, T.pasteText(l, 0, 'top\t3 mm\ts t\t4', names)!.cells)(one)!.rows[1], { id: 'top', thickness: '3 mm', sketch: ['s', 't'], nz: 4 });
});
