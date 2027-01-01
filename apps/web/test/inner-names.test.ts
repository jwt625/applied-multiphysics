// SPDX-License-Identifier: GPL-3.0-or-later
// Names of entries beside names that only an inner entry has: a layer of an extrusion may be called like a material, a
// condition or a plot, as the check of the file allows. Two entries of the model never get the same name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyPatch, duplicateIds, parseSpecText, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { addNodePatch, deleteNodePatch, duplicateNodePatch, freshId, idProblem, renameNodePatch, allIds } from '../src/lib/state/edit-ops.ts';
import { noteOpPatch } from '../src/lib/state/note-ops.ts';

const reg = physicsRegistry();
const open = (id: string) => parseSpecText(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), reg).data as Record<string, any>;
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { assert.ok(r.ok, JSON.stringify(r)); return r as Extract<T, { ok: true }>; };
const validate = (d: unknown) => validateSpec(d, reg).issues;

test('a material is called like the layer it fills, and back', () => {
	const d = open('bent-tapered-steel-strip'), i = d.materials.findIndex((m: any) => m.id === 'steel');
	assert.equal(idProblem(d, 'steel'), "id 'steel' is already used in this model, by a material");
	const away = applyPatch(d, ok(renameNodePatch(d, `/materials/${i}`, 'metal', { reg, validate })).patch).doc;
	assert.equal(idProblem(away, 'steel'), '', 'only the layer has the name now');
	const back = applyPatch(away, ok(renameNodePatch(away, `/materials/${i}`, 'steel', { reg, validate })).patch).doc;
	assert.deepEqual(back, d);
	const made = applyPatch(away, ok(addNodePatch(away, reg, '/materials', 'material', 'steel')).patch).doc;
	assert.deepEqual(duplicateIds(made), []);
});

test('what the form allows, the check of the file allows: every name of an inner entry, and no name of an entry', () => {
	for (const id of ['bent-tapered-steel-strip', 'car-radar-echo', 'coplanar-line-two-ports', 'metal-comb-on-ln-ridge', 'silicon-hot-strip']) {
		const d = open(id);
		for (const name of allIds({ ...d, id: null })) {
			const r = addNodePatch(d, null, '/materials', 'material', name), made = { ...d, materials: [...d.materials, { id: name, select: [] }] };
			assert.equal(r.ok, duplicateIds(made).length === 0, `${id} ${name}`);
		}
	}
});

test('a made-up name keeps clear of the layers too', () => {
	assert.equal(freshId(allIds({ geometry: { features: [{ id: 'a', settings: { layers: [{ id: 'mat1' }] } }] } }), 'mat'), 'mat2');
});

test('a material named by the crystal axes or the dispersion: renamed there, and not deleted under them', () => {
	const d = { materials: [{ id: 'ln', select: [] }], physics: [{ id: 'w', type: 'x', select: [], settings: { crystals: [{ material: 'ln' }] } }], studies: [{ id: 's', type: 'y', settings: { dispersion: { dndlambda: { ln: 1, other: 2 } } } }] };
	const r = applyPatch(d, ok(renameNodePatch(d, '/materials/0', 'film')).patch).doc as typeof d;
	assert.equal(r.physics[0]!.settings.crystals[0]!.material, 'film');
	assert.deepEqual({ ...r.studies[0]!.settings.dispersion.dndlambda }, { film: 1, other: 2 });
	const no = deleteNodePatch(d, '/materials/0');
	assert.ok(!no.ok && /is (used|needed) by/.test(no.reason));
});

test('an assumption may be called like a layer, not like another assumption', () => {
	const d = { geometry: { features: [{ id: 'f', settings: { layers: [{ id: 'film' }] } }] }, assumptions: [{ id: 'flat', text: 'a' }, { text: 'b' }] };
	const set = (id: string) => noteOpPatch(d, { op: 'set', pointer: '/assumptions/1', settings: { id } })!;
	assert.ok(set('film').ok);
	assert.ok(!set('flat').ok);
	assert.ok(!set('f').ok);
});

test('a copied extrusion moves the levels of its own layers', () => {
	const d = open('car-radar-echo'), i = d.geometry.features.findIndex((f: any) => f.settings?.map ?? f.map);
	const r = ok(duplicateNodePatch(d, `/geometry/features/${i}`)), made = applyPatch(d, r.patch).doc as Record<string, any>;
	const f = made.geometry.features[i + 1], s = f.settings ?? f;
	assert.deepEqual(s.map.map((m: any) => m.at), [`${s.layers[0].id}.top`, `${s.layers[1].id}.top`]);
	assert.notEqual(s.layers[0].id, 'core');
	assert.deepEqual(validate(made).filter((x) => /there is no layer/.test(x.message)), []);
});
