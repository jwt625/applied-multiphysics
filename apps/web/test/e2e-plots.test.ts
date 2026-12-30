// SPDX-License-Identifier: GPL-3.0-or-later
// Which plots the browser smoke reports: a plot of the solved study without values fails, one that waits for another study does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgePlots, type PlotSeen } from '../scripts/e2e-plots.ts';
import { notSolvedText } from '../src/lib/state/study-results.ts';

const plot = (id: string, o: Partial<PlotSeen> = {}): PlotSeen => ({ id, type: 'plot2d', other: [], errors: [], notes: [], drawn: true, ...o });

test('smoke: plots without values', () => {
	assert.deepEqual(judgePlots([plot('a'), plot('b')]), { fails: [], warns: [], checked: 2, other: 0, bad: [] });
	const bad = judgePlots([plot('a', { errors: ["surf: unknown name 'ht.Q'"] }), plot('b', { drawn: false })]);
	assert.deepEqual(bad.fails, ["first plot 'a': not evaluated: surf: unknown name 'ht.Q'", "plot 'b': nothing drawn"]);
	// a plot of another study is empty for a reason; an own fault beside it is still told, and so is a study that the plot does not name
	const wait = plot('c', { other: ['s2'], errors: [`l1: ${notSolvedText('s2')}`], drawn: false });
	assert.deepEqual(judgePlots([plot('a'), wait]), { fails: [], warns: [], checked: 1, other: 1, bad: [] });
	assert.match(judgePlots([wait]).fails[0]!, /^first plot 'c': it reads study 's2'/);
	assert.match(judgePlots([plot('a'), { ...wait, errors: [...wait.errors, 'l2: unknown name'] }]).fails[0]!, /^plot 'c': not evaluated: l2: unknown name$/);
	assert.equal(judgePlots([plot('a', { errors: [notSolvedText('s2')] })]).fails.length, 1);
	assert.deepEqual(judgePlots([plot('a'), { ...wait, notes: ['x: deformation needs a field'] }]).warns, []);
	assert.equal(judgePlots([plot('a', { notes: ['x: slice is not drawn'] })]).warns.length, 1);
});
