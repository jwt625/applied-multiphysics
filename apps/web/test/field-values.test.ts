// SPDX-License-Identifier: GPL-3.0-or-later
// Text typed in the settings form (ui/field-values.ts) and what follows a change of dataset (results/follow-dataset.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quantityFromText, setComponent, structureFromText, vectorBoxes, vectorFromText } from '../src/lib/ui/field-values.ts';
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
