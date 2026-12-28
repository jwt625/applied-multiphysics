// SPDX-License-Identifier: GPL-3.0-or-later
// Result or convergence plot in the graphics panel (DevLog-092 s.9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawn, ended, FIRST, picked, started } from '../src/lib/state/front.ts';

test('a run brings its plot to the front and then the result; a stopped or failed one keeps the plot', () => {
	const run = drawn(started(FIRST));
	assert.equal(run.view, 'convergence');
	assert.deepEqual(ended(run, 'solved', true), { view: 'result', follow: false });
	assert.equal(ended(run, 'stopped', true).view, 'convergence');
	assert.equal(ended(run, 'failed', true).view, 'convergence');
	assert.equal(ended(started(FIRST), 'failed', true).view, 'convergence', 'failed before the plot came');
	assert.equal(ended(started(FIRST), 'failed', false).view, 'result', 'nothing to draw');
	assert.equal(ended(started(FIRST), 'solved', false).view, 'result', 'one direct step never changes the view');
	assert.equal(drawn(FIRST).view, 'result', 'a run nobody asked for');
});

test('a view picked during the run stays until the next Compute', () => {
	const own = picked(drawn(started(FIRST)), 'result');
	assert.equal(drawn(own).view, 'result');
	assert.equal(ended(own, 'stopped', true).view, 'result');
	assert.equal(drawn(started(own)).view, 'convergence');
	assert.equal(picked(drawn(picked(started(FIRST), 'result')), 'convergence').view, 'convergence');
	const looked = picked(FIRST, 'convergence');   // after a run: the tab stays until something else is picked
	assert.equal(ended(started(looked), 'solved', true).view, 'result');
});
