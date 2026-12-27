// SPDX-License-Identifier: GPL-3.0-or-later
// Menus with levels: the click rule (ui/fold.ts) and the tree of the examples (library/groups.ts). The clicks in the
// browser are checked by scripts/e2e-smoke.ts (menus).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { clickItem } = await import('../src/lib/ui/fold.ts');
const { exampleGroups } = await import('../src/lib/library/groups.ts');
const cat = await import('../src/lib/library/catalog.ts');
const F = await import('../src/lib/library/filters.ts');

test('name of an item with children: opens and goes there, folds, opens again; elsewhere it goes there and stays open', () => {
	assert.deepEqual(clickItem(false, false), { open: true, go: true });
	assert.deepEqual(clickItem(true, true), { open: false, go: false });
	assert.deepEqual(clickItem(false, true), { open: true, go: false });
	assert.deepEqual(clickItem(true, false), { open: true, go: true });
});

test('the tree holds the filtered cards: same examples, once each, counts of the sections, page order', () => {
	const lib = { entries: cat.LISTED_ENTRIES, uncatalogued: ['zz-no-entry'] }, labels = cat.CATEGORIES.map((c) => c.label);
	for (const [q, f] of [['', {}], ['acoustics', {}], ['heat', { dim: ['3d'] }], ['no such words', {}]] as const) {
		const filters = { ...F.noFilters(), ...f } as ReturnType<typeof F.noFilters>, groups = exampleGroups(lib, q, filters);
		const want = F.filterEntries(lib.entries, q, filters).map((e) => e.id).sort();
		assert.deepEqual(groups.filter((g) => g.id !== 'other').flatMap((g) => g.items.map((x) => x.id)).sort(), want, q);
		assert.ok(groups.every((g) => g.items.length > 0));
		const order = groups.filter((g) => g.id !== 'other').map((g) => labels.indexOf(g.label));
		assert.deepEqual(order, [...order].sort((a, b) => a - b));
	}
	assert.equal(exampleGroups(lib).at(-1)!.items[0]!.id, 'zz-no-entry');
	assert.ok(!exampleGroups(lib, '', { ...F.noFilters(), dim: ['3d'] } as ReturnType<typeof F.noFilters>).some((g) => g.id === 'other'));
});

test('cards and tree come from the same list, and section titles from the shared style', () => {
	const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
	const page = src('lib/landing/Landing.svelte');
	assert.match(page, /<ExampleTree \{groups\}/);
	assert.match(page, /#each groups as/);
	for (const f of ['lib/landing/Landing.svelte', 'lib/atlas/MaterialPage.svelte', 'lib/atlas/PropertySection.svelte', 'routes/materials/sources/+page@.svelte'])
		for (const m of src(f).matchAll(/<h2[^>]*>/g)) assert.match(m[0], /class="sect/, f);
	const css = src('app.css'), px = (v: string) => Number(new RegExp(`--${v}: (\\d+)px`).exec(css)?.[1]);
	assert.deepEqual([px('page-title'), px('section-title')], [22, 18]);
});
