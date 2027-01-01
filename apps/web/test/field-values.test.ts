// SPDX-License-Identifier: GPL-3.0-or-later
// Text typed in the settings form (ui/field-values.ts) and what follows a change of dataset (results/follow-dataset.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formulaFromText, quantityFromText, setComponent, structureFromText, vectorBoxes, vectorFromText } from '../src/lib/ui/field-values.ts';
import { fitting, nameChoices, wordsOf } from '../src/lib/ui/names.ts';
import { applyPatch, resolveParams, resolveQuantity, units } from '@amp/spec';
import { movedWords, track } from '../src/lib/state/pick.ts';
import { followDataset } from '../src/lib/results/follow-dataset.ts';
import { addMenu, addPatch } from '../src/lib/results/plot-ops.ts';

test('an empty vector is filled box by box; a component not typed yet stays open', () => {
	assert.deepEqual(vectorBoxes(undefined, 3), { parts: ['', '', ''], unit: null });
	let v = setComponent(undefined, 0, '2 mm', 2);
	assert.deepEqual(v, ['2 mm', '']);
	v = setComponent(v, 1, '3', 2);
	assert.deepEqual(v, ['2 mm', '3 mm'], 'a bare number takes the unit of the other components');
	v = setComponent(v, 0, '', 2);
	assert.deepEqual(v, ['', '3 mm']);
	assert.equal(setComponent(v, 1, ' ', 2), undefined);
	assert.deepEqual(setComponent(['1', 0], 1, '2', 2), ['1', 2], 'no unit to take');
});

test('a whole vector in one box', () => {
	assert.deepEqual(vectorFromText('352, 352, 20 um'), { value: [352, 352, 20], unit: 'um' });
	assert.deepEqual(vectorFromText('[D8, D9, D11]'), ['D8', 'D9', 'D11']);
	assert.deepEqual(vectorFromText('["D8/2", "2 mm"]'), ['D8/2', '2 mm']);
	assert.deepEqual(vectorFromText('1; 2'), [1, 2]);
	assert.equal(vectorFromText('max(a, b)'), null, 'a comma inside a function is no separator');
	assert.equal(vectorFromText('2[mm] + a'), null);
	assert.deepEqual(setComponent({ value: [1, 2], unit: 'mm' }, 0, '3, 4 um', 2), { value: [3, 4], unit: 'um' });
});

test('a formula in a vector with one unit: the vector becomes a list, no value is dropped', () => {
	const v = { value: [1, 2], unit: 'mm' };
	assert.deepEqual(setComponent(v, 1, '2.5', 2), { value: [1, 2.5], unit: 'mm' });
	assert.deepEqual(setComponent(v, 1, 'w/2', 2), ['1 mm', 'w/2']);
	assert.deepEqual(setComponent(v, 0, '3 um', 2), ['3 um', '2 mm']);
	assert.deepEqual(setComponent(v, 0, '', 2), ['', '2 mm']);
	assert.deepEqual(setComponent({ value: [0, 1], unit: '1' }, 0, 'a', 2), ['a', 1]);
});

test('lists and structures as in the model file, with or without quotes and brackets', () => {
	assert.deepEqual(structureFromText('1, 2, 5 GHz', true), ['1 GHz', '2 GHz', '5 GHz']);
	assert.deepEqual(structureFromText('4.1e7 Hz', true), ['4.1e7 Hz']);
	assert.deepEqual(structureFromText('[a, 2*a]', true), ['a', '2*a']);
	assert.deepEqual(structureFromText('["1 mm", 2]', true), ['1 mm', 2]);
	assert.deepEqual(structureFromText('[[0 mm, 0 mm], [1 mm, w]]', true), [['0 mm', '0 mm'], ['1 mm', 'w']]);
	assert.deepEqual(structureFromText('[0 mm, 0 mm], [1 mm, w]', true), [['0 mm', '0 mm'], ['1 mm', 'w']]);
	assert.deepEqual(structureFromText('{count: 10}', false), { count: 10 });
	assert.deepEqual(structureFromText('{"count": 10}', false), { count: 10 });
	assert.equal(structureFromText('last', false), 'last');
	assert.equal(structureFromText('2*a + 1[mm]', false), '2*a + 1[mm]');
	assert.equal(structureFromText('[1, 2', false), '[1, 2', 'what cannot be read stays as typed, for the check to say so');
	assert.equal(structureFromText(' ', true), undefined);
	assert.deepEqual(quantityFromText('5', { value: 1, unit: 'mm' }), { value: 5, unit: 'mm' });
	assert.equal(quantityFromText('2*a', { value: 1, unit: 'mm' }), '2*a');
});

test('an evaluation moved to a line gives up its list of domains in the same operation', () => {
	const d = { geometry: { dim: 2 }, studies: [{ id: 's' }], results: {
		datasets: [{ id: 'sol', type: 'solution', data: 's' }, { id: 'ln', type: 'cutline', data: 'sol' }],
		evaluations: [{ id: 'e', data: 'sol', items: [{ id: 'a', type: 'max', over: ['dom:x'] }, { id: 'b', type: 'max', data: 'sol', over: ['dom:x'] }, { id: 'c', type: 'global' }] }] } };
	assert.deepEqual(followDataset(d, '/results/evaluations/0/items/1/data', 'ln'), [{ op: 'remove', path: '/results/evaluations/0/items/1/over' }]);
	assert.deepEqual(followDataset(d, '/results/evaluations/0/data', 'ln'), [{ op: 'remove', path: '/results/evaluations/0/items/0/over' }]);
	assert.deepEqual(followDataset(d, '/results/evaluations/0/items/1/data', 'sol'), []);
	assert.deepEqual(followDataset(d, '/results/plots/0/data', 'ln'), []);
});

test('with several physics the names offered are those the check accepts', () => {
	const data = { geometry: { dim: 2 }, physics: [{ id: 'ec', type: 'currents' }, { id: 'ht', type: 'heat' }], studies: [{ id: 's', type: 'stationary', physics: ['ec', 'ht'] }], results: { datasets: [{ id: 'sol', type: 'solution', data: 's' }], evaluations: [{ id: 'e', data: 'sol', items: [] }] } };
	const f = (name: string, physics: string) => ({ name, physics, unit: '', space: 'H1P1', components: 1, data: new Float64Array(1) });
	const sol = { fields: [f('T', 'ht'), f('V', 'ec')], scalars: { 'ec.P': 1, 'ht.Q': 2 } } as never;
	const e = addMenu({ data, sol }, 'evaluations', 'e').find((x) => x.type === 'global')!;
	const a = addPatch({ data, sol }, e)!;
	assert.match(JSON.stringify(a.patch), /"expr":"ec\.P"/);
	const g = addMenu({ data, sol }, 'plots').find((x) => x.type === 'plot2d')!;
	assert.match(JSON.stringify(addPatch({ data, sol }, g)!.patch), /"expr":"ec\.V"/);
	const only = { fields: [f('T', 'ht')], scalars: {} } as never;
	assert.match(JSON.stringify(addPatch({ data, sol: only }, g)!.patch), /"expr":"ht\.T"/);
});

test('a bare number is in the unit the box states; 0 needs none', () => {
	assert.deepEqual(quantityFromText('0', undefined, 'm'), { value: 0, unit: 'm' });
	assert.deepEqual(quantityFromText('5', '2*a', 'W/(m^2*K)'), { value: 5, unit: 'W/(m^2*K)' });
	assert.equal(quantityFromText('7', '5 mm', 'm'), '7 mm', 'over a typed length: its unit, not a thousand times more');
	assert.equal(quantityFromText('0.3', undefined, '1'), 0.3);
	assert.equal(quantityFromText('3', undefined, '*'), 3, 'any quantity: nothing is stated');
	assert.deepEqual(setComponent(undefined, 0, '0', 2, 'm'), ['0 m', '']);
	assert.deepEqual(setComponent(['0 m', ''], 1, '5 mm', 2, 'm'), ['0 m', '5 mm']);
	assert.deepEqual(setComponent(['0 m', '5 mm'], 0, '3', 2, 'm'), ['3 mm', '5 mm'], 'the unit of a 0 is no choice');
	assert.deepEqual(setComponent(['3 um', '5 mm'], 0, '4', 2, 'm'), ['4 um', '5 mm']);
	assert.deepEqual(vectorFromText('0, 0, 1', 'm'), { value: [0, 0, 1], unit: 'm' });
	assert.deepEqual(vectorFromText('0, 2*a', 'm'), ['0 m', '2*a']);
	assert.deepEqual(vectorFromText('1, 2', '1'), [1, 2]);
	const pts = { dim: 'm', point: true, n: 2 };
	assert.deepEqual(structureFromText('[1 mm, 2 mm]', true, pts), [['1 mm', '2 mm']], 'one point without the outer brackets');
	assert.deepEqual(structureFromText('1, 2 mm', true, pts), [['1 mm', '2 mm']]);
	assert.deepEqual(structureFromText('[0, 0], [1 mm, 0], [1 mm, w]', true, pts), [['0 mm', '0 mm'], ['1 mm', '0 mm'], ['1 mm', 'w']]);
	assert.deepEqual(structureFromText('[[1 mm, 2 mm]]', true, pts), [['1 mm', '2 mm']]);
	assert.deepEqual(structureFromText('[1 mm, 2 um, 3]', true, { dim: 'm', point: false, n: 2 }), ['1 mm', '2 um', 3], 'two units: the check asks');
	assert.deepEqual(structureFromText('1, 2', true, { dim: 'Hz', point: false, n: 2 }), ['1 Hz', '2 Hz']);
});

test('a word that names no part gets the parts that fit', () => {
	const parts = ['dom:wall', 'bnd:wall.left', 'bnd:wall.right', 'bnd:hole.edge', 'bnd:cut#1', 'bnd:cut#2', 'pnt:wall.p0'];
	assert.deepEqual(fitting('wall', parts, ['bnd']), ['bnd:wall.left', 'bnd:wall.right']);
	assert.deepEqual(fitting('bnd:wall', parts, ['bnd']), ['bnd:wall.left', 'bnd:wall.right']);
	assert.deepEqual(fitting('edge', parts, ['bnd']), ['bnd:hole.edge']);
	assert.deepEqual(fitting('xyz', parts, ['bnd']), []);
	assert.equal(fitting('bnd:wall.left', parts, ['bnd']), null);
	assert.equal(fitting('bnd:cut', parts, ['bnd']), null, 'the whole of a side that was cut');
	assert.deepEqual(wordsOf('wall.left, hole wall', parts, ['bnd']), ['bnd:wall.left', 'hole', 'wall']);
	assert.deepEqual(wordsOf('wall', parts, ['dom']), ['dom:wall']);
});

test('fields that hold other entries list them: earlier shapes, physics', () => {
	const reg = { get: (_k: string, t: string) => (t === 'difference' ? { refs: ['base', 'tools'] } : undefined) } as never;
	const d = { geometry: { features: [{ id: 'a', type: 'rect' }, { id: 'b', type: 'circle' }, { id: 'c', type: 'difference' }, { id: 'd', type: 'rect' }] }, physics: [{ id: 'h', type: 'heat' }] };
	assert.deepEqual(nameChoices(d, reg, '/geometry/features/2/settings/tools')!.map((x) => x.id), ['a', 'b']);
	assert.equal(nameChoices(d, reg, '/geometry/features/2/settings/keepTools'), null);
	assert.deepEqual(nameChoices(d, reg, '/studies/0/physics')!.map((x) => x.id), ['h']);
});

test('a plot or an evaluation takes the solution by itself', () => {
	const data = { geometry: { dim: 2 }, physics: [{ id: 'ht', type: 'heat' }], studies: [{ id: 's', type: 'stationary', physics: ['ht'] }] };
	const names = { heat: { fields: ['T'], scalars: [] } };
	const e = addMenu({ data, names }, 'plots').find((x) => x.type === 'plot2d')!, a = addPatch({ data, names }, e)!;
	assert.equal(e.disabled, undefined);
	const got = applyPatch(data, a.patch).doc as { results: { datasets: Array<{ id: string }>; plots: Array<{ data: string }> } };
	assert.deepEqual(got.results.datasets, [{ id: 'sol1', type: 'solution', data: 's' }]);
	assert.equal(got.results.plots[0]!.data, 'sol1');
	assert.equal(a.pointer, '/results/plots/0');
	const g = addPatch({ data: got, names }, addMenu({ data: got, names }, 'evaluations')[0]!)!;
	assert.equal((applyPatch(got, g.patch).doc as typeof got).results.datasets.length, 1, 'taken, not made twice');
	const sol = addPatch({ data, names }, addMenu({ data, names }, 'datasets').find((x) => x.type === 'solution')!)!;
	assert.equal((applyPatch(data, sol.patch).doc as typeof got).results.datasets.length, 1);
	assert.match(addMenu({ data: { ...data, studies: [] }, names }, 'plots').find((x) => x.type === 'plot2d')!.disabled!, /study/);
});

test('what is typed over a formula with a unit means what it says', () => {
	const scope = resolveParams({ w: { value: 2, unit: 'um' }, n: 3 } as never).scope as never, prev = { expr: 'n*4', unit: 'um' };
	const si = (v: unknown) => { const r = resolveQuantity(v, scope) as { si: number; dim: number[] }; return [Number(r.si.toPrecision(12)), units.formatUnit(r.dim as never)]; };
	// as in the form: whether the formula has a dimension of its own
	const own = (t: string) => { try { return !['', '1'].includes(String(si(t)[1])); } catch { return false; } }, put = (t: string, was = prev) => formulaFromText(t, was, own);
	for (const [t, m] of [['5 um', 5e-6], ['5 mm', 5e-3], ['0.3 nm', 3e-10], ['-2 cm', -0.02], ['1e-3 m', 1e-3], ['7', 7e-6], ['n*2', 6e-6], ['2*w', 4e-6], ['w + 1 um', 3e-6], ['w', 2e-6]] as const) assert.deepEqual(si(put(t)), [m, 'm'], t);
	assert.deepEqual(put('7'), { value: 7, unit: 'um' });
	assert.deepEqual(put('n*2'), { expr: 'n*2', unit: 'um' });
	assert.deepEqual(si(put('300 K', { expr: 'n*100', unit: 'degC' })), [300, 'K']);
	assert.deepEqual(si(put('25 degC', { expr: 'n*100', unit: 'K' })), [298.15, 'K']);
	assert.equal(put(' '), undefined);
});

test('a typed word stays with its entry when the list changes, and goes away with it for good', () => {
	type L = Array<{ id: string; select: string[] }>;
	const of = (bcs: L) => ({ physics: [{ id: 's', bcs }] }), e = (id: string) => ({ id, select: ['bnd:a.left'] }), at = (i: number) => `/physics/0/bcs/${i}/select`;
	const all = of([e('sym_x'), e('sym_y'), e('load')]), typed = new Map([[at(1), ['nonsense']]]), tracks = new Map([[at(1), track(all, at(1))]]);
	const above = movedWords(of([e('sym_y'), e('load')]), typed, tracks);
	assert.deepEqual([...above.typed], [[at(0), ['nonsense']]]);
	assert.deepEqual([...movedWords(all, above.typed, above.tracks).typed], [[at(1), ['nonsense']]], 'Undo');
	const gone = movedWords(of([e('sym_x'), e('load')]), typed, tracks);
	assert.equal(gone.typed.size, 0);
	assert.equal(movedWords(all, gone.typed, gone.tracks).typed.size, 0, 'Undo brings the entry without the word');
	assert.deepEqual([...movedWords(of([e('sym_x'), e('renamed'), e('load')]), typed, tracks).typed], [[at(1), ['nonsense']]]);
	assert.equal(movedWords(all, typed, tracks).changed, false);
});

test('a physics is called in a field as in the tree', () => {
	const data = { physics: [{ id: 'ht', type: 'heat' }, { id: 'solid', type: 'elastic' }] }, L = nameChoices(data, { get: () => undefined } as never, '/couplings/0/from')!;
	assert.deepEqual(L.map((x) => x.id), ['ht', 'solid']);
	assert.ok(L.every((x) => !/heat|elastic/.test(x.label)), JSON.stringify(L));
});
