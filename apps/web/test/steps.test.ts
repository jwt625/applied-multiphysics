// SPDX-License-Identifier: GPL-3.0-or-later
// Steps of the Progress tab (state/steps.ts). The stage sequences are those the runner and the physics modules send:
// a stage is not closed by the engine, some physics send nothing, and 0.1 / 0.3 / 0.35 are fixed marks, not counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { orderMsg, RunSteps, stateText, SweepSteps, type Step } from '../src/lib/state/steps.ts';

const T = '2026-01-01T00:00:00.000Z';
const NAMES: Record<string, string> = { ec: 'Electric currents', ht: 'Heat transfer', ewg: 'Waveguide modes', es: 'Electrostatics', solid: 'Solid mechanics' };
const mk = (order: string[][] | null = [['ewg']]) => {
	const r = new RunSteps(() => {}, (p) => NAMES[p] ?? p);
	const ev = (stage: string, frac: number, msg?: string) => r.event(stage, frac, msg, T);
	ev('parse', 1, '@amp/physics registry, 4.0 ms'); ev('mesh', 0); ev('mesh', 1, '100 tri6 cells, @amp/physics prepareRun (solve order)');
	if (order) ev('order', 0, orderMsg(order));
	return { r, ev, states: () => r.steps.map((s) => s.state), at: (label: string): Step => r.steps.find((s) => s.label === label)! };
};

test('a finished direct solve reads as finished in every step, without a bar', () => {
	const { r, ev, states, at } = mk();
	assert.deepEqual(states(), ['done', 'done', 'running']);
	ev('model', 0); ev('solve', 0.1);
	assert.equal(at('Solve: Waveguide modes').frac, null, 'a fixed mark is no fraction');
	assert.equal(at('Solve: Waveguide modes').note, 'solving');
	r.finish({ kind: 'result' });
	assert.deepEqual(states(), ['done', 'done', 'done']);
	assert.ok(r.steps.every((s) => s.frac === null));
	assert.equal(at('Build the mesh').note, '100 tri6 cells');
});

test('a fraction is shown only when the engine counts', () => {
	const { ev, at } = mk();
	const f = () => at('Solve: Waveguide modes').frac;
	ev('solve', 0, 'k point 1 of 4'); assert.equal(f(), null);
	ev('solve', 0.25, 'k point 2 of 4'); assert.equal(f(), 0.25);
	ev('solve', 0.5, 'k point 3 of 4'); assert.equal(f(), 0.5);
	ev('factor', 0.3); assert.equal(f(), null);
	ev('solve', 0.35); assert.equal(f(), null);
	ev('solve', 0.35); assert.equal(f(), null);
});

test('coupled physics have a step each; one that sends nothing is done when the next begins', () => {
	const { r, ev, states } = mk([['es'], ['ht'], ['ewg']]);
	assert.deepEqual(states(), ['done', 'done', 'running', 'waiting', 'waiting']);
	ev('assemble', 0, 'ht');
	assert.deepEqual(states(), ['done', 'done', 'done', 'running', 'waiting']);
	ev('done', 1, 'ht');
	assert.deepEqual(states(), ['done', 'done', 'done', 'done', 'running']);
	ev('model', 0, 'ewg'); ev('solve', 0.1, 'ewg');
	r.finish({ kind: 'result' });
	assert.deepEqual(new Set(states()), new Set(['done']));
});

test('a step with words of its own shows them', () => {
	const { r, ev, states } = mk(null);
	ev('order', 0, orderMsg([['ewg'], ['solid']], ['Optical modes, 1 %', undefined]));
	assert.deepEqual(r.steps.slice(2).map((s) => s.label), ['Solve: Optical modes, 1 %', 'Solve: Solid mechanics']);
	ev('solve', 0.1, 'solid');
	assert.deepEqual(states(), ['done', 'done', 'done', 'running']);
});

test('physics solved as one system share a step that ends with the run', () => {
	const { r, ev, states } = mk([['solid', 'es']]);
	assert.equal(r.steps[2]!.label, 'Solve: Solid mechanics + Electrostatics');
	ev('done', 1, 'solid');
	assert.deepEqual(states(), ['done', 'done', 'running']);
});

test('failed, skipped and cancelled steps', () => {
	const solve = mk([['ec'], ['ht']]);
	solve.r.finish({ kind: 'unavailable' });
	assert.deepEqual(solve.states(), ['done', 'done', 'failed', 'skipped']);
	const notReady = mk(null);
	notReady.r.finish({ kind: 'unavailable' });
	assert.deepEqual(notReady.states(), ['done', 'done', 'skipped']);
	const bad = new RunSteps(() => {}, (p) => p);
	bad.finish({ kind: 'error' });
	assert.deepEqual(bad.steps.map((s) => s.state), ['failed', 'skipped', 'skipped']);
	const stop = mk([['ec'], ['ht']]);
	stop.r.finish({ kind: 'cancelled' });
	assert.deepEqual(stop.states(), ['done', 'done', 'cancelled', 'skipped']);
});

test('preparation notes are a done step between mesh and solve', () => {
	const { r, ev } = mk(null);
	ev('prepare', 1, 'a'); ev('prepare', 1, 'b'); ev('order', 0, 'ewg');
	assert.deepEqual(r.steps.map((s) => [s.label, s.state]), [['Read the model', 'done'], ['Build the mesh', 'done'], ['Prepare the inputs', 'done'], ['Solve: Waveguide modes', 'running']]);
	assert.equal(r.steps[2]!.note, 'a; b');
});

test('a sweep counts its points; each point has one state', () => {
	const r = new SweepSteps(() => {}, (p) => NAMES[p] ?? p, ['d = 1 mm', 'd = 2 mm', 'd = 3 mm']);
	r.event(0, 'parse', 1, undefined, T); r.event(1, 'parse', 1, undefined, T);
	assert.deepEqual(r.steps.map((s) => s.state), ['running', 'running', 'running', 'waiting']);
	r.point(1, { kind: 'result' });
	assert.equal(r.steps[0]!.frac, 1 / 3);
	r.point(0, { kind: 'unavailable', reasons: ['no value'] });
	assert.deepEqual([r.steps[1]!.state, r.steps[1]!.note], ['failed', 'no value']);
	r.finish(true);
	assert.deepEqual(r.steps.map((s) => s.state), ['cancelled', 'failed', 'done', 'skipped']);
	assert.equal(r.steps[0]!.note, '1 of 3 points solved, 1 failed, 1 skipped');
});

test('a finished sweep says in its state that points have no result', () => {
	const end = (kinds: Array<'result' | 'error'>) => {
		const r = new SweepSteps(() => {}, (p) => p, kinds.map((_, i) => `d = ${i} mm`));
		kinds.forEach((kind, i) => r.point(i, { kind }));
		r.finish();
		return [r.steps[0]!.state, stateText(r.steps[0]!), r.steps[0]!.note];
	};
	assert.deepEqual(end(['result', 'error', 'result']), ['partial', '1 failed', '2 of 3 points solved, 1 failed']);
	assert.deepEqual(end(['result', 'result']), ['done', 'done', '2 of 2 points solved']);
	assert.deepEqual(end(['error', 'error']), ['failed', 'failed', '0 of 2 points solved, 2 failed']);
	const stop = new SweepSteps(() => {}, (p) => p, ['a', 'b', 'c', 'd']);
	for (const i of [0, 1]) stop.event(i, 'parse', 1, undefined, T);
	stop.point(0, { kind: 'result' });
	for (const i of [1, 2, 3]) stop.point(i, { kind: 'cancelled' });
	stop.finish(true);
	assert.equal(stop.steps[0]!.note, '1 of 4 points solved, 1 cancelled, 2 skipped');
});

test('the visible names carry no stage id of the engine; the ids are in the hover text', () => {
	const { r, ev } = mk([['ht'], ['ewg']]);
	ev('assemble', 0, 'ht');
	for (const s of r.steps) assert.doesNotMatch(`${s.label} ${s.note}`, /@amp|run\/|prepareRun|\bht\b/);
	assert.match(r.steps[2]!.tip, /^assemble/);
});

test('the runner sends the solve order before the solve, and every progress row goes through the steps', () => {
	const w = readFileSync(new URL('../src/lib/engine/runner.worker.ts', import.meta.url), 'utf8');
	assert.ok(w.indexOf("progress('order'") > w.indexOf("progress('mesh', 1") && w.indexOf("progress('order'") < w.indexOf('drv.runStudy({'));
	const b = readFileSync(new URL('../src/lib/workbench/Bottom.svelte', import.meta.url), 'utf8');
	assert.match(b, /#each appLog\.steps as/);
});
