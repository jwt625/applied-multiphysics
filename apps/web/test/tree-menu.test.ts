// SPDX-License-Identifier: GPL-3.0-or-later
// The menu of the model tree (state/node-actions.ts), the copied YAML and the list of the Play views (DevLog-088).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readdirSync } from 'node:fs';
import { parseYaml } from '@amp/spec';

const sims = readdirSync(new URL('../../../sims/', import.meta.url)).map((n) => `../../../../sims/${n}`);
registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)),
	// the list of model files is filled in by the bundler
	load: (u, c, next) => { const m = next(u, c); return u.endsWith('/src/lib/sims.ts') ? { ...m, source: String(m.source).replace(/import\.meta\.glob(?:<string>)?\([^)]*\)/, JSON.stringify(Object.fromEntries(sims.map((n) => [n, ''])))) } : m; } });
const { nodeActions, nodeYaml, siblingsOf } = await import('../src/lib/state/node-actions.ts');
const { buildTree, findNode } = await import('../src/lib/state/tree.ts');

const text = `id: t
geometry:
  dim: 2
  features:
    - id: a # the plate
      type: rect
      settings:
        size: [1, 2]
    - {id: b, type: circle}
params: {w: 2}
couplings: [{id: c, type: joule-heating, from: a, to: b}]
mesh: {size: {hmax: 1}, refine: [{h: 1}, {h: 2}]}
studies: [{id: s, type: stationary}]
results:
  plots:
    - {id: p1, type: plot2d, items: [{id: s1, type: surface}]}
    - {id: p2, type: plot1d, items: []}
`;
const data = parseYaml(text).data, tree = buildTree(data, []);
const acts = (p: string) => nodeActions(findNode(tree, p)!, siblingsOf(data, p));
const free = (p: string) => acts(p).filter((a) => !a.no).map((a) => a.id).join(' ');

test('one order on every row; what does not apply says why in a few words', () => {
	const order = 'show rename duplicate repeat toggle up down yaml delete';
	for (const p of ['/geometry', '/geometry/features/0', '/params', '/params/w', '/couplings/0', '/mesh/size', '/mesh/refine/0', '/studies/0', '/results/plots', '/results/plots/0', '/results/plots/0/items/0']) {
		assert.equal(acts(p).map((a) => a.id).join(' '), order, p);
		for (const a of acts(p)) assert.ok(a.no.split(' ').length <= 6 && a.name.split(' ').length <= 3, `${p} ${a.id}: ${a.no}`);
	}
	assert.equal(free('/geometry'), 'yaml');
	assert.equal(free('/geometry/features/0'), 'rename duplicate repeat toggle down yaml delete');
	assert.equal(free('/params/w'), 'rename duplicate yaml delete');
	assert.equal(free('/couplings/0'), 'rename yaml delete');
	assert.equal(free('/mesh/size'), 'yaml delete');
	assert.equal(free('/mesh/refine/1'), 'duplicate up yaml delete');
	assert.equal(free('/studies/0'), 'rename duplicate yaml delete');
	assert.equal(free('/results/plots/0'), 'show rename duplicate toggle down yaml delete');
	assert.equal(free('/results/plots/1'), 'show rename duplicate toggle up yaml delete');
	assert.equal(free('/results/plots/0/items/0'), 'show rename duplicate toggle yaml delete');
});

test('a node is copied as it is written, at the left margin', () => {
	assert.equal(nodeYaml(text, '/geometry/features/0'), 'id: a # the plate\ntype: rect\nsettings:\n  size: [1, 2]\n');
	assert.equal(nodeYaml(text, '/geometry/features/1'), '{id: b, type: circle}\n');
	assert.deepEqual(parseYaml(nodeYaml(text, '/results')).data, (data as { results: unknown }).results);
	assert.equal(nodeYaml(text, ''), text);
	assert.equal(nodeYaml(text, '/materials'), '');
});

test('the Play dropdown lists every Play view once, by its title', async () => {
	const { PLAY_VIEWS } = await import('../src/lib/play/views.ts');
	const { HEROES } = await import('../src/lib/sims.ts');
	const { RT_KERNELS } = await import('../src/lib/play/rt-kernels.ts');
	assert.deepEqual(PLAY_VIEWS.map((v) => v.id), [...HEROES, ...RT_KERNELS]);
	for (const v of PLAY_VIEWS) assert.ok(v.title && v.title !== v.id, `${v.id}: no title`);
	assert.equal(new Set(PLAY_VIEWS.map((v) => v.title)).size, PLAY_VIEWS.length);
});
