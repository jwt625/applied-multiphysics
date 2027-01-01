// SPDX-License-Identifier: GPL-3.0-or-later
// Results of one study never stand in for those of another: each route from a solve to a number or a picture, on the real
// session with real solves on a coarse mesh. The model has a study and a sweep over it, whose fields and values have the
// same names, so nothing but the study tells them apart.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { coarse, open, settled, type Session } from './session-host.ts';

const { resultsClient, runOf } = await import('../src/lib/results/api.ts');
const { notSolvedText } = await import('../src/lib/state/study-results.ts');
const { agentResultsHost } = await import('../src/lib/results/eval-host.ts');
const { baseField, overlay2d, plot1dData, plotGroup } = await import('../src/lib/results/plot-data.ts');
const { headlines } = await import('../src/lib/post/headline.ts');

const TEXT = readFileSync(new URL('../../../sims/bragg-mirror-ports.yaml', import.meta.url), 'utf8').replace(/values: \["1.2 um".*?\]/, 'values: ["1.2 um", "2 um"]');
const DATASET: Record<string, string> = { s: 'sol_s', sweep: 'sol_sweep' }, TABLE: Record<string, string> = { s: 'tbl_s', sweep: 'tbl_sweep' };
async function solved(s: Session, study: string): Promise<void> { s.study = study; assert.equal((await s.computeNow()).kind, 'result', s.error); await settled(s); }
const numbers = (t: { rows: Array<{ cells: unknown[] }>; columns: Array<{ kind: string }> }): number[] => t.rows.flatMap((r) => r.cells.filter((v, i): v is number => t.columns[i]!.kind === 'item' && typeof v === 'number'));
const physics = (s: Session) => (s.model.data as { physics: Array<{ id: string }> }).physics.map((p) => p.id);

for (const [first, then] of [['sweep', 's'], ['s', 'sweep']] as const) test(`after ${first} and then ${then}: nothing of ${first} shows a value of ${then}`, async (t) => {
	const s = await open(TEXT, coarse(4)), rc = resultsClient(s.post);
	await solved(s, first); await solved(s, then);
	const run = (await runOf(s))!, data = s.model.data, no = notSolvedText(first);
	await t.test('tables', async () => {
		const own = await rc.table(data, TABLE[then]!, [run]), other = await rc.table(data, TABLE[first]!, [run]);
		assert.ok(numbers(own).length); assert.deepEqual(numbers(other), []);
		assert.ok(other.rows.every((r) => r.errors.some((e) => e === no)));
	});
	await t.test('single evaluations', async () => {
		const one = await rc.evaluate(data, { data: DATASET[first]!, kind: 'global', expr: 'w.S11_abs^2' }, [run]);
		assert.deepEqual(numbers(one), []); assert.equal(one.rows[0]?.errors.find(Boolean), no);
	});
	await t.test('values on a dataset and at the nodes', async () => {
		const nodes = await rc.nodalValues(data, 'w.Ez_abs', run, { dataset: DATASET[first]! }), points = await rc.datasetValues(data, DATASET[first]!, 'w.Ez_abs', run);
		assert.deepEqual([nodes.values, nodes.error], [null, no]); assert.deepEqual([points.values, points.error], [null, no]);
	});
	await t.test('2D and 3D plots, and so their pictures and GIFs: the field', () => {
		const b = baseField(data, { id: 'g', type: 'plot2d', data: DATASET[first], items: [] } as never, 'w.Ez_re', s.solution, s.solvedStudy, physics(s), false);
		assert.deepEqual([b.ref, b.other], [null, first]);
	});
	await t.test('marks, lines and arrows on a plot', async () => {
		const g = { id: 'g', type: 'plot2d', data: DATASET[first], items: [{ id: 'm', type: 'maxmin', expr: 'w.Ez_re', show: 'max' }, { id: 'l', type: 'line', expr: 'w.Ez_re' }, { id: 'a', type: 'arrow', expr: 'w.H_re' }] } as never;
		const over = await overlay2d(rc, data, g, run, () => '#000', { unit: 'm', f: 1 });
		assert.deepEqual([over.markers.length, over.lines.length, over.arrows, over.errors.map((e) => e.message)], [0, 0, null, [no, no, no]]);
	});
	await t.test('line plots', async () => {
		const draw = (study: string) => plot1dData(rc, data, { id: 'p', type: 'plot1d', items: [{ id: 'i', type: 'tablegraph', table: TABLE[study] }] } as never, run, s.sweep);
		assert.ok((await draw(then)).series.length);
		const d = await draw(first);
		assert.equal(d.series.length, 0); assert.ok(d.errors[0]?.message.includes(no));
	});
	await t.test('the agent: refused with the study to solve, or named as a point of the sweep', async () => {
		const s = await open(TEXT, coarse(4));
		await solved(s, then);
		const host = agentResultsHost(s as never), ask = new RegExp(`study '${first}' .*: call run_study with study '${first}'`);
		assert.equal((await host.table(TABLE[then]!)).study, then);
		if (then === 'sweep') {
			const at = `s, at a point of sweep: ${s.activeLabel}`, t = await host.table('tbl_s');
			assert.equal(t.study, at); assert.ok(t.value.rows.every((r) => r.cells.includes(s.activeLabel)));
			assert.equal((await host.dataset('sol_s', 'w.Ez_abs', {})).study, at);
			return;
		}
		await assert.rejects(host.table(TABLE[first]!), ask);
		await assert.rejects(host.dataset(DATASET[first]!, 'w.Ez_abs', {}), ask);
		await assert.rejects(host.adhoc({ data: DATASET[first]!, kind: 'global', expr: 'w.S11_abs^2' }), ask);
	});
});

test('the values kept of each point of a sweep: those of the sweep, and of the study it repeats at that point', async () => {
	const s = await open(TEXT, coarse(4));
	await solved(s, 'sweep');
	assert.deepEqual([...new Set(s.sweep!.points.flatMap((p) => Object.values(p.evals!).map((e) => e.group)))].sort(), ['ev_s', 'ev_sweep']);
	// the line plot of the model has the curve over both points
	const d = await plot1dData(resultsClient(s.post), s.model.data, plotGroup(s.model.data, 'reflection_spectrum')!, (await runOf(s))!, s.sweep);
	assert.ok(d.series.length && d.series.every((x) => x.x.length === 2));
});

test('headline numbers are those of the solved study', async () => {
	const s = await open(TEXT, coarse(4)), results = { ...(s.model.data as { results: object }).results, evaluations: [{ id: 'ev', data: 'sol_s', items: [{ id: 'top', type: 'max', expr: 'w.Ez_abs', over: ['all'] }] }] }, spec = { ...(s.model.data as object), results };
	await solved(s, 's');
	const over = s.mesh!.entities.domains.map((d) => d.id); (results.evaluations[0]!.items[0]! as { over: string[] }).over = over;
	const of = (study: string | null) => headlines(results, s.solution!, s.mesh!, s.activeParams!, s.post, { spec, study });
	const own = (await of(s.solvedStudy))[0]!;
	assert.equal(typeof own.value, 'number', own.tip);
	// beside results of its own a point of the sweep does not stand for it
	await solved(s, 'sweep');
	const h = await of(s.solvedStudy);
	assert.equal(h[0]?.value, null); assert.ok(h[0]!.tip.includes(notSolvedText('s')));
});

test('the study of a run is named, and a name that is gone has no results', async () => {
	const s = await open(TEXT, coarse(4));
	// without sweeps (Play) the parametric study solves the one it repeats, at the values of the model
	s.sweepEnabled = false; s.study = 'sweep'; await s.computeNow();
	assert.equal(s.solvedStudy, 's');
	s.study = null; await s.computeNow();
	assert.equal(s.solvedStudy, 's');
});
