// SPDX-License-Identifier: GPL-3.0-or-later
// Settings panel: the tree of groups (schema/groups.ts), and which library values a material shows as in use.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, specJsonSchema } from '@amp/spec';
import { physicsRegistry, prepareRun } from '@amp/physics';
import { defaultLibrary } from '@amp/materials/node';
import { meshFromSpec } from '@amp/mesh/spec';
import { SchemaWalker, type JS } from '../src/lib/schema/form.ts';
import { fieldsOf, findField, formItems, groupsOf, issuesIn, pathTo, PROPERTY_GROUPS, sameValue, startsOpen, summary, type Item } from '../src/lib/schema/groups.ts';
import { buildTree, findNode } from '../src/lib/state/tree.ts';
import { propsInUse } from '../src/lib/engine/props-in-use.ts';
import { getAt } from '../src/lib/state/diff.ts';

type O = Record<string, any>;
const model = (id: string): O => { const d = parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')) as O; return (d.data ?? d) as O; };
const real = new SchemaWalker(specJsonSchema(physicsRegistry()) as JS);
/** the form in short: fields by key, groups as [title, ...] with + when they start open */
type Short = string | [string, ...Short[]];
const short = (items: Item[], issues: string[] = []): Short[] => items.map((i) => (i.field ? i.field.key : [`${startsOpen(i.group!, issues) ? '+' : '-'}${i.group!.title}`, ...short(i.group!.items, issues)]));
function form(data: O, pointer: string, w = real): Item[] {
	const n = pointer ? findNode(buildTree(data, []), pointer) : null;
	return formItems(w, data, pointer, w.fields(data, pointer, getAt(data, pointer) ?? {}, new Set(n?.childKeys ?? [])), n?.kind === 'material');
}

const q = { 'x-amp-quantity': 'm', anyOf: [{ type: 'string' }, { type: 'object' }] };
const small = new SchemaWalker({
	type: 'object', required: ['must'], properties: {
		must: { type: 'string' }, len: { ...q, default: '5 mm' }, plain: { type: 'number' }, on: { type: 'boolean', default: false },
		outer: { type: 'object', properties: { inner: { type: 'object', properties: { a: { type: 'number', default: 1 }, b: { type: 'number' } } }, c: { type: 'string' } } },
		kind: { oneOf: [{ type: 'object', required: ['type'], properties: { type: { const: 'x' }, p: { type: 'number' }, r: { type: 'number' } } }, { type: 'object', required: ['type'], properties: { type: { const: 'y' }, s: { type: 'number' } } }] },
	},
});

test('a value equals the schema default in any unit; an expression over parameters never equals a number', () => {
	assert.ok(sameValue('5 mm', { value: 0.005, unit: 'm' }) && sameValue(['1 mm', 2], [{ value: 1e-3, unit: 'm' }, 2]) && sameValue({ a: 1 }, { a: 1 }));
	assert.ok(!sameValue('5 mm', '5 K') && !sameValue('5 mm', '6 mm') && !sameValue('w', '5 mm') && !sameValue(false, 0) && !sameValue({ a: 1 }, { a: 1, b: 2 }) && !sameValue('N/A', '5 mm') && !sameValue(undefined, 0));
});

test('groups: loose optional fields, nested objects, unions, start state, summary, issues, way to a field', () => {
	const of = (d: O, issues?: string[]) => short(form(d, '', small), issues), options = (o: string) => [`${o}Options`, 'len', 'plain', 'on', 'kind'];
	assert.deepEqual(of({}), ['must', ['-Outer', ['-Inner', 'a', 'b'], 'c'], options('-')]);
	assert.deepEqual(of({ len: { value: 5000, unit: 'um' }, on: false }).at(-1), options('-'), 'only defaults: closed');
	assert.deepEqual(of({ outer: { inner: { b: 2 } } })[1], ['+Outer', ['+Inner', 'a', 'b'], 'c']);
	assert.deepEqual(of({ outer: { c: 'x' } })[1], ['+Outer', ['-Inner', 'a', 'b'], 'c']);
	assert.deepEqual(of({}, ['/outer/inner/b'])[1], ['+Outer', ['+Inner', 'a', 'b'], 'c']);
	assert.deepEqual(short(form({ kind: { type: 'x', p: 1 } }, '', small)).at(-2), ['+Kind', 'type', 'p', 'r'], 'the fields of the chosen branch');
	const items = form({ plain: 3, on: true, outer: { inner: { b: 1 } } }, '', small), g = Object.fromEntries(groupsOf(items).map((x) => [x.id, x]));
	assert.equal(summary(g.options!), 'plain = 3, on = on');
	assert.equal(summary(groupsOf(form({}, '', small))[0]!), 'empty');
	assert.equal(summary(groupsOf(form({}, '', small)).at(-1)!), 'not set: len, plain, on, kind');
	assert.equal(issuesIn(g.outer!, ['/outer/inner/b', '/plain', '/outerly']), 1);
	assert.deepEqual(pathTo(items, '/outer/inner/b'), ['outer', 'outer/inner']);
	assert.deepEqual([findField(items, 'b'), findField(items, 'must'), findField(items, 'none')], ['/outer/inner/b', '/must', null]);
});

test('every property that can be overridden stands in one kind, and every kind is used', () => {
	const props = real.fields({ materials: [{ override: {} }] }, '/materials/0/override', {}).map((f) => f.key), table = Object.values(PROPERTY_GROUPS).flat();
	assert.deepEqual([...table].sort(), [...props].sort());
});

test('nodes of real models', () => {
	const egg = model('egg-in-changing-water'), white = short(form(egg, '/materials/0'));
	assert.deepEqual(white.slice(0, 4), ['id', 'ref', 'select', ['+Options', 'label', 'alternative', 'T']]);
	const over = white[4] as Short[];
	assert.equal(over[0], '+Overrides', 'its kinds are named without a click');
	assert.deepEqual(over.slice(1).map((g) => g[0]), Object.keys(PROPERTY_GROUPS).map((k) => `-${k}`));
	assert.deepEqual(short(form(egg, '/mesh/size')), ['hmax', ['-Options', 'hmaxZ', 'hmin', 'grading', 'maxLayerAspect']]);
	assert.deepEqual(short(form(egg, '/results/plots/0/items/0')).filter((x) => typeof x === 'string'), ['id', 'type', 'expr']);
	// no field gets lost or doubled, on every node of some models
	for (const id of ['egg-in-changing-water', 'si-grating-coupler-2d', 'ln-fbar-2d', 'waveguide-heater-to', 'tsv-stress-3d']) {
		const d = model(id);
		const walk = (ns: ReturnType<typeof buildTree>): void => { for (const n of ns) {
			if (!['params', 'provenance', 'assumptions', 'missing'].includes(n.kind)) {
				const items = form(d, n.pointer), got = fieldsOf(items).map((f) => f.pointer), ids = groupsOf(items).map((g) => g.id);
				assert.equal(new Set(got).size, got.length, n.pointer);
				assert.equal(new Set(ids).size, ids.length, n.pointer);
				assert.ok(groupsOf(items).every((g) => g.items.length > 1 || g.items[0]!.group), n.pointer);
				const want = real.fields(d, n.pointer, getAt(d, n.pointer) ?? {}, new Set(n.childKeys ?? [])).map((f) => f.pointer);
				assert.ok(want.every((p) => got.some((x) => x === p || x.startsWith(`${p}/`))), n.pointer);
			}
			walk(n.children);
		} };
		walk(buildTree(d, []));
	}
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
