// SPDX-License-Identifier: GPL-3.0-or-later
// A frequency sweep that kept its fields at some frequencies only: S stays complete, and a frequency without a field is
// said to have none instead of showing its neighbour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh, Solution } from '@amp/spec/types';
import { evalTable, stepIndices } from '../src/lib/results/adapter.ts';

const n = 5, mesh = { dim: 2, nodes: Float64Array.from([0, 0, 1, 0, 0, 1]), cells: { type: 'tri3', conn: Uint32Array.from([0, 1, 2]), domain: Uint32Array.from([0]) }, facets: { type: 'line2', conn: new Uint32Array(0), boundary: new Uint32Array(0) }, entities: { domains: [{ id: 'dom:a' }], boundaries: [] }, hash: 'h' } as unknown as Mesh;
const sol = { meshHash: 'h', steps: { kind: 'freq', unit: 'Hz', values: Float64Array.from({ length: n }, (_, i) => (i + 1) * 1e9) }, run: { startedAt: '' }, stats: {},
	fields: [0, 4].map((step) => ({ name: 'normE', unit: 'V/m', space: 'H1P1', components: 1, data: Float64Array.from([step, step, step]), step })),
	scalars: Object.fromEntries(Array.from({ length: n }, (_, i) => [[`S11_abs_${i}`, { value: i / 10, unit: '1' }], [`freq_${i}`, { value: (i + 1) * 1e9, unit: 'Hz' }]]).flat()) } as unknown as Solution;
const table = (items: object[]) => evalTable({ physics: [{ id: 'em', type: 'emw' }], studies: [{ id: 'fd', type: 'frequency', physics: ['em'] }], results: { datasets: [{ id: 'sol', type: 'solution', data: 'fd' }], evaluations: [{ id: 'e', data: 'sol', items }] } }, 'e',
	[{ key: 'k', solution: sol, mesh, params: new Map(), studies: ['fd'], label: '' }]);

test('a table of S has a row for every frequency', () => {
	const t = table([{ id: 's', type: 'global', expr: 'em.S11_abs' }]);
	assert.deepEqual(t.errors, []);
	assert.deepEqual(t.rows.map((r) => r.cells.at(-1)), [0, 0.1, 0.2, 0.3, 0.4]);
	assert.deepEqual(table([{ id: 's', type: 'global', expr: 'em.S11_abs', steps: [2] }]).rows.map((r) => r.cells.at(-1)), [0.2]);
});

test('a frequency without a field is refused, not replaced by the nearest', () => {
	assert.deepEqual(stepIndices(sol, { values: [5], unit: 'GHz' }), [4]);
	assert.throws(() => stepIndices(sol, { values: [2], unit: 'GHz' }), /the field at 2 GHz was not kept in this sweep; compute again to get it/);
	const t = table([{ id: 's', type: 'global', expr: 'em.S11_abs' }, { id: 'm', type: 'max', expr: 'em.normE', method: 'nodal', over: ['dom:a'] }]);
	assert.deepEqual(t.rows.map((r) => r.cells.at(-1)), [0, null, null, null, 4]);
	assert.ok(t.rows[1]!.errors.at(-1));
});
