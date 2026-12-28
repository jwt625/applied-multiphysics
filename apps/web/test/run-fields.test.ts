// SPDX-License-Identifier: GPL-3.0-or-later
// The post worker holds a run without the values of its fields and gets those that an evaluation reads (DevLog-092
// s.14): every kind of evaluation gives the numbers of the full solution, nobody sends what is not read, a run with many
// values does not keep them, and a solution that was replaced or released during a request is an error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { parseSpecText } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy } from '@amp/physics';
import { evalDataset, evalNodal, evalTable, type AdapterRun } from '../src/lib/results/adapter.ts';
import { ResultsClient, type ResultsRun } from '../src/lib/results/api.ts';
import { handleResults } from '../src/lib/results/eval-worker.ts';
import { headOf, HeldFields, valuesOf, type FieldValues } from '../src/lib/results/run-fields.ts';

const TEXT = `
schema: amp-spec/0
id: t
title: duct
geometry: {dim: 2, features: [{id: r, type: rect, settings: {center: [0.5 m, 0.1 m], size: [1 m, 0.2 m]}}]}
materials: [{id: air, select: ['dom:r'], override: {rho: 1.2 kg/m^3, c: 340 m/s}}]
physics:
  - id: ac
    type: acoustics
    select: ['dom:r']
    bcs:
      - {id: in, type: normal-velocity, select: ['bnd:r.left'], settings: {v: 1 m/s}}
      - {id: out, type: impedance, select: ['bnd:r.right'], settings: {Z: 408 Pa*s/m}}
mesh: {size: {hmax: 0.05 m}}
studies: [{id: s, type: frequency, physics: [ac], settings: {values: [100 Hz, 200 Hz, 300 Hz, 400 Hz]}}]
results:
  datasets:
    - {id: sol, type: solution, data: s}
    - {id: cut, type: cutline, data: sol, from: [0 m, 0.1 m], to: [1 m, 0.1 m]}
    - {id: pt, type: cutpoint, data: sol, points: [[0.3 m, 0.1 m]]}
    - {id: twin, type: mirror, data: sol, planes: [{point: [0 m, 0 m], normal: [0, 1]}]}
  evaluations:
    - {id: ev, data: sol, items: [{id: f, type: global, expr: ac.freq}, {id: m, type: max, expr: ac.p_abs, method: nodal, over: ['dom:r']}, {id: i, type: integral, expr: ac.p_re, over: ['bnd:r.left']}, {id: p, type: point, data: pt, expr: ac.p_im}]}
    - {id: named, data: sol, steps: {values: [200], unit: Hz}, items: [{id: a, type: average, expr: ac.p_abs, over: ['dom:r']}]}
`;

const solved = (async () => {
	const p = parseSpecText(TEXT, physicsRegistry());
	assert.ok(p.data, JSON.stringify(p.issues));
	const data = p.data as Record<string, unknown>, prep = await prepareRun({ spec: data, physicsId: 'ac', studyId: 's' });
	return { data, mesh: prep.mesh, sol: (await runStudy(prep, {})) as Solution };
})();
/** a client and its worker, with what went to the worker: messages are copied, as between threads */
function pair() {
	const fields: FieldValues[] = [], sent: string[] = [];
	const rc = new ResultsClient(async (m) => {
		const c = structuredClone(m) as never as Parameters<typeof handleResults>[0];
		sent.push(c.type);
		if (c.type === 'results:run') for (const f of c.solution.fields) assert.ok(!('data' in f) && !('elementNodal' in f));
		if (c.type === 'results:fields') fields.push(...c.values);
		return (await handleResults(c)).reply;
	});
	return { rc, fields, sent };
}
const runOf = (key: string, solution: Solution, mesh: Mesh): ResultsRun & AdapterRun => ({ key, solution, mesh, params: new Map(), studies: ['s'], label: '' });
const numbers = (t: { rows: unknown }) => structuredClone(t.rows);

test('each kind of evaluation gives the numbers of the full solution', async () => {
	const { data, mesh, sol } = await solved, { rc } = pair(), run = runOf('same', sol, mesh);
	for (const id of ['ev', 'named']) assert.deepEqual(numbers(await rc.table(data, id, [run])), numbers(evalTable(data, id, [run], () => new Map())), id);
	for (const id of ['sol', 'cut', 'pt', 'twin']) for (const step of [0, 2, 'last'] as const) {
		const a = await rc.datasetValues(data, id, 'ac.p_abs', run, { step, more: ['ac.p_re'] }), b = evalDataset(data, id, 'ac.p_abs', run, { step, more: ['ac.p_re'] });
		assert.deepEqual([a.values, a.points, a.more, a.picture, a.error, a.stepValue], [b.values, b.points, b.more, b.picture, b.error, b.stepValue], `${id} ${step}`);
	}
	for (const at of [undefined, 'cells'] as const) {
		const o = { step: 1, ...(at ? { at } : {}) }, a = await rc.nodalValues(data, 'ac.p_re^2 + ac.p_im^2', run, o);
		assert.ok(a.values);
		assert.deepEqual(a, evalNodal(data, 'ac.p_re^2 + ac.p_im^2', run, o));
	}
	// a table over the points of a sweep: several runs in one request
	const half = runOf('half', { ...sol, fields: sol.fields.map((f) => ({ ...f, data: f.data.map((v) => v / 2) })) }, mesh), both = await rc.table(data, 'named', [run, half]);
	assert.deepEqual(numbers(both), numbers(evalTable(data, 'named', [run, half], () => new Map())));
	const none = await rc.nodalValues(data, 'ac.nothing', run);
	assert.equal(none.error, evalNodal(data, 'ac.nothing', run).error);
});

test('the worker gets no field that nobody reads, and none twice', async () => {
	const { data, mesh, sol } = await solved, { rc, fields } = pair(), run = runOf('few', sol, mesh);
	const names = () => fields.map((f) => `${sol.fields[f.at]!.name} ${sol.fields[f.at]!.step}`);
	await rc.datasetValues(data, 'cut', null, run);
	await rc.evaluate(data, { data: 'sol', kind: 'global', expr: 'ac.freq' }, [run]);
	assert.deepEqual(names(), [], 'single values and points need no field');
	await rc.nodalValues(data, 'ac.p_abs', run, { step: 2 });
	await rc.datasetValues(data, 'cut', 'ac.p_abs', run, { step: 2 });
	assert.deepEqual(names(), ['p_abs 2']);
	assert.ok(sol.fields.length >= 12, 'four frequencies of at least three fields');
	await rc.nodalValues(data, 'ac.p_re', run, { step: 1 });
	assert.deepEqual(names(), ['p_abs 2', 'p_re 1', 'p_im 1']);
});

test('a run with many values gives them back after the answer', async () => {
	const { sol } = await solved, h = new HeldFields(headOf(sol), 10);
	const read = (f: FieldData) => { try { return f.data.length; } catch { return null; } };
	assert.equal(read(h.solution.fields[0]!), null);
	const at = h.wanted();
	assert.ok(at.includes(0) && h.wanted().length === 0);
	h.put(valuesOf(sol, at));
	assert.equal(read(h.solution.fields[0]!), sol.fields[0]!.data.length);
	h.settle();
	assert.equal(h.bytes, 0);
	assert.equal(read(h.solution.fields[0]!), null);
});

test('a solution that is replaced or released while a field is asked for is an error', async () => {
	const { data, mesh, sol } = await solved;
	for (const [say, act] of [['replaced', (rc: ResultsClient) => rc.hold(runOf('gone', { ...sol }, mesh))], ['released', (rc: ResultsClient) => rc.release('gone')]] as const) {
		let act1: (() => unknown) | null = null;
		const rc: ResultsClient = new ResultsClient(async (m) => {
			// between the question of the worker and the answer of the page
			if (m.type === 'results:fields' && act1) { const f = act1; act1 = null; await f(); }
			return (await handleResults(m as never)).reply;
		});
		act1 = () => act(rc);
		await assert.rejects(rc.nodalValues(data, 'ac.p_abs', runOf('gone', sol, mesh), { step: 0 }), new RegExp(`the solution was ${say} while it was read`));
		assert.ok((await rc.nodalValues(data, 'ac.p_abs', runOf('gone', sol, mesh), { step: 0 })).values, 'the next request is answered');
	}
});
