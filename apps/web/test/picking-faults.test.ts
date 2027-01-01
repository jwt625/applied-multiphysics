// SPDX-License-Identifier: GPL-3.0-or-later
// Faults of picking and of the list of what is missing that a review of the change found (DevLog-089 s.9). The class
// that takes the clicks runs here as compiled runes, with a model that is edited in place of the session.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compileModule } from 'svelte/compiler';
import { applyPatch, parseSpecText, validateSpec } from '@amp/spec';
import { physicsRegistry, studyReadiness } from '@amp/physics';
import { treeOpPatch, type TreeOp } from '../src/lib/state/edit-ops.ts';
import { openItems } from '../src/lib/state/open-items.ts';
import { optionProblems } from '../src/lib/state/options.ts';
import { pictureMesh } from '../src/lib/engine/picture.ts';
import { find } from '../src/lib/gfx/view-ops.ts';

registerHooks({
	resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.(ts|js|mjs|json)$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)),
	load: (url, c, next) => (url.endsWith('.svelte.ts') ? { format: 'module', shortCircuit: true, source: compileModule(stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }), { filename: 'x.svelte.js', generate: 'client' }).js.code } : next(url, c))
});
const { Picking } = await import('../src/lib/workbench/picking.svelte.ts');

type D = Record<string, any>;
const reg = physicsRegistry(), ready = studyReadiness as never;
const load = (id: string): D => structuredClone(parseSpecText(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), reg).data) as D;
/** a model with its drawn geometry; edits apply at once */
function bench(d: D, geometry = d) {
	const s = { mesh: pictureMesh(geometry).mesh, picture: null, model: { data: d, reg } }, said: string[] = [];
	const p = new Picking((() => s) as never, async (op: TreeOp, _what: string, at?: (x: unknown) => string | null) => {
		const to = at ? at(s.model.data) : (op as { pointer: string }).pointer;
		if (to === null) { said.push('gone'); return false; }
		const r = treeOpPatch(s.model.data, { ...op, pointer: to } as TreeOp, { reg });
		if (!r.ok) { said.push(r.reason); return false; }
		s.model.data = applyPatch(s.model.data, r.patch).doc as D;
		return true;
	});
	let n = 0;
	return { s, p, said, tap: async (...ids: string[]) => { p.tap(ids, { x: 100 * ++n, y: 0 }); await new Promise((r) => setTimeout(r)); }, again: async (...ids: string[]) => { p.tap(ids, { x: 100 * n, y: 0 }); await new Promise((r) => setTimeout(r)); } };
}
const box = (id: string, size: string[], center: string[]) => ({ id, type: 'box', settings: { size, center } });

test('the axis of a turned model is not offered as an outside edge, and a click on it says why', async () => {
	const d = load('bump-array-thermal'), i = d.physics.findIndex((x: D) => x.type === 'heat');
	d.physics[i].bcs.push({ id: 'new', type: 'temperature', select: [], settings: { T: '300 K' } });
	const at = `/physics/${i}/bcs/${d.physics[i].bcs.length - 1}/select`, { p, s, tap } = bench(d);
	const all = p.every(at, ['bnd'], false);
	assert.ok(all.length);
	const axis = ['bnd:interposer.left', 'bnd:bump.left', 'bnd:die.left'];
	assert.deepEqual(all.filter((x: string) => axis.includes(x)), []);
	assert.deepEqual(p.every(at, ['bnd'], true).filter((x: string) => axis.includes(x)), []);
	p.start({ pointer: at, kinds: ['bnd'], label: 'new' });
	await tap('bnd:bump.left');
	assert.match(p.note, /axis/);
	assert.deepEqual(s.model.data.physics[i].bcs.at(-1).select, []);
	p.setLevel('bnd', true);
	await tap('dom:bump');
	assert.ok(!s.model.data.physics[i].bcs.at(-1).select.includes('bnd:bump.left'));
});

test('picking follows its entry when the list moves, and ends when the entry is gone', async () => {
	const d = load('hot-arm-actuator'), b = d.physics[0].bcs, v = b.findIndex((x: D) => x.id === 'pad_v'), g = b.findIndex((x: D) => x.id === 'pad_g');
	const swap = (x: D) => { const y = structuredClone(x), L = y.physics[0].bcs; [L[v], L[g]] = [L[g], L[v]]; return y; };
	const { p, s, tap } = bench(swap(d));
	const of = (id: string) => s.model.data.physics[0].bcs.find((x: D) => x.id === id).select as string[], before = [...of('pad_v')];
	p.start({ pointer: `/physics/0/bcs/${v}/select`, kinds: ['bnd'], label: 'pad_g' });
	s.model.data = structuredClone(d);
	await tap('bnd:hot.zmax');
	assert.deepEqual(of('pad_v'), before);
	assert.ok(of('pad_g').includes('bnd:hot.zmax'));
	// an entry before it goes, also one of a list without names
	s.model.data = { ...s.model.data, mesh: { ...s.model.data.mesh, refine: [{ select: ['dom:hot'], h: '1 um' }, { select: [], h: '2 um' }] } };
	p.start({ pointer: '/mesh/refine/1/select', kinds: ['dom', 'bnd'], label: 'Refine 2' });
	s.model.data = { ...s.model.data, mesh: { ...s.model.data.mesh, refine: [{ select: [], h: '2 um' }] } };
	await tap('dom:cold');
	assert.deepEqual(s.model.data.mesh.refine, [{ select: ['dom:cold'], h: '2 um' }]);
	// the entry itself goes
	p.start({ pointer: `/physics/0/bcs/${v}/select`, kinds: ['bnd'], label: 'pad_v' });
	s.model.data = structuredClone(s.model.data); s.model.data.physics[0].bcs.splice(v, 1);
	const now = JSON.stringify(s.model.data);
	await tap('bnd:hot.zmax');
	assert.equal(JSON.stringify(s.model.data), now); assert.equal(p.at, null);
	// a new name for the same entry is no other entry
	p.start({ pointer: '/materials/0/select', kinds: ['dom'], label: 'si' });
	s.model.data = structuredClone(s.model.data); s.model.data.materials[0].id = 'silicon';
	await tap('dom:hot');
	assert.ok(p.at); assert.ok(!s.model.data.materials[0].select.includes('dom:hot'));
});

test('a click that takes nothing leaves a copied selection as it was', async () => {
	const d = load('hot-arm-actuator'), i = d.physics[1].bcs.push({ ...structuredClone(d.physics[1].bcs[0]), id: 'copy' }) - 1, was = [...d.physics[1].bcs[i].select];
	const { p, s, tap, again } = bench(d), now = () => s.model.data.physics[1].bcs[i].select;
	const start = () => p.start({ pointer: `/physics/1/bcs/${i}/select`, kinds: ['bnd', 'pnt'], label: 'copy', fresh: true });
	start(); p.setLevel('pnt');
	await tap('pnt-7');
	assert.deepEqual(now(), was); assert.equal(p.at!.fresh, true); assert.match(p.note, /no name/);
	p.setLevel('bnd'); await tap(); assert.deepEqual(now(), was);
	await tap('bnd:hot.zmax'); assert.deepEqual(now(), ['bnd:hot.zmax']);
	// past the last part behind: as before the first click
	await again('bnd:hot.zmax'); assert.deepEqual(now(), was); assert.equal(p.at!.fresh, true);
});

test('the last name of a selection that can be left out takes the list with it', () => {
	const d = load('hot-arm-actuator'), L = d.results.plots[0].items;
	L.push({ id: 'ln', type: 'line', expr: 'ht.T', unit: 'K', select: ['edg:hot.zmax'] });
	const at = `/results/plots/0/items/${L.length - 1}/select`;
	const r = treeOpPatch(d, { op: 'select', pointer: at, set: [] }, { reg });
	assert.ok(r.ok); assert.deepEqual(r.patch, [{ op: 'remove', path: at }]);
	const c = treeOpPatch(d, { op: 'select', pointer: '/physics/0/bcs/0', set: [] }, { reg });
	assert.ok(c.ok); assert.deepEqual(c.patch, [{ op: 'replace', path: '/physics/0/bcs/0/select', value: [] }]);
});

test('missing is what the chosen study is refused for, nothing else', () => {
	const said = (d: D) => openItems({ data: d, reg, issues: validateSpec(d, reg).issues, study: d.studies[0].id, ready }).filter((i) => i.kind === 'stop');
	const a = load('hot-arm-actuator');
	a.studies[0].physics = a.studies[0].physics.filter((x: string) => x !== 'solid');
	assert.deepEqual(said(a).map((i) => i.text), []);
	const k = load('kirsch-plate');
	delete k.params.load_ratio.value;
	assert.deepEqual(said(k).map((i) => [i.pointer, i.text]), [['/params/load_ratio/value', 'parameter load_ratio: value missing']]);
	// used and never written down: the place that uses it
	const u = load('kirsch-plate');
	delete u.params.load_ratio;
	assert.ok(said(u).some((i) => /load_ratio/.test(i.text)));
	const m = load('hot-arm-actuator');
	delete m.mesh;
	assert.deepEqual(said(m).map((i) => i.pointer), ['/mesh']);
});

test('a choice that only asks for another field, or for the same choice in a paired entry, is not grey', () => {
	const c = load('ln-shield-cell-2d');
	for (const j of [0, 1]) assert.equal(optionProblems(c, reg, `/physics/0/bcs/${j}/settings/potential`, undefined, ['open'], c.studies[0].id, ready).get('open'), undefined);
	const h = load('curled-horn-on-board'), i = h.physics.findIndex((x: D) => x.type === 'emw'), j = h.physics[i].bcs.findIndex((x: D) => x.type === 'port');
	h.physics[i].bcs[j].settings = { mode: 'rectangular' };
	assert.equal(optionProblems(h, reg, `/physics/${i}/bcs/${j}/settings/mode`, 'rectangular', ['lumped'], h.studies[0].id, ready).get('lumped'), undefined);
	const no = load('hot-arm-actuator');
	assert.ok(optionProblems(no, reg, '/physics/2/settings/model', no.physics[2].settings.model, ['plane-stress'], no.studies[0].id, ready).get('plane-stress'));
});

test('overlapping shapes: count, message and Rest say what a name really covers', async () => {
	const d = load('waveguide-heater-to');
	d.materials = [{ id: 'm', override: { k: '1 W/(m*K)' }, select: [] }, { id: 'n', override: { k: '2 W/(m*K)' }, select: [] }];
	const { p, s, tap } = bench(d), both = 'dom:win&boxl', now = () => s.model.data.materials[0].select;
	assert.ok(s.mesh.entities.domains.some((x: D) => x.id === both));
	p.start({ pointer: '/materials/0/select', kinds: ['dom'], label: 'm' });
	await tap('dom:boxl');
	assert.deepEqual(now(), ['dom:boxl']); assert.equal(p.count, 2); assert.match(p.note, /also/);
	await tap(both);
	assert.deepEqual(now(), ['dom:boxl']); assert.match(p.note, /cannot/);
	await tap('dom:boxl');
	assert.deepEqual(now(), [both]); assert.equal(p.count, 1);
	// the name of the rest of boxl stands for the held part too
	const rest = p.every('/materials/1/select', ['dom'], true);
	assert.ok(rest.length); assert.ok(!rest.includes('dom:boxl') && !rest.includes(both));
});

test('a condition that is switched off holds no face', async () => {
	const d: D = { schema: 'amp-spec/0', id: 't', title: 't', geometry: { dim: 3, features: [box('q', ['4 mm', '4 mm', '4 mm'], ['0 mm', '0 mm', '0 mm'])] },
		physics: [{ id: 'ht', type: 'heat', select: ['dom:q'], bcs: [{ id: 'off', type: 'temperature', enabled: false, select: ['bnd:q.zmax'], settings: { T: '300 K' } }, { id: 'on', type: 'temperature', select: [], settings: { T: '300 K' } }] }] };
	const { p, s, tap } = bench(d);
	p.start({ pointer: '/physics/0/bcs/1/select', kinds: ['bnd'], label: 'on' }); p.setLevel('bnd', true);
	await tap('dom:q');
	assert.equal(s.model.data.physics[0].bcs[1].select.length, 6);
	assert.equal(p.holders.size, 0);
});

test('a selection goes only where the model has one, with names of the right kind that exist', () => {
	const d = load('hot-arm-actuator'), parts = pictureMesh(d).mesh.entities;
	const no = (pointer: string, set: string[], why: RegExp) => { const r = treeOpPatch(d, { op: 'select', pointer, set }, { reg, parts: () => parts }); assert.ok(!r.ok, `${pointer} took ${set}`); assert.match(r.reason, why); };
	for (const at of ['/studies/0/physics', '/studies/0', '/geometry/features/0', '/mesh/size', '/params']) no(at, ['dom:hot'], /select/);
	no('/materials/0', ['bnd:hot.zmin'], /bodies/);
	no('/materials/0', ['dom:nope'], /nope/);
	no('/physics/1/bcs/0', ['bnd:hot.nope'], /hot\.nope/);
	const ok = treeOpPatch(d, { op: 'select', pointer: '/materials/0', set: ['dom:hot'] }, { reg, parts: () => parts });
	assert.ok(ok.ok); assert.equal(ok.note, '1 selected');
	const blind = treeOpPatch(d, { op: 'select', pointer: '/materials/0', set: ['dom:nope'] }, { reg, parts: () => null });
	assert.ok(blind.ok); assert.match(blind.note!, /not checked/);
});

test('every start and end of picking and every change of the level makes older clicks void', () => {
	const { p } = bench(load('hot-arm-actuator')), seen = new Set<number>([p.turn]);
	const next = () => { assert.ok(!seen.has(p.turn)); seen.add(p.turn); };
	p.start({ pointer: '/physics/0/bcs/0/select', kinds: ['bnd'], label: 'x' }); next();
	p.setLevel('bnd', true); next();
	p.start({ pointer: '/physics/0/bcs/1/select', kinds: ['bnd'], label: 'y' }); next();
	p.stop(); next();
});

test('shapes that cannot be built are the only ones left out, wherever they stand among many others', () => {
	const box = (id: string, i: number, ok = true) => ({ id, type: 'box', settings: ok ? { size: ['1 mm', '1 mm', '1 mm'], center: [`${i} mm`, '0 mm', '0 mm'] } : {} });
	const rect = (id: string, i: number, ok = true) => ({ id, type: 'rect', settings: ok ? { size: ['1 mm', '1 mm'], center: [`${2 * i} mm`, '0 mm'] } : {} });
	const draw = (dim: number, features: unknown[]) => pictureMesh({ geometry: { dim, features }, params: {}, materials: [], physics: [], studies: [], mesh: { size: {} } });
	const many = Array.from({ length: 30 }, (_, i) => i);
	for (const [dim, shape] of [[3, box], [2, rect]] as const) for (const at of [0, 15, 30]) {
		const p = draw(dim, [...many.slice(0, at).map((i) => shape(`s${i}`, i)), shape('bad', 0, false), ...many.slice(at).map((i) => shape(`s${i}`, i))]);
		assert.deepEqual(p.picture.left.map((x) => x.id), ['bad'], `${dim}D at ${at}`);
		assert.equal(p.mesh.entities.domains.length, 30);
	}
	// a size of 0, and a shape that is refused only beside the others
	const cyl = (radius: string, axis: string) => ({ id: 'bad', type: 'cylinder', settings: { radius, height: '1 mm', base: ['0 mm', '5 mm', '0 mm'], axis } }), boxes = many.map((i) => box(`s${i}`, i));
	for (const x of [cyl('0 mm', 'z'), cyl('1 mm', 'x'), { ...box('bad', 0), settings: { size: ['0 mm', '1 mm', '1 mm'], center: ['0 mm', '5 mm', '0 mm'] } }]) {
		const p = draw(3, [x, ...boxes]);
		assert.deepEqual(p.picture.left.map((y) => y.id), ['bad'], JSON.stringify(x.settings));
	}
	// two of them, and a shape made from one of them
	const two = draw(2, [rect('bad', 0, false), { id: 'cut', type: 'difference', settings: { base: 's0', tools: ['bad'] } }, ...many.map((i) => rect(`s${i}`, i)), rect('late', 0, false)].sort((a, b) => Number(a.id === 'cut') - Number(b.id === 'cut')));
	assert.deepEqual(two.picture.left.map((x) => x.id).sort(), ['bad', 'cut', 'late']);
	assert.match(two.picture.left.find((x) => x.id === 'cut')!.why, /^uses bad, which cannot be built/);
	assert.throws(() => draw(3, [box('a', 0, false), box('b', 1, false)]));
});

test('names are found on the drawn parts as before, also with many names at once', () => {
	const base = (id: string) => id.replace(/#.*$/, ''), data = parseSpecText(readFileSync(new URL('../../../sims/chirped-finger-transducer.yaml', import.meta.url), 'utf8'), physicsRegistry()).data as Record<string, unknown>;
	const e = pictureMesh(data).mesh.entities, E = { dim: 3 as const, dom: e.domains, bnd: e.boundaries, edg: [], pnt: [], bodiesOf: [] };
	const names = (L: typeof e.boundaries) => [...new Set(L.flatMap((x) => [x.id, ...(x.parent ?? []), ...((x as { ancestors?: string[] }).ancestors ?? [])].flatMap((n) => [n, base(n)])))];
	for (const [k, L] of [['dom', e.domains], ['bnd', e.boundaries]] as const) for (const x of names(L as typeof e.boundaries)) {
		const own = L.flatMap((y, i) => ([y.id, ...(y.parent ?? []), ...((y as { ancestors?: string[] }).ancestors ?? [])].some((p) => p === x || base(p) === x) ? [i] : []));
		assert.deepEqual(find(E, [x])[k], own, x);
	}
	assert.deepEqual(find(E, ['bnd:nothing', 'bnd:nothing']).unknown, ['bnd:nothing', 'bnd:nothing']);
	assert.equal(find(E, [...names(e.boundaries), ...names(e.boundaries)]).bnd.length, e.boundaries.length);
});

test('a shape of the tree is taken by its own name, dropped by the second click, and gives its outside to a list of faces', async () => {
	const d = load('cpw-sapphire'), wait = () => new Promise((r) => setTimeout(r)), { p, s } = bench(d), at = '/materials/1/select', take = async (f: string) => { p.body(f); await wait(); return s.model.data.materials[1].select as string[]; };
	p.start({ pointer: at, kinds: ['dom'], label: 'x' });
	assert.deepEqual(await take('air_sig'), ['dom:sub', 'dom:air_sig']);
	assert.deepEqual(await take('air_sig'), ['dom:sub']);
	await take('nothing'); assert.match(p.note, /no body of the picture/); assert.deepEqual(s.model.data.materials[1].select, ['dom:sub']);
	const bcs = s.model.data.physics[0].bcs; bcs.push({ id: 'new', type: 'ground', select: [] });
	p.start({ pointer: `/physics/0/bcs/${bcs.length - 1}/select`, kinds: ['bnd'], label: 'new' });
	p.body('air_below'); await wait();
	const got = s.model.data.physics[0].bcs.at(-1).select as string[];
	assert.ok(got.length && got.every((x) => x.startsWith('bnd:air_below.')), got.join(' '));
});

test('the list of names has a body in parts by its own name, and nothing that is taken already', () => {
	const d = load('bragg-mirror-ports'), { p } = bench(d), ids = (have: string[]) => p.choices(['dom'], have)[0]!.of.map((x) => x.id);
	assert.ok(ids([]).includes('dom:lo') && ids([]).includes('dom:lo#1'));
	assert.ok(!ids(['dom:lo']).some((x) => x.startsWith('dom:lo')));
	assert.deepEqual(p.choices(['bnd', 'dom'], []).map((g) => g.word), ['Bodies', 'Edges']);
});
