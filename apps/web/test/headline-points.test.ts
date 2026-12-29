// SPDX-License-Identifier: GPL-3.0-or-later
// An evaluation at several points shows every value beside the picture, not "not evaluated".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSpecText, resolveParams } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy } from '@amp/physics';
import type { Solution } from '@amp/spec/types';
import { headlines } from '../src/lib/post/headline.ts';
import { ResultsClient } from '../src/lib/results/api.ts';
import { handleResults } from '../src/lib/results/eval-worker.ts';

const text = (points: string) => `
schema: amp-spec/0
id: t
title: bar with a linear temperature
geometry: {dim: 2, features: [{id: r, type: rect, settings: {center: [0.5 m, 0.1 m], size: [1 m, 0.2 m]}}]}
materials: [{id: m, select: ['dom:r'], override: {k: 1 W/(m*K)}}]
physics:
  - id: ht
    type: heat
    select: ['dom:r']
    bcs:
      - {id: cold, type: temperature, select: ['bnd:r.left'], settings: {T: 300 K}}
      - {id: hot, type: temperature, select: ['bnd:r.right'], settings: {T: 400 K}}
mesh: {size: {hmax: 0.1 m}}
studies: [{id: s, type: stationary, physics: [ht]}]
results:
  datasets: [{id: sol, type: solution, data: s}, {id: pts, type: cutpoint, data: sol, points: [${points}]}]
  evaluations: [{id: e, data: pts, items: [{id: Tp, type: point, expr: ht.T, unit: K}]}]
`;
const shown = async (points: string) => {
	const p = parseSpecText(text(points), physicsRegistry());
	assert.ok(p.ok && p.data, JSON.stringify(p.issues));
	const data = p.data as Record<string, unknown>, prep = await prepareRun({ spec: data, physicsId: 'ht', studyId: 's' });
	const sol = await runStudy(prep, {}) as Solution;
	const rc = new ResultsClient(async (m) => (await handleResults(m as never)).reply);
	return headlines(data.results, sol, prep.mesh, resolveParams(data.params).info, rc, { spec: data, study: 's' });
};

test('two points: two numbered values at their places', async () => {
	const h = await shown('[0.25 m, 0.1 m], [0.5 m, 0.1 m]');
	assert.deepEqual(h.map((x) => [x.label, x.id, x.nth, x.at]), [['Tp (1)', 'Tp', 1, [0.25, 0.1]], ['Tp (2)', 'Tp', 2, [0.5, 0.1]]]);
	assert.ok(Math.abs(h[0]!.value! - 325) < 1e-6 && Math.abs(h[1]!.value! - 350) < 1e-6);
	assert.match(h[1]!.tip, /at \(0\.5000, 0\.1000\) m/);
});

test('one point keeps its plain name; a point outside the body does not hide the others; many points are left to the table', async () => {
	const one = await shown('[0.25 m, 0.1 m]');
	assert.deepEqual(one.map((x) => [x.label, x.nth]), [['Tp', undefined]]);
	const out = await shown('[0.25 m, 0.1 m], [3 m, 0.1 m]');
	assert.ok(Math.abs(out[0]!.value! - 325) < 1e-6);
	assert.equal(out[1]!.value, null);
	const many = await shown(Array.from({ length: 7 }, (_, k) => `[0.${k + 1} m, 0.1 m]`).join(', '));
	assert.deepEqual(many.map((x) => [x.label, x.note]), [['Tp', '7 points, see the table']]);
});
