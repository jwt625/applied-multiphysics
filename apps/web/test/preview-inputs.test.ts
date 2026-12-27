// SPDX-License-Identifier: GPL-3.0-or-later
// Which change of a model, a material or the engine marks a landing preview as out of date (scripts/preview-inputs.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engineHash, materialsHash, remake, simHash, staleNow, staleReason } from '../scripts/preview-inputs.ts';

const sim = (alt = '') => `id: s\nmaterials:\n  - {id: a, ref: materials/x${alt}}\n  - {id: b, override: {k: 1}}\n`;
const mat = (o: { v?: number; note?: string; alt?: number; order?: boolean } = {}) => {
	const k = `  k: {value: ${o.v ?? 2}, unit: W/(m*K), note: ${o.note ?? 'n'}, alternatives: [{id: p, value: ${o.alt ?? 3}}]}\n`, rho = '  rho: {value: 5, unit: kg/m^3}\n';
	return `id: x\nproperties:\n${o.order ? rho + k : k + rho}`;
};
const read = (t: string) => (id: string) => (id === 'x' ? t : null);

test('a preview is out of date after a change of the model or of a material value, not of a remark', () => {
	const p = { hash: simHash(sim()), materials: materialsHash(sim(), read(mat())), engine: 'e' };
	assert.equal(staleReason(p, sim(), read(mat())), null);
	for (const same of [mat({ note: 'other source' }), mat({ order: true }), mat({ alt: 4 })]) assert.equal(staleReason(p, sim(), read(same)), null);
	assert.equal(staleReason(p, sim(), read(mat({ v: 2.1 }))), 'material values changed');
	assert.equal(staleReason(p, `${sim()}# x\n`, read(mat())), 'model file changed');
	assert.equal(staleReason(undefined, sim(), read(mat())), 'no picture');
	assert.equal(staleReason({ hash: p.hash }, sim(), read(mat())), 'material values changed');
	// a named set counts only for a model that names one
	const named = sim(', alternative: p');
	assert.notEqual(materialsHash(named, read(mat())), materialsHash(named, read(mat({ alt: 4 }))));
	// the same for a set chosen in the settings of a physics: for the material it names, or for all when it names none
	const inPhysics = (settings: string) => `${sim()}physics:\n  - {id: p, type: em-modes, settings: ${settings}}\n`;
	const moves = (s: string) => materialsHash(s, read(mat())) !== materialsHash(s, read(mat({ alt: 4 })));
	assert.ok(moves(inPhysics('{dispersion: {library: {a: {alternative: p}}}}')));
	assert.ok(moves(inPhysics('{mobility: {kind: x, alternative: p}}')));
	assert.ok(!moves(inPhysics('{dispersion: {library: {b: {alternative: p}}}}')));
	assert.ok(!moves(inPhysics('{dispersion: true}')));
	assert.equal(materialsHash('id: s\nmaterials: [{id: b}]\n', read(mat())), '');
	assert.equal(engineHash([['b', '1'], ['a', '2']]), engineHash([['a', '2'], ['b', '1']]));
});

test('no picture of the site is out of date', () => {
	const old = staleNow();
	assert.equal(old.length, 0, `${old.map((x) => `${x.id}: ${x.why}`).join('; ')}. ${remake(old.map((x) => x.id))}`);
	assert.deepEqual(staleNow({ 'no-such-model': { hash: '' } }), [{ id: 'no-such-model', why: 'model file missing' }]);
	assert.deepEqual(staleNow({ 'kirsch-plate': { hash: '' } }), [{ id: 'kirsch-plate', why: 'model file changed' }]);
});
