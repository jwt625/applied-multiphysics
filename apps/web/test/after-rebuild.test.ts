// SPDX-License-Identifier: GPL-3.0-or-later
// What still stood in the way after all example models had been built again from the empty page (DevLog-108).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyPatch, parseSpecText, validateSpec } from '@amp/spec';
import type { Mesh, Solution } from '@amp/spec/types';
import { physicsRegistry, studyReadiness } from '@amp/physics';
import { optionProblems } from '../src/lib/state/options.ts';
import { axesOf } from '../src/lib/state/crystal-axes.ts';
import { nodeActions } from '../src/lib/state/node-actions.ts';
import { buildTree, type TreeNode } from '../src/lib/state/tree.ts';
import { isUnfinished } from '../src/lib/state/open-items.ts';
import { setNumber } from '../src/lib/ui/field-values.ts';
import { addMenu, addPatch, type PlotCtx } from '../src/lib/results/plot-ops.ts';

type D = Record<string, any>;
const reg = physicsRegistry(), ready = studyReadiness as never;
const load = (id: string) => structuredClone(parseSpecText(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), reg).data) as D;
const box = (dim: 2 | 3): Mesh => ({ dim, nodes: dim === 2 ? Float64Array.of(0, 0, 0.02, 0, 0, 0.03) : Float64Array.of(0, 0, 0, 0.02, 0, 0, 0, 0.03, 0, 0, 0, 0.04), facets: { type: dim === 2 ? 'line2' : 'tri3', conn: new Int32Array(0), boundary: new Int32Array(0) }, entities: { domains: [{ id: 'dom:a' }], boundaries: [{ id: 'bnd:a.top' }] } }) as unknown as Mesh;

test('a direction: the first number fills the others with 0, an emptied box stays empty, three empty boxes take it out', () => {
	let v = setNumber(undefined, 0, '1', 3);
	assert.deepEqual(v, [1, 0, 0]);
	v = setNumber([0, 0, 1], 2, '', 3); assert.deepEqual(v, [0, 0, '']);
	v = setNumber(v, 0, '', 3); assert.deepEqual(v, ['', 0, '']);
	v = setNumber(v, 1, ' ', 3); assert.equal(v, undefined);
	assert.deepEqual(setNumber(['', 0, 1], 0, '2', 3), [2, 0, 1]);
	assert.deepEqual(setNumber([0, 0, 1], 0, '1, 1, 0', 3), [1, 1, 0]);
});

test('an empty box of a direction is named as still to fill in, not read as 0', () => {
	const d = load('ln-silicon-bender'), i = d.physics.findIndex((p: D) => p.id === 'solid');
	d.physics[i].settings.crystals[0].y = [0, '', 1];
	const own = validateSpec(d, reg).issues.filter((x) => x.pointer.includes('/crystals/0/y'));
	assert.ok(own.length > 0 && own.every((x) => isUnfinished(x, d)), JSON.stringify(own));
	const si = d.materials.find((m: D) => m.id === 'Si');
	assert.equal(axesOf(d, si, () => true)!.words, 'as entered in the physics');
});

test('cut and propagation can be chosen one after the other', () => {
	const d = load('rutile-cpw-quarter-wave'), i = d.physics.findIndex((p: D) => p.settings?.crystals), at = `/physics/${i}/settings/crystals/0`, c = d.physics[i].settings.crystals[0], all = ['x', 'y', 'z', '-x', '-y', '-z'], st = d.studies[0].id;
	delete c.cut; delete c.propagation;
	assert.deepEqual([...optionProblems(d, reg, `${at}/cut`, undefined, all, st, ready)], []);
	assert.deepEqual([...optionProblems(d, reg, `${at}/propagation`, undefined, all, st, ready)], []);
	c.cut = 'x';
	assert.deepEqual([...optionProblems(d, reg, `${at}/propagation`, undefined, all, st, ready)], []);
});

test('cut and propagation along one axis, or a direction 0, 0, 0, have no axes and stop nothing', () => {
	const d = load('rutile-cpw-quarter-wave'), c = d.physics.find((p: D) => p.settings?.crystals).settings.crystals[0], m = d.materials.find((x: D) => x.id === c.material);
	for (const e of [{ cut: 'x', propagation: 'x' }, { cut: 'y', propagation: '-y' }, { x: [0, 0, 0], z: [0, 0, 1] }, { x: [1, 0, 0], y: [2, 0, 0] }, { x: [1, 0, 0], y: [0, '', 1] }]) {
		for (const k of ['cut', 'propagation', 'x', 'y', 'z']) delete c[k];
		Object.assign(c, e);
		assert.equal(axesOf(d, m)?.words, 'as entered in the physics', JSON.stringify(e));
	}
});

test('a cut plane goes through a turned section, in the menu of Datasets too', () => {
	const d = load('egg-in-changing-water');
	d.results.datasets = d.results.datasets.filter((x: D) => x.id === 'sol'); d.results.plots = []; d.results.evaluations = []; d.results.tables = [];
	const ctx = (): PlotCtx => ({ data: d, mesh: box(2), sol: null, study: null }) as PlotCtx, plane = () => addMenu(ctx(), 'datasets').find((e) => e.type === 'cutplane')!;
	assert.match(plane().disabled!, /Revolution/);
	d.results.datasets.push({ id: 'whole', type: 'revolve', data: 'sol', sweep: '360 deg', layers: 64 });
	const e = plane(); assert.equal(e.disabled, undefined);
	const next = applyPatch(d, addPatch(ctx(), e)!.patch).doc as D, made = next.results.datasets.at(-1);
	assert.equal(made.type, 'cutplane'); assert.equal(made.data, 'whole'); assert.deepEqual(made.normal, [0, 1, 0]); assert.equal(made.point.value.length, 3);
	assert.deepEqual(validateSpec(next, reg).issues.filter((x) => x.severity !== 'notice'), []);
});

test('a solved vibration mode holds the movement alone: plots and evaluations start with its size', () => {
	const d = load('steel-bar-rectangular'), st = d.studies.find((s: D) => s.id === 'bend_edge'), phys = st.physics[0], n = 4;
	const sol = { physics: phys, study: 'bend_edge', fields: [{ name: 'u', physics: phys, components: 3, space: 'H1P1', values: new Float64Array(3 * n), unit: 'm' }], scalars: {} } as unknown as Solution;
	d.results.plots = [{ id: 'p', type: 'plot3d', data: 'sol_bend_edge', items: [] }];
	const ctx: PlotCtx = { data: d, mesh: box(3), sol, study: 'bend_edge' } as PlotCtx, menu = addMenu(ctx, 'plots', 'p');
	for (const t of ['surface', 'slice', 'volume', 'isosurface', 'maxmin']) {
		const e = menu.find((x) => x.type === t)!;
		assert.equal(e.disabled, undefined, t);
		const patch = addPatch(ctx, e)!.patch, node = patch.at(-1) as { value: D };
		assert.equal(node.value.expr, `${phys}.u.norm`, t);
		// the model stays valid: no red mark on the new plot
		assert.deepEqual(validateSpec(applyPatch(d, patch).doc as D, reg).issues.filter((x) => x.severity !== 'notice'), [], t);
	}
	assert.equal(menu.find((x) => x.type === 'deformation')!.disabled, undefined);
});

test('an item of a plot that is switched off keeps its own switch', () => {
	const d = load('steel-bar-rectangular');
	d.results.plots[0].enabled = false; d.results.plots[0].items[1].enabled = false;
	const all: TreeNode[] = [], walk = (n: TreeNode) => { all.push(n); n.children?.forEach(walk); };
	buildTree(d, []).forEach(walk);
	const at = (p: string) => nodeActions(all.find((n) => n.pointer === p)!, 2).find((a) => a.id === 'toggle')!.name;
	assert.equal(at('/results/plots/0'), 'Enable');
	assert.equal(at('/results/plots/0/items/0'), 'Disable');
	assert.equal(at('/results/plots/0/items/1'), 'Enable');
	assert.equal(all.find((n) => n.pointer === '/results/plots/0/items/0')!.off, true, 'still struck through');
});
