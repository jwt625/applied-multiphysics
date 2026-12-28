// SPDX-License-Identifier: GPL-3.0-or-later
// Per-frequency global items (DevLog-061 R2, DevLog-066): a table of global items on a multi-frequency solution gets
// one row per frequency, read from the `<name>_<step>` scalars; on a single-step solution one row as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rectTriMesh } from '@amp/physics/common/mesh';
import type { Solution } from '@amp/spec/types';
import { evalTable } from '../src/lib/results/adapter.ts';
import { legendNames, plot1dData } from '../src/lib/results/plot-data.ts';
import { localClient } from '../scripts/plot-check.ts';

const spec = {
	studies: [{ id: 's', type: 'frequency', physics: ['w'] }],
	physics: [{ id: 'w', type: 'emw-2d' }],
	results: {
		datasets: [{ id: 'sol_s', type: 'solution', data: 's' }],
		evaluations: [{ id: 'ev_g', data: 'sol_s', items: [{ id: 'T', type: 'global', expr: 'w.S21_abs^2', unit: '1' }] }],
	},
};
const mesh = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 1, ny: 1 });
const sol = (values: number[], scalars: Solution['scalars']): Solution => ({
	// one field per step, as the wave2d producer gives them (the steps of a solution are those of its fields)
	meshHash: mesh.hash, fields: values.map((_, k) => ({ name: 'Ez_re', unit: 'V/m', space: 'H1P1' as const, components: 1 as const, data: new Float64Array(mesh.nodes.length / 2), step: k })), steps: { kind: 'freq', values: Float64Array.from(values), unit: 'Hz' }, scalars,
	stats: { dof: 0, solver: 'test' }, timing: {}, run: {} as Solution['run'],
});
const run = (s: Solution) => ({ key: 'k', solution: s, mesh, params: new Map(), studies: ['s'], label: '' }) as never;

test('global items on a multi-frequency solution: one row per frequency with the step column', () => {
	const t = evalTable(spec, 'ev_g', [run(sol([1.9e14, 2.0e14, 2.1e14], { S21_abs_0: { value: 0.5, unit: '1' }, S21_abs_1: { value: 0.25, unit: '1' }, S21_abs_2: { value: 0.1, unit: '1' } }))]);
	assert.deepEqual(t.errors, []);
	assert.deepEqual(t.columns.map((c) => c.key), ['#', 'step', 'T']);
	assert.deepEqual(t.rows.map((r) => r.cells), [[1, 1.9e14, 0.25], [2, 2.0e14, 0.0625], [3, 2.1e14, 0.1 * 0.1]]);
});

test('global items on a single-frequency solution: one row, no step column (unchanged)', () => {
	const t = evalTable(spec, 'ev_g', [run(sol([2.0e14], { S21_abs: { value: 0.5, unit: '1' } }))]);
	assert.deepEqual(t.errors, []); assert.deepEqual(t.columns.map((c) => c.key), ['#', 'T']);
	assert.deepEqual(t.rows.map((r) => r.cells), [[1, 0.25]]);
});

test('the label of an evaluation item names its curve; without one its id does', async () => {
	const labelled = structuredClone(spec) as any, s = run(sol([1, 2], { S21_abs_0: { value: 0.5, unit: '1' }, S21_abs_1: { value: 0.25, unit: '1' } }));
	labelled.results.evaluations[0].items[0].label = 'transmitted power';
	labelled.results.tables = [{ id: 't', from: 'ev_g' }];
	const name = async (x: any) => (await plot1dData(localClient(), x, { id: 'p', type: 'plot1d', items: [{ id: 'i', type: 'tablegraph', table: 't', x: 'step', y: ['T'] }] } as never, s)).series.map((c) => c.name);
	assert.deepEqual(await name(labelled), ['transmitted power']);
	const long = 'power through the second port, in parts of the power that the first port sends';
	labelled.results.evaluations[0].items[0].label = long;
	const p = await plot1dData(localClient(), labelled, { id: 'p', type: 'plot1d', items: [{ id: 'i', type: 'tablegraph', table: 't', x: 'step', y: ['T'] }] } as never, s);
	assert.equal(p.series[0]!.name, 'power through the second port\u2026'); assert.ok(p.series[0]!.tip!.includes(long), 'the whole text on hover');
	const two = legendNames(['net power per unit depth along the x axis at the input', 'net power per unit depth along the x axis at the output', 'gain']);
	assert.ok(two[0] !== two[1] && two.every((x) => x.length <= 37) && two[2] === 'gain', two.join(' | '));
	delete labelled.results.evaluations[0].items[0].label;
	assert.deepEqual(await name(labelled), ['T']);
});
