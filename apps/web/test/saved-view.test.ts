// SPDX-License-Identifier: GPL-3.0-or-later
// The view that is saved with a picture (workbench/SavedView.svelte, gfx/view-ops.ts): which rows of the tree have one,
// its fields, and its values written, taken away and brought back. And the table of a moved level of an extrusion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { createOpLog, parseYaml, specJsonSchema, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { find, pictureAt, savedView, tidy, viewPatch, type Entities } from '../src/lib/gfx/view-ops.ts';
import { nested, without } from '../src/lib/schema/nested.ts';
import { SchemaWalker } from '../src/lib/schema/form.ts';
import { nodeEntries } from '../src/lib/state/tool-entries.ts';
import { buildTree, findNode } from '../src/lib/state/tree.ts';
import { nameChoices } from '../src/lib/ui/names.ts';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { tableOf, typeCell } = await import('../src/lib/ui/table.ts');
const { pictureMesh } = await import('../src/lib/engine/picture.ts'), { Scene } = await import('../src/lib/post/scene.ts'), { entities2d } = await import('../src/lib/post/entities.ts');
const reg = physicsRegistry(), w = new SchemaWalker(specJsonSchema(reg) as Record<string, unknown>);
const sims = new URL('../../../sims/', import.meta.url), file = (f: string) => readFileSync(new URL(`${f}.yaml`, sims), 'utf8');

test('geometry, mesh and every 2D or 3D plot have a saved view, and its tool in their menu', () => {
	const d = parseYaml(file('bow-tie-antenna')).data as any, tree = buildTree(d, []);
	const rows = ['/geometry', '/mesh', ...d.results.plots.map((_: unknown, i: number) => `/results/plots/${i}`)];
	for (const r of rows) {
		const flat = /^\/results/.test(r) && d.results.plots[Number(r.split('/')[3])].type === 'plot1d', at = pictureAt(d, r);
		assert.equal(at === null, flat, r);
		const asked: string[] = [], tools = nodeEntries(findNode(tree, r)!, { data: d }, reg, (t, row) => { asked.push(`${t} ${row}`); return ''; }).filter((e) => 'tool' in e && e.tool === 'save-view');
		assert.equal(tools.length, flat ? 0 : 1, r);
		if (!flat) assert.ok(asked.includes(`save-view ${r}`), 'the reason is asked for this row');
	}
	assert.equal(pictureAt(d, '/materials'), null);
	assert.equal(pictureAt(d, '/results/plots/999'), null);
});

test('every saved view of the models: each value has an editor, and taken apart and put together it is the same', () => {
	let n = 0;
	for (const f of readdirSync(sims).filter((x) => x.endsWith('.yaml'))) {
		const d = parseYaml(file(f.slice(0, -5))).data as any;
		for (const row of ['/geometry', '/mesh', ...(d.results?.plots ?? []).map((_: unknown, i: number) => `/results/plots/${i}`)]) {
			const p = pictureAt(d, row), v = p && (savedView(d, p.picture) as any);
			if (!p || !v) continue;
			n++;
			for (const x of w.fields(d, p.at, v)) for (const y of x.widget.kind === 'object' ? w.fieldsOf(x.schema, x.pointer, x.value) : [x]) assert.notEqual(y.widget.kind, 'snippet', y.pointer);
			let made: any = {};
			for (const k of Object.keys(v)) if (k === 'camera') for (const c of Object.keys(v.camera)) made = nested(made, `/camera/${c}`, v.camera[c]); else made[k] = v[k];
			assert.deepEqual(tidy(made), tidy(v));
		}
	}
	assert.ok(n > 50, String(n));
});

test('saved, changed and removed: one operation each, the block goes with its last view, and Undo restores the text', async () => {
	const text = file('kirsch-plate'), log = await createOpLog(text, { registry: reg }), p = pictureAt(log.data, '/geometry')!.picture;
	assert.equal(savedView(log.data, p), null);
	const set = async (v: any) => { await log.apply(viewPatch(log.data, p, v) as never, { actor: 'user', reason: 'view' }); assert.ok(validateSpec(log.data, reg).ok); };
	await set({ camera: { zoom: 2, at: [0.5, 0.25] }, hide: ['dom:plate'] });
	const now = savedView(log.data, p)!;
	assert.equal(tidy(without(tidy(without(now, '/camera/zoom') as never)!, '/camera/at') as never)?.camera, undefined, 'the camera goes with its last value');
	await set(null);
	assert.ok(!('views' in (log.data as object)));
	await log.undo({ actor: 'user' });
	assert.deepEqual(savedView(log.data, p), now);
	await log.undo({ actor: 'user' });
	assert.equal(log.text, text);
});

test('a moved level of an extrusion: two columns with their own names, and the levels by the layers around them', () => {
	const d = parseYaml(file('car-radar-echo')).data as any, i = d.geometry.features.findIndex((f: any) => f.settings?.map), at = `/geometry/features/${i}/settings/map/0`, v = d.geometry.features[i].settings.map[0];
	const f = w.fields(d, at, v).find((x) => x.key === 'z')!, t = tableOf(f, { dim: 3, names: ['x', 'y', 'z'] })!;
	assert.deepEqual(t.columns.map((c) => c.head), ['drawn x', 'rise']);
	let rows: unknown[] = [];
	for (const [r, x] of v.z.entries()) for (const [c, col] of t.columns.entries()) rows = typeCell(t, r, c, col.read(x))(rows)!.rows;
	assert.deepEqual(rows, v.z);
	const names = nameChoices(d, reg, `${at}/at`)!, layers = d.geometry.features[i].settings.layers;
	assert.equal(names.length, layers.length + 1);
	assert.ok(names.some((x) => x.id === v.at));
	const s = parseYaml(file('ln-ridge-on-sapphire-sound')).data as any, j = s.geometry.features.findIndex((x: any) => x.settings?.layers?.some((L: any) => L.slopes)), k = s.geometry.features[j].settings.layers.findIndex((L: any) => L.slopes);
	assert.deepEqual(nameChoices(s, reg, `/geometry/features/${j}/settings/layers/${k}/slopes/0/of`)!.map((x) => x.id), s.geometry.features[j].settings.layers[k].sketch);
});

test('saved views of all models name only parts that the model has', () => {
	const wrong: string[] = []; let n = 0;
	for (const f of readdirSync(sims).filter((x) => x.endsWith('.yaml'))) {
		const d = parseYaml(file(f.slice(0, -5))).data as any;
		const views = [['geometry', d.views?.geometry], ['mesh', d.views?.mesh], ...(d.results?.plots ?? []).map((p: any) => [p.id, p.view])] as Array<[string, any]>;
		const named = views.map(([at, v]) => ({ at, ids: [...(v?.hide ?? []), ...(v?.show ?? []), ...(v?.highlight ?? []), ...(v?.elements?.of ?? [])] as string[] })).filter((v) => v.ids.length);
		if (!named.length) continue;
		// the parts of the picture of the geometry, which has the same names as the mesh and is made faster
		const M = pictureMesh(d).mesh, L = M.dim === 3 ? new Scene(M).lines() : { ...entities2d(M), edges: [] };
		const E = { dim: M.dim, dom: M.entities.domains, bnd: M.entities.boundaries, edg: L.edges, pnt: L.points, bodiesOf: L.bodies } as Entities;
		for (const v of named) { n += v.ids.length; for (const id of find(E, v.ids).unknown) wrong.push(`${f.slice(0, -5)}, view of ${v.at}: ${id}`); }
	}
	assert.ok(n > 50, String(n));
	assert.deepEqual(wrong, []);
});
