// SPDX-License-Identifier: GPL-3.0-or-later
// Results tree operations (DevLog-027 s.1.2, DevLog-023 s.3.4): "+" menus generated from the schema unions of
// @amp/spec (dataset, evaluation item, plot group and plot item types), node templates, and the JSON Patch of each
// tree action (add, delete, duplicate, enable / disable, move). Every action is one patch, applied as one operation by
// the caller, so a UI gesture and an agent `apply_ops` with the same patch give the same YAML text.
// Templates are filled from the model only (DevLog-023 s.3.1 rule 5): the solved study (else the first), its first solution dataset (made with the entry when there is none), the
// mesh bounding box, the first domain / boundary id, the first field of the solution (or of RESULT_NAMES), and the
// display unit the spec already uses for that expression. Nothing physical is invented; a type whose inputs do not
// exist is listed with the reason instead.
import { applyPatch, DATASET_TYPES, EVAL_ITEM_TYPES, PLOT_GROUP_TYPES, PLOT_ITEM_TYPES, resultUnits, type ResultSection } from '@amp/spec';
import type { FieldData, JsonPatchOp, Mesh, Solution } from '@amp/spec/types';
import { compileFieldExpr } from '@amp/post';
import { givenName, givenScalar } from '@amp/post/pairs';
import { datasetStudy, unsolvedStudy } from '../state/study-results.ts';
import { bodyBox, chainTo, DATASET_LABEL, datasetShape, misfit, periodSteps, physicsOf, siVec, symmetryPlanes, type Scope } from './chains.ts';
export { DATASET_LABEL };
import { ownStudy, runStudies, type Solved } from './api.ts';

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x: unknown): O[] => (Array.isArray(x) ? (x.filter(isObj) as O[]) : []);
const str = (x: unknown): string => (typeof x === 'string' ? x : '');

/** What the templates may read: the spec data, the current mesh and solution (both optional). */
export interface PlotCtx {
	data: unknown;
	mesh?: Mesh | null;
	sol?: Solution | null;
	/** study of `sol`, or all it answers for (Session.answers); null: the first */
	study?: Solved;
	/** fields and scalars per physics type when no solution exists (RESULT_NAMES of @amp/physics) */
	names?: Record<string, { fields: string[]; scalars: string[] }>;
	/** resolved parameters, for lengths that name them */
	params?: Scope | null;
}

export interface MenuEntry {
	/** dataset the new node reads (a menu opened on that dataset) */
	on?: string;
	section: ResultSection;
	/** node type (evaluation groups: 'group', tables: 'table') */
	type: string;
	label: string;
	/** id of the group the item goes into (items only) */
	group?: string;
	/** why the entry cannot be added now (shown in the tooltip; the entry is disabled) */
	disabled?: string;
	tip: string;
}

export const EVAL_LABEL: Record<string, string> = {
	point: 'Point Evaluation', global: 'Global Evaluation', integral: 'Integration', average: 'Average', max: 'Maximum', min: 'Minimum', measure: 'Measure'
};
export const GROUP_LABEL: Record<string, string> = { plot1d: '1D Plot Group', plot2d: '2D Plot Group', plot3d: '3D Plot Group' };
export const ITEM_LABEL: Record<string, string> = {
	linegraph: 'Line Graph', pointgraph: 'Point Graph', global: 'Global', tablegraph: 'Table Graph', farfield: 'Far Field Pattern', spacings: 'Mode Spacings',
	surface: 'Surface', contour: 'Contour', arrow: 'Arrow Surface', streamline: 'Streamline', line: 'Line', maxmin: 'Max/Min Marker', point: 'Point', mesh: 'Mesh',
	deformation: 'Deformation', height: 'Height', slice: 'Slice', isosurface: 'Isosurface', volume: 'Volume'
};
/** What an entry of the Add menu makes, in a few words. */
const DATASET_TIP: Record<string, string> = {
	solution: 'the fields a study computed', cutpoint: 'values at points you give', cutline: 'values along a straight line', edge: 'values along a side of the drawing', cutplane: 'a flat cut through a 3D body',
	revolve: 'the (r, z) section turned about the axis into a 3D body', mirror: 'the other halves of a body cut at symmetry planes', array: 'copies of a periodic cell, each with its phase', join: 'the difference of two solutions'
};
const EVAL_TIP: Record<string, string> = {
	point: 'a value at each point of a Cut Point dataset', global: 'a quantity of the whole model, such as a frequency or a capacitance', integral: 'sum over domains, sides or a cut', average: 'mean over domains, sides or a cut', max: 'largest value and where it is', min: 'smallest value and where it is', measure: 'length, area or volume'
};
const ID_PREFIX: Record<string, string> = {
	solution: 'sol', cutpoint: 'cpt', cutline: 'cln', edge: 'edg', cutplane: 'cpl', revolve: 'rev', mirror: 'mir', array: 'arr', join: 'join',
	group: 'ev', table: 'tbl', plot1d: 'pg1d', plot2d: 'pg2d', plot3d: 'pg3d',
	linegraph: 'lg', pointgraph: 'ptg', global: 'glb', tablegraph: 'tg', farfield: 'ff', spacings: 'spc', surface: 'surf', contour: 'cont', arrow: 'arr', streamline: 'strm', line: 'line',
	maxmin: 'mm', point: 'pt', mesh: 'mesh', deformation: 'dfm', height: 'hgt', slice: 'slc', isosurface: 'iso', volume: 'vol',
	integral: 'int', average: 'avg', max: 'max', min: 'min', measure: 'meas'
};

/** Every string at an `id` key anywhere in the data (one id namespace, C10). */
export function allIds(data: unknown, out = new Set<string>()): Set<string> {
	if (Array.isArray(data)) for (const x of data) allIds(x, out);
	else if (isObj(data)) for (const [k, v] of Object.entries(data)) { if (k === 'id' && typeof v === 'string') out.add(v); else allIds(v, out); }
	return out;
}
/** First free id `<prefix><n>` (n from 1). */
export function freshId(used: Set<string>, prefix: string): string {
	for (let n = 1; ; n++) { const id = `${prefix}${n}`; if (!used.has(id)) { used.add(id); return id; } }
}

const results = (data: unknown): O => (isObj(data) && isObj(data.results) ? data.results : {});
const section = (data: unknown, sec: ResultSection): O[] => arr(results(data)[sec]);
const geomDim = (data: unknown): number => Number((isObj(data) && isObj(data.geometry) ? data.geometry.dim : 2) ?? 2) || 2;
const axisym = (data: unknown): boolean => !!(isObj(data) && isObj(data.geometry) && data.geometry.axisym);

const datasetsOf = (data: unknown, pred: (s: ReturnType<typeof datasetShape>, d: O) => boolean): string[] =>
	section(data, 'datasets').filter((d) => d.enabled !== false && pred(datasetShape(data, str(d.id)), d)).map((d) => str(d.id));

/** The first physics of the solved study, and what plots and evaluations start with: the first field, vector and scalar, each under the physics that made it. */
function fieldsOf(ctx: PlotCtx): { phys: string; field: string | null; vector: string | null; /** displacement of a solid */ move: string | null; scalar: string | null } {
	const data = ctx.data;
	const ph = isObj(data) ? arr(data.physics) : [];
	const st = isObj(data) ? arr(data.studies) : [];
	const own = ctx.sol ? runStudies(data, ctx.study)[0] : undefined, mine = own === undefined ? [] : physicsOf(data, own).map((p) => str(p.id));
	const want = new Set(mine.length ? mine : st.flatMap((s) => (Array.isArray(s.physics) ? s.physics.map(String) : [])));
	const p = ph.find((x) => want.has(str(x.id))) ?? ph[0];
	const phys = str(p?.id);
	if (ctx.sol) {
		// the fields of the first physics by their name, those of the others as <physics>.<name>
		const own = (x: { physics?: string }) => !x.physics || x.physics === phys;
		const all = ctx.sol.fields, call = (x: FieldData): FieldData => { const q = givenName(all, x.name, x.physics); return q.fn ? x : { ...x, name: q.name }; };
		const f = [...ctx.sol.fields.filter(own), ...ctx.sol.fields.filter((x) => !own(x)).map((x) => ({ ...x, name: `${x.physics}.${call(x).name}` }))].map((x) => (x.name.includes('.') ? x : call(x)));
		const draw = (x: { space: string }) => x.space === 'H1P1' || x.space === 'H1P2' || x.space === 'DG0';
		const first = (ok: (n: number) => boolean) => { const x = f.find((q) => ok(q.components) && draw(q)); return x ? exprOf(x.physics ?? phys, x.name) : null; };
		const disp = f.find((q) => q.components > 1 && draw(q) && /(^|\.)u$/.test(q.name) && ph.some((x) => x.id === (q.physics ?? phys) && x.type === 'elastic'));
		// scalars of several physics are kept as <physics id>.<name>
		const sc = Object.keys(ctx.sol.scalars ?? {})[0], tagged = sc !== undefined && ph.some((x) => sc.startsWith(`${str(x.id)}.`));
		const move = disp ? exprOf(disp.physics ?? phys, disp.name) : null, vector = first((n) => n > 1), size = move ?? vector;
		// a vibration mode holds vectors only: their size
		return { phys, field: first((n) => n === 1) ?? (size && `${size}.norm`), vector, move, scalar: sc === undefined ? null : givenScalar(ctx.sol.scalars, tagged ? sc : exprOf(phys, sc)) };
	}
	const n = ctx.names?.[str(p?.type)];
	const field = n?.fields.find((x) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(x)), scalar = n?.scalars.find((x) => !x.includes('<'));
	return { phys, field: field === undefined ? null : exprOf(phys, field), vector: null, move: null, scalar: scalar === undefined ? null : exprOf(phys, scalar) };
}
/** with several physics a scalar already has the name of its physics */
const exprOf = (phys: string, name: string) => (phys && !name.includes('.') ? `${phys}.${name}` : name);
/** The spec's display unit for an expression, when it already has one (e.g. solid.sxx -> MPa). */
const unitFor = (data: unknown, expr: string): string | undefined => resultUnits(results(data)).find((r) => r.expr === expr)?.unit;
/** The value has a real and an imaginary part: a picture shows the real one, an evaluation has to name the part. */
export function isWave(ctx: Pick<PlotCtx, 'sol' | 'mesh'>, expr: string): boolean {
	try { return !!ctx.sol && !!ctx.mesh && compileFieldExpr(ctx.sol, expr, { mesh: ctx.mesh, real: true }).complex; } catch { return false; }
}
/** Expression of the default field: the spec's first surface, else the first scalar field. */
function defaultExpr(ctx: PlotCtx): string | null {
	const surf = section(ctx.data, 'plots').filter((g) => !ctx.sol || !g.data || answered(ctx, g.data)).flatMap((g) => arr(g.items)).find((it) => it.type === 'surface' && typeof it.expr === 'string');
	if (surf) return str(surf.expr);
	return fieldsOf(ctx).field;
}

/** Bounding box of the mesh (SI m), or null. */
export function meshBox(mesh: Mesh | null | undefined): { lo: number[]; hi: number[] } | null {
	if (!mesh) return null;
	const d = mesh.dim, N = mesh.nodes, lo = Array(d).fill(Infinity), hi = Array(d).fill(-Infinity);
	for (let i = 0; i < N.length; i += d) for (let k = 0; k < d; k++) { const v = N[i + k]!; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
	return Number.isFinite(lo[0]) ? { lo, hi } : null;
}
/** Length unit for coordinates written by the UI (display only: mm for a 50 mm model). */
export function coordUnit(mesh: Mesh | null | undefined): { unit: string; f: number } {
	const b = meshBox(mesh);
	const size = b ? Math.max(...b.hi.map((v, i) => v - b.lo[i]!)) : 1;
	return size < 1e-4 ? { unit: 'um', f: 1e6 } : size < 0.2 ? { unit: 'mm', f: 1e3 } : size < 2 ? { unit: 'cm', f: 1e2 } : { unit: 'm', f: 1 };
}
/** A point (SI m) as a spec vector in the model's length unit, rounded to 6 significant digits. */
export function vec(p: readonly number[], u: { unit: string; f: number }): { value: number[]; unit: string } {
	return { value: p.map((v) => (v === 0 ? 0 : Number((v * u.f).toPrecision(6)))), unit: u.unit };
}

type Built = { node: O } | { disabled: string };

/** The study of the shown solution, else the first one. */
const solvedOf = (ctx: PlotCtx): string | null => (ctx.sol ? runStudies(ctx.data, ctx.study)[0] : undefined) ?? firstStudy(ctx.data);
function firstStudy(data: unknown): string | null {
	const st = isObj(data) ? arr(data.studies) : [];
	return st.length ? str(st[0]!.id) : null;
}
/** The first of `ids` that reads the solved study; without one, or without a solution, the first. */
function bestOf(ctx: PlotCtx, ids: string[]): string | undefined {
	return (ctx.sol ? ids.find((id) => answered(ctx, id)) : undefined) ?? ids[0];
}
const answered = (ctx: PlotCtx, id: unknown): boolean => datasetStudy(ctx.data, id) !== null && unsolvedStudy(ctx.data, id, ctx.study) === null;
function firstSolution(ctx: PlotCtx): string | null {
	return bestOf(ctx, section(ctx.data, 'datasets').filter((d) => d.type === 'solution' && d.enabled !== false).map((d) => str(d.id))) ?? null;
}
const firstDomain = (mesh: Mesh | null | undefined): string | null => mesh?.entities.domains[0]?.id ?? null;
const firstBoundary = (mesh: Mesh | null | undefined): string | null => mesh?.entities.boundaries[0]?.id ?? null;

/** Plane of a mirror across the axis: the side of the body at `at`; a plane through the origin is not written out. */
function mirrorPlane(box: { lo: number[]; hi: number[] }, axis: number, at: number, u: { unit: string; f: number }): O {
	const size = Math.max(...box.hi.map((h, k) => h - box.lo[k]!));
	return { normal: box.lo.map((_, k) => (k === axis ? 1 : 0)), ...(Math.abs(at) > 1e-9 * size ? { point: vec(box.lo.map((_, k) => (k === axis ? at : 0)), u) } : {}) };
}

/** A dataset on the dataset `on`, with defaults from the box of its body. */
export function datasetOn(ctx: PlotCtx, type: string, id: string, on: string): Built {
	const data = ctx.data, all = section(data, 'datasets'), src = all.find((d) => d.id === on), s = datasetShape(data, on), why = src ? misfit(type, s, str(src.type)) : `no dataset ${on}`;
	if (why) return { disabled: why };
	if (type === 'edge') { const b = firstBoundary(ctx.mesh); return b ? { node: { id, type, data: on, select: [b] } } : { disabled: 'mesh the model first (needs a boundary id)' }; }
	if (type === 'revolve') return { node: { id, type, data: on, sweep: { value: 360, unit: 'deg' }, layers: 64 } };
	const box = bodyBox(data, on, ctx.mesh, ctx.params ?? undefined), u = coordUnit(ctx.mesh);
	if (!box) return { disabled: 'mesh the model first' };
	const mid = box.lo.map((v, k) => 0.5 * (v + box.hi[k]!)), wide = box.hi.map((h, k) => h - box.lo[k]!), D = mid.length, plane = chainTo(data, on).find((d) => d.type === 'cutplane');
	const n = plane ? siVec(plane.normal, ctx.params ?? undefined) : null, p = plane ? siVec(plane.point, ctx.params ?? undefined) : null, l = n ? Math.hypot(...n) : 0;
	const at = p && p.length === D ? p : mid;
	switch (type) {
		case 'cutpoint': return { node: { id, type, data: on, points: [vec(at, u)] } };
		case 'cutline': {
			// along the longest side, in the plane when it lies on one
			const dirs = mid.map((_, k) => mid.map((_x, a) => (a === k ? 1 : 0) - (n && l ? (n[a]! * n[k]!) / (l * l) : 0)));
			const best = dirs.map((v, k) => Math.hypot(...v) * wide[k]!).reduce((m, x, k, L) => (x > L[m]! * (1 + 1e-9) ? k : m), 0), e = dirs[best]!, half = 0.5 * wide[best]!;
			const c = plane ? at.map((v, k) => v + (mid[best]! - at[best]!) * e[k]!) : mid;
			return { node: { id, type, data: on, from: vec(c.map((v, k) => v - half * e[k]!), u), to: vec(c.map((v, k) => v + half * e[k]!), u) } };
		}
		// a revolved body is opened along its axis
		case 'cutplane': return { node: { id, type, data: on, point: vec(mid, u), normal: s.revolved ? [0, 1, 0] : [0, 0, 1] } };
		case 'mirror': {
			const marked = symmetryPlanes(data, ctx.mesh, ownStudy(ctx.study)), own = src!.type === 'solution' && marked.length ? marked : [{ axis: s.axisym ? 1 : 0, at: box.lo[s.axisym ? 1 : 0]!, sign: 1 }];
			const solid = own.some((m) => m.sign < 0) ? physicsOf(data, ownStudy(ctx.study)).find((p) => p.type === 'elastic')?.id : undefined;
			return { node: { id, type, data: on, planes: own.map((m) => mirrorPlane(box, m.axis, m.at, u)), ...(solid ? { parity: { [String(solid)]: own.map((m) => m.sign) } } : {}) } };
		}
		case 'array': {
			const per = ctx.mesh && src!.type === 'solution' ? periodSteps(data, ctx.mesh).length : 0;
			if (per) return { node: { id, type, data: on, copies: Array(per).fill(per === 1 ? 5 : 3) } };
			const axis = s.axisym ? 1 : 0;
			return { node: { id, type, data: on, copies: [3], offsets: [vec(wide.map((w, k) => (k === axis ? w : 0)), u)], phase: 'off' } };
		}
	}
	return { disabled: `unknown dataset type ${type}` };
}

function datasetTemplate(ctx: PlotCtx, type: string, id: string): Built {
	const data = ctx.data, gd = geomDim(data), sol = firstSolution(ctx), box = meshBox(ctx.mesh), u = coordUnit(ctx.mesh);
	const needSol = (): Built | null => (sol ? null : { disabled: NO_STUDY });
	const centre = box ? box.lo.map((v, i) => 0.5 * (v + box.hi[i]!)) : Array(gd).fill(0);
	switch (type) {
		case 'solution': {
			const st = firstStudy(data);
			return st ? { node: { id, type, data: st } } : { disabled: 'the model has no study' };
		}
		case 'cutpoint': return needSol() ?? { node: { id, type, data: sol, points: [vec(centre, u)] } };
		case 'cutline': {
			if (!box) return { disabled: 'mesh the model first (the line runs along the bounding-box diagonal)' };
			return needSol() ?? { node: { id, type, data: sol, from: vec(box.lo, u), to: vec(box.hi, u) } };
		}
		case 'edge': {
			if (gd === 3) return { disabled: '3D edges are not in the mesh entity table yet' };
			const b = firstBoundary(ctx.mesh);
			if (!b) return { disabled: 'mesh the model first (needs a boundary id)' };
			return needSol() ?? { node: { id, type, data: sol, select: [b] } };
		}
		case 'cutplane': {
			if (gd === 3) return needSol() ?? { node: { id, type, data: sol, point: vec(centre, u), normal: [0, 0, 1] } };
			const body = bestOf(ctx, datasetsOf(data, (s) => s.kind === 'domain' && s.dim === 3));
			return body ? datasetOn(ctx, type, id, body) : { disabled: axisym(data) ? 'add a Revolution dataset first' : 'a cut plane needs a 3D model' };
		}
		case 'revolve': return !axisym(data) ? { disabled: 'a revolution needs an axisymmetric model' } : needSol() ?? { node: { id, type, data: sol, sweep: { value: 360, unit: 'deg' }, layers: 64 } };
		case 'mirror': return needSol() ?? (box ? datasetOn(ctx, type, id, sol!) : { node: { id, type, data: sol, planes: [{ normal: axisym(data) ? [0, 1] : gd === 3 ? [1, 0, 0] : [1, 0] }] } });
		case 'array': {
			const n = Math.max(0, ...arr(isObj(data) ? data.physics : undefined).map((p) => arr(p.bcs).filter((b) => b.type === 'periodic').length));
			return !n ? { disabled: 'an array needs a periodic condition in the model' } : needSol() ?? { node: { id, type, data: sol, copies: Array(n).fill(3) } };
		}
		case 'join': {
			const ds = section(data, 'datasets').filter((d) => d.type === 'solution');
			return ds.length < 2 ? { disabled: 'a join needs two solution datasets' } : { node: { id, type, a: ds[0]!.id, b: ds[1]!.id, op: 'difference' } };
		}
	}
	return { disabled: `unknown dataset type ${type}` };
}

/** Evaluation item on the group's dataset: `over` the first domain when that dataset is a solution. */
function evalItemTemplate(ctx: PlotCtx, group: O, type: string, id: string): Built {
	const data = ctx.data, f = fieldsOf(ctx), e0 = defaultExpr(ctx), e = e0 && isWave(ctx, e0) ? `real(${e0})` : e0, dsId = str(group.data);
	const shape = datasetShape(data, dsId);
	const dom = firstDomain(ctx.mesh);
	const unit = (x: string) => { const u = unitFor(data, x === e && e0 ? e0 : x); return u ? { unit: u } : {}; };
	const over = (): O | Built => (shape.entities && shape.kind === 'domain' ? (dom ? { over: [dom] } : { disabled: 'mesh the model first (needs a domain id)' }) : {});
	switch (type) {
		case 'point': {
			const cp = bestOf(ctx, datasetsOf(data, (s) => s.kind === 'points'));
			if (!cp) return { disabled: 'add a Cut Point dataset first' };
			return e ? { node: { id, type, data: cp, expr: e, ...unit(e) } } : { disabled: 'no field to evaluate (Compute first)' };
		}
		case 'global': {
			const sc = f.scalar;
			return sc ? { node: { id, type, expr: sc } } : { disabled: 'the solution has no module scalar (Compute first)' };
		}
		case 'integral': case 'average': case 'max': case 'min': {
			if (!e) return { disabled: 'no field to evaluate (Compute first)' };
			const o = over();
			if ('disabled' in o) return o as Built;
			return { node: { id, type, expr: e, ...unit(e), ...o, ...(type === 'max' || type === 'min' ? { method: shape.kind === 'domain' ? 'nodal' : 'points' } : {}) } };
		}
		case 'measure': {
			const o = over();
			if ('disabled' in o) return o as Built;
			return { node: { id, type, ...o } };
		}
	}
	return { disabled: `unknown evaluation type ${type}` };
}

function plotGroupTemplate(ctx: PlotCtx, type: string, id: string, used: Set<string>, on?: string): Built {
	const data = ctx.data, gd = geomDim(data);
	if (type === 'plot1d') {
		if (!on) return { node: { id, type, items: [] } };
		const e = defaultExpr(ctx), item = datasetShape(data, on).kind === 'points' ? 'pointgraph' : 'linegraph', unit = e ? unitFor(data, e) : undefined;
		return e ? { node: { id, type, items: [{ id: freshId(used, ID_PREFIX[item]!), type: item, data: on, ...(item === 'linegraph' ? { x: 'arc' } : {}), expr: e, ...(unit ? { unit } : {}) }] } } : { disabled: 'no field to plot (Compute first)' };
	}
	const want = type === 'plot2d' ? 2 : 3;
	const ds = on ?? bestOf(ctx, datasetsOf(data, (s) => (s.kind === 'domain' && s.dim === want) || (want === 2 && s.kind === 'plane')));
	if (!ds) return { disabled: want === 2 ? (gd === 3 ? 'add a Cut Plane dataset first' : NO_STUDY) : gd === 3 ? NO_STUDY : 'a 3D plot group needs a 3D model or a Revolution dataset' };
	const e = defaultExpr(ctx);
	const items = e ? [{ id: freshId(used, ID_PREFIX.surface!), type: 'surface', expr: e, ...(unitFor(data, e) ? { unit: unitFor(data, e) } : {}) }] : [];
	return { node: { id, type, data: ds, items } };
}

/** Plot items that are drawn on cut planes, mirrored, revolved and chained bodies. */
const DRAWN = new Set(['surface', 'volume', 'contour', 'deformation']);
/** Whether a plot item of this type is drawn on a derived dataset (cut plane, mirrored, repeated or revolved body). */
export const drawnOn = (data: unknown, dataset: unknown, type: string): boolean => DRAWN.has(type) || (type === 'slice' && datasetShape(data, str(dataset)).dim === 3);
/** Two copies of a body that a turn about z maps onto itself (periodic condition with m): x and y components and a real
 *  solution that changes sign are right in the copy only when they are evaluated there. */
const halfTurn = (data: unknown, d: O): boolean => Array.isArray(d.copies) && d.copies.length === 1 && Number(d.copies[0]) === 2
	&& arr(isObj(data) ? data.physics : null).some((p) => Array.isArray(p.bcs) && (p.bcs as O[]).some((b) => b.type === 'periodic' && (b.settings as O | undefined)?.m !== undefined));
/** The plot of this dataset is made from its own points (gfx/DatasetView.svelte); a solution and its plain array are drawn on the mesh. */
export function derived(data: unknown, d: O): boolean {
	if (d.type === 'solution' || d.type === 'join') return false;
	return d.type !== 'array' || halfTurn(data, d) || section(data, 'datasets').find((x) => x.id === d.data)?.type !== 'solution';
}

/** The dataset is the solution of an eigen study. */
const modesOf = (data: unknown, d: O): boolean => d.type === 'solution' && !!(data as { studies?: O[] } | null)?.studies?.some((s) => s.id === d.data && s.type === 'eigen');

function plotItemTemplate(ctx: PlotCtx, group: O, type: string, id: string): Built {
	const data = ctx.data, f = fieldsOf(ctx), e = defaultExpr(ctx);
	const unit = (x: string) => { const u = unitFor(data, x); return u ? { unit: u } : {}; };
	const needE = (): Built | null => (e ? null : { disabled: 'no field to plot (Compute first)' });
	const vecE = f.vector;
	const needV = (): Built | null => (vecE ? null : { disabled: 'the solution has no vector field (Compute first)' });
	const box = meshBox(ctx.mesh), u = coordUnit(ctx.mesh), src = section(data, 'datasets').find((d) => d.id === group.data);
	if (group.type !== 'plot1d' && src && derived(data, src) && !drawnOn(data, src.id, type)) return { disabled: `not drawn on a ${DATASET_LABEL[str(src.type)]?.toLowerCase()} yet` };
	switch (type) {
		case 'linegraph': {
			const ln = bestOf(ctx, datasetsOf(data, (s) => s.kind === 'line'));
			if (!ln) return { disabled: 'add a Cut Line or Edge dataset first (or draw one on the 2D canvas)' };
			return needE() ?? { node: { id, type, data: ln, x: 'arc', expr: e, ...unit(e!) } };
		}
		case 'pointgraph': {
			const cp = bestOf(ctx, datasetsOf(data, (s) => s.kind === 'points'));
			if (!cp) return { disabled: 'add a Cut Point dataset first' };
			return needE() ?? { node: { id, type, data: cp, expr: e, ...unit(e!) } };
		}
		case 'global': {
			const sc = f.scalar;
			return sc ? { node: { id, type, data: firstSolution(ctx), expr: sc } } : { disabled: 'the solution has no module scalar (Compute first)' };
		}
		case 'tablegraph': {
			const t = section(data, 'tables')[0];
			return t ? { node: { id, type, table: t.id } } : { disabled: 'add a Table first' };
		}
		case 'farfield': {
			const emw = ((data as { physics?: Array<{ type?: string; bcs?: Array<{ type?: string }> }> } | null)?.physics ?? []).find((p) => p.type === 'emw');
			if (!emw) return { disabled: 'a far field needs the 3D waves (emw)' };
			return { node: { id, type, data: firstSolution(ctx), quantity: emw.bcs?.some((b) => b.type === 'plane-wave') ? 'rcs' : 'realizedGain' } };
		}
		case 'spacings': {
			const eig = section(data, 'datasets').find((d) => modesOf(data, d));
			return eig ? { node: { id, type, data: str(eig.id) } } : { disabled: 'the statistics of spacings need an eigen study' };
		}
		case 'surface': case 'volume': return needE() ?? { node: { id, type, expr: e, ...unit(e!) } };
		case 'contour': return needE() ?? { node: { id, type, expr: e, ...unit(e!), levels: { count: 14 } } };
		case 'isosurface': return needE() ?? { node: { id, type, expr: e, ...unit(e!), levels: { count: 5 } } };
		case 'slice': {
			if (!box || box.lo.length !== 3) return { disabled: 'mesh the 3D model first' };
			return needE() ?? { node: { id, type, expr: e, ...unit(e!), normal: 'x', at: [{ value: Number((0.5 * (box.lo[0]! + box.hi[0]!) * u.f).toPrecision(6)), unit: u.unit }] } };
		}
		case 'arrow': case 'streamline': return needV() ?? { node: { id, type, expr: vecE } };
		case 'deformation': return needV() ?? { node: { id, type, expr: f.move ?? vecE, scale: 'auto' } };
		case 'line': {
			const gd = section(data, 'datasets').find((d) => d.id === group.data);
			if (gd?.type !== 'solution') return { disabled: `a line plot draws on the boundaries of a Solution dataset (the group's dataset is ${gd ? String(gd.type) : 'not set'})` };
			return needE() ?? { node: { id, type, expr: e, ...unit(e!) } };
		}
		case 'maxmin': return needE() ?? { node: { id, type, expr: e, ...unit(e!), show: 'both', method: 'nodal' } };
		case 'point': {
			const cp = bestOf(ctx, datasetsOf(data, (s) => s.kind === 'points' && s.dim === (group.type === 'plot3d' ? 3 : 2)));
			if (!cp) return { disabled: 'add a Cut Point dataset first (or click one on the 2D canvas)' };
			return { node: { id, type, data: cp, ...(e ? { expr: e, ...unit(e) } : {}) } };
		}
		case 'mesh': return { node: { id, type } };
		case 'height': return needE() ?? { node: { id, type, expr: e, ...unit(e!), scale: 'auto' } };
	}
	return { disabled: `unknown plot item type ${type}` };
}

/**
 * The model with the solution dataset a new entry reads: that of the solved study (without a solution: of the first one),
 * made when the model has none. `patch` adds it and goes into the operation of the entry; `made` is its id, else ''.
 */
export function withSolution(ctx: PlotCtx): { ctx: PlotCtx; data: unknown; id: string | null; patch: JsonPatchOp[]; made: string } {
	const data = ctx.data, id = firstSolution(ctx), st = solvedOf(ctx);
	if (!st || !isObj(data) || (id && (!ctx.sol || answered(ctx, id)))) return { ctx, data, id, patch: [], made: '' };
	const made = freshId(allIds(data), ID_PREFIX.solution!), patch = appendPatch(data, 'datasets', { id: made, type: 'solution', data: st });
	const next = applyPatch(data, patch).doc;
	return { ctx: { ...ctx, data: next }, data: next, id: made, patch, made };
}
const NO_STUDY = 'add a study first';

/** "+" menu of a folder (section) or of a group (its items). */
export function addMenu(ctx0: PlotCtx, sec: ResultSection, groupId?: string, on?: string): MenuEntry[] {
	const { ctx } = withSolution(ctx0), data = ctx.data, used = allIds(data);
	const out: MenuEntry[] = [];
	const push = (type: string, label: string, b: Built, tip: string, group?: string) => out.push({ section: sec, type, label, tip, ...(group ? { group } : {}), ...('disabled' in b ? { disabled: b.disabled } : {}) });
	const probe = new Set(used);
	if (sec === 'datasets' && on) {
		// only what fits this dataset
		const src = section(data, 'datasets').find((d) => d.id === on), s = datasetShape(data, on), at = (section: ResultSection, type: string, label: string, b: Built, tip: string) => out.push({ section, type, label, tip, on, ...('disabled' in b ? { disabled: b.disabled } : {}) });
		if (!src || !s.kind) return out;
		for (const t of DATASET_TYPES) if (t !== 'solution' && t !== 'join' && !misfit(t, s, str(src.type))) at('datasets', t, DATASET_LABEL[t] ?? t, datasetOn(ctx, t, 'x', on), `${DATASET_TIP[t] ?? DATASET_LABEL[t]}, from ${on}`);
		const g = s.kind === 'line' || s.kind === 'points' ? 'plot1d' : s.dim === 3 ? 'plot3d' : 'plot2d';
		at('plots', g, GROUP_LABEL[g]!, plotGroupTemplate(ctx, g, 'x', probe, on), `plot of ${on}`);
	} else if (sec === 'datasets') for (const t of DATASET_TYPES) push(t, DATASET_LABEL[t] ?? t, datasetTemplate(ctx, t, 'x'), DATASET_TIP[t] ?? '');
	else if (sec === 'tables') {
		const ev = section(data, 'evaluations')[0];
		push('table', 'Table', ev ? { node: {} } : { disabled: 'add an Evaluation Group first' }, 'table of an evaluation group (values in session memory)');
	} else if (sec === 'evaluations' && !groupId) {
		push('group', 'Evaluation Group', firstSolution(ctx) ? { node: {} } : { disabled: NO_STUDY }, 'evaluation group (items evaluated on its dataset; one table row per step)');
	} else if (sec === 'evaluations' && groupId) {
		const g = section(data, 'evaluations').find((x) => x.id === groupId);
		if (g) for (const t of EVAL_ITEM_TYPES) push(t, EVAL_LABEL[t] ?? t, evalItemTemplate(ctx, g, t, 'x'), EVAL_TIP[t] ?? '', groupId);
	} else if (sec === 'plots' && !groupId) {
		for (const t of PLOT_GROUP_TYPES) push(t, GROUP_LABEL[t] ?? t, plotGroupTemplate(ctx, t, 'x', probe), t === 'plot1d' ? 'curves over a line, a sweep or the steps' : t === 'plot2d' ? 'fields on a 2D model or a cut' : 'fields on a 3D body');
	} else if (sec === 'plots' && groupId) {
		const g = section(data, 'plots').find((x) => x.id === groupId);
		const types = g ? (PLOT_ITEM_TYPES as Record<string, readonly string[]>)[str(g.type)] ?? [] : [];
		for (const t of types) push(t, ITEM_LABEL[t] ?? t, plotItemTemplate(ctx, g!, t, 'x'), `${(ITEM_LABEL[t] ?? t).toLowerCase()} in ${str(g!.id)}`, groupId);
	}
	return out;
}

/** Patch that appends a node to an array at `arrPath` (creating /results and the section when absent). */
export function appendPatch(data: unknown, sec: ResultSection, value: O, groupIndex?: number): JsonPatchOp[] {
	const r = isObj(data) ? data.results : undefined;
	if (groupIndex !== undefined) return [{ op: 'add', path: `/results/${sec}/${groupIndex}/items/-`, value }];
	if (!isObj(r)) return [{ op: 'add', path: '/results', value: { [sec]: [value] } }];
	if (!Array.isArray(r[sec])) return [{ op: 'add', path: `/results/${sec}`, value: [value] }];
	return [{ op: 'add', path: `/results/${sec}/-`, value }];
}

/** Node of a menu entry with fresh ids (null when the entry is disabled). */
export function buildNode(ctx0: PlotCtx, e: MenuEntry): O | null {
	if (e.disabled) return null;
	const ctx = e.type === 'solution' ? ctx0 : withSolution(ctx0).ctx, data = ctx.data, used = allIds(data);
	const id = freshId(used, ID_PREFIX[e.type] ?? 'n');
	let b: Built;
	if (e.section === 'datasets') b = e.on ? datasetOn(ctx, e.type, id, e.on) : datasetTemplate(ctx, e.type, id);
	else if (e.section === 'tables') b = { node: { id, from: section(data, 'evaluations')[0]?.id } };
	else if (e.section === 'evaluations' && !e.group) b = { node: { id, data: firstSolution(ctx), items: [] } };
	else if (e.section === 'evaluations') b = evalItemTemplate(ctx, section(data, 'evaluations').find((x) => x.id === e.group) ?? {}, e.type, id);
	else if (!e.group) b = plotGroupTemplate(ctx, e.type, id, used, e.on);
	else b = plotItemTemplate(ctx, section(data, 'plots').find((x) => x.id === e.group) ?? {}, e.type, id);
	return 'node' in b ? b.node : null;
}

/** Add: one patch, the new node's id and JSON Pointer (index form, after the patch). */
export function addPatch(ctx: PlotCtx, e: MenuEntry, node = buildNode(ctx, e)): { patch: JsonPatchOp[]; id: string; pointer: string } | null {
	if (!node) return null;
	const sol = withSolution(ctx), reads = sol.made !== '' && node.id !== sol.made && Object.values(node).includes(sol.made);
	const data = reads ? sol.data : ctx.data, first = reads ? sol.patch : [];
	if (e.group) {
		const gi = section(data, e.section).findIndex((x) => x.id === e.group);
		if (gi < 0) return null;
		const n = arr(section(data, e.section)[gi]!.items).length;
		return { patch: [...first, ...appendPatch(data, e.section, node, gi)], id: str(node.id), pointer: `/results/${e.section}/${gi}/items/${n}` };
	}
	const n = section(data, e.section).length;
	return { patch: [...first, ...appendPatch(data, e.section, node)], id: str(node.id), pointer: `/results/${e.section}/${n}` };
}

/** Results node at a pointer `/results/<sec>/<i>[/items/<j>]`: the array, index and node. */
export function nodeAt(data: unknown, pointer: string): { sec: ResultSection; list: O[]; i: number; node: O; base: string } | null {
	const m = /^\/results\/(datasets|evaluations|tables|plots)\/(\d+)(?:\/items\/(\d+))?$/.exec(pointer);
	if (!m) return null;
	const sec = m[1] as ResultSection, gi = Number(m[2]);
	const g = section(data, sec)[gi];
	if (!g) return null;
	if (m[3] === undefined) return { sec, list: section(data, sec), i: gi, node: g, base: `/results/${sec}` };
	const items = arr(g.items), j = Number(m[3]);
	return items[j] ? { sec, list: items, i: j, node: items[j]!, base: `/results/${sec}/${gi}/items` } : null;
}

export function removePatch(data: unknown, pointer: string): JsonPatchOp[] {
	return nodeAt(data, pointer) ? [{ op: 'remove', path: pointer }] : [];
}

/**
 * Delete a node and every results node that reads it, transitively (a dataset, the datasets cut from it, the groups and
 * items that plot or evaluate them, tables of a removed evaluation group), in one patch, so the model stays valid.
 * Items are removed before groups, each list from the highest index down. `removed` lists the ids (the node first).
 */
export function cascadeRemovePatch(data: unknown, pointer: string): { patch: JsonPatchOp[]; removed: string[] } {
	const at = nodeAt(data, pointer);
	if (!at) return { patch: [], removed: [] };
	const r = results(data);
	const gone = new Set<string>([str(at.node.id)]);
	for (const it of arr(at.node.items)) gone.add(str(it.id));
	const reads = (n: O) => ['data', 'a', 'b', 'from', 'table'].some((k) => typeof n[k] === 'string' && gone.has(n[k] as string)) || (Array.isArray(n.columns) && n.columns.some((c) => gone.has(String(c))));
	for (let grew = true; grew; ) {
		grew = false;
		for (const sec of ['datasets', 'evaluations', 'tables', 'plots'] as const)
			for (const n of arr(r[sec])) {
				if (!gone.has(str(n.id)) && reads(n)) { gone.add(str(n.id)); for (const it of arr(n.items)) gone.add(str(it.id)); grew = true; }
				for (const it of arr(n.items)) if (!gone.has(str(it.id)) && reads(it)) { gone.add(str(it.id)); grew = true; }
			}
	}
	const items: Array<[number, number, string]> = [], tops: Array<[number, string]> = [];
	for (const sec of ['datasets', 'evaluations', 'tables', 'plots'] as const)
		arr(r[sec]).forEach((n, i) => {
			if (gone.has(str(n.id))) tops.push([i, `/results/${sec}/${i}`]);
			else arr(n.items).forEach((it, j) => { if (gone.has(str(it.id))) items.push([i, j, `/results/${sec}/${i}/items/${j}`]); });
		});
	items.sort((p, q) => q[1] - p[1]);
	tops.sort((p, q) => q[0] - p[0]);
	const patch: JsonPatchOp[] = [...items.map(([, , path]) => ({ op: 'remove' as const, path })), ...tops.map(([, path]) => ({ op: 'remove' as const, path }))];
	const first = str(at.node.id);
	return { patch, removed: [first, ...[...gone].filter((x) => x !== first)] };
}

/** Duplicate after the original, with fresh ids for the node and its items. */
export function duplicatePatch(data: unknown, pointer: string): { patch: JsonPatchOp[]; id: string; pointer: string } | null {
	const at = nodeAt(data, pointer);
	if (!at) return null;
	const used = allIds(data);
	const prefixOf = (id: string, type: string) => ID_PREFIX[type] ?? (id.replace(/\d+$/, '') || 'n');
	const copy = structuredClone(at.node) as O;
	copy.id = freshId(used, prefixOf(str(at.node.id), str(at.node.type) || (at.sec === 'tables' ? 'table' : at.sec === 'evaluations' ? 'group' : '')));
	if (Array.isArray(copy.items)) copy.items = (copy.items as O[]).map((it) => (isObj(it) ? { ...it, id: freshId(used, prefixOf(str(it.id), str(it.type))) } : it));
	const p = `${at.base}/${at.i + 1}`;
	return { patch: [{ op: 'add', path: p, value: copy }], id: str(copy.id), pointer: p };
}

/** Disable (`enabled: false`) or enable (the key removed: absent = enabled). */
export function togglePatch(data: unknown, pointer: string): JsonPatchOp[] {
	const at = nodeAt(data, pointer);
	if (!at) return [];
	return at.node.enabled === false ? [{ op: 'remove', path: `${pointer}/enabled` }] : [{ op: 'add', path: `${pointer}/enabled`, value: false }];
}

export function movePatch(data: unknown, pointer: string, dir: -1 | 1): { patch: JsonPatchOp[]; pointer: string } | null {
	const at = nodeAt(data, pointer);
	if (!at) return null;
	const j = at.i + dir;
	if (j < 0 || j >= at.list.length) return null;
	return { patch: [{ op: 'move', from: pointer, path: `${at.base}/${j}` }], pointer: `${at.base}/${j}` };
}

// ------------------------------------------------------------------------------------------------ quick view, drawing

/** Toolbar state of the quick view (Graphics) that "Save as plot group" writes. */
export interface QuickView {
	/** physics that made the shown field (absent: the first one of the solved study) */
	physics?: string;
	/** field name of the solution, its component (-1 magnitude) and number of components */
	field: string;
	comp: number;
	components: number;
	axisym: boolean;
	step: number;
	nSteps: number;
	/** display unit ('' for none: SI or a normalized eigenmode) */
	unit: string;
	rule: 'full' | 'robust';
	log: boolean;
	colormap: string;
	contours: boolean;
	/** number of contour levels drawn (nice ticks) */
	levels: number;
	wire: boolean;
	/** the body is drawn in its moved shape */
	deformed?: boolean;
}

/** Expression of a field component: `.x .y .z` (`.r .z`, `.r .phi .z` axisym), magnitude as sqrt of the squares. With the
 *  fields of the solution a part of a wave is written by the one name of the wave: `u_re` is u, `u_im` imag(u). */
export function componentExpr(phys: string, field: string, comp: number, n: number, axisym: boolean, fields: readonly FieldData[] = []): string {
	const own = givenName(fields, field, phys), base = exprOf(phys, own.name), part = (x: string) => (own.fn ? `${own.fn}(${x})` : x);
	if (n <= 1) return part(base);
	const names = axisym ? (n === 3 ? ['r', 'phi', 'z'] : ['r', 'z']) : ['x', 'y', 'z'].slice(0, n);
	if (comp >= 0) return part(`${base}.${names[comp]}`);
	// the length of the real part, not of the wave
	return `sqrt(${names.map((c) => `${own.name === field ? `${base}.${c}` : `${own.fn ?? 'real'}(${base}.${c})`}^2`).join(' + ')})`;
}

/** "Save as plot group": one patch adding a 2D or 3D group (surface, contour when on, mesh when wireframe). */
export function quickViewPatch(ctx: PlotCtx, q: QuickView, on?: string): { patch: JsonPatchOp[]; id: string; pointer: string } | null {
	const data = ctx.data, used = allIds(data);
	const gd = geomDim(data), ds = on ?? bestOf(ctx, datasetsOf(data, (s) => s.kind === 'domain' && s.dim === gd)), type = (on ? datasetShape(data, on).dim : gd) === 3 ? 'plot3d' : 'plot2d';
	const patch: JsonPatchOp[] = [];
	// values of the solved study belong to a dataset of that study; it is added when the model has none
	let dsId = ds && ctx.sol && !answered(ctx, ds) ? undefined : ds;
	let shadow = data;
	if (!dsId) {
		const st = solvedOf(ctx);
		if (!st) return null;
		dsId = freshId(used, ID_PREFIX.solution!);
		const n = { id: dsId, type: 'solution', data: st };
		patch.push(...appendPatch(data, 'datasets', n));
		shadow = { ...(isObj(data) ? data : {}), results: { ...results(data), datasets: [...section(data, 'datasets'), n] } };
	}
	const f = fieldsOf(ctx);
	const expr = componentExpr(q.physics || f.phys, q.field, q.comp, q.components, q.axisym, ctx.sol?.fields);
	const unit = q.unit ? { unit: q.unit } : {};
	const surf: O = { id: freshId(used, 'surf'), type: 'surface', expr, ...unit, ...(q.rule === 'robust' ? { range: { rule: 'p1-99' } } : {}), ...(q.colormap !== 'auto' ? { colormap: q.colormap } : {}), ...(q.log ? { log: true } : {}) };
	const items: O[] = [surf];
	if (q.contours && type === 'plot2d') items.push({ id: freshId(used, 'cont'), type: 'contour', expr, ...unit, levels: { count: q.levels } });
	if (q.wire) items.push({ id: freshId(used, 'mesh'), type: 'mesh' });
	const id = freshId(used, ID_PREFIX[type]!);
	const g: O = { id, type, data: dsId, ...(q.nSteps > 1 ? { steps: q.step } : {}), items };
	patch.push(...appendPatch(shadow, 'plots', g));
	return { patch, id, pointer: `/results/plots/${section(data, 'plots').length}` };
}

/** Drawn cut line (SI m ends): a cutline dataset and, optionally, a 1D group with a line graph of `expr`, one patch. */
export function cutLinePatch(ctx: PlotCtx, p0: readonly number[], p1: readonly number[], expr: string | null): { patch: JsonPatchOp[]; id: string; group: string | null; pointer: string } | null {
	const own = withSolution(ctx), data = own.data, used = allIds(data), sol = own.id;
	if (!sol) return null;
	const u = coordUnit(ctx.mesh);
	const id = freshId(used, 'cln');
	const ds: O = { id, type: 'cutline', data: sol, from: vec(p0, u), to: vec(p1, u) };
	const patch = [...own.patch, ...appendPatch(data, 'datasets', ds)];
	let group: string | null = null;
	if (expr) {
		group = freshId(used, 'pg1d');
		const shadow = { ...(isObj(data) ? data : {}), results: { ...results(data), datasets: [...section(data, 'datasets'), ds] } };
		const unit = unitFor(data, expr);
		patch.push(...appendPatch(shadow, 'plots', { id: group, type: 'plot1d', items: [{ id: freshId(used, 'lg'), type: 'linegraph', data: id, x: 'arc', expr, ...(unit ? { unit } : {}) }] }));
	}
	return { patch, id, group, pointer: `/results/datasets/${section(data, 'datasets').length}` };
}

/** Clicked cut point (SI m): a cutpoint dataset, one patch. */
export function cutPointPatch(ctx: PlotCtx, p: readonly number[]): { patch: JsonPatchOp[]; id: string; pointer: string } | null {
	const own = withSolution(ctx), data = own.data, used = allIds(data), sol = own.id;
	if (!sol) return null;
	const id = freshId(used, 'cpt');
	return { patch: [...own.patch, ...appendPatch(data, 'datasets', { id, type: 'cutpoint', data: sol, points: [vec(p, coordUnit(ctx.mesh))] })], id, pointer: `/results/datasets/${section(data, 'datasets').length}` };
}

/** One end of a cut line moved (SI m): a single-path replace, so a drag coalesces into one op. */
export function cutLineEndPatch(ctx: PlotCtx, pointer: string, end: 'from' | 'to', p: readonly number[]): JsonPatchOp[] {
	const at = nodeAt(ctx.data, pointer);
	if (!at || at.node.type !== 'cutline') return [];
	const prev = at.node[end];
	// keep the unit the end is written in when it is a {value, unit} vector of a length unit
	const pu = isObj(prev) && typeof prev.unit === 'string' ? prev.unit : null;
	const f = pu === 'm' ? 1 : pu === 'mm' ? 1e3 : pu === 'cm' ? 1e2 : pu === 'um' ? 1e6 : null;
	const u = pu && f ? { unit: pu, f } : coordUnit(ctx.mesh);
	return [{ op: 'replace', path: `${pointer}/${end}`, value: vec(p, u) }];
}

// ------------------------------------------------------------------------------------------------ x-amp-ref pickers

export interface RefOption { id: string; label: string; ok: boolean; why?: string }

/**
 * Candidate ids for an `x-amp-ref` field at `pointer` (Settings pickers, DevLog-025 s.5 R2): studies, datasets,
 * evaluation groups, tables, evaluation items, each marked compatible or not with the reason (CONTRACTS C10 table).
 */
export function refOptions(data: unknown, pointer: string, kind: string): RefOption[] {
	const m = /^\/results\/(datasets|evaluations|tables|plots)\/(\d+)(?:\/items\/(\d+))?\/([A-Za-z]+)$/.exec(pointer);
	const sec = m?.[1], gi = Number(m?.[2]), ii = m?.[3] === undefined ? -1 : Number(m[3]), key = m?.[4] ?? '';
	const g = sec ? section(data, sec as ResultSection)[gi] : undefined;
	const it = g && ii >= 0 ? arr(g.items)[ii] : undefined;
	const self = it ?? g;
	// start of a time study: a stationary study that solves one of its heat physics
	const from = /^\/studies\/(\d+)\/settings\/startFrom$/.exec(pointer);
	if (from && isObj(data)) {
		const all = arr(data.studies), heat = arr(data.physics).filter((p) => p.type === 'heat').map((p) => p.id), ids = (s: O | undefined): unknown[] => (Array.isArray(s?.physics) ? s.physics : []), own = ids(all[Number(from[1])]).filter((p) => heat.includes(p));
		return all.filter((_, i) => i !== Number(from[1])).map((x) => {
			const why = x.type !== 'stationary' ? 'not a stationary study' : own.every((p) => ids(x).includes(p)) ? '' : 'does not solve the same heat physics';
			return { id: str(x.id), label: `${str(x.id)} (${str(x.type)})`, ok: !why, ...(why ? { why } : {}) };
		});
	}
	if (kind === 'study') return (isObj(data) ? arr(data.studies) : []).map((x) => ({ id: str(x.id), label: `${str(x.id)} (${str(x.type)})`, ok: true }));
	if (kind === 'evaluation') return section(data, 'evaluations').map((x) => ({ id: str(x.id), label: str(x.id), ok: true }));
	if (kind === 'table') return section(data, 'tables').map((x) => ({ id: str(x.id), label: `${str(x.id)} (of ${str(x.from)})`, ok: true }));
	if (kind === 'item') {
		const t = section(data, 'tables').find((x) => x.id === self?.table);
		const ev = section(data, 'evaluations').find((x) => x.id === t?.from);
		return arr(ev?.items).map((x) => ({ id: str(x.id), label: `${str(x.id)} (${str(x.type)})`, ok: true }));
	}
	// datasets: compatibility by the reading node (C10)
	const need = ((): { test: (s: ReturnType<typeof datasetShape>, d: O) => boolean; what: string } => {
		const any = { test: () => true, what: 'any dataset' };
		if (sec === 'plots' && !it && key === 'data') {
			if (g?.type === 'plot2d') return { test: (s) => (s.kind === 'domain' && s.dim === 2) || s.kind === 'plane', what: 'a 2D dataset' };
			if (g?.type === 'plot3d') return { test: (s) => s.kind === 'domain' && s.dim === 3, what: 'a 3D dataset' };
			return any;
		}
		if (sec === 'plots' && it) {
			if (it.type === 'linegraph') return { test: (s) => s.kind === 'line', what: 'a line dataset (cut line, edge)' };
			if (it.type === 'pointgraph' || it.type === 'point') return { test: (s) => s.kind === 'points', what: 'a cut point dataset' };
			if (it.type === 'global') return any;
			if (it.type === 'spacings') return { test: (_s, d) => modesOf(data, d), what: 'the solution of an eigen study' };
			if (g?.type === 'plot2d') return { test: (s) => (s.kind === 'domain' && s.dim === 2) || s.kind === 'plane', what: 'a 2D dataset' };
			if (g?.type === 'plot3d') return { test: (s) => s.kind === 'domain' && s.dim === 3, what: 'a 3D dataset' };
		}
		if (sec === 'evaluations' && it?.type === 'point') return { test: (s) => s.kind === 'points', what: 'a cut point dataset' };
		if (sec === 'datasets' && g) {
			const type = str(g.type);
			return { test: (s, d) => !misfit(type, s, str(d.type)), what: '' };
		}
		return any;
	})();
	return section(data, 'datasets').filter((d) => d !== self).map((d) => {
		const s = datasetShape(data, str(d.id)), cycle = sec === 'datasets' && !!g && chainTo(data, d.id).includes(g), ok = !cycle && need.test(s, d);
		return { id: str(d.id), label: `${str(d.id)} (${str(d.type)})`, ok, ...(ok ? {} : { why: cycle ? 'reads this dataset' : need.what ? `needs ${need.what}` : misfit(str(g?.type), s, str(d.type)) }) };
	});
}
