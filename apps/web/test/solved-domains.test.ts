// SPDX-License-Identifier: GPL-3.0-or-later
// Fields have values only in the domains their physics is solved in. The solver leaves a 0 in the other domains; lines,
// points, tables, integrals, means, extremes and the 3D surface must not show it. One model per physics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams } from '@amp/spec';
import { compileFieldExpr, edgeDataset, evalMax, evalMin, evalPoint, facetCell, facetsOfBoundaries, onSolvedSide, sample, solvedCells, type PointSet } from '@amp/post';
import { prepareRun, runStudy } from '@amp/physics';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { adhocSpec, evalDataset, evalNodal, evalTable, type AdapterRun } from '../src/lib/results/adapter.ts';
import { cutPoints, exterior } from '../src/lib/post/solid3d.ts';

interface Case { sim: string; physics: string; expr: string }
const CASES: Record<string, Case> = {
	currents: { sim: 'cu-tsv-rc', physics: 'ec', expr: 'ec.V' },
	solid: { sim: 'undercut-ring-modulator-disk-vibration', physics: 'mech', expr: 'mech.u.norm' },
	piezo: { sim: 'aln-plate-resonator-six-fingers', physics: 'es', expr: 'es.V' },
	heat: { sim: 'microactuator-legs-in-gas', physics: 'vac', expr: 'vac.T' }
};
async function solve(c: Case, factor = 3) {
	const spec = parseYaml(readFileSync(new URL(`../../../sims/${c.sim}.yaml`, import.meta.url), 'utf8')).data as any;
	const st = spec.studies.find((s: any) => s.physics?.includes(c.physics));
	const ctx = await prepareRun({ spec, physicsId: st.physics[0], studyId: st.id, hFactor: factor, level: 0 } as Parameters<typeof prepareRun>[0]) as any;
	const sol = await runStudy(ctx, { studyId: st.id }) as Solution, mesh = ctx.mesh as Mesh;
	const run: AdapterRun = { key: 'k', solution: sol, mesh, params: resolveParams(spec.params).scope as AdapterRun['params'], studies: [st.id], label: '' };
	return { spec, study: st.id as string, sol, mesh, run };
}
const npe = (m: Mesh) => m.cells.conn.length / m.cells.domain.length;
const corners = (m: Mesh) => (m.cells.type.startsWith('tri') ? 3 : m.cells.type.startsWith('tet') ? 4 : npe(m));
const mid = (m: Mesh, c: number): number[] => { const k = npe(m), nc = corners(m); return Array.from({ length: m.dim }, (_, d) => { let s = 0; for (let a = 0; a < nc; a++) s += m.nodes[m.dim * m.cells.conn[k * c + a]! + d]!; return s / nc; }); };

for (const [name, c] of Object.entries(CASES)) test(`${name}: no value outside the solved domains, on a line, at a point, in a table, as integral, mean or minimum`, async () => {
	const { spec, study, sol, mesh, run } = await solve(c), base = c.expr.replace(/\.norm$/, '');
	const nm = base.split('.')[1]!, f = sol.fields.find((x) => x.name === nm && (x.physics === undefined || x.physics === c.physics))!;
	const on = solvedCells(spec, mesh, study)(f)!.cells, nC = on.length;
	const domOn = new Set<number>(), domOff = new Set<number>(); for (let q = 0; q < nC; q++) (on[q] ? domOn : domOff).add(mesh.cells.domain[q]!);
	const cOff = on.indexOf(0), cOn = on.indexOf(1); assert.ok(cOff >= 0 && cOn >= 0);
	const ds = (spec.results.datasets as any[]).find((d) => d.type === 'solution' && d.data === study).id as string;
	const ask = (q: object) => { const a = adhocSpec(spec, { data: ds, expr: c.expr, ...q } as Parameters<typeof adhocSpec>[1]), t = evalTable(a.spec, a.group, [run]); const k = t.columns.length - 1; return { v: t.rows[0]?.cells[k] as number | null, why: String(t.rows[0]?.errors[k] ?? t.errors.join(' ')) }; };
	const pt = (p: number[]) => p.map((x) => ({ value: x, unit: 'm' }));
	// point and table
	const off = ask({ kind: 'point', points: [pt(mid(mesh, cOff))] }); assert.equal(off.v, null); assert.match(off.why, /not defined here: \w+ is solved in dom:/);
	assert.ok(Number.isFinite(ask({ kind: 'point', points: [pt(mid(mesh, cOn))] }).v));
	// line from a solved to an unsolved cell: a gap, and every shown value is that of a solved cell
	const a = adhocSpec(spec, { data: ds, kind: 'max', expr: c.expr, from: pt(mid(mesh, cOn)), to: pt(mid(mesh, cOff)), n: 41 } as Parameters<typeof adhocSpec>[1]);
	const L = evalDataset(a.spec, '__adhoc_line', c.expr, run); assert.equal(L.error, undefined);
	assert.ok(Number.isFinite(L.values![0]!)); assert.ok(Number.isNaN(L.values!.at(-1)!));
	// integral and mean: a message with the domains, never the sum of a part
	const ent = (i: number) => mesh.entities.domains[i]!.id;
	for (const kind of ['integral', 'average']) {
		const o = ask({ kind, over: [ent([...domOff][0]!)] }); assert.equal(o.v, null); assert.match(o.why, /the region is outside the domains with values: \w+ is solved in dom:/);
		const p = ask({ kind, over: [ent([...domOff][0]!), ent([...domOn][0]!)] }); assert.equal(p.v, null); assert.match(p.why, /partly \(.* %\) outside/);
		assert.ok(Number.isFinite(ask({ kind, over: [ent([...domOn][0]!)] }).v));
	}
	// minimum over the model = minimum over the solved domains
	const all = ask({ kind: 'min', over: mesh.entities.domains.map((d) => d.id) }), own = ask({ kind: 'min', over: [...domOn].map(ent) }); assert.ok(Number.isFinite(own.v), own.why); assert.equal(all.v, own.v);
	// a domain without the field has no largest or smallest value, also where it touches a solved one
	for (const kind of ['max', 'min']) for (const i of domOff) { const o = ask({ kind, over: [ent(i)] }); assert.equal(o.v, null, `${kind} over ${ent(i)}`); assert.match(o.why, /no point of the region has a value: \w+ is solved in dom:/); }
	// values for the 2D and 3D maps: nothing at nodes that no solved cell has, the stored value at the others
	const N = evalNodal(spec, `1*${c.expr}`, run, { dataset: ds }), k = npe(mesh), has = new Uint8Array(mesh.nodes.length / mesh.dim);
	for (let q = 0; q < nC; q++) if (on[q]) for (let i = 0; i < k; i++) has[mesh.cells.conn[k * q + i]!] = 1;
	assert.equal(N.error, undefined); N.values!.forEach((v, i) => assert.equal(Number.isFinite(v), !!has[i]));
});

test('boundaries: a facet without a solved side has no largest value, also where its end touches a solved domain', async () => {
	let touching = 0;
	for (const c of [CASES.solid!, CASES.heat!, { sim: 'si-microheater-to', physics: 'eh', expr: 'eh.Q' }]) {
		const { spec, study, sol, mesh, run } = await solve(c), solved = solvedCells(spec, mesh, study), f = sol.fields.find((x) => x.name === c.expr.split('.')[1] && (x.physics ?? c.physics) === c.physics)!, on = solved(f)!.cells, k = npe(mesh), d = mesh.dim, kf = mesh.facets.conn.length / mesh.facets.boundary.length;
		const node = new Set<number>(), faces = new Set<string>(), key = (a: number[]) => a.sort((x, y) => x - y).join();
		on.forEach((x, q) => { if (x) { const v = Array.from({ length: d + 1 }, (_, a) => mesh.cells.conn[k * q + a]!); v.forEach((n) => node.add(n)); v.forEach((_, a) => faces.add(key(v.filter((_, b) => b !== a)))); } });
		const has = new Map<number, boolean>(), touch = new Set<number>();
		mesh.facets.boundary.forEach((b, i) => { const v = Array.from({ length: d }, (_, a) => mesh.facets.conn[kf * i + a]!), s = faces.has(key([...v])); has.set(b, (has.get(b) ?? false) || s); if (!s && v.some((n) => node.has(n))) touch.add(b); });
		const ds = (spec.results.datasets as any[]).find((x) => x.type === 'solution' && x.data === study).id as string;
		// ids that name one boundary each (an id can also stand for the pieces of a cut one)
		for (const [b, s] of has) { const id = mesh.entities.boundaries[b]!.id; if (s) continue; const pieces = facetsOfBoundaries(mesh, [id]); if (pieces.some((i) => has.get(mesh.facets.boundary[i]!))) continue; if (touch.has(b)) touching++;
			const a = adhocSpec(spec, { data: ds, kind: 'max', expr: c.expr, over: [id] } as Parameters<typeof adhocSpec>[1]), r = evalTable(a.spec, a.group, [run]); assert.equal(r.rows[0]!.cells.at(-1), null, `${c.sim} ${id}`); assert.match(String(r.rows[0]!.errors.at(-1)), /no point of the region has a value/);
			assert.throws(() => evalMax(sol, c.expr, { kind: 'boundary', ids: [id] }, { mesh, solved, physicsId: c.physics }), /no point of the region has a value/);
			if (d === 2) { const e = edgeDataset(mesh, [id]); assert.throws(() => evalMax(sol, c.expr, e, { mesh, solved, physicsId: c.physics }), /no point of the region has a value/, `edge ${id}`); assert.ok(evalPoint(sol, c.expr, e, { mesh, solved, physicsId: c.physics }).values.every(Number.isNaN)); } }
	}
	assert.ok(touching >= 3, `${touching} boundaries touch a solved domain with an end only`);
});

test('boundaries and edges: a field that differs from cell to cell is read in the solved cells beside the boundary, also at its ends', async () => {
	let turned = 0;
	for (const c of [{ sim: 'si-microheater-to', physics: 'eh', expr: 'eh.Q' }, { sim: 'si-microheater-to', physics: 'ewg', expr: 'ewg.Ex' }, { sim: 'membrane-air', physics: 'solid', expr: 'd(solid.u.z, r)' }, { ...CASES.currents!, expr: 'd(ec.V, r)' }]) {
		const { spec, study, sol, mesh } = await solve(c), solved = solvedCells(spec, mesh, study), k = npe(mesh), kf = mesh.facets.conn.length / mesh.facets.boundary.length, src = c.expr, slope = src.startsWith('d(');
		const f = sol.fields.find((q) => q.name === src.replace(/^d\(/, '').split(/[.,]/)[1] && (q.physics ?? c.physics) === c.physics)!, on = solved(f)!.cells, o = { mesh, solved, physicsId: c.physics };
		// rounding: against the largest value of the field, for the slope over the size of the model
		const scale = f.data.reduce((m, q) => (Math.abs(q) > m ? Math.abs(q) : m), 0) / (!slope ? 1 : mesh.nodes.reduce((m, q) => Math.max(m, Math.abs(q)), 0));
		const beside = (i: number) => { const v = [mesh.facets.conn[kf * i]!, mesh.facets.conn[kf * i + 1]!], out: number[] = []; for (let q = 0; q < on.length; q++) if (v.every((n) => [0, 1, 2].some((a) => mesh.cells.conn[k * q + a] === n))) out.push(q); return out; };
		for (const b of mesh.entities.boundaries) {
			const fs = facetsOfBoundaries(mesh, [b.id]); if (!fs.length || fs.length > 400) continue;
			const cells = fs.map((i) => beside(i).filter((q) => on[q])); if (cells.some((q) => q.length !== 1)) continue;   // one solved side everywhere
			if (fs.some((i) => !on[facetCell(mesh, i)])) turned++;
			// the values at the nodes of each facet in its own solved cell, straight from the field reader
			const cell: number[] = [], ref: number[] = [], X: number[] = [], R = [[0, 0], [1, 0], [0, 1], [0.5, 0], [0.5, 0.5], [0, 0.5]];
			fs.forEach((i, j) => { for (let a = 0; a < kf; a++) { const n = mesh.facets.conn[kf * i + a]!, q = cells[j]![0]!; for (let m = 0; m < k; m++) if (mesh.cells.conn[k * q + m] === n) { cell.push(q); ref.push(...R[m]!, 0); X.push(mesh.nodes[2 * n]!, mesh.nodes[2 * n + 1]!); } } });
			const v = compileFieldExpr(sol, src, o).evaluate({ mesh, n: cell.length, x: Float64Array.from(X), cell: Int32Array.from(cell), ref: Float64Array.from(ref) }), hi = Math.max(...v), lo = Math.min(...v), tol = 1e-9 * Math.max(Math.abs(hi), Math.abs(lo), scale);
			const B = { kind: 'boundary' as const, ids: [b.id] }, max = evalMax(sol, src, B, o).value, min = evalMin(sol, src, B, o).value;
			assert.ok(Math.abs(max - hi) <= tol && Math.abs(min - lo) <= tol, `${c.sim} ${b.id}: ${min} to ${max}, own cells ${lo} to ${hi}`);
			// an edge has one value where two facets meet: inside the range, with every end read
			const e = evalPoint(sol, src, edgeDataset(mesh, [b.id]), o).values; assert.ok(e.every((q) => q >= lo - tol && q <= hi + tol), `${c.sim} edge ${b.id}`);
		}
	}
	assert.ok(turned > 0, 'a boundary whose first cell is not solved');
});

test('shared border: a point in the border of an unsolved cell is read from the solved side, value and gradient', async () => {
	const c = CASES.currents!, { spec, study, sol, mesh } = await solve(c), f = sol.fields.find((x) => x.name === 'V' && (x.physics ?? 'ec') === 'ec')!, solved = solvedCells(spec, mesh, study), on = solved(f)!.cells, k = npe(mesh);
	const nodeOn = new Set<number>(); on.forEach((x, q) => { if (x) for (let a = 0; a < 3; a++) nodeOn.add(mesh.cells.conn[k * q + a]!); });
	// corners of unsolved cells that a solved cell has, too
	const ref = [[0, 0], [1, 0], [0, 1]], cell: number[] = [], R: number[] = [], X: number[] = [], id: number[] = [];
	on.forEach((x, q) => { if (!x) for (let a = 0; a < 3; a++) { const v = mesh.cells.conn[k * q + a]!; if (nodeOn.has(v)) { cell.push(q); R.push(...ref[a]!, 0); X.push(mesh.nodes[2 * v]!, mesh.nodes[2 * v + 1]!); id.push(v); } } });
	assert.ok(cell.length > 5);
	const ps: PointSet = { mesh, n: cell.length, x: Float64Array.from(X), cell: Int32Array.from(cell), ref: Float64Array.from(R) }, q = onSolvedSide(ps, on);
	assert.ok(q.cell.every((x) => x >= 0 && on[x] === 1)); assert.ok(ps.cell.every((x) => on[x] === 0), 'the given set is not changed');
	const e = (src: string) => compileFieldExpr(sol, src, { mesh, physicsId: 'ec', solved }).evaluate(ps);
	e('ec.V').forEach((v, i) => assert.ok(Math.abs(v - f.data[id[i]!]!) <= 1e-9 * Math.max(1e-30, ...f.data.map(Math.abs).slice(0, 1), Math.abs(f.data[id[i]!]!)) + 1e-12));
	assert.ok(e(`d(ec.V, ${mesh.axisym ? 'r' : 'x'})`).every(Number.isFinite));
	assert.ok(sample(sol, 'V', mid(mesh, on.indexOf(0)), { mesh, solved, ...(f.physics ? { physics: f.physics } : {}) }).every(Number.isNaN));
});

test('which cells: from the model, for a sweep from the study it repeats; the electrostatic solver speaks for itself', () => {
	const mesh = { dim: 2, nodes: new Float64Array(8), cells: { type: 'tri3', conn: Int32Array.of(0, 1, 2, 1, 2, 3), domain: Int32Array.of(0, 1) }, facets: { type: 'line2', conn: new Int32Array(0), boundary: new Int32Array(0) }, entities: { domains: [{ id: 'dom:a' }, { id: 'dom:b' }], boundaries: [], points: [] }, hash: 'h' } as unknown as Mesh;
	const spec = { physics: [{ id: 'ht', type: 'heat', select: ['dom:a'] }, { id: 'es', type: 'electrostatics', select: ['dom:a'] }, { id: 'all', type: 'heat', select: ['dom:a', 'dom:b'] }, { id: 'solid', type: 'elastic', select: ['dom:b'] }], studies: [{ id: 's', physics: ['ht'] }, { id: 'sweep', type: 'parametric', physics: ['es'], settings: { study: 's' } }, { id: 'pz', physics: ['solid', 'es'] }], couplings: [{ type: 'piezoelectric', from: 'solid', to: 'es' }] };
	const f = (physics?: string) => ({ name: 'x', ...(physics ? { physics } : {}) }) as unknown as FieldData, cells = (study: string | undefined, p?: string) => { const r = solvedCells(spec, mesh, study)(f(p)); return r && [...r.cells]; };
	assert.deepEqual(cells('s'), [1, 0]); assert.deepEqual(cells('sweep'), [1, 0]); assert.equal(cells('pz'), null, 'no tag and two physics: not known');
	assert.equal(cells('s', 'es'), null); assert.deepEqual(cells('pz', 'es'), [1, 0], 'with a piezoelectric solid it is'); assert.equal(cells('s', 'all'), null); assert.equal(cells('s', 'gone'), null);
	// Compute without a choice solves the first study and names none
	assert.deepEqual(cells(undefined), [1, 0]); assert.equal(cells(undefined, 'es'), null);
	const own = solvedCells({ ...spec, studies: spec.studies.toReversed() }, mesh)(f('es')); assert.deepEqual(own && [...own.cells], [1, 0], 'the metal on a piezoelectric solid has no potential');
});

test('3D: surface and level surfaces of the solved cells only', () => {
	// two tetrahedra with a common face; only the first is solved
	const m = { dim: 3, nodes: Float64Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 1), cells: { type: 'tet4', conn: Int32Array.of(0, 1, 2, 3, 1, 2, 3, 4), domain: Int32Array.of(0, 1) } } as unknown as Mesh, on = Uint8Array.of(1, 0);
	assert.equal(exterior(m).node.length / 3, 6); const s = exterior(m, on); assert.equal(s.node.length / 3, 4); assert.ok(!s.node.includes(4)); assert.ok(s.cell.every((c) => c === 0));
	const T = { data: Float64Array.of(300, 310, 310, 310, 0), components: 1, comp: 0 };
	assert.ok(cutPoints(m, T, 100, 1).n > 0, 'the fill makes a level surface that does not exist'); assert.equal(cutPoints(m, T, 100, 1, on).n, 0); assert.ok(cutPoints(m, T, 305, 1, on).n > 0);
});

test('stress of a driven solid: no value in its absorbing layers, the displacement has one', async () => {
	const spec = parseYaml(readFileSync(new URL('../../../sims/one-way-surface-wave-transducer.yaml', import.meta.url), 'utf8')).data as any;
	const ctx = await prepareRun({ spec, physicsId: 'solid', studyId: 'driven', hFactor: 3, level: 0 } as Parameters<typeof prepareRun>[0]) as any, mesh = ctx.mesh as Mesh, of = solvedCells(spec, mesh, 'driven');
	const layer = (c: number) => mesh.entities.domains[mesh.cells.domain[c]!]!.id.startsWith('dom:abs_');
	for (const name of ['sxx_re', 'solid.sxx_im', 'sqrt(solid.syy_re^2 + solid.syy_im^2)']) { const r = of({ name, physics: 'solid' } as FieldData)!; assert.ok(r.cells.every((x, c) => x === (layer(c) ? 0 : 1)), name); assert.ok(r.select.includes('dom:ln.s') && !r.select.some((x) => x.startsWith('dom:abs_'))); }
	assert.equal(of({ name: 'u_re', physics: 'solid' } as FieldData), null);
});

test('absorbing layer of a plane wave: a map leaves it out, numbers and lines keep their values', async () => {
	const { spec, study, mesh, run } = await solve({ sim: 'pec-post-scattering', physics: 'w', expr: 'w.Ez_re' }, 2);
	const layer = mesh.entities.domains.findIndex((d) => d.id === 'dom:pml'), k = npe(mesh), inner = new Set<number>(), all = mesh.entities.domains.map((d) => d.id);
	mesh.cells.domain.forEach((d, q) => { if (d !== layer) for (let i = 0; i < k; i++) inner.add(mesh.cells.conn[k * q + i]!); });
	for (const expr of ['w.Ez_re', 'w.Ez_sc_abs']) {
		// the inner face of the layer keeps its value, read from inside
		const N = evalNodal(spec, expr, run, { dataset: 'sol_s' }); assert.equal(N.error, undefined);
		N.values!.forEach((v, i) => assert.equal(Number.isFinite(v), inner.has(i)));
		const ask = (q: object) => { const a = adhocSpec(spec, { data: 'sol_s', expr, ...q } as Parameters<typeof adhocSpec>[1]), t = evalTable(a.spec, a.group, [run]); return t.rows[0]?.cells.at(-1) as number | null; };
		const whole = ask({ kind: 'integral', over: all })!, sum = all.reduce((s, id) => s + ask({ kind: 'integral', over: [id] })!, 0);
		assert.ok(Number.isFinite(whole)); assert.ok(Math.abs(whole - sum) <= 1e-9 * Math.max(Math.abs(whole), 1e-12));
		const c = mesh.cells.domain.indexOf(layer); assert.ok(Number.isFinite(ask({ kind: 'point', points: [mid(mesh, c).map((x) => ({ value: x, unit: 'm' }))] })));
	}
	const f = run.solution.fields.find((x) => x.name === 'Ez_re')!;
	assert.equal(solvedCells(spec, mesh, study, 'values')(f), null); assert.equal(solvedCells(spec, mesh, study)(f)!.cells.includes(0), true);
});
