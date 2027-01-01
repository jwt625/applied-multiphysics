// SPDX-License-Identifier: GPL-3.0-or-later
// The number of elements that is estimated before a mesh is built, against the number that is built: every way a size can be
// made finer. Never below a third of the real one. AMP_TABLE=1 prints the table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { countFromSpec, countOf, meshFromSpec } from '@amp/mesh/spec';
import { DEFAULT_MAX_NODES, DEFAULT_MAX_VERTICES } from '@amp/mesh';
import { boxMesh, boxMeshLimit } from '@amp/physics/common/mesh';
import { isLarge, isOver } from '../src/lib/engine/picture-says.ts';
import { activeData, parseYaml, resolveParams, resolveQuantity, units } from '@amp/spec';
import { physicsRegistry, prepareRun, studyUse } from '@amp/physics';
import { meshEstimate, meshPlan, tooMany } from '../src/lib/engine/mesh-estimate.ts';
import { couplingsFor, defaultModel, FIRST_PICKS, physicsFor } from '../src/lib/state/setup.ts';
import { SPACES } from '../src/lib/state/new-model.ts';

type M = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const mm = (...v: number[]) => v.map((x) => `${x} mm`);
const box = (id: string, size: number[], center = [0, 0, 0]) => ({ id, type: 'box', settings: { size: mm(...size), center: mm(...center) } });
const rect = (id: string, size: number[], center = [0, 0]) => ({ id, type: 'rect', settings: { size: mm(...size), center: mm(...center) } });
const rod = { id: 'rod', type: 'cylinder', settings: { radius: '5 mm', height: '4 mm', base: mm(0, 0, 0), axis: 'z' } };
const ext = (layers: M[]) => ({ id: 'ex', type: 'extrude', settings: { layers } });
const model = (dim: number, features: M[], size: M, refine: Array<[string, number | string]> = [], params: M = {}): M => ({ params, geometry: { dim, features }, mesh: { size: Object.fromEntries(Object.entries(size).map(([k, v]) => [k, typeof v === 'number' && k !== 'grading' && k !== 'maxLayerAspect' ? `${v} mm` : v])), ...(refine.length ? { refine: refine.map(([s, h]) => ({ select: [s], h: typeof h === 'number' ? `${h} mm` : h })) } : {}) } });

const block = [box('b', [40, 20, 10])], plate = [rect('p', [10, 10]), ext([{ id: 'L', sketch: ['p'], thickness: '3 mm' }])];
const CASES: Record<string, M> = {
	'block': model(3, block, { hmax: 1 }),
	'block, refined body': model(3, block, { hmax: 5 }, [['dom:b', 0.5]]),
	'block, refined face': model(3, block, { hmax: 2 }, [['bnd:b.xmax', 0.02]]),
	'block, refined face, growth 0.1': model(3, block, { hmax: 2, grading: 0.1 }, [['bnd:b.xmax', 0.02]]),
	'block, refined body, hmin': model(3, block, { hmax: 5, hmin: 1 }, [['dom:b', 0.1]]),
	'block, cells along z': model(3, block, { hmax: 2, hmaxZ: 0.1 }),
	'two blocks with a gap, one refined': model(3, [box('b', [10, 10, 10]), box('c', [10, 10, 1], [30, 0, 0])], { hmax: 2 }, [['dom:c', 0.25]]),
	'array of blocks, refined': model(3, [box('b', [2, 2, 2]), { id: 'a', type: 'array', settings: { input: 'b', count: 5, step: mm(3, 0, 0) } }], { hmax: 1 }, [['dom:b', 0.2]]),
	'cylinder': model(3, [rod], { hmax: 0.8 }),
	'cylinder, refined side': model(3, [rod], { hmax: 1 }, [['bnd:rod.side', 0.1]]),
	'cylinder, refined top': model(3, [rod], { hmax: 1 }, [['bnd:rod.top', 0.2]]),
	'extrusion, refined top': model(3, plate, { hmax: 1 }, [['bnd:p.L.top', 0.2]]),
	'extrusion, refined body': model(3, plate, { hmax: 1 }, [['dom:p.L', 0.2]]),
	'extrusion, refined wall': model(3, plate, { hmax: 1 }, [['bnd:p.left.L', 0.02]]),
	'thin layer, cells at most 10 times as wide as high': model(3, [rect('p', [5, 5]), ext([{ id: 'thin', sketch: ['p'], thickness: '0.02 mm' }, { id: 'L', sketch: ['p'], thickness: '2 mm' }])], { hmax: 1, maxLayerAspect: 10 }),
	'stack, a strip on a plate, refined': model(3, [rect('p', [10, 10]), rect('s', [0.2, 10]), ext([{ id: 'low', sketch: ['p'], thickness: '1 mm' }, { id: 'up', sketch: ['s'], thickness: '0.2 mm', nz: 3 }])], { hmax: 1 }, [['dom:s.up', 0.05]]),
	'plate with a wide cut, extruded, refined': model(3, [rect('p', [10, 10]), rect('c', [9.6, 9.6]), { id: 'd', type: 'difference', settings: { base: 'p', tools: ['c'] } }, ext([{ id: 'L', sketch: ['d'], thickness: '1 mm' }])], { hmax: 1 }, [['dom:d.L', 0.1]]),
	'common part of two plates, extruded': model(3, [rect('p', [10, 10]), rect('c', [10, 10], [9, 9]), { id: 'd', type: 'intersection', settings: { inputs: ['p', 'c'] } }, ext([{ id: 'L', sketch: ['d'], thickness: '1 mm' }])], { hmax: 0.1 }),
	'turned body with a hole': model(3, [rect('p', [3, 4], [3, 0]), rect('c', [2.8, 3.8], [3, 0]), { id: 'd', type: 'difference', settings: { base: 'p', tools: ['c'] } }, { id: 't', type: 'revolve', settings: { sketch: ['d'] } }], { hmax: 0.3 }),
	'turned body': model(3, [rect('p', [3, 4], [3, 0]), { id: 't', type: 'revolve', settings: { sketch: ['p'] } }], { hmax: 0.5 }),
	'turned body, refined wall': model(3, [rect('p', [3, 4], [3, 0]), { id: 't', type: 'revolve', settings: { sketch: ['p'] } }], { hmax: 1 }, [['bnd:p.right', 0.02]]),
	'flat': model(2, [rect('p', [10, 10])], { hmax: 0.1 }),
	'flat, refined body': model(2, [rect('p', [10, 10])], { hmax: 1 }, [['dom:p', 0.1]]),
	'flat, refined edge': model(2, [rect('p', [10, 10])], { hmax: 1 }, [['bnd:p.left', 0.005]]),
	'flat, refined edge, growth 1': model(2, [rect('p', [10, 10])], { hmax: 1, grading: 1 }, [['bnd:p.left', 0.005]]),
	'flat, refined point': model(2, [rect('p', [10, 10])], { hmax: 1 }, [['pnt:p.p0', 0.0001]]),
	'flat, small holes': model(2, [rect('p', [10, 10], [5, 5]), { id: 'c', type: 'circle', settings: { center: mm(0.5, 1), radius: '0.02 mm' } }, { id: 'a', type: 'array', settings: { input: 'c', count: 30, step: mm(0.3, 0) } }, { id: 'd', type: 'difference', settings: { base: 'p', tools: ['a'] } }], { hmax: 1 }),
	'flat, hmin': model(2, [rect('p', [10, 10])], { hmax: 1, hmin: 0.1 }, [['bnd:p.left', 0.005]]),
	'flat, a thin film': model(2, [rect('p', [10, 2], [0, 1]), rect('f', [10, 0.01], [0, -0.005])], { hmax: 1 }),
	'flat, array of small bodies': model(2, [rect('p', [0.05, 0.05]), { id: 'a', type: 'array', settings: { input: 'p', count: 30, step: mm(0.15, 0) } }, rect('q', [6, 6], [1.9, 1.9]), { id: 'd', type: 'difference', settings: { base: 'q', tools: ['a'], keepTools: true } }], { hmax: 1 }),
	'extrusion, size from a parameter': model(3, plate, { hmax: 'h' }, [['dom:p.L', 'h/4']], { h: { value: 1, unit: 'mm' } }),
	'size from a parameter': model(2, [rect('p', [10, 10])], { hmax: 'h/5' }, [['dom:p', 'h/10']], { h: { value: 1, unit: 'mm' } }),
};
test('what is estimated is at least a third of what is built, for every way to make a mesh finer', () => {
	const rows: M[] = [], low: string[] = [];
	for (const [name, d] of Object.entries(CASES)) { let e = 0, n = 0; try { e = countFromSpec(d); n = meshFromSpec(d).cells.domain.length; } catch (x) { low.push(`${name}: ${(x as Error).message}`); continue; } rows.push({ name, estimated: Math.round(e), built: n, ratio: Number((e / n).toFixed(2)) }); if (e < n / 3 || e > 3 * n) low.push(`${name}: ${Math.round(e)} for ${n}`); }
	if (process.env.AMP_TABLE) console.table(rows);
	assert.deepEqual(low, []);
});

test('a box, a top face and a thin layer that are refined ask before they fill the memory; what is flat never asks', () => {
	const near = (d: M, n: number) => { const e = meshEstimate(d); assert.ok(e > n / 1.3 && e < n * 1.3, `${Math.round(e)} for ${n}`); };
	near(model(3, block, { hmax: 5 }, [['dom:b', 0.25]]), 512000);
	near(model(3, plate, { hmax: 1 }, [['bnd:p.L.top', 0.1]]), 450873);
	near(model(3, [rect('p', [10, 10]), ext([{ id: 'thin', sketch: ['p'], thickness: '0.01 mm' }, { id: 'L', sketch: ['p'], thickness: '3 mm' }])], { hmax: 1, maxLayerAspect: 10 }), 601692);
	const um = meshEstimate(model(3, block, { hmax: 5 }, [['dom:b', 0.05]]));
	assert.equal(tooMany(um), 'the mesh size of the model gives about 64 million elements');
	const flat = model(2, [rect('p', [40, 20])], { hmax: 0.001 });
	assert.equal(tooMany(meshEstimate(flat)), '');
	assert.throws(() => meshFromSpec(flat), /at most 500,000 can be built in a sketch; use a larger element size/);
	assert.throws(() => meshFromSpec(model(2, [rect('p', [40, 20])], { hmax: 1 }, [['bnd:p.left', 0.000001]])), /at most 500,000 can be built in a sketch; use a larger element size/);
});

test('the solve that splits a block into tetrahedra is estimated with them', async () => {
	const reg = physicsRegistry();
	for (const main of ['heat', 'elastic']) {
		const d = defaultModel({ ...FIRST_PICKS, space: '3d', main, study: 'stationary', couplings: [] }, reg) as M, built = (await prepareRun({ spec: d, physicsId: d.physics[0].id, studyId: d.studies[0].id } as never)).mesh.cells.domain.length;
		const e = meshEstimate(d, { study: d.studies[0].id });
		assert.ok(e >= built / 3 && e <= 3 * built, `${main}: ${e} for ${built}`);
	}
});

test('no model of the start page is asked', () => {
	const reg = physicsRegistry(), use = studyUse as never; let n = 0;
	for (const { id: space } of SPACES) for (const main of physicsFor(reg, space, use)) {
		const one = { ...FIRST_PICKS, space, main, couplings: [] as string[] };
		for (const p of [one, ...couplingsFor(one, reg, use).map((c) => ({ ...one, couplings: [c.type] }))]) { assert.equal(tooMany(meshEstimate(defaultModel(p, reg) as M, { study: '' })), '', `${space} ${main} ${p.couplings}`); n++; }
	}
	assert.ok(n > 20, String(n));
});

test('no model of the library is asked, and no point of its sweeps', () => {
	const dir = new URL('../../../sims/', import.meta.url), asked: string[] = []; let models = 0, points = 0, most = 0;
	for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
		const d = parseYaml(readFileSync(new URL(f, dir), 'utf8')).data as M; models++;
		const look = (m: M, study: string, what: string) => { const { cells: e, over } = meshPlan(activeData(m) as M, { study }); assert.equal(over, '', f); most = Math.max(most, e); if (tooMany(e)) asked.push(`${f} ${what}: ${Math.round(e)}`); };
		for (const st of d.studies ?? []) if (st.type !== 'parametric') look(d, st.id, st.id);
		for (const st of d.studies ?? []) if (st.type === 'parametric') {
			const scope = resolveParams(d.params).scope as never, si = (q: unknown) => { const r = resolveQuantity(q, scope); assert.ok(!r.na); return (r as { si: number }).si; };
			const axes: Array<[string, number[]]> = st.settings.sweep.map((a: M) => [a.param, a.values ? a.values.map(si) : Array.from({ length: a.range.n }, (_, i) => si(a.range.start) + ((si(a.range.stop) - si(a.range.start)) * i) / (a.range.n - 1))]);
			for (const at of axes.reduce<Array<Record<string, number>>>((all, [k, v]) => all.flatMap((o) => v.map((x) => ({ ...o, [k]: x }))), [{}])) {
				const params = { ...d.params };
				// in the unit that the dimension has in SI
				for (const [k, v] of Object.entries(at)) params[k] = { value: v, unit: units.formatUnit((scope as Map<string, { dim: never }>).get(k)!.dim) };
				look({ ...d, params }, st.settings.study, `${st.id} ${JSON.stringify(at)}`); points++;
			}
		}
	}
	assert.deepEqual(asked, []);
	if (process.env.AMP_TABLE) console.log({ models, points, most: Math.round(most) });
	assert.ok(models >= 297 && points > 200, `${models} ${points}`);
});

/** the start-page block */
const first = (h: number, main = 'heat'): M => { const d = defaultModel({ ...FIRST_PICKS, space: '3d', main, study: 'stationary', couplings: [] }, physicsRegistry()) as M; return { ...d, geometry: { dim: 3, features: [box(d.geometry.features[0].id, [40, 20, 10])] }, mesh: { size: { hmax: `${h} mm` } } }; };

test('what cannot be built is said with its number and the limit, and nobody can allow it', async () => {
	const d = first(0.13), p = meshPlan(d, { study: '' }), ask = meshPlan(first(0.2), { study: '' });
	assert.equal(p.over, 'this element size needs 22,022,000 elements, and at most 13,421,772 can be built in one block; use a larger element size'.replace('22,022,000', p.cells.toLocaleString('en-US')));
	assert.ok(isOver([p.over]) && !isLarge([p.over]));
	assert.ok(ask.over === '' && isLarge([tooMany(ask.cells)]), 'a smaller one is asked');
	await assert.rejects(async () => prepareRun({ spec: d, physicsId: d.physics[0].id, studyId: d.studies[0].id } as never), (e: Error) => e.message.replace(/^mesh: /, '') === p.over);
	// the limit of the block itself: 2^27 numbers, 60 for each cube
	const most = Math.floor(2 ** 27 / 60);
	assert.equal(boxMeshLimit(most, 'tet10'), null); assert.ok(boxMeshLimit(most + 1, 'tet10'));
	assert.throws(() => boxMesh({ x: [0, 1], y: [0, 1], z: [0, 1], nx: most + 1, ny: 1, nz: 1, cell: 'tet10' }), /at most 13,421,772 can be built in one block/);
});

test('just above the limit of a mesher is said, just below is built', () => {
	// two boxes side by side: nodes of the whole grid
	const two = (h: number, budget?: number): M => { const d = model(3, [box('b', [10, 10, 10]), box('c', [10, 10, 10], [10, 0, 0])], { hmax: h }, [['dom:b', h]]); return budget ? { ...d, mesh: { ...d.mesh, budget: { maxNodes: budget } } } : d; };
	// 198 x 99 x 99 cells have 1990000 nodes, 200 x 100 x 100 have 2050401
	assert.equal(DEFAULT_MAX_NODES, 2e6);
	assert.equal(countOf(two(10 / 99)).over, null); assert.equal(countOf(two(0.1)).over!.count, 201 * 101 * 101);
	assert.equal(meshPlan(two(0.1)).over, 'this element size needs 2,050,401 nodes, and at most 2,000,000 can be built in a grid of boxes; use a larger element size');
	assert.throws(() => meshFromSpec(two(0.1)), { message: countOf(two(0.1)).over!.message });
	assert.equal(meshFromSpec(two(1, 21 * 11 * 11)).cells.domain.length, 2000);
	assert.equal(countOf(two(1, 21 * 11 * 11)).over, null);
	assert.ok(countOf(two(1, 21 * 11 * 11 - 1)).over); assert.throws(() => meshFromSpec(two(1, 21 * 11 * 11 - 1)), { message: countOf(two(1, 21 * 11 * 11 - 1)).over!.message });
	// an extrusion: points of its sketch
	const plate3 = (h: number, budget?: number): M => { const d = model(3, [rect('p', [10, 10]), ext([{ id: 'L', sketch: ['p'], thickness: '3 mm', nz: 1 }])], { hmax: h }); return budget ? { ...d, mesh: { ...d.mesh, budget: { maxNodes: budget } } } : d; };
	// 1.1 points for each triangle of the area: 10 mm wide with 0.0225 mm gives 502 000, 0.0226 mm 497 000
	assert.equal(DEFAULT_MAX_VERTICES, 5e5);
	assert.equal(countOf(plate3(0.0226)).over, null);
	const over = countOf(plate3(0.0225)).over!; assert.ok(over.count > 5e5 && over.count < 5.1e5, String(over.count));
	assert.match(over.message, /^mesh: this element size needs (about 5\d0,000|more than 500,000) points, and at most 500,000 can be built in a sketch; use a larger element size$/);
	assert.throws(() => meshFromSpec(plate3(0.0225)), { message: over.message });
	const n = countOf(plate3(0.2, 1)).over!.count;
	// the points that are really set can be a few more than this look at the size field says: then the mesher stops with the same words
	assert.equal(countOf(plate3(0.2, Math.ceil(n))).over, null); assert.ok(meshFromSpec(plate3(0.2, Math.ceil(1.1 * n))).cells.domain.length > 1e4);
	assert.throws(() => meshFromSpec(plate3(0.2, Math.floor(n) - 1)), /can be built in a sketch/); assert.ok(countOf(plate3(0.2, Math.floor(n) - 1)).over);
	// a fine line that a coarse look misses, and a turned body
	assert.ok(countOf(model(3, plate, { hmax: 1 }, [['bnd:p.left.L', 0.00001]])).over);
	assert.ok(countOf(model(3, [rect('p', [3, 4], [3, 0]), { id: 't', type: 'revolve', settings: { sketch: ['p'] } }], { hmax: 0.005 })).over);
});

test('a very fine face of a box is in the count, however long the axis is beside it', () => {
	const cube = (h: number, f: number, more: M = {}): M => { const d = model(3, [box('b', [10, 10, 10])], { hmax: h, grading: 0.1, ...more }, [['bnd:b.xmax', f]]); return { ...d, mesh: { ...d.mesh, budget: { maxNodes: 1e7 } } }; };
	for (const d of [cube(1, 0.00001), cube(1, 0.0000001), cube(2, 0.00001, { grading: 0.3 }), cube(1, 0.00001, { hmin: 0.001 })]) assert.equal(countFromSpec(d), meshFromSpec(d).cells.domain.length);
	// asked about: 5.8 million tetrahedra for the solve, where the long axis once gave 2.7 million
	const d = cube(0.13, 0.00001), solve = meshEstimate({ ...d, physics: [{ id: 'ht', type: 'heat' }], studies: [{ id: 's', type: 'stationary', physics: ['ht'] }] }, { study: '' });
	assert.equal(solve, 6 * meshFromSpec(d).cells.domain.length);
	assert.match(tooMany(solve), /about 6 million elements$/);
	// so many planes that they are not listed
	const t = performance.now(), thin = countOf(model(3, [box('b', [10, 10, 10])], { hmax: 1 }, [['dom:b', 1e-6]]));
	assert.ok(thin.over && Math.abs(thin.cells / 1e21 - 1) < 0.01 && performance.now() - t < 500, String(thin.cells));
});
