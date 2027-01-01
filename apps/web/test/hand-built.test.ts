// SPDX-License-Identifier: GPL-3.0-or-later
// What stopped or misled visitors who built models by clicking (DevLog-101): names that two kinds of parts share, names
// twice in a list, entries that start with a body nobody chose, rows of a material before any physics has its body, own
// values on the start page, another parameter in a sweep, and a mesh that only Compute found impossible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSpecText, validateSpec } from '@amp/spec';
import { meshFromSpec } from '@amp/mesh/spec';
import { physicsRegistry, prepareRun, studyReadiness, studyUse } from '@amp/physics';
import { merged, namesIn } from '../src/lib/state/pick.ts';
import { partsCalled, sharedNames, splitNames } from '../src/lib/ui/names.ts';
import { leaveOpen } from '../src/lib/state/first-choice.ts';
import { otherParam, type SweepAxisDef } from '../src/lib/state/sweep.ts';
import { readsOf } from '../src/lib/engine/props-in-use.ts';
import { pictureMesh } from '../src/lib/engine/picture.ts';
import { meshFault } from '../src/lib/engine/picture-says.ts';
import { openItems } from '../src/lib/state/open-items.ts';
import { defaultModel, FIRST_PICKS, fitPicks } from '../src/lib/state/setup.ts';
import { OWN_ID } from '../src/lib/state/setup-recipes.ts';

const reg = physicsRegistry();
type D = Record<string, any>;
const dataOf = (id: string) => structuredClone(parseSpecText(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8'), reg).data) as D;
const via = dataOf('tsv-stress-3d'), mesh = meshFromSpec(via, { order: 1 }), parts = namesIn(mesh.entities);

test('a name that a wall and a line share is not chosen silently, and a refinement takes no line', () => {
	assert.deepEqual(partsCalled('tsv.edge', parts, ['dom', 'bnd', 'pnt']), ['bnd:tsv.edge']);
	assert.deepEqual(partsCalled('tsv.edge', parts, ['dom', 'bnd', 'edg']).map((x) => x.slice(0, 3)).sort(), ['bnd', 'edg']);
	assert.ok(sharedNames(parts, ['bnd', 'edg']).has('tsv.edge') && !sharedNames(parts, ['dom', 'bnd']).has('tsv.edge'));
	assert.deepEqual(partsCalled('si', parts, ['dom', 'bnd', 'edg']), ['dom:si']);
	assert.deepEqual(partsCalled('nothing', parts, ['dom']), []);
	const d = structuredClone(via);
	d.mesh.refine[0].select = ['edg:tsv.edge'];
	assert.match(validateSpec(d, reg).issues.map((i) => `${i.pointer} ${i.message}`).join(), /\/mesh\/refine\/0\/select\/0 entity kind 'edg' not allowed/);
});

test('no body twice in a list, and the whole takes the place of its parts', () => {
	const t = mesh.entities;
	assert.deepEqual(merged(t, ['dom:via'], ['dom:via']), { ids: ['dom:via'], had: ['dom:via'] });
	assert.deepEqual(merged(t, ['dom:cell'], ['dom:via']), { ids: ['dom:cell'], had: ['dom:via'] });
	assert.deepEqual(merged(t, ['dom:via'], ['dom:cell']), { ids: ['dom:cell'], had: [] });
	assert.deepEqual(merged(t, ['dom:via'], ['dom:si', 'dom:si']), { ids: ['dom:via', 'dom:si'], had: [] });
	// without a picture names are compared as they are
	assert.deepEqual(merged(null, ['dom:a'], ['dom:a', 'dom:b']), { ids: ['dom:a', 'dom:b'], had: ['dom:a'] });
});

test('a new evaluation starts without a body when there is a choice', () => {
	const node = { id: 'avg1', type: 'average', expr: 'solid.sxx', over: ['dom:via'] };
	assert.deepEqual(leaveOpen(node, mesh)!.over, []);
	assert.equal(leaveOpen(node, { entities: { domains: [{ id: 'dom:a' }], boundaries: [] } }), node);
	assert.deepEqual(leaveOpen({ id: 'e', type: 'edge', select: ['bnd:a.left'] }, mesh)!.select, []);
	assert.equal(leaveOpen(null, mesh), null);
	const d = structuredClone(via), items = d.results.evaluations[0].items;
	items.push({ ...node, over: [] });
	const issues = validateSpec(d, reg).issues, said = openItems({ data: d, reg, issues, study: 'std1' }).map((i) => i.text);
	assert.ok(said.includes('avg1: no body selected yet'), said.join('\n'));
});

test('a mesh that Compute could not build is said, a picture size is not', () => {
	const rod = (refine: string, h = '0.1 mm'): D => ({ schema: 'amp-spec/0', id: 'r', title: 'r', params: {}, geometry: { dim: 3, features: [{ id: 'rod', type: 'cylinder', settings: { radius: '1 mm', height: '2 mm', base: ['0 mm', '0 mm', '0 mm'], axis: 'z' } }] }, materials: [], physics: [], mesh: { size: { hmax: '0.5 mm' }, refine: [{ select: [refine], h }] }, studies: [] });
	const say = (d: D) => { const fault = meshFault(pictureMesh(d).picture); return openItems({ data: d, reg, issues: [], study: null, meshFault: fault }).filter((i) => /^mesh/.test(i.text)); };
	assert.deepEqual(say(rod('bnd:rod.side')), []);
	const wrong = say(rod('bnd:rod.lid'));
	assert.equal(wrong.length, 1); assert.match(wrong[0]!.text, /rod\.lid/); assert.equal(wrong[0]!.kind, 'stop');
	assert.equal(meshFault({ auto: 'no mesh size yet' }), '');
});

test('rows of a material whose body no physics has yet, and of a model without a study', async () => {
	const d = structuredClone(via), cu = { ...d.materials[0], ref: 'materials/none' }, ask = (x: D, m: D = cu) => readsOf({ prepareRun } as never, x, m, mesh);
	const all = await ask(d);
	assert.ok(!all.early && ['k', 'E', 'nu', 'alpha'].every((p) => all.reads!.has(p)), [...all.reads!].join());
	for (const p of d.physics) p.select = ['dom:si'];
	const none = await ask(d);
	assert.ok(none.early && ['k', 'E', 'nu'].every((p) => none.reads!.has(p)), [...none.reads!].join());
	d.studies = [];
	assert.ok((await ask(d)).reads!.has('k'));
	d.physics = [];
	assert.ok(!(await ask(d)).reads?.size);
});

test('own values on the start page: one material without a library entry, and the values are what is missing', () => {
	for (const main of ['em-modes', 'elastic', 'acoustics']) {
		const p = fitPicks({ ...FIRST_PICKS, space: '2d', main, material: OWN_ID }, reg, studyUse as never).picks, d = defaultModel(p, reg) as D;
		assert.ok(d.materials.every((m: D) => !m.ref && !Object.keys(m.override ?? {}).length), JSON.stringify(d.materials));
		assert.ok(!('T_mat' in d.params) && d.provenance.values['params.T_mat'] === undefined);
		assert.deepEqual(validateSpec(d, reg).issues.filter((i) => i.severity !== 'notice').map((i) => i.message), []);
		assert.ok(openItems({ data: d, reg, issues: [], study: d.studies[0].id, ready: studyReadiness as never }).every((i) => !/library/.test(i.text)));
	}
});

test('another parameter in a sweep brings its own value and unit', () => {
	const P = [{ name: 'H', value: 1, unit: 'um' }, { name: 't', value: 0.22, unit: 'um' }, { name: 'n', value: 3, unit: '1' }, { name: 'f', value: null, unit: 'Hz' }];
	const a: SweepAxisDef = { param: 'H', mode: 'values', values: ['1', '2'], start: '1', stop: '4', n: 7, unit: 'um' };
	assert.deepEqual(otherParam(a, 't', P), { ...a, param: 't', values: ['0.22'], start: '', stop: '' });
	assert.deepEqual(otherParam(a, 'n', P), { ...a, param: 'n', values: ['3'], unit: '', start: '', stop: '' });
	assert.deepEqual(otherParam(a, 'f', P).values, []);
	assert.equal(otherParam(a, 'H', P).values.length, 2);
	// typed before the parameter was chosen
	assert.deepEqual(otherParam({ ...a, param: '' }, 't', P).values, ['1', '2']);
});

test('a name is typed as it is shown, with its blanks, alone or between others', () => {
	const known = ['air.bottom#3 in layer port_1', 'bottom edge of tsv.edge in layer wafer', 'plate'];
	assert.deepEqual(splitNames('air.bottom#3 in layer port_1', known), ['air.bottom#3 in layer port_1']);
	assert.deepEqual(splitNames(' lu.top, air.bottom#3  in layer port_1 plate', known), ['lu.top', 'air.bottom#3 in layer port_1', 'plate']);
	assert.deepEqual(splitNames('air.bottom#3 in layer port_2', known), ['air.bottom#3', 'in', 'layer', 'port_2']);
	assert.deepEqual(splitNames('a b,c', []), ['a', 'b', 'c']);
});
