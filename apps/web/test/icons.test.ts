// SPDX-License-Identifier: GPL-3.0-or-later
// Icon set (lib/icons): every name has a clean file, and every physics, dimension, study and coupling of a listed model
// has its entry; the coupling order of the catalog follows the sims files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const cat = await import('../src/lib/library/catalog.ts');
const T = await import('../src/lib/library/example-types.ts');
const I = await import('../src/lib/icons/map.ts');

const dir = new URL('../src/lib/icons/svg/', import.meta.url);
interface Spec { physics?: Array<{ id: string; type: string }>; couplings?: Array<{ type: string; from: string; to: string }>; studies?: Array<{ type: string }> }
const spec = (id: string) => parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')).data as Spec;

test('names and files are the same set, drawn in the text colour, without scripts or links', () => {
	assert.deepEqual(readdirSync(dir).map((f) => f.replace(/\.svg$/, '')).sort(), [...I.ICONS].sort());
	for (const n of I.ICONS) {
		const t = readFileSync(new URL(`${n}.svg`, dir), 'utf8');
		assert.match(t, /^<svg [^>]*viewBox="0 0 \d+ 16"[^>]*stroke="currentColor"/, n);
		assert.doesNotMatch(t, /<script|href|style=|url\(|#[0-9a-f]{3}/i, n);
	}
});

test('every listed model: physics with an icon, known study, coupling and dimension, a stated reference', () => {
	const bad: string[] = [];
	for (const e of cat.LISTED_ENTRIES) {
		const d = spec(e.id), typeOf = (x: string) => d.physics?.find((p) => p.id === x)?.type ?? x;
		for (const p of new Set([...e.physics, ...(d.physics ?? []).map((x) => x.type)])) if (!Object.hasOwn(I.PHYSICS, p)) bad.push(`${e.id}: no icon for ${p} (icons/map.ts)`);
		if (!I.DIMENSIONS[e.dimension]) bad.push(`${e.id}: dimension ${e.dimension}`);
		for (const s of d.studies ?? []) if (!I.STUDIES[s.type]) bad.push(`${e.id}: no words for study ${s.type}`);
		for (const c of d.couplings ?? []) if (!I.COUPLINGS[c.type]) bad.push(`${e.id}: no words for coupling ${c.type}`);
		const key = (c: { type: string; from: string; to: string }) => `${c.type}:${c.from}>${c.to}`;
		const want = new Set((d.couplings ?? []).map((c) => key({ type: c.type, from: typeOf(c.from), to: typeOf(c.to) }))), have = new Set((e.couplings ?? []).map(key));
		if ([...want].sort().join() !== [...have].sort().join()) bad.push(`${e.id}: couplings ${[...have]} differ from the sims file ${[...want]}`);
		if (e.measured === undefined && !e.types?.includes('none') && !T.REFERENCES[e.id]) bad.push(`${e.id}: no reference text (library/example-types.ts)`);
		if (/\b[A-Z]{2,4}-\d{2}|DevLog|sims\//.test([T.REFERENCES[e.id], T.EXAMPLE_NOTES[e.id]?.text].join(' '))) bad.push(`${e.id}: internal code in the reference text`);
	}
	assert.deepEqual(bad, []);
});

test('physics in coupling order; two-way arrows; uncoupled physics side by side; fallback', () => {
	const c = [{ type: 'thermo-optic', from: 'heat', to: 'em-modes' }, { type: 'joule-heating', from: 'currents', to: 'heat' }];
	const s = I.physicsSteps(['em-modes', 'heat', 'currents'], c);
	assert.deepEqual(s.map((x) => [x.type, x.link?.icon ?? null]), [['currents', null], ['heat', 'couple-to'], ['em-modes', 'couple-to']]);
	assert.equal(I.physicsSteps(['elastic', 'electrostatics'], [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }])[1]!.link?.icon, 'couple-both');
	assert.deepEqual(I.physicsSteps(['currents', 'electrostatics']).map((x) => x.link), [null, null]);
	assert.deepEqual(I.physicsInfo('plasma'), { icon: 'physics', short: 'Physics', full: 'plasma' });
	assert.equal(I.physicsInfo('constructor').icon, 'physics');
});

test('every option of the example filters has an icon, or shows its accuracy tag', async () => {
	const { FILTERS } = await import('../src/lib/library/filters.ts');
	for (const d of FILTERS) for (const o of d.options) assert.ok(o.icon ? I.ICONS.includes(o.icon) : d.key === 'result' && o.tag, `${d.key} ${o.id}`);
});

test('every section of the library has a small and a large icon of its own', () => {
	const big = new URL('../src/lib/icons/sections/', import.meta.url), files = readdirSync(big).map((f) => f.replace(/\.svg$/, ''));
	const ids = [...cat.CATEGORIES.map((c) => c.id), 'other'], names = ids.map((id) => I.sectionIcon(id));
	assert.deepEqual(ids.filter((id, i) => id !== 'other' && names[i] === 'physics'), [], 'sections without an icon (FILTER_ICONS.physics)');
	assert.equal(new Set(names).size, ids.length, `two sections alike: ${names}`);
	assert.deepEqual([...names].sort(), [...files].sort());
	const drawn = files.map((n) => readFileSync(new URL(`${n}.svg`, big), 'utf8'));
	assert.equal(new Set(drawn.map((t) => t.replace(/<title>.*?<\/title>/, ''))).size, files.length);
	for (const t of drawn) { assert.match(t, /^<svg [^>]*viewBox="0 0 36 36"[^>]*stroke="currentColor"/); assert.doesNotMatch(t, /<script|href|style=|url\(|#[0-9a-f]{3}/i); }
});

test('model tree: every type of the model format has its icon, or is named here as one without', async () => {
	const { physicsRegistry } = await import('@amp/physics');
	const { DATASET_TYPES, EVAL_ITEM_TYPES, PLOT_GROUP_TYPES, PLOT_ITEM_TYPES } = await import('@amp/spec');
	const reg = physicsRegistry(), types = (k: 'feature' | 'bc' | 'coupling' | 'study' | 'physics') => reg.list(k).filter((r) => !r.planned).map((r) => r.type);
	const groups: Record<keyof typeof I.TREE_TYPES, readonly string[]> = {
		feature: types('feature'), bc: types('bc'), coupling: types('coupling'), study: types('study'),
		dataset: DATASET_TYPES, evaluation: EVAL_ITEM_TYPES, plot: [...PLOT_GROUP_TYPES, ...Object.values(PLOT_ITEM_TYPES).flat()],
	};
	const without: string[] = [];
	for (const [g, list] of Object.entries(groups)) {
		assert.ok(list.length > 0, g);
		for (const t of new Set(list)) if (!Object.hasOwn(I.TREE_TYPES[g as keyof typeof groups], t)) without.push(`${g} ${t}`);
	}
	for (const t of types('physics')) if (!Object.hasOwn(I.PHYSICS, t)) without.push(`physics ${t}`);
	assert.deepEqual(without.sort(), ['bc external-field', 'bc normal-velocity', 'bc pmc', 'bc return-conductor', 'bc scattering', 'bc superconducting-film', 'dataset join', 'evaluation measure', 'plot arrow', 'plot height', 'plot streamline']);
	for (const n of [...Object.values(I.TREE_TYPES).flatMap((g) => Object.values(g).flat()), ...Object.values(I.TREE_HEADS), ...Object.values(I.TREE_OTHER)]) assert.ok(I.ICONS.includes(n), n);
});

test('model tree rows: headings, types, both physics of a coupling, fallback, none on material and mesh rows', async () => {
	const { buildTree } = await import('../src/lib/state/tree.ts');
	assert.deepEqual(I.treeIcons({ kind: 'coupling', sub: 'thermal-expansion' }), ['heat', 'couple-to', 'elastic']);
	assert.deepEqual(I.treeIcons({ kind: 'coupling', sub: 'other' }), ['couple-to']);
	assert.deepEqual(I.treeIcons({ kind: 'bc', sub: 'constructor' }), ['physics']);
	assert.deepEqual(I.treeIcons({ kind: 'result', section: 'evaluations', sub: 'point' }), ['cutpoint']);
	assert.deepEqual(I.treeIcons({ kind: 'result', section: 'tables', sub: 'table of ev1' }), ['table']);
	const bare = new Set(['model', 'param', 'material', 'meshsize', 'refine', 'provenance', 'assumptions', 'missing']);
	const walk = (ns: ReturnType<typeof buildTree>) => { for (const n of ns) { assert.equal(I.treeIcons(n).length === 0, bare.has(n.kind), `${n.kind} ${n.pointer}`); walk(n.children); } };
	for (const id of ['tsv-stress-3d', 'si-microheater-to', 'kirsch-plate']) walk(buildTree(spec(id), []));
});
