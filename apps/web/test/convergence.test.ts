// SPDX-License-Identifier: GPL-3.0-or-later
// Convergence curves (DevLog-092): parts joined on the page equal the record in the solution, also for a solve that fails;
// recording changes no number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ConvergenceCurve, ConvergencePart, RunContext, Solution } from '@amp/spec/types';
import { parseSpecText } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy } from '@amp/physics';
import { countEnd, CurveFeed, curvesCsv, curveSeries, DRAW_MS, inSlots, joinParts, widen, yLabelOf, type CurveView } from '../src/lib/state/convergence.ts';
import { MAX_POINTS, Recorder, recording, track } from '../../../packages/physics/src/common/convergence.ts';

const sim = (id: string) => parseSpecText(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), physicsRegistry()).data as unknown as { studies: Array<{ id: string; type: string; physics: string[] }> };
async function solve(id: string) {
	const data = sim(id), st = data.studies.find((s) => s.type !== 'parametric')!;
	const prep = await prepareRun({ spec: data as unknown as Record<string, unknown>, physicsId: st.physics[0]!, studyId: st.id });
	let live: ConvergenceCurve[] = [];
	const progress: RunContext['progress'] = (_s, _f, _m, more) => { if (more?.curves) live = joinParts(live, structuredClone(more.curves)); };
	return { sol: (await runStudy(prep, { progress })) as Solution, live, prep, st };
}

test('nonlinear, iterative linear and time-dependent models have their curves, live and kept alike', async () => {
	const want: Record<string, string[]> = { 'nafems-t2': ['nonlinear'], 'nafems-le10': ['linear'], 'nafems-t3': ['time'], 'silicon-diode': ['nonlinear', 'linear'] };
	for (const [id, kinds] of Object.entries(want)) {
		const { sol, live } = await solve(id), c = sol.convergence!;
		assert.deepEqual([...new Set(c.map((x) => x.kind))].sort(), [...kinds].sort(), id);
		assert.deepEqual(live, structuredClone(c), id);
		for (const x of c) {
			assert.equal(x.x.length, x.y.length);
			assert.ok(x.x.every((v, i) => v === i + 1) && x.y.every((v) => Number.isFinite(v) && v >= 0), `${id} ${x.name}`);
			assert.ok(x.solves.every((s) => s.ok === true), `${id} ${x.name}`);
			if (x.kind === 'linear') x.solves.forEach((s, k) => assert.ok(x.y[(x.solves[k + 1]?.from ?? x.y.length) - 1]! <= s.tol!, `${id}: ends at its tolerance`));
		}
	}
});

test('a direct solve has no curve, and a module run without the driver gives the same numbers', async () => {
	assert.equal((await solve('kirsch-plate')).sol.convergence, undefined);
	const { sol, prep, st } = await solve('nafems-t2');
	const { heatModule } = await import('@amp/physics');
	const plain = await heatModule.run({ ...prep, physicsId: st.physics[0]!, progress: () => {} });
	assert.deepEqual([...plain.fields[0]!.data], [...sol.fields[0]!.data]);
	assert.equal(plain.convergence, undefined);
});

test('a solve that fails keeps its curve; a cancelled one stays open', async () => {
	for (const stop of [false, true]) {
		let live: ConvergenceCurve[] = [];
		const rec = new Recorder((p: ConvergencePart[]) => { live = joinParts(live, structuredClone(p)); });
		await assert.rejects(recording(rec, async () => { const t = track('nonlinear', 'T', 'change')!.begin(1e-9); t.push(1); t.push(0.5); throw new Error('no'); }, () => stop));
		assert.deepEqual([live[0]!.y, live[0]!.solves[0]!.ok], [[1, 0.5], stop ? null : false]);
		const s = curveSeries(live[0]!, (x) => x, false);
		assert.deepEqual(s.missed, stop ? { x: [], y: [] } : { x: [2], y: [0.5] });
	}
	assert.equal(track('linear', 'x', 'y'), null, 'nothing is recorded outside of a run');
});

test('long records stay bounded and keep the true count', () => {
	const rec = new Recorder(), t = rec.track({ kind: 'linear', name: 'a', quantity: 'r', unit: '1' });
	for (let k = 0; k < 4000; k++) { t.begin(1e-3); for (let i = 0; i < 5; i++) t.push(10 ** -i); t.end(true); }
	const c = t.curve;
	assert.ok(c.x.length <= 2 * MAX_POINTS + 5 && c.solves.length + c.dropped! === 4000);
	assert.equal(c.x.at(-1), 20_000);
	assert.ok(c.solves.every((s) => c.y[s.from] === 1));
	const one = rec.track({ kind: 'time', name: 'b', quantity: 'q', unit: '1/s' }).begin();
	for (let i = 0; i < 20_000; i++) one.push(1);
	assert.ok(one.curve.x.length <= 2 * MAX_POINTS && one.curve.x.at(-1) === 20_000);
});

test('pieces, tolerance and the table', () => {
	const c: ConvergenceCurve = { kind: 'linear', name: 'GMRES', physics: 'em', quantity: 'residual over right side', unit: '1', x: [1, 2, 3], y: [1, 0.1, 1], solves: [{ from: 0, tol: 0.1, ok: true, at: 'f = 1, 2 GHz' }, { from: 2, tol: 0.1, ok: false }] };
	const s = curveSeries(c, () => 'Waves', true);
	assert.deepEqual([s.name, s.x, s.tol.y, s.missed.x], ['Waves: GMRES', [1, 2, NaN, 3], [0.1, 0.1, 0.1, 0.1], [3]]);
	assert.deepEqual([s.where(1), s.where(3)], ['solve 1 of 2, f = 1, 2 GHz, tolerance 0.1', 'solve 2 of 2, tolerance 0.1, not reached']);
	assert.equal(yLabelOf([c]), 'residual over right side');
	assert.equal(curvesCsv([c], () => 'Waves').split('\n')[1], 'Linear iterations,Waves,GMRES,residual over right side,1,1,"f = 1, 2 GHz",1,1,0.1,yes');
});

const part = (name: string, y: number[], from = 0, kind: 'nonlinear' | 'linear' = 'nonlinear'): ConvergencePart => ({ index: kind === 'linear' ? 1 : 0, head: { kind, name, quantity: 'r', unit: '1' }, from, x: y.map((_, i) => from + i + 1), y, solvesFrom: 0, solves: [{ from: 0, tol: 1e-6, ok: null }] });

test('feed: parts are drawn together, none is lost, and curves keep their places', async () => {
	const views: CurveView[] = [], feed = new CurveFeed('s', (v) => views.push(v));
	feed.take([{ ...part('b', [], 0, 'linear'), solves: [] }]);   // named before it has a point
	for (let i = 0; i < 40; i++) feed.take([part('a', [10 ** -i], i)]);
	assert.equal(views.length, 1, 'nothing is drawn per part');
	await new Promise((r) => setTimeout(r, 2 * DRAW_MS));
	assert.equal(views.length, 2);
	assert.deepEqual(views[1]!.points.get(-1)![0]!.y, Array.from({ length: 40 }, (_, i) => 10 ** -i));
	assert.deepEqual(views[1]!.slots.map((x) => x.name), ['b', 'a']);
	assert.deepEqual(inSlots(views[1]!.slots, []).map((c) => c.x.length), [0, 0]);
	feed.take([part('a', [5], 40)]);
	feed.close();
	assert.equal(views.at(-1)!.points.get(-1)![0]!.y.length, 41, 'the end of a run waits for nothing');
	assert.ok(views.length === 3);
	feed.stop();
});

test('feed: one point of a sweep is followed to its end, and no point comes back', () => {
	let v!: CurveView;
	const shown: number[] = [], feed = new CurveFeed('s', (x) => { v = x; if (x.live !== shown.at(-1)) shown.push(x.live); });
	const send = (...ps: number[]) => { for (const p of ps) feed.take([part('a', [1, 0.1])], p); feed.flush(); };
	send(0, 1); send(2, 0); send(1);
	assert.equal(v.live, 1);
	feed.end(1); send(3);
	assert.equal(v.live, 1, 'shown once more when complete');
	feed.flush();
	assert.equal(v.live, 3);
	feed.end(3); feed.flush(); feed.flush();
	assert.equal(v.live, 2, 'the newest one at work');
	feed.end(2); feed.end(0); feed.flush(); feed.flush();
	assert.equal(v.live, 2, 'stays when none is left');
	assert.deepEqual(shown, [-1, 1, 3, 2]);
	feed.stop();
});

test('axes grow in decades and rounded counts', () => {
	assert.deepEqual([1, 10, 11, 21, 51, 100, 101, 12000].map(countEnd), [10, 10, 20, 50, 100, 100, 200, 20000]);
	const a = widen(undefined, 1, 30)!;
	assert.deepEqual(a, { x: [0, 10], y: [10, 100] });
	assert.equal(widen(a, 7, 50), a);
	assert.deepEqual(widen(a, 12, 3e-4), { x: [0, 20], y: [1e-4, 100] });
	assert.deepEqual(widen(undefined, 1, 100), { x: [0, 10], y: [100, 1000] });
	assert.equal(widen(a, 3, 0), a);
});
