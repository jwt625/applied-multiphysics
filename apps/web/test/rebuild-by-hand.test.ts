// SPDX-License-Identifier: GPL-3.0-or-later
// What someone who builds a model by hand meets: one picture per plot, values as typed, plain names, names left red, and a
// mesh that would fill the memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { physicsRegistry } from '@amp/physics';
import { activeData, applyPatch, parseYaml, specJsonSchema, validateSpec } from '@amp/spec';
import { MANY, meshEstimate, tooMany } from '../src/lib/engine/mesh-estimate.ts';
import { isLarge, meshFault } from '../src/lib/engine/picture-says.ts';
import { COUPLINGS, PHYSICS, plainType, STUDIES } from '../src/lib/icons/map.ts';
import { SchemaWalker } from '../src/lib/schema/form.ts';
import { usesOf } from '../src/lib/state/delete-uses.ts';
import { deleteNodePatch, modelAddMenu } from '../src/lib/state/edit-ops.ts';
import { alone, leaveOpen } from '../src/lib/state/first-choice.ts';
import { friendlyIssues } from '../src/lib/state/issues.ts';
import { openItems } from '../src/lib/state/open-items.ts';
import { shownText, structureFromText } from '../src/lib/ui/field-values.ts';
import { hintOf, nameChoices } from '../src/lib/ui/names.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = any;
const reg = physicsRegistry(), dir = new URL('../../../sims/', import.meta.url);
const sims = readdirSync(dir).filter((x) => x.endsWith('.yaml')).map((f) => ({ f, d: parseYaml(readFileSync(new URL(f, dir), 'utf8')).data as M }));

test('a surface added to a plot that has one is the one that is drawn', () => {
	const d = { results: { plots: [{ id: 'p', type: 'plot3d', items: [{ id: 'a', type: 'surface' }, { id: 'b', type: 'deformation' }, { id: 'c', type: 'volume', enabled: false }] }] } };
	const r = alone(d, '/results/plots/0/items/3', 'volume');
	assert.deepEqual(r.ids, ['a']);
	assert.equal((applyPatch(d, r.ops).doc as M).results.plots[0].items[0].enabled, false);
	assert.deepEqual(alone(d, '/results/plots/0/items/3', 'streamline').ops, []);
	assert.deepEqual(alone({ results: { plots: [{ id: 'p', type: 'plot1d', items: [{ id: 'a', type: 'surface' }] }] } }, '/results/plots/0/items/1', 'surface').ops, []);
});

test('a new cut point has no place yet, a new slice through the middle stands at 0', () => {
	const mesh = { entities: { domains: [{}], boundaries: [{}] } } as never;
	assert.deepEqual(leaveOpen({ id: 'p', type: 'cutpoint', points: [['1 mm', '1 mm']] }, mesh)!.points, []);
	assert.deepEqual(leaveOpen({ id: 's', type: 'slice', at: [{ value: 4.3e-16, unit: 'mm' }] }, mesh)!.at, [{ value: 0, unit: 'mm' }]);
	assert.deepEqual(leaveOpen({ id: 's', type: 'slice', at: [{ value: 0.5, unit: 'mm' }] }, mesh)!.at, [{ value: 0.5, unit: 'mm' }]);
});

test('lists read as they are typed, and mean the same when they are typed again', () => {
	assert.equal(shownText(['32 s']), '32 s'); assert.equal(shownText(['f0', '2*f0']), 'f0, 2*f0'); assert.equal(shownText([{ value: 0.5, unit: 'mm' }]), '0.5 mm'); assert.equal(shownText([0, 1, 2]), '0, 1, 2');
	assert.equal(shownText([['-a/2', '0 um'], ['a/2', '0 um']], true, { dim: 'm', point: true, n: 2 }), '[-a/2, 0 um], [a/2, 0 um]');
	// what the short form would change stays as it is in the file
	for (const x of [['true', 'x'], { a: [1, 2] }, ['a: b'], []]) assert.equal(shownText(x), JSON.stringify(x));
	const w = new SchemaWalker(specJsonSchema(reg) as M);
	let n = 0, file = 0;
	const walk = (d: M, p: string, v: M, where: string): void => {
		if (v === null || typeof v !== 'object') return;
		const s = w.at(d, p), k = s ? w.widget(s) : null;
		if (s && k?.kind === 'snippet' && !/^\/(physics|studies|couplings|materials|geometry\/features|results\/\w+|results\/\w+\/\d+\/items|physics\/\d+\/bcs)$/.test(p)) {
			const it = k.items ? { ...k.items, n: k.items.n ?? Number(d.geometry?.dim ?? 2) } : undefined, t = shownText(v, s.type === 'array', it);
			n++; if (t === JSON.stringify(v)) file++;
			else assert.equal(shownText(structureFromText(t, s.type === 'array', it), s.type === 'array', it), t, `${where} ${p}`);
		}
		for (const [x, y] of Object.entries(v)) walk(d, `${p}/${x.replace(/~/g, '~0').replace(/\//g, '~1')}`, y, where);
	};
	for (const { f, d } of sims) for (const k of ['geometry', 'physics', 'couplings', 'studies', 'results']) walk(d, `/${k}`, d[k], f);
	assert.ok(n > 400 && file < n / 3, `${n} lists, ${file} as in the file`);
});

test('physics, studies and couplings have one name in menus and forms', () => {
	assert.equal(plainType('phys', 'em-modes'), PHYSICS['em-modes']!.full); assert.equal(plainType('study', 'eigen'), STUDIES.eigen); assert.equal(plainType('coupling', 'joule-heating'), COUPLINGS['joule-heating']!.label); assert.equal(plainType('feature', 'rect'), 'rect');
	const d = { geometry: { dim: 2, features: [] }, physics: [{ id: 'ec', type: 'currents' }, { id: 'ht', type: 'heat' }], materials: [], studies: [] };
	const say = (at: string) => modelAddMenu(d, reg, at).map((e: M) => e.label);
	for (const k of ['physics', 'study', 'coupling'] as const) { const l = reg.list(k).map((r) => plainType(k === 'physics' ? 'phys' : k, r.type)); assert.equal(new Set(l).size, l.length, l.join('; ')); }
	for (const at of ['/physics', '/studies', '/couplings']) { const l = say(at); assert.ok(l.length > 1, at); assert.ok(l.every((x: string) => /^[A-Z]/.test(x)), `${at}: ${l.join('; ')}`); }
});

test('messages name the entry and the field', () => {
	assert.deepEqual(friendlyIssues([{ dotted: 'physics.ht.bcs.src.settings.Q', message: 'no value yet' }, { dotted: '', message: 'x' }], null), ['src, Q: no value yet', 'model: x']);
	const no = openItems({ data: { geometry: { dim: 2, features: [{ id: 'a', type: 'rect' }] }, physics: [{ id: 'ht', type: 'heat', select: [] }] }, reg, issues: [], study: null, typed: new Map([['/physics/0/select', ['colar']], ['/physics/4/select', ['gone']]]) });
	assert.equal(no.filter((x) => x.key === 'typed').length, 1); assert.match(no.find((x) => x.key === 'typed')!.text, /^ht: colar is no name/);
});

test('boxes that need it say what is typed; the columns of a table are offered', () => {
	assert.match(hintOf('/physics/0/settings/azimuthal'), /around the axis/); assert.match(hintOf('/geometry/features/2/settings/angle'), /15 deg/); assert.equal(hintOf('/geometry/features/2/settings/size'), '');
	const d = { results: { evaluations: [{ id: 'e', items: [{ id: 'R', label: 'Reflectance' }, { id: 'T' }] }], tables: [{ id: 't', from: 'e' }], plots: [{ id: 'p', items: [{ id: 'g', type: 'tablegraph', table: 't' }] }] } };
	assert.deepEqual(nameChoices(d, reg, '/results/plots/0/items/0/columns'), [{ id: 'R', label: 'R, Reflectance' }, { id: 'T', label: 'T' }]);
});

test('a deleted extrusion or turned body takes the names of its parts with it', () => {
	let n = 0;
	for (const { f, d } of sims) (d.geometry?.features ?? []).forEach((x: M, i: number) => {
		if (x.type !== 'extrude' && x.type !== 'revolve') return;
		const r = deleteNodePatch(d, `/geometry/features/${i}`, reg, true);
		if (!r.ok) return;
		const left = JSON.stringify((applyPatch(d, r.patch).doc as M).physics), ids: string[] = x.type === 'revolve' ? [x.id] : (x.settings.layers ?? []).map((l: M, k: number) => String(l.id ?? `L${k}`));
		for (const id of ids) assert.ok(!new RegExp(`"(dom|bnd):[\\w-]+\\.${id.replace(/[^\w-]/g, '')}["#.]`).test(left), `${f}: ${id} is left`);
		n++;
	});
	assert.ok(n > 20, String(n)); void usesOf;
});

test('a mesh that would fill the memory is known before it is built; no model of the library is stopped', () => {
	for (const { f, d } of sims) { const n = meshEstimate(activeData(d) as M); assert.ok((n > 0 || d.geometry.dim === 2) && n < MANY / 2, `${f}: ${n}`); }
	const d: M = { params: { h: { value: 1, unit: 'mm' } }, geometry: { dim: 3, features: [{ id: 'r', type: 'box', settings: { size: ['40 mm', '20 mm', '10 mm'], center: ['0 mm', '0 mm', '0 mm'] } }] }, mesh: { size: { hmax: 'h' } } };
	assert.equal(tooMany(meshEstimate(d)), '');
	d.params.h.unit = 'um';
	const why = tooMany(meshEstimate(d));
	assert.match(why, /about (\d+ million|1e\d+) elements$/); assert.ok(isLarge([why])); assert.equal(meshFault({ auto: why }), '');
	const fine = { ...d, params: { h: { value: 1, unit: 'mm' } }, mesh: { size: { hmax: 'h' }, refine: [{ select: ['dom:r'], h: '1 um' }] } };
	assert.ok(isLarge([tooMany(meshEstimate(fine))]));
	void validateSpec;
});

test('a value that a time study needs is said by its name, not by its place in a file', () => {
	const data = { geometry: { dim: 2, features: [{ id: 'p', type: 'rect', settings: { size: ['1 mm', '1 mm'] } }] }, materials: [], physics: [{ id: 'ht', type: 'heat', select: ['dom:p'] }], studies: [{ id: 't', type: 'time', physics: ['ht'] }] };
	const said = openItems({ data, reg: physicsRegistry(), study: 't', issues: [], ready: () => ({ ok: false, reasons: ['physics.ht.settings.T0 is required by the time study (initial temperature), or startFrom in that study'] }) } as never).map((i) => i.text);
	assert.ok(said.includes('ht: T0 missing for the time study (initial temperature), or start it from another study'), said.join('\n'));
});
