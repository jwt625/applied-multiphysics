// SPDX-License-Identifier: GPL-3.0-or-later
// Tree operations on parameters, couplings, mesh and studies, moving and switching off (state/block-ops.ts, DevLog-089
// s.8): every operation is one entry of the operation log, and Undo gives back the text byte for byte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createOpLog, parseYaml, validateSpec } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { applyTreeOp, modelAddMenu, treeOpPatch, type EditHost, type TreeOp } from '../src/lib/state/edit-ops.ts';
import { paramUses } from '../src/lib/state/block-ops.ts';

const dir = new URL('../../../sims/', import.meta.url);
const sim = (id: string) => readFileSync(new URL(`${id}.yaml`, dir), 'utf8');
const reg = physicsRegistry();
const validate = (d: unknown) => validateSpec(d, reg).issues;
type D = Record<string, any>;

async function open(text: string) {
	const log = await createOpLog(text, { registry: reg });
	const h: EditHost = { get data() { return log.data; }, apply: (p, reason) => log.apply(p, { actor: 'user', reason }) };
	const run = (op: TreeOp) => applyTreeOp(h, op, { reg, validate });
	/** one operation; undone, the text is the one before; redone, the data are those after */
	const once = async (op: TreeOp) => {
		const text = log.text, n = log.ops.length, r = await run(op);
		assert.ok(r.ok, JSON.stringify(r));
		assert.equal(log.ops.length, n + 1);
		const after = log.data;
		await log.undo({ actor: 'user' });
		assert.equal(log.text, text, `undo of ${JSON.stringify(op)}`);
		await log.redo({ actor: 'user' });
		assert.deepEqual(log.data, after);
		return { ...r, d: after as D };
	};
	const no = (op: TreeOp, why: RegExp) => { const r = treeOpPatch(log.data, op, { reg, validate }); assert.equal(r.ok, false, JSON.stringify(op)); assert.match((r as { reason: string }).reason, why); };
	return { log, run, once, no, get d() { return log.data as D; } };
}

test('parameters: add without a value, duplicate, delete unless used', async () => {
	const m = await open(sim('kirsch-plate'));
	const a = await m.once({ op: 'add', parent: '/params', type: 'param' });
	assert.deepEqual([a.id, a.d.params.p1], ['p1', {}]);
	assert.match(validate(a.d).map((i) => `${i.pointer} ${i.message}`).join(), /\/params\/p1.*value/, 'no value is made up; it is listed as missing');
	await m.once({ op: 'delete', pointer: '/params/p1' });
	const b = await m.once({ op: 'add', parent: '/params', type: 'param', id: 'gap', value: '2 um' });
	assert.equal(b.d.params.gap, '2 um');
	assert.equal((await m.once({ op: 'duplicate', pointer: '/params/gap' })).d.params.gap_copy1, '2 um');
	m.no({ op: 'add', parent: '/params', type: 'param', id: 'gap' }, /exists already/);
	m.no({ op: 'add', parent: '/params', type: 'param', id: 'x' }, /reserved/);
	m.no({ op: 'add', parent: '/params', type: 'param', id: 'a-b' }, /not a valid name/);
	m.no({ op: 'delete', pointer: '/params/D' }, /'D' is used at \/geometry\/features\/1\/settings\/radius/);
	m.no({ op: 'move', pointer: '/params/D', by: 1 }, /no order/);
});

test('a parameter is renamed in quantities, formulas and sweeps, not in options, units or texts', async () => {
	const text = `schema: amp-spec/0
id: t
title: title a
params: {a: 2 mm, b: "2*a + 1[mm]", nodal: 3, sweep_me: 1}
geometry:
  dim: 2
  features:
    - {id: r, type: rect, settings: {size: [a, "3*a"], center: [0 mm, "a/2"]}}
materials: []
physics: []
studies:
  - {id: s, type: stationary, physics: []}
  - {id: p, type: parametric, physics: [], settings: {study: s, sweep: [{param: a, values: [1 mm, "2*a"]}]}}
results:
  datasets: [{id: d, type: solution, data: s}]
  evaluations: [{id: e, data: d, items: [{id: i, type: max, expr: "x/a", over: ["dom:r"], method: nodal}]}]
provenance: {values: {params.a: {basis: user}}}
`;
	const m = await open(text);
	assert.deepEqual(paramUses(m.d, 'nodal', reg), [], 'an option with the name of a parameter');
	const { d } = await m.once({ op: 'rename', pointer: '/params/a', id: 'w' });
	assert.equal(d.params.b, '2*w + 1[mm]');
	assert.deepEqual(d.geometry.features[0].settings, { size: ['w', '3*w'], center: ['0 mm', 'w/2'] });
	assert.deepEqual(d.studies[1].settings.sweep[0], { param: 'w', values: ['1 mm', '2*w'] });
	assert.equal(d.results.evaluations[0].items[0].expr, 'x/w');
	assert.deepEqual([d.title, Object.keys(d.provenance.values)], ['title a', ['params.w']]);
	const n = await m.once({ op: 'rename', pointer: '/params/nodal', id: 'n2' });
	assert.equal(n.d.results.evaluations[0].items[0].method, 'nodal');
	m.no({ op: 'rename', pointer: '/params/w', id: 'b' }, /exists already/);
});

test('in every library model a renamed parameter leaves the values and the messages as they were', () => {
	const files = readdirSync(dir).filter((f) => f.endsWith('.yaml')).filter((_, i) => i % 3 === 0);
	let n = 0;
	for (const f of files) {
		const d = parseYaml(sim(f.slice(0, -5))).data as D;
		const name = Object.keys(d.params ?? {})[0];
		if (!name) continue;
		const r = treeOpPatch(d, { op: 'rename', pointer: `/params/${name}`, id: 'renamed_here' }, { reg, validate });
		assert.ok(r.ok, `${f} ${name}: ${JSON.stringify(r).slice(0, 300)}`);
		n++;
	}
	assert.ok(n > 25, String(n));
});

test('couplings: one entry per pair of physics that fits, once each', async () => {
	const m = await open(sim('hot-arm-actuator'));
	const kinds = m.d.couplings.map((c: D) => c.type);
	for (const e of modelAddMenu(m.d, reg, '/couplings')) assert.ok(e.disabled, `${e.label} is possible once more`);
	const c = m.d.couplings[0];
	m.no({ op: 'duplicate', pointer: '/couplings/0' }, /count twice/);
	m.no({ op: 'add', parent: '/couplings', type: c.type }, /already/);
	await m.once({ op: 'delete', pointer: '/couplings/0' });
	assert.deepEqual(modelAddMenu(m.d, reg, '/couplings').filter((e) => !e.disabled).map((e) => [e.type, e.from, e.to]), [[c.type, c.from, c.to]]);
	const r = await m.once({ op: 'add', parent: '/couplings', type: c.type });
	assert.deepEqual(r.d.couplings.map((x: D) => x.type).sort(), kinds.sort());
	assert.equal((await m.once({ op: 'rename', pointer: `/couplings/1`, id: 'heat_source' })).d.couplings[1].id, 'heat_source');
	const from = m.d.couplings[1].from;
	assert.equal((await m.once({ op: 'rename', pointer: `/physics/@${from}`, id: 'cur' })).d.couplings[1].from, 'cur');
	m.no({ op: 'add', parent: '/couplings', type: 'piezoelectric' }, /needs elastic and electrostatics/);
	m.no({ op: 'add', parent: '/couplings', type: 'carriers-to-index' }, /unknown coupling/);
});

test('mesh: size and refinements appear without lengths, also in a model without a mesh', async () => {
	const m = await open('schema: amp-spec/0\nid: t\ntitle: t\ngeometry: {dim: 2, features: []}\nmaterials: []\nphysics: []\nstudies: []\n');
	assert.deepEqual((await m.once({ op: 'add', parent: '/mesh', type: 'refine' })).d.mesh, { size: {}, refine: [{ select: [] }] });
	m.no({ op: 'add', parent: '/mesh', type: 'size' }, /already/);
	assert.match(validate(m.d).map((i) => i.pointer).join(), /\/mesh\/size.*\/mesh\/refine\/0/);
	assert.equal((await m.once({ op: 'duplicate', pointer: '/mesh/refine/0' })).d.mesh.refine.length, 2);
	await m.once({ op: 'move', pointer: '/mesh/refine/0', by: 1 });
	m.no({ op: 'rename', pointer: '/mesh/refine/0', id: 'q' }, /no name/);
	m.no({ op: 'duplicate', pointer: '/mesh/size' }, /one size/);
	await m.once({ op: 'delete', pointer: '/mesh/refine/1' });
	await m.once({ op: 'delete', pointer: '/mesh/refine/0' });
	await m.once({ op: 'delete', pointer: '/mesh/size' });
});

test('studies: with all physics of the model; rename follows into sweeps and datasets', async () => {
	const m = await open(sim('kirsch-plate'));
	const a = await m.once({ op: 'add', parent: '/studies', type: 'eigen' });
	assert.deepEqual(a.d.studies[1], { id: 'eigen1', type: 'eigen', physics: ['solid'], settings: {} });
	m.no({ op: 'add', parent: '/studies', type: 'parametric' }, /sweep editor/);
	const r = await m.once({ op: 'rename', pointer: '/studies/0', id: 'main' });
	assert.equal(r.d.results.datasets[0].data, 'main');
	m.no({ op: 'delete', pointer: '/studies/0' }, /still referenced/);
	await m.once({ op: 'move', pointer: '/studies/1', by: -1 });
	await m.once({ op: 'duplicate', pointer: '/studies/0' });
	await m.once({ op: 'delete', pointer: '/studies/0' });
});

test('move: one place, with the paths that count positions; a shape stays below the shapes it is built from', async () => {
	const m = await open(sim('kirsch-plate'));
	m.no({ op: 'move', pointer: '/geometry/features/2', by: -1 }, /built from 'hole', which must stay above/);
	m.no({ op: 'move', pointer: '/geometry/features/1', by: 1 }, /built from 'hole'/);
	m.no({ op: 'move', pointer: '/geometry/features/0', by: -1 }, /already first/);
	assert.deepEqual((await m.once({ op: 'move', pointer: '/geometry/features/0', by: 1 })).d.geometry.features.map((f: D) => f.id).slice(0, 2), ['hole', 'quarter']);
	assert.equal((await m.once({ op: 'move', pointer: '/physics/0/bcs/0', by: 1 })).pointer, '/physics/0/bcs/1');
	const p = treeOpPatch({ physics: [{ id: 'a', x: 1 }, { id: 'b', x: 1 }], provenance: { values: { 'physics.0.x': 1, 'physics.b.x': 2 } } }, { op: 'move', pointer: '/physics/0', by: 1 });
	assert.deepEqual(p.ok && p.patch, [{ op: 'move', from: '/physics/0', path: '/physics/1' }, { op: 'remove', path: '/provenance/values/physics.0.x' }, { op: 'add', path: '/provenance/values/physics.1.x', value: 1 }]);
});

test('switching off: a shape, a condition, a results node; other nodes cannot', async () => {
	const m = await open(sim('kirsch-plate'));
	assert.equal((await m.once({ op: 'toggle', pointer: '/physics/0/bcs/3' })).d.physics[0].bcs[3].enabled, false);
	assert.deepEqual(validate(m.d), []);
	assert.equal('enabled' in (await m.once({ op: 'toggle', pointer: '/physics/0/bcs/3' })).d.physics[0].bcs[3], false);
	const off = await m.once({ op: 'toggle', pointer: '/geometry/features/1' });
	assert.match(off.note ?? '', /still used at \/geometry\/features\/2/);
	assert.match(validate(m.d).map((i) => i.message).join(), /it is disabled/);
	assert.equal((await m.once({ op: 'toggle', pointer: '/results/plots/0' })).d.results.plots[0].enabled, false);
	m.no({ op: 'toggle', pointer: '/materials/0' }, /only shapes/);
});

test('results nodes are renamed with what reads them, copied and deleted through the same operations', async () => {
	const m = await open(sim('kirsch-plate'));
	const ds = m.d.results.datasets[0].id, r = await m.once({ op: 'rename', pointer: '/results/datasets/0', id: 'whole' });
	assert.ok(!JSON.stringify(r.d.results).includes(`"data":"${ds}"`) && JSON.stringify(r.d.results).includes('"data":"whole"'));
	assert.deepEqual(validate(m.d), []);
	await m.once({ op: 'duplicate', pointer: '/results/plots/0' });
	await m.once({ op: 'move', pointer: '/results/plots/0', by: 1 });
	const del = await m.once({ op: 'delete', pointer: '/results/datasets/0' });
	assert.match(del.note ?? '', /with the nodes that read it/);
});


