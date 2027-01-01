// SPDX-License-Identifier: GPL-3.0-or-later
// The number of elements that is estimated before a mesh is built, against the number that is built: every way a size can be
// made finer. Never below a third of the real one. AMP_TABLE=1 prints the table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { countFromSpec, meshFromSpec } from '@amp/mesh/spec';
import { activeData, parseYaml, resolveParams, resolveQuantity, units } from '@amp/spec';
import { physicsRegistry, prepareRun, studyUse } from '@amp/physics';
import { MANY, meshEstimate, tooMany } from '../src/lib/engine/mesh-estimate.ts';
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
	assert.throws(() => meshFromSpec(flat), /exceed the budget/);
	assert.throws(() => meshFromSpec(model(2, [rect('p', [40, 20])], { hmax: 1 }, [['bnd:p.left', 0.000001]])), /exceed the budget/);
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
		const look = (m: M, study: string, what: string) => { const e = meshEstimate(activeData(m) as M, { study }); most = Math.max(most, e); if (tooMany(e)) asked.push(`${f} ${what}: ${Math.round(e)}`); };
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
