// SPDX-License-Identifier: GPL-3.0-or-later
// Settings panel: which fields fold (schema/fold.ts), and which library values a material shows as in use.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, specJsonSchema } from '@amp/spec';
import { physicsRegistry, prepareRun } from '@amp/physics';
import { defaultLibrary } from '@amp/materials/node';
import { meshFromSpec } from '@amp/mesh/spec';
import { SchemaWalker, type JS } from '../src/lib/schema/form.ts';
import { findField, groupFields, inView, pointersInView, sameValue, type FoldView } from '../src/lib/schema/fold.ts';
import { propsInUse } from '../src/lib/engine/props-in-use.ts';
import { getAt } from '../src/lib/state/diff.ts';

type O = Record<string, any>;
const model = (id: string): O => { const d = parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')) as O; return (d.data ?? d) as O; };
const real = new SchemaWalker(specJsonSchema(physicsRegistry()) as JS);
/** keys in view and folded of a node, `skip` as in the model tree */
function split(data: O, pointer: string, v: Partial<FoldView> = {}, skip: string[] = [], w = real, depth = 0) {
	const fs = w.fields(data, pointer, getAt(data, pointer) ?? {}, new Set(skip)), seen = fs.filter((f) => inView(w, data, f, depth, { issues: [], ...v }));
	return { shown: seen.map((f) => f.key), folded: fs.filter((f) => !seen.includes(f)).map((f) => f.key), fs };
}

const q = { 'x-amp-quantity': 'm', anyOf: [{ type: 'string' }, { type: 'object' }] };
const small = new SchemaWalker({
	type: 'object', required: ['must'], properties: {
		must: { type: 'string' }, len: { ...q, default: '5 mm' }, plain: { type: 'number' }, on: { type: 'boolean', default: false },
		outer: { type: 'object', properties: { inner: { type: 'object', properties: { a: { type: 'number', default: 1 }, b: { type: 'number' } } }, c: { type: 'string' } } },
		kind: { oneOf: [{ type: 'object', required: ['type'], properties: { type: { const: 'x' }, p: { type: 'number' }, r: { type: 'number' } } }, { type: 'object', required: ['type'], properties: { type: { const: 'y' }, s: { type: 'number' } } }] },
	},
});

test('a value equal to the schema default folds, in any unit; an expression over parameters never equals a number', () => {
	assert.ok(sameValue('5 mm', { value: 0.005, unit: 'm' }) && sameValue(['1 mm', 2], [{ value: 1e-3, unit: 'm' }, 2]) && sameValue({ a: 1 }, { a: 1 }));
	assert.ok(!sameValue('5 mm', '5 K') && !sameValue('5 mm', '6 mm') && !sameValue('w', '5 mm') && !sameValue(false, 0) && !sameValue({ a: 1 }, { a: 1, b: 2 }) && !sameValue('N/A', '5 mm') && !sameValue(undefined, 0));
	const shown = (d: O) => split(d, '', {}, [], small).shown;
	assert.deepEqual(shown({}), ['must'], 'an empty required field stays in view');
	assert.deepEqual(shown({ len: { value: 5000, unit: 'um' }, on: false }), ['must']);
	assert.deepEqual(shown({ len: '6 mm', on: true, plain: 0 }), ['must', 'len', 'plain', 'on']);
});

test('nested groups, unions, issues and fields kept in view', () => {
	const shown = (d: O, v?: Partial<FoldView>) => split(d, '', v, [], small).shown;
	assert.deepEqual(shown({ outer: {} }), ['must']);
	assert.deepEqual(shown({ outer: { inner: { a: 1 } } }), ['must'], 'only defaults inside');
	assert.deepEqual(shown({ outer: { inner: { b: 2 } } }), ['must', 'outer']);
	const o = split({ outer: { inner: { b: 2 } } }, '/outer', {}, [], small, 1);
	assert.deepEqual([o.shown, o.folded], [['inner'], ['c']]);
	const u = split({ kind: { type: 'x', p: 1 } }, '/kind', {}, [], small, 1);
	assert.deepEqual([u.shown, u.folded], [['type', 'p'], ['r']], 'only the fields of the chosen branch');
	assert.deepEqual(shown({}, { issues: ['/outer/inner/b'] }), ['must', 'outer']);
	assert.deepEqual(shown({}, { issues: ['/lenient', ''] }), ['must'], 'an issue of the node or of a like-named field opens nothing');
	assert.deepEqual(shown({}, { kept: new Set(['/plain', '/outer/c']) }), ['must', 'plain', 'outer']);
	// cleared: what was in view before stays
	const before = { plain: 3 }, kept = new Set(pointersInView(small, before, small.fields(before, '', before), { issues: [] }));
	assert.deepEqual(shown({}, { kept }), ['must', 'plain']);
	assert.equal(findField(small, {}, small.fields({}, '', {}), 'b'), '/outer/inner/b');
});

test('nodes of real models: material, physics, condition, study, plot item', () => {
	const egg = model('egg-in-changing-water');
	const white = split(egg, '/materials/0');
	assert.deepEqual(white.shown, ['id', 'ref', 'T', 'select']);
	assert.ok(white.folded.includes('override'));
	const over = groupFields(real, egg, white.fs.find((f) => f.key === 'override')!);
	assert.ok(over.length > 20 && over.every((f) => !inView(real, egg, f, 1, { issues: [] })));
	const wave = model('si-grating-coupler-2d');
	const ph = split(wave, '/physics/0', {}, ['bcs']);
	assert.ok(['id', 'type', 'select'].every((k) => ph.shown.includes(k)));
	const set = split(wave, '/physics/0/settings', {}, [], real, 1);
	assert.deepEqual(set.shown, set.fs.filter((f) => f.required || f.value !== undefined).map((f) => f.key));
	for (const [d, p, skip] of [[egg, '/physics/0/bcs/0/settings', []], [egg, '/studies/0/settings', []], [egg, '/results/plots/0/items/0', []], [egg, '/results/plots/0', ['items']], [egg, '/mesh/size', []], [egg, '/geometry/features/0', []]] as Array<[O, string, string[]]>) {
		const r = split(d, p, {}, skip), here = getAt(d, p) as O;
		assert.deepEqual(r.shown, r.fs.filter((f) => f.required || here[f.key] !== undefined).map((f) => f.key), p);
		assert.ok(r.shown.length, p);
	}
	assert.ok(split(egg, '/results/plots/0/items/0').folded.length > 0);
});

test('library values in use are the ones the engine asks for', async () => {
	const lib = defaultLibrary(), file = (id: string) => lib.get(id);
	const of = async (d: O, i: number) => {
		const u = (await propsInUse({ prepareRun } as never, d, d.materials[i], meshFromSpec(d, { order: 1 }) as never, file))!, have = Object.keys((file(d.materials[i].ref) as O).properties);
		return { library: have.filter((p) => u.has(p)).sort(), over: Object.keys(d.materials[i].override ?? {}).filter((p) => u.has(p)).sort() };
	};
	const egg = model('egg-in-changing-water');
	for (const i of [0, 1]) assert.deepEqual((await of(egg, i)).library, ['cp', 'k', 'rho']);
	const fbar = model('ln-fbar-2d'), LN = fbar.materials.findIndex((m: O) => m.ref);
	assert.deepEqual((await of(fbar, LN)).library, ['C', 'e_piezo', 'eps_r', 'rho'], 'a coupling asks for its tensors');
	// two physics on different domains: silicon carries the field only, no light
	const mzm = model('nitride-loaded-ln-mzm'), at = (id: string) => mzm.materials.findIndex((m: O) => m.id === id);
	assert.deepEqual((await of(mzm, at('Si'))).library, ['eps_r']);
	assert.deepEqual(await of(mzm, at('Buffer')), { library: ['eps_r', 'n'], over: ['eps_r'] });
	assert.equal(await propsInUse({ prepareRun } as never, egg, egg.materials[0], null, file), null, 'no mesh: not known');
	assert.equal(await propsInUse({ prepareRun: async () => { throw new Error('refused'); } } as never, egg, egg.materials[0], meshFromSpec(egg, { order: 1 }) as never, file), null);
});
