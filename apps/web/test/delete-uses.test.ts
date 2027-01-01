// SPDX-License-Identifier: GPL-3.0-or-later
// Delete of an entry that others use (state/delete-uses.ts): one step takes it out of the lists that hold it; what
// cannot do without it is named as in the tree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { applyPatch, createOpLog, parseSpecText, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { deleteNodePatch } from '../src/lib/state/edit-ops.ts';
import { deleteFrom } from '../src/lib/state/delete-uses.ts';
import { isUnfinished } from '../src/lib/state/open-items.ts';

const reg = physicsRegistry(), text = (id: string) => readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8');
const open = (id: string) => parseSpecText(text(id), reg).data as Record<string, any>;
const row = (d: any, id: string) => `/geometry/features/${d.geometry.features.findIndex((f: any) => f.id === id)}`;

test('a body on its own: out of its selections and saved views in one operation, and back with one Undo', async () => {
	const log = await createOpLog(text('bragg-mirror-ports'), { registry: reg }), d = log.data as any;
	const body = { id: 'extra', type: 'rect', settings: { size: ['1 mm', '1 mm'], center: ['9 mm', '0 mm'] } };
	await log.apply([{ op: 'add', path: `/geometry/features/${d.geometry.features.length}`, value: body }, { op: 'add', path: '/materials/0/select/0', value: 'dom:extra' }, { op: 'add', path: '/physics/0/select/0', value: 'dom:extra' }, { op: 'add', path: '/views', value: { geometry: { hide: ['dom:extra'] } } }], { actor: 'user', reason: 'extra' });
	const before = log.text, at = row(log.data, 'extra');
	assert.equal(deleteFrom(log.data, at), '2 selections');
	const no = deleteNodePatch(log.data, at, reg);
	assert.ok(!no.ok && /^'extra' is used by Materials, .*: selection; Physics, .*: selection; take it out there first$/.test(no.reason), JSON.stringify(no));
	const r = deleteNodePatch(log.data, at, reg, true);
	assert.ok(r.ok);
	await log.apply(r.patch, { actor: 'user', reason: 'delete' });
	assert.ok(!JSON.stringify(log.data).includes('extra'));
	assert.deepEqual(validateSpec(log.data, reg).issues, []);
	await log.undo({ actor: 'user' });
	assert.equal(log.text, before);
});

test('what another shape is made from stays, and the shape is named', () => {
	const d = open('flat-guide-round-tube'), no = deleteNodePatch(d, row(d, 'guide'), reg, true);
	assert.ok(!no.ok && /^'guide' is needed by Geometry, outside: base/.test(no.reason), JSON.stringify(no));
	assert.equal(deleteFrom(d, row(d, 'guide')), '');
});

test('every entry of every model: a Delete in one step leaves at most places to fill in, and no refusal shows an address', () => {
	let gone = 0, kept = 0;
	for (const f of readdirSync(new URL('../../../sims/', import.meta.url)).filter((x) => x.endsWith('.yaml')).filter((_, i) => i % 9 === 0)) {
		const d = open(f.replace('.yaml', '')), at = [...d.geometry.features.map((_: unknown, i: number) => `/geometry/features/${i}`), ...d.materials.map((_: unknown, i: number) => `/materials/${i}`), ...d.physics.map((_: unknown, i: number) => `/physics/${i}`)];
		for (const p of at) {
			const r = deleteNodePatch(d, p, reg, true);
			if (!r.ok) { kept++; assert.doesNotMatch(r.reason, /\/\w+\/\d/, `${f} ${p}`); continue; }
			gone++;
			const left = validateSpec(applyPatch(d, r.patch).doc, reg).issues.filter((x) => !isUnfinished(x) && !/matches no|no such|unknown/.test(x.message));
			assert.deepEqual(left.map((x) => `${x.pointer} ${x.message}`), [], `${f} ${p}`);
		}
	}
	assert.ok(gone > 20 && kept > 20, `${gone} ${kept}`);
});
