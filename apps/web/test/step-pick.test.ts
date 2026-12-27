// SPDX-License-Identifier: GPL-3.0-or-later
// A field without steps holds for every mode, frequency or time of the other physics; a field that has steps, but not the
// asked one, gives a clear message and never another step. On a real coupled solve and by hand.
// All shipped models: scripts/plot-check.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams } from '@amp/spec';
import { fieldOf } from '@amp/post';
import { prepareRun, runStudy } from '@amp/physics';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { pickStep, stepsIn, stepText } from '../src/lib/gfx/step-pick.ts';
import { evalDataset, type AdapterRun } from '../src/lib/results/adapter.ts';
import { checkPlots } from '../scripts/plot-check.ts';

const f = (name: string, step?: number, physics = 'p'): FieldData => ({ name, unit: '1', space: 'H1P1', components: 1, data: Float64Array.of(step ?? -1), physics, ...(step !== undefined ? { step } : {}) });

test('pickStep: no steps holds always, a stored step is found by its index, a missing one is said in words', () => {
	const mech = [f('u', 6), f('u', 4), f('u', 5)];   // place in the list is not the step
	assert.equal(pickStep([f('V')], 7).field!.step, undefined);
	assert.equal(pickStep(mech, 5).field!.step, 5); assert.equal(pickStep(mech, 'last').field!.step, 6);
	for (const k of [0, 1, 7]) assert.deepEqual(pickStep(mech, k, 'mech.u'), { field: null, missing: `mech.u has no step ${k} (it has 4 to 6)` });
	// one stored step is a step, too: not valid for the others
	assert.deepEqual(pickStep([f('E', 0)], 1), { field: null, missing: 'E has no step 1 (it has 0)' });
	assert.deepEqual(pickStep([], 0), { field: null, missing: '' });
	assert.deepEqual([stepsIn(mech), stepText([0, 1]), stepText([0, 1, 2]), stepText([0, 2, 5])], [[4, 5, 6], '0, 1', '0 to 2', '0, 2, 5']);
});

test('fieldOf: the same rule in expressions, tables and line plots', () => {
	const sol = { fields: [f('V', undefined, 'es'), f('E', 0, 'opt'), f('E', 1, 'opt'), f('E', 2, 'opt'), f('u', 3, 'mech')], steps: { kind: 'eigen', values: Float64Array.of(1, 2, 3, 4), unit: 'Hz' }, scalars: {} } as unknown as Solution;
	for (const k of [0, 1, 2, 3]) assert.equal(fieldOf(sol, 'V', k).data[0], -1);
	assert.throws(() => fieldOf(sol, 'E', 3), /field 'E' has no step 3 \(it has 0 to 2\)/); assert.throws(() => fieldOf(sol, 'u', 0), /field 'u' has no step 0 \(it has 3\)/);
});

test('modulator: the voltage line is drawn for every optical mode, and no plot or table of the model ends in an error', async () => {
	const spec = parseYaml(readFileSync(new URL('../../../sims/tfln-mzm-eo.yaml', import.meta.url), 'utf8')).data as any;
	const ctx = await prepareRun({ spec, physicsId: 'es', studyId: 'std1', hFactor: 3, level: 0 } as Parameters<typeof prepareRun>[0]) as any, sol = await runStudy(ctx, { studyId: 'std1' }) as Solution, mesh = ctx.mesh as Mesh;
	assert.equal(sol.steps!.values.length, 2); assert.equal(fieldOf(sol, 'V').step, undefined, 'one voltage solve has no step index');
	assert.deepEqual(stepsIn(sol.fields.filter((x) => x.name === 'normE')), [0, 1], 'the mode fields keep theirs');
	const run: AdapterRun = { key: 'k', solution: sol, mesh, params: resolveParams(spec.params).scope as AdapterRun['params'], studies: ['std1'], label: '' }, V = [undefined, 0, 1].map((step) => evalDataset(spec, 'gap_line', 'es.V', run, step === undefined ? {} : { step }));
	for (const v of V) { assert.equal(v.error, undefined); assert.deepEqual(v.values, V[0]!.values); }
	assert.ok(V[0]!.values!.some((x) => x > 0.3 && x < 0.7), 'between the 1 V electrode and ground');
	assert.match(evalDataset(spec, 'gap_line', 'es.V', run, { step: 2 }).error!, /step/, 'a mode that does not exist stays an error');
	const { faults, plots } = await checkPlots(spec, 'std1', sol, mesh);
	assert.deepEqual(faults, []); assert.equal(plots, 3);
});
