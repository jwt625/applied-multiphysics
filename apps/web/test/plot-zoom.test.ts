// SPDX-License-Identifier: GPL-3.0-or-later
// Zoom rules of a plot: pixel and value, what a drag selects, limits, ticks at strong zoom, lines cut at the frame.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atPixel, axisTicks, clipLine, dragBox, dragMode, fromScale, limit, regionAt, shift, toPixel, toScale, traceLine, wheelFactor, zoomAt, type Range } from '../src/lib/results/plot-zoom.ts';

const f = { left: 58, top: 8, w: 400, h: 260 };
const near = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not ${b}`);

test('pixel and value are inverse on both axes, linear and log', () => {
	for (const log of [false, true]) for (const up of [false, true]) {
		const r: Range = [toScale(0.2, log), toScale(50, log)];
		for (const v of [0.2, 1.55, 50]) near(fromScale(atPixel(r, toPixel(r, toScale(v, log), 58, 400, up), 58, 400, up), log), v);
	}
	assert.equal(toPixel([0, 1], 1, 8, 260, true), 8);
	assert.equal(toPixel([0, 1], 1, 58, 400), 458);
});

test('a drag: short is a click, flat or steep zooms one axis, on a strip only that axis', () => {
	assert.equal(dragMode('both', 3, -4), null);
	assert.deepEqual([[100, 5], [-100, -11], [300, 20], [4, 80], [-11, -100], [60, 40], [15, 10], [30, 14]].map(([x, y]) => dragMode('both', x!, y!)), ['x', 'x', 'x', 'y', 'y', 'both', 'both', 'both']);
	assert.deepEqual([dragMode('x', 40, 200), dragMode('x', 2, 200), dragMode('y', 200, 40), dragMode('y', 200, 2)], ['x', null, 'y', null]);
	assert.deepEqual([regionAt(f, 100, 100), regionAt(f, 100, 280), regionAt(f, 20, 100), regionAt(f, 20, 280), regionAt(f, 460, 100)], ['both', 'x', 'y', null, null]);
	assert.deepEqual(dragBox(f, 'both', [200, 100], [900, 20]), { left: 200, top: 20, w: 258, h: 80 });
	assert.deepEqual(dragBox(f, 'x', [200, 100], [150, 104]), { left: 150, top: 8, w: 50, h: 260 });
	assert.deepEqual(dragBox(f, 'y', [200, 100], [204, -50]), { left: 58, top: 8, w: 400, h: 92 });
});

test('the wheel keeps the value under the pointer; a view stays inside home and stops at the limit', () => {
	const home: Range = [0, 10], r = zoomAt(home, 3, 0.5, home)!;
	near(r[0], 1.5); near(r[1], 6.5);
	near(toPixel(r, 3, 0, 1), toPixel(home, 3, 0, 1));
	assert.equal(zoomAt(r, 3, 100, home), null);
	assert.deepEqual(shift([2, 4], 100, home), [8, 10]);
	assert.deepEqual(shift([2, 4], -100, home), [0, 2]);
	assert.deepEqual(limit([6, 2], home), [2, 6]);
	assert.equal(limit([-5, 20], home), null);
	assert.equal(limit([NaN, 3], home), null);
	for (const h of [home, [1.44, 1.47], [-3.2, 1.7], [1e10, 1e10 + 1], [-1e-6, 2e-6]] as Range[]) {
		const at = h[0] + (h[1] - h[0]) * 0.37;
		let v: Range = h;
		for (let i = 0; i < 200; i++) v = zoomAt(v, at, 0.8, h)!;
		assert.ok(v[1] - v[0] >= (h[1] - h[0]) * 0.99e-4 && v[0] < at && v[1] > at, `${v}`);
		near((at - v[0]) / (v[1] - v[0]), 0.37, 1e-3);
	}
	near(wheelFactor(100, 0, false), 1.197, 1e-3);
	assert.ok(wheelFactor(-4, 0, true) < 0.97 && wheelFactor(1e6, 0, false) === 2 && wheelFactor(-1e6, 2, true) === 0.5);
	near(wheelFactor(3, 1, false), wheelFactor(99, 0, false));
});

test('ticks: three or more in every view down to the limit, all inside it, no two labels alike, each label its value', () => {
	const homes: Array<[Range, boolean]> = [[[1.44, 1.47], false], [[0, 1200], false], [[-250, 700], false], [[8.1e-6, 9.4e-6], false], [[1e5, 3e6], false], [[Math.log10(0.2), Math.log10(100)], true], [[-7, 0.5], true], [[9.8, 19.2], true], [[-0.05, 0.02], true]];
	for (const [h, log] of homes) for (const place of [0.02, 0.37, 0.9]) {
		const at = h[0] + (h[1] - h[0]) * place;
		let v: Range = h;
		for (let i = 0; i < 60; i++) {
			const t = axisTicks(v, log, 5), text = t.map((x) => x.text), slack = (v[1] - v[0]) * 1e-6;
			assert.ok(t.length >= 3 && t.length <= 17, `${v} ${text}`);
			assert.equal(new Set(text).size, text.length, `${v} ${text}`);
			assert.ok(text.every((x) => x.length <= 13), `${text}`);
			for (const x of t) { assert.ok(toScale(x.v, log) >= v[0] - slack && toScale(x.v, log) <= v[1] + slack, `${v} ${x.text}`); near(toScale(Number(x.text), log), toScale(x.v, log), (v[1] - v[0]) * 1e-3); }
			v = zoomAt(v, at, 0.8, h)!;
		}
	}
	assert.deepEqual(axisTicks([-3, 2], true, 5).map((t) => t.text), ['0.001', '0.01', '0.1', '1', '10', '100']);
	assert.deepEqual(axisTicks([0, 1], false, 5).map((t) => t.text), ['0', '0.2', '0.4', '0.6', '0.8', '1']);
	assert.deepEqual(axisTicks([1e10, 3e10], false, 4).map((t) => t.text), ['1e10', '1.5e10', '2e10', '2.5e10', '3e10']);
});

test('a line is cut at the frame: untouched inside, kept when it only crosses, dropped when it misses', () => {
	assert.deepEqual(clipLine(f, 100, 100, 200, 120), [100, 100, 200, 120]);
	const c = clipLine(f, -4e6, 100, 4e6, 108)!;
	assert.deepEqual([c[0], c[2]].map(Math.round), [38, 478]);
	near(c[1], 104, 1e-3);
	assert.equal(clipLine(f, -500, 100, -10, 100), null);
	assert.equal(clipLine(f, 0, -400, 1000, -30), null);
	assert.deepEqual(clipLine(f, 100, 100, 100, 100), [100, 100, 100, 100]);
});

test('a line at strong zoom: a piece without a point in view is drawn, cut near the frame; a gap stays a gap', () => {
	const frame = { left: 0, top: 0, w: 100, h: 100 }, draw = (p: Array<[number, number] | null>) => { const out: string[] = []; traceLine({ moveTo: (x, y) => out.push(`M${x},${y}`), lineTo: (x, y) => out.push(`L${Number(x.toFixed(6))},${Number(y.toFixed(6))}`) }, frame, p.length, (i) => p[i]!); return out.join(' '); };
	assert.equal(draw([[10, 10], [50, 50], [90, 10]]), 'M10,10 L50,50 L90,10', 'in view: as given');
	assert.equal(draw([[-1e6, 50], [1e6, 50]]), 'M-20,50 L120,50');
	assert.equal(draw([[10, 10], null, [50, 50], [60, 60]]), 'M50,50 L60,60');
	assert.match(draw([[0, 500], [100, 500], [50, 50]]), /^M57\.7\d*,120 L50,50$/, 'the piece below the frame is left out');
});
