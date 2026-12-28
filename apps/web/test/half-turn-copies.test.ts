// SPDX-License-Identifier: GPL-3.0-or-later
// Two copies of half a body are drawn from values evaluated in the copy: x and y components and a changing sign are right there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { derived } from '../src/lib/results/plot-ops.ts';

const model = (m: unknown, copies: number[]) => {
	const all = { id: 'all', type: 'array', data: 'sol', copies };
	return [{ physics: [{ id: 'em', bcs: [{ id: 't', type: 'periodic', settings: m === undefined ? {} : { m } }] }], results: { datasets: [{ id: 'sol', type: 'solution', data: 'st' }, all] } }, all] as const;
};
test('two turned copies are drawn from their own values, a row of cells and a ring from the mesh', () => {
	assert.equal(derived(...model(1, [2])), true);
	assert.equal(derived(...model('m_light', [2])), true);
	assert.equal(derived(...model(undefined, [2])), false);
	assert.equal(derived(...model(3, [24])), false);
});
