// SPDX-License-Identifier: GPL-3.0-or-later
// Spec-to-kernel adapter of the results model (lane R3, DevLog-028; C10). Resolves a results node of the spec (dataset
// chain to its root study, steps item > group > dataset, quantities to SI with the run's params, the physics id
// prefix) and calls the @amp/post kernels (DevLog-026) with plain arguments. Pure and synchronous: the browser post
// worker, the agent task-suite host and the eval harness (Node) run the same code, so every number agrees.
// Runtime imports: packages and ./api.ts (which imports packages only), so Node can load this file by path.
//
// Never throws for a node: a value that cannot be computed carries the reason (honesty rule: unavailable is never
// shown as a value). Datasets: solution, cutpoint, cutline (uniform n or element crossings), edge (2D); array, mirror and
// revolve in any order that makes sense, cut planes, lines and points through them (DevLog-087: @amp/post space.ts, no copy
// of the solution); join reports "not evaluated".
import type { Mesh, Solution } from '@amp/spec/types';
import { parseEntityId, resolveQuantity, resultsOf, singleStep, units, type DatasetNode, type EvalGroup, type EvalItem, type ScopeValue, type TableNode } from '@amp/spec';
import {
	cutLine, cutPoints, edgeDataset, evalAverage, evalGlobal, evalIntegral, evalMax, evalMeasure, evalMin, evalPoint, scalarPerStep, compileFieldExpr, oneNameOnly, type ExprOptions, solutionSteps, NODE_REF, mapToPhysical,
	sideNotes, bodySurface, phaseSlope, buildSpace, spaceBox, cellPeriods, flatBody, lineIn, locateIn, planeIn,
	facetSides, facetsOfBoundaries, notDefinedText, solvedCells,
	type CutPointsDataset, type EdgeDataset, type LineDataset, type PointSet, type Region, type EvalResult, type SolvedOf, type SolvedUse,
	type BodySurface, type CellPeriod, type MappedSet, type PlaneDataset, type Space, type SpaceOp, type Triangles,
} from '@amp/post';
import { NPC, nCells } from '@amp/physics/common/mesh';
import { NOT_SELECTED, notSolvedText, type AdhocRequest, type CellMeta, type CellPoints, type DatasetValues, type Moving, type NodalValues, type ParamMap, type ResultTable, type TableColumn, type TableRow } from './api.ts';
export { NOT_SELECTED };
import { FRESH } from '@amp/spec/fresh';
import { COUNTS, NO_VALUE } from './moving.ts';

/** A run as the adapter sees it (the worker and Node hosts hold the arrays). */
export interface AdapterRun { key: string; solution: Solution; mesh: Mesh; params: ParamMap; studies: string[]; label: string }

/** Reference-coordinate tolerance used to locate cut points and cut-line points on curved walls. */
export const SNAP = 1e-6;
/** Refined-lattice level of max / min with method 'lattice' (DevLog-026: refine.mjs pattern). */
export const LATTICE_LEVEL = 3;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ---- spec index ---------------------------------------------------------------------------------------------------

interface Study { id: string; type: string; physics: string[] }
export interface SpecIndex {
	/** the model the index was made from */
	spec: unknown;
	datasets: Map<string, DatasetNode>;
	groups: Map<string, EvalGroup>;
	tables: Map<string, TableNode>;
	/** evaluation item id -> item and its group */
	items: Map<string, { item: EvalItem; group: EvalGroup }>;
	studies: Map<string, Study>;
}

export function indexSpec(spec: unknown): SpecIndex {
	const r = resultsOf(spec);
	const items = new Map<string, { item: EvalItem; group: EvalGroup }>();
	for (const g of r.evaluations) for (const it of Array.isArray(g.items) ? g.items : []) if (isObj(it) && typeof it.id === 'string') items.set(it.id, { item: it, group: g });
	const st = (isObj(spec) && Array.isArray(spec.studies) ? spec.studies : []) as Obj[];
	const studies = new Map<string, Study>(st.filter((s) => typeof s.id === 'string').map((s) => [s.id as string, { id: s.id as string, type: String(s.type ?? ''), physics: Array.isArray(s.physics) ? (s.physics as unknown[]).filter((p): p is string => typeof p === 'string') : [] }]));
	return { ...FRESH,
		spec,
		datasets: new Map(r.datasets.filter((d) => typeof d.id === 'string').map((d) => [d.id, d])),
		groups: new Map(r.evaluations.filter((g) => typeof g.id === 'string').map((g) => [g.id, g])),
		tables: new Map(r.tables.filter((t) => typeof t.id === 'string').map((t) => [t.id, t])),
		items, studies,
	};
}

/** Dataset chain from `id` up to its solution dataset (first = the dataset itself). */
export function chainOf(ix: SpecIndex, id: string | undefined): { chain: DatasetNode[]; root: DatasetNode; study: string } | { error: string } {
	if (!id) return { error: 'no dataset (set data on the item or its group)' };
	const chain: DatasetNode[] = [];
	let cur: string | undefined = id;
	for (let k = 0; k < 64; k++) {
		const d: DatasetNode | undefined = cur === undefined ? undefined : ix.datasets.get(cur);
		if (!d) return { error: `dataset '${cur}' not found` };
		if (chain.includes(d)) return { error: `dataset chain cycle at '${cur}'` };
		if (d.enabled === false) return { error: `dataset '${d.id}' is disabled` };
		chain.push(d);
		if (d.type === 'solution') {
			if (typeof d.data !== 'string') return { error: `solution dataset '${d.id}' names no study` };
			const join = chain.find((x) => x.type === 'join');
			if (join) return { error: `the combination of two datasets ('${join.id}') is not evaluated yet` };
			return { chain, root: d, study: d.data };
		}
		cur = d.type === 'join' ? d.a : d.data;
	}
	return { error: `dataset chain of '${id}' too long` };
}

/**
 * Physics id accepted as the expression prefix: the root study's single physics. Several physics: undefined, and
 * @amp/post resolves `<physics id>.<name>` against the physics tags of the merged solution (C11 FieldData.physics,
 * scalars keyed `<physics id>.<name>`).
 */
function physicsIdOf(ix: SpecIndex, study: string): string | undefined {
	const p = ix.studies.get(study)?.physics ?? [];
	return p.length === 1 ? p[0] : undefined;
}

// ---- quantities, units, steps ---------------------------------------------------------------------------------------

const scopeOf = (p: ParamMap) => p as unknown as ReadonlyMap<string, ScopeValue>;

/** SI value of a spec quantity (number = SI, "5 mm", {value, unit}, param expression). */
export function siOf(q: unknown, params: ParamMap): number {
	const r = resolveQuantity(q, scopeOf(params));
	if (r.na) throw new Error('a coordinate is N/A');
	return r.si;
}

/** SI coordinates of a spec vector ([q, q, ...] or {value: [..], unit}). */
export function vectorOf(v: unknown, params: ParamMap): number[] {
	if (Array.isArray(v)) return v.map((q) => siOf(q, params));
	if (isObj(v) && Array.isArray(v.value) && typeof v.unit === 'string') {
		const u = units.parseUnit(v.unit);
		return (v.value as unknown[]).map((x) => { if (typeof x !== 'number') throw new Error('vector value is not a number'); return x * u.factor + u.offset; });
	}
	throw new Error('not a vector (expected [q, ...] or {value: [...], unit})');
}

const DIMLESS = new Set(['', '1', '-']);
/** Converter from the SI value of a result of dimension `dim` to the display unit `unit` (absent: SI). */
function displayOf(dim: number[], siUnit: string, unit: string | undefined): { unit: string; conv: (si: number) => number } {
	if (unit === undefined) return { unit: siUnit === '1' ? '' : siUnit, conv: (v) => v };
	const u = units.parseUnit(DIMLESS.has(unit.trim()) ? '1' : unit);
	if (!units.dimEq(u.dim as never, dim as never)) throw new Error(`unit '${unit}' does not match the result unit '${siUnit}'`);
	return { unit: DIMLESS.has(unit.trim()) ? '' : unit, conv: (v) => (v - u.offset) / u.factor };
}

/** Step indices of a selection on a solution (C10 StepSelection; {values, unit}: the nearest stored step of each). */
export function stepIndices(sol: Solution, sel: unknown): number[] {
	// without its fields a solution still has its steps, for what needs single numbers only
	if (!sol.fields.length) sol = { ...sol, fields: Array.from(sol.steps?.values ?? [0], (_, step) => ({ step }) as Solution['fields'][number]) };
	if (sel === undefined || sel === 'all') return solutionSteps(sol, 'all').indices;
	if (sel === 'first' || sel === 'last') return solutionSteps(sol, sel).indices;
	if (typeof sel === 'number') return solutionSteps(sol, [sel]).indices;
	if (Array.isArray(sel) && sel.every((x) => typeof x === 'number')) return solutionSteps(sol, sel as number[]).indices;
	if (isObj(sel) && Array.isArray(sel.values) && typeof sel.unit === 'string') {
		const st = sol.steps;
		if (!st) throw new Error('step values given, but the solution has no steps');
		// a frequency whose fields were not kept is named, never replaced by the nearest one that has them
		const stored = solutionSteps(sol, 'all').indices, have = st.kind === 'freq' ? Array.from(st.values, (_, i) => i) : stored;
		const us = units.parseUnit(sel.unit), ut = units.parseUnit(st.unit || '1');
		if (!units.dimEq(us.dim as never, ut.dim as never)) throw new Error(`step unit '${sel.unit}' does not match the solution's '${st.unit}'`);
		return (sel.values as number[]).map((v) => {
			const si = v * us.factor + us.offset;
			let best = have[0]!, bd = Infinity;
			for (const i of have) { const d = Math.abs((st.values[i] ?? NaN) * ut.factor + ut.offset - si); if (d < bd) { bd = d; best = i; } }
			if (!stored.includes(best)) throw new Error(`the field at ${v} ${sel.unit} was not kept in this sweep; compute again to get it`);
			return best;
		});
	}
	throw new Error('steps: not a step selection');
}

/**
 * Steps a plot item asks for (its own `steps`, else its group's, else its dataset's), for 1D, 2D and 3D plots alike: null
 * when none is stated. One named step stays as it is written, so its reader reports a step that does not exist.
 */
export function plotSteps(sel: unknown, sol: Solution): Array<number | 'last'> | null {
	if (sel === undefined || sel === null) return null;
	const one = singleStep(sel);
	return one !== undefined ? [one] : [...new Set(stepIndices(sol, sel))];
}

// ---- datasets -----------------------------------------------------------------------------------------------------

type Built = { kind: 'solution' } | { kind: 'space'; space: Space; mesh: Mesh } | CutPointsDataset | LineDataset | EdgeDataset | PlaneDataset;
/** Datasets built for one run (cut lines are O(cells) to build): key = dataset id + its resolved arguments. */
export type DatasetMemo = Map<string, Built>;

const periodMemo = new WeakMap<Mesh, { spec: unknown; p: CellPeriod[] }>();
function periodsOf(spec: unknown, mesh: Mesh): CellPeriod[] {
	const hit = periodMemo.get(mesh);
	if (hit && hit.spec === spec) return hit.p;
	const p = cellPeriods(spec, mesh);
	periodMemo.set(mesh, { spec, p });
	return p;
}

/** Array, mirror and revolve nodes as operations with numbers in SI. */
function spaceOp(d: DatasetNode, params: ParamMap): SpaceOp {
	if (d.type === 'array') return {
		type: 'array', copies: Array.isArray(d.copies) ? d.copies : [], offsets: Array.isArray(d.offsets) ? d.offsets.map((v) => vectorOf(v, params)) : null,
		phase: d.phase === undefined || d.phase === 'floquet' || d.phase === 'off' ? ((d.phase as 'floquet' | 'off' | undefined) ?? 'floquet') : vectorOf(d.phase, params)
	};
	if (d.type === 'mirror') return { type: 'mirror', planes: (d.planes ?? []).map((p) => ({ point: p.point === undefined ? null : vectorOf(p.point, params), normal: vectorOf(p.normal, params) })), parity: d.parity ?? {} };
	return { type: 'revolve', start: d.start === undefined ? 0 : siOf(d.start, params), sweep: siOf(d.sweep, params), layers: d.layers ?? 64 };
}

/** Dataset at the head of a chain (dataset first, solution last). A body in it is mapped back to the solved mesh, never copied. */
function buildDataset(chain: DatasetNode[], spec: unknown, run: AdapterRun, memo: DatasetMemo | undefined): Built {
	const mesh = run.mesh, d = chain[0]!;
	const kept = <T extends Built>(key: unknown[], make: () => T): T => {
		const k = `${mesh.hash}|${JSON.stringify(key)}`, hit = memo?.get(k);
		if (hit) return hit as T;
		const b = make();
		memo?.set(k, b);
		return b;
	};
	if (d.type === 'solution') return { kind: 'solution' };
	const ops = chain.filter((x) => x.type === 'array' || x.type === 'mirror' || x.type === 'revolve').reverse().map((x) => spaceOp(x, run.params));
	const space = () => kept(['space', ops], () => ({ kind: 'space' as const, space: buildSpace(mesh, ops, ops.some((o) => o.type === 'array') ? periodsOf(spec, mesh) : []), mesh })).space;
	const plane = (p: DatasetNode) => {
		const at = vectorOf(p.point, run.params), normal = vectorOf(p.normal, run.params), off = (p.offsets ?? []).map((x) => siOf(x, run.params));
		return kept(['plane', ops, at, normal, off], () => planeIn(space(), at, normal, off));
	};
	if (d.type === 'array' || d.type === 'mirror' || d.type === 'revolve') return { kind: 'space', space: space(), mesh };
	if (d.type === 'cutplane') return plane(d);
	if (d.type === 'edge') {
		const sel = Array.isArray(d.select) ? d.select : [];
		return kept(['edge', sel], () => edgeDataset(mesh, sel));
	}
	const cut = chain.slice(1).find((x) => x.type === 'cutplane'), body = ops.length > 0, dim = body ? space().dim : mesh.dim;
	/** a line or point of a cut plane lies on it */
	const onPlane = (p: number[], what: string) => {
		if (!cut) return;
		const pl = plane(cut), dist = Math.min(...pl.offsets.map((o) => Math.abs(p.reduce((q, x, k) => q + (x - pl.origin[k]!) * pl.normal[k]!, 0) - o))), size = spaceBox(pl.space).size;
		if (dist > 1e-6 * size) throw new Error(`${what} lies outside the plane of '${cut.id}'`);
	};
	if (d.type === 'cutpoint') {
		const pts = (Array.isArray(d.points) ? d.points : []).map((p) => vectorOf(p, run.params));
		for (const p of pts) if (p.length !== dim) throw new Error(`cut point with ${p.length} coordinates on a ${dim}D ${body ? 'dataset' : 'mesh'}`);
		pts.forEach((p, i) => onPlane(p, `point ${i + 1}`));
		return kept(['cutpoint', ops, pts], () => {
			if (!body) return cutPoints(mesh, pts, { snap: SNAP });
			const points = locateIn(space(), pts.flat(), { snap: SNAP });
			return { ...FRESH, kind: 'points', mesh, points, outside: Array.from(points.cell.keys()).filter((i) => points.cell[i]! < 0) };
		});
	}
	if (d.type === 'cutline') {
		const p0 = vectorOf(d.from, run.params), p1 = vectorOf(d.to, run.params);
		if (p0.length !== dim || p1.length !== dim) throw new Error(`cut line ends need ${dim} coordinates`);
		onPlane(p0, 'the start of the line'); onPlane(p1, 'the end of the line');
		const o = d.n !== undefined ? { ...FRESH, n: d.n, snap: SNAP } : { ...FRESH, mode: 'crossing' as const, snap: SNAP };
		return kept(['cutline', ops, p0, p1, d.n ?? null], () => (body ? lineIn(space(), p0, p1, o) : cutLine(mesh, p0, p1, o)));
	}
	throw new Error(`dataset type '${String((d as { type?: unknown }).type)}' unknown`);
}

/** Region of an integral / average / max / min / measure: a selection on a solution dataset, or a line / point dataset. */
function regionOf(b: Built, over: string[] | undefined, mesh: Mesh, type: string): Region {
	if (b.kind === 'solution') {
		if (!over?.length) throw new Error(`${type} on a solution dataset needs 'over' (a selection)`);
		const kinds = new Set(over.map((id) => parseEntityId(id)?.kind ?? '?'));
		if (kinds.size !== 1) throw new Error(`'over' mixes entity kinds (${[...kinds].join(', ')}): one kind per item`);
		const k = [...kinds][0];
		if (k === 'dom') return { kind: 'domain', ids: over };
		if (k === 'bnd') return { kind: 'boundary', ids: over };
		throw new Error(`'over' of kind '${k}' is not evaluated on a ${mesh.dim}D mesh (dom or bnd)`);
	}
	if (over?.length) throw new Error(`'over' is not used on ${b.kind === 'space' ? 'a dataset of copies' : `a ${b.kind} dataset`}`);
	if (b.kind === 'points' && type !== 'max' && type !== 'min') throw new Error(`${type} needs a line, edge or solution dataset (not cut points)`);
	return b;
}

/**
 * Facet nodes of boundaries as a cut-points region: each distinct node once, in the facet's adjacent cell at the
 * node's exact reference coordinates (NODE_REF), so H1 fields evaluate to their nodal coefficients exactly (a Newton
 * inverse map of the node position can differ in the last bits; DevLog-028 s.4). `sets`: the cells that the fields of the
 * expression are solved in; a facet is read on its solved side.
 */
export function boundaryNodes(mesh: Mesh, ids: readonly string[], sets: readonly Uint8Array[] = []): CutPointsDataset {
	const type = mesh.cells.type, ref0 = NODE_REF[type];
	if (!ref0) throw new Error(`nodal max / min: cell type ${type} not supported`);
	const dim = mesh.dim, rd = type.startsWith('tet') || type === 'hex8' ? 3 : 2, npc = ref0.length / rd;
	const fc = mesh.facets.conn, kf = fc.length / Math.max(1, mesh.facets.boundary.length), cc = mesh.cells.conn;
	const seen = new Set<number>(), cell: number[] = [], ref: number[] = [], x: number[] = [], facets: number[] = [];
	const fs = facetsOfBoundaries(mesh, ids), sides = facetSides(mesh, fs, sets);
	for (const [i, f] of fs.entries()) {
		const c = sides[i]!;
		if (c < 0) continue;   // no side of this facet is solved
		for (let a = 0; a < kf; a++) {
			const n = fc[kf * f + a]!;
			if (seen.has(n)) continue;
			let loc = -1;
			for (let j = 0; j < npc; j++) if (cc[npc * c + j] === n) { loc = j; break; }
			if (loc < 0) continue;
			seen.add(n);
			cell.push(c); facets.push(f, -1);
			for (let q = 0; q < 3; q++) ref.push(q < rd ? ref0[rd * loc + q]! : 0);
			for (let q = 0; q < dim; q++) x.push(mesh.nodes[dim * n + q]!);
		}
	}
	return { kind: 'points', mesh, points: { mesh, n: cell.length, x: Float64Array.from(x), cell: Int32Array.from(cell), ref: Float64Array.from(ref), facets: Int32Array.from(facets) }, outside: [] };
}

// ---- one item ------------------------------------------------------------------------------------------------------

/** One evaluated value (SI) with diagnostics, or the reason it has none. */
export type ItemValue = { si: number; siUnit: string; dim: number[]; meta: Omit<CellMeta, 'si' | 'siUnit'> } | { error: string };

interface ItemCtx { ix: SpecIndex; run: AdapterRun; memo?: DatasetMemo }

const solvedMemo = new WeakMap<Mesh, { spec: unknown; study: string; use: SolvedUse; of: SolvedOf }>();
/** The cells each field of a study is solved in, from the model (kept for the last model and study of a mesh). */
function solvedOf(spec: unknown, mesh: Mesh, study: string, use: SolvedUse): SolvedOf {
	const hit = solvedMemo.get(mesh);
	if (hit && hit.spec === spec && hit.study === study && hit.use === use) return hit.of;
	const of = solvedCells(spec, mesh, study, use);
	solvedMemo.set(mesh, { spec, study, use, of });
	return of;
}

/** Resolved inputs of an item: dataset chain, root study, physics prefix, step selection. */
function itemSetup(ctx: ItemCtx, it: EvalItem, g: EvalGroup): { b: Built; d: DatasetNode; study: string; physicsId: string | undefined; steps: unknown } | { error: string } {
	const c = chainOf(ctx.ix, it.data ?? g.data);
	if ('error' in c) return c;
	if (!ctx.run.studies.includes(c.study)) return { error: notSolvedText(c.study) };
	let b: Built;
	try { b = buildDataset(c.chain, ctx.ix.spec, ctx.run, ctx.memo); } catch (e) { return { error: msg(e) }; }
	return { b, d: c.chain[0]!, study: c.study, physicsId: physicsIdOf(ctx.ix, c.study), steps: it.steps ?? g.steps ?? c.root.steps };
}

const metaOf = (r: EvalResult, b: Built): Omit<CellMeta, 'si' | 'siUnit'> => ({
	method: r.method, n: r.n, continuous: r.continuous, ...noted(b),
	...(r.at ? { at: r.at } : {}), ...(r.nOutside ? { nOutside: r.nOutside } : {}), ...(r.nNaN ? { nNaN: r.nNaN } : {}),
	...(r.coverage ? { coverage: r.coverage } : {}), ...(r.measure ? { measure: r.measure } : {}),
});

const sides = new WeakMap<object, string[]>();
/** Whose values a cut on the border of two domains reads, and copies that may overlap a little. */
function notesOf(b: Built): string[] {
	if (b.kind === 'space') return b.space.notes;
	if (b.kind === 'plane') return [...b.space.notes, ...b.notes];
	if (b.kind !== 'line' && b.kind !== 'points') return [];
	let n = sides.get(b);
	if (!n) sides.set(b, (n = [...((b.kind === 'line' ? b.quad.points : b.points) as Partial<MappedSet>).map?.space.notes ?? [], ...sideNotes(b)]));
	return n;
}
const noted = (b: Built): { notes?: string[] } => { const n = notesOf(b); return n.length ? { notes: n } : {}; };

/**
 * Array, mirror and revolution datasets that cannot stand on this mesh (copies that overlap, a plane through the body), by
 * their place in the list: what an evaluation would say is known before one is asked for.
 */
export function datasetProblems(spec: unknown, mesh: Mesh, params: ParamMap): Array<{ index: number; id: string; message: string }> {
	const ix = indexSpec(spec), out: Array<{ index: number; id: string; message: string }> = [], run: AdapterRun = { key: '', solution: null as unknown as Solution, mesh, params, studies: [], label: '' }, bad = new Set<string>(), memo: DatasetMemo = new Map();
	resultsOf(spec).datasets.forEach((d, index) => {
		if (d.enabled === false || (d.type !== 'array' && d.type !== 'mirror' && d.type !== 'revolve')) return;
		const c = chainOf(ix, d.id);
		if ('error' in c) return;
		try { buildDataset(c.chain, spec, run, memo); }
		// the first dataset of a chain that fails speaks for those on it
		catch (e) { if (!c.chain.slice(1).some((x) => bad.has(x.id))) out.push({ index, id: d.id, message: msg(e) }); bad.add(d.id); }
	});
	return out;
}

/** Values of one item at one step: an array (point items: one per point; others: one). */
export function evalItemAt(ctx: ItemCtx, it: EvalItem, g: EvalGroup, step: number): ItemValue[] {
	const s = itemSetup(ctx, it, g);
	if ('error' in s) return [s];
	const { solution: sol, mesh, params } = ctx.run;
	const o = { mesh, params, step, solved: solvedOf(ctx.ix.spec, mesh, s.study, 'values'), ...(s.physicsId ? { physicsId: s.physicsId } : {}) };
	const expr = typeof it.expr === 'string' ? it.expr : '';
	try {
		if (it.type !== 'measure' && it.type !== 'global' && !expr) return [{ error: `${it.type} item without expr` }];
		switch (it.type) {
			case 'point': {
				if (s.b.kind !== 'points') return [{ error: `point items read a cutpoint dataset ('${s.d.id}' is ${s.d.type})` }];
				const r = evalPoint(sol, expr, s.b, o);
				return Array.from(r.values, (v, i) => (r.outside.includes(i) ? { error: `point ${i + 1} is outside the mesh` } : r.undefinedAt.includes(i) ? { error: `not defined here: ${r.notDefined}` } : { si: v, siUnit: r.unit, dim: r.dim, meta: { method: 'fe_basis_at_point', n: 1, continuous: r.continuous, ...noted(s.b) } }));
			}
			case 'global': {
				if (!expr) return [{ error: 'global item without expr' }];
				const r = evalGlobal(sol, expr, { params, step, ...(s.physicsId ? { physicsId: s.physicsId } : {}) });
				return [{ si: r.value, siUnit: r.unit, dim: r.dim, meta: { method: 'global' } }];
			}
			case 'measure': {
				const r = evalMeasure(mesh, regionOf(s.b, it.over, mesh, it.type));
				return [{ si: r.value, siUnit: r.unit, dim: r.dim, meta: { method: `quad${r.revolved ? '_2pi_r' : ''}`, n: r.n, ...noted(s.b) } }];
			}
			case 'integral': case 'average': {
				const reg = regionOf(s.b, it.over, mesh, it.type);
				// driven 3D waves: E and H of each cell belong together, a mean over cells would spoil their product
				const cells = 'wave3d' in sol ? { ...o, derived: 'element' as const } : o;
				const r = it.type === 'integral' ? evalIntegral(sol, expr, reg, cells) : evalAverage(sol, expr, reg, cells);
				if (r.nNaN) return [{ error: `${it.type} of ${expr}: no value at ${r.nNaN} of ${r.n} points of the region` }];
				return [{ si: r.value, siUnit: r.unit, dim: r.dim, meta: metaOf(r, s.b) }];
			}
			case 'max': case 'min': {
				const reg = regionOf(s.b, it.over, mesh, it.type);
				const method = it.method ?? (s.b.kind === 'solution' || s.b.kind === 'space' ? 'nodal' : 'points');
				const f = it.type === 'max' ? evalMax : evalMin;
				// nodal on a boundary: the facet nodes at their exact reference coordinates in the adjacent cell (the
				// node values themselves, as the domain nodal path), reduced by the @amp/post kernel
				const part = reg.kind === 'boundary' ? compileFieldExpr(sol, expr, o).partial : [], nodes = method === 'nodal' && reg.kind === 'boundary' ? boundaryNodes(mesh, reg.ids, part.map((x) => x.cells)) : null;
				if (nodes && part.length && !nodes.points.n) return [{ error: `${expr}: no point of the region has a value: ${notDefinedText(part)}. Choose a region inside these domains` }];
				const r = nodes
					? { ...f(sol, expr, nodes, { ...o, method: 'points' }), method: 'nodal' }
					: f(sol, expr, reg, { ...o, method, ...(method === 'lattice' ? { resolution: LATTICE_LEVEL } : {}) });
				if (!Number.isFinite(r.value)) return [{ error: `${it.type} of ${expr}: no finite value (${r.nOutside ?? 0} points outside, ${r.nNaN ?? 0} NaN)` }];
				return [{ si: r.value, siUnit: r.unit, dim: r.dim, meta: metaOf(r, s.b) }];
			}
		}
		return [{ error: `item type '${String((it as { type?: unknown }).type)}' unknown` }];
	} catch (e) { return [{ error: msg(e) }]; }
}

// ---- tables ---------------------------------------------------------------------------------------------------------

/** Step-column name per solution step kind. */
const STEP_NAME: Record<string, string> = { time: 't', freq: 'freq', eigen: 'eigenvalue', param: 'param' };

/** Points of a point item's dataset (for one column per point), or null. */
function pointsOf(ctx: ItemCtx, it: EvalItem, g: EvalGroup): number[][] | null {
	const c = chainOf(ctx.ix, it.data ?? g.data);
	if ('error' in c || c.chain[0]!.type !== 'cutpoint') return null;
	try { return (c.chain[0]!.points ?? []).map((p) => vectorOf(p, ctx.run.params)); } catch { return null; }
}

/** Effective step selection of an item (C10: item > group > its dataset's solution). */
export function itemSteps(ix: SpecIndex, it: EvalItem, g: EvalGroup): unknown {
	if (it.steps !== undefined) return it.steps;
	if (g.steps !== undefined) return g.steps;
	const c = chainOf(ix, it.data ?? g.data);
	return 'error' in c ? undefined : c.root.steps;
}

/**
 * A stepped solution can hold fields with one value for all steps (the stress of the last moisture time). True when every
 * item of the group reads such fields only: the table then has one row per run and no step column.
 */
function sameAtAllSteps(sol: Solution, items: readonly EvalItem[]): boolean {
	if ((sol.steps?.values.length ?? 0) < 2 || !items.length) return false;
	return items.every((it) => {
		if (it.type === 'global' || it.type === 'measure' || typeof it.expr !== 'string') return false;
		let fixed = 0;
		for (const m of it.expr.matchAll(/([A-Za-z_]\w*)(?:\.([A-Za-z_]\w*))?(\s*\()?/g)) {
			if (m.index > 0 && /[\w.]/.test(it.expr[m.index - 1]!)) continue;
			const [, a, b, call] = m;
			if (call && !b) continue;
			const fs = sol.fields.filter((f) => (b ? f.name === b && (f.physics === undefined || f.physics === a) : f.name === a));
			if (fs.some((f) => f.step !== undefined) || (!b && (a === 't' || a === 'freq'))) return false;
			fixed += fs.length;
		}
		return fixed > 0;
	});
}

/**
 * Table of an evaluation group (or of a table node: its group and orientation) over runs. Rows: one per step of the
 * group's step selection per run; a group of global items only has one row per run (module scalars do not depend on
 * the step), and so has a group that reads only fields with one value for all steps. Columns: '#', dataset (when a run has a label or there are several runs), the step value (stepped
 * solutions), then one per item (point items: one per point). Values in the item unit, else in the SI unit of the
 * result (the first value found). An item with its own `steps` is evaluated only on the rows in them.
 */
export function evalTable(spec: unknown, id: string, runs: AdapterRun[], memo?: (run: AdapterRun) => DatasetMemo): Omit<ResultTable, 'hash' | 'ms' | 'cached'> {
	const ix = indexSpec(spec);
	const tnode = ix.tables.get(id);
	const gid = tnode ? tnode.from : id;
	const g = ix.groups.get(gid);
	const base = { id, group: gid, label: (tnode?.label ?? g?.label ?? id) as string, orient: (tnode?.orient ?? 'rows') as 'rows' | 'columns', runs: runs.map((r) => r.key) };
	if (!g) return { ...base, columns: [], rows: [], errors: [tnode ? `table '${id}': evaluation group '${gid}' not found` : `'${id}' is not an evaluation group or table`] };
	if (tnode?.enabled === false || g.enabled === false) return { ...base, columns: [], rows: [], errors: [`${tnode?.enabled === false ? `table '${id}'` : `evaluation group '${gid}'`} is disabled`] };
	const items = (Array.isArray(g.items) ? g.items : []).filter((it) => isObj(it) && it.enabled !== false);
	const errors: string[] = [];
	if (!items.length) errors.push(`evaluation group '${gid}' has no enabled items`);
	if (!runs.length) errors.push('no solution to evaluate on');
	const onlyGlobal = items.length > 0 && items.every((it) => it.type === 'global');
	const first = runs[0];
	const cols: TableColumn[] = [{ key: '#', name: '#', unit: '', kind: 'index', tip: 'row' }];
	const withDataset = runs.length > 1 || runs.some((r) => r.label);
	if (withDataset) cols.push({ key: 'dataset', name: 'dataset', unit: '', kind: 'dataset', tip: 'dataset (sweep point) the row is evaluated on' });
	const steps = first?.solution.steps;
	// a group of global items: one row (last step), except on a multi-frequency solution, whose per-frequency scalars
	// `<name>_<step>` give one row per step (DevLog-061 R2)
	const multiFreq = !!first && scalarPerStep(first.solution);
	const still = !!first && items.every((it) => itemSteps(ix, it, g) === undefined) && runs.every((r) => sameAtAllSteps(r.solution, items));
	// step selection of an item; a frequency solution has a value per frequency in its scalars, also where no field was kept
	const perFrequency = (sol: Solution): Solution => (multiFreq && sol.steps && (sol.steps.kind === 'freq' || sol.fields.every((f) => f.step === undefined)) ? { ...sol, fields: Array.from(sol.steps.values, (_, step) => ({ step }) as Solution['fields'][number]) } : sol);
	const rowsOf = (sol: Solution, sel: unknown): number[] => stepIndices(perFrequency(sol), sel);
	const withStep = !!steps && !still && (!onlyGlobal || multiFreq);
	if (withStep) cols.push({ key: 'step', name: steps.name ?? STEP_NAME[steps.kind] ?? 'step', unit: steps.unit === '1' ? '' : steps.unit, kind: 'step', tip: `${steps.kind} step value (solution step index in the row tooltip)` });
	// eigenmode fields carry the solver's normalization (arbitrary scale): stated on every field-reading column
	const eigenNote = (it: EvalItem) => (first?.solution.steps?.kind === 'eigen' && it.type !== 'global' && it.type !== 'measure' ? '; eigenmode: field values in the solver normalization (arbitrary scale)' : '');
	// item columns: point items get one column per point of their dataset (from the first run's params)
	const icols: Array<{ it: EvalItem; k: number; col: TableColumn }> = [];
	const ctx0: ItemCtx | null = first ? { ix, run: first, ...(memo ? { memo: memo(first) } : {}) } : null;
	for (const it of items) {
		const pts = it.type === 'point' && ctx0 ? pointsOf(ctx0, it, g) : null;
		const n = Math.max(1, pts?.length ?? 1);
		const where = it.over?.length ? ` over ${it.over.join(' ')}` : '';
		const ds = it.data ?? g.data ?? '';
		for (let k = 0; k < n; k++) {
			const p = pts?.[k];
			const col: TableColumn = {
				key: n > 1 ? `${it.id}[${k}]` : it.id, name: n > 1 ? `${it.id}[${k + 1}]` : it.id, unit: it.unit !== undefined && !DIMLESS.has(it.unit.trim()) ? it.unit : '', kind: 'item', item: it.id, type: it.type, ...(it.label ? { label: n > 1 ? `${it.label} [${k + 1}]` : it.label } : {}),
				...(typeof it.expr === 'string' ? { expr: it.expr } : {}), ...(p ? { point: p } : {}),
				tip: `${it.label ? `${it.label}: ` : ''}${it.type}${it.expr ? ` of ${it.expr}` : ''}${where} on ${ds}${p ? ` at (${p.map((x) => x.toPrecision(4)).join(', ')}) m` : ''}${it.method ? `, method ${it.method}` : ''}${eigenNote(it)}`,
			};
			cols.push(col);
			icols.push({ it, k, col });
		}
	}
	const rows: TableRow[] = [];
	const siUnitSeen = new Map<TableColumn, string>();
	for (const run of runs) {
		const ctx: ItemCtx = run === first && ctx0 ? ctx0 : { ix, run, ...(memo ? { memo: memo(run) } : {}) };
		// rows: the union of the items' effective step selections (a group of global items: one row, the last step; per step on a multi-frequency solution)
		const own = new Map<EvalItem, number[] | string>();
		for (const it of items) { try { own.set(it, still || (onlyGlobal && !multiFreq) ? stepIndices(run.solution, 'last') : rowsOf(run.solution, itemSteps(ix, it, g))); } catch (e) { own.set(it, msg(e)); } }
		const rowSteps = [...new Set([...own.values()].flatMap((v) => (typeof v === 'string' ? [] : v)))].sort((a, b) => a - b);
		if (!rowSteps.length) { errors.push(`${run.label || 'run'}: ${[...new Set([...own.values()].filter((v): v is string => typeof v === 'string'))].join('; ') || 'no steps'}`); continue; }
		for (const step of rowSteps) {
			const cells: TableRow['cells'] = [rows.length + 1];
			const meta: TableRow['meta'] = [null];
			const errs: TableRow['errors'] = [null];
			if (withDataset) { cells.push(run.label || run.key.slice(0, 8)); meta.push(null); errs.push(null); }
			if (withStep) { const sv = run.solution.steps?.values[step]; cells.push(sv ?? null); meta.push(null); errs.push(sv === undefined ? `no step ${step}` : null); }
			const vals = new Map<EvalItem, ItemValue[]>();
			for (const c of icols) {
				let vs = vals.get(c.it);
				if (!vs) {
					const sel = own.get(c.it);
					vs = typeof sel === 'string' ? [{ error: sel }] : sel && !sel.includes(step) ? [{ error: NOT_SELECTED }] : evalItemAt(ctx, c.it, g, step);
					vals.set(c.it, vs);
				}
				const v = vs[c.k] ?? (vs.length === 1 && 'error' in vs[0]! ? vs[0]! : { error: `no value ${c.k + 1} (the item has ${vs.length})` });
				if ('error' in v) { cells.push(null); meta.push(null); errs.push(v.error); continue; }
				meta.push({ si: v.si, siUnit: v.siUnit, ...v.meta });
				try {
					const d = displayOf(v.dim, v.siUnit, c.it.unit);
					if (c.it.unit === undefined) {
						const seen = siUnitSeen.get(c.col);
						if (seen === undefined) { siUnitSeen.set(c.col, v.siUnit); c.col.unit = d.unit; }
						else if (seen !== v.siUnit) throw new Error(`unit '${v.siUnit}' differs from the column's '${seen}'`);
					}
					cells.push(d.conv(v.si)); errs.push(null);
				} catch (e) { cells.push(null); errs.push(msg(e)); }
			}
			rows.push({ cells, meta, errors: errs, run: run.key, step });
		}
	}
	return { ...base, columns: cols, rows, errors };
}

/** Ad hoc request -> a spec copy with a temporary evaluation group (and dataset), and the group id. */
export function adhocSpec(spec: unknown, q: AdhocRequest): { spec: unknown; group: string } {
	const s = (isObj(spec) ? structuredClone(spec) : {}) as Obj;
	const r = (isObj(s.results) ? s.results : (s.results = {})) as Obj;
	const ds = (Array.isArray(r.datasets) ? r.datasets : (r.datasets = [])) as Obj[];
	const ev = (Array.isArray(r.evaluations) ? r.evaluations : (r.evaluations = [])) as Obj[];
	let data = q.data;
	if (q.from !== undefined || q.to !== undefined) {
		data = '__adhoc_line';
		ds.push({ id: data, type: 'cutline', data: q.data, from: q.from, to: q.to, ...(q.n !== undefined ? { n: q.n } : {}) });
	} else if (q.points !== undefined) {
		data = '__adhoc_points';
		ds.push({ id: data, type: 'cutpoint', data: q.data, points: q.points });
	}
	const item: Obj = { id: '__adhoc', type: q.kind, ...(q.expr !== undefined ? { expr: q.expr } : {}), ...(q.unit !== undefined ? { unit: q.unit } : {}), ...(q.over ? { over: q.over } : {}), ...(q.method ? { method: q.method } : {}), ...(q.steps !== undefined ? { steps: q.steps } : {}) };
	if ((q.kind === 'max' || q.kind === 'min') && !q.method) {
		const d = ds.find((x) => x.id === data);
		item.method = ['solution', 'array', 'mirror', 'revolve'].includes(String(d?.type)) ? 'nodal' : 'points';
	}
	ev.push({ id: '__adhoc_group', data, items: [item] });
	return { spec: s, group: '__adhoc_group' };
}

// ---- dataset values, nodal values ----------------------------------------------------------------------------------

/** The step a single-step request resolves to: the pick, else the dataset's own single step, else the last step. */
function stepFor(sol: Solution, pick: number | 'last' | 'first' | undefined, rootSteps: unknown): number {
	const sel = pick ?? rootSteps ?? 'last';
	return stepIndices(sol, sel).at(sel === 'first' ? 0 : -1) ?? 0;
}

const flats = new WeakMap<Space, Triangles>();
const flatOf = (sp: Space): Triangles => { let t = flats.get(sp); if (!t) { t = flatBody(sp); flats.set(sp, t); } return t; };

const surfaces = new WeakMap<Space, Map<string, BodySurface>>();
/** Outer surface of a 3D body, of the cells where the expression has values. */
function surfaceOf(sp: Space, open: boolean, on: Uint8Array | null): BodySurface {
	let m = surfaces.get(sp);
	if (!m) surfaces.set(sp, (m = new Map()));
	const key = `${open}:${on?.join('') ?? ''}`;
	let b = m.get(key);
	if (!b) { m.clear(); m.set(key, (b = bodySurface(sp, { open, on }))); }
	return b;
}
/** Those cells that lie in the drawn bodies. */
const within = (on: Uint8Array | null, bodies: Uint8Array | undefined, mesh: Mesh): Uint8Array | null => (bodies ? Uint8Array.from(mesh.cells.domain, (d, c) => (bodies[d] && (!on || on[c]) ? 1 : 0)) : on);
/** 1 per cell with values of the expression, null = all of them. */
function cellsWith(f: { unsolvedAt(ps: PointSet): Uint8Array | null }, mesh: Mesh): Uint8Array | null {
	const nc = nCells(mesh), q = NODE_REF[mesh.cells.type]!, k = NPC[mesh.cells.type], rd = q.length / k, ref = new Float64Array(3 * nc);
	const mid = Array.from({ length: rd }, (_, s) => { let v = 0; for (let a = 0; a < k; a++) v += q[rd * a + s]! / k; return v; });
	for (let c = 0; c < nc; c++) ref.set(mid, 3 * c);
	const off = f.unsolvedAt({ ...FRESH, mesh, n: nc, x: new Float64Array(mesh.dim * nc), cell: Int32Array.from({ ...FRESH, length: nc }, (_, c) => c), ref });
	return off ? off.map((x) => 1 - x) : null;
}

/** Instants of one period that a formula is computed at. */
export const INSTANTS = 32;

/** At most `max` points of a set, spread over it. */
function some(ps: PointSet, max: number): PointSet {
	const st = Math.ceil(ps.n / max);
	if (st <= 1) return ps;
	const n = Math.floor((ps.n - 1) / st) + 1, d = ps.mesh.dim;
	const take = <T extends Float64Array | Int32Array>(a: T, w: number): T => { const out = new (a.constructor as new (n: number) => T)(w * n); for (let i = 0; i < n; i++) for (let k = 0; k < w; k++) out[w * i + k] = a[w * st * i + k]!; return out; };
	const D = ps.map?.space.dim ?? d, M = ps.map;
	return {
		...FRESH, mesh: ps.mesh, n, x: take(ps.x, d), cell: take(ps.cell, 1), ref: take(ps.ref, 3), ...(ps.facets ? { facets: take(ps.facets, 2) } : {}), ...(ps.normal ? { normal: take(ps.normal, D) } : {}), ...(ps.tangent ? { tangent: take(ps.tangent, D) } : {}),
		...(M ? { map: { space: M.space, X: take(M.X, D), outer: take(M.outer, 1), inner: take(M.inner, 1), phi: M.phi && take(M.phi, 1) } } : {}),
	};
}

/**
 * How the value of a formula moves with the phase of the waves in it (DevLog-102). Linear in the fields: its parts at the
 * points (SI), value = re cos(phi) - im sin(phi); they are the formula at phase 0 and, with the sign turned, a quarter period on.
 * A product or ratio of fields has to be computed at each instant, where it has a real value at all of them. A formula that
 * counts with amplitudes stands still. null: nothing in it moves.
 */
export function movingOf(sol: Solution, expr: string, ps: PointSet, o: ExprOptions & { mesh: Mesh }): Moving | null {
	const how = { ...o, real: true, space: ps.map?.space ?? null }, whole = compileFieldExpr(sol, expr, how), still = whole.still;
	if (whole.motion === 'none') return null;
	// a part or the size of one field means that field in motion, as the stored part of the old names does
	const one = oneNameOnly(expr), size = one?.fn === 'abs', src = size ? one.name : expr, by = one?.fn ? compileFieldExpr(sol, one.name, how) : whole;
	if (by.motion === 'linear') {
		const at = (phase: number) => compileFieldExpr(sol, src, { ...how, wave: { ...FRESH, phase } }).evaluate(ps);
		return { kind: 'linear', of: size ? 'abs' : 'part', re: Float64Array.from(at(0)), im: by.waves ? at(Math.PI / 2).map((x) => -x) : null, still };
	}
	if (whole.motion === 'amplitudes') return { kind: 'none', why: COUNTS, still };
	const few = some(ps, 4000), now = whole.evaluate(few);
	try {
		// the opposite phase first: there a root fails at once
		for (let k = 0; k < INSTANTS; k++) {
			const v = compileFieldExpr(sol, expr, { ...how, wave: { ...FRESH, phase: (2 * Math.PI * ((k * 9 + 16) % INSTANTS)) / INSTANTS, instant: true } }).evaluate(few);
			if (v.some((x, i) => !Number.isFinite(x) && Number.isFinite(now[i]!))) return { kind: 'none', why: NO_VALUE, still };
		}
	} catch { return { kind: 'none', why: NO_VALUE, still }; }
	return { kind: 'formula', differs: whole.differs, still };
}

export function evalDataset(spec: unknown, id: string, expr: string | null, run: AdapterRun, o: { step?: number | 'last' | 'first'; unit?: string; memo?: DatasetMemo; more?: readonly string[]; open?: boolean; bodies?: Uint8Array; motion?: boolean; phase?: number } = {}): DatasetValues {
	const ix = indexSpec(spec), sol = run.solution, mesh = run.mesh;
	const st = sol.steps;
	const empty = (error: string, step = 0): DatasetValues => ({ id, type: 'solution', dim: mesh.dim, points: new Float64Array(0), values: null, unit: '', siUnit: '', continuous: true, outside: [], step, stepValue: st ? (st.values[step] ?? null) : null, stepUnit: st?.unit ?? null, error });
	const c = chainOf(ix, id);
	if ('error' in c) return empty(c.error);
	if (!run.studies.includes(c.study)) return empty(notSolvedText(c.study));
	const d = c.chain[0]!;
	if (d.type === 'solution') return empty(`'${id}' is a solution dataset: use nodal values for its field plots`);
	let step: number;
	try { step = stepFor(sol, o.step, c.root.steps); } catch (e) { return empty(msg(e)); }
	let b: Built;
	try { b = buildDataset(c.chain, spec, run, o.memo); } catch (e) { return empty(msg(e), step); }
	if (b.kind === 'solution') return empty('solution dataset', step);
	const pid = physicsIdOf(ix, c.study);
	// line and point datasets: DG0 fields through the @amp/post corner recovery (smooth: no staircase along a cut line,
	// jumps kept at domain interfaces; the 2D view's rule); max / min / integrals keep the exact cell values
	const how = { mesh, params: run.params, step, smooth: true, real: true, solved: solvedOf(spec, mesh, c.study, b.kind === 'plane' || b.kind === 'space' ? 'map' : 'values'), ...(pid ? { physicsId: pid } : {}) };
	let tri: Triangles | null = null, body: BodySurface | null = null;
	if (b.kind === 'plane') tri = b.tri;
	else if (b.kind === 'space') {
		const sp = b.space;
		try {
			if (sp.dim === 2) tri = flatOf(sp);
			else body = surfaceOf(sp, !!o.open, within(expr === null ? null : cellsWith(compileFieldExpr(sol, expr, { ...how, space: sp }), mesh), o.bodies, mesh));
		} catch (e) { return empty(msg(e), step); }
	}
	const ps: PointSet = b.kind === 'space' ? (body ?? tri!).points : b.points;
	const out: DatasetValues = {
		id, type: d.type as DatasetValues['type'], dim: ps.map?.space.dim ?? mesh.dim, points: Float64Array.from(ps.map?.X ?? ps.x), values: null, unit: '', siUnit: '', continuous: true,
		outside: [], step, stepValue: st ? (st.values[step] ?? null) : null, stepUnit: st?.unit ?? null, ...noted(b),
		...(b.kind === 'line' ? { s: Float64Array.from(b.s), length: b.length, covered: b.covered, ...(b.mode === 'crossing' ? { pieces: Float64Array.from(b.pieces) } : {}) } : {}),
		...(b.kind === 'edge' ? { s: Float64Array.from(b.s), length: b.length, chains: b.chainPoints.map(([a, e]) => [a, e] as [number, number]) } : {}),
		...(tri ? { picture: { uv: Float64Array.from(tri.uv), domain: Int32Array.from(tri.domain), lines: Float64Array.from(tri.lines), boundary: Int32Array.from(tri.boundary), ...(b.kind === 'plane' ? { axes: { u: b.u, v: b.v, normal: b.normal, origin: b.origin } } : {}) } } : {}),
		...(body ? { body: { normal: body.normal.slice(), domain: body.domain.slice(), edges: body.edges.slice() } } : {}),
	};
	for (let i = 0; i < ps.n; i++) if (ps.cell[i]! < 0) out.outside.push(i);
	if (expr === null) return out;
	try {
		const r = evalPoint(sol, expr, ps, o.phase !== undefined ? { ...how, wave: { ...FRESH, phase: o.phase, instant: true } } : how);
		const disp = displayOf(r.dim, r.unit, o.unit);
		out.values = r.values.map(disp.conv);
		if (ps.map?.space.arrays.length) out.turn = phaseSlope(ps.map.space, sol, step);
		out.unit = disp.unit; out.siUnit = r.unit; out.continuous = r.continuous; if (r.complex) out.complex = true; out.factor = disp.conv(1) - disp.conv(0);
		if (o.motion) out.motion = movingOf(sol, expr, ps, how);
	} catch (e) { out.error = msg(e); }
	if (o.more) out.more = o.more.map((x) => { try { const r = evalPoint(sol, x, ps, how); return { values: Float64Array.from(r.values), unit: r.unit }; } catch (e) { return { error: msg(e) }; } });
	return out;
}

/** Point set of every mesh node, each in the first cell that has it. */
function nodePoints(mesh: Mesh): PointSet {
	const type = mesh.cells.type, ref0 = NODE_REF[type];
	if (!ref0) throw new Error(`nodal values: cell type ${type} not supported`);
	const dim = mesh.dim, nn = mesh.nodes.length / dim, conn = mesh.cells.conn;
	const rd = type.startsWith('tet') || type === 'hex8' ? 3 : 2, npc = ref0.length / rd;
	const cell = new Int32Array(nn).fill(-1), ref = new Float64Array(3 * nn);
	for (let c = 0; c * npc < conn.length; c++)
		for (let a = 0; a < npc; a++) {
			const n = conn[c * npc + a]!;
			if (cell[n]! >= 0) continue;
			cell[n] = c;
			for (let s = 0; s < rd; s++) ref[3 * n + s] = ref0[rd * a + s]!;
		}
	return { mesh, n: nn, x: Float64Array.from(mesh.nodes), cell, ref };
}

/** Points of the cells with their places. */
function pointsIn(mesh: Mesh, points: CellPoints | 'cells'): PointSet {
	let at: CellPoints;
	if (points === 'cells') {
		const R = NODE_REF[mesh.cells.type], k = NPC[mesh.cells.type], nc = nCells(mesh);
		if (!R) throw new Error(`values per cell: cell type ${mesh.cells.type} not supported`);
		const rd = R.length / k;
		at = { cell: new Int32Array(k * nc), ref: new Float64Array(3 * k * nc) };
		for (let i = 0; i < k * nc; i++) { at.cell[i] = Math.floor(i / k); for (let d = 0; d < rd; d++) at.ref[3 * i + d] = R[rd * (i % k) + d]!; }
	} else at = points;
	const n = at.cell.length, dim = mesh.dim, x = new Float64Array(dim * n), X = new Float64Array(dim);
	for (let i = 0; i < n; i++) { mapToPhysical(mesh, at.cell[i]!, at.ref.subarray(3 * i, 3 * i + 3), X); x.set(X, dim * i); }
	return { ...FRESH, mesh, n, x, cell: at.cell, ref: at.ref };
}

export function evalNodal(spec: unknown, expr: string, run: AdapterRun, o: { step?: number | 'last' | 'first'; unit?: string; dataset?: string; at?: CellPoints | 'cells'; motion?: boolean; phase?: number } = {}): NodalValues {
	const sol = run.solution, mesh = run.mesh;
	const space = mesh.cells.type === 'tri6' || mesh.cells.type === 'tet10' ? 'H1P2' : 'H1P1';
	const fail = (error: string, step = 0): NodalValues => ({ values: null, space, unit: '', siUnit: '', continuous: true, step, meshHash: mesh.hash, error });
	const ix = indexSpec(spec);
	let study = run.studies[0], rootSteps: unknown;
	if (o.dataset) {
		const c = chainOf(ix, o.dataset);
		if ('error' in c) return fail(c.error);
		// the nodal values of an array are those of the solved cell; the graphics view draws the copies
		if (c.chain[0]!.type !== 'solution' && !(c.chain[0]!.type === 'array' && c.chain.length === 2)) return fail(`nodal values read a solution dataset ('${o.dataset}' is ${c.chain[0]!.type})`);
		if (!run.studies.includes(c.study)) return fail(notSolvedText(c.study));
		study = c.study; rootSteps = c.root.steps;
	}
	let step: number;
	try { step = stepFor(sol, o.step, rootSteps); } catch (e) { return fail(msg(e)); }
	try {
		const pid = study ? physicsIdOf(ix, study) : undefined;
		const how = { mesh, params: run.params, step, real: true, ...(o.at ? { smooth: true } : {}), ...(study ? { solved: solvedOf(spec, mesh, study, 'map') } : {}), ...(pid ? { physicsId: pid } : {}) };
		const f = compileFieldExpr(sol, expr, o.phase !== undefined ? { ...how, wave: { ...FRESH, phase: o.phase, instant: true } } : how), ps = o.at ? pointsIn(mesh, o.at) : nodePoints(mesh), v = f.evaluate(ps);
		const disp = displayOf(f.dim, f.unit, o.unit);
		return { values: v.map(disp.conv), space, unit: disp.unit, siUnit: f.unit, continuous: f.continuous, step, meshHash: mesh.hash, ...(o.motion ? { motion: movingOf(sol, expr, ps, how) } : {}) };
	} catch (e) { return fail(msg(e), step); }
}

/** Single value of an evaluation item (headlines, eval harness): its first value at its step (single-step items) or at the last step of its selection. */
export function evalItemValue(spec: unknown, itemId: string, run: AdapterRun, o: { step?: number | 'last' | 'first'; point?: number; memo?: DatasetMemo } = {}): ({ value: number; unit: string } & Exclude<ItemValue, { error: string }>) | { error: string } {
	const ix = indexSpec(spec);
	const e = ix.items.get(itemId);
	if (!e) return { error: `evaluation item '${itemId}' not found` };
	const { item: it, group: g } = e;
	if (it.enabled === false || g.enabled === false) return { error: `evaluation item '${itemId}' is disabled` };
	const c = chainOf(ix, it.data ?? g.data);
	if ('error' in c) return c;
	let step: number;
	try {
		const sel = itemSteps(ix, it, g);
		step = o.step !== undefined ? stepFor(run.solution, o.step, undefined) : (stepIndices(run.solution, sel).at(-1) ?? 0);
	} catch (err) { return { error: msg(err) }; }
	const vals = evalItemAt({ ix, run, ...(o.memo ? { memo: o.memo } : {}) }, it, g, step);
	const v = vals[o.point ?? 0];
	if (!v) return { error: `item '${itemId}' has ${vals.length} value(s), no index ${o.point ?? 0}` };
	if ('error' in v) return v;
	try { const d = displayOf(v.dim, v.siUnit, it.unit); return { ...v, value: d.conv(v.si), unit: d.unit }; } catch (err) { return { error: msg(err) }; }
}
