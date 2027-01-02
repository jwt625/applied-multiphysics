// SPDX-License-Identifier: GPL-3.0-or-later
// Results API of the web app (lane R3, DevLog-028; contracts C6 results messages, C10). Every number comes from the
// @amp/post kernels through results/adapter.ts, evaluated in the post worker; this module is the main-thread side that
// the Results tree / plot groups (lane R2), the Table tab, the headlines and the agent host call.
//
//   const rc = resultsClient(session.post);
//   const run = await runOf(session);                         // the displayed dataset (single run or sweep point)
//   const t = await rc.table(spec, 'ev_std1', [run]);         // evaluation group or table -> rows x columns
//   const d = await rc.datasetValues(spec, 'cl1', 'solid.sxx', run, { step: 'last' });   // points, s, values
//   const f = await rc.nodalValues(spec, 'solid.sxx/sigma_inf', run, { dataset: 'sol_std1' }); // colour plots
//   const e = await rc.evaluate(spec, { data: 'sol_std1', kind: 'max', expr: 'solid.mises', over: ['dom:plate'], method: 'nodal' }, [run]);
//
// Values live in session memory only (DevLog-023 s.5.1): the worker caches them by artifactKey(node hash, run id), so
// an edit recomputes only the nodes whose hash changed (changedResultNodes) and their dependents. No export.
import type { Mesh, Solution } from '@amp/spec/types';
import { runId } from '@amp/spec';
import { headOf, valuesOf, type FieldValues, type SolutionHead } from './run-fields.ts';

// ---- shared shapes (adapter, worker, client) -------------------------------------------------------------------

/** Params of a run: SI value and dimension per name (resolveParams(spec.params).scope, or a sweep point's params). */
export type ParamMap = ReadonlyMap<string, { si: number; dim: readonly number[] }>;

/** One solved dataset that results nodes are evaluated on. */
export interface ResultsRun {
	/** run id: sha-256 of the canonical C5 run record (`runId` of @amp/spec); the worker holds runs by this key */
	key: string;
	solution: Solution;
	/** the mesh the solution was computed on (hash = solution.meshHash) */
	mesh: Mesh;
	params: ParamMap;
	/** the study this run answers for (runStudies): an item whose root study is not listed is not evaluated (HeadlineItem.study) */
	studies: string[];
	/** dataset label shown in tables: '' for a single run, 'D = 4 mm' for a sweep point */
	label: string;
}

/** What crosses to the worker for a run already held there (no arrays). */
export interface RunRef { key: string; studies: string[]; label: string }

/** Diagnostics of one evaluated value (honesty rules: method, points used, outside / NaN, line coverage). */
export interface CellMeta {
	/** value in SI and its SI unit */
	si: number;
	siUnit: string;
	method?: string;
	n?: number;
	nOutside?: number;
	nNaN?: number;
	coverage?: { covered: number; length: number };
	/** location of a max / min (m) */
	at?: number[];
	/** false when the expression jumps across elements (d(), DG0) */
	continuous?: boolean;
	/** whose values are read where a cut lies on the border of two domains */
	notes?: string[];
	/** region measure of integrals and averages */
	measure?: { value: number; unit: string };
}

export type ColumnKind = 'index' | 'dataset' | 'step' | 'item';
export interface TableColumn {
	key: string;
	/** header without the unit, e.g. 'kt', 'T_E', 'freq' */
	name: string;
	/** item columns with a label: its text, for legends (`[k]` added for the k-th point) */
	label?: string;
	/** display unit of the values ('' for dimensionless and text columns) */
	unit: string;
	kind: ColumnKind;
	/** item columns: the evaluation item, its type and expression; a point item over several points has one column per point */
	item?: string;
	type?: string;
	expr?: string;
	/** point items: the point (m) of this column */
	point?: number[];
	/** tooltip text (method, dataset, selection) */
	tip: string;
}
export interface TableRow {
	/** cells in column order: index / step / item columns numbers (null = not evaluated), dataset column text */
	cells: Array<number | string | null>;
	/** per cell: diagnostics (item cells) or null */
	meta: Array<CellMeta | null>;
	/** per cell: why it has no value, or null */
	errors: Array<string | null>;
	/** run key and step index of the row */
	run: string;
	step: number;
}
export interface ResultTable {
	/** the table id (tables section) or the evaluation group id */
	id: string;
	group: string;
	label: string;
	/** rows (default): one row per step per run; columns: the view transposes */
	orient: 'rows' | 'columns';
	columns: TableColumn[];
	rows: TableRow[];
	/** reasons the whole group is not evaluated (unknown id, disabled, study not solved, ...) */
	errors: string[];
	/** node hash (C10) of the group and the run keys the rows come from */
	hash: string;
	runs: string[];
	/** worker time, ms (0 when served from the cache) */
	ms: number;
	cached: boolean;
}

/** Triangles of a cut plane or a flat body: points 3 k, 3 k + 1, 3 k + 2 of the dataset make triangle k. */
export interface DatasetPicture {
	/** coordinates in the picture, 2 per point, m */
	uv: Float64Array;
	/** domain index of each triangle in the mesh of the solution */
	domain: Int32Array;
	/** border lines: both ends (4 numbers per line), m, and the boundary index of each */
	lines: Float64Array;
	boundary: Int32Array;
	/** cut planes: directions to the right and up in the picture, the normal, the point at (0, 0) */
	axes?: { u: number[]; v: number[]; normal: number[]; origin: number[] };
}

/** Outer surface of a 3D body: points 3 k, 3 k + 1, 3 k + 2 of the dataset make triangle k. */
export interface DatasetBody {
	/** unit normal per point */
	normal: Float32Array;
	/** domain index of each triangle in the mesh of the solution */
	domain: Int32Array;
	/** drawn edges, as pairs of points */
	edges: Int32Array;
}

/** How a formula moves over a period of the waves in it. */
export type Moving = { /** stored sizes in the formula, which stand still */ still: string[] } & (
	/** value = re cos(phi) - im sin(phi) of the formula, or of the name in the abs() around it (`of`); SI. im null: a real mode */
	| { kind: 'linear'; of: 'part' | 'abs'; re: Float64Array; im: Float64Array | null }
	/** not linear in the fields: computed at each instant (`phase` of the request) */
	| { kind: 'formula'; /** the still picture comes from complex products: another number than that of an instant */ differs: boolean }
	/** it stands still, for this reason */
	| { kind: 'none'; why: string });

/** An expression on the points of a dataset, for line graphs, point graphs and plot markers. */
export interface DatasetValues {
	id: string;
	type: 'solution' | 'cutpoint' | 'cutline' | 'edge' | 'cutplane' | 'array' | 'mirror' | 'revolve';
	/** coordinates per point (2 or 3) */
	dim: number;
	/** point coordinates, dim * n, m */
	points: Float64Array;
	/** arc length per point (cut lines, edges), m */
	s?: Float64Array;
	/** edges: [first, end) point ranges of each connected chain (do not join chains in a plot) */
	chains?: Array<[number, number]>;
	/** cut lines in crossing mode: element pieces (arc length start, end) inside the mesh */
	pieces?: Float64Array;
	/** cut lines: full length and the length inside the mesh, m; edges: total length */
	length?: number;
	covered?: number;
	/** cut planes and flat bodies (copies, mirrored halves): triangles with three points each, in the coordinates of the picture */
	/** displayed value = factor times SI, plus an offset for temperatures */
	factor?: number;
	picture?: DatasetPicture;
	/** 3D bodies (copies, mirrored halves, revolved sections) */
	body?: DatasetBody;
	/** further expressions at the same points, SI, or the reason there is none */
	more?: Array<{ values: Float64Array; unit: string } | { error: string }>;
	/** how the expression moves with the phase, when asked for; null: not at all */
	motion?: Moving | null;
	/** set: the values are the real part of a complex result */
	complex?: true;
	/** arrays: largest change of phase per metre between the copies, rad/m */
	turn?: number;
	/** the expression at the points in `unit` (null without an expression) */
	values: Float64Array | null;
	unit: string;
	siUnit: string;
	continuous: boolean;
	/** whose values are read where a cut lies on the border of two domains */
	notes?: string[];
	/** indices of points outside the mesh (values NaN) */
	outside: number[];
	step: number;
	/** step value (time, frequency, eigenvalue, parameter) and unit, null for stationary solutions */
	stepValue: number | null;
	stepUnit: string | null;
	error?: string;
}

/** Points given by their cell and reference coordinates (3 per point). */
export interface CellPoints { cell: Int32Array; ref: Float64Array }

/** An expression at every mesh node (each node evaluated in its first cell): a P1 / P2 nodal field for colour plots. */
export interface NodalValues {
	values: Float64Array | null;
	/** H1P2 on tri6 / tet10 / quadratic meshes, H1P1 otherwise: how to interpolate `values` */
	space: 'H1P1' | 'H1P2';
	unit: string;
	siUnit: string;
	/** false for d() and DG0 expressions: the node value is the first cell's (discontinuous field) */
	continuous: boolean;
	step: number;
	meshHash: string;
	/** how the expression moves with the phase, when asked for; null: not at all */
	motion?: Moving | null;
	error?: string;
}

/** Ad hoc evaluation (agent `evaluate`, plot max / min markers): the same path as a spec item, nothing is stored. */
export interface AdhocRequest {
	/** dataset id the evaluation reads (a solution, cut point, cut line or edge dataset) */
	data: string;
	kind: 'point' | 'global' | 'integral' | 'average' | 'max' | 'min' | 'measure';
	expr?: string;
	unit?: string;
	/** selection for integral / average / max / min / measure on a solution dataset */
	over?: string[];
	method?: 'nodal' | 'quad' | 'points' | 'lattice';
	/** a temporary cut line on `data` (SI m or spec quantities), with optional uniform point count */
	from?: unknown[];
	to?: unknown[];
	n?: number;
	/** temporary cut points on `data` */
	points?: unknown[][];
	steps?: unknown;
}

export type StepPick = number | 'last' | 'first';

/** Error text of a table cell whose step is outside its item's own step selection (headlines skip such rows). */
export const NOT_SELECTED = 'step not selected by the item';

/** fields of a held run (`id`: that very sending of it) by their places in the solution */
export interface FieldsWanted { key: string; id: number; at: number[] }

// ---- worker messages (C6 results set; the post worker answers them through the adapter) ------------------------

export type ResultsToWorker =
	| { type: 'results:run'; req: number; key: string; /** the fields without their values */ solution: SolutionHead; mesh: Mesh; params: ParamMap }
	| { type: 'results:fields'; req: number; key: string; id: number; values: FieldValues[] }
	| { type: 'results:drop'; req: number; key: string }
	| { type: 'results:table'; req: number; spec: unknown; id: string; runs: RunRef[] }
	| { type: 'results:dataset'; req: number; spec: unknown; id: string; expr: string | null; unit?: string; run: RunRef; step?: StepPick; more?: string[]; open?: boolean; bodies?: Uint8Array; motion?: boolean; phase?: number }
	| { type: 'results:nodal'; req: number; spec: unknown; expr: string; unit?: string; dataset?: string; run: RunRef; step?: StepPick; /** at these points of the cells instead of the nodes; 'cells': at the nodes of every cell, read in that cell */ at?: CellPoints | 'cells'; /** tell how the expression moves with the phase */ motion?: boolean; /** the formula at this instant of the waves, rad */ phase?: number }
	| { type: 'results:adhoc'; req: number; spec: unknown; q: AdhocRequest; runs: RunRef[] };

export type ResultsFromWorker =
	| { type: 'results:ok'; req: number }
	/** instead of an answer: the evaluation reads these fields of the runs; send them and ask again */
	| { type: 'results:need'; req: number; runs: FieldsWanted[] }
	| { type: 'results:table'; req: number; table: ResultTable }
	| { type: 'results:dataset'; req: number; values: DatasetValues }
	| { type: 'results:nodal'; req: number; values: NodalValues };

// ---- main-thread client -----------------------------------------------------------------------------------------

type WorkerCall = (m: Record<string, unknown> & { type: string }, transfer?: Transferable[]) => Promise<unknown>;
/** The post worker client (post/client.ts PostClient), structurally: only its request / reply call is used. */
export interface PostLike { call(m: never): Promise<unknown> }

/** Plain JSON copy of spec data (the model's parsed data; strips anything not structured-cloneable). */
const plain = (spec: unknown): unknown => (spec === null || spec === undefined ? null : JSON.parse(JSON.stringify(spec)));

export class ResultsClient {
	private call: WorkerCall;
	/** runs the worker holds (key -> solution object), most recently used last */
	private held = new Map<string, Solution>();
	/** params that the worker has with a run: others that only evaluations name may come without another solve */
	private heldParams = new Map<string, ParamMap>();
	static readonly MAX_RUNS = 4;

	constructor(post: PostLike | WorkerCall) {
		this.call = typeof post === 'function' ? post : (m) => (post.call as unknown as WorkerCall).call(post, m);
	}

	/** solutions that were released: not sent again for a request that still runs */
	private gone = new WeakSet<Solution>();

	/** The run is not needed again: free it at once instead of with the next ones. */
	release(key: string): void {
		const sol = this.held.get(key);
		if (sol) this.gone.add(sol);
		this.heldParams.delete(key);
		if (this.held.delete(key)) this.call({ type: 'results:drop', key }).catch(() => {});
	}

	/** Make the worker hold a run (copies the mesh and the solution without its field values once per run key; LRU of MAX_RUNS). */
	async hold(run: ResultsRun): Promise<RunRef> {
		if (this.held.get(run.key) !== run.solution || !sameParams(this.heldParams.get(run.key), run.params)) {
			this.heldParams.set(run.key, run.params);
			await this.call({ type: 'results:run', key: run.key, solution: headOf(run.solution), mesh: run.mesh, params: new Map(run.params) });
			this.held.delete(run.key);
			this.held.set(run.key, run.solution);
			while (this.held.size > ResultsClient.MAX_RUNS) {
				const k = this.held.keys().next().value!;
				this.held.delete(k);
				this.heldParams.delete(k);
				this.call({ type: 'results:drop', key: k }).catch(() => {}); // a worker that ended holds nothing
			}
		} else { this.held.delete(run.key); this.held.set(run.key, run.solution); }
		return { key: run.key, studies: run.studies, label: run.label };
	}

	/** Hold the runs and send one request; when another caller's hold evicted a run in between ("not held"), hold
	 *  again and retry once (audit 6). */
	private async withRuns<T>(runs: ResultsRun[], send: (refs: RunRef[]) => Promise<T>): Promise<T> {
		const refs: RunRef[] = [];
		for (const r of runs) { this.gone.delete(r.solution); refs.push(await this.hold(r)); }
		try { return await send(refs); }
		catch (e) {
			if (!(e instanceof Error) || !/is not held/.test(e.message)) throw e;
			if (runs.some((r) => this.gone.has(r.solution))) throw new Error('the solution was released while it was read');
			for (const r of runs) { this.held.delete(r.key); await this.hold(r); }
			return send(refs);
		}
	}

	/** One request: as long as the worker names fields that it has to read, send them and ask again. */
	private async ask<T extends ResultsFromWorker['type']>(runs: ResultsRun[], m: Record<string, unknown> & { type: string }): Promise<Extract<ResultsFromWorker, { type: T }>> {
		for (let k = 0; k < 1000; k++) {
			const r = (await this.call(m)) as ResultsFromWorker;
			if (r.type !== 'results:need') return r as Extract<ResultsFromWorker, { type: T }>;
			for (const w of r.runs) await this.call({ type: 'results:fields', key: w.key, id: w.id, values: valuesOf(runs.find((x) => x.key === w.key)!.solution, w.at) });
		}
		throw new Error('the evaluation asks for fields without end');
	}

	/** An evaluation group or a table (by id) over one or more runs: one row per step per run. */
	table(spec: unknown, id: string, runs: ResultsRun[]): Promise<ResultTable> {
		const sp = plain(spec);
		return this.withRuns(runs, async (refs) => (await this.ask<'results:table'>(runs, { type: 'results:table', spec: sp, id, runs: refs })).table);
	}

	/** Points (and arc length) of a dataset, with an expression at them (null: points only). */
	datasetValues(spec: unknown, id: string, expr: string | null, run: ResultsRun, o: { step?: StepPick; unit?: string; /** further expressions at the same points */ more?: string[]; /** a full turn is drawn without its last quarter */ open?: boolean; /** 1 per domain that a 3D body is drawn with (absent = all) */ bodies?: Uint8Array; /** tell how the expression moves with the phase */ motion?: boolean; /** the formula at this instant of the waves, rad */ phase?: number } = {}): Promise<DatasetValues> {
		const sp = plain(spec);
		return this.withRuns([run], async ([ref]) => (await this.ask<'results:dataset'>([run], { type: 'results:dataset', spec: sp, id, expr, run: ref, ...(o.step !== undefined ? { step: o.step } : {}), ...(o.unit ? { unit: o.unit } : {}), ...(o.more?.length ? { more: o.more } : {}), ...(o.open ? { open: true } : {}), ...(o.bodies ? { bodies: Uint8Array.from(o.bodies) } : {}), ...(o.motion ? { motion: true } : {}), ...(o.phase !== undefined ? { phase: o.phase } : {}) })).values);
	}

	/** An expression at every mesh node (colour plots of expressions; `dataset` = the solution dataset whose root study must match). */
	nodalValues(spec: unknown, expr: string, run: ResultsRun, o: { step?: StepPick; unit?: string; dataset?: string; /** at these points, each read in its own cell, instead of the nodes; 'cells': at the nodes of every cell */ at?: CellPoints | 'cells'; /** tell how the expression moves with the phase */ motion?: boolean; /** the formula at this instant of the waves, rad */ phase?: number } = {}): Promise<NodalValues> {
		const sp = plain(spec);
		return this.withRuns([run], async ([ref]) => (await this.ask<'results:nodal'>([run], { type: 'results:nodal', spec: sp, expr, run: ref, ...(o.step !== undefined ? { step: o.step } : {}), ...(o.unit ? { unit: o.unit } : {}), ...(o.dataset ? { dataset: o.dataset } : {}), ...(o.at ? { at: o.at } : {}), ...(o.motion ? { motion: true } : {}), ...(o.phase !== undefined ? { phase: o.phase } : {}) })).values);
	}

	/** Ad hoc evaluation through a temporary item (and cut line / points): a one-column table; nothing is stored. */
	evaluate(spec: unknown, q: AdhocRequest, runs: ResultsRun[]): Promise<ResultTable> {
		const sp = plain(spec);
		return this.withRuns(runs, async (refs) => (await this.ask<'results:table'>(runs, { type: 'results:adhoc', spec: sp, q, runs: refs })).table);
	}
}

const sameParams = (a: ParamMap | undefined, b: ParamMap): boolean => a === b || (!!a && a.size === b.size && [...b].every(([k, v]) => a.get(k)?.si === v.si));

const clients = new WeakMap<object, ResultsClient>();
/** One ResultsClient per post worker client. */
export function resultsClient(post: PostLike): ResultsClient {
	let c = clients.get(post);
	if (!c) { c = new ResultsClient(post); clients.set(post, c); }
	return c;
}

// ---- runs of a workbench / Play session --------------------------------------------------------------------------

/** The part of a Session the results layer reads (structural, so tests and other hosts can supply it). */
export interface RunSource {
	solution: Solution | null;
	mesh: Mesh | null;
	activeParams: ParamMap | undefined;
	activeLabel: string;
	model: { data: unknown };
	/** study of the shown solution; absent / null = the first study */
	solvedStudy?: string | null;
	/** the studies the shown solution answers for, when it is a labelled point of a sweep (Session.answers) */
	answers?: readonly string[] | null;
}

const keys = new WeakMap<Solution, Promise<string>>();
/** Run id of a solution (cached per solution object). */
export function runKey(sol: Solution): Promise<string> {
	let k = keys.get(sol);
	if (!k) { k = runId(sol.run); keys.set(sol, k); }
	return k;
}

/** The words for a dataset whose study was not computed. */
export const notSolvedText = (study: string): string => `study '${study}' has no results yet`;

/** What was solved: a study by its name, or the list of the studies that the run answers for. Only a point of a sweep
 *  that is shown with its label has two: the sweep, and the study it repeats, at the values of that point. */
export type Solved = string | null | undefined | readonly string[];
/** The one study that was solved, of all that the run answers for; null: not named, the first of the model. */
export const ownStudy = (solved: Solved): string | null => (typeof solved === 'string' ? solved : (solved?.[0] ?? null));
/** The study a run answers for, as a list: the computed one (`solved`; without a name the first, which the runner solves
 *  then) and no other. One solve of a study is not the sweep over it, and a point of the sweep is not the study at the
 *  values of the model. Empty when the model has no study of that name (any more). */
export function runStudies(spec: unknown, solved?: Solved): string[] {
	const st = ((spec as { studies?: Array<{ id?: unknown }> } | null)?.studies ?? []);
	if (typeof solved === 'object' && solved) return solved.filter((x) => st.some((y) => y.id === x));
	const own = solved ? st.find((x) => x.id === solved) : st[0];
	return own && typeof own.id === 'string' ? [own.id] : [];
}

const solvedParams = new WeakMap<Solution, ParamMap>();
/** Params of a solution: the ones first seen with this solution object (snapshot), else `current`. */
export function paramsOf(sol: Solution, current: ParamMap): ParamMap {
	let p = solvedParams.get(sol);
	if (!p) { p = new Map(current); solvedParams.set(sol, p); }
	return p;
}
/** Params that only evaluations name were changed: the solution stays right, and is read with the new ones. */
export function setParams(sol: Solution, now: ParamMap): void { if (!sameParams(solvedParams.get(sol), now)) solvedParams.set(sol, new Map(now)); }
/** The displayed dataset of a session as a run (null without a solution on its mesh). The params are the ones first
 *  seen with this solution object (a later param edit without a re-solve does not mix new params with the old
 *  field; the solution is badged stale meanwhile). */
export async function runOf(s: RunSource): Promise<ResultsRun | null> {
	const sol = s.solution, mesh = s.mesh;
	if (!sol || !mesh || !s.activeParams || sol.meshHash !== mesh.hash) return null;
	const params = paramsOf(sol, s.activeParams);
	return { key: await runKey(sol), solution: sol, mesh, params, studies: runStudies(s.model.data, s.answers ?? s.solvedStudy), label: s.activeLabel };
}
