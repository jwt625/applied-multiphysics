// SPDX-License-Identifier: GPL-3.0-or-later
// Time left of a run (state/remaining.ts, state/steps.ts): invented timings, played on a clock of their own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leftText, Remaining, ShownLeft, type Estimate } from '../src/lib/state/remaining.ts';
import { RunSteps, SweepSteps } from '../src/lib/state/steps.ts';

interface Play { /** estimate at the end of step k (count of ended ones) */ at: Map<number, { e: Estimate | null; real: number; text: string }>; texts: Array<[number, string]>; total: number }
/** a sweep: durations in s, `workers` at once, `bad` points end without a result; the text is read every second */
function play(d: number[], workers = 1, bad: number[] = [], period = d.length): Play {
	const r = new Remaining(d.length, false, period), shown = new ShownLeft();
	const ev: Array<{ t: number; i: number; end: boolean }> = [], free = Array.from({ length: workers }, () => 0);
	d.forEach((x, i) => { const k = free.indexOf(Math.min(...free)), t = free[k]!; ev.push({ t, i, end: false }, { t: t + x * 1000, i, end: true }); free[k] = t + x * 1000; });
	const total = Math.max(...free), at: Play['at'] = new Map(), texts: Play['texts'] = [];
	ev.sort((a, b) => a.t - b.t || Number(b.end) - Number(a.end));
	let n = 0, k = 0;
	for (let t = 0; t <= total; t += 1000) {
		while (k < ev.length && ev[k]!.t <= t) {
			const e = ev[k++]!;
			if (!e.end) { r.start(e.i, e.t); continue; }
			r.end(e.i, e.t, !bad.includes(e.i));
			while (k < ev.length && ev[k]!.t === e.t && !ev[k]!.end) r.start(ev[k]!.i, ev[k++]!.t);
			const est = r.at(e.t);
			at.set(++n, { e: est, real: total - e.t, text: shown.update(est, r.elapsed(e.t), e.t) });
		}
		texts.push([t, shown.update(r.at(t), r.elapsed(t), t)]);
	}
	return { at, texts, total };
}
const off = (p: Play, n: number): number => { const x = p.at.get(n)!; return Math.abs(x.e!.left - x.real) / x.real; };
const rep = (n: number, f: (i: number) => number): number[] => Array.from({ length: n }, (_, i) => f(i));

test('steady points: right from the second one, nothing before', () => {
	const p = play(rep(11, () => 10));
	assert.equal(p.at.get(1)!.e, null);
	assert.ok(off(p, 2) < 1e-9 && off(p, 8) < 1e-9);
	assert.equal(p.at.get(2)!.text, 'about 1 min 30 s left');
	// counts down between two points and never up
	const s = p.texts.filter(([t]) => t > 20_000 && t < p.total).map(([, x]) => x);
	assert.ok(new Set(s).size > 8 && s.every((x) => /left$/.test(x)));
	const sec = (x: string): number => { const m = /about (?:(\d+) min ?)?(?:(\d+) s)?/.exec(x); return m ? 60 * Number(m[1] ?? 0) + Number(m[2] ?? 0) : 0; };
	for (let k = 1; k < s.length; k++) assert.ok(sec(s[k]!) <= sec(s[k - 1]!), `${s[k - 1]} then ${s[k]}`);
});

test('a slow first point counts less', () => {
	const p = play([30, ...rep(10, () => 10)]);
	assert.ok(off(p, 2) < 0.55, `${off(p, 2)}`);
	assert.ok(off(p, 3) < 1e-9);
});

test('growing points: the trend is followed and the text is a range', () => {
	const p = play(rep(11, (i) => 5 + 2 * i));
	assert.ok(off(p, 5) < 0.1, `${off(p, 5)}`);
	assert.equal(p.at.get(5)!.e!.trend, 1);
	assert.match(p.at.get(6)!.text, / to |less than/);
	// growth faster than a line: too low at first, closer with each point
	const q = play(rep(11, (i) => 2 * 1.3 ** i));
	assert.ok(off(q, 8) < off(q, 5) && off(q, 8) < 0.35, `${off(q, 5)} ${off(q, 8)}`);
});

test('points in parallel: divided over the workers that run', () => {
	const p = play(rep(16, (i) => 10 + 0.4 * ((i * 7) % 5)), 4);
	assert.ok(off(p, 5) < 0.15 && off(p, 8) < 0.15, `${off(p, 5)} ${off(p, 8)}`);
	// more workers than points left
	assert.ok(Math.abs(p.at.get(14)!.e!.left - p.at.get(14)!.real) < 1500);
});

test('two parameters: the inner one sets the cost', () => {
	const row = [4, 8, 16, 32], p = play(rep(16, (i) => row[i % 4]!), 1, [], 4);
	assert.ok(off(p, 9) < 0.02, `${off(p, 9)}`);
});

test('a failed point ends early and says nothing about the cost; a running one beyond its time adds to it', () => {
	const d = rep(11, () => 10); d[3] = 0.5;
	const p = play(d, 1, [3]);
	assert.ok(off(p, 4) < 0.01 && off(p, 6) < 0.01);
	const r = new Remaining(4);
	r.start(0, 0); r.end(0, 5000, true); r.start(1, 5000); r.end(1, 10_000, true); r.start(2, 10_000);
	assert.ok(r.at(30_000)!.left > 10_000, 'the point left over is expected to take longer too');
	const none = new Remaining(4);
	none.start(0, 0); none.end(0, 5000, false); none.start(1, 5000); none.end(1, 10_000, false);
	assert.equal(none.at(10_000), null);
});

test('counted steps of one solve, also when many end between two messages', () => {
	const r = new Remaining(10_000, true);
	for (let k = 0; k <= 5000; k += 50) r.mark(k, k * 4);
	const e = r.at(20_000)!;
	assert.ok(Math.abs(e.left - 20_000) < 100 && e.spread < 0.01);
});

test('short runs stay without a text, and the words fit the size', () => {
	assert.ok(play(rep(11, () => 0.8)).texts.every(([, x]) => x === ''));
	assert.deepEqual([3, 35, 80, 60, 330, 3900].map((s) => leftText(s)), ['a few seconds left', 'about 35 s left', 'about 1 min 20 s left', 'about 1 min left', 'about 5 min 30 s left', 'about 1 h 5 min left']);
	assert.deepEqual([leftText(60, 0.4), leftText(200, 0.4), leftText(60, 0.6)], ['about 30 to 90 s left', 'about 2 to 5 min left', 'about 0 to 2 min left'.replace('about 0 to', 'less than')]);
});

test('rows and the one line of a sweep; cancel and end leave no time', () => {
	let t = 0;
	const at = (s: number) => { t = s * 1000; }, T = '2026-01-01T00:00:00.000Z';
	const r = new SweepSteps(() => {}, (p) => p, ['a', 'b', 'c', 'd', 'e'], 5, () => t);
	for (let i = 0; i < 2; i++) { at(20 * i); r.event(i, 'parse', 1, undefined, T); at(20 * (i + 1)); r.point(i, { kind: 'result' }); }
	r.event(2, 'parse', 1, undefined, T);
	assert.deepEqual(r.brief, { count: '2 of 5', of: 5, left: 'about 1 min left', tip: 'Estimated from the 2 points finished in this run' });
	at(50); r.tick();
	assert.equal(r.steps[0]!.left, 'about 50 s left');
	r.point(2, { kind: 'cancelled' }); r.finish(true);
	assert.ok(r.steps.every((s) => !s.left) && r.brief === null);
});

test('frequencies of one study: count and time; fixed marks and later physics get none', () => {
	let t = 0;
	const T = '2026-01-01T00:00:00.000Z', r = new RunSteps(() => {}, (p) => p, true, () => t);
	r.event('order', 0, 'emw', T);
	for (let k = 0; k <= 3; k++) { t = 6000 * k; r.event('solve', k / 11, `f = ${k} Hz`, T, { of: 11 }); if (!k) r.event('memory', 0, 'needs 2 GiB', T); }
	assert.equal(r.steps.at(-1)!.note, 'solving, f = 3 Hz, 4 of 11');
	assert.deepEqual([r.brief!.count, r.brief!.left], ['4 of 11', 'about 50 s left']);
	r.event('solve', 0.35, undefined, T);
	assert.deepEqual([r.brief, r.steps.at(-1)!.left], [null, '']);
	const two = new RunSteps(() => {}, (p) => p, true, () => t);
	two.event('order', 0, 'a b', T);
	for (let k = 0; k <= 3; k++) { t += 6000; two.event('solve', k / 11, 'a: x', T, { of: 11 }); }
	assert.equal(two.brief, null, 'the run goes on after this physics');
	assert.match(two.steps.find((s) => s.state === 'running')!.left!, /left$/);
});
