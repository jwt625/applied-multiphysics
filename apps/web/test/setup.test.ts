// SPDX-License-Identifier: GPL-3.0-or-later
// The start page: the choices and the model they stand for (state/setup.ts, DevLog-089 s.10). That every example also
// solves is checked by scripts/setup-check.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPatch, parseYaml, validateSpec } from '@amp/spec';
import { physicsRegistry, prepareRun, studyReadiness, studyUse } from '@amp/physics';
import { isUnfinished } from '../src/lib/state/open-items.ts';
import { couplingsFor, defaultModel, emptyModel, materialKey, EXAMPLE, FIRST_PICKS, fitPicks, physicsFor, physicsOf, readPicks, studiesOf, type Picks } from '../src/lib/state/setup.ts';
import { libraryGaps } from '../src/lib/engine/props-in-use.ts';
import { openItems } from '../src/lib/state/open-items.ts';
import { defaultLibrary } from '@amp/materials/node';
import { FLUIDS, RECIPES } from '../src/lib/state/setup-recipes.ts';
import { SPACES } from '../src/lib/state/new-model.ts';
import { originsAfter } from '../src/lib/state/origins.ts';
import { diffPatch } from '../src/lib/state/diff.ts';
import { findMaterials, usualFirst } from '../src/lib/state/material-search.ts';
import { MATERIALS, NOTES, SETS, USE } from '../src/lib/state/setup-materials.ts';
import { readdirSync, readFileSync } from 'node:fs';

const lib = defaultLibrary(), reg = physicsRegistry(), use = studyUse as never;
type M = any;
const fit = (p: Partial<Picks>, was: Picks = FIRST_PICKS) => fitPicks({ ...was, ...p }, reg, use);
const wrong = (m: M) => validateSpec(m, reg).issues.filter((i) => i.severity !== 'notice').map((i) => `${i.pointer} ${i.message}`);

test('every physics and study that a space offers gives a valid model, moisture and rubber too', () => {
	const seen: string[] = [];
	for (const { id: space } of SPACES) for (const main of physicsFor(reg, space, use)) for (const study of studiesOf({ space, main, couplings: [] }, reg, use)) {
		const p = { ...FIRST_PICKS, space, main, study }, { picks, note } = fitPicks(p, reg, use);
		assert.deepEqual([picks, note], [p, '']);
		assert.deepEqual(wrong(defaultModel(picks, reg)), [], `${space} ${main} ${study}`);
		seen.push(main);
	}
	assert.ok(['moisture', 'hyperelastic'].every((x) => seen.includes(x)));
	assert.deepEqual(Object.keys(RECIPES).filter((x) => !seen.includes(x)), []);
});

test('an empty model has the space and the physics, and only places to fill in', () => {
	for (const space of ['2d', '2d-axisym', '3d'] as const) for (const main of physicsFor(reg, space, use)) {
		const m = emptyModel({ ...FIRST_PICKS, space, main }, reg) as M;
		assert.deepEqual([m.geometry.features, m.materials, m.params, m.mesh, m.studies, m.results, m.provenance], [[], [], undefined, undefined, undefined, undefined, undefined], `${space} ${main}`);
		assert.ok(m.physics.length);
		assert.deepEqual(validateSpec(m, reg).issues.filter((x) => !isUnfinished(x)).map((x) => x.message), [], `${space} ${main}`);
	}
	assert.equal((emptyModel(fit({ main: 'elastic', couplings: ['thermal-expansion'] }).picks, reg) as M).couplings.length, 1);
});

test('only what the solver can do is offered', () => {
	assert.deepEqual(studiesOf(FIRST_PICKS, reg, use), ['stationary', 'frequency', 'time'].filter((x) => studiesOf(FIRST_PICKS, reg, use).includes(x)));
	assert.ok(!studiesOf(FIRST_PICKS, reg, use).includes('bands') && !studiesOf({ space: '3d', main: 'acoustics', couplings: [] }, reg, use).includes('frequency'));
	assert.ok(!physicsFor(reg, '3d', use).includes('emw-2d') && !physicsFor(reg, '3d', use).includes('semiconductor'));
});

test('a material never changes or takes away a choice', () => {
	for (const material of ['titanium', 'linbo3-congruent', 'water', 'gold']) {
		const heat = fit({ material, study: 'time' });
		assert.deepEqual([heat.picks.material, heat.picks.study, heat.note], [material, 'time', '']);
		const waves = fit({ main: 'emw', study: 'eigen' }, heat.picks);
		assert.deepEqual([waves.picks.material, waves.picks.study, waves.note], [material, 'eigen', '']);
	}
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
	assert.ok(!couplingsFor(fit({ main: 'elastic', couplings: ['piezoelectric'] }).picks, reg, use).some((c) => c.type === 'acoustic-structure'), 'nor two that have none together');
	assert.ok(!couplingsFor(FIRST_PICKS, reg, use).some((c) => c.type === 'thermo-optic'), 'an effect without an example is not offered');
});

test('another space keeps what still goes with it and says what gave way', () => {
	const waves = fit({ main: 'emw', study: 'eigen' }).picks, flat = fit({ space: '2d' }, waves);
	assert.deepEqual([flat.picks.main, flat.picks.study, flat.note], ['emw-2d', 'eigen', '']);
	const semi = fit({ space: '2d', main: 'semiconductor' }).picks, r = fit({ space: '3d' }, semi);
	assert.equal(r.picks.main, 'heat'); assert.match(r.note, /Heat is chosen/);
	assert.equal(fit({ study: 'time' }).picks.study, 'time');
	assert.ok(studiesOf(r.picks, reg, use).includes(r.picks.study));
});

test('each space starts with one shape; a solid and a fluid only where the coupling needs both', () => {
	const shapes = (p: Partial<Picks>) => (defaultModel(fit(p).picks, reg) as M).geometry.features.map((f: M) => f.id);
	for (const [space, id] of [['2d', 'plate'], ['2d-axisym', 'rod'], ['3d', 'block']] as const) {
		assert.deepEqual(shapes({ space }), [id]);
		assert.deepEqual(shapes({ space, main: 'elastic', couplings: ['acoustic-structure'] }), ['solid', 'fluid'], space);
	}
});

test('beside a fluid a chosen solid goes to the solid, a chosen fluid to the fluid', () => {
	const of = (material: string) => (defaultModel(fit({ main: 'elastic', couplings: ['acoustic-structure'], material }).picks, reg) as M).materials.map((x: M) => [x.ref, ...x.select]);
	assert.deepEqual(of('silicon'), [['materials/silicon', 'dom:solid'], ['materials/air', 'dom:fluid']]);
	assert.deepEqual(of('water'), [['materials/aluminum', 'dom:solid'], ['materials/water', 'dom:fluid']]);
	const c = lib.ids().filter((id) => (lib.get(id) as { properties?: Record<string, unknown> }).properties?.c !== undefined).sort();
	assert.deepEqual(c, [...FLUIDS]);
});

test('electromagnetic waves start in vacuum', () => {
	const vac = defaultModel(fit({ main: 'emw' }).picks, reg) as M;
	assert.deepEqual([vac.materials[0].label, vac.materials[0].override], ['Vacuum', { eps_r: 1, mu_r: 1 }]);
	assert.deepEqual(wrong(defaultModel(fit({ main: 'emw', material: 'fused-silica' }).picks, reg)), []);
});

test('choices kept by the browser are read back; anything else is not taken', () => {
	assert.deepEqual(readPicks(JSON.stringify(FIRST_PICKS)), FIRST_PICKS);
	for (const x of [null, '', '{}', JSON.stringify({ ...FIRST_PICKS, space: 'x' }), JSON.stringify({ ...FIRST_PICKS, main: 'x' })]) assert.equal(readPicks(x), null);
});

const files = readdirSync(new URL('../../../materials/', import.meta.url)).filter((x) => x.endsWith('.yaml')).map((x) => x.slice(0, -5));
test('every material of the library was run with every example (else: scripts/setup-check.ts --materials, --write)', () => {
	assert.deepEqual([...MATERIALS].sort(), [...files, 'vacuum'].sort());
	const gone: string[] = [];
	for (const { id: space } of SPACES) for (const main of physicsFor(reg, space, use)) {
		const one = { ...FIRST_PICKS, space, main, couplings: [] as string[] };
		for (const p of [one, ...couplingsFor(one, reg, use).map((c) => ({ ...one, couplings: [c.type] }))]) for (const study of studiesOf(p, reg, use)) { const k = materialKey({ ...p, study }, reg); if (USE[k] === undefined) gone.push(k); }
	}
	assert.deepEqual(gone, []);
	assert.ok(NOTES.every((x) => x.length > 5) && SETS.length > 5);
});

/** what the list beside Compute says, without a mesh */
async function missing(m: M): Promise<Array<{ text: string; pointer: string; key?: string }>> {
	const gaps = await libraryGaps({ prepareRun } as never, m, m.studies[0].id, null, lib as never);
	return openItems({ data: m, reg, issues: validateSpec(m, reg).issues, study: m.studies[0].id, ready: studyReadiness as never, library: new Set(lib.ids()), gaps }).filter((i) => i.kind === 'stop').map(({ text, pointer, key }) => ({ text, pointer, ...(key ? { key } : {}) }));
}
const model = (p: Partial<Picks>) => defaultModel(fit(p).picks, reg) as M;

test('before Compute the list names each missing value with its unit and leads to its place', async () => {
	const at = (prop: string) => ({ pointer: '/materials/0', key: `prop:${prop}` });
	// absent
	assert.deepEqual(await missing(model({ study: 'time', material: 'titanium' })), [{ text: 'mat1: density missing (rho, in kg/m³)', ...at('rho') }, { text: 'mat1: heat capacity missing (cp, in J/(kg·K))', ...at('cp') }]);
	assert.deepEqual((await missing(model({ space: '2d', main: 'moisture' }))).map((x) => x.key), ['prop:D_moisture', 'prop:C_sat']);
	// no permeability, an index for light only
	const waves = await missing(model({ main: 'emw', study: 'eigen', material: 'gold' }));
	assert.deepEqual(waves.map((x) => x.key), ['prop:eps_r', 'prop:mu_r']);
	// a stiffness matrix instead of E
	const bare = (m: M): M => { for (const p of m.physics) if (p.settings) delete p.settings.crystals; return m; };
	assert.deepEqual(await missing(model({ main: 'elastic', material: 'linbo3-congruent' })), []);
	const solid = await missing(bare(model({ main: 'elastic', material: 'linbo3-congruent' })));
	assert.match(solid[0]!.text, /Young's modulus missing \(E, in Pa\); the library has a stiffness matrix/);
	// a value that depends on the direction: one number, or the axes
	assert.match((await missing(model({ material: 'linbo3-congruent' })))[0]!.text, /thermal conductivity missing .* depends on the direction/);
	assert.deepEqual(await missing(model({ main: 'electrostatics', material: 'linbo3-congruent' })), []);
	assert.deepEqual(await missing(bare(model({ main: 'electrostatics', material: 'linbo3-congruent' }))), [{ text: 'mat1: direction missing; its values depend on the direction, choose how it lies', pointer: '/materials/0', key: 'prop:axes' }]);
	// losses
	assert.match((await missing(model({ space: '2d', main: 'emw-2d', study: 'eigen', material: 'fused-silica' }))).map((x) => x.text).join(), /loss tangent must be 0/);
	// a semiconductor without laws
	assert.deepEqual((await missing(model({ space: '2d', main: 'semiconductor', material: 'gaas' }))).map((x) => x.pointer).slice(-2), ['/physics/0/settings/ni', '/physics/0/settings/mobility']);
	// typed: no longer missing
	const m = model({ study: 'time', material: 'titanium' }); m.materials[0].override = { rho: { value: 4500, unit: 'kg/m^3' }, cp: { value: 500, unit: 'J/(kg*K)' } };
	assert.deepEqual(await missing(m), []);
	// one of them wrong: the other is still named
	const half = model({ study: 'time', material: 'titanium' }); half.materials[0].override = { rho: 4500 };
	assert.deepEqual((await missing(half)).map((x) => x.key ?? x.pointer), ['/materials/0/override/rho', 'prop:cp']);
	assert.deepEqual(await missing(model({})), []);
});

test('models of the library that are known to solve have no missing value', async () => {
	const dir = new URL('../../../sims/', import.meta.url), said: string[] = [];
	for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
		const d = parseYaml(readFileSync(new URL(f, dir), 'utf8')).data as M;
		for (const s of d.studies ?? []) for (const g of await libraryGaps({ prepareRun } as never, d, s.id, null, lib as never)) if (!g.note) said.push(`${f} ${s.id} ${g.mat} ${g.prop}`);
	}
	assert.deepEqual(said, []);
});

test('the search for waves starts below the lowest one of a dense material', () => {
	const m = defaultModel(fit({ space: '2d', main: 'emw-2d', study: 'eigen', material: 'silicon' }).picks, reg) as M;
	// 40 x 20 mm with metal walls, permittivity 11.7: 2.45 GHz
	assert.ok(m.params.f_s.value < 2.4 && m.params.f_s.unit === 'GHz');
});

const named = files.map((id) => ({ id, name: /^name: *"?(.*?)"?$/m.exec(readFileSync(new URL(`../../../materials/${id}.yaml`, import.meta.url), 'utf8'))![1]! })).sort(usualFirst);
test('materials are found by name, formula and usual name, words in any order', () => {
	const first = (t: string) => findMaterials(named, t)[0]?.id;
	for (const [t, id] of [['Al', 'aluminum'], ['aluminium', 'aluminum'], ['Cu', 'copper'], ['LN', 'linbo3-congruent'], ['LiNbO3', 'linbo3-congruent'], ['niobate lithium', 'linbo3-congruent'], ['si', 'silicon'], ['silica fused', 'fused-silica'], ['quartz', 'fused-silica'], ['teflon', 'ptfe']] as const) assert.ok(first(t) === id, `${t}: ${first(t)}`);
	assert.deepEqual(findMaterials(named, 'SiO2').slice(0, 2).map((x) => x.id).sort(), ['fused-silica', 'sio2-thermal-oxide']);
	assert.ok(findMaterials(named, 'sil').every((x) => /sil|SiO2|SCHOTT/i.test(x.name)));
	assert.deepEqual(findMaterials(named, 'unobtainium'), []);
	const many = Array.from({ length: 500 }, (_, i) => ({ id: `made-up-${i}`, name: `Made up ${i} of ${named[i % named.length]!.name}` }));
	const t = performance.now(); for (const x of ['m', 'ma', 'mad', 'made 4', 'made 49 silicon']) findMaterials(many, x);
	assert.ok(performance.now() - t < 200, `${performance.now() - t} ms`);
});
