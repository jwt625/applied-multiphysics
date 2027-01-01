// SPDX-License-Identifier: GPL-3.0-or-later
// Mesh convergence of the values of a study (DevLog-092 s.8): order, extrapolated value and error against closed forms
// and published values; no order where there is none, with the reason; what a level will cost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams, runId, units } from '@amp/spec';
import { prepareRun, runStudy } from '@amp/physics';
import { tellFactor, withMemoryEstimate } from '../../../packages/physics/src/common/memory.ts';
import type { Mesh, Solution } from '@amp/spec/types';
import { evalTable } from '../src/lib/results/adapter.ts';
import { runStudies, type ResultTable } from '../src/lib/results/api.ts';
import { evalGroups, evalsOfTable } from '../src/lib/workbench/sweep-evals.ts';
import { memoryLimit } from '../src/lib/state/memory-limit.ts';
import { caseConvergence } from '../src/lib/post/accuracy.ts';
import { choices, costOf, DOF_LIMIT, orderOf, planLevels, referenceFor, resultOf, studyCsv, timeLeft, toldBytes, valuesOf, type MeshLevel, type MeshStudy } from '../src/lib/post/mesh-study.ts';

type Spec = Record<string, unknown> & { studies: Array<{ id: string; type: string; physics: string[] }>; params: Record<string, unknown> };
const yaml = (path: string) => parseYaml(readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8')).data;
const sim = (id: string) => yaml(`sims/${id}.yaml`) as Spec;
const refs = (path: string) => caseConvergence('', yaml(`eval/cases/${path}.yaml`) as Record<string, unknown>, '').refs;
const refOf = (path: string, metric: string): number => refs(path).find((r) => r.metric === metric)!.value;

const study = (levels: MeshLevel[], o: Partial<MeshStudy> = {}): MeshStudy => ({ status: 'done', levels, next: null, hs: levels.map((l) => l.h), reason: '', dim: 2, element: 2, time: false, startedAt: 0, nextAt: 0, spec: '', of: '', label: '', ...o });

async function solve(spec: Spec, hs = [1, 0.5, 0.25]): Promise<MeshStudy> {
	const st = spec.studies.find((s) => s.type !== 'parametric')!, levels: MeshLevel[] = [];
	let dim = 2;
	for (const h of hs) {
		const t0 = performance.now(), notes: string[] = [];
		const prep = await prepareRun({ spec, physicsId: st.physics[0]!, studyId: st.id, hFactor: h });
		notes.push(...((prep as { notes?: string[] }).notes ?? []));
		assert.ok(!notes.some((n) => /not nested/.test(n)));
		const sol = (await runStudy(prep, {})) as Solution, mesh = prep.mesh as Mesh;
		dim = mesh.dim;
		const run = { key: await runId(sol.run), solution: sol, mesh, params: resolveParams(spec.params as never).scope, studies: runStudies(spec, st.id), label: '' };
		const values: MeshLevel['values'] = {};
		for (const g of evalGroups(spec)) for (const [k, e] of Object.entries(evalsOfTable({ ...evalTable(spec, g.id, [run]), hash: '', ms: 0, cached: false } as ResultTable, g))) values[k] = { name: e.name, unit: e.unit, value: e.value, tip: '' };
		for (const [k, v] of Object.entries(sol.scalars)) values[k] = { name: k, unit: v.unit, value: v.value, tip: '' };
		const f = sol.steps?.kind === 'eigen' ? Array.from(sol.steps.values) : null, m = f?.map((_, k) => sol.scalars[`m_${k}`]?.value);
		levels.push({ h, dof: sol.stats.dof, cells: mesh.cells.domain.length, ms: performance.now() - t0, nested: true, factor: sol.stats.factorBytes ?? 0, values, ...(f ? { modes: { values: f, unit: 'Hz', ...(m!.every((x) => typeof x === 'number') ? { tags: m as number[] } : {}) } } : {}) });
	}
	return study(levels, { dim });
}
/** the exact value lies within the stated error of the finest mesh, and the errors fall with the printed order */
function agrees(m: MeshStudy, key: string, exact: number, order: [number, number], sharp = true) {
	const r = resultOf(m, key), f = valuesOf(m.levels, key).values as number[], fine = f.at(-1)!;
	assert.equal(r.why, '', key);
	assert.ok(r.order! >= order[0] && r.order! <= order[1], `${key}: order ${r.order}`);
	assert.ok(Math.abs(fine - exact) <= r.error!, `${key}: off by ${fine - exact}, stated ${r.error}`);
	const e = f.map((x) => Math.abs(x - exact));
	if (sharp) assert.ok(Math.abs(Math.log2(e[0]! / e[2]!) / 2 - r.order!) < 0.3, `${key}: errors ${e.join(' ')}, order ${r.order}`);
	return r;
}

test('heat: temperature at a point of the published plate', async () => {
	const m = await solve(sim('nafems-t4'));
	const r = agrees(m, 'eval:ev_std1/T_E', refOf('a/HT-01', 'T_E'), [2.5, 3.5]);
	assert.equal(r.note, '');
	assert.match(resultOf(m, 'T_max').why, /no longer changes/, 'a prescribed temperature has no order');
	assert.ok(m.levels.every((l) => l.factor > 0));
	const csv = studyCsv(m).trim().split('\n');
	assert.equal(csv.length, 1 + 3 * choices(m.levels).length);
	assert.ok(csv.slice(1).every((x) => x.split(',').length === csv[0]!.split(',').length));
});

test('elasticity: displacement and stress of a pipe under pressure', async () => {
	const m = await solve(sim('lame-cylinder'));
	agrees(m, 'eval:ev_std1/u_A', refOf('a/SM-21', 'DX_A'), [3.3, 4.3]);
	agrees(m, 'eval:ev_std1/sxx_A', -60, [1.8, 2.4]);   // the pressure at the bore, MPa
});

test('modes: frequencies of a cylindrical cavity, close ones told apart by their waves around the axis', async () => {
	const m = await solve(sim('cylinder-cavity-axisym'));
	const near = (exact: number, first: number): number => m.levels[0]!.modes!.values.findIndex((f) => Math.abs(f - exact) < first * exact);
	for (const id of ['f_TM010', 'f_TE111', 'f_TM011', 'f_TM110', 'f_TE211']) { const f = refOf('a/RF-21', id); agrees(m, `mode:${near(f, 1e-3)}`, f, [3.5, 4.2], id !== 'f_TM010' && id !== 'f_TM110'); }
	for (const c of choices(m.levels).filter((x) => x.key.startsWith('mode:'))) assert.ok(resultOf(m, c.key).order! > 3.5, c.key);
});

test('a line with sharp edges has a clean low order, printed with its reason', async () => {
	const r = resultOf(await solve(sim('microstrip-thick')), 'eval:ev_std1/C_per_m');
	assert.ok(Math.abs(r.order! - 4 / 3) < 0.15, String(r.order));
	assert.match(r.note, /sharp corner/);
});

test('the largest stress at a sharp inner corner has no order, the deflection has one', async () => {
	const m = await solve({
		schema: 'amp-spec/0', id: 'l-plate', title: 'Plate with an inner corner', params: {},
		geometry: { dim: 2, features: [{ id: 'l', type: 'polygon', settings: { points: [['0 m', '0 m'], ['2 m', '0 m'], ['2 m', '1 m'], ['1 m', '1 m'], ['1 m', '2 m'], ['0 m', '2 m']] } }] },
		materials: [{ id: 'mat', override: { E: { value: 200000, unit: 'MPa' }, nu: 0.3 }, select: ['dom:l'] }],
		physics: [{ id: 'solid', type: 'elastic', select: ['dom:l'], settings: { model: 'plane-strain' }, bcs: [{ id: 'fix', type: 'fixed', select: ['bnd:l.e4'] }, { id: 'p', type: 'pressure', select: ['bnd:l.e0'], settings: { p: '1 MPa' } }] }],
		mesh: { size: { hmax: '0.15 m' } }, studies: [{ id: 'std', type: 'stationary', physics: ['solid'] }]
	} as unknown as Spec);
	assert.match(resultOf(m, 'mises_max').why, /does not shrink/);
	assert.ok(resultOf(m, 'u_max').order! > 0.8);
});

test('no order without three nested meshes, a settled one and a value that has a limit', () => {
	const o = { nested: true, time: false, element: 2 }, h = [1, 0.5, 0.25], f = (p: number, n = 3) => Array.from({ length: n }, (_, k) => 5 + 2 ** (-k * p));
	assert.ok(Math.abs(orderOf(f(2), h, o).order! - 2) < 1e-9);
	assert.ok(Math.abs(orderOf(f(2), h, o).extrapolated! - 5) < 1e-9);
	for (const [v, x, why] of [
		[f(2, 2), o, /three meshes/], [f(2), { ...o, nested: false }, /refinements of each other/], [f(2), { ...o, time: true }, /time step/],
		[[1, 2, 1.5], o, /up and down/], [[1, 2, 4], o, /does not shrink/], [[1, 2, 3], o, /does not shrink/], [[1, null, 2], o, /no value/],
		[[3, 3, 3], o, /no longer changes/], [[1, 1 + 1e-3, 1 + 1e-3 + 1e-12], o, /no longer changes/], [f(6), o, /too coarse/]
	] as Array<[Array<number | null>, typeof o, RegExp]>) { const r = orderOf(v, h.slice(0, v.length), x); assert.equal(r.order, null); assert.match(r.why, why); }
	const four = [1, 0.5, 0.25, 0.125];
	assert.ok(orderOf(f(2, 4), four, o).order);
	assert.match(orderOf([10, 6, 5.5, 5.3], four, o).why, /not settled/);
});

test('modes: a split pair keeps its order; a mode that may have changed places has none', () => {
	const at = (h: number, values: number[]): MeshLevel => ({ h, dof: 1 / h ** 2, cells: 1, ms: 1, nested: true, factor: 0, values: {}, modes: { values, unit: 'Hz' } });
	const e = [1, 1 / 16, 1 / 256];
	// both of the pair lie above their limit, the second twice as far
	const pair = [1, 0.5, 0.25].map((h, k) => at(h, [0, 100 + e[k]!, 100 + 2 * e[k]!, 200 + e[k]!]));
	for (const k of [1, 2, 3]) assert.ok(Math.abs(resultOf(study(pair), `mode:${k}`).order! - 4) < 1e-6, `mode ${k}`);
	assert.match(resultOf(study(pair), 'mode:0').why, /zero frequency/);
	const cross = [1, 0.5, 0.25].map((h, k) => at(h, [100 + 4 * e[k]!, 101 + 0.1 * e[k]!]));
	assert.match(resultOf(study(cross), 'mode:0').why, /changed places/);
	assert.match(resultOf(study([at(1, [100]), at(0.5, [120]), at(0.25, [121])]), 'mode:0').why, /found on every mesh/);
	// a value read by the number of its mode, with two modes that swap
	const swap = [[100, 103], [100, 101.5], [99, 100]].map((v, k) => ({ ...at(2 ** -k, v), values: { Q: { name: 'Q', unit: '1', value: 1 + k, tip: '' } } }));
	assert.match(valuesOf(swap.map((l, k) => ({ ...l, modes: { values: k ? [103, 100] : [100, 103], unit: 'Hz' } })), 'Q').why, /change their order/);
});

test('cost of the coming levels, and the first one that does not fit', () => {
	const l = (h: number, dof: number, ms: number, factor: number): MeshLevel => ({ h, dof, cells: 1, ms, nested: true, factor, values: {} });
	const flat = planLevels([l(1, 10_000, 1000, 20e6)], [1, 0.5, 0.25], 2);
	assert.deepEqual([flat.fit.map((x) => x.h), flat.out], [[0.5, 0.25], '']);
	const solid = planLevels([l(1, 40_000, 5000, 100e6)], [1, 0.5, 0.25], 3);
	assert.deepEqual([solid.fit.length, solid.outH], [0, 0.5]);
	assert.match(solid.out, /GB of memory/);
	assert.ok(costOf([l(1, 40_000, 5000, 100e6)], 0.5, 3).bytes > memoryLimit());
	assert.match(planLevels([l(1, 300_000, 5000, 0)], [1, 0.5], 2).out, /unknowns|memory/);
	assert.equal(DOF_LIMIT, 1e6);
	const two = [l(1, 1e4, 1000, 0), l(0.5, 4e4, 4000, 0)], [a, b] = timeLeft(two, [1, 0.5, 0.25], 0, 2);
	assert.ok(a >= 16_000 - 1 && b > a);
	assert.ok(timeLeft(two, [1, 0.5, 0.25], 10_000, 2)[0] < a && timeLeft(two, [1, 0.5, 0.25], 1e6, 2)[1] > 0);
	assert.deepEqual(timeLeft(two, [1, 0.5], 0, 2), [0, 0]);
});

test('a reference counts only with the same name and kind of quantity; modes by the nearest frequency', () => {
	const toSI = (v: number, u: string) => { const p = units.parseUnit(u); return { v: v * p.factor + p.offset, dim: p.dim.join() }; };
	const r = [{ metric: 'T_E', value: 18.25, unit: 'degC', tol: null }, { metric: 'f1', value: 2e9, unit: 'Hz', tol: null }];
	assert.ok(Math.abs(referenceFor(r, 'eval:a/T_E', 'T_E', 290, 'K', toSI)! - 291.4) < 1e-9);
	assert.equal(referenceFor(r, 'eval:a/T_E', 'T_E', 1, 'W', toSI), null);
	assert.equal(referenceFor(r, 'T_max', 'T_max', 290, 'K', toSI), null);
	assert.ok(Math.abs(referenceFor(r, 'mode:0', 'mode 1', 2.01, 'GHz', toSI)! - 2) < 1e-12);
	assert.equal(referenceFor(r, 'mode:0', 'mode 1', 3, 'GHz', toSI), null);
});

test('the size stated by the solver before its solve is read', async () => {
	let said = '';
	const sol = await withMemoryEstimate({ hint: null, from: 0, tell: (t) => (said = t) }, async () => { tellFactor(1e6, 30e9); return { stats: {} as { factorBytes?: number } }; });
	assert.ok(toldBytes(`std: ${said}`) >= 30e9, said);
	assert.equal(sol.stats.factorBytes, 30e9);
	assert.equal(toldBytes('std: factor'), 0);
});
