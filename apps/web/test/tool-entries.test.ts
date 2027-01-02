// SPDX-License-Identifier: GPL-3.0-or-later
// Rule of the workbench (DevLog-098): whatever can be made in the model stands in the menu of the row where it appears.
// A new type, a new tool of the toolbar, or a new place that writes in the model fails here until it has its entry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DATASET_TYPES, EVAL_ITEM_TYPES, parseYaml, PLOT_GROUP_TYPES, PLOT_ITEM_TYPES } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { nodeEntries, TOOLS, type NodeEntry, type ToolId } from '../src/lib/state/tool-entries.ts';
import { ADD_PARENTS } from '../src/lib/state/edit-ops.ts';
import { buildTree, findNode } from '../src/lib/state/tree.ts';
import { nodeActions } from '../src/lib/state/node-actions.ts';

const reg = physicsRegistry();
const can = () => '';
const model = (dim: number, features = '[]') => parseYaml(`id: t
geometry: { dim: ${dim}, features: ${features} }
physics: [${reg.list('physics').map((r, i) => `{id: p${i}, type: ${r.type}}`).join(', ')}]
params: { w: 1 }
studies: [{ id: s, type: stationary, physics: [p0] }]
results:
  datasets: [{ id: d, type: solution, data: s }]
  evaluations: [{ id: e, data: d, items: [] }]
  plots: [{ id: a, type: plot1d, items: [] }, { id: b, type: plot2d, data: d, items: [] }, { id: c, type: plot3d, data: d, items: [] }]
`).data;
const menu = (data: unknown, at: string, no: (t: ToolId) => string = can) => { const n = findNode(buildTree(data, []), at); assert.ok(n, at); return nodeEntries(n, { data }, reg, no); };
const typesOf = (L: readonly NodeEntry[]) => new Set(L.map((e) => ('tool' in e ? (e.tool === 'sweep' ? 'parametric' : '') : e.type)));
const has = (L: readonly NodeEntry[], want: readonly string[], at: string) => { const t = typesOf(L); assert.deepEqual(want.filter((x) => !t.has(x)), [], `no entry at ${at}`); };

test('every type has an entry in the menu of its row', () => {
	const d = model(2), names = (kind: 'feature' | 'physics' | 'coupling' | 'study') => reg.list(kind).filter((r) => kind === 'feature' || !r.planned).map((r) => r.type);
	has(menu(d, '/geometry'), names('feature'), 'Geometry');
	has(menu(model(3), '/geometry'), names('feature'), 'Geometry in 3D');
	has(menu(d, '/materials'), ['material'], 'Materials');
	has(menu(d, '/params'), ['param'], 'Parameters');
	has(menu(d, '/physics'), names('physics'), 'Physics');
	reg.list('physics').forEach((r, i) => has(menu(d, `/physics/${i}`), reg.bcsFor(r.type).map((b) => b.type), r.type));
	has(menu(d, '/couplings'), reg.list('coupling').filter((r) => !r.planned && r.for?.length === 2).map((r) => r.type), 'Couplings');
	has(menu(d, '/mesh'), ['size', 'refine'], 'Mesh');
	has(menu(d, '/studies'), names('study'), 'Studies');
	// this model has none of the three blocks yet
	for (const [at, tool, label] of [['/provenance', 'source', 'Sources'], ['/assumptions', 'assumption', 'Assumptions'], ['/missing', 'open-point', 'Open points']] as const) {
		assert.deepEqual(menu(d, at).map((e) => ['tool' in e && e.tool, e.disabled]), [[tool, undefined]], at);
		const n = findNode(buildTree(d, []), at)!;
		assert.deepEqual([n.label, n.empty, n.addable], [label, true, true]);
	}
	has(menu(d, '/results/datasets'), DATASET_TYPES, 'Datasets');
	has(menu(d, '/results/evaluations'), ['group'], 'Evaluations');
	has(menu(d, '/results/evaluations/0'), EVAL_ITEM_TYPES, 'an evaluation group');
	has(menu(d, '/results/tables'), ['table'], 'Tables');
	has(menu(d, '/results/plots'), PLOT_GROUP_TYPES, 'Plots');
	PLOT_GROUP_TYPES.forEach((g, i) => has(menu(d, `/results/plots/${i}`), PLOT_ITEM_TYPES[g], g));
	assert.ok(menu(d, '/results/datasets/0').length > 0, 'a dataset offers what fits on it');
});

test('every tool stands in the menu of its row, and all of the results under Results', () => {
	const d = model(2), all = menu(d, '/results');
	for (const [id, t] of Object.entries(TOOLS)) {
		assert.ok(menu(d, t.at).some((e) => 'tool' in e && e.tool === id), `${id} at ${t.at}`);
		if (t.at.startsWith('/results/')) assert.ok(all.some((e) => 'tool' in e && e.tool === id), `${id} at Results`);
	}
	// the rows that show their entries: the folders, or a mark of the row
	for (const n of buildTree(d, []).flatMap((x) => [x, ...x.children, ...x.children.flatMap((c) => c.children)])) if (nodeEntries(n, { data: d }, reg, can).length) assert.ok(n.addable || (ADD_PARENTS as readonly string[]).includes(n.kind), `${n.pointer} has entries, but its menu does not show them`);
	assert.deepEqual(all.flatMap((e) => ('head' in e && e.head ? [e.head] : [])), ['Datasets', 'Evaluations', 'Tables', 'Plots']);
	const n = findNode(buildTree(model(2, '[{id: r, type: rect}]'), []), '/geometry/features/0')!;
	assert.equal(nodeActions(n, 1).find((a) => a.id === 'repeat')?.no, '', 'Repeat at a shape');
});

test('drawing comes first at Geometry, told apart from the shapes given by numbers', () => {
	const L = menu(model(2), '/geometry'), heads = (x: NodeEntry[]) => x.flatMap((e) => ('head' in e && e.head ? [e.head] : []));
	assert.deepEqual(L.slice(0, 3).map((e) => e.label), ['Outline', 'Rectangle', 'Circle']);
	assert.deepEqual(heads(L), ['Draw in the picture', 'By numbers', 'From elsewhere', 'From the picture']);
	assert.deepEqual(heads(menu(model(3), '/geometry')), ['Draw in the picture', 'Bodies, by numbers', 'Sketches for extrude or revolve, by numbers', 'From elsewhere', 'From the picture']);
	assert.ok(L.every((e) => !('tool' in e) || !e.disabled));
	assert.equal(new Set(L.map((e) => e.label)).size, L.length, 'the settings list the entries by name');
	const boxes = menu(model(3, '[{id: b1, type: box}]'), '/geometry').filter((e) => 'tool' in e && e.tool !== 'save-view');
	assert.ok(boxes.length === 4 && boxes.every((e) => /boxes and cylinders cannot be combined with sketches; delete b1/.test(e.disabled ?? '')), JSON.stringify(boxes));
	assert.equal(menu(model(2), '/results/plots', () => 'not computed').find((e) => 'tool' in e)?.disabled, 'not computed');
});

test('a button that makes something has its tool in the list', () => {
	const src = new URL('../src/lib/', import.meta.url), read = (f: string) => readFileSync(new URL(f, src), 'utf8');
	// buttons of the toolbar that end as an entry of the model
	const TOOL_OF: Record<string, ToolId> = { 'Draw an outline': 'draw-line', 'Draw a rectangle': 'draw-rect', 'Draw a circle': 'draw-circle', 'Repeat cells': 'array', Revolve: 'revolve', Mirror: 'mirror', 'Cut line': 'cut-line', 'Cut point': 'cut-point' };
	const bar = read('gfx/GfxToolbar.svelte');
	for (const g of ['Draw', 'Copies and full body', 'Add to the model']) {
		const part = bar.split(`<ToolGroup name="${g}"`)[1]!.split('</ToolGroup>')[0]!, names = [...part.matchAll(/<(?:Pop)?Tool\b[^>]*? name="([^"]+)"/g)].map((m) => m[1]!);
		assert.ok(names.length > 1, g);
		for (const n of names) assert.ok(TOOLS[TOOL_OF[n]!], `"${n}" of the toolbar has no entry in the menu of a row`);
	}
	// places that write in the model: how many there are in a file, and what they make. A new one: is it in a menu of the tree?
	const WRITES: Record<string, [number, string]> = {
		'workbench/Workbench.svelte': [7, 'entries of the menus, drawn and imported shapes, repeats, rows, renames'],
		'workbench/SweepEditor.svelte': [2, 'sweep'], 'workbench/Bottom.svelte': [1, 'pin-probes'], 'workbench/ParamTable.svelte': [1, 'origin of a parameter'], 'workbench/MaterialForm.svelte': [1, 'values of a material'],
		'gfx/Graphics.svelte': [6, 'cut-line, cut-point, save-plot, array, revolve, mirror'], 'gfx/Plot1D.svelte': [1, 'step of a plot'], 'measured/MeasuredTab.svelte': [1, 'values of a measured condition'],
		'own/store.svelte.ts': [3, 'title'], 'own/drafts.svelte.ts': [1, 'edits of a link or of before a reload'], 'play/Play.svelte': [3, 'values of the controls in Play']
	};
	const seen: Record<string, number> = {};
	for (const f of readdirSync(src, { recursive: true }) as string[]) if (/\.svelte(\.ts)?$/.test(f)) { const n = (read(f).match(/\bmodel\.(apply|edit)\(|\bapplyTreeOp\(/g) ?? []).length; if (n) seen[f] = n; }
	assert.deepEqual(seen, Object.fromEntries(Object.entries(WRITES).map(([f, [n]]) => [f, n])), 'a place that writes in the model is new or gone: give what it makes an entry in state/tool-entries.ts, then count it here');
});
