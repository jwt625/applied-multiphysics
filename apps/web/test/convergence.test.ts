// SPDX-License-Identifier: GPL-3.0-or-later
// Convergence curves (DevLog-092): parts joined on the page equal the record in the solution, also for a solve that fails;
// recording changes no number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ConvergenceCurve, ConvergencePart, RunContext, Solution } from '@amp/spec/types';
import { parseSpecText } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy } from '@amp/physics';
import { axesOf, CurveFeed, curvesCsv, curveSeries, DRAW_MS, inSlots, joinParts, missedKinds, yLabelOf, type CurveView } from '../src/lib/state/convergence.ts';
import { MAX_POINTS, MODES_SHOWN, modeSearch, Recorder, recording, track } from '../../../packages/physics/src/common/convergence.ts';

const sim = (id: string) => parseSpecText(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), physicsRegistry()).data as unknown as { studies: Array<{ id: string; type: string; physics: string[] }> };
async function solve(id: string) {
	const data = sim(id), st = data.studies.find((s) => s.type !== 'parametric')!;
	const prep = await prepareRun({ spec: data as unknown as Record<string, unknown>, physicsId: st.physics[0]!, studyId: st.id });
	let live: ConvergenceCurve[] = [];
	const progress: RunContext['progress'] = (_s, _f, _m, more) => { if (more?.curves) live = joinParts(live, structuredClone(more.curves)); };
	return { sol: (await runStudy(prep, { progress })) as Solution, live, prep, st };
}

test('nonlinear, iterative linear and time-dependent models have their curves, live and kept alike', async () => {
	const want: Record<string, string[]> = { 'nafems-t2': ['nonlinear'], 'nafems-le10': ['linear'], 'nafems-t3': ['time'], 'silicon-diode': ['nonlinear', 'linear', 'ramp'] };
	for (const [id, kinds] of Object.entries(want)) {
		const { sol, live } = await solve(id), c = sol.convergence!;
		assert.deepEqual([...new Set(c.map((x) => x.kind))].sort(), [...kinds].sort(), id);
		assert.deepEqual(live.filter((x) => x.x.length), structuredClone(c), id);   // a curve can be named and stay empty
		for (const x of c) {
			assert.equal(x.x.length, x.y.length);
			assert.ok(x.x.every((v, i) => v === i + 1) && x.y.every((v) => Number.isFinite(v) && v >= 0), `${id} ${x.name}`);
			assert.ok(x.kind === 'ramp' || x.solves.every((s) => s.ok === true), `${id} ${x.name}`);
			if (x.kind === 'linear') x.solves.forEach((s, k) => assert.ok(x.y[(x.solves[k + 1]?.from ?? x.y.length) - 1]! <= s.tol!, `${id}: ends at its tolerance`));
		}
	}
});

async function modeCurves(list: ReadonlyArray<readonly [id: string, modes: number, more: boolean]>) {
	for (const [id, modes, more] of list) {
		const { sol, live, prep, st } = await solve(id), c = sol.convergence!.filter((x) => x.kind === 'modes');
		assert.deepEqual(live, structuredClone(sol.convergence), id);
		assert.deepEqual(c.map((x) => x.name), [...Array.from({ length: modes }, (_, k) => `Mode ${k + 1}`), ...(more ? ['Other modes'] : [])], id);
		for (const x of c) {
			assert.ok(x.x.length > 1 && x.x.every((v, i) => !i || v > x.x[i - 1]!), `${id}: no line goes back`);
			x.solves.forEach((s, k) => { assert.equal(s.ok, true); assert.ok(x.y[(x.solves[k + 1]?.from ?? x.y.length) - 1]! <= s.tol!, `${id} ${x.name}: ends at its tolerance`); });
		}
		if (more) continue;   // slow ones: the same loops
		const { registry } = await import('@amp/physics');
		const type = (prep.spec as unknown as { physics: Array<{ id: string; type: string }> }).physics.find((x) => x.id === st.physics[0])!.type;
		const plain = await registry[type]!.run({ ...prep, physicsId: st.physics[0]!, progress: () => {} });
		assert.equal(plain.convergence, undefined);
		assert.deepEqual([...(plain.steps?.values ?? [])], [...(sol.steps?.values ?? [])], id);
		assert.deepEqual([...plain.fields[0]!.data], [...sol.fields[0]!.data], id);
		assert.equal(plain.stats.iterations, sol.stats.iterations, id);
	}
}

test('a mode search has a curve per mode against the vectors tried, and the record changes no number', () => modeCurves([['cylinder-cavity-axisym', 6, false], ['si-strip-te0', 2, false], ['pancake-absorber-stack', 3, false]]));
test('bands: as many curves as bands, also where the solver holds every value twice', async () => {
	const data = sim('phc-triangular-rods-bands'), st = data.studies[0]! as unknown as { id: string; physics: string[]; settings: { kPath: unknown[]; interpolate: number; nBands: number } };
	Object.assign(st.settings, { kPath: st.settings.kPath.slice(0, 2), interpolate: 1, nBands: 3 });
	const c = ((await runStudy(await prepareRun({ spec: data as unknown as Record<string, unknown>, physicsId: st.physics[0]!, studyId: st.id }), {})) as Solution).convergence!;
	assert.deepEqual(c.map((x) => x.name), ['Mode 1', 'Mode 2', 'Mode 3', 'Other modes']);
	assert.ok(c.every((x) => x.solves.length === c[0]!.solves.length && x.solves.length > 1));
});
// three searches one after the other in the second model
test('mode search with losses and with an absorbing layer: the values beyond those asked for share a curve', () => modeCurves([['leaky-si-wire', 2, true], ['open-ring-resonator', 2, true]]));

test('mode search: further values share a curve, a new shift goes on, and only modes above the tolerance are missed', async () => {
	const rec = new Recorder();
	await recording(rec, async () => {
		const a = modeSearch({ modes: 2, tol: 1e-6 })!;
		a.step(4, [1e-3, 1]); a.resume(); a.step(4, [1e-7, 1e-2, 0.5, 0.7]); a.end(false);
		const b = modeSearch({ modes: 1, tol: 1e-6, per: 2 })!;
		b.step(6, [0, 1e-9]); b.end(true);
		return {};
	}, () => false);
	const [one, two, rest] = rec.curves();
	assert.deepEqual([one!.x, one!.y, one!.solves.map((s) => s.ok)], [[4, 8, 14], [1e-3, 1e-7, 1e-9], [true, true]]);
	assert.deepEqual([two!.x, two!.solves[0]!.ok], [[4, 8], false]);
	assert.deepEqual([rest!.name, rest!.x, rest!.y], ['Other modes', [8], [0.7]]);
	const s = curveSeries(one!, (x) => x, false);
	assert.equal(s.where(0), 'search 1 of 2, threshold 1e-6');
	await recording(rec, async () => { modeSearch({ modes: 90, tol: 1e-6 }); return {}; }, () => false);
	assert.equal(rec.tracks.length, MODES_SHOWN + 1);
	assert.equal(modeSearch({ modes: 1, tol: 1 }), null);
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
	assert.deepEqual([s.where(1), s.where(3)], ['solve 1 of 2, f = 1, 2 GHz, threshold 0.1', 'solve 2 of 2, threshold 0.1, not reached']);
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

test('plots of the run in which a solve missed its threshold', () => {
	const c: ConvergenceCurve = { kind: 'modes', name: 'a', quantity: 'r', unit: '1', x: [1, 9], y: [1, 0.1], solves: [{ from: 0, tol: 1, ok: false }] };
	assert.deepEqual([...missedKinds(new Map([[0, [c]]]))], ['modes']);
});

test('the axes fit the points; a threshold belongs to them only when it is near', () => {
	const y = (lo: number, hi: number, ...tol: number[]) => axesOf({ x: [1, 9], y: [lo, hi], ...(tol.length ? { tol: [Math.min(...tol), Math.max(...tol)] as [number, number] } : {}) }).y.map((v) => Number(v.toPrecision(3)));
	assert.deepEqual(y(1e-15, 1e-13, 1e-8), [1e-15, 1e-13], 'far above');
	assert.deepEqual(y(1e-5, 1, 1e-8), [1e-5, 1], 'far below');
	assert.deepEqual(y(5e-8, 1, 1e-8), [1e-8, 1], 'near: the curve comes down to it');
	assert.deepEqual(y(5e-8, 1, 1e-14, 1e-8), [1e-8, 1], 'only the near one of two');
	assert.deepEqual(y(1e-14, 1e-14, 1e-8), [7.08e-15, 1.41e-14], 'one value stands in the middle of a factor of two');
	const [lo, hi] = y(1e-14, 1.001e-14);
	assert.ok(hi! / lo! > 1.99, 'rounding does not fill the plot');
	const x = (r: [number, number], along?: Parameters<typeof axesOf>[0]['along']) => axesOf({ x: r, y: [1, 1], ...(along ? { along } : {}) }).x;
	assert.deepEqual([x([1, 1]), x([1, 50])], [[0, 2.04], [0, 51]], 'counts start at 0 and end at the last one');
	const f = { name: 'frequency', unit: 'Hz', from: 100, to: 300 };
	assert.deepEqual([x([200, 200], f), x([200, 300], f), x([200, 200], { ...f, from: 200, to: 200 })], [[190, 210], [196, 304], [190, 210]]);
});

test('during a run the axes only grow, also when the points come out of order and from several sweep points', () => {
	let view: CurveView | null = null;
	const feed = new CurveFeed('s', (v) => (view = v)), head = { kind: 'direct' as const, name: 'Direct solve', quantity: 'r', unit: '1', along: { name: 'frequency', unit: 'Hz', from: 100, to: 300 } };
	const spans = [[200, 3e-15], [300, 5e-15], [100, 4e-15]].map(([x, y], k) => { feed.take([{ index: 0, head, from: k, x: [x!], y: [y!], solvesFrom: k, solves: [{ from: k, tol: 1e-8, ok: null }] }]); feed.flush(); return view!.extents.direct!; });
	assert.deepEqual(spans.map((s) => s.x), [[200, 200], [200, 300], [100, 300]]);
	assert.deepEqual([spans[2]!.y, spans[2]!.tol], [[3e-15, 5e-15], [1e-8, 1e-8]]);
	const d = curveSeries(view!.points.get(-1)![0]!, (id) => id, false);
	assert.deepEqual([d.x, d.tol, d.where(1)], [[200, 300, 100], { x: [100, 300], y: [1e-8, 1e-8] }, 'solve 2, threshold 1e-8']);
	feed.stop();
});
