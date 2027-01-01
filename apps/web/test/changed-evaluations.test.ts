// SPDX-License-Identifier: GPL-3.0-or-later
// An evaluation is changed after the solves: no reader of a sweep may go on showing a value of the old one. The real
// session with real solves on coarse meshes; a second session that solves the changed model gives the right values.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { coarse, open, settled, type Session } from './session-host.ts';

const { resultsClient, runOf } = await import('../src/lib/results/api.ts');
const { agentResultsHost } = await import('../src/lib/results/eval-host.ts');
const { plot1dData, plotGroup } = await import('../src/lib/results/plot-data.ts');
const { stepIndices } = await import('../src/lib/results/adapter.ts');
const { tableFromSweep, tableOverSweep } = await import('../src/lib/workbench/sweep-evals.ts');

const LOW = ['dom:lo'], HIGH = ['dom:hi'];
// four points, so that one has no fields from the start; a field value per group; a param that only an evaluation names
const TEXT = readFileSync(new URL('../../../sims/bragg-mirror-ports.yaml', import.meta.url), 'utf8')
	.replace(/values: \["1.2 um".*?\]/, 'values: ["1.2 um", "1.5 um", "1.7 um", "2 um"]')
	.replace('  Lin:', '  part: {value: 1, unit: "1"}\n  Lin:')
	.replace(/(id: R_normal, .*?\n)/, `$1        - {id: E_s, type: max, expr: "w.Ez_abs", method: nodal, over: ${JSON.stringify(LOW)}}\n`)
	.replace(/(id: R_normal_l, .*?\n)/, `$1        - {id: E_l, type: max, expr: "w.Ez_abs", method: nodal, over: ${JSON.stringify(LOW)}}\n        - {id: P_l, type: global, expr: "part*w.S11_abs^2", unit: "1"}\n`);
const solve = async (s: Session, study: string) => { s.study = study; assert.equal((await s.computeNow()).kind, 'result', s.error); await settled(s); };
const device = (gb: number | undefined) => Object.defineProperty(globalThis.navigator, 'deviceMemory', { value: gb, configurable: true });
type Seen = { who: string; point: number; item: string; value: number | null; unit: string; why: string };

/** everything that is shown of the sweep: Sweep tab, table, answer of the agent, line plot */
async function seen(s: Session): Promise<Seen[]> {
	const out: Seen[] = [], v = s.resultsFor('sweep')!, sw = s.lastSweep!;
	sw.points.forEach((p, point) => { for (const e of Object.values(p.evals ?? {})) out.push({ who: 'Sweep tab', point, item: e.name, value: e.value, unit: e.unit, why: e.why ?? '' }); });
	const rows = (who: string, t: ReturnType<typeof tableFromSweep>, all: boolean) => t?.rows.forEach((r) => t.columns.forEach((c, k) => { if (c.kind === 'item') out.push({ who, point: all ? r.cells[0] as number - 1 : v.active, item: c.name, value: r.cells[k] as number | null, unit: c.unit, why: r.errors[k] ?? '' }); }));
	const run = await runOf(v), t = run ? await resultsClient(s.post).table(s.model.data, 'tbl_sweep', [run]) : null;
	rows('table', t ? tableOverSweep(t, v.sweep!, v.active) : tableFromSweep('tbl_sweep', 'ev_sweep', v.sweep!), true);
	const a = (await agentResultsHost(s as never).table('tbl_sweep')).value;
	rows('agent', a as never, a.rows.length > 1);
	const d = await plot1dData(resultsClient(s.post), s.model.data, plotGroup(s.model.data, 'reflection_spectrum')!, null, null, (x) => (x === 'sweep' ? { run, sweep: v.sweep } : null));
	for (const q of d.series) Array.from(q.y).forEach((y, point) => out.push({ who: 'line plot', point, item: q.name, value: Number.isNaN(y) ? null : y, unit: '', why: d.errors.map((e) => e.message).join() }));
	return out;
}
const known = new Map<string, Session>();
/** what the changed model gives when it is solved now */
async function right(s: Session): Promise<(x: Seen) => { value: number; unit: string }> {
	let f = known.get(s.model.text);
	if (!f) { f = await open(s.model.text, coarse(4)); await solve(f, 'sweep'); known.set(s.model.text, f); }
	const points = f.sweep!.points;
	return (x) => { const e = Object.values(points[x.point]!.evals!).find((q) => (x.who === 'line plot' ? q.group === 'ev_sweep' && (q.label ?? q.name) === x.item : q.name === x.item)); assert.ok(e, `${x.who}: ${x.item} is no item of the model`); return { value: e.value!, unit: e.unit }; };
}
/** every value is that of the changed model; gives those that are not there */
async function check(s: Session, when: string): Promise<Seen[]> {
	const list = await seen(s), is = await right(s);
	assert.ok(list.length);
	for (const x of list) if (x.value !== null) assert.deepEqual([x.value, x.who === 'line plot' ? '' : x.unit], [is(x).value, x.who === 'line plot' ? '' : is(x).unit], `${when}, ${x.who}: ${x.item} at point ${x.point + 1}`);
	return list.filter((x) => x.value === null);
}
const item = (s: Session, id: string, key: string) => { const ev = (s.model.data as { results: { evaluations: Array<{ items: Array<{ id: string }> }> } }).results.evaluations; for (const [g, e] of ev.entries()) { const i = e.items.findIndex((x) => x.id === id); if (i >= 0) return `/results/evaluations/${g}/items/${i}/${key}`; } throw new Error(id); };
const set = (path: string, value: unknown, op = 'replace') => [{ op, path, value }];
const EDITS: Array<[string, (s: Session) => unknown[]]> = [
	['expression', (s) => [...set(item(s, 'R_normal_l', 'expr'), 'w.S21_abs^2'), ...set(item(s, 'R_normal', 'expr'), 'w.S21_abs^2')]],
	['expression of a field', (s) => [...set(item(s, 'E_l', 'expr'), 'w.Ez_re'), ...set(item(s, 'E_s', 'expr'), 'w.Ez_re')]],
	['unit', (s) => [...set(item(s, 'R_normal_l', 'unit'), 'mrad'), ...set(item(s, 'E_l', 'unit'), 'kV/m', 'add')]],
	['selection', (s) => [...set(item(s, 'E_l', 'over'), HIGH), ...set(item(s, 'E_s', 'over'), HIGH)]],
	['dataset', () => set('/results/evaluations/0/data', 'sol_sweep')],
	['param that only an evaluation names', () => set('/params/part/value', 3)]
];
const PLACES: Array<[string, (s: Session) => Promise<void>, number | undefined]> = [
	['kept beside another study', (s) => solve(s, 's'), undefined],
	['kept beside another study, fields dropped', (s) => solve(s, 's'), 1e-7],
	['shown without a point', async (s) => { s.selectPoint(-1); assert.equal(s.solution, null); }, undefined],
	['shown at a point', async () => {}, undefined]
];
for (const [place, go, gb] of PLACES) test(`a sweep ${place}: after a change of an evaluation no old value is shown`, async () => {
	device(gb);
	try {
		const s = await open(TEXT, coarse(4));
		await solve(s, 'sweep');
		await go(s);
		const before = await seen(s), follow = () => s.followSweep();
		for (const [what, edit] of EDITS) {
			assert.ok((await s.model.apply(edit(s) as never)), what);
			assert.deepEqual(s.model.parsed!.issues.filter((i) => i.severity !== 'notice'), [], what);
			assert.equal(s.resultsFor('sweep')!.stale, false);
			await check(s, `${what}, at once`);
			await follow();
			const no = await check(s, what);
			// single numbers of the solver are read again at every point; what reads a field only where there is one
			for (const x of no) { assert.match(x.item, /^E_/, `${what}: ${x.who} has no ${x.item} at point ${x.point + 1}`); assert.match(x.why, /compute the study again/); }
			const held = s.resultsFor('sweep')!.sweep!.points.filter((p) => p.held).length;
			assert.ok(no.filter((x) => x.who === 'Sweep tab' && x.item === 'E_l').length <= 4 - held, what);
			// Undo: what was read before is right again, also where the fields are gone
			await s.model.undo();
			assert.deepEqual(await seen(s), before, `Undo of: ${what}`);
			await follow();
			assert.deepEqual(await seen(s), before, `Undo of: ${what}, read again`);
		}
	} finally { device(undefined); }
});

test('after a change of the model the kept sweep is marked everywhere, its values are its own, and Undo takes the mark back', async () => {
	for (const gb of [undefined, 1e-7]) {
		device(gb);
		try {
			const s = await open(TEXT, coarse(4));
			await solve(s, 'sweep'); await solve(s, 's');
			const before = await seen(s), marks = async () => [s.resultsFor('sweep')!.stale, (s as unknown as { lastSweepStale: boolean }).lastSweepStale, (await agentResultsHost(s as never).table('tbl_sweep')).stale];
			assert.deepEqual(await marks(), [false, false, false]);
			await s.model.apply(set('/materials/1/override/n', '1.1*nH') as never);
			await solve(s, 's');
			assert.deepEqual(await marks(), [true, true, true]); assert.deepEqual(await seen(s), before);
			await s.model.undo();
			assert.deepEqual(await marks(), [false, false, false]); assert.deepEqual(await seen(s), before);
		} finally { device(undefined); }
	}
});

test('a param that only evaluations name: the kept and the shown single study follow it', async () => {
	const s = await open(TEXT.replace('"w.S11_abs^2"', '"part*w.S11_abs^2"'), coarse(4)), value = async () => { const t = (await agentResultsHost(s as never).table('tbl_s')).value; return t.rows[0]!.cells[t.columns.findIndex((c) => c.name === 'R_normal')] as number; };
	for (const gb of [undefined, 1e-7]) {
		device(gb);
		try {
			await solve(s, 's');
			const was = await value();
			for (const then of ['s', 'sweep']) {
				if (then === 'sweep') await solve(s, 'sweep');
				await s.model.apply(set('/params/part/value', 3) as never);
				if (gb && then === 'sweep') await assert.rejects(value(), /dropped to save memory/); else assert.ok(Math.abs(await value() - 3 * was) < 1e-12);
				await s.model.undo();
				assert.equal(await value(), was);
			}
		} finally { device(undefined); }
	}
});

test('a sweep that fails leaves its message when a kept study is shown again, and a study comes back before others are dropped', async () => {
	let fail = false;
	const real = coarse(4), s = await open(TEXT, async (d, st) => { if (fail) throw new Error('no solution'); return real(d, st); });
	await solve(s, 's');
	fail = true; s.study = 'sweep'; await s.computeNow();
	assert.equal(s.status, 'error'); assert.match(s.error, /no solution/);
	assert.equal(s.showStudy('s'), true);
	assert.match(s.failed, /no solution/);
	fail = false; await solve(s, 'sweep');
	assert.equal(s.failed, '');
	// the same when the points cannot be solved at all
	const u = await open(TEXT, async (d, st) => { if (fail) throw new Error('', { cause: ['the wavelength is below zero'] }); return real(d, st); });
	await solve(u, 's');
	fail = true; u.study = 'sweep'; await u.computeNow();
	assert.equal(u.status, 'unavailable');
	assert.equal(u.showStudy('s'), true);
	assert.equal(u.failed, 'the wavelength is below zero');
	fail = false;
	// room for either of the two, not for both
	const t = await open(TEXT, coarse(4));
	await solve(t, 'sweep'); await solve(t, 's');
	const k = (t as unknown as { kept: Map<string, { bytes: number }> }).kept.get('sweep')!.bytes;
	device((k * 1.1 * 16) / 2 ** 30);
	try { assert.equal(t.showStudy('sweep'), true); assert.ok(t.solution); assert.equal(t.sweep!.points.filter((p) => p.held).length, 3); } finally { device(undefined); }
});

test('a solution without its fields keeps its steps for single numbers', () => {
	const bare = (steps?: object) => ({ fields: [], scalars: {}, ...(steps ? { steps } : {}) }) as never;
	assert.deepEqual([stepIndices(bare(), 'last'), stepIndices(bare({ kind: 'eigen', values: [1, 2, 3], unit: 'Hz' }), 'last')], [[0], [2]]);
});

test('the frequency in the table of a sweep is that of each point', async () => {
	const s = await open(TEXT, coarse(4));
	await solve(s, 'sweep');
	const v = s.resultsFor('sweep')!, t = tableOverSweep(await resultsClient(s.post).table(s.model.data, 'tbl_sweep', [(await runOf(v))!]), v.sweep!, v.active), k = t.columns.findIndex((c) => c.kind === 'step');
	assert.equal(t.rows.length, 4);
	t.rows.forEach((r, i) => assert.ok(Math.abs((r.cells[k] as number) * [1.2e-6, 1.5e-6, 1.7e-6, 2e-6][i]! / 299792458 - 1) < 1e-9, `point ${i + 1}`));
});
