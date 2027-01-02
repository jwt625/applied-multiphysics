// SPDX-License-Identifier: GPL-3.0-or-later
// Ranges and ticks of plots for values that are constant, constant up to rounding, or of any size: no loop may run for
// ever (DevLog-108: a uniform temperature of 298.15 K filled the memory of the page).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSpecText } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy } from '@amp/physics';
import { axisRange, isConstant, multiples, ROUNDING_PICTURE } from '../src/lib/gfx/axis-range.ts';
import { logTicks, niceTicks } from '../src/lib/gfx/ticks.ts';
import { grid3d } from '../src/lib/gfx/grid3d.ts';
import { axisTicks, toPixel, zoomAt, type Range } from '../src/lib/results/plot-zoom.ts';

const T = 298.15, NOISE = 1.1368683772161603e-13;

test('a constant, exact or up to rounding, lies in the middle of its axis with short labels', () => {
	for (const [lo, hi] of [[T, T], [T - NOISE, T + NOISE], [-T - NOISE, -T], [1e-30, 1e-30], [5e9, 5e9 + 1e-6]] as const) {
		const r = axisRange(lo, hi), t = axisTicks(r, false, 6), y = toPixel(r, lo, 0, 1);
		assert.ok(y > 0.49 && y < 0.51, `${lo}: ${y}`);
		assert.ok(t.length >= 3 && t.length < 15, `${lo}: ${t.length} ticks`);
		assert.ok(t.every((x) => x.text.length <= 8), t.map((x) => x.text).join(' '));
	}
	assert.deepEqual(axisRange(0, 0), [-0.05, 0.05]);
	// on a log axis a difference is a ratio, also at the value 1
	assert.deepEqual(axisRange(-2e-15, 2e-15, { log: true }).map((v) => Math.sign(v)), [-1, 1]);
	assert.ok(axisRange(-2e-15, 2e-15, { log: true })[1] > 1e-3 || isConstant(-2e-15, 2e-15, undefined, true));
});

test('a small true variation on a large offset stays visible, and its labels differ', () => {
	for (const d of [1e-3, 1e-6, 1e-8]) {
		const r = axisRange(T, T + d), t = axisTicks(r, false, 6);
		assert.ok(toPixel(r, T + d, 0, 1) - toPixel(r, T, 0, 1) > 0.9, `${d}`);
		assert.ok(t.length >= 3 && new Set(t.map((x) => x.text)).size === t.length, t.map((x) => x.text).join(' '));
	}
	// a colour picture is computed in single precision
	assert.ok(!isConstant(T, T * (1 + 3e-6), ROUNDING_PICTURE)); assert.ok(isConstant(T, T * (1 + 3e-8), ROUNDING_PICTURE));
});

test('the strongest zoom by the visitor still has ticks', () => {
	const home: Range = axisRange(298, 299); let r: Range = home;
	for (let i = 0; i < 200; i++) r = zoomAt(r, T, 0.5, home) ?? r;
	const t = axisTicks(r, false, 5);
	assert.ok(r[1] - r[0] < 2e-4 && t.length >= 3, `${r[1] - r[0]}, ${t.length}`);
});

test('every tick loop ends, whatever it is given', () => {
	const odd = [0, -0, 1, -1, T, T + NOISE, T - NOISE, 1e-300, -1e-300, 5e-324, 1e300, -1e300, 1.7976931348623157e308, -1.7976931348623157e308, 2 ** 53, 2 ** 53 + 2, 1e-15, NaN, Infinity, -Infinity];
	for (const a of odd) for (const b of odd) for (const n of [0, 1, 5, 14, NaN, Infinity, -3]) {
		for (const t of [niceTicks(a, b, n), logTicks(a, b), axisTicks([a, b], false, n), axisTicks([a, b], true, n), axisTicks([b, a], false, n), multiples(a, b, n), multiples(a, b, 1e-300)]) assert.ok(t.length <= 1000, `${a} ${b} ${n}: ${t.length}`);
		for (const log of [false, true]) { const r = axisRange(a, b, { log }); assert.ok(r[1] >= r[0] && r.every(Number.isFinite), `${a} ${b}: ${r}`); assert.ok(axisTicks(r, log, n).length <= 1000); }
	}
	assert.ok(grid3d([1e-9, 1e-9, 1e-9], [1e6, 0, 0], '---', { unit: 'm', f: 1 }).lines.length < 1e5);
});

test('ticks of ordinary ranges are as before', () => {
	assert.deepEqual(niceTicks(0, 1, 5), [0, 0.2, 0.4, 0.6000000000000001, 0.8, 1]);
	assert.deepEqual(niceTicks(-3, 7, 4), [-2.5, 0, 2.5, 5]);
	assert.deepEqual(logTicks(0.5, 2000), [1, 10, 100, 1000]);
});

test('the temperature of the two models that stopped the page draws as a flat line', async () => {
	for (const id of ['die-warpage-3d', 'glass-panel-buildup-step']) {
		const spec = parseSpecText(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), physicsRegistry()).data as never;
		const sol = await runStudy(await prepareRun({ spec }), { studyId: 'std1' }), f = sol.fields.find((x) => x.name === 'T')!;
		let lo = Infinity, hi = -Infinity; for (const v of f.data) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
		assert.ok(hi - lo < 1e-9, `${id}: uniform, ${hi - lo}`);
		const t = axisTicks(axisRange(lo, hi), false, 6);
		assert.ok(t.length >= 3 && t.length < 15 && t.every((x) => x.text.length <= 6), `${id}: ${t.map((x) => x.text).join(' ')}`);
	}
});
