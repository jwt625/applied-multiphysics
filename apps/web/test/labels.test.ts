// SPDX-License-Identifier: GPL-3.0-or-later
// Labels of point markers never cover each other, whatever the distance of the points, and stay inside the picture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeLabels, type LabelBox } from '../src/lib/gfx/labels.ts';

const cover = (a: LabelBox, b: LabelBox): boolean => a.lx < b.lx + b.tw && b.lx < a.lx + a.tw && a.ly < b.ly + b.th && b.ly < a.ly + a.th;
const pairs = (l: Array<LabelBox | null>): number => l.reduce((s, a, i) => s + l.slice(0, i).filter((b) => a && b && cover(a, b)).length, 0);
/** numbers that are the same in every run */
const random = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

test('two points at any distance in height up to 60 px', () => {
	for (const [w, h] of [[1000, 600], [380, 500]] as const) for (const y of [20, 45, 69, 70, 75, 100, 300, h - 25, h - 5]) for (let d = -60; d <= 60; d += 0.5) {
		if (y + d < 0 || y + d > h) continue;
		assert.equal(pairs(placeLabels([{ px: 100, py: y, label: 'r_abs 0.1234' }, { px: 103, py: y + d, label: 'tau_abs 0.5678' }], w, h)), 0, `y ${y}, distance ${d}, ${w} x ${h}`);
	}
});
test('random groups of 2 to 6 points close together, also at the edges and in a phone picture with a high toolbar', () => {
	const r = random(7);
	for (const [w, h, top] of [[1000, 600, 40], [380, 600, 132]] as const) for (const n of [2, 3, 4, 6]) for (let k = 0; k < 5000; k++) {
		const x = r() * w, y = r() * h, pts = Array.from({ length: n }, () => ({ px: Math.min(w, Math.max(0, x + 60 * (r() - 0.5))), py: Math.min(h, Math.max(0, y + 80 * (r() - 0.5))), label: 'x'.repeat(4 + Math.floor(12 * r())) }));
		const l = placeLabels(pts, w, h, top), at = JSON.stringify({ w, h, pts });
		assert.equal(pairs(l), 0, at);
		for (const b of l) assert.ok(b && b.ly >= top && b.ly + b.th <= h && b.lx >= 0 && b.lx + b.tw <= w, at);
	}
});
test('one label keeps its place above right; a point outside the picture has none and blocks none', () => {
	const one = placeLabels([{ px: 100, py: 300, label: '1 V' }], 1000, 600)[0]!;
	assert.deepEqual([one.lx, one.ly, one.ax, one.ay], [112.5, 271.5, 112.5, 288.5]);
	assert.deepEqual(placeLabels([{ px: 100, py: 700, label: '1 V' }, { px: 100, py: 300, label: '1 V' }], 1000, 600), [null, one]);
});
