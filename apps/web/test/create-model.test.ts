// SPDX-License-Identifier: GPL-3.0-or-later
// What New puts into a model (state/new-model.ts), the values of a material with their origin (state/material-ops.ts),
// parameters edited in the table (state/params.ts), models as files and links (own/files.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASIS_DEFINITIONS, applyPatch, createOpLog, parseYaml, specJsonSchema, validateSpec } from '@amp/spec';
import { physicsRegistry, studyUse } from '@amp/physics';
import { couplingsBetween, newModelPatch, newModelText, studyChoices } from '../src/lib/state/new-model.ts';
import { ORIGINS, originMissing, originOf, setLibrary, setOrigins, setOwnValue } from '../src/lib/state/material-ops.ts';
import { originsAfter, paramOrigin, setParamOrigin } from '../src/lib/state/origins.ts';
import { addMenu, addPatch, cascadeRemovePatch } from '../src/lib/results/plot-ops.ts';
import { shortcutPatch } from '../src/lib/results/shortcuts.ts';
import { datasetsIn } from '../src/lib/results/chains.ts';
import { SchemaWalker } from '../src/lib/schema/form.ts';
import { paramUnit, paramWith } from '../src/lib/state/params.ts';
import { modelAddMenu, treeOpPatch } from '../src/lib/state/edit-ops.ts';
import { nameChoices } from '../src/lib/ui/names.ts';
import { someFromText, someText } from '../src/lib/ui/field-values.ts';
import { decodeText, encodeText, fileName, notAModel } from '../src/lib/own/files.ts';

type D = Record<string, any>;
const reg = physicsRegistry();
const validate = (d: unknown) => validateSpec(d, reg).issues;
const empty = (space: '2d' | '2d-axisym' | '3d' = '3d') => parseYaml(newModelText(space, 'Test')).data as D;
const doc = (d: unknown, p: Parameters<typeof applyPatch>[1]) => applyPatch(d, p).doc as D;

test('New: physics, couplings and a study without one value; everything open is listed; one undo leaves the empty model', async () => {
	const log = await createOpLog(newModelText('3d', 'Test'), { registry: reg }), was = log.text;
	await log.apply(newModelPatch(log.data, reg, { physics: ['currents', 'heat', 'elastic'], couplings: ['joule-heating', 'thermal-expansion'], study: 'stationary' }), { actor: 'user', reason: 'new' });
	const d = log.data as D;
	assert.deepEqual(d.physics.map((x: D) => [x.id, x.select]), [['currents1', []], ['heat1', []], ['elastic1', []]]);
	assert.deepEqual(d.couplings.map((x: D) => [x.type, x.from, x.to]), [['joule-heating', 'currents1', 'heat1'], ['thermal-expansion', 'heat1', 'elastic1']]);
	assert.deepEqual(d.studies[0].physics, ['currents1', 'heat1', 'elastic1']);
	assert.deepEqual(d.mesh, { size: {} });
	assert.deepEqual(validate(d).map((i) => i.pointer).sort(), ['/couplings/1/settings/Tref', '/mesh/size/hmax', '/physics/0/select', '/physics/1/select', '/physics/2/select']);
	await log.undo({ actor: 'user' });
	assert.equal(log.text, was);
});

test('New offers the couplings between the chosen physics, and only studies that solve all of them', () => {
	assert.deepEqual(couplingsBetween(reg, '3d', ['heat']), []);
	assert.ok(couplingsBetween(reg, '3d', ['currents', 'heat']).includes('joule-heating'));
	const free = (physics: string[]) => studyChoices(empty('2d'), reg, { physics, couplings: [] }, studyUse as never).filter((x) => !x.no).map((x) => x.type);
	assert.ok(free(['heat']).includes('stationary') && !free(['heat']).includes('bands'));
	assert.ok(free(['elastic']).includes('eigen') && free(['elastic']).includes('bands'));
	assert.deepEqual([free(['heat'])[0], free(['elastic'])[0], free(['emw-2d'])[0]], ['stationary', 'stationary', 'frequency']);
	assert.ok(!free(['heat', 'elastic']).includes('eigen'));
	for (const x of studyChoices(empty(), reg, { physics: ['heat'], couplings: [] }, studyUse as never)) assert.ok(!x.no || x.no.length > 10, `${x.type} says why not`);
});

test('New: 3D electromagnetic waves driven at a frequency, with every condition and every one of its boxes explained', () => {
	const e = empty(), picks = { physics: ['emw'], couplings: [] };
	assert.deepEqual(studyChoices(e, reg, picks, studyUse as never).filter((x) => !x.no).map((x) => x.type), ['frequency', 'eigen', 'bands']);
	let d = doc(e, newModelPatch(e, reg, { ...picks, study: 'frequency' }));
	const menu = modelAddMenu(d, reg, '/physics/0'), want = ['pec', 'pmc', 'impedance', 'scattering', 'pml', 'plane-wave', 'port'];
	assert.deepEqual(menu.filter((x) => !x.disabled).map((x) => x.type).filter((x) => want.includes(x)).sort(), [...want].sort());
	for (const type of want) {
		const r = treeOpPatch(d, { op: 'add', parent: '/physics/0', type }, { reg }); assert.ok(r.ok, type);
		if (r.ok) d = doc(d, r.patch);
	}
	const boxes = reg.bcsFor('emw').flatMap((r) => Object.entries((r.settings as unknown as { shape?: Record<string, { meta?: () => { description?: string } | undefined }> })?.shape ?? {}).map(([k, s]) => ({ name: `${r.type}.${k}`, text: s.meta?.()?.description })));
	assert.ok(boxes.length > 20);
	assert.deepEqual(boxes.filter((x) => !x.text), []);
});

test('a rename in an unfinished model is not refused for a name that is part of another word', () => {
	let d = doc(empty(), newModelPatch(empty(), reg, { physics: ['elastic'], couplings: [], study: 'stationary' }));
	d = { ...d, materials: [{ id: 'mat1', override: { E: '1 GPa' }, select: [] }], params: { a: '1 mm' } };
	assert.ok(validate(d).some((i) => /missing/.test(i.message)));
	for (const [pointer, id] of [['/materials/0', 'si'], ['/physics/0', 'miss'], ['/params/a', 'key']] as const) assert.ok(treeOpPatch(d, { op: 'rename', pointer, id }, { reg, validate }).ok, id);
});

test('values of a material: library, own value, origin; taken away together', () => {
	let d: D = { materials: [{ id: 'si', select: [] }] };
	const at = '/materials/0';
	d = doc(d, setLibrary(d, at, 'silicon'));
	d = doc(d, setOwnValue(d, at, 'k', '146.4 W/(m*K)'));
	d = doc(d, setOwnValue(d, at, 'nu', 0.3));
	assert.deepEqual(d.materials[0], { id: 'si', select: [], ref: 'materials/silicon', override: { k: '146.4 W/(m*K)', nu: 0.3 } });
	assert.equal(originMissing(originOf(d, 'si', 'k')), 'origin not stated');
	// a source alone is no origin
	assert.deepEqual(setOrigins(d, at, ['k'], { source: 'p. 3' }, '2026-12-27'), []);
	d = doc(d, setOrigins(d, at, ['k', 'nu'], { basis: 'paper' }, '2026-12-27'));
	assert.equal(originMissing(originOf(d, 'si', 'k')), 'source not stated');
	d = doc(d, setOrigins(d, at, ['k'], { source: 'Table 2' }, '2026-12-27'));
	assert.deepEqual(d.provenance.values['materials.si.override.k'], { basis: 'paper', source: 'Table 2', date: '2026-12-27' });
	assert.equal(originMissing(originOf(d, 'si', 'k')), '');
	d = doc(d, setOwnValue(d, at, 'k', undefined));
	d = doc(d, setOwnValue(d, at, 'nu', undefined));
	d = doc(d, setLibrary(d, at, ''));
	assert.deepEqual(d, { materials: [{ id: 'si', select: [] }] });
});

test('every origin the form offers is one of the model file, and the other way round', () => {
	assert.deepEqual(ORIGINS.map((o) => o.id).sort(), Object.keys(BASIS_DEFINITIONS).sort());
	for (const o of ORIGINS) {
		const d = { ...empty(), provenance: { values: { geometry: { basis: o.id, ...(o.source ? { source: 'x' } : {}), date: '2026-12-27' } } } };
		assert.deepEqual(validate(d).filter((i) => i.pointer.startsWith('/provenance')), [], o.id);
	}
});

test('parameter table: another unit keeps the number; text and range write a short form out', () => {
	assert.equal(paramUnit('5 mm', 'um'), '5 um');
	assert.deepEqual(paramUnit({ value: 5, unit: 'mm', description: 'x' }, 'um'), { value: 5, unit: 'um', description: 'x' });
	assert.equal(paramUnit('2*a', 'um'), '2*a');
	assert.deepEqual(paramWith('5 mm', { range: [1, 9] }), { value: 5, unit: 'mm', range: [1, 9] });
	assert.deepEqual(paramWith('2*a', { description: 'twice' }), { value: '2*a', description: 'twice' });
	assert.deepEqual(paramWith({ value: 5, unit: 'mm', description: 'x' }, { description: undefined }), { value: 5, unit: 'mm' });
});

test('files and links: a model comes back byte for byte; what is not a model says why', () => {
	const t = `# Grüße, 5 µm\n${newModelText('2d', 'Träger')}`;
	assert.equal(decodeText(encodeText(t)), t);
	assert.match(encodeText(t), /^[A-Za-z0-9_-]+$/);
	assert.equal(notAModel(t), '');
	assert.match(notAModel('a: 1'), /not a model file/);
	assert.match(notAModel('- [1'), /^line \d+/);
	assert.match(notAModel(t.replace(/amp-spec\/\d/, 'amp-spec/7')), /newer version of the site/);
	assert.equal(fileName('../a b'), 'a-b.yaml');
});

test('another number gives up the source of the former one', () => {
	const at = '/materials/0';
	const own = (basis: string, source?: string) => ({ basis, ...(source ? { source } : {}) });
	const m = (values: object) => ({ materials: [{ id: 'si', select: [], override: { k: '1 W/(m*K)', rho: '2 kg/m^3' } }], provenance: { values } });
	let d: unknown = doc(m({ 'materials.si.override.k': own('paper', 'A 2001'), 'materials.si.override.rho': own('paper', 'B 2002') }), []);
	assert.deepEqual(setOwnValue(d, at, 'k', '1 W/(m*K)'), [], 'the same value: nothing changes');
	d = doc(d, setOwnValue(d, at, 'k', '3 W/(m*K)'));
	assert.deepEqual([originMissing(originOf(d, 'si', 'k')), originOf(d, 'si', 'rho')], ['origin not stated', own('paper', 'B 2002')]);
	// stated for the whole material: it stays for the others only
	d = doc(m({ 'materials.si.override': own('datasheet', 'C') }), []);
	d = doc(d, setOwnValue(d, at, 'k', '3 W/(m*K)'));
	assert.deepEqual([originOf(d, 'si', 'k'), originOf(d, 'si', 'rho')], [own('unknown'), own('datasheet', 'C')]);
	d = doc(m({ 'materials.si.override.k': own('user') }), []);
	d = doc(d, setOwnValue(d, at, 'k', '3 W/(m*K)'));
	assert.deepEqual(originOf(d, 'si', 'k'), own('user'), 'an own choice claims no source');
});

test('a solid in 3D has the one form that fits; in 2D it is asked', () => {
	const add = (space: '2d' | '2d-axisym' | '3d') => (applyPatch(empty(space), newModelPatch(empty(space), reg, { physics: ['elastic'], couplings: [], study: '' })).doc as { physics: Array<{ settings: object }> }).physics[0]!.settings;
	assert.deepEqual([add('3d'), add('2d-axisym'), add('2d')], [{ model: '3d' }, { model: 'axisym' }, {}]);
});

test('another value of a parameter opens its origin again; the same value, a text or a range keep it; a drag is one operation', async () => {
	const paper = { basis: 'paper', source: 'p. 3' }, d: D = { params: { a: '5 mm', b: { value: 2, unit: 'um' }, c: '2*a', free: 1 }, provenance: { values: { 'params.a': paper, 'params.b': paper, 'params.c': paper, 'params.free': { basis: 'user' } } } };
	const left = (name: string, v: unknown) => { const p = [{ op: 'replace' as const, path: `/params/${name}`, value: v }]; return paramOrigin(doc(d, [...p, ...originsAfter(d, p)]), name); };
	assert.equal(left('a', '6 mm'), null);
	assert.equal(left('a', '5 um'), null);
	assert.equal(left('c', '3*a'), null);
	assert.equal(left('b', { value: 2, unit: 'nm' }), null);
	assert.deepEqual(left('a', { value: 5, unit: 'mm', description: 'gap', range: [1, 9] }), paper);
	assert.deepEqual(left('b', { value: 2, unit: 'um', range: [1, 3] }), paper);
	assert.deepEqual(left('free', 2), { basis: 'user' });
	// one stated for all parameters counts for the changed one no longer
	const all: D = { params: { a: 1, b: 2 }, provenance: { values: { params: paper } } }, p = [{ op: 'replace' as const, path: '/params/a', value: 3 }], after = doc(all, [...p, ...originsAfter(all, p)]);
	assert.deepEqual([paramOrigin(after, 'a'), paramOrigin(after, 'b')], [{ basis: 'unknown' }, paper]);
	// the new origin comes with the edit, or is stated later
	const both = [...p, { op: 'add' as const, path: '/provenance/values/params.a', value: { basis: 'user' } }];
	assert.deepEqual(originsAfter(all, both), []);
	assert.deepEqual(paramOrigin(doc(d, setParamOrigin(d, 'a', { basis: 'datasheet' }, '2026-12-27')), 'a'), { basis: 'datasheet', source: 'p. 3', date: '2026-12-27' });
	const log = await createOpLog(JSON.stringify(d)), was = log.data, step = (v: string) => [{ op: 'replace' as const, path: '/params/a', value: v }];
	const also = originsAfter(was, step('6 mm'));
	for (const v of ['6 mm', '7 mm', '8 mm']) await log.apply([...step(v), ...also], { actor: 'user' }, { coalesce: { windowMs: 1500 } });
	assert.deepEqual([log.ops.length, (log.data as D).params.a, paramOrigin(log.data, 'a')], [1, '8 mm', null]);
	await log.undo({ actor: 'user' });
	assert.deepEqual(log.data, was);
});

test('a plot and a shortcut share one solution dataset, in any order; a removed dataset takes what reads it along', () => {
	const model = (geometry: D, bcs: D[]): D => ({ ...empty('2d'), geometry, physics: [{ id: 'heat1', type: 'heat', select: [], bcs }], studies: [{ id: 'st1', type: 'stationary', physics: ['heat1'] }] });
	const turned = model({ dim: 2, axisym: true, shapes: [] }, []);
	const ctx = (data: unknown) => ({ data, mesh: null, sol: null, study: 'st1' });
	const plot = (d: D) => { const e = addMenu(ctx(d), 'plots').find((x) => x.type === 'plot2d')!; assert.equal(e.disabled, undefined); return doc(d, addPatch(ctx(d), e)!.patch); };
	const turn = (d: D) => { const r = shortcutPatch(ctx(d), 'revolve', null, { field: 'T', comp: 0, components: 1, axisym: true, step: 0, nSteps: 1, unit: 'K', rule: 'full', log: false, colormap: 'thermal', contours: false, levels: 5, wire: false }); assert.ok('patch' in r, JSON.stringify(r)); return doc(d, r.patch); };
	for (const [what, d] of [['plot, shortcut', turn(plot(turned))], ['shortcut, plot', plot(turn(turned))], ['twice', plot(plot(turn(turn(turned))))]] as const) {
		assert.deepEqual(datasetsIn(d).map((x) => x.type), ['solution', 'revolve'], what);
		const gone = doc(d, cascadeRemovePatch(d, '/results/datasets/0').patch);
		assert.deepEqual([gone.results.datasets ?? [], gone.results.plots ?? []], [[], []], what);
	}
});

test('the fields of a mirror and an array: planes with boxes of their own, steps as points', () => {
	const w = new SchemaWalker(specJsonSchema(reg) as never), d = { results: { datasets: [{ id: 'm', type: 'mirror', data: 's', planes: [{ normal: [1, 0] }] }, { id: 'a', type: 'array', data: 'm', copies: [3], phase: 'off' }] } };
	const kinds = (at: string, v: unknown) => Object.fromEntries(w.fields(d, at, v).map((f) => [f.key, f.widget]));
	const mirror = kinds('/results/datasets/0', d.results.datasets[0]), array = kinds('/results/datasets/1', d.results.datasets[1]), plane = kinds('/results/datasets/0/planes/0', { normal: [1, 0] });
	assert.deepEqual(mirror.planes, { kind: 'rows', max: 3 });
	assert.deepEqual([plane.normal!.kind, plane.point!.kind], ['vector', 'vector']);
	assert.deepEqual(array.offsets, { kind: 'snippet', items: { dim: 'm', point: true } });
});

test('conditions and settings of a piezoelectric cell are offered in the forms', () => {
	const w = new SchemaWalker(specJsonSchema(reg) as never), d: D = { ...empty(), materials: [{ id: 'ln', select: [] }], physics: [{ id: 'e', type: 'elastic', select: [], bcs: [{ id: 'p', type: 'periodic', select: [], settings: {} }] }, { id: 'v', type: 'electrostatics', select: [], bcs: [{ id: 't', type: 'terminal', select: [], settings: {} }] }], couplings: [{ id: 'c', type: 'piezoelectric', from: 'e', to: 'v', settings: { crystals: [{}] } }] };
	const kinds = (at: string) => Object.fromEntries(w.fields(d, at, {}).map((f) => [f.key, f.widget.kind]));
	const menu = modelAddMenu(d, reg, '/physics/0');
	for (const t of ['periodic', 'pml']) { const e = menu.find((x) => x.type === t)!; assert.ok(e && !e.disabled && !/[{}]/.test(e.tip), t); }
	assert.deepEqual(kinds('/physics/0/bcs/0/settings'), { k: 'quantity', m: 'quantity', potential: 'enum', uniform: 'boolean' });
	assert.equal(kinds('/physics/1/bcs/0/settings').phase, 'quantity');
	const c = kinds('/couplings/0/settings');
	assert.deepEqual([c.crystals, c.stress], ['rows', 'some']);
	assert.deepEqual(kinds('/couplings/0/settings/crystals/0'), { material: 'string', cut: 'enum', propagation: 'enum', rotation: 'quantity' });
	assert.deepEqual(nameChoices(d, reg, '/couplings/0/settings/crystals/0/material')!.map((x) => x.id), ['ln']);
	assert.deepEqual(['', 'all', 'off', 'sxx, syy', '[sxx]'].map(someFromText), [undefined, true, false, ['sxx', 'syy'], ['sxx']]);
	for (const v of [true, false, ['sxx', 'syy']]) assert.deepEqual(someFromText(someText(v)), v);
});
