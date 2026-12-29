// SPDX-License-Identifier: GPL-3.0-or-later
// A slice of log10 of a field: the quadratic field passes below zero between nodes that are all positive, which left the
// whole slice empty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh, Solution } from '@amp/spec/types';
import { evalNodal } from '../src/lib/results/adapter.ts';
import type { CellPoints } from '../src/lib/results/api.ts';
import { finiteEnds, onCut } from '../src/lib/gfx/cut-values.ts';

/** one tet10 with nodal values v */
function one(v: number[]) {
	const c = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], mid = [[0, 1], [1, 2], [2, 0], [0, 3], [1, 3], [2, 3]].map(([a, b]) => c[a!]!.map((x, i) => (x + c[b!]![i]!) / 2));
	const mesh = { dim: 3, nodes: Float64Array.from([...c, ...mid].flat()), cells: { type: 'tet10', conn: Uint32Array.from({ length: 10 }, (_, i) => i), domain: Uint32Array.from([0]) }, facets: { conn: new Uint32Array(0), boundary: new Uint32Array(0) }, entities: { domains: [{ id: 'dom:a' }], boundaries: [] }, hash: 'h' } as unknown as Mesh;
	const sol = { meshHash: 'h', fields: [{ name: 'normE', unit: 'V/m', space: 'H1P2', components: 1, data: Float64Array.from(v) }], scalars: {}, run: { startedAt: '' }, stats: {} } as unknown as Solution;
	const run = { key: 'k', solution: sol, mesh, params: new Map(), studies: ['s'], label: '' };
	const spec = { physics: [{ id: 'w', type: 'emw' }], studies: [{ id: 's', type: 'frequency', physics: ['w'] }] };
	return (expr: string) => async (at?: CellPoints) => evalNodal(spec, expr, run, at ? { at } : {});
}
// two points of the edge from node 0 to node 1: a quarter of the way and its middle
const at: CellPoints = { cell: Int32Array.from([0, 0]), ref: Float64Array.from([0.25, 0, 0, 0.5, 0, 0]) };

test('where the field is positive at the points, the expression is read there', async () => {
	const r = await onCut(at, one([1, 20, 1, 1, 10, 1, 1, 1, 1, 1])('log10(w.normE/1[V/m])'));
	assert.ok('points' in r && Math.abs(r.points[1]! - 1) < 1e-12);
});

test('where it passes below zero between positive nodes, the logarithm at the nodes is drawn, not nothing', async () => {
	const read = one([1, 1000, 1, 1, 1, 1, 1, 1, 1, 1])('log10(w.normE/1[V/m])');
	assert.match((await read(at)).error ?? '', /complex/);
	const r = await onCut(at, read);
	assert.ok('nodes' in r);
	assert.ok(Math.abs(r.nodes[1]! - 3) < 1e-12 && Math.abs(r.nodes[4]!) < 1e-12);
});

test('log10 of 0 takes the lowest finite value; an expression that cannot be read says why', async () => {
	assert.deepEqual([...finiteEnds(Float64Array.from([-Infinity, 2, 5, NaN]))], [2, 2, 5, NaN]);
	const r = await onCut(at, one(Array(10).fill(1))('w.nothing'));
	assert.ok('error' in r && r.error.length > 0);
});
