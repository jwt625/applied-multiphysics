// SPDX-License-Identifier: GPL-3.0-or-later
// The start page: the choices and the model they stand for (state/setup.ts, DevLog-089 s.10). That every example also
// solves is checked by scripts/setup-check.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPatch, validateSpec } from '@amp/spec';
import { physicsRegistry, studyUse } from '@amp/physics';
import { couplingsFor, defaultModel, EXAMPLE, FIRST_PICKS, fitPicks, physicsIn, physicsOf, readPicks, studiesOf, whyNot, type Picks } from '../src/lib/state/setup.ts';
import { RECIPES } from '../src/lib/state/setup-recipes.ts';
import { SHAPES } from '../src/lib/state/setup-shapes.ts';
import { originsAfter } from '../src/lib/state/origins.ts';
import { diffPatch } from '../src/lib/state/diff.ts';

const reg = physicsRegistry(), use = studyUse as never;
type M = any;
const fit = (p: Partial<Picks>, was: Picks = FIRST_PICKS) => fitPicks({ ...was, ...p }, reg, use);
const wrong = (m: M) => validateSpec(m, reg).issues.filter((i) => i.severity !== 'notice').map((i) => `${i.pointer} ${i.message}`);

test('every shape and physics gives a valid model, or says why not', () => {
	let n = 0;
	for (const s of SHAPES) for (const space of s.spaces) for (const main of physicsIn(reg, space)) {
		const p = { ...FIRST_PICKS, space, shape: s.id, main };
		if (whyNot(p, reg, use)) continue;
		const { picks, note } = fitPicks(p, reg, use); n++;
		assert.equal(note, ''); assert.equal(picks.main, main);
		assert.deepEqual(wrong(defaultModel(picks, reg)), [], `${space} ${s.id} ${main}`);
	}
	assert.ok(n > 40, String(n));
});

test('only physics without library values have no example on any shape; without a shape all can be chosen', () => {
	const no = Object.keys(RECIPES).filter((main) => SHAPES.every((s) => s.spaces.every((space) => !physicsIn(reg, space).includes(main) || whyNot({ ...FIRST_PICKS, space, shape: s.id, main }, reg, use))));
	assert.deepEqual(no.sort(), ['hyperelastic', 'moisture']);
	for (const space of ['2d', '2d-axisym', '3d'] as const) for (const main of physicsIn(reg, space)) assert.equal(fit({ space, shape: 'empty', main }).picks.main, main);
});

test('every example value is marked, and an edited one is no longer an example', () => {
	const m = defaultModel(FIRST_PICKS, reg) as M;
	for (const k of Object.keys(m.params)) assert.deepEqual(m.provenance.values[`params.${k}`], EXAMPLE, k);
	const next = structuredClone(m); next.params.T_hot.value = 400;
	const after = applyPatch(m, originsAfter(m, diffPatch(m, next))).doc as M;
	assert.equal(after.provenance.values['params.T_hot'], undefined);
	assert.deepEqual(after.provenance.values['params.T_cold'], EXAMPLE);
});

test('a coupling brings its physics and takes it away again', () => {
	const on = fit({ couplings: ['joule-heating', 'thermal-expansion'] }).picks;
	assert.deepEqual(physicsOf(on, reg).physics, ['currents', 'heat', 'elastic']);
	assert.deepEqual((defaultModel(on, reg) as M).couplings.map((c: M) => c.type).sort(), ['joule-heating', 'thermal-expansion']);
	assert.deepEqual(couplingsFor(on, reg, use).filter((c) => c.on).map((c) => c.with).sort(), ['currents', 'elastic']);
	assert.deepEqual(physicsOf(fit({ couplings: [] }, on).picks, reg).physics, ['heat']);
	// switched off, the coupling that hung on it goes too
	assert.deepEqual(fit({ main: 'currents', couplings: ['thermal-expansion'] }).picks.couplings, []);
	assert.ok(!couplingsFor(fit({ shape: 'layers', main: 'elastic', couplings: ['piezoelectric'] }).picks, reg, use).some((c) => c.type === 'acoustic-structure'), 'nor two that have none together');
	assert.ok(!couplingsFor(FIRST_PICKS, reg, use).some((c) => c.type === 'thermo-optic'), 'an effect without an example is not offered');
});

test('another space keeps what still goes with it and says what gave way', () => {
	const waves = fit({ main: 'emw', study: 'eigen' }).picks, flat = fit({ space: '2d' }, waves);
	assert.deepEqual([flat.picks.shape, flat.picks.main, flat.picks.study, flat.note], ['plate', 'emw-2d', 'eigen', '']);
	const semi = fit({ space: '2d', main: 'semiconductor' }).picks, r = fit({ space: '3d' }, semi);
	if (!physicsIn(reg, '3d').includes('semiconductor')) { assert.equal(r.picks.main, 'heat'); assert.match(r.note, /Heat is chosen/); }
	assert.equal(fit({ study: 'time' }).picks.study, 'time');
	assert.ok(!studiesOf(r.picks, reg, use).find((x) => x.type === r.picks.study)!.no);
});

test('no shape: a model without conditions that names the material, and lists what is to be given', () => {
	const m = defaultModel(fit({ shape: 'empty', material: 'silicon' }).picks, reg) as M;
	assert.deepEqual(m.geometry.features, []);
	assert.equal(m.materials[0].ref, 'materials/silicon');
	assert.equal(m.physics[0].type, 'heat');
	assert.equal(m.studies[0].type, 'stationary');
	assert.ok(!(m.physics[0].bcs ?? []).length);
});

test('one material for all bodies; the usual one comes back when a value is missing', () => {
	const m = defaultModel(fit({ shape: 'layers', material: 'silicon' }).picks, reg) as M;
	assert.deepEqual(m.materials.map((x: M) => [x.ref, x.select]), [['materials/silicon', ['dom:lower', 'dom:upper']]]);
	const vac = defaultModel(fit({ main: 'emw' }).picks, reg) as M;
	assert.deepEqual([vac.materials[0].label, vac.materials[0].override], ['Vacuum', { eps_r: 1, mu_r: 1 }]);
	assert.deepEqual(wrong(defaultModel(fit({ main: 'emw', material: 'fused-silica' }).picks, reg)), []);
	const r = fitPicks({ ...FIRST_PICKS, material: 'silicon', study: 'time' }, reg, use, () => true);
	assert.equal(r.picks.material, ''); assert.match(r.note, /material/);
});

test('choices kept by the browser are read back; anything else is not taken', () => {
	assert.deepEqual(readPicks(JSON.stringify(FIRST_PICKS)), FIRST_PICKS);
	for (const x of [null, '', '{}', JSON.stringify({ ...FIRST_PICKS, shape: 'plate' }), JSON.stringify({ ...FIRST_PICKS, main: 'x' })]) assert.equal(readPicks(x), null);
});
