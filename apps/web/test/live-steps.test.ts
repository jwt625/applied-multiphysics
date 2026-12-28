// SPDX-License-Identifier: GPL-3.0-or-later
// Values per frequency while a study is solved (DevLog-092 s.12): what is sent equals the end result, a line plot grows
// with it by the path of the finished solution, and a direct solve leaves one point per frequency.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Solution, StepResult } from '@amp/spec/types';
import { parseSpecText } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy } from '@amp/physics';
import { firstGrowing, growsLive, liveRun, plot1dData, plotGroup } from '../src/lib/results/plot-data.ts';
import { ResultsClient } from '../src/lib/results/api.ts';
import { handleResults } from '../src/lib/results/eval-worker.ts';
import { StepFeed, type LiveSteps } from '../src/lib/state/live-steps.ts';

const TEXT = `
schema: amp-spec/0
id: t
title: duct
geometry: {dim: 2, features: [{id: r, type: rect, settings: {center: [0.5 m, 0.1 m], size: [1 m, 0.2 m]}}]}
materials: [{id: air, select: ['dom:r'], override: {rho: 1.2 kg/m^3, c: 340 m/s}}]
physics:
  - id: ac
    type: acoustics
    select: ['dom:r']
    bcs:
      - {id: in, type: normal-velocity, select: ['bnd:r.left'], settings: {v: 1 m/s}}
      - {id: out, type: impedance, select: ['bnd:r.right'], settings: {Z: 408 Pa*s/m}}
mesh: {size: {hmax: 0.05 m}}
studies: [{id: s, type: frequency, physics: [ac], settings: {values: [100 Hz, 200 Hz, 300 Hz]}}]
results:
  datasets: [{id: sol, type: solution, data: s}, {id: cut, type: cutline, data: sol, from: [0 m, 0.1 m], to: [1 m, 0.1 m]}]
  plots:
    - {id: field, type: plot2d, data: sol, items: [{id: a, type: surface, expr: ac.p_abs}]}
    - {id: line, type: plot1d, data: sol, items: [{id: b, type: linegraph, x: arc, expr: ac.p_abs, data: cut}]}
    - {id: through, type: plot1d, data: sol, items: [{id: c, type: global, expr: ac.freq}]}
`;

test('the values sent per frequency are those of the result, and the line plot grows with them', async () => {
	const p = parseSpecText(TEXT, physicsRegistry());
	assert.ok(p.data, JSON.stringify(p.issues));
	const data = p.data as Record<string, unknown>, prep = await prepareRun({ spec: data, physicsId: 'ac', studyId: 's' });
	const sent: StepResult[] = [];
	const sol = await runStudy(prep, { progress: (_s, _f, _m, more) => { if (more?.step) sent.push(structuredClone(more.step)); } }) as Solution;
	assert.deepEqual(sent.map((s) => s.k), [0, 1, 2]);
	for (const s of sent) for (const [name, v] of Object.entries(s.scalars)) assert.deepEqual(sol.scalars[name], v);
	assert.deepEqual(new Set(sent.flatMap((s) => Object.keys(s.scalars))), new Set(Object.keys(sol.scalars)));

	const c = sol.convergence!.find((x) => x.kind === 'direct')!;
	assert.deepEqual(c.x, [100, 200, 300]);
	assert.deepEqual(c.along, { name: 'frequency', unit: 'Hz', from: 100, to: 300 });
	assert.ok(c.y.every((y) => y > 0 && y < 1e-10) && c.solves.length === 1 && c.solves[0]!.ok === true);

	let live: LiveSteps | null = null;
	const feed = new StepFeed({ study: null, spec: 'x' }, () => sol.meshHash, (v) => (live = v)), none = new Map();
	assert.equal(firstGrowing(data, live, none), null, 'nothing is solved yet');
	feed.take(sent[0]!); feed.take(sent[1]!); feed.close();
	assert.equal(live!.done, 2);
	assert.equal(growsLive(data, 'line', live, none), false, 'a field along a line comes with the solution');
	assert.equal(firstGrowing(data, live, none), 'through');
	const rc = new ResultsClient(async (m) => (await handleResults(m as never)).reply);
	const draw = (r: Parameters<typeof plot1dData>[3]) => plot1dData(rc, data, plotGroup(data, 'through')!, r);
	const now = await draw(liveRun(data, live!, none, 'live:1')), end = await draw({ key: 'end', solution: sol, mesh: prep.mesh, params: none, studies: ['s'], label: '' });
	assert.deepEqual([now.xLabel, now.yLabel, now.errors], [end.xLabel, end.yLabel, []]);
	assert.deepEqual(Array.from(now.series[0]!.x), Array.from(end.series[0]!.x));
	assert.deepEqual(Array.from(now.series[0]!.y), [...Array.from(end.series[0]!.y).slice(0, 2), NaN]);
});
