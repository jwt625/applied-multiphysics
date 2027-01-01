// SPDX-License-Identifier: GPL-3.0-or-later
// What stood in the way when example models were built again from the empty page by clicks alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSpecText } from '@amp/spec';
import { physicsRegistry, studyReadiness } from '@amp/physics';
import { optionProblems } from '../src/lib/state/options.ts';
import { withValue } from '../src/lib/gfx/view-ops.ts';
import { paramViews, rangeTyped } from '../src/lib/state/params.ts';

type D = Record<string, any>;
const reg = physicsRegistry(), ready = studyReadiness as never;
const load = (id: string) => structuredClone(parseSpecText(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), reg).data) as D;
const cylinder = (more: D = {}): D => ({ schema: 'amp-spec/0', id: 'm', title: 'm', geometry: { dim: 3, features: [{ id: 'c', type: 'cylinder', settings: { radius: '1 mm', height: '2 mm', base: ['0 m', '0 m', '0 m'] } }] }, ...more });

test('the last choice a shape or a study waits for is not refused for what the rest of the model lacks', () => {
	const at = '/geometry/features/0/settings/axis';
	assert.deepEqual([...optionProblems(cylinder(), reg, at, undefined, ['z'], null, ready)], []);
	assert.deepEqual([...optionProblems(cylinder(), reg, at, undefined, ['x', 'y', 'z'], null, ready)], []);
	// physics and study are there, a material is not
	const d = cylinder({ physics: [{ id: 'ht', type: 'heat', select: ['dom:c'] }], studies: [{ id: 's', type: 'stationary', physics: ['ht'] }], materials: [{ id: 'm1', override: {}, select: ['dom:c'] }], mesh: { size: { hmax: '1 mm' } } });
	assert.deepEqual([...optionProblems(d, reg, at, undefined, ['z'], 's', ready)], []);
	// the last setting of a study: what the materials lack is not its fault
	const t = load('tes-chip-pulses'), i = t.studies.findIndex((s: D) => s.id === 'pulse');
	delete t.studies[i].settings.stop; delete t.materials[0].override.rho;
	assert.deepEqual([...optionProblems(t, reg, `/studies/${i}/settings/method`, 'bdf2', ['bdf1'], 'pulse', ready)], []);
});

test('a choice that is wrong by itself stays refused, also while the model is not finished', () => {
	const no = load('hot-arm-actuator'), at = '/physics/2/settings/model';
	assert.match(optionProblems(no, reg, at, '3d', ['plane-stress'], no.studies[0].id, ready).get('plane-stress')!, /3d/);
	delete no.physics[2].settings.model;
	const out = optionProblems(no, reg, at, undefined, ['3d', 'plane-stress'], no.studies[0].id, ready);
	assert.equal(out.has('3d'), false); assert.match(out.get('plane-stress') ?? '', /3d/);
});

test('the slider range of a parameter with the value 0 is typed one end after the other', () => {
	const p = paramViews({ v: { value: 0, unit: 'V' } } as never, undefined)[0]!;
	assert.equal(p.span, null);
	const a = rangeTyped(p, undefined, 1, '5');
	assert.deepEqual(a.half, ['', '5']); assert.match(a.why!, /smallest/); assert.equal(a.range, undefined);
	assert.deepEqual(rangeTyped(p, a.half, 0, '-5').range, [-5, 5]);
	assert.deepEqual(rangeTyped(p, a.half, 1, ''), {});
	const w = rangeTyped(p, undefined, 0, '3 mV'); assert.match(w.why!, /3 mV is no number \(in V\)/);
	assert.match(rangeTyped(p, w.half, 1, '4').why!, /3 mV is no number/);
	// with a value, one end is enough; an empty end takes the range away
	const q = paramViews({ v: { value: 2, unit: 'V' } } as never, undefined)[0]!;
	assert.deepEqual(rangeTyped(q, undefined, 1, '10').range, [1, 10]);
	const r = paramViews({ v: { value: 2, unit: 'V', range: [1, 10] } } as never, undefined)[0]!;
	assert.equal(rangeTyped(r, undefined, 0, '').range, null); assert.deepEqual(rangeTyped(r, undefined, 0, '0').range, [0, 10]);
});

test('the bodies whose elements a view keeps are offered as soon as there is a condition', () => {
	const src = readFileSync(new URL('../src/lib/workbench/SavedView.svelte', import.meta.url), 'utf8');
	assert.match(src, /x\.key !== 'of' \|\| x\.value !== undefined \|\| !!view\?\.elements\?\.where/);
	assert.match(src, /parts\('\/elements\/of'.*startsWith\('dom:'\)/);
});

test('the condition of a view takes the bodies it was for along when it is emptied', () => {
	const v = { color: 'quality', elements: { where: 'x < 0', of: ['dom:a'] } } as never;
	assert.deepEqual(withValue(v, '/elements/where', undefined), { color: 'quality' });
	assert.deepEqual(withValue(v, '/elements/of', undefined), { color: 'quality', elements: { where: 'x < 0' } });
	assert.deepEqual(withValue(v, '/elements/where', 'y < 0'), { color: 'quality', elements: { where: 'y < 0', of: ['dom:a'] } });
	assert.equal(withValue({ elements: { where: 'x < 0', of: ['dom:a'] } } as never, '/elements/where', undefined), null);
});
