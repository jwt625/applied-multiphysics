// SPDX-License-Identifier: GPL-3.0-or-later
// How materials with a direction lie in the model: the usual way, in words, and never changed in a model that has an entry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { physicsRegistry } from '@amp/physics';
import { defaultLibrary } from '@amp/materials/node';
import { applyPatch, parseYaml, validateSpec } from '@amp/spec';
import { AVERAGE, axesOf, DIRECTIONAL } from '../src/lib/state/crystal-axes.ts';
import { placesAxes, setAxes, setLibrary, setOwnValue, withAxes } from '../src/lib/state/material-ops.ts';
import { treeOpPatch, type TreeOp } from '../src/lib/state/edit-ops.ts';
import { axesIn, defaultModel, FIRST_PICKS, type Picks } from '../src/lib/state/setup.ts';

const reg = physicsRegistry(), lib = defaultLibrary();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = any;
const model = (p: Partial<Picks>): M => defaultModel({ ...FIRST_PICKS, ...p }, reg);
const say = (d: M, i = 0) => axesOf(d, d.materials[i])?.words;
const valid = (d: M) => assert.deepEqual(validateSpec(d, reg).issues.filter((x) => x.severity !== 'notice').map((x) => `${x.pointer} ${x.message}`), []);
const piezo: Partial<Picks> = { main: 'elastic', couplings: ['piezoelectric'], study: 'eigen', material: 'pzt-4' };

test('the list has every material of the library with values for each direction that a physics reads', () => {
	for (const id of lib.ids()) {
		const p = ((lib.get(id) as M)?.properties ?? {}) as Record<string, { value?: M }>;
		const has = ['C', 'e_piezo', 'eps_r', 'n', 'r_eo'].filter((k) => /"(components|perp|par)"/.test(JSON.stringify(p[k]?.value ?? p[k] ?? '')));
		assert.deepEqual([...(DIRECTIONAL[id]?.tensors ?? [])].sort(), has.sort(), id);
	}
});

test('the start page lays the polarisation through the plate, between its electrodes, and says so', () => {
	const d = model(piezo), v = model({ ...piezo, space: '2d' });
	assert.equal(say(d), 'Polarisation along z'); assert.equal(say(v), 'Polarisation along y');
	assert.deepEqual(d.physics.find((p: M) => p.type === 'elastic').settings.crystals, [{ material: 'mat1', x: [1, 0, 0], z: [0, 0, 1] }]);
	assert.deepEqual(d.physics.find((p: M) => p.type === 'electrostatics').bcs[0].select, ['bnd:block.zmin', 'bnd:block.zmax']);
	valid(d); valid(v);
	assert.equal(axesIn({ ...FIRST_PICKS, ...piezo } as Picks, reg)?.words, 'Polarisation along z');
	assert.equal(say(model({ ...piezo, axes: 'along-x' })), 'Polarisation along x');
});

test('silicon is a (100) wafer with <110> along x; where the solver takes no crystal nothing is said', () => {
	const d = model({ main: 'elastic', material: 'silicon' }), v = model({ space: '2d', main: 'elastic', material: 'silicon' });
	assert.equal(say(d), '(100) wafer, <110> along x');
	assert.deepEqual(d.physics[0].settings.crystals, [{ material: 'mat1', x: [1, 1, 0], z: [0, 0, 1] }]);
	assert.deepEqual(v.physics[0].settings.crystals, [{ material: 'mat1', x: [1, 1, 0], y: [0, 0, 1] }]);
	valid(d); valid(v);
	for (const p of [{ space: '2d-axisym', main: 'elastic', material: 'silicon' }, { main: 'heat', material: 'silicon' }, { main: 'elastic', material: 'aluminum' }, { main: 'acoustics', couplings: ['acoustic-structure'], study: 'eigen', material: 'silicon' }] as Array<Partial<Picks>>) { const m = model(p); assert.equal(say(m), undefined); assert.ok(!/"crystals"/.test(JSON.stringify(m))); }
});

test('crystals start with their axis through the plate in every physics that reads it', () => {
	for (const [p, want] of [[{ main: 'elastic', material: 'linbo3-congruent' }, 'C axis along z (z-cut)'], [{ main: 'electrostatics', material: 'sapphire' }, 'C axis along z (c-plane)'], [{ space: '2d', main: 'electrostatics', material: 'linbo3-congruent' }, 'C axis along y (z-cut)'], [{ main: 'emw', study: 'eigen', material: 'linbo3-congruent' }, 'C axis along z (z-cut)'], [{ space: '2d', main: 'em-modes', study: 'mode', material: 'aln' }, 'C axis along y (c-plane)'], [{ space: '2d', main: 'em-modes', study: 'mode', material: 'litao3' }, 'C axis along x (x-cut)']] as Array<[Partial<Picks>, string]>) { const d = model(p); assert.equal(say(d), want, JSON.stringify(p)); valid(d); }
});

test('a material chosen later brings its usual direction, an entry that is there stays, and one Undo step writes both', () => {
	const d = model({ main: 'elastic', couplings: ['piezoelectric'], study: 'eigen', material: 'aluminum', space: '2d' });
	// the body of a new piezoelectric model is poled before it has any values, a metal is not: the solver takes no direction of it
	assert.equal(say(d), undefined); assert.ok(!/"crystals"/.test(JSON.stringify(d)));
	assert.equal(say(model({ ...piezo, material: 'own-values', space: '2d' })), 'Polarisation along y');
	const on = (x: M, id: string): M => applyPatch(x, setLibrary(x, '/materials/0', id)).doc;
	const p = on(d, 'pzt-4'); assert.equal(say(p), 'Polarisation along y');
	const side: M = applyPatch(p, setAxes(p, '/materials/0', 'along-x')).doc;
	assert.equal(say(side), 'Polarisation along x'); valid(side);
	assert.ok(!/"crystals"/.test(JSON.stringify(on(side, 'aluminum'))));
	assert.ok(!/"crystals"/.test(JSON.stringify(on(model({ main: 'elastic', material: 'sapphire' }), 'aluminum'))), 'an entry of a material without a direction goes');
	assert.equal(say(on(on(side, 'aluminum'), 'silicon')), '(100) wafer, <110> along x');
	// a piezoelectric solid is solved with the crystal: the average is offered for a solid alone, without a stiffness of its own
	const offered = (x: M) => axesOf(x, x.materials[0])!.choices.some((c) => c.id === AVERAGE), alone = model({ main: 'elastic', material: 'silicon' });
	assert.ok(!offered(on(d, 'silicon'))); assert.ok(offered(alone));
	const mean: M = applyPatch(alone, setAxes(alone, '/materials/0', AVERAGE)).doc;
	assert.ok(!/"crystals"/.test(JSON.stringify(mean))); assert.equal(say(mean), 'average over all directions');
	const own: M = structuredClone(mean); own.materials[0].override = { C: { symmetry: 'cubic', unit: 'GPa', components: { c11: 165.7, c12: 63.9, c44: 79.6 } } };
	assert.equal(say(own), '(100) wafer, <100> along x'); assert.ok(!offered(own));
});

test('an index for each direction is no permittivity yet: nothing is set, and one typed number takes the entry away', () => {
	const d = model({ main: 'emw', study: 'eigen', material: 'aln' });
	assert.ok(!/"crystals"/.test(JSON.stringify(d))); assert.equal(axesOf(d, d.materials[0])?.open, false);
	const e = model({ main: 'emw', study: 'eigen', material: 'linbo3-congruent' });
	assert.ok(/"crystals"/.test(JSON.stringify(e)));
	assert.ok(!/"crystals"/.test(JSON.stringify(applyPatch(e, setOwnValue(e, '/materials/0', 'eps_r', 5)).doc)));
});

test('without an entry the words say what is solved: the axes of the model, or what has to be chosen', () => {
	const strip = (d: M): M => { for (const p of d.physics) if (p.settings) delete p.settings.crystals; return d; };
	assert.equal(say(strip(model({ ...piezo, space: '2d' }))), 'Polarisation along z, out of the section');
	const e = strip(model({ main: 'electrostatics', material: 'linbo3-congruent' }));
	assert.equal(axesOf(e, e.materials[0])!.open, true);
	assert.equal(say(strip(model({ main: 'elastic', material: 'silicon' }))), 'average over all directions');
});

test('every direction that a model of the library has is read, and choosing it again changes nothing in kind', () => {
	const dir = new URL('../../../sims/', import.meta.url);
	let n = 0;
	for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
		const d = parseYaml(readFileSync(new URL(f, dir), 'utf8')).data as M;
		(d.materials ?? []).forEach((m: M, i: number) => {
			const now = axesOf(d, m);
			if (!now || !/"crystals"/.test(JSON.stringify(d))) return;
			n++;
			assert.ok(now.words.length > 5 && !/NaN|undefined|null/.test(now.words), `${f} ${m.id} ${now.words}`);
			if (now.id) { const x: M = applyPatch(d, setAxes(d, `/materials/${i}`, now.id)).doc; assert.equal(say(x, i), now.words, `${f} ${m.id}`); }
		});
	}
	assert.ok(n > 30, String(n));
});

test('a body that is given to a physics or a material later brings the direction along', () => {
	const model = (second: string[], of: string[]) => ({ geometry: { dim: 3, features: ['a', 'b'].map((id, i) => ({ id, type: 'box', settings: { size: ['1 mm', '1 mm', '1 mm'], center: [`${2 * i} mm`, '0 mm', '0 mm'] } })) },
		materials: [{ id: 'm', ref: 'materials/silicon', T: '300 K', select: of }, { id: 'n', ref: 'materials/copper', T: '300 K', select: ['dom:b'] }],
		physics: [{ id: 'one', type: 'elastic', select: ['dom:a'], settings: { model: '3d', crystals: [{ material: 'm', x: [1, 1, 0], z: [0, 0, 1] }] } }, { id: 'two', type: 'elastic', select: second, settings: { model: '3d' } }],
		studies: [{ id: 's', type: 'stationary', physics: ['one', 'two'] }] });
	const held = (d: unknown, path: string, value: string[]) => { assert.ok(placesAxes(path)); const x = applyPatch(d, withAxes(d, [{ op: 'replace', path, value }])).doc as any; return [x.physics[1].settings.crystals?.length ?? 0, axesOf(x, x.materials[0])?.words]; };
	const same = axesOf(model(['dom:b'], ['dom:a']), model(['dom:b'], ['dom:a']).materials[0])!.words;
	assert.deepEqual(held(model(['dom:b'], ['dom:a']), '/physics/1/select', ['dom:b', 'dom:a']), [1, same]);
	assert.deepEqual(held(model(['dom:b'], ['dom:a']), '/materials/0/select', ['dom:a', 'dom:b']), [1, same]);
	assert.equal(placesAxes('/physics/1/bcs/0/select'), false);
});

test('a physics taken off a study and put back leaves every direction as it was', () => {
	const dir = new URL('../../../sims/', import.meta.url);
	const bad: string[] = [];
	let n = 0;
	for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
		const d = parseYaml(readFileSync(new URL(f, dir), 'utf8')).data as M;
		if (!(d.materials ?? []).some((_: M, i: number) => say(d, i))) continue;
		(d.studies ?? []).forEach((s: M, i: number) => {
			const all: string[] = s.physics ?? (s.type === 'parametric' ? [] : d.physics.map((p: M) => p.id)), path = `/studies/${i}/physics`;
			for (const id of all) {
				const set = (x: M, value: string[]): M => applyPatch(x, withAxes(x, [{ op: x.studies[i].physics ? 'replace' : 'add', path, value }])).doc;
				const back = set(set(d, all.filter((x) => x !== id)), all);
				n++;
				const words = (x: M) => x.materials.map((_: M, k: number) => say(x, k));
				try { assert.deepEqual(words(back), words(d)); } catch { bad.push(`${f} ${s.id} ${id}`); }
			}
		});
	}
	assert.ok(n > 60, String(n));
	assert.deepEqual(bad, []);
});

test('a solid added by hand has the usual direction of its material before a study lists it, and after', () => {
	for (const dim of [2, 3]) for (const first of ['heat', 'electrostatics']) {
		const op = (d: M, o: TreeOp): M => { const r = treeOpPatch(d, o, { reg }); assert.ok(r.ok, r.ok ? '' : r.reason); return applyPatch(d, r.patch).doc; };
		const set = (d: M, path: string, value: unknown, was: boolean): M => { assert.ok(placesAxes(path)); return applyPatch(d, withAxes(d, [{ op: was ? 'replace' : 'add', path, value }])).doc; };
		const body = dim === 3 ? { id: 'a', type: 'box', settings: { size: ['1 mm', '1 mm', '1 mm'] } } : { id: 'a', type: 'rect', settings: { size: ['1 mm', '1 mm'] } };
		const start: M = { amp: 'amp-spec/0', geometry: { dim, features: [body] }, materials: [{ id: 'si', ref: 'materials/silicon', T: '300 K', select: ['dom:a'] }],
			physics: [{ id: 'one', type: first, select: ['dom:a'] }], studies: [{ id: 's', type: 'stationary', physics: ['one'] }] };
		const added = op(start, { op: 'add', parent: '/physics', type: 'elastic' } as TreeOp), id = added.physics[1].id;
		const placed = set(added, '/physics/1/select', ['dom:a'], added.physics[1].select !== undefined), ticked = set(placed, '/studies/0/physics', ['one', id], true);
		const usual = '(100) wafer, <110> along x';
		for (const d of [placed, ticked, set(set(ticked, '/studies/0/physics', ['one'], true), '/studies/0/physics', ['one', id], true)]) {
			assert.equal(say(d), usual, `${dim}D ${first}`);
			assert.equal(d.physics[1].settings.crystals.length, 1);
			assert.deepEqual(validateSpec(d, reg).issues.filter((x) => /crystals/.test(`${x.pointer} ${x.message}`)), []);
		}
	}
});

test('a direction that nothing reads does not pass to another kind of crystal', () => {
	const d: M = { amp: 'amp-spec/0', geometry: { dim: 3, features: [{ id: 'a', type: 'box', settings: { size: ['1 mm', '1 mm', '1 mm'] } }] }, materials: [{ id: 'm', ref: 'materials/linbo3-congruent', select: ['dom:a'] }],
		physics: [{ id: 'h', type: 'heat', select: ['dom:a'], settings: { crystals: [{ material: 'm', cut: 'z', propagation: 'x' }] } }], studies: [{ id: 's', type: 'stationary', physics: ['h'] }] };
	const x: M = applyPatch(d, setLibrary(d, '/materials/0', 'silicon')).doc, r = treeOpPatch(x, { op: 'add', parent: '/physics', type: 'elastic' } as TreeOp, { reg });
	assert.ok(r.ok);
	assert.equal(say(applyPatch(x, r.patch).doc), '(100) wafer, <110> along x');
});
