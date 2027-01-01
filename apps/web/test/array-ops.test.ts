// SPDX-License-Identifier: GPL-3.0-or-later
// Rows of copies and imported outlines (DevLog-098): what "Repeat" does to the model, names of copies through rename,
// new rows and picking, the picture of arrays, the handle on the step, and an import with holes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyPatch, createOpLog, resolveParams, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { outlineSettings, readOutline } from '@amp/geom/outline';
import { applyTreeOp, modelAddMenu, treeOpPatch, type EditHost, type TreeOp } from '../src/lib/state/edit-ops.ts';
import { IMPORT_UNITS, importShapes, repeatStart } from '../src/lib/state/array-ops.ts';
import { arraysOf, referencesTo } from '../src/lib/state/edit-base.ts';
import { allCopies, copyWords, lastingName, meaning, namesIn } from '../src/lib/state/pick.ts';
import { flatShapes } from '../src/lib/state/draw.ts';
import { dragPatch, shapeHandles } from '../src/lib/state/shape-handles.ts';
import { openItems } from '../src/lib/state/open-items.ts';
import { nameChoices } from '../src/lib/ui/names.ts';
import { pictureMesh } from '../src/lib/engine/picture.ts';

type D = Record<string, any>;
const reg = physicsRegistry(), um = { unit: 'um', f: 1e6 };
const text = (o: D) => JSON.stringify({ schema: 'amp-spec/0', id: 'comb', title: 'Comb', ...o });
const scope = (d: D) => resolveParams((d.params ?? {}) as never).scope;
const run = (d: D, op: TreeOp): D => { const r = treeOpPatch(d, op, { reg }); assert.ok(r.ok, JSON.stringify(r)); return applyPatch(d, r.patch).doc as D; };
const params = { N: { value: 5 }, pitch: { value: 2, unit: 'um' }, w: { value: 1, unit: 'um' } };
const strip = { id: 'strip', type: 'rect', settings: { size: ['12 um', '1 um'], center: ['5 um', '0.5 um'] } };
const tooth = { id: 'tooth', type: 'rect', settings: { size: ['w', '1 um'], center: ['1 um', '1 um'] } };
const comb = (more: D[] = [], rest: D = {}): D => ({ schema: 'amp-spec/0', id: 'comb', title: 'Comb', params, geometry: { dim: 2, features: [strip, tooth, ...more] }, mesh: { size: { hmax: '0.5 um' } }, ...rest });
const ARRAY = { id: 'teeth', type: 'array', settings: { input: 'tooth', count: 'N', step: ['pitch', '0 um'] } };
const names = (d: D) => pictureMesh(d).mesh.entities;

test('Repeat: the array stands behind its shape, what used the shape uses the array, one Undo takes it back', async () => {
	const d = comb([{ id: 'cut', type: 'difference', settings: { base: 'strip', tools: ['tooth'] } }], { assumptions: [{ id: 'a1', text: 'x', paths: ['geometry.features.2.settings.base'] }] });
	const log = await createOpLog(text(d), { registry: reg }), first = log.text;
	const h: EditHost = { get data() { return log.data; }, apply: (p, reason) => log.apply(p, { actor: 'user', reason }) };
	const start = repeatStart(log.data, '/geometry/features/1', scope(d), um);
	assert.deepEqual(start, { count: 2, step: ['2*w', '0 um'] });
	const r = await applyTreeOp(h, { op: 'repeat', pointer: '/geometry/features/1', settings: start }, { reg });
	assert.ok(r.ok);
	const now = log.data as D;
	assert.deepEqual(now.geometry.features.map((f: D) => f.id), ['strip', 'tooth', 'array1', 'cut']);
	assert.deepEqual(now.geometry.features[3].settings, { base: 'strip', tools: ['array1'] });
	assert.deepEqual(now.assumptions[0].paths, ['geometry.features.3.settings.base']);
	assert.deepEqual(validateSpec(now, reg).issues.filter((i) => i.pointer.startsWith('/geometry')), []);
	await log.undo({ actor: 'user' });
	assert.equal(log.text, first);
	const no = treeOpPatch({ ...d, geometry: { dim: 3, features: [tooth, { id: 'e', type: 'extrude', settings: { layers: [] } }] } }, { op: 'repeat', pointer: '/geometry/features/1' }, { reg });
	assert.ok(!no.ok && /repeat its sketch/.test(no.reason));
	// a sketch in a layer: the layer extrudes all copies
	const s = run({ ...d, geometry: { dim: 3, features: [tooth, { id: 'e', type: 'extrude', settings: { layers: [{ thickness: '1 um', sketch: ['tooth'] }] } }] } }, { op: 'repeat', pointer: '/geometry/features/0', settings: start });
	assert.deepEqual(s.geometry.features.map((f: D) => f.id), ['tooth', 'array1', 'e']);
	assert.deepEqual(s.geometry.features[2].settings.layers[0].sketch, ['array1']);
});

test('names of copies follow a rename and new points; delete sees them', () => {
	const grooves = [{ id: 'hole', type: 'polygon', settings: { points: [['0.8 um', '0.8 um'], ['1.2 um', '0.8 um'], ['1 um', '1.2 um']] } }, { id: 'body', type: 'difference', settings: { base: 'tooth', tools: ['hole'] } }, { ...ARRAY, settings: { ...ARRAY.settings, input: 'body' } }];
	const select = ['bnd:teeth.3.tooth.top', 'bnd:teeth.tooth.top', 'dom:teeth.2', 'bnd:teeth.4.hole.e1', 'bnd:hole.e1'];
	const d = comb(grooves, { physics: [{ id: 'ht', type: 'heat', select: ['dom:teeth'], bcs: [{ id: 'hot', type: 'temperature', select, settings: { T: '300 K' } }] }] }), now = (x: D) => x.physics[0].bcs[0].select;
	for (const id of select.slice(0, 1).concat(select.slice(2))) assert.equal(meaning(names(d), [id]).get(id)!.length > 0, true, id);
	assert.deepEqual(now(run(d, { op: 'rename', pointer: '/geometry/features/1', id: 'post' })), ['bnd:teeth.3.post.top', 'bnd:teeth.tooth.top', 'dom:teeth.2', 'bnd:teeth.4.hole.e1', 'bnd:hole.e1'].map((x) => x.replace('teeth.tooth', 'teeth.post')));
	assert.deepEqual(now(run(d, { op: 'rename', pointer: '/geometry/features/4', id: 'comb1' })).slice(0, 3), ['bnd:comb1.3.tooth.top', 'bnd:comb1.tooth.top', 'dom:comb1.2']);
	assert.ok(referencesTo({ physics: d.physics, geometry: d.geometry }, 'hole').includes('/physics/0/bcs/0/select/3'));
	// a point before the edge: the edge is e2 now, in every copy
	const P = grooves[0]!.settings.points as string[][];
	assert.deepEqual(now(run(d, { op: 'rows', pointer: '/geometry/features/2/settings/points', rows: [P[0]!, ['1 um', '0.7 um'], P[1]!, P[2]!] })).slice(3), ['bnd:teeth.4.hole.e2', 'bnd:hole.e2']);
	// pieces of two shapes, one a copy
	const two = { ...d, physics: [{ id: 'ht', type: 'heat', select: ['dom:teeth.3&strip', 'dom:strip&teeth'] }] };
	assert.deepEqual(run(two, { op: 'rename', pointer: '/geometry/features/4', id: 'z' }).physics[0].select, ['dom:z.3&strip', 'dom:strip&z']);
});

test('a picked copy keeps its number, also while there is only one; words for copies', () => {
	for (const N of [1, 3]) {
		const d = comb([ARRAY]); d.params = { ...params, N: { value: N } }; d.geometry.features = [{ ...strip, settings: { ...strip.settings, center: ['5 um', '0 um'] } }, tooth, ARRAY];
		const t = names(d), body = t.domains.find((x) => x.id.startsWith('dom:teeth.1'))!.id;
		assert.equal(lastingName(t, body), 'dom:teeth.1', String(N));
		assert.ok(t.boundaries.some((b) => b.id === 'bnd:teeth.1.top') && lastingName(t, 'bnd:teeth.1.top') === 'bnd:teeth.1.top');
		assert.equal(meaning(t, ['dom:teeth']).get('dom:teeth')!.length, N);
	}
	const A = arraysOf(comb([ARRAY])), used = new Set(['tooth']);
	assert.equal(copyWords(A, used, 'bnd:teeth.3.top'), 'teeth.top, copy 3');
	assert.equal(copyWords(A, used, 'bnd:teeth.top'), 'teeth.top, all copies');
	assert.equal(copyWords(A, used, 'dom:tooth'), 'tooth, all copies');
	assert.equal(copyWords(A, used, 'dom:strip'), null);
	assert.deepEqual(allCopies(A, ['bnd:strip.top', 'bnd:teeth.1.top', 'bnd:teeth.4.top', 'dom:teeth.2']), [{ label: 'teeth.top', ids: ['bnd:strip.top', 'bnd:teeth.top', 'dom:teeth.2'] }, { label: 'teeth', ids: ['bnd:strip.top', 'bnd:teeth.1.top', 'bnd:teeth.4.top', 'dom:teeth'] }]);
});

test('boxes: rows are offered, are bodies, and are drawn; a faulty row is named', () => {
	const box = { id: 'post', type: 'box', settings: { size: ['1 um', '1 um', '2 um'], center: ['0 um', '0 um', '1 um'] } }, d3 = (more: D[]): D => ({ ...comb(), geometry: { dim: 3, features: [box, ...more] } });
	const off = (d: D) => modelAddMenu(d, reg, '/geometry').find((e) => e.type === 'array')!.disabled;
	assert.equal(off(d3([])), undefined);
	assert.match(off({ ...d3([]), geometry: { dim: 3, features: [] } })!, /add that first/);
	assert.match(modelAddMenu(d3([]), reg, '/geometry').find((e) => e.type === 'rect')!.disabled!, /cannot be combined/);
	const start = repeatStart(d3([]), '/geometry/features/0', scope(d3([])), um);
	assert.deepEqual(start, { count: 2, step: ['2 um', '0 um', '0 um'] });
	const d = run(d3([]), { op: 'repeat', pointer: '/geometry/features/0', settings: start }), p = pictureMesh(d);
	assert.equal(p.picture.sketch, false); assert.deepEqual(p.picture.left, []); assert.equal(p.mesh.entities.domains.length, 2);
	assert.ok(!openItems({ data: d, reg, issues: validateSpec(d, reg).issues, study: null }).some((i) => /only sketches/.test(i.text)));
	const bad = structuredClone(d); bad.geometry.features[1].settings.step = ['0.5 um', '0 um', '0 um'];
	const q = pictureMesh({ ...bad, geometry: { dim: 3, features: [...bad.geometry.features, { ...box, id: 'far', settings: { ...box.settings, center: ['9 um', '0 um', '1 um'] } }] } });
	assert.deepEqual(q.picture.left.map((l) => l.id), ['array1']); assert.match(q.picture.left[0]!.why, /overlap/);
	assert.deepEqual(nameChoices({ ...d, geometry: { dim: 3, features: [tooth, { id: 'e', type: 'extrude', settings: { layers: [] } }, ARRAY] } }, reg, '/geometry/features/2/settings/input')!.map((c) => c.id), ['tooth']);
});

test('the handle of an array changes its step, or the parameter behind it', () => {
	const d = comb([ARRAY]), F = flatShapes(d, scope(d)), a = F.find((f) => f.id === 'teeth')!;
	assert.equal(a.segs.length, 5 * 16); assert.equal(a.pts[9 * 2]!.tx, '2*pitch - w/2 + 1 um');
	const [h] = shapeHandles(d, a);
	assert.ok(Math.abs(h!.x - 3e-6) < 1e-15 && h!.id === 'step'); assert.match(h!.tip, /changes pitch/);
	assert.deepEqual(dragPatch(d, scope(d), '/geometry/features/2', 'step', 4e-6, 1e-6, um).map((p) => p.path).sort(), ['/params/pitch'].concat(['/geometry/features/2/settings/step/1']).sort());
});

test('an import: a ring and a separate outline are one operation, the hole is cut out', () => {
	const r = readOutline('<svg viewBox="0 0 30 20"><path id="a" d="M0 0H10V10H0Z M3 3H7V7H3Z"/><path id="b" d="M15 0h5v5h-5z"/></svg>', { unit: 'um' });
	assert.ok(r.ok);
	const list = r.outlines.map((o) => ({ settings: outlineSettings(o, 'um'), inside: o.inside })), empty = { ...comb(), geometry: { dim: 2, features: [] as D[] } };
	const shapes = importShapes(empty, list);
	assert.deepEqual(shapes.map((s) => [s.type, s.id]), [['polygon', 'outline1'], ['polygon', 'outline2'], ['polygon', 'outline3'], ['difference', 'cut1']]);
	const d = run(empty, { op: 'shapes', shapes }), p = pictureMesh(d);
	assert.deepEqual(p.picture.left, []); assert.equal(p.mesh.entities.domains.length, 2);
	assert.ok(namesIn(p.mesh.entities).includes('dom:cut1'));
});

test('files as drawing and CAD programs write them (written for this test)', () => {
	const read = (n: string) => readOutline(readFileSync(new URL(`./outline-files/${n}`, import.meta.url), 'utf8'), { unit: 'mm' });
	for (const [n, count, left] of [['drawing-program.svg', 2, ['rect', 'text']], ['cad-program.dxf', 4, []], ['layout-program.dxf', 2, []]] as const) {
		const r = read(n);
		assert.ok(r.ok, n);
		assert.equal(r.outlines.length, count, n); assert.deepEqual(r.left.map((l) => l.name), left, n);
		const empty = { ...comb(), geometry: { dim: 2, features: [] as D[] }, mesh: { size: { hmax: '5 mm' } } }, d = run(empty, { op: 'shapes', shapes: importShapes(empty, r.outlines.map((o) => ({ settings: outlineSettings(o, 'mm'), inside: o.inside }))) }), p = pictureMesh(d);
		assert.deepEqual([p.picture.left, p.mesh.entities.domains.length], [[], n === 'drawing-program.svg' ? 1 : 2], n);
	}
});

test('every unit an import offers is read, and the model takes it', () => {
	for (const unit of IMPORT_UNITS) {
		const r = readOutline('0\t0\n10\t0\n10\t2', { unit });
		assert.ok(r.ok, `${unit}: ${r.ok ? '' : r.reason}`);
		const d = JSON.parse(text({ geometry: { dim: 2, features: [{ id: 'a', type: 'polygon', settings: outlineSettings(r.outlines[0]!, unit) }] } })) as D;
		assert.deepEqual(validateSpec(d, reg).issues.filter((i) => i.pointer.startsWith('/geometry')), [], unit);
		assert.equal(pictureMesh(d).mesh.entities.domains.length, 1, unit);
	}
});

test('a count that is no whole number is told without a unit', () => {
	const d = JSON.parse(text({ geometry: { dim: 2, features: [{ id: 'a', type: 'rect', settings: { size: ['1 um', '1 um'], center: ['0 um', '0 um'] } }, { id: 'b', type: 'array', settings: { input: 'a', count: 2.5, step: ['2 um', '0 um'] } }] } })) as D;
	const said = validateSpec(d, reg).issues.map((i) => i.message).join();
	assert.match(said, /whole number/); assert.doesNotMatch(said, /2\.5 1/);
});
