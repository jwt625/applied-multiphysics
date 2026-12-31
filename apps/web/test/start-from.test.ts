// SPDX-License-Identifier: GPL-3.0-or-later
// Start of a time study from a stationary one in the workbench: the choice in the settings, renaming and deleting the
// study it names, and an unfinished one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnable, specJsonSchema } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { SchemaWalker, type JS } from '../src/lib/schema/form.ts';
import { refOptions } from '../src/lib/results/plot-ops.ts';
import { deleteNodePatch, renameNodePatch } from '../src/lib/state/edit-ops.ts';

type O = Record<string, any>;
const time = { start: '0 s', stop: '1 s', dt: '0.1 s', method: 'bdf2' };
const model = (): O => ({ schema: 'amp-spec/0', id: 'c', title: 'c', geometry: { dim: 2, features: [{ id: 'p', type: 'rect', settings: { size: ['10 mm', '4 mm'], center: ['5 mm', '2 mm'] } }] },
	materials: [{ id: 'm', override: { rho: '1000 kg/m^3', k: '1 W/(m*K)' }, select: ['dom:p'] }],
	physics: ['h', 'other'].map((id) => ({ id, type: 'heat', select: ['dom:p'], settings: { heatCapacity: [{ select: ['dom:p'], cp: '3[J/(kg*K)]*T/1[K]' }] }, bcs: [{ id: `cold_${id}`, type: 'temperature', select: ['bnd:p.left'], settings: { T: '20 mK' } }] })),
	mesh: { size: { hmax: '2 mm' } }, studies: [{ id: 'steady', type: 'stationary', physics: ['h'] }, { id: 'run', type: 'time', physics: ['h'], settings: { ...time, startFrom: 'steady' } }, { id: 'apart', type: 'stationary', physics: ['other'] }] });
const at = '/studies/1/settings/startFrom';

test('the settings show startFrom as a choice among the studies, and say which ones do not fit', () => {
	const d = model(), w = new SchemaWalker(specJsonSchema(physicsRegistry()) as JS), f = w.fields(d, '/studies/1/settings', d.studies[1].settings).find((x) => x.key === 'startFrom')!;
	assert.equal(f.schema['x-amp-ref'], 'study'); assert.ok(!f.required && f.value === 'steady' && f.pointer === at);
	assert.deepEqual(refOptions(d, at, 'study'), [{ id: 'steady', label: 'steady (stationary)', ok: true }, { id: 'apart', label: 'apart (stationary)', ok: false, why: 'does not solve the same heat physics' }]);
	d.studies.push({ ...d.studies[1], id: 'later' }); assert.deepEqual(refOptions(d, at, 'study').at(-1), { id: 'later', label: 'later (time)', ok: false, why: 'not a stationary study' });
	const keys = w.fields(d, '/physics/0/settings', d.physics[0].settings).map((x) => x.key); assert.ok(keys.includes('heatCapacity') && keys.includes('heatCapacityOfT'));
});

test('renaming the start study renames the reference; deleting it is refused', () => {
	const d = model(), r = renameNodePatch(d, '/studies/0', 'cold') as O; assert.ok(r.ok, r.reason); assert.ok(r.patch.some((p: O) => p.path === at && p.value === 'cold'), JSON.stringify(r.patch));
	const x = deleteNodePatch(d, '/studies/0') as O; assert.ok(!x.ok && /startFrom/.test(x.reason), JSON.stringify(x));
});

test('an unfinished start study stops the time study, another unfinished study does not', () => {
	const reg = physicsRegistry(), d = model(); assert.ok(runnable(d, reg, { study: 'run' }).data);
	d.studies[2].physics = ['gone']; assert.ok(runnable(d, reg, { study: 'run' }).data);
	const e = model(); e.studies[0].settings = { solver: 'nonsense' }; assert.equal(runnable(e, reg, { study: 'run' }).data, null);
});
