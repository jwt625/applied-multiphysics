// SPDX-License-Identifier: GPL-3.0-or-later
// Picking in the picture and the list of what is missing (DevLog-089 s.9): selections as one operation with a clean Undo,
// names that survive a change of the geometry, the picture of a model that cannot be meshed yet, five incomplete models
// that lead to their field, and choices that cannot work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { applyPatch, createOpLog, parseSpecText, validateSpec } from '@amp/spec';
import { physicsRegistry, studyReadiness } from '@amp/physics';
import { applyTreeOp, modelAddMenu, treeOpPatch, type EditHost, type TreeOp } from '../src/lib/state/edit-ops.ts';
import { change, lastingName, meaning, movedPieces, namesIn, pieceCounts, sameAs } from '../src/lib/state/pick.ts';
import { isUnfinished, openItems, plainWhy, type OpenItem } from '../src/lib/state/open-items.ts';
import { optionProblems } from '../src/lib/state/options.ts';
import { fitting } from '../src/lib/ui/names.ts';
import { pictureMesh } from '../src/lib/engine/picture.ts';

const reg = physicsRegistry();
const sim = (id: string) => readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8');
type D = Record<string, any>;
const dataOf = (id: string) => structuredClone(parseSpecText(sim(id), reg).data) as D;

test('a selection is one operation of the log; Undo gives the text back byte for byte', async () => {
	const log = await createOpLog(sim('hot-arm-actuator'), { registry: reg }), first = log.text;
	const h: EditHost = { get data() { return log.data; }, apply: (p, reason) => log.apply(p, { actor: 'user', reason }) };
	const at = '/physics/1/bcs/0', now = () => (log.data as D).physics[1].bcs[0].select;
	const run = async (op: TreeOp) => { const n = log.ops.length, r = await applyTreeOp(h, op, { reg, validate: (d) => validateSpec(d, reg).issues }); assert.ok(r.ok, JSON.stringify(r)); assert.equal(log.ops.length, n + 1); };
	await run({ op: 'select', pointer: at, add: ['bnd:hot.zmin'] });
	assert.deepEqual(now(), ['bnd:anc_t.zmin', 'bnd:anc_b.zmin', 'bnd:hot.zmin']);
	await run({ op: 'select', pointer: `${at}/select`, remove: ['bnd:anc_t.zmin'] });
	assert.deepEqual(now(), ['bnd:anc_b.zmin', 'bnd:hot.zmin']);
	await run({ op: 'select', pointer: at, set: [] });
	assert.deepEqual(now(), []);
	for (let i = 0; i < 3; i++) await log.undo({ actor: 'user' });
	assert.equal(log.text, first);
	const no = (op: TreeOp, why: RegExp) => { const r = treeOpPatch(log.data, op, { reg }); assert.ok(!r.ok); assert.match(r.reason, why); };
	no({ op: 'select', pointer: at, set: ['edg bnd:a ^ bnd:b'] }, /no name of a body/);
	no({ op: 'select', pointer: at, add: ['bnd:anc_t.zmin'] }, /already/);
	no({ op: 'select', pointer: '/params', set: ['dom:hot'] }, /./);
});

const plate = (features: D[]): D => ({ schema: 'amp-spec/0', id: 't', title: 't', geometry: { dim: 3, features } });
const box = (id: string, size: string[], center: string[]) => ({ id, type: 'box', settings: { size, center } });
/** mean height and area of the faces a name stands for */
function where(d: D, name: string): { z: number; n: number } {
	const m = pictureMesh(d).mesh, ids = meaning(m.entities, [name]).get(name)!, k = new Set(ids.map((x) => m.entities.boundaries.findIndex((b) => b.id === x))), w = m.facets.conn.length / m.facets.boundary.length;
	let z = 0, n = 0;
	for (let i = 0; i < m.facets.boundary.length; i++) if (k.has(m.facets.boundary[i]!)) for (let j = 0; j < w; j++) { z += m.nodes[3 * m.facets.conn[w * i + j]! + 2]!; n++; }
	return { z: n ? z / n : NaN, n };
}

test('a picked face keeps its meaning when a dimension changes and when another body cuts the heights', () => {
	const base = box('base', ['40 mm', '20 mm', '4 mm'], ['0 mm', '0 mm', '2 mm']), pin = (h: string) => ({ id: 'pin', type: 'cylinder', settings: { radius: '5 mm', height: h, base: ['0 mm', '0 mm', '4 mm'], axis: 'z' } });
	const d = plate([base, pin('12 mm')]), t = pictureMesh(d).mesh.entities;
	// the drawn part is counted by its height, the stored name is not
	assert.ok(t.boundaries.some((b) => b.id === 'bnd:pin.side.z1'));
	assert.equal(lastingName(t, 'bnd:pin.side.z1'), 'bnd:pin.side');
	assert.equal(lastingName(t, 'dom:pin.z1'), 'dom:pin');
	assert.ok(Math.abs(where(d, 'bnd:pin.side').z - 0.010) < 1e-9);
	assert.ok(Math.abs(where(plate([base, pin('20 mm')]), 'bnd:pin.side').z - 0.014) < 1e-9);
	// a low block beside it adds a height: the name still is the whole side
	const cut = plate([base, pin('12 mm'), box('low', ['4 mm', '4 mm', '6 mm'], ['15 mm', '0 mm', '7 mm'])]), c = pictureMesh(cut).mesh.entities;
	assert.equal(meaning(c, ['bnd:pin.side']).get('bnd:pin.side')!.length, 2);
	// a numbered name is noticed when the count changes
	assert.deepEqual(movedPieces(pieceCounts(t), pieceCounts(c), ['bnd:pin.side.z1', 'bnd:pin.top']), ['bnd:pin.side.z1']);
});

test('taking a part out of a name that stands for several leaves the others', () => {
	const t = pictureMesh(dataOf('hot-arm-actuator')).mesh.entities, all = meaning(t, ['bnd:conn.xmin']).get('bnd:conn.xmin')!;
	assert.ok(all.length > 1);
	const c = change(t, ['bnd:conn.xmin'], [all[0]!], false);
	assert.deepEqual(c.remove, ['bnd:conn.xmin']);
	assert.deepEqual(new Set(c.add), new Set(all.slice(1)));
	assert.deepEqual(change(t, ['bnd:conn.xmin'], [all[0]!], true), { add: [], remove: [] });
	const open = dataOf('hot-arm-actuator'); open.physics[2].bcs[0].select = [];
	assert.ok(sameAs(open, '/physics/2/bcs/0/select', ['bnd']).some((x) => x.label === 'sink of ht'));
});

test('a picture without a mesh size has the names of the mesh; an unfinished shape is left out and named', () => {
	for (const id of ['hot-arm-actuator', 'kirsch-plate', 'beam-with-blocks-bands']) {
		const d = dataOf(id), names = (e: D) => ['domains', 'boundaries'].flatMap((k) => e[k].map((x: D) => x.id)).sort();
		const real = pictureMesh(d), quick = pictureMesh({ ...d, mesh: { size: {} }, physics: [] });
		assert.equal(real.picture.auto, '', id);
		assert.notEqual(quick.picture.auto, '', id);
		assert.deepEqual(names(quick.mesh.entities as D), names(real.mesh.entities as D), id);
	}
	const p = pictureMesh(plate([box('a', ['1 mm', '1 mm', '1 mm'], ['0 mm', '0 mm', '0 mm']), { id: 'b', type: 'box', settings: {} }]));
	assert.deepEqual(p.picture.left.map((x) => x.id), ['b']);
	assert.ok(p.mesh.entities.domains.length === 1);
});

function missing(d: D, study: string | null = d.studies?.[0]?.id ?? null): OpenItem[] {
	const issues = validateSpec(d, reg).issues;
	let parts = null, left: Array<{ id: string; why: string }> = [];
	try { const p = pictureMesh(d); if (p.picture.left.length) left = p.picture.left; else parts = p.mesh.entities; } catch { /* nothing to draw */ }
	return openItems({ data: d, reg, issues, study, ready: studyReadiness as never, library: new Set(['silicon', 'copper']), parts, left });
}

test('five incomplete models each lead to the field that settles them', () => {
	const at = (l: OpenItem[], pointer: string, key?: string) => assert.ok(l.some((i) => i.kind === 'stop' && i.pointer === pointer && i.key === key), `${pointer} ${key ?? ''} in ${JSON.stringify(l.map((i) => [i.pointer, i.key, i.text]))}`);
	// a value of a condition
	const a = dataOf('hot-arm-actuator'); delete a.physics[0].bcs[0].settings.V;
	at(missing(a), '/physics/0/bcs/0/settings/V');
	// an empty selection
	const b = dataOf('hot-arm-actuator'); b.physics[1].bcs[0].select = [];
	at(missing(b), '/physics/1/bcs/0/select');
	// a value of a material the physics reads
	const c = dataOf('hot-arm-actuator'); delete c.materials[0].override.k;
	at(missing(c), '/materials/0', 'prop:k');
	// a body without a material
	const e = dataOf('hot-arm-actuator'); e.materials[0].select.pop();
	at(missing(e), '/materials/0/select');
	// no mesh size
	const f = dataOf('hot-arm-actuator'); f.mesh.size = {};
	at(missing(f), '/mesh/size/hmax');
	// and what no check said before: nothing holds the solid, a material the library does not have, a name that fits nothing
	const g = dataOf('hot-arm-actuator'); g.physics[2].bcs = [];
	at(missing(g), '/physics/2', '+');
	const h = dataOf('hot-arm-actuator'); h.materials[0].ref = 'materials/silicium';
	at(missing(h), '/materials/0/ref');
	const k = dataOf('hot-arm-actuator'); k.physics[0].bcs[0].select = ['bnd:anc_x.zmax'];
	at(missing(k), '/physics/0/bcs/0/select');
	// a whole model has nothing on the list
	for (const id of ['hot-arm-actuator', 'kirsch-plate', 'si-grating-coupler-2d']) assert.deepEqual(missing(dataOf(id)).filter((i) => i.kind === 'stop'), [], id);
});

test('choices that cannot work are grey with a reason', () => {
	const d = dataOf('hot-arm-actuator'), no = optionProblems(d, reg, '/physics/2/settings/model', '3d', ['3d', 'plane-stress'], 'std1', studyReadiness as never);
	assert.equal(no.has('3d'), false);
	assert.match(no.get('plane-stress')!, /geometry 3d/);
	const menu = (features: D[]) => Object.fromEntries(modelAddMenu(plate(features), reg, '/geometry').map((e) => [e.type, e.disabled ?? '']));
	assert.equal(menu([]).box, ''); assert.equal(menu([]).rect, '');
	const withBox = menu([box('a', [], [])]);
	assert.equal(withBox.cylinder, ''); assert.match(withBox.extrude!, /cannot be combined/); assert.match(withBox.rect!, /cannot be combined/);
	const withStack = menu([{ id: 's', type: 'rect' }, { id: 'x', type: 'extrude' }]);
	assert.equal(withStack.rect, ''); assert.match(withStack.extrude!, /every layer/); assert.match(withStack.box!, /stack of layers/);
});

test('the list says in whole words what is not chosen; one of several values is open while none is given and wrong with too many', () => {
	const d = dataOf('hot-arm-actuator'), said = (x: D) => openItems({ data: x, reg, issues: validateSpec(x, reg).issues, study: 'std1', ready: studyReadiness as never }).map((i) => i.text);
	d.materials[0].select = []; d.physics[1].select = []; d.physics[1].bcs[0].select = []; d.studies[0].physics = [];
	const a = said(d);
	for (const t of ['si: no body selected yet', 'ht: no body selected yet', 'sink of ht: no face or point selected yet', 'std1: no physics chosen yet']) assert.ok(a.includes(t), `${t} in ${a.join(' | ')}`);
	assert.ok(!a.some((t) => /select nothing|\[physics|settings\./.test(t)), a.join(' | '));
	const f = dataOf('si-grating-coupler-2d'), i = f.studies.findIndex((x: D) => x.type === 'frequency'), st = f.studies[i];
	const issue = () => validateSpec(f, reg).issues.find((x) => /exactly one of values/.test(x.message))!;
	st.settings = {};
	assert.ok(isUnfinished(issue(), f)); assert.equal(plainWhy(issue().message), 'give exactly one of values (Hz) or wavelengths (m)');
	assert.ok(!isUnfinished(issue()), "the form still says it");
	st.settings = { values: ['200 THz'], wavelengths: ['1.55 um'] };
	assert.ok(!isUnfinished(issue(), f));
});

test('a selection with several names of a wrong kind is repaired one name at a time', async () => {
	const { selectPatch } = await import('../src/lib/state/select-ops.ts'), { physicsRegistry } = await import('@amp/physics');
	const reg = physicsRegistry(), d = { geometry: { dim: 3 }, materials: [{ id: 'm', select: ['dom:a', 'bnd:a.x', 'bnd:a.y'] }] };
	const one = selectPatch(d, { op: 'select', pointer: '/materials/0', set: ['dom:a', 'bnd:a.y'] }, { reg });
	assert.ok(one.ok, one.ok ? '' : one.reason);
	assert.deepEqual((one.patch[0] as { value: string[] }).value, ['dom:a', 'bnd:a.y']);
	const more = selectPatch(d, { op: 'select', pointer: '/materials/0', add: ['bnd:a.z'] }, { reg });
	assert.ok(!more.ok); assert.match(more.reason, /bnd:a\.z is not one of them/);
});

test('every name in the selections of a library model names a part of its drawn geometry', () => {
	for (const id of ['chirped-finger-transducer', 'si-grating-coupler-2d', 'beam-with-blocks-bands', 'hot-arm-actuator']) {
		const d = dataOf(id), parts = namesIn(pictureMesh(d).mesh.entities);
		assert.equal(new Set(parts).size, parts.length);
		const named = [...(d.materials ?? []), ...d.physics, ...d.physics.flatMap((p: D) => p.bcs ?? [])].flatMap((x: D) => (x.select ?? []) as string[]);
		assert.ok(named.length > 1);
		assert.deepEqual(named.filter((w) => fitting(w, parts, [w.slice(0, 3)]) !== null), [], id);
	}
});

test('a sketch that no layer uses is a note that leads to the layers; no model of the library gets one', () => {
	const circle = { id: 'round', type: 'circle', settings: { center: ['0 mm', '0 mm'], radius: '1 mm' } }, foot = { id: 'foot', type: 'rect', settings: { size: ['9 mm', '9 mm'], center: ['0 mm', '0 mm'] } };
	const stack = (sketch: string[]) => ({ id: 'stack', type: 'extrude', settings: { layers: [{ id: 'L', thickness: '1 mm', sketch }] } }), notes = (f: D[]) => missing(plate(f)).filter((i) => /not a part/.test(i.text));
	assert.deepEqual(notes([foot, circle, stack(['foot'])]).map((i) => [i.kind, i.pointer]), [['note', '/geometry/features/2/settings/layers']]);
	assert.match(notes([foot, circle, stack(['foot'])])[0]!.text, /^round: .*no layer of stack/);
	assert.deepEqual(notes([foot, circle, stack(['foot', 'round'])]), []);
	// used through another shape, or switched off
	assert.deepEqual(notes([foot, circle, { id: 'cut', type: 'difference', settings: { base: 'foot', tools: ['round'] } }, stack(['cut'])]), []);
	assert.deepEqual(notes([foot, { ...circle, enabled: false }, stack(['foot'])]), []);
	// as the menu of the geometry adds it
	const r = treeOpPatch(plate([foot, stack(['foot'])]), { op: 'add', parent: '/geometry', type: 'circle' }, { reg });
	assert.ok(r.ok); assert.equal(notes((applyPatch(plate([foot, stack(['foot'])]), r.patch).doc as D).geometry.features).length, 1);
	for (const f of readdirSync(new URL('../../../sims/', import.meta.url)).filter((x) => x.endsWith('.yaml'))) {
		const d = parseSpecText(readFileSync(new URL(`../../../sims/${f}`, import.meta.url), 'utf8'), reg).data as D;
		assert.deepEqual(openItems({ data: d, reg, issues: [], study: null }).filter((i) => /not a part/.test(i.text)).map((i) => i.text), [], f);
	}
});
