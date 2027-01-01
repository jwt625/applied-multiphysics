// SPDX-License-Identifier: GPL-3.0-or-later
// The results of every solved study stay side by side (state/kept-runs.ts, Session.resultsFor, Session.showStudy), on the
// real session with real solves on coarse meshes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Mesh, Solution } from '@amp/spec/types';
import { coarse, open, settled, type Session } from './session-host.ts';

const { resultsClient, runOf } = await import('../src/lib/results/api.ts');
const { agentResultsHost } = await import('../src/lib/results/eval-host.ts');
const { plot1dData, plotGroup } = await import('../src/lib/results/plot-data.ts');
const { tableFromSweep, tableOverSweep } = await import('../src/lib/workbench/sweep-evals.ts');
const { arrayBytes, keptLimit, LET_GO, toLetGo, touchedStudies, withoutFields } = await import('../src/lib/state/kept-runs.ts');

const text = (name: string) => readFileSync(new URL(`../../../sims/${name}.yaml`, import.meta.url), 'utf8');
const SWEEP = text('bragg-mirror-ports').replace(/values: \["1.2 um".*?\]/, 'values: ["1.2 um", "2 um"]'), PAIR = text('microactuator-legs-in-gas');
async function solved(s: Session, study: string): Promise<void> { s.study = study; assert.equal((await s.computeNow()).kind, 'result', s.error); await settled(s); }
/** the numbers of a table of a study, as the table tab reads them */
async function table(s: Session, study: string, id: string): Promise<unknown> {
	const v = s.resultsFor(study);
	if (!v || v.why) return v?.why ?? null;
	const run = await runOf(v), had = v.tables?.get(id);
	const t = had ?? (run ? await resultsClient(s.post).table(s.model.data, id, [run]) : tableFromSweep(id, id.replace('tbl', 'ev'), v.sweep!));
	return t!.rows.map((r) => r.cells);
}
async function line(s: Session, id: string) {
	const views = (s.model.data as { studies: Array<{ id: string }> }).studies.flatMap((x) => s.resultsFor(x.id) ?? []);
	const from = new Map(await Promise.all(views.map(async (v) => [v.solvedStudy!, { run: await runOf(v), sweep: v.sweep, ...(v.tables ? { tables: v.tables } : {}) }] as const)));
	return plot1dData(resultsClient(s.post), s.model.data, plotGroup(s.model.data, id)!, null, null, (x) => from.get(x) ?? null);
}
/** memory that the browser names, GB */
function device(gb: number | undefined): void { Object.defineProperty(globalThis.navigator, 'deviceMemory', { value: gb, configurable: true }); }
async function until(f: () => boolean): Promise<void> { for (let k = 0; k < 2000 && !f(); k++) await new Promise((r) => setTimeout(r, 2)); assert.ok(f(), 'did not happen'); }

for (const [first, then] of [['sweep', 's'], ['s', 'sweep']] as const) test(`${first} keeps its results when ${then} is computed`, async () => {
	const s = await open(SWEEP, coarse(4));
	await solved(s, first);
	const was = await table(s, first, `tbl_${first}`), field = s.solution, mesh = s.mesh, took = s.lastOutcomeMs;
	assert.ok(took);
	await solved(s, then);
	assert.equal(s.solvedStudy, then);
	const own = await table(s, then, `tbl_${then}`);
	assert.deepEqual(await table(s, first, `tbl_${first}`), was); assert.notDeepEqual(own, was);
	const host = agentResultsHost(s as never), a = await host.table(`tbl_${first}`);
	assert.deepEqual([a.study, a.stale], [first, false]);
	assert.ok((await line(s, 'reflection_spectrum')).series.every((x) => x.x.length === 2));
	// its field comes back as it was, and the other one stays beside it
	assert.equal(s.showStudy(first), true);
	assert.deepEqual([s.solvedStudy, s.solution === field, s.mesh === mesh, s.fresh, s.status, !!s.sweep], [first, true, true, true, 'solved', first === 'sweep']);
	assert.equal(s.lastOutcomeMs, took);
	assert.deepEqual(await table(s, then, `tbl_${then}`), own);
	assert.equal(s.showStudy(then), true); assert.equal(s.solvedStudy, then);
});

test('a point of a sweep stands for the study it repeats, with its label, until that study is solved by itself', async () => {
	const s = await open(SWEEP, coarse(4));
	await solved(s, 'sweep');
	assert.deepEqual(s.answers, ['sweep', 's']);
	const seen: unknown[] = [];
	for (const i of [0, 1]) {
		s.selectPoint(i);
		const v = s.resultsFor('s')!, label = s.sweep!.points[i]!.label;
		assert.deepEqual([v.point, v.activeLabel, v.solution === s.solution], [`sweep: ${label}`, label, true]);
		const rows = (await table(s, 's', 'tbl_s')) as unknown[][];
		assert.ok(rows.length && rows.every((r) => r.includes(label)));
		seen.push(rows.map((r) => r.filter((x) => typeof x === 'number').slice(1)));
	}
	assert.notDeepEqual(seen[0], seen[1]);
	// its table over the sweep has both points, each with its label
	const t = tableOverSweep((await resultsClient(s.post).table(s.model.data, 'tbl_s', [(await runOf(s.resultsFor('s')!))!])), s.sweep!, s.active);
	assert.deepEqual(t.rows.map((r) => r.cells.find((c) => typeof c === 'string')), s.sweep!.points.map((p) => p.label));
	// a line with a long name keeps the label, and the label does not become the text of the axis
	const v = s.resultsFor('s')!, at = { run: await runOf(v), sweep: v.sweep, point: v.point }, d = await plot1dData(resultsClient(s.post), s.model.data, { id: 'p', type: 'plot1d', items: ['a', 'b'].map((id) => ({ id, type: 'tablegraph', table: 'tbl_s', label: `${id} name of a line that is much longer than the legend` })) } as never, null, null, () => at);
	assert.ok(d.series.length && d.series.every((q) => q.name.endsWith(`(${v.point})`)), d.series.map((q) => q.name).join());
	assert.ok(!d.yLabel.includes(v.activeLabel) || d.series.length === 1, d.yLabel);
	// solved by itself: its own values, and the sweep stays
	await solved(s, 's');
	assert.deepEqual([s.answers, s.resultsFor('s')!.point, s.resultsFor('sweep')!.sweep!.done], [['s'], '', 2]);
	const field = s.solution;
	// the points can still be picked, and "model as written" goes back
	assert.equal(s.pointSweep!.studyId, 'sweep');
	s.selectPoint(1);
	assert.deepEqual([s.solvedStudy, s.active, s.answers, s.resultsFor('s')!.point], ['sweep', 1, ['sweep', 's'], `sweep: ${s.sweep!.points[1]!.label}`]);
	assert.equal(s.showStudy('s'), false, 'the picked point stays when a plot of the study is opened');
	s.selectPoint(-1);
	assert.deepEqual([s.solvedStudy, s.solution === field, s.answers], ['s', true, ['s']]);
	// computed again, the sweep does not stand for the study that has its own results
	await solved(s, 'sweep');
	assert.deepEqual([s.answers, s.resultsFor('s')!.solution === field], [['sweep'], true]);
	assert.equal(s.showStudy('s'), true); assert.equal(s.solution, field);
});

test('a line plot over two studies draws both', async () => {
	const s = await open(PAIR, coarse(3));
	await solved(s, 'with_gas');
	const one = await line(s, 'T_leg');
	assert.ok(one.series.length > 0 && one.errors.some((e) => e.message === "study 'no_gas' has no results yet"));
	await solved(s, 'no_gas');
	const both = await line(s, 'T_leg');
	assert.deepEqual(both.errors, []); assert.ok(both.series.length > one.series.length);
	for (const q of one.series) assert.deepEqual(both.series.find((x) => x.name === q.name)?.y, q.y);
});

test('a run that fails or is stopped leaves the results of the other studies', async () => {
	let fail = false, wait: Promise<void> | null = null;
	const real = coarse(3), s = await open(PAIR, async (d, st) => { if (wait) await wait; if (fail) throw new Error('no'); return real(d, st); });
	await solved(s, 'with_gas');
	const field = s.solution;
	fail = true; s.study = 'no_gas';
	assert.equal((await s.computeNow()).kind, 'error');
	assert.deepEqual([s.status, s.solution, s.resultsFor('no_gas'), s.resultsFor('with_gas')?.solution === field], ['error', null, null, true]);
	assert.ok(s.showStudy('with_gas')); assert.equal(s.solution, field);
	let go = () => {};
	wait = new Promise((r) => { go = r; });
	const run = s.computeNow();
	assert.equal(s.showStudy('with_gas'), false, 'not while a run goes on');
	await until(() => s.status === 'solving');
	assert.equal(s.showStudy('with_gas'), false, 'not while a run goes on');
	s.cancel();
	assert.deepEqual([s.solvedStudy, s.solution === field, s.status], ['with_gas', true, 'solved']);
	go(); await run;
});

test('an edit marks the results it touches, per study, and Undo takes the mark back', async () => {
	const s = await open(PAIR, coarse(3)), stale = () => ['with_gas', 'no_gas'].map((x) => s.resultsFor(x)!.stale);
	await solved(s, 'with_gas'); await solved(s, 'no_gas');
	assert.deepEqual(stale(), [false, false]);
	const at = (s.model.data as { studies: Array<{ id: string }> }).studies.findIndex((x) => x.id === 'with_gas');
	await s.model.apply([{ op: 'add', path: `/studies/${at}/settings`, value: { note: 1 } }] as never);
	assert.deepEqual(stale(), [true, false]); assert.equal(s.fresh, true);
	await s.model.undo();
	assert.deepEqual(stale(), [false, false]);
	await s.model.apply([{ op: 'add', path: '/results/plots/0/label', value: 'x' }] as never);
	assert.deepEqual(stale(), [false, false]);
	const m = Object.keys((s.model.data as { materials: object }).materials)[0]!;
	await s.model.apply([{ op: 'add', path: `/materials/${m}/label`, value: 'x' }] as never);
	assert.deepEqual(stale(), [true, true]);
	await s.model.undo();
	// another type of study: what it gave before is out of date, for it alone
	await s.model.apply([{ op: 'replace', path: `/studies/${at}/type`, value: 'time' }] as never);
	assert.deepEqual(stale(), [true, false]);
	await s.model.undo();
	assert.deepEqual(stale(), [false, false]);
	// another geometry: nothing is read on the old mesh
	const f = (s.model.data as { geometry: { features: object[] } }).geometry.features;
	await s.model.apply([{ op: 'add', path: '/geometry/features/-', value: { ...f[0], id: 'one_more' } }] as never);
	assert.match(s.resultsFor('with_gas')!.why, /out of date/); assert.equal(s.showStudy('with_gas'), false);
	// a study that was deleted or renamed has none
	await s.model.apply([{ op: 'replace', path: `/studies/${at}/id`, value: 'other' }] as never);
	assert.equal(s.resultsFor('with_gas'), null); assert.equal(s.resultsFor('other'), null);
});

test('beyond the limit the fields go, the numbers and tables stay', async () => {
	device(1e-7);
	try {
		const s = await open(PAIR, coarse(3));
		await solved(s, 'with_gas');
		const id = 'ev_gas', was = await table(s, 'with_gas', id);
		await solved(s, 'no_gas');
		await until(() => s.fieldsLetGo('with_gas'));
		const v = s.resultsFor('with_gas')!;
		assert.deepEqual([v.solution!.fields.length, v.mesh!.nodes.length, Object.keys(v.solution!.scalars).length > 0], [0, 0, true]);
		assert.deepEqual(await table(s, 'with_gas', id), was);
		assert.equal(s.showStudy('with_gas'), false);
		const d = await line(s, 'T_leg');
		assert.ok(d.series.length); assert.deepEqual([...new Set(d.errors.map((e) => e.message))], [LET_GO]);
		const host = agentResultsHost(s as never);
		assert.ok((await host.table(id)).value.rows.length);
		await assert.rejects(host.adhoc({ data: 'sol_gas', kind: 'max', expr: 'air.T', over: ['dom:leg'] }), /dropped to save memory.*: call run_study with study 'with_gas'/);
		// Compute brings them back
		await solved(s, 'with_gas');
		assert.equal(s.fieldsLetGo('with_gas'), false); assert.deepEqual(await table(s, 'with_gas', id), was);
	} finally { device(undefined); }
});

test('a sweep whose fields went has its curve, and its shown point is solved again when it is opened', async () => {
	device(1e-7);
	try {
		const s = await open(SWEEP, coarse(4));
		await solved(s, 'sweep');
		const was = await line(s, 'reflection_spectrum');
		await solved(s, 's');
		assert.ok(s.resultsFor('sweep')!.sweep!.points.every((p) => !p.held && !p.solution && p.evals));
		assert.deepEqual((await line(s, 'reflection_spectrum')).series.map((x) => x.y), was.series.map((x) => x.y));
		assert.equal(((await table(s, 'sweep', 'tbl_sweep')) as unknown[]).length, 2);
		assert.equal(s.showStudy('sweep'), true);
		await until(() => s.solution !== null);
		assert.equal(s.solvedStudy, 'sweep');
	} finally { device(undefined); }
});

test('the limit follows the device, and the study not used for longest goes first', () => {
	assert.deepEqual([{ deviceMemory: 8 }, { deviceMemory: 2 }, { deviceMemory: 64 }, {}, { maxTouchPoints: 5 }].map((d) => keptLimit(d, 16e9) / 2 ** 20), [512, 128, 512, 256, 128]);
	assert.equal(keptLimit({ deviceMemory: 8 }, 2e9), 5e8, 'a quarter of the limit of the page at most');
	const k = [{ study: 'a', bytes: 10, used: 3 }, { study: 'b', bytes: 10, used: 1 }, { study: 'c', bytes: 0, used: 0 }, { study: 'd', bytes: 10, used: 2 }];
	assert.deepEqual([toLetGo(k, 30), toLetGo(k, 20), toLetGo(k, 5)], [[], ['b'], ['b', 'd', 'a']]);
	const x = new Float64Array(4);
	assert.equal(arrayBytes({ a: x, b: [x, { c: new Int32Array(2) }] }), 40);
	const big = new Float64Array(2 ** 16), s = withoutFields({ meshHash: 'h', fields: [{ data: big }], scalars: {}, steps: { kind: 'eigen', values: x, unit: 'Hz' }, wave: { per: [{ u: big, far: x }] } } as unknown as Solution, { nodes: big, cells: {}, facets: {} } as unknown as Mesh);
	assert.equal(arrayBytes(s), 32);
	const m = (o: Record<string, string>) => new Map(Object.entries(o));
	assert.deepEqual([...touchedStudies(m({ a: '{"id":"a"}', b: '{"study":"a"}', c: '{}' }), m({ a: '{"id":"a","n":2}', b: '{"study":"a"}', c: '{}' }))], ['a', 'b']);
});
