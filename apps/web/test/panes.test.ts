// SPDX-License-Identifier: GPL-3.0-or-later
// Panels that start hidden in a narrow window: a stored choice of the visitor wins, a new size alone is no choice.
// The behaviour in the browser is checked by scripts/e2e-smoke.ts (panels).
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map<string, string>();
const g = globalThis as unknown as Record<string, unknown>;
g.$state = (x: unknown) => x;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
const { Panes, panelWidth } = await import('../src/lib/ui/panes.svelte.ts');
const { Folds } = await import('../src/lib/ui/folds.svelte.ts');
const make = () => new Panes('t', { tree: 220, settings: 340 }, { tree: 100, settings: 200 });
beforeEach(() => store.clear());

test('a first visit uses the start state of the window', () => {
	const wide = make(), narrow = make();
	wide.restore();
	narrow.restore(['settings']);
	assert.deepEqual([wide.shut.settings, narrow.shut.settings, narrow.shut.tree], [false, true, false]);
});

test('the saved choice wins in both directions', () => {
	const a = make();
	a.restore(['settings']);
	a.toggle('settings');
	const b = make();
	b.restore(['settings']);
	assert.equal(b.shut.settings, false);
	b.toggle('settings');
	const c = make();
	c.restore();
	assert.equal(c.shut.settings, true);
});

test('a new size of another panel is no choice', () => {
	const a = make();
	a.restore(['settings']);
	a.set('tree', 300);
	a.save();
	const b = make(), c = make();
	b.restore();
	c.restore(['settings']);
	assert.deepEqual([b.size.tree, b.shut.settings, c.shut.settings], [300, false, true]);
});

test('the materials list of a returning visitor keeps the width and state of the earlier version, once', async () => {
	const { side } = await import('../src/lib/atlas/side.svelte.ts');
	store.set('amp.materials.tree', JSON.stringify({ open: false, width: 310 }));
	side.panes.restore();
	assert.deepEqual([side.panes.size.tree, side.panes.shut.tree], [310, true]);
	side.panes.toggle('tree');
	side.panes.restore();
	assert.deepEqual([side.panes.size.tree, side.panes.shut.tree], [310, false]);
});

test('entries stored before the list of opened panels existed', () => {
	store.set('t', JSON.stringify({ tree: 250, settings: 340, shut: ['tree'] }));
	const a = make();
	a.restore(['settings']);
	assert.deepEqual([a.size.tree, a.shut.tree, a.shut.settings], [250, true, true]);
});

test('folded sections are kept; under a filter every section is open and a fold lasts until the filter changes', () => {
	const a = new Folds('f');
	a.restore();
	assert.equal(a.is('heat'), false);
	a.set('heat', true);
	a.set('rf', true);
	a.set('rf', false);
	assert.deepEqual([a.is('heat'), a.is('rf'), a.is('heat', true)], [true, false, false]);
	a.set('rf', true, true);
	assert.deepEqual([a.is('rf', true), a.is('rf')], [true, false]);
	a.calm();
	assert.deepEqual([a.is('rf', true), a.is('heat')], [false, true]);
	const b = new Folds('f');
	b.restore();
	assert.deepEqual([b.is('heat'), b.is('rf')], [true, false]);
	store.set('f', '{"x":1}');
	new Folds('f').restore();
});

test('the panel at the left edge keeps the wanted width and gives way to the room there is', () => {
	const side = { over: false, max: 460, panes: new Panes<'tree'>('w', { tree: 280 }, { tree: 160 }) };
	assert.deepEqual([600, 200, 50].map((r) => panelWidth(side, r)), [280, 200, 160]);
	side.panes.set('tree', 900);
	assert.equal(panelWidth(side, 1000), 460);
});
