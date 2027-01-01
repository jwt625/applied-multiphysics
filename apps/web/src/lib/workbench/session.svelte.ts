// SPDX-License-Identifier: GPL-3.0-or-later
// One open model with its engine and post workers: mesh and solution state, run scheduling (one run in flight, the
// latest request runs next), coarse runs during drags (sizes x2), progress for long runs.
// Freshness (audit B1): every solution is tagged with the spec hash it was computed from; it is fresh only while that
// hash equals the model's current spec hash and it came from a full-resolution run. A run that ends unavailable or in
// an error drops the solution (audit S1). Eval-case values are credited only when prepareRun reports using them (S2).
import { createOpLog, parseSpecText, parseYaml, resolveParams, resolveQuantity, resultsOf, runnable, units, type ParamInfo, type Registry, type SpecIssue } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import type { ConvergenceCurve, Mesh, Operation, ProgressMore, Solution } from '@amp/spec/types';
import { EngineClient, type RunOutcome } from '../engine/client';
import type { Picture } from '../engine/picture';
import { poolSize } from '../engine/pool';
import { PostClient } from '../post/client';
import { toMesh2D, type Mesh2D } from '../post/field2d';
import { ModelState } from '../state/model.svelte';
import { appLog } from '../state/log.svelte';
import { RunSteps, SweepSteps } from '../state/steps.ts';
import { StepFeed, type LiveSteps } from '../state/live-steps.ts';
import { CurveFeed, inSlots, missedKinds, NO_CURVES, type CurveView } from '../state/convergence.ts';
import { physicsInfo } from '../icons/map.ts';
import { fmtMs } from '../gfx/ticks';
import { loadCaseFor, type CaseInfo } from '../cases';
import { caseConvergence, levelValues, type AccState, type AccuracyDef, type LevelRecord } from '../post/accuracy';
import { scopeOf } from '../engine/spec-adapter';
import { fmt } from '../gfx/ticks';
import { unitLabel } from '../gfx/units.ts';
import { paramsOf, resultsClient, runKey, runStudies, setParams, type ResultsRun, type RunSource, type Solved } from '../results/api.ts';
import { aboveLimit, costOf, sizeText, STUDY_SIZES, toldBytes, tooLarge, type LevelValue, type MeshLevel, type MeshStudy } from '../post/mesh-study.ts';
import type { ResultTable } from '../results/api.ts';
import { evalGroups, evalKey, evalsOfTable, itemOf, presentEvals, singleValues, unread, SweepEvalQueue, evalRoom, tableFailure, type EvalState, type SweepEval } from './sweep-evals.ts';
import { onlyFrequency, topFrequency } from '@amp/spec/frequency-only';
import { onePointAtATime, sweptParam } from '../state/sweep.ts';
import { tableStudies } from '../state/study-results.ts';
import { arrayBytes, isLetGo, keptLimit, keptTables, numbersOnly, studyTexts, toLetGo, touchedStudies, withoutFields, type Kept, type KeptTables, type TablesRead } from '../state/kept-runs.ts';
import { itemSources, tableSource, withReading, type Reading } from '../state/read-from.ts';

/** largest nested level the full-accuracy sequence solves in the browser (DOF) */
export const ACC_DOF_CAP = 1_000_000;

export type Status = 'idle' | 'meshing' | 'meshed' | 'solving' | 'solved' | 'unavailable' | 'error';

export interface MeshInfo { hFactor: number; type: string; cells: number; nodes: number; source: string; hash: string; ms: { parse: number; geometry: number; mesh: number }; roundTripMs: number; qmin: number; qmean: number }

/** One axis of a parametric study (DevLog-020 s.1.3): the swept param, its spec unit, the values (SI and in that unit). */
export interface SweepAxis { param: string; unit: string; si: number[]; values: number[] }
/** One point (dataset) of a sweep: its param values, the run outcome and the mesh and solution it was computed on. */
export interface SweepPoint {
	index: number;
	/** param -> value in the param's spec unit */
	values: Record<string, number>;
	label: string;
	status: 'pending' | 'solving' | 'solved' | 'unavailable' | 'error' | 'cancelled';
	message: string;
	solution: Solution | null;
	mesh: Mesh | null;
	quality: Float64Array | null;
	meshMs: MeshInfo['ms'] | null;
	meshSource: string;
	/** resolved params of the point's spec text (headline expressions and probe positions use them) */
	params: Map<string, ParamInfo> | null;
	ms: number;
	/** scalar results and DOF, kept for every point (the mesh and solution only for SWEEP_HELD points) */
	scalars: Solution['scalars'] | null;
	/** every reading of the evaluation items on the point's solution (DevLog-064; kept for every point), with what it was read
	 *  from; null = not evaluated (yet). Readers take `evals` */
	read: ReadonlyArray<Reading<SweepEval>> | null;
	/** its single numbers and steps, to read evaluations of them without fields */
	numbers: { solution: Solution; mesh: Mesh } | null;
	/** the values that hold for the model as it is now (`presentEvals`): null = not evaluated (yet), {} = the spec has no
	 *  enabled evaluation group. Filled in where a sweep leaves the session (`Session.present`) */
	evals: Record<string, SweepEval> | null;
	/** evaluation group id -> why the group gave no value on this point (thrown, or a table without rows); null = none */
	evalFailed: Record<string, string> | null;
	/** while `evals` is null: waiting, being evaluated, dropped by the queue cap (evaluated when shown), or not queued */
	evalState: EvalState;
	dof: number;
	/** mesh and solution are in memory; a solved point that is not held is re-solved when selected */
	held: boolean;
}
/** sweep points whose mesh and solution stay in memory: the displayed one plus the most recently used (LRU) */
export const SWEEP_HELD = 3;
/** sweeps solved one point at a time (onePointAtATime) keep the points beside the shown one only up to this size: a point of the horn on a board is 100 MB in the page, beside 1.3 GB of the solve */
export const SWEEP_HELD_BYTES = 64 * 2 ** 20;
/** memory for the points an animation over a sweep keeps; beyond it points are solved again when shown */
export const KEEP_BYTES = 400 * 2 ** 20;
const bytesOf = (x: unknown): number => (ArrayBuffer.isView(x) ? x.byteLength : 0);

type Base = { text: string; data: unknown; params: Map<string, ParamInfo> | undefined };
/** One sweep with its points. `gone`: thrown away, so values that are still on their way to it are not wanted. */
interface SweepRun {
	/** tells its points from those of other sweeps in the evaluation queue */
	tok: number; gone: boolean;
	/** what the page sees of it: snapshots of `points` */
	state: SweepState;
	points: SweepPoint[]; par: NonNullable<ReturnType<typeof parametricOf>>;
	/** the model that the points are solved from */
	base: Base;
	/** least recently used first */
	lru: number[];
}
/** What a study gave, while another one is shown. Without a sweep: `solution` on `mesh`; with one: its points, `active` the shown one. */
interface StudyRun extends Kept {
	spec: string;
	/** edits of the geometry or the mesh before the run (Session.geoEdits) */
	geo: number;
	solution: Solution | null; mesh: Mesh | null; quality: Float64Array | null; info: MeshInfo | null; level: number;
	params: Map<string, ParamInfo> | undefined;
	ms: number; /** time of the whole run, as the bar says it */ took: number; notes: string[]; curves: CurveView;
	sweep: SweepRun | null; active: number;
	tables: TablesRead;
	/** its tables are read, then its fields go */
	going: boolean;
}
/** The results of one study, shown or kept, as tables and line plots read them. */
export interface StudyView extends RunSource {
	sweep: SweepState | null; active: number; stale: boolean; coarse: boolean;
	/** why nothing can be read on its mesh, '' = it can */
	why: string;
	/** not the study itself but a sweep over it: the label of the point that the values belong to, '' = the study itself */
	point: string;
	/** tables read before its fields were let go */
	tables?: KeptTables;
}
export const OUT_OF_DATE = 'results out of date: the geometry or mesh changed since the last solve (Compute)';
const heldBytes = (p: { mesh: Mesh | null; solution: Solution | null }): number =>
	(p.solution?.fields.reduce((n, f) => n + bytesOf(f.data) + bytesOf(f.elementNodal), 0) ?? 0) + (p.mesh ? bytesOf(p.mesh.nodes) + bytesOf(p.mesh.cells.conn) + bytesOf(p.mesh.facets.conn) : 0);
/** solutions waiting for their evaluation (queued in order); beyond this the oldest waiting point is skipped and is
 *  evaluated when it is shown. Memory bound (design limit): the queue references at most SWEEP_EVAL_PENDING waiting
 *  solutions and meshes plus the one being evaluated, on top of the SWEEP_HELD points (a held point's entries are the
 *  same objects); the evaluation copies the mesh and the fields it reads into the post worker (results/run-fields.ts),
 *  and the results client keeps a reference to up to ResultsClient.MAX_RUNS (4) of those runs, LRU (results/api.ts). */
export const SWEEP_EVAL_PENDING = 8;
export interface SweepState { studyId: string; innerId: string; axes: SweepAxis[]; points: SweepPoint[]; spec: string; done: number; startedAt: number }

/** The first parametric study of the data (amp-spec/0 core type `parametric`), or the study `id` when it is parametric; else null. */
export function parametricOf(data: unknown, id?: string): { index: number; id: string; inner: string; sweep: Array<Record<string, unknown>> } | null {
	const st = (data as { studies?: Array<{ id?: string; type?: string; settings?: { study?: string; sweep?: Array<Record<string, unknown>> } }> } | null)?.studies ?? [];
	const i = st.findIndex((x) => x?.type === 'parametric' && (id === undefined || x.id === id));
	if (i < 0) return null;
	const n = st[i]!;
	return { index: i, id: n.id ?? `#${i}`, inner: n.settings?.study ?? '', sweep: n.settings?.sweep ?? [] };
}

/** Studies of the data: id, type, physics (study picker). */
export function studiesOf(data: unknown): Array<{ id: string; label?: string; type: string; physics: string[]; inner?: string }> {
	const st = (data as { studies?: Array<{ id?: unknown; label?: unknown; type?: unknown; physics?: unknown; settings?: { study?: unknown } }> } | null)?.studies ?? [];
	return st.filter((x) => typeof x?.id === 'string').map((x) => ({
		id: x.id as string, type: String(x.type ?? ''), physics: Array.isArray(x.physics) ? x.physics.filter((p): p is string => typeof p === 'string') : [],
		...(typeof x.label === 'string' ? { label: x.label } : {}),
		...(typeof x.settings?.study === 'string' ? { inner: x.settings.study } : {})
	}));
}

/** What a study is called where a visitor reads it: its label, else its name in the model. */
export const studyName = (data: unknown, id: string): string => studiesOf(data).find((x) => x.id === id)?.label || id;

/** SI value -> display unit (affine degC handled by the spec's unit table). */
export function displayScale(unit: string | null | undefined): { a: number; b: number; unit: string } {
	if (!unit) return { a: 1, b: 0, unit: '' };
	try {
		const u = units.parseUnit(unit);
		return { a: 1 / u.factor, b: -u.offset / u.factor, unit };
	} catch {
		return { a: 1, b: 0, unit };
	}
}

/** notes about what a run leaves aside: physics solved without a coupling, entries that are not finished; also under Messages */
export const OPEN_NOTE = /without a coupling between them|^left out, not finished/;
/** what the visitor switched off: said beside the result, no fault */
export const OFF_NOTE = /^switched off in this result/;
const tellNote = (msg: string) => { if (OPEN_NOTE.test(msg)) appLog.warn(msg); else appLog.info(`prepare: ${msg}`); };

export class Session {
	readonly model: ModelState;
	readonly engine = new EngineClient();
	readonly post = new PostClient();
	mesh = $state.raw<Mesh | null>(null);
	m2 = $state.raw<Mesh2D | null>(null);
	quality = $state.raw<Float64Array | null>(null);
	meshInfo = $state.raw<MeshInfo | null>(null);
	/** how the drawn mesh stands to the model, after a mesh-only run (engine/picture.ts) */
	picture = $state.raw<Picture | null>(null);
	solution = $state.raw<Solution | null>(null);
	/** spec hash and mesh scale the solution was computed from */
	solutionSpec = $state('');
	solutionCoarse = $state(false);
	status = $state<Status>('idle');
	reasons = $state<string[]>([]);
	/** hash of the model a Compute was refused for */
	reasonsFor = $state('');
	error = $state('');
	/** why the last run failed, while kept results of another study are shown */
	failed = $state('');
	lastOutcomeMs = $state(0);
	/** time of the last single run, ms */
	private solvedMs = 0;
	/** the last run was stopped by the visitor */
	stopped = $state(false);
	/** live progress of the current run; frac null = not known */
	runStart = $state(0);
	progress = $state<{ stage: string; frac: number | null; msg?: string } | null>(null);
	/** prepareRun notes of the last run (material sources, mesh notes) */
	notes = $state<string[]>([]);
	/** physics modules exist: geometry and parameter edits re-solve (Play) */
	autoCompute = $state(false);
	/** input-to-result time of the last coarse drag step, ms */
	dragMs = $state(0);
	/** paired eval case (`# eval: [...]` line of the sims file); used only when switched on */
	caseInfo = $state.raw<CaseInfo | null>(null);
	useCase = $state(false);
	/** Play: full-accuracy sequence after each full run (nested levels of the paired case; post/accuracy.ts) */
	accuracy: AccuracyDef | null = null;
	acc = $state.raw<AccState | null>(null);
	/** hFactor of the displayed solution (1 = the spec's mesh; < 1 = a nested refinement from the accuracy sequence) */
	solutionLevel = $state(1);
	/** increments when a full-resolution Compute delivers a solution (first point of a sweep); the workbench shows Results */
	solvedSeq = $state(0);
	/** Compute runs a parametric study as a sweep (workbench only; Play solves the single study at the slider values) */
	sweepEnabled = false;
	/** sweep points solved at once on the worker pool (engine/pool.ts); null = automatic (poolSize), 1 = serial */
	sweepWorkers = $state<number | null>(null);
	/** study picker (DevLog-040): the study Compute solves; null = the default (a parametric study as a sweep when
	 *  sweeps are on, else the first study). A choice that no longer exists in the spec falls back to the default. */
	study = $state<string | null>(null);
	/** study that the displayed solution was computed for (null: none yet); its values are those of no other (results/api.ts runStudies) */
	solvedStudy = $state<string | null>(null);
	/** parametric sweep of the last Compute (DevLog-020 s.1.3); null when the spec has none */
	private shownSweep = $state.raw<SweepState | null>(null);
	/** the shown sweep, with the values that hold for the model as it is now */
	get sweep(): SweepState | null { return this.present(this.shownSweep); }
	private seen = new WeakMap<SweepState, { results: unknown; state: SweepState }>();
	/** A sweep as every reader gets it, shown or kept: a value of an evaluation that was read with another expression, unit,
	 *  selection, dataset or param is not in it (`presentEvals`). */
	private present(st: SweepState | null): SweepState | null {
		if (!st) return null;
		const data = this.model.data, results = (data as { results?: unknown } | null)?.results, had = this.seen.get(st);
		if (had && had.results === results) return had.state;
		const now = presentEvals(st.points, data, [st.studyId, st.innerId]), state = { ...st, points: st.points.map((p, i) => ({ ...p, ...now[i]! })) };
		this.seen.set(st, { results, state });
		return state;
	}
	/** displayed sweep point (dataset), -1 when there is no sweep */
	active = $state(-1);
	/** the user picked or probed a dataset while the sweep runs: later points do not take over the display */
	private pinned = false;
	private sweepToken = 0;
	/** the shown sweep, or the one that is solved */
	private sr: SweepRun | null = null;
	private get pts(): SweepPoint[] { return this.sr?.points ?? []; }
	private get sweepPar(): SweepRun['par'] | null { return this.sr?.par ?? null; }
	private get sweepBase(): Base | null { return this.sr?.base ?? null; }
	/** results of the other studies, by study: none is thrown away because another one is computed */
	private kept = $state.raw<ReadonlyMap<string, StudyRun>>(new Map());
	/** mesh and params that the shown single run was solved with */
	private own: { mesh: Mesh; quality: Float64Array; info: MeshInfo; params: Map<string, ParamInfo> | undefined } | null = null;
	/** study shown before the run that is going on */
	private shownBefore: string | null = null;
	/** the visitor picked a point of the sweep: what reads the repeated study shows that point, also beside its own results */
	private chosen = $state(false);
	private uses = 0;
	private geoEdits = 0;
	private ownGeo = 0;
	/** sweep points waiting for their evaluation items, in solve order; one evaluation runs at a time */
	private evalQueue = new SweepEvalQueue<{ tok: number; sr: SweepRun; i: number; sol: Solution; mesh: Mesh }>(
		(q) => this.evalPoint(q),
		(q) => q.sr.gone || !this.lacks(q.sr, q.sr.points[q.i]!),
		SWEEP_EVAL_PENDING,
		{
			skip: (d) => appLog.warn(`sweep point ${d.i + 1}: evaluation items skipped while ${SWEEP_EVAL_PENDING} points wait (evaluated when the point is shown)`),
			// solving waits while the queue is full, so that no point of a fast sweep goes without its values
			taken: () => this.engine.wakeSweep(),
			error: (d, e) => appLog.warn(`sweep point ${d.i + 1}: evaluation failed: ${e instanceof Error ? e.message : String(e)}`)
		}
	);
	/** point being re-solved after eviction (-1: none) */
	pointLoading = $state(-1);
	private reEngine: EngineClient | null = null;
	private reToken = 0;
	private accEngine: EngineClient | null = null;
	private accToken = 0;
	private unsub: () => void;
	private busy = false;
	private pending: { scale: number; solve: boolean } | null = null;
	private dragT0 = 0;

	private keptBytes = (): number => [...this.kept.values()].reduce((n, k) => n + k.bytes, 0);
	private moreEngine(): EngineClient { const e = new EngineClient(); e.held = this.keptBytes; return e; }
	private constructor(model: ModelState) {
		this.model = model;
		// a run has less room beside the results of other studies
		this.engine.held = this.keptBytes;
		this.prevSpec = model.specHash;
		this.texts = studyTexts(model.data);
		this.unsub = model.onEdit((op) => this.onEdit(op));
	}

	static async open(id: string, text: string, reg: Registry): Promise<Session> {
		const s = new Session(await ModelState.open(id, text, reg));
		s.caseInfo = await loadCaseFor(id, text).catch(() => null);
		return s;
	}

	/** A session over a model that is open already (a model of the visitor). */
	static of(model: ModelState): Session { return new Session(model); }

	/** The explicit study choice when it is a study of the current spec, else null (default run). */
	get chosenStudy(): string | null {
		const c = this.study;
		return c !== null && studiesOf(this.model.data).some((x) => x.id === c) ? c : null;
	}
	/** Study the next Compute solves (the picker shows it): the choice, else the default. */
	get runStudy(): string | null {
		const c = this.chosenStudy;
		if (c !== null) return c;
		const par = this.sweepEnabled ? parametricOf(this.model.data) : null;
		return par ? par.id : (studiesOf(this.model.data)[0]?.id ?? null);
	}

	get dim(): number {
		const d = this.model.data as { geometry?: { dim?: number } } | null;
		return d?.geometry?.dim ?? 2;
	}

	/** The solution belongs to the current spec and to a full-resolution run. */
	get fresh(): boolean {
		return !!this.solution && this.sameFor(this.solvedStudy, this.solutionSpec, this.model.specHash) && !this.solutionCoarse;
	}
	get staleSolution(): boolean {
		return !!this.solution && !this.sameFor(this.solvedStudy, this.solutionSpec, this.model.specHash);
	}
	get staleMesh(): boolean {
		return !!this.mesh && !this.same(this.meshSpec, this.model.specHash) && this.meshDependsOnEdit;
	}
	/**
	 * Spec hashes that differ only in `results` (ops that invalidate `plots` only, C7) or in texts and sources (nothing) name the same model for the mesh
	 * and the solution (DevLog-027 s.1.1): each such op's `after` is an alias of the root of its `before`, so adding a
	 * plot group or dragging a cut line keeps the solution fresh (not "stale"), also for a run in flight.
	 */
	private alias = new Map<string, string>();
	private prevSpec = '';
	private root(h: string): string {
		for (let k = 0; k < 10000; k++) { const a = this.alias.get(h); if (a === undefined || a === h) return h; h = a; }
		return h;
	}
	same(a: string, b: string): boolean {
		return a === b || this.root(a) === this.root(b);
	}
	/** the same for the results of one study: an edit of another study, which it does not name, is no other model for it either */
	private studyAlias = new Map<string, Map<string, string>>();
	private texts: ReadonlyMap<string, string> = new Map();
	private rootFor(study: string, h: string): string {
		const own = this.studyAlias.get(study);
		for (let k = 0; k < 10000; k++) { const r = this.root(h), a = own?.get(r); if (a === undefined || a === h) return r; h = a; }
		return h;
	}
	private sameFor(study: string | null, a: string, b: string): boolean {
		return this.same(a, b) || (study !== null && this.rootFor(study, a) === this.rootFor(study, b));
	}
	private noteStudies(op: Operation, before: string): void {
		const was = this.texts, now = this.texts = studyTexts(this.model.data);
		if (!before || !op.patch.every((p) => p.op === 'test' || [p.path, ...('from' in p ? [p.from as string] : [])].every((x) => /^\/(studies|results|views|title|description|provenance|assumptions|missing)(\/|$)/.test(x)))) return;
		const hit = touchedStudies(was, now);
		for (const id of now.keys()) {
			if (hit.has(id)) continue;
			const m = this.studyAlias.get(id) ?? new Map<string, string>(), to = this.rootFor(id, before), from = this.root(op.after);
			if (to !== from) m.set(from, to); else m.delete(from);
			this.studyAlias.set(id, m);
		}
	}
	private meshSpec = $state('');
	private meshDependsOnEdit = $state(false);
	/** datasets of copies that cannot stand on the mesh, found once there is one (results/adapter.ts `datasetProblems`) */
	private onMesh = $state.raw<SpecIssue[]>([]);
	/** what the model check says: of the model alone, and of its result datasets on the mesh */
	get issues(): SpecIssue[] {
		const own = this.model.parsed?.issues ?? [], more = this.staleMesh ? [] : this.onMesh.filter((x) => !own.some((i) => i.pointer.startsWith(x.pointer)));
		return more.length ? [...own, ...more] : own;
	}
	private checked = '';
	/** Checks the datasets of copies on the present mesh; the kernels are loaded only for a model that has such a dataset. */
	async checkDatasets(): Promise<void> {
		const mesh = this.mesh, data = this.model.data, params = this.activeParams, ds = resultsOf(data).datasets;
		const key = mesh && params && !this.staleMesh && ds.some((d) => d.type === 'array' || d.type === 'mirror' || d.type === 'revolve') ? JSON.stringify([mesh.hash, ds, [...params].map(([k, v]) => [k, v.si])]) : '';
		if (key === this.checked) return;
		this.checked = key;
		if (!key) { this.onMesh = []; return; }
		const { datasetProblems } = await import('../results/adapter');
		if (this.checked !== key) return;
		const list = datasetProblems(data, mesh!, params as never).map((p) => ({ path: ['results', 'datasets', p.index], dotted: `results.datasets.${p.id}`, pointer: `/results/datasets/${p.index}`, code: 'dataset_mesh', message: p.message }));
		if (list.length || this.onMesh.length) this.onMesh = list;
	}
	/** params of the displayed dataset (a sweep point), else the model's */
	get activeParams(): Map<string, ParamInfo> | undefined {
		const p = this.sweep && this.active >= 0 ? this.sweep.points[this.active] : null;
		return p?.params ?? this.model.parsed?.params;
	}
	/** identity of the displayed dataset: probe rows and their marks are tied to it (survives a re-solve after eviction) */
	get datasetKey(): string {
		return this.sweep && this.active >= 0 ? `sweep:${this.sweep.startedAt}:${this.active}` : `run:${this.solution?.run.startedAt ?? ''}`;
	}
	/** label of the displayed dataset ("D = 4 mm"), '' without a sweep */
	get activeLabel(): string {
		return this.sweep && this.active >= 0 ? (this.sweep.points[this.active]?.label ?? '') : '';
	}
	/** eval-case properties the last run actually used (from prepareRun notes) */
	get caseFilled(): string[] {
		return this.notes.filter((n) => /from the eval case/.test(n)).map((n) => n.replace(/^materials\./, '').replace(/:.*$/, ''));
	}

	/** Coalesced runs: one in flight, the latest request runs next. */
	private schedule(scale: number, solve: boolean) {
		if (this.busy) { this.pending = { scale, solve: solve || !!this.pending?.solve }; return; }
		this.busy = true;
		const t0 = this.dragT0 || performance.now();
		const run = solve ? this.compute(scale) : this.buildMesh(scale);
		void run.finally(() => {
			this.busy = false;
			if (scale > 1) this.dragMs = performance.now() - t0;
			this.dragT0 = 0;
			const next = this.pending;
			this.pending = null;
			if (next) this.schedule(next.scale, next.solve);
		});
	}

	/** End of a drag gesture (after its last op has landed): full-resolution run. */
	finishDrag() {
		this.model.endDrag();
		this.schedule(1, this.autoCompute);
	}

	private onEdit(op: Operation) {
		const inv = new Set(op.invalidates);
		const before = this.prevSpec;
		this.prevSpec = op.after;
		if (op.invalidates.every((a) => a === 'plots') && before) { const r = this.root(before); if (r !== op.after) this.alias.set(op.after, r); else this.alias.delete(op.after); }
		this.noteStudies(op, before);
		this.followParams();
		const geo = inv.has('geometry') || inv.has('mesh');
		if (geo) { this.meshDependsOnEdit = true; this.geoEdits++; }
		// a change of the plots alone does not touch the solves of a mesh study
		if (this.meshStudy?.status !== 'running' || op.invalidates.some((a) => a !== 'plots')) this.stopRefine();
		if (this.model.dragging) this.dragT0 = performance.now();
		const scale = this.model.dragging ? 2 : 1;
		if (this.autoCompute && (geo || inv.has('solution'))) this.schedule(scale, true);
		else if (geo) this.schedule(scale, false);
		if (this.model.dragging && (op.coalesced ?? 1) > 1) return;
		appLog.info(`op #${op.seq} ${op.kind} ${op.patch.filter((p) => p.op !== 'test').map((p) => `${p.op} ${p.path}`).join(', ')}${op.validation.ok ? '' : ` (invalid: ${op.validation.errors.length} issues)`}`);
	}

	private setMesh(mesh: Mesh, quality: Float64Array, ms: MeshInfo['ms'], source: string, t0: number, spec: string, hFactor = 1) {
		this.mesh = mesh;
		this.post.setMesh(mesh);
		this.m2 = mesh.dim === 2 ? toMesh2D(mesh) : null;
		this.quality = quality;
		let qmin = Infinity, qs = 0;
		for (const v of quality) { if (v < qmin) qmin = v; qs += v; }
		this.meshInfo = { hFactor, type: mesh.cells.type, cells: mesh.cells.domain.length, nodes: mesh.nodes.length / mesh.dim, source, hash: mesh.hash, ms, roundTripMs: performance.now() - t0, qmin, qmean: qs / quality.length };
		this.meshSpec = spec;
		this.meshDependsOnEdit = false;
	}

	/** Entries of the model that stop a run, with the reason: of the study Compute solves, or of the picture of the geometry. */
	blocking(picture: boolean): Array<{ pointer: string; dotted?: string; message: string }> {
		const p = this.model.parsed;
		if (!p || p.ok) return [];
		if (!p.data || typeof p.data !== 'object') return p.issues;
		const st = this.runStudy;
		const r = runnable(p.data, this.model.reg, picture ? 'geometry' : st === null ? {} : { study: st });
		return r.data ? [] : r.needs.length ? r.needs.map((n) => ({ pointer: n.pointer, dotted: n.pointer.startsWith('/params/') ? n.pointer.slice(1).replaceAll('/', '.') : n.what, message: n.why })) : p.issues;
	}

	/** A geometry that cannot be drawn is not shown as the one before it (gap 13); during a drag the last picture stays. */
	private dropOldMesh(scale: number) {
		if (scale !== 1 || !this.staleMesh) return;
		this.mesh = null;
		this.m2 = null;
		this.quality = null;
		this.meshInfo = null;
		this.picture = null;
		this.solution = null;
	}

	private handle(o: RunOutcome, what: string, spec: string, scale: number): RunOutcome {
		if ((o.kind === 'error' || o.kind === 'unavailable') && this.same(spec, this.model.specHash)) this.dropOldMesh(scale);
		this.lastOutcomeMs = o.ms;
		if (what === 'compute') this.solvedMs = o.ms;
		this.progress = null;
		this.runStart = 0;
		if (o.kind === 'error') {
			this.status = 'error';
			this.error = o.message;
			if (what === 'compute') this.solution = null;
			appLog.error(`${what}: ${o.stage ?? ''} ${o.message}`);
		} else if (o.kind === 'unavailable') {
			this.status = o.reasons.length ? 'unavailable' : 'idle';
			this.reasons = o.reasons;
			this.reasonsFor = what === 'compute' && this.same(spec, this.model.specHash) ? this.model.specHash : '';
			this.solution = null;
			if (o.reasons.length) appLog.warn(`${what}: results unavailable: ${o.reasons.join('; ')}`);
		} else if (o.kind === 'result') {
			this.reasons = [];
			this.error = '';
			this.status = 'solved';
			this.solution = o.solution;
			this.own = this.mesh && this.quality && this.meshInfo ? { mesh: this.mesh, quality: this.quality, info: this.meshInfo, params: this.startParams } : null;
			this.ownGeo = this.startGeo;
			if (this.startParams) paramsOf(o.solution, this.startParams);
			if (scale === 1) this.failed = '';
			this.solutionSpec = spec;
			this.solutionCoarse = scale > 1;
			this.solutionLevel = 1;
			this.followParams();
			if (scale === 1) appLog.info(`${what}: solved in ${fmtMs(o.ms)}, ${o.solution.stats.dof} DOF, ${o.solution.stats.solver}`);
			if (scale === 1 && what === 'compute') this.solvedSeq++;
			if (scale === 1 && what === 'compute' && this.accuracy && !this.model.dragging && this.same(spec, this.model.specHash)) void this.refine(spec, o.solution, o.ms);
		} else if (o.kind === 'meshed') this.status = this.solution ? 'solved' : 'meshed';
		return o;
	}

	/** plain name of a physics of the model; its id is added when the model has several of that type */
	physName = (pid: string): string => {
		const all = (this.model.data as { physics?: Array<{ id?: string; type?: string }> } | null)?.physics;
		const p = Array.isArray(all) ? all.find((x) => x?.id === pid) : undefined;
		if (!p?.type) return pid;
		const full = physicsInfo(p.type).full;
		return (all as Array<{ type?: string }>).filter((x) => x?.type === p.type).length > 1 ? `${full} (${pid})` : full;
	};

	/** iterations of the newest run, as they come in; per point in a sweep (`live` = -1: a single run) */
	private curves = $state.raw<CurveView>(NO_CURVES);
	private feed: CurveFeed | null = null;
	private newSteps(study: string | null, spec: string): void {
		this.stepFeed?.stop();
		this.steps = null;
		this.stepFeed = spec ? new StepFeed({ study, spec }, () => this.mesh?.hash ?? '', (v) => (this.steps = v)) : null;
	}
	private newFeed(study: string): void { this.feed?.stop(); this.feed = new CurveFeed(study, (v) => (this.curves = v)); }
	/** the sweep point whose iterations are shown: the followed one (CurveFeed), then the displayed one */
	private curvePoint = $derived.by((): number => (!this.sweep ? -1 : this.status === 'solving' ? this.curves.live : this.active >= 0 ? this.active : this.curves.live));
	/** its curves; derived, so that a sweep point that only changes its state draws nothing */
	private shownCurves = $derived.by((): ConvergenceCurve[] => this.curves.points.get(this.curvePoint)?.filter(Boolean) ?? []);
	convergence = $derived.by((): ConvergenceCurve[] => this.shownCurves.filter((c) => c.x.length));
	/** the same with every curve of the run in its place, and what they cover in the whole run */
	convergencePlot = $derived.by((): { curves: ConvergenceCurve[]; extents: CurveView['extents']; missed: Set<ConvergenceCurve['kind']> } => ({ missed: missedKinds(this.curves.points), curves: inSlots(this.curves.slots, this.shownCurves), extents: this.curves.extents }));
	/** the study they belong to, when the model has several, and the sweep point */
	get convergenceOf(): string {
		const { study } = this.curves, several = studiesOf(this.model.data).length > 1;
		return [several && study ? `study ${study}` : '', this.sweep?.points[this.curvePoint]?.label ?? ''].filter(Boolean).join(', ');
	}

	/** values of the finished frequencies of the run, or of one that ended early and left nothing else to show */
	private steps = $state.raw<LiveSteps | null>(null);
	private stepFeed: StepFeed | null = null;
	live = $derived.by((): LiveSteps | null => (this.steps && (this.status === 'solving' || (!this.solution && this.same(this.steps.spec, this.model.specHash))) ? this.steps : null));

	private handlers(t0: number, spec: string, steps: RunSteps | null) {
		return {
			mesh: (m: Mesh, q: Float64Array, ms: MeshInfo['ms'], src: string, pic?: Picture) => { this.setMesh(m, q, ms, src, t0, spec); this.picture = pic ?? null; },
			progress: (st: string, f: number, msg: string | undefined, ts: string, more?: ProgressMore) => {
				if (more?.curves) { if (steps) this.feed?.take(more.curves); return; }
				if (more?.step) { if (steps) this.stepFeed?.take(more.step); return; }
				steps?.event(st, f, msg, ts, more);
				const c = steps?.current;
				this.progress = c ? { stage: c.label, frac: c.frac, ...(c.note ? { msg: c.note } : {}) } : null;
				if (st === 'prepare' && msg) { this.notes = [...this.notes, msg]; tellNote(msg); }
			}
		};
	}

	/** Mesh only (Geometry and Mesh views). */
	async buildMesh(meshScale = 1): Promise<RunOutcome> {
		const spec = this.model.specHash;
		if (this.blocking(true).length) return this.handle({ kind: 'error', message: 'the model does not validate; see Messages', ms: 0 }, 'mesh', spec, meshScale);
		// sweep (DevLog-020 s.7, audit m1): the view shows what the dataset selector says. With a dataset of a sweep
		// computed for the current spec selected, Mesh shows that dataset's own solve mesh (the mesh its solution was
		// computed on; a mesh-only build would be the order-1 preview mesh and orphan the solution). Otherwise the base
		// model is meshed and the selector switches to "base model (spec values)"
		const sw = this.sweep, pt = sw && this.active >= 0 ? this.pts[this.active] : null;
		if (pt && sw && this.same(sw.spec, spec) && pt.held && pt.mesh && meshScale === 1) {
			this.showPoint(this.active);
			appLog.info(`mesh: dataset ${pt.label} shown with its solve mesh (${pt.mesh.cells.domain.length} ${pt.mesh.cells.type} cells); select "base model" in the dataset list to mesh the spec values`);
			return { kind: 'meshed', ms: 0 };
		}
		// leaving the datasets: their solution is not drawn on the base model (the selector and the view say "base model")
		if (sw && this.active >= 0) { this.active = -1; this.solution = null; }
		this.status = this.solution ? this.status : 'meshing';
		const t0 = performance.now();
		if (meshScale === 1) appLog.newRun();
		const steps = meshScale === 1 ? new RunSteps(appLog.show, this.physName, false) : null;
		const o = await this.engine.run(this.model.text, { meshOnly: true, meshScale }, this.handlers(t0, spec, steps));
		steps?.finish(o);
		if (o.kind !== 'cancelled' && meshScale === 1) appLog.info(`mesh: ${this.meshInfo?.cells ?? 0} ${this.meshInfo?.type ?? ''} cells in ${fmtMs(o.ms)} (worker round trip)`);
		return this.handle(o, 'mesh', spec, meshScale);
	}

	/** Full run: mesh, then the physics modules (C4, C11) of the chosen study (default: the first; a parametric study
	 *  runs as a sweep). */
	async compute(meshScale = 1): Promise<RunOutcome> {
		const choice = this.chosenStudy;
		const par = choice !== null ? parametricOf(this.model.data, choice) : parametricOf(this.model.data);
		if (meshScale === 1) this.endMeshStudy('stopped: a new run was started');
		if (par && meshScale === 1 && this.sweepEnabled) return this.computeSweep(par);
		this.sweepToken++;
		this.reToken++;
		this.pointLoading = -1;
		this.chosen = false;
		this.keepShown(this.singleStudy(choice));
		// a point without its sweep would stand for the whole of it
		if (this.sweep) this.solution = null;
		this.leaveSweep();
		const spec = this.model.specHash;
		this.startParams = this.model.parsed?.params;
		this.startGeo = this.geoEdits;
		let text: string, studyId: string | undefined, solves: string | null;
		this.starting = true;
		try { ({ text, studyId, solves } = await this.singleRun(choice)); }
		catch (e) { return this.handle({ kind: 'error', message: `parametric study ${par?.id}: ${(e as Error).message}`, ms: 0 }, 'compute', spec, meshScale); }
		finally { this.starting = false; }
		this.status = 'solving';
		this.stopped = false;
		this.runStart = performance.now();
		this.progress = null;
		this.notes = [];
		this.newSteps(solves, spec);
		if (meshScale === 1) { appLog.newRun(); this.newFeed(solves ?? ''); }
		const steps = meshScale === 1 ? new RunSteps(appLog.show, this.physName) : null;
		const kase = this.useCase && this.caseInfo ? { case: this.caseInfo.data } : {};
		const o = await this.engine.run(text, { meshScale, ...kase, ...(studyId !== undefined ? { studyId } : {}) }, this.handlers(this.runStart, spec, steps));
		steps?.finish(o);
		if (steps) { this.feed?.close(); this.stepFeed?.close(); }
		if (o.kind === 'result') { this.newSteps(null, ''); this.solvedStudy = solves; }
		if (o.kind !== 'cancelled' && solves !== null) this.forget(solves);
		const r = this.handle(o, 'compute', spec, meshScale);
		this.trim();
		return r;
	}

	private startParams: Map<string, ParamInfo> | undefined;
	private startGeo = 0;
	/** a run was asked for and its text is being made */
	private starting = false;
	/** study that a single run solves */
	private singleStudy(choice: string | null): string | null {
		const par = choice !== null ? parametricOf(this.model.data, choice) : parametricOf(this.model.data);
		return choice !== null ? (par ? par.inner : choice) : par && par.index === 0 ? par.inner : (studiesOf(this.model.data)[0]?.id ?? null);
	}

	/** What a single run gives the runner. An explicit choice is passed on (a parametric one runs its inner study at the
	 *  base params); the default run solves the first study: a parametric study in front is taken out of the run copy.
	 *  `solves`: the study whose values come out, which is never a parametric one. */
	private async singleRun(choice: string | null): Promise<{ text: string; studyId?: string; solves: string | null }> {
		const par = choice !== null ? parametricOf(this.model.data, choice) : parametricOf(this.model.data), solves = this.singleStudy(choice);
		if (choice !== null) return { text: this.model.text, studyId: solves!, solves };
		return par && par.index === 0 ? { text: await this.runText(par, {}, this.snapshot()), solves } : { text: this.model.text, solves };
	}

	/** Axes of a parametric study: values resolved against the model's params (SI) and expressed in each param's unit. */
	private sweepAxes(par: NonNullable<ReturnType<typeof parametricOf>>): SweepAxis[] {
		const params = this.model.parsed?.params;
		if (!params) throw new Error('the model params do not resolve');
		const scope = scopeOf(params);
		const defs = ((this.model.data as { params?: Record<string, unknown> } | null)?.params ?? {});
		const si = (q: unknown) => { const r = resolveQuantity(q, scope); if (r.na) throw new Error('a sweep value is N/A'); return r.si; };
		return par.sweep.map((ax) => {
			const param = String(ax.param ?? '');
			const def = defs[param];
			// the param's own unit; an expression param without one is swept in its SI unit (written as {value, unit})
			const info = params.get(param);
			const unit = def && typeof def === 'object' && typeof (def as { unit?: unknown }).unit === 'string' ? (def as { unit: string }).unit : (info?.unit ?? (info ? units.formatUnit(info.dim) : ''));
			let vs: number[];
			if (Array.isArray(ax.values)) vs = ax.values.map(si);
			else {
				const r = ax.range as { start: unknown; stop: unknown; n: number } | undefined;
				if (!r || !(r.n >= 2)) throw new Error(`axis ${param}: values or range {start, stop, n} required`);
				const a = si(r.start), b = si(r.stop);
				vs = Array.from({ length: r.n }, (_, i) => a + ((b - a) * i) / (r.n - 1));
			}
			const d = displayScale(unit);
			// the param's own unit; rounded to 12 significant digits so 0.1-step ranges read as typed
			return { param, unit, si: vs, values: vs.map((v) => Number((d.a * v + d.b).toPrecision(12))) };
		});
	}

	/** The model as one sweep reads it for all its points (edits during the sweep do not leak into later points). */
	private snapshot(): { text: string; data: unknown; params: Map<string, ParamInfo> | undefined } {
		return { text: this.model.text, data: this.model.data, params: this.model.parsed?.params };
	}

	private sweptOp(defs: Record<string, unknown> | undefined, params: Map<string, ParamInfo> | undefined, k: string, v: number): JsonPatchOp {
		const info = params?.get(k), unit = info?.unit ?? (info && info.dim.some((d) => d !== 0) ? units.formatUnit(info.dim) : '');
		return sweptParam(`/params/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`, defs?.[k], v, unit);
	}

	/** Spec text of one run of a parametric study: swept params set, the parametric study removed (not logged). */
	private async runText(par: NonNullable<ReturnType<typeof parametricOf>>, values: Record<string, number>, base: { text: string; data: unknown; params: Map<string, ParamInfo> | undefined }): Promise<string> {
		const data = base.data as { params?: Record<string, unknown>; studies?: Array<{ id?: string }>; results?: { datasets?: Array<{ type?: string; data?: string }> }; provenance?: { values?: Record<string, unknown> }; assumptions?: Array<{ paths?: unknown[] }>; missing?: unknown[] };
		const esc = (k: string) => k.replace(/~/g, '~0').replace(/\//g, '~1');
		const patch: JsonPatchOp[] = [];
		for (const [k, v] of Object.entries(values)) {
			patch.push(this.sweptOp(data.params, base.params, k, v));
		}
		// solution datasets of the parametric study read its inner study in the single run (results C10)
		(Array.isArray(data.results?.datasets) ? data.results.datasets : []).forEach((d, i) => { if (d?.type === 'solution' && d.data === par.id) patch.push({ op: 'replace', path: `/results/datasets/${i}/data`, value: par.inner }); });
		// provenance, assumption and missing paths into the removed study would no longer resolve (validation error)
		const inStudy = (path: unknown) => typeof path === 'string' && (path === `studies.${par.id}` || path.startsWith(`studies.${par.id}.`) || path === `studies.${par.index}` || path.startsWith(`studies.${par.index}.`));
		for (const k of Object.keys(data.provenance?.values ?? {})) if (inStudy(k)) patch.push({ op: 'remove', path: `/provenance/values/${esc(k)}` });
		(data.assumptions ?? []).forEach((a, i) => {
			const ps = Array.isArray(a?.paths) ? a.paths : [];
			if (ps.some(inStudy)) patch.push({ op: 'replace', path: `/assumptions/${i}/paths`, value: ps.filter((x) => !inStudy(x)) });
		});
		const miss = (data.missing ?? []).map((m, i) => ({ m, i })).filter(({ m }) => !!m && typeof m === 'object' && inStudy((m as { path?: unknown }).path));
		for (const { i } of miss.reverse()) patch.push({ op: 'remove', path: `/missing/${i}` });
		patch.push({ op: 'remove', path: `/studies/${par.index}` });
		// the runner solves the first study: the inner study goes first
		const rest = (data.studies ?? []).filter((_, i) => i !== par.index);
		const k = rest.findIndex((x) => x?.id === par.inner);
		if (k < 0) throw new Error(`no study '${par.inner}'`);
		if (k > 0) patch.push({ op: 'move', from: `/studies/${k}`, path: '/studies/0' });
		const log = await createOpLog(base.text, { embedText: false });
		await log.apply(patch, { actor: 'user', reason: 'sweep point (private copy, not in the model log)' });
		return log.text;
	}

	/** Parametric sweep (DevLog-020 s.1.3): one engine run per point, row-major over the axes (first slowest). */
	private async computeSweep(par: NonNullable<ReturnType<typeof parametricOf>>): Promise<RunOutcome> {
		const tok = ++this.sweepToken;
		const spec = this.model.specHash;
		const t0 = performance.now();
		this.chosen = false;
		this.keepShown(par.id);
		// not startable: the steps of the run before give way to a failed one
		const refuse = (message: string) => {
			this.leaveSweep();
			appLog.newRun();
			new RunSteps(appLog.show, this.physName).finish({ kind: 'error' });
			return this.handle({ kind: 'error', message, ms: 0 }, 'compute', spec, 1);
		};
		const stop = this.blocking(false);
		if (stop.length) return refuse(`the model is not finished: ${stop.map((x) => `${x.dotted ?? ''}: ${x.message}`).join('; ')}`);
		const base = this.snapshot();
		let axes: SweepAxis[];
		try { axes = this.sweepAxes(par); }
		catch (e) { return refuse(`parametric study ${par.id}: ${(e as Error).message}`); }
		const total = axes.reduce((n, a) => n * a.values.length, 1);
		const points: SweepPoint[] = [];
		for (let i = 0; i < total; i++) {
			const values: Record<string, number> = {};
			let r = i;
			for (let k = axes.length - 1; k >= 0; k--) { const n = axes[k]!.values.length; values[axes[k]!.param] = axes[k]!.values[r % n]!; r = Math.floor(r / n); }
			const label = axes.map((a) => `${a.param} = ${fmt(values[a.param]!, 4)}${unitLabel(a.unit) ? ` ${unitLabel(a.unit)}` : ''}`).join(', ');
			points.push({ index: i, values, label, status: 'pending', message: '', solution: null, mesh: null, quality: null, meshMs: null, meshSource: '', params: null, ms: 0, scalars: null, read: null, numbers: null, evals: null, evalFailed: null, evalState: null, dof: 0, held: false });
		}
		this.pinned = false;
		this.leaveSweep();
		this.forget(par.id);
		this.startGeo = this.geoEdits;
		this.reToken++;
		this.pointLoading = -1;
		this.active = -1;
		this.solution = null;
		this.solvedStudy = par.id;
		const sr: SweepRun = this.sr = { tok, gone: false, points, par, base, lru: [], state: { studyId: par.id, innerId: par.inner, axes, points, spec, done: 0, startedAt: t0 } };
		this.shownSweep = sr.state;
		this.ownGeo = this.startGeo;
		this.status = 'solving';
		this.stopped = false;
		this.runStart = t0;
		this.progress = null;
		this.notes = [];
		appLog.newRun();
		this.newFeed(par.id);
		const steps = new SweepSteps(appLog.show, this.physName, points.map((p) => p.label), axes.at(-1)?.values.length);
		appLog.info(`sweep ${par.id}: ${total} points over ${axes.map((a) => `${a.param} (${a.values.length})`).join(' x ')}`);
		const kase = this.useCase && this.caseInfo ? { case: this.caseInfo.data } : {};
		// only the frequency changes: as many workers as fit, each with a part of the range, whose points hand on mesh and solver
		const large = onePointAtATime(base.data, par.inner), handOn = large && onlyFrequency(base.data, par.inner, axes.map((a) => a.param)), workers = this.sweepWorkers ?? (large && !handOn ? 1 : undefined);
		let solved = 0, last = { kind: 'cancelled', ms: 0 } as RunOutcome;
		const put = () => { if (tok === this.sweepToken) this.publish(); };
		// 1. every point's spec text (a point whose text cannot be built is an error and is not run)
		const texts: Array<string | null> = [];
		for (const p of points) {
			try { texts.push(await this.runText(par, p.values, base)); }
			catch (e) { texts.push(null); p.status = 'error'; p.message = (e as Error).message; steps.point(p.index, { kind: 'error', message: p.message }); last = { kind: 'error', message: p.message, ms: 0 }; }
			if (tok !== this.sweepToken) { steps.finish(true); return { kind: 'cancelled', ms: performance.now() - t0 }; }
		}
		put();
		// 2. all runnable points on the worker pool (DevLog-054 R3): outcomes come back in sweep order, so the
		// per-point block below sees the same sequence as the serial loop; engine.cancel() (Session.cancel) stops it
		const idx = points.filter((_, i) => texts[i] !== null).map((p) => p.index);
		const lms: Array<{ m: Mesh; q: Float64Array; ms: MeshInfo['ms']; src: string } | null> = points.map(() => null);
		const start = (p: SweepPoint) => { if (p.status === 'pending') { p.status = 'solving'; put(); } };
		const top = handOn ? topFrequency(idx.map((i) => parseYaml(texts[i]!).data), par.inner) : 0;
		const jobs = idx.map((i) => {
			const p = points[i]!;
			return {
				specText: texts[i]!, options: { meshScale: 1, ...kase, ...(handOn ? { sweep: `${tok}`, top } : {}) },
				handlers: {
					mesh: (m: Mesh, q: Float64Array, ms: MeshInfo['ms'], src: string) => { lms[i] = { m, q, ms, src }; },
					progress: (st: string, f: number, msg: string | undefined, ts: string, more?: ProgressMore) => {
						if (more?.curves) { if (tok === this.sweepToken) this.feed?.take(more.curves, i); return; }
						if (more?.step) return;
						steps.event(i, st, f, msg, ts, more);
						if (tok !== this.sweepToken) return;
						start(p);
						const c = steps.steps[i + 1]!;
						this.progress = { stage: c.label, frac: steps.steps[0]!.frac, ...(c.note ? { msg: c.note } : {}) };
						if (st === 'prepare' && msg && i === idx[0]) { this.notes = [...this.notes, msg]; if (OPEN_NOTE.test(msg) || OFF_NOTE.test(msg)) tellNote(msg); }
					},
					done: (o: RunOutcome) => { steps.point(i, o); if (tok === this.sweepToken) this.feed?.end(i); }
				}
			};
		});
		const onPoint = (k: number, o: RunOutcome) => {
			const p = points[idx[k]!]!, tag = `sweep ${p.index + 1}/${total}`;
			if (tok !== this.sweepToken || o.kind === 'cancelled') { if (p.status === 'pending' || p.status === 'solving') p.status = 'cancelled'; put(); return; }
			p.ms = o.ms;
			// the point holds its mesh from here on (SWEEP_HELD); this list would keep every mesh to the end of the sweep
			const L = lms[p.index];
			lms[p.index] = null;
			if (L) { p.mesh = L.m; p.quality = L.q; p.meshMs = L.ms; p.meshSource = L.src; p.held = true; }
			p.params = parseSpecText(texts[p.index]!, this.model.reg).params;
			if (o.kind === 'result') { p.status = 'solved'; p.solution = o.solution; p.scalars = o.solution.scalars; this.pointParams(sr, p); if (L) p.numbers = numbersOnly(o.solution, L.m); p.dof = o.solution.stats.dof; solved++; if (L) this.queueEval(sr, p.index, o.solution, L.m); }
			else if (o.kind === 'unavailable') { p.status = 'unavailable'; p.message = o.reasons.join('; '); }
			else if (o.kind === 'error') { p.status = 'error'; p.message = o.message; }
			if (p.held) this.touch(p.index);
			put();
			if (o.kind === 'result') appLog.info(`${tag} ${p.label}: solved in ${fmtMs(o.ms)}, ${o.solution.stats.dof} DOF`);
			else appLog.warn(`${tag} ${p.label}: ${p.status}: ${p.message}`);
			if (o.kind === 'result' && !this.pinned && !(handOn && p.index < this.active)) this.showPoint(p.index);
			if (o.kind === 'result' && solved === 1) this.solvedSeq++;
			if (this.active < 0 && L) this.showPoint(p.index);
			last = o;
		};
		const outs = idx.length ? await this.engine.runSweep(jobs, onPoint, workers, evalRoom(this.evalQueue, SWEEP_EVAL_PENDING, this.post), handOn ? false : large || undefined) : [];
		const stopped = tok !== this.sweepToken || outs.some((o) => o.kind === 'cancelled');
		steps.finish(stopped);
		if (tok === this.sweepToken) this.feed?.close();
		if (stopped) return { kind: 'cancelled', ms: performance.now() - t0 };
		appLog.info(`sweep ${par.id}: ${idx.length} points run on ${workers ? '' : 'up to '}${workers ?? poolSize(idx.length)} worker(s)`);
		const ms = performance.now() - t0;
		this.lastOutcomeMs = ms;
		this.progress = null;
		this.runStart = 0;
		const failed = points.filter((p) => p.status !== 'solved');
		this.trim();
		if (solved) {
			this.status = 'solved';
			this.failed = '';
			appLog.info(`sweep ${par.id}: ${solved}/${total} points solved in ${fmtMs(ms)}`);
		} else if (last.kind === 'unavailable') { this.status = 'unavailable'; this.reasons = last.reasons; }
		else { this.status = 'error'; this.error = failed.map((p) => `${p.label}: ${p.message}`).join('\n') || 'sweep failed'; }
		const anySol = this.solution ?? points.find((p) => p.solution)?.solution;
		return solved && anySol ? { kind: 'result', solution: anySol, ms } : solved ? { kind: 'meshed', ms } : last;
	}

	/** Queue the evaluation items of a solved sweep point (bounded: SWEEP_EVAL_PENDING solutions wait at most; a point
	 *  waiting, in flight or evaluated is not queued again). */
	private queueEval(sr: SweepRun, i: number, sol: Solution, mesh: Mesh) {
		if (this.evalQueue.push({ tok: sr.tok, sr, i, sol, mesh })) this.publish(sr);
	}

	/** Every enabled evaluation group of `data` that reads the study of a run: the values by item, why a group gave none, and the groups. */
	private async evaluate(data: unknown, run: ResultsRun, only?: readonly string[]): Promise<{ out: Record<string, SweepEval>; failed: Record<string, string>; groups: string[] }> {
		const out: Record<string, SweepEval> = {}, failed: Record<string, string> = {}, groups: string[] = [], st = run.solution.steps;
		const rc = resultsClient(this.post);
		const stepText = (k: number) => (st ? `${k} (${st.kind} ${fmt(st.values[k] ?? NaN, 6)}${st.unit ? ` ${st.unit}` : ''})` : String(k));
		for (const g of evalGroups(data)) {
			if (only && !only.includes(g.id)) continue;
			const reads = tableStudies(data, g.id);
			if (reads.length && !reads.some((x) => run.studies.includes(x))) continue;
			try {
				const t = await rc.table(data, g.id, [run]);
				const why = tableFailure(t);
				if (why) failed[g.id] = why;
				Object.assign(out, evalsOfTable(t, g, stepText));
				groups.push(g.id);
			} catch (e) {
				const why = (e as Error).message;
				// the fields went while they were read: that says nothing about the evaluation
				if (/was released while|was replaced while|is not held/.test(why)) continue;
				failed[g.id] = why;
				groups.push(g.id);
				appLog.warn(`${run.label ? `sweep ${run.label}: ` : ''}evaluation group ${g.id}: ${why}`);
			}
		}
		return { out, failed, groups };
	}

	/** The model that the values of a sweep are read with: what was solved, with the evaluations as they are now. */
	private readAs(sr: SweepRun): unknown { return { ...(sr.base.data as object), results: (this.model.data as { results?: unknown } | null)?.results }; }
	/** A point has no values yet, or not those of the present evaluations. */
	private lacks(sr: SweepRun, p: SweepPoint): boolean { return p.read === null || unread(p, this.model.data, [sr.par.id, sr.par.inner]).length > 0; }

	/** Read a point with the present evaluations and keep the values with what they were read from: all of it, or what it lacks.
	 *  Without its fields only what needs the single numbers of the solver. */
	private async readPoint(sr: SweepRun, p: SweepPoint, sol: Solution | null, mesh: Mesh | null, n: number): Promise<void> {
		const data = this.readAs(sr), params = p.params, lack = p.read === null ? null : unread(p, data, [sr.par.id, sr.par.inner]), full = !!sol && !!mesh;
		const from = full ? { solution: sol, mesh } : p.numbers, groups = lack ? [...new Set(lack.filter((x) => full || x.single).map((x) => x.group))] : undefined;
		if (!params) { p.read ??= []; return; }
		if (!from || (groups && !groups.length)) return;
		const key = full ? await runKey(sol) : `values-${sr.tok}-${n}`;
		const r = await this.evaluate(full ? data : singleValues(data), { ...from, key, params, studies: runStudies(data, [sr.par.id, sr.par.inner]), label: p.label }, groups);
		if (!full) resultsClient(this.post).release(key);
		if (sr.gone) return;
		let read = p.read ?? [];
		for (const x of itemSources(data)) {
			if (!r.groups.includes(x.group) || (!full && (!x.single || r.failed[x.group]))) continue;
			read = withReading(read, x, params, Object.fromEntries(Object.entries(r.out).filter(([k, e]) => e.group === x.group && (k === evalKey(x.group, x.item) || itemOf(e.name) === x.item))), r.failed[x.group]);
		}
		p.read = read;
	}

	/** Evaluate one queued point: every enabled evaluation group of the model on the point's run (post worker, the same
	 *  tables as the Table tab); only the numbers are kept (SweepPoint.read). */
	private async evalPoint(q: { tok: number; sr: SweepRun; i: number; sol: Solution; mesh: Mesh }): Promise<void> {
		const sr = q.sr, p = sr.points[q.i];
		if (sr.gone || !p || (p.solution !== q.sol && p.solution !== null)) return;
		this.publish(sr);
		// evaluations that were changed meanwhile: read those as well
		for (let k = 0; k < 5 && !sr.gone && this.lacks(sr, p); k++) await this.readPoint(sr, p, q.sol, q.mesh, q.i);
		if (sr.gone) return;
		if (!p.held) void this.letGo(q.sol);
		this.publish(sr);
	}

	private following: Promise<void> = Promise.resolve();
	/** Evaluations that were added or changed: read at every solved point of every sweep that is there, shown or kept. Until
	 *  then, and where the fields are gone, the sweep has no value of them (`present`). The solved model stays as it was. */
	followSweep(): Promise<void> { return (this.following = this.following.catch(() => {}).then(() => this.readAgain())); }
	private async readAgain(): Promise<void> {
		if (this.status === 'solving') return;
		const sweeps = new Set([this.sr, ...[...this.kept.values()].map((k) => k.sweep)]), results = () => (this.model.data as { results?: unknown } | null)?.results, now = results();
		for (const sr of sweeps) {
			for (const [i, p] of sr?.points.entries() ?? []) {
				// a point that waits for its first reading takes the evaluations of that moment
				if (sr!.gone || p.status !== 'solved' || p.read === null) continue;
				const had = p.read;
				await this.readPoint(sr!, p, p.held ? p.solution : null, p.held ? p.mesh : null, i);
				// its fields went meanwhile
				if (p.read === had && !p.held) await this.readPoint(sr!, p, null, null, i);
				if (p.read !== had) this.publish(sr!);
				// changed once more: the next call reads
				if (results() !== now) return;
			}
		}
	}

	/** The params of a sweep point as the model has them now: those that only evaluations name change without another solve. */
	private pointParams(sr: SweepRun, p: SweepPoint): void {
		const params = (this.model.data as { params?: Record<string, unknown> } | null)?.params;
		if (!p.params || !params || !this.model.parsed?.params || !this.sameFor(sr.par.id, sr.state.spec, this.model.specHash)) return;
		const at: Record<string, unknown> = { ...params };
		for (const [k, v] of Object.entries(p.values)) { const op = this.sweptOp(at, this.model.parsed.params, k, v) as { path: string; value: unknown }; at[k] = op.path.endsWith('/value') && op.path !== `/params/${k}` ? { ...(at[k] as object), value: op.value } : op.value; }
		p.params = resolveParams(at).info;
		if (p.solution) setParams(p.solution, p.params);
	}
	private paramsText = '';
	/** Results that are not out of date are read with the params of the model as it is. Others stay with those they had. */
	private followParams(): void {
		const params = this.model.parsed?.params, now = this.model.specHash;
		if (!params) return;
		const fresh = (study: string | null, spec: string) => this.sameFor(study, spec, now);
		if (!this.sr && this.solution && fresh(this.solvedStudy, this.solutionSpec)) { setParams(this.solution, params); if (this.own) this.own.params = params; }
		for (const k of this.kept.values()) if (!k.sweep && k.solution && fresh(k.study, k.spec)) { k.params = params; setParams(k.solution, params); }
		const text = JSON.stringify((this.model.data as { params?: unknown } | null)?.params);
		if (text === this.paramsText) return;
		this.paramsText = text;
		for (const sr of new Set([this.sr, ...[...this.kept.values()].map((k) => k.sweep)])) if (sr) { for (const p of sr.points) this.pointParams(sr, p); this.publish(sr); }
	}

	/** Display sweep point i (dataset selector): its mesh, solution and params; the user's choice holds while the sweep runs. */
	selectPoint(i: number) {
		// a point of the sweep that stands beside the shown study
		const k = this.sweep ? null : this.sweepBeside(this.solvedStudy);
		if (k && i >= 0) { if (!k.sweep!.points[i]) return; k.active = i; if (!this.showStudy(k.study)) return; this.chosen = true; return; }
		if (i < 0 && this.sweep && this.hasOwn(this.sweep.innerId)) { this.chosen = false; if (this.showStudy(this.sweep.innerId)) return; }
		if (i < 0 && this.sweep) { this.pinned = true; this.active = -1; this.solution = null; this.reToken++; this.pointLoading = -1; void this.buildMesh(); return; }
		if (!this.sweep?.points[i]) return;
		this.pinned = true;
		this.chosen = true;
		this.showPoint(i);
	}

	/** The user works with the displayed dataset (probe click): a running sweep stops taking over the display. */
	pinView() {
		if (this.sweep) this.pinned = true;
	}

	/** Publish the master point list (snapshots: consumers see new objects on every change). */
	private publish(sr: SweepRun | null = this.sr) {
		if (!sr || sr.gone) return;
		sr.state = { ...sr.state, points: sr.points.map((q, i) => ({ ...q, evalState: q.read === null ? this.evalQueue.state(sr.tok, i) : null })), done: sr.points.filter((p) => p.status !== 'pending' && p.status !== 'solving').length };
		if (sr === this.sr) this.shownSweep = sr.state; else this.tellKept();
	}

	// ---- results of the other studies ----
	private tellKept() { this.kept = new Map(this.kept); }
	private forget(study: string) {
		const k = this.kept.get(study);
		if (!k) return;
		if (k.sweep) this.dropSweep(k.sweep);
		else if (k.solution && !isLetGo(k.solution)) void this.letGo(k.solution);
		const m = new Map(this.kept);
		m.delete(study);
		this.kept = m;
	}
	private dropSweep(sr: SweepRun) {
		sr.gone = true;
		for (const p of sr.points) if (p.solution) void this.letGo(p.solution);
	}
	/** No sweep is shown any more: thrown away, unless it was kept before. */
	private leaveSweep() {
		if (this.sr && ![...this.kept.values()].some((k) => k.sweep === this.sr)) this.dropSweep(this.sr);
		this.sr = null;
		this.shownSweep = null;
		this.active = -1;
	}

	/** The shown results go beside the shown place, when `next` is another study. */
	private keepShown(next: string | null) {
		const study = this.solvedStudy, sr = this.sr, own = this.own;
		this.shownBefore = null;
		if (study === null || study === next || this.solutionCoarse || this.model.dragging) return;
		if (sr ? !sr.points.some((p) => p.status === 'solved') : !this.solution || !own || own.mesh.hash !== this.solution.meshHash) return;
		for (const p of sr?.points ?? []) if (p.status === 'pending' || p.status === 'solving') p.status = 'cancelled';
		this.keep = new Set();
		const k: StudyRun = {
			study, used: ++this.uses, spec: sr ? sr.state.spec : this.solutionSpec, geo: this.ownGeo, level: this.solutionLevel,
			solution: sr ? null : this.solution, mesh: sr ? null : own!.mesh, quality: sr ? null : own!.quality, info: sr ? null : own!.info, params: sr ? undefined : own!.params,
			ms: this.solvedMs, took: this.lastOutcomeMs, notes: this.notes, curves: this.curves, sweep: sr, active: this.active, tables: new Map(), going: false, bytes: 0
		};
		k.bytes = arrayBytes(sr ? sr.points.map((p) => [p.solution, p.mesh, p.quality]) : [k.solution, k.mesh, k.quality]);
		this.kept = new Map(this.kept).set(study, k);
		this.shownBefore = study;
		this.trim();
	}

	/** its mesh is not that of the present model */
	private outdated(k: StudyRun): boolean { return k.geo !== this.geoEdits && !this.same(k.spec, this.model.specHash); }

	/** The fields of a kept study were let go; of a sweep, its points are solved again one by one when they are shown. */
	fieldsLetGo(study: string): boolean { const k = this.kept.get(study); return !!k && !k.sweep && isLetGo(k.solution); }

	/** Show the kept results of a study in place of the present ones, which are kept in turn; false: nothing to show. */
	showStudy(study: string | null): boolean {
		if (study === null || (this.sweep && this.answers?.includes(study))) return false;
		const k = this.hasOwn(study) ? this.kept.get(study) : (this.sweepBeside(study) ?? this.kept.get(study));
		if (!k || this.starting || this.status === 'solving' || this.outdated(k) || (!k.sweep && isLetGo(k.solution))) return false;
		// out of the list first: what is kept then has to fit, not both studies
		const m = new Map(this.kept);
		m.delete(k.study);
		this.kept = m;
		if (this.status === 'error') this.failed = this.error; else if (this.status === 'unavailable') this.failed = this.reasons.join('; ');
		this.keepShown(k.study);
		if (this.sr && ![...this.kept.values()].some((x) => x.sweep === this.sr)) this.dropSweep(this.sr);
		this.reToken++;
		this.pointLoading = -1;
		this.solvedStudy = k.study;
		this.solvedMs = k.ms;
		this.lastOutcomeMs = k.took;
		this.notes = k.notes;
		this.curves = k.curves;
		this.newSteps(null, '');
		this.ownGeo = k.geo;
		this.status = 'solved';
		this.error = '';
		this.reasons = [];
		this.sr = k.sweep;
		this.shownSweep = k.sweep?.state ?? null;
		this.chosen = false;
		this.own = null;
		if (k.sweep) {
			this.pinned = true;
			this.solution = null;
			this.showPoint(k.active >= 0 ? k.active : k.sweep.points.findLastIndex((p) => p.status === 'solved'));
			return true;
		}
		this.active = -1;
		this.setMesh(k.mesh!, k.quality!, k.info!.ms, k.info!.source, performance.now(), k.spec, k.info!.hFactor);
		this.meshInfo = k.info;
		this.picture = null;
		this.own = { mesh: k.mesh!, quality: k.quality!, info: k.info!, params: k.params };
		this.solution = k.solution;
		this.solutionSpec = k.spec;
		this.solutionCoarse = false;
		this.solutionLevel = k.level;
		return true;
	}

	/** What a study gave, shown now or kept; null: it has no results. Never those of another study. */
	resultsFor(study: string): StudyView | null {
		if (!studiesOf(this.model.data).some((x) => x.id === study)) return null;
		const model = this.model, now = model.specHash, over = this.pointOf(study), k = over ? undefined : this.kept.get(study);
		if (over) return over;
		if (!k) {
			if (this.solvedStudy !== study || !(this.solution || this.sweep)) return null;
			const bad = !!this.solution && !!this.mesh && this.solution.meshHash !== this.mesh.hash;
			return { solution: this.solution, mesh: this.mesh, activeParams: this.activeParams, activeLabel: this.activeLabel, model, solvedStudy: study, sweep: this.sweep, active: this.active, stale: this.staleSolution || (!!this.sweep && !this.sameFor(study, this.sweep.spec, now)), coarse: this.solutionCoarse, why: bad ? OUT_OF_DATE : '', point: '' };
		}
		const sw = this.present(k.sweep?.state ?? null), p = sw?.points[k.active] ?? null;
		return {
			solution: sw ? (p?.solution ?? null) : k.solution, mesh: sw ? (p?.mesh ?? null) : k.mesh, activeParams: sw ? (p?.params ?? undefined) : (k.params ?? model.parsed?.params), activeLabel: p?.label ?? '', model, solvedStudy: study,
			sweep: sw, active: k.active, stale: !this.sameFor(study, k.spec, now), coarse: false, why: this.outdated(k) ? OUT_OF_DATE : '', point: '', tables: keptTables(k.tables, model.data, k.params)
		};
	}
	/** the study was solved by itself, and its results can be read on the present mesh */
	private hasOwn(study: string): boolean { const k = this.kept.get(study); return !!k && !this.outdated(k); }
	/** the sweep over `study` that was shown last and is not shown now */
	private sweepBeside(study: string | null): StudyRun | null {
		return [...this.kept.values()].filter((k) => k.sweep && k.sweep.par.inner === study && !this.outdated(k)).sort((a, b) => b.used - a.used)[0] ?? null;
	}
	/** The studies that the shown solution answers for. A point of a sweep stands for the repeated study too, with the
	 *  label of the point, when that study has no results of its own or the visitor picked the point. */
	get answers(): string[] | null {
		const sw = this.sweep;
		if (!sw) return this.solvedStudy === null ? null : [this.solvedStudy];
		return this.active >= 0 && (this.chosen || !this.hasOwn(sw.innerId)) ? [sw.studyId, sw.innerId] : [sw.studyId];
	}
	/** the sweep whose points can be picked for the picture: the shown one, or one over the shown study */
	get pointSweep(): SweepState | null { return this.sweep ?? this.present(this.sweepBeside(this.solvedStudy)?.sweep?.state ?? null); }
	/** The results of a study at the point of a sweep over it, by the same rule as `answers`. */
	private pointOf(study: string): StudyView | null {
		if (this.sweep ? this.sweep.innerId === study && !this.answers?.includes(study) : this.solvedStudy === study) return null;
		const here = this.sweep?.innerId === study, k = here || this.hasOwn(study) ? null : this.sweepBeside(study);
		const sw = here ? this.sweep! : this.present(k?.sweep?.state ?? null), last = (k?.active ?? -1) >= 0 ? k!.active : (sw?.points.findLastIndex((p) => p.status === 'solved') ?? -1), active = here ? this.active : last, p = sw?.points[active];
		if (!sw || !p) return null;
		return { solution: p.solution, mesh: p.mesh, activeParams: p.params ?? undefined, activeLabel: p.label, model: this.model, solvedStudy: study, sweep: sw, active, stale: !this.sameFor(study, sw.spec, this.model.specHash), coarse: false, why: '', point: `${studyName(this.model.data, sw.studyId)}: ${p.label}` };
	}
	/** the sweep to draw: the shown one, else the one shown last */
	lastSweep = $derived.by((): SweepState | null => this.sweep ?? this.present([...this.kept.values()].filter((k) => k.sweep).sort((a, b) => b.used - a.used)[0]?.sweep?.state ?? null));
	/** it was computed for another version of the model */
	get lastSweepStale(): boolean { const sw = this.lastSweep; return !!sw && !this.sameFor(sw.studyId, sw.spec, this.model.specHash); }

	/** Fields beyond the limit go (state/kept-runs.ts). */
	private trim() { for (const st of toLetGo(this.kept.values(), keptLimit())) void this.letFieldsGo(st); }
	private async letFieldsGo(study: string): Promise<void> {
		const k = this.kept.get(study), name = studyName(this.model.data, study);
		if (!k || k.going || !k.bytes) return;
		const mb = (k.bytes / 2 ** 20).toFixed(0);
		if (k.sweep) {
			for (const p of k.sweep.points) { if (p.solution) void this.letGo(p.solution); Object.assign(p, { mesh: null, quality: null, solution: null, held: false }); }
			k.sweep.lru = [];
			k.bytes = 0;
			this.publish(k.sweep);
		} else if (k.solution && k.mesh) {
			k.going = true;
			const data = this.model.data, sol = k.solution, rc = resultsClient(this.post), r = resultsOf(data), tables = new Map<string, { from: string; table: ResultTable }>(), params = paramsOf(sol, k.params ?? new Map());
			const run: ResultsRun = { key: await runKey(sol), solution: sol, mesh: k.mesh, params, studies: runStudies(data, study), label: '' };
			for (const id of [...r.tables, ...r.evaluations].map((x) => x.id)) {
				if (!tableStudies(data, id).includes(study)) continue;
				try { tables.set(id, { from: tableSource(data, id, params), table: await rc.table(data, id, [run]) }); } catch { /* has no values: said when it is opened */ }
			}
			k.going = false;
			// shown again or computed anew meanwhile
			if (this.kept.get(study) !== k) return;
			rc.release(run.key);
			Object.assign(k, withoutFields(sol, k.mesh), { quality: null, tables, bytes: 0 });
			this.tellKept();
		}
		appLog.info(`${name}: fields dropped to save memory (${mb} MB), its numbers and tables stay; Compute of this study brings them back`);
	}

	/** Mark point i used; drop the mesh and solution of the least recently used points beyond SWEEP_HELD (never the shown one). */
	private touch(i: number) {
		const sr = this.sr;
		if (!sr) return;
		const p0 = this.pts[i], large = !!this.sweepBase && !!this.sweepPar && onePointAtATime(this.sweepBase.data, this.sweepPar.inner);
		const most = large && p0?.held && (SWEEP_HELD - 1) * heldBytes(p0) > SWEEP_HELD_BYTES ? 1 : SWEEP_HELD;
		sr.lru = [...sr.lru.filter((x) => x !== i), i];
		let held = this.pts.filter((p) => p.held).length;
		let kept = 0;
		for (const j of this.keep) { const q = this.pts[j]; if (q?.held) kept += heldBytes(q); }
		for (const j of [...sr.lru]) {
			if (held <= most) break;
			const p = this.pts[j];
			if (!p || !p.held || j === this.active || j === i) continue;
			// an animation over the sweep keeps its points while they fit in the budget
			if (this.keep.has(j) && kept <= KEEP_BYTES) continue;
			if (this.keep.has(j)) kept -= heldBytes(p);
			if (p.read && p.solution) void this.letGo(p.solution);
			Object.assign(p, { mesh: null, quality: null, solution: null, held: false });
			sr.lru = sr.lru.filter((x) => x !== j);
			held--;
		}
	}

	/** The results client keeps the last runs too: not those of points that were dropped and evaluated. */
	private async letGo(sol: Solution) { resultsClient(this.post).release(await runKey(sol)); }

	/** points an animation runs over: held in memory up to KEEP_BYTES (null: the usual limit again) */
	private keep = new Set<number>();
	keepPoints(list: readonly number[] | null) {
		const had = this.keep.size > 0;
		this.keep = new Set(list ?? []);
		if (had && !list && this.sweep && this.active >= 0) { this.touch(this.active); this.publish(); }
	}

	private showPoint(i: number) {
		const sw = this.sweep, p = this.pts[i];
		if (!sw || !p) return;
		this.active = i;
		this.reToken++;
		this.pointLoading = -1;
		if (!p.held && p.status === 'solved') { void this.resolvePoint(i); return; }
		if (p.mesh && p.quality && p.meshMs && this.mesh !== p.mesh) this.setMesh(p.mesh, p.quality, p.meshMs, p.meshSource, performance.now(), sw.spec);
		this.solution = p.solution;
		if (this.sr && p.status === 'solved' && p.solution && p.mesh && this.lacks(this.sr, p)) this.queueEval(this.sr, i, p.solution, p.mesh);
		this.solutionSpec = sw.spec;
		this.solutionCoarse = false;
		this.solutionLevel = 1;
		if (p.held) this.touch(i);
		this.publish();
	}

	/** Re-solve an evicted point from the sweep's model snapshot (own worker, so a running sweep is not cancelled). */
	private async resolvePoint(i: number) {
		const sw = this.sweep, p = this.pts[i], par = this.sweepPar, base = this.sweepBase;
		if (!sw || !p || !par || !base) return;
		const tok = ++this.reToken;
		this.pointLoading = i;
		this.solution = null;
		const text = await this.runText(par, p.values, base);
		if (tok !== this.reToken) return;
		this.reEngine ??= this.moreEngine();
		let lm: { m: Mesh; q: Float64Array; ms: MeshInfo['ms']; src: string } | null = null;
		const kase = this.useCase && this.caseInfo ? { case: this.caseInfo.data } : {};
		const o = await this.reEngine.run(text, { meshScale: 1, ...kase }, { mesh: (m, q, ms, src) => { lm = { m, q, ms, src }; } });
		if (tok !== this.reToken || this.sweep?.startedAt !== sw.startedAt) return;
		this.pointLoading = -1;
		const L = lm as { m: Mesh; q: Float64Array; ms: MeshInfo['ms']; src: string } | null;
		if (o.kind !== 'result' || !L) { appLog.warn(`sweep ${p.label}: re-solve failed: ${o.kind === 'error' ? o.message : o.kind}`); this.publish(); return; }
		Object.assign(p, { mesh: L.m, quality: L.q, meshMs: L.ms, meshSource: L.src, solution: o.solution, held: true });
		appLog.info(`sweep ${p.label}: re-solved in ${fmtMs(o.ms)} (not held in memory)`);
		this.showPoint(i);
	}

	/** Runs someone asked for: Compute, the case-value button, the agent. The workbench opens the Progress tab on each.
	 *  Runs that follow a drag or an edit (autoCompute) do not count. */
	startSeq = $state(0);

	/** Compute through the scheduler (buttons, presets): coalesces with runs in flight. */
	requestCompute() {
		this.startSeq++;
		this.schedule(1, true);
	}

	/** Compute at once, with the outcome (agent runs). */
	computeNow(): Promise<RunOutcome> {
		this.startSeq++;
		return this.compute();
	}

	// ---- mesh convergence of the shown run (DevLog-092 s.8) ----
	meshStudy = $state.raw<MeshStudy | null>(null);
	/** The shown solution as the first level, without its values; null when there is nothing to refine. */
	get meshStart(): { level: MeshLevel; dim: number; element: number; time: boolean } | null {
		const sol = this.solution, mesh = this.mesh;
		if (!sol || !mesh || !this.fresh || this.solutionLevel !== 1 || this.status === 'solving') return null;
		const pt = this.sweep && this.active >= 0 ? this.sweep.points[this.active] : null;
		const c = mesh.cells, element = /^(line3|tri6|tet10)$/.test(c.type) ? 2 : 1;
		return { level: { h: 1, dof: sol.stats.dof, cells: c.domain.length, ms: pt ? pt.ms : this.solvedMs, nested: true, factor: sol.stats.factorBytes ?? 0, values: {} }, dim: mesh.dim, element, time: sol.steps?.kind === 'time' };
	}
	/** The levels belong to the shown run of the present model. */
	get meshStudyShown(): boolean {
		const m = this.meshStudy;
		return !!m && m.of === this.meshStudyKey && this.same(m.spec, this.model.specHash);
	}

	/** shown run and what is evaluated on it: with other evaluation items the levels are solved again */
	private get meshStudyKey(): string {
		const key = this.datasetKey, r = resultsOf(this.model.data);
		return `${key}|${JSON.stringify([r.evaluations, r.datasets])}`;
	}

	private async meshValues(sol: Solution, mesh: Mesh, data: unknown, params: Map<string, ParamInfo>, study: Solved, keep: boolean): Promise<Pick<MeshLevel, 'values' | 'modes'>> {
		const key = await runKey(sol), values: Record<string, LevelValue> = {};
		const { out } = await this.evaluate(data, { key, solution: sol, mesh, params, studies: runStudies(data, study), label: '' });
		if (!keep) resultsClient(this.post).release(key);
		for (const [k, e] of Object.entries(out)) values[k] = { name: e.name, ...(e.label ? { label: e.label } : {}), group: e.groupLabel, unit: e.unit, value: e.value, ...(e.why ? { why: e.why } : {}), tip: e.tip };
		for (const [k, v] of Object.entries(sol.scalars)) if (Number.isFinite(v.value)) values[k] = { name: k, unit: v.unit, value: v.value, tip: `${k}: value reported by the solver` };
		if (sol.steps?.kind !== 'eigen') return { values };
		const freq = Array.from(sol.steps.values), m = freq.map((_, k) => sol.scalars[`m_${k}`]?.value);
		return { values, modes: { values: freq, unit: sol.steps.unit || 'Hz', ...(m.every((x) => typeof x === 'number') ? { tags: m as number[] } : {}) } };
	}

	/**
	 * Solve the shown run again on finer meshes down to `finest` times its element size and keep every value of each. Goes on
	 * from the levels that are there. The shown solution stays.
	 */
	async startMeshStudy(finest = 0.25): Promise<void> {
		const first = this.meshStart, sol = this.solution, mesh = this.mesh, params = this.activeParams;
		if (!first || !sol || !mesh || !params || this.meshStudy?.status === 'running') return;
		const had = this.meshStudyShown ? this.meshStudy! : null;
		this.stopRefine();
		const tok = ++this.accToken, spec = this.model.specHash, of = this.meshStudyKey;
		const pt = this.sweep && this.active >= 0 ? this.sweep.points[this.active]! : null, par = this.sweepPar, base = this.sweepBase;
		const data = pt && this.sr ? this.readAs(this.sr) : this.model.data, study = pt && par ? [par.id, par.inner] : this.solvedStudy;
		const several = studiesOf(this.model.data).length > 1;
		const label = [several ? `study ${this.solvedStudy ?? studiesOf(this.model.data)[0]?.id ?? ''}` : '', pt?.label ?? ''].filter(Boolean).join(', ');
		const hs = STUDY_SIZES.filter((h) => h >= finest), levels = [...(had?.levels ?? [])];
		let state: MeshStudy = { status: 'running', levels, next: null, hs, reason: '', dim: first.dim, element: first.element, time: first.time, startedAt: performance.now(), nextAt: performance.now(), spec, of, label };
		const live = () => tok === this.accToken;
		const put = (st: Partial<MeshStudy>) => { if (live()) this.meshStudy = state = { ...state, levels: [...levels], ...st }; };
		put({});
		try {
			if (!levels.length) levels.push({ ...first.level, ...(await this.meshValues(sol, mesh, data, params, study, true)) });
			const { text, studyId } = pt && par && base ? { text: await this.runText(par, pt.values, base), studyId: undefined } : await this.singleRun(this.solvedStudy);
			if (!live()) return;
			let nested = true, out = '';
			const why = await this.eachLevel({
				hs: hs.filter((h) => h < levels.at(-1)!.h), text, live, ...(studyId !== undefined ? { studyId } : {}),
				start: (h) => {
					nested = true;
					out = tooLarge(costOf(levels, h, first.dim));
					if (!out) put({ next: h, nextAt: performance.now() });
					return out;
				},
				progress: (h, stage, msg) => {
					if (!live()) return;
					if (stage === 'prepare' && msg && /not nested|slices through layer|gives the same mesh/.test(msg)) nested = false;
					// the solver knows the size of its matrix before it is computed
					const much = stage === 'memory' ? aboveLimit(toldBytes(msg ?? '')) : '';
					if (much) this.endMeshStudy(`${sizeText(h)} ${much}`);
				},
				got: async (h, L, ms) => {
					levels.push({ h, dof: L.solution.stats.dof, cells: L.mesh.cells.domain.length, ms, nested, factor: L.solution.stats.factorBytes ?? 0, ...(await this.meshValues(L.solution, L.mesh, data, params, study, false)) });
					put({ next: null });
					if (live()) appLog.info(`mesh study: ${sizeText(h)}: ${L.solution.stats.dof} unknowns in ${fmtMs(ms)}`);
				}
			});
			if (why === null || !live()) return;
			this.accEngine?.dispose();
			this.accEngine = null;
			const h = state.next;
			put({ status: out || !why ? 'done' : 'stopped', next: null, reason: why && !out ? `${h ? `${sizeText(h)}: ` : ''}${why.replace(/^level h [\d.]+: /, '')}` : '' });
		} catch (e) { put({ status: 'stopped', next: null, reason: (e as Error).message }); }
	}

	/** End a running mesh study; the solved levels stay. */
	endMeshStudy(reason = 'stopped'): void {
		const m = this.meshStudy;
		if (m?.status !== 'running') return;
		this.accToken++;
		this.accEngine?.dispose();
		this.accEngine = null;
		this.meshStudy = m.levels.length ? { ...m, status: 'stopped', next: null, reason } : null;
	}

	/** Stop the accuracy sequence (any edit): its worker is terminated at once, so it never delays a drag preview. */
	stopRefine(why = 'stopped: the model was changed') {
		this.endMeshStudy(why);
		this.accToken++;
		this.accEngine?.dispose();
		this.accEngine = null;
		if (this.acc?.status === 'running') this.acc = null;
	}

	/**
	 * Full-accuracy sequence: the levels of the paired case after hFactor 1, solved in a second worker on the same spec
	 * text; each finer result replaces the displayed solution (real solutions only, coarse to fine), and the headline
	 * quantity per level feeds the Richardson estimate (post/accuracy.ts).
	 */
	private async refine(spec: string, sol0: Solution, ms0: number) {
		const def = this.accuracy, mesh0 = this.mesh, params = this.model.parsed?.params;
		if (!def || !mesh0 || !params) return;
		this.stopRefine();
		const tok = ++this.accToken;
		const conv = caseConvergence(this.caseInfo?.id ?? 'N/A', this.caseInfo?.data ?? null, def.metric);
		const data = this.model.data, study = this.answers;
		const startedAt = performance.now();
		const rec = async (h: number, sol: Solution, mesh: Mesh, ms: number): Promise<LevelRecord> => ({ h, dof: sol.stats.dof, ms, ...(await levelValues(def, sol, mesh, params, data, study, this.post)), meshHash: mesh.hash, cells: mesh.cells.domain.length });
		const levels: LevelRecord[] = [await rec(1, sol0, mesh0, ms0)];
		const hs = conv.hFactors.filter((h) => h < 1);
		const put = (st: Partial<AccState>) => { if (tok === this.accToken) this.acc = { status: 'running', levels: [...levels], next: null, conv, def, reason: '', doneAt: 0, startedAt, ...st }; };
		if (conv.hFactors[0] !== 1) { put({ status: 'unavailable', reason: `${conv.hNote} does not start at 1` }); return; }
		const text = this.model.text;
		const why = await this.eachLevel({
			hs, text, live: () => tok === this.accToken && this.same(spec, this.model.specHash),
			// browser cap: the predicted DOF of a nested level (dof(1) / h^dim); the rib's h = 0.5 level (1.3M DOF) ended in
			// a stack overflow inside em-modes on 2026-11-06 (DevLog-015 s.5), so larger levels are not attempted
			start: (h) => {
				const pred = levels[0]!.dof / h ** mesh0.dim;
				if (pred > ACC_DOF_CAP) return `predicted ${(pred / 1e6).toPrecision(2)}M DOF exceeds the browser cap of ${ACC_DOF_CAP / 1e6}M DOF`;
				put({ next: h });
				return '';
			},
			got: async (h, L, ms, t0) => {
				// show the finer real solution (same spec, nested mesh)
				this.setMesh(L.mesh, L.q, L.ms, L.src, t0, spec, h);
				this.solution = L.solution;
				this.solutionSpec = spec;
				this.solutionCoarse = false;
				this.solutionLevel = h;
				levels.push(await rec(h, L.solution, L.mesh, ms));
				if (tok === this.accToken) appLog.info(`accuracy: level h ${h}: ${L.solution.stats.dof} DOF in ${fmtMs(ms)}`);
			}
		});
		if (why === null || tok !== this.accToken) return;
		if (why) { put({ status: 'unavailable', reason: why }); return; }
		this.accEngine?.dispose();
		this.accEngine = null;
		put({ status: 'done', doneAt: performance.now() });
	}

	/**
	 * Solve the same study on finer nested meshes, one after the other in a second worker (Play accuracy, mesh study).
	 * `start` may refuse a level with a reason. Returns '' at the end, the reason a level is missing, or null when the
	 * sequence is no longer wanted.
	 */
	private async eachLevel(o: {
		hs: readonly number[]; text: string; studyId?: string; live: () => boolean; start: (h: number) => string;
		progress?: (h: number, stage: string, msg: string | undefined) => void;
		got: (h: number, L: { mesh: Mesh; q: Float64Array; ms: MeshInfo['ms']; src: string; solution: Solution }, ms: number, t0: number) => Promise<void>;
	}): Promise<string | null> {
		const kase = this.useCase && this.caseInfo ? { case: this.caseInfo.data } : {};
		for (const h of o.hs) {
			const no = o.start(h);
			if (no) return `level h ${h}: ${no}`;
			this.accEngine ??= this.moreEngine();
			let lm: { mesh: Mesh; q: Float64Array; ms: MeshInfo['ms']; src: string } | null = null;
			const t0 = performance.now();
			const r = await this.accEngine.run(o.text, { meshScale: h, ...kase, ...(o.studyId !== undefined ? { studyId: o.studyId } : {}) }, {
				mesh: (mesh, q, ms, src) => { lm = { mesh, q, ms, src }; },
				...(o.progress ? { progress: (st: string, _f: number, msg: string | undefined) => o.progress!(h, st, msg) } : {})
			});
			if (!o.live()) return null;
			if (r.kind !== 'result' || !lm) return r.kind === 'error' ? `level h ${h}: ${r.message}` : r.kind === 'unavailable' ? `level h ${h}: ${r.reasons.join('; ')}` : `level h ${h}: ${r.kind}`;
			await o.got(h, { ...(lm as { mesh: Mesh; q: Float64Array; ms: MeshInfo['ms']; src: string }), solution: r.solution }, r.ms, t0);
			if (!o.live()) return null;
		}
		return '';
	}

	cancel() {
		this.stopRefine('stopped');
		this.sweepToken++;
		this.reToken++;
		this.pointLoading = -1;
		this.reEngine?.cancel();
		if (this.sweep) {
			for (const p of this.pts) if (p.status === 'solving' || p.status === 'pending') p.status = 'cancelled';
			this.publish();
		}
		this.engine.cancel();
		this.feed?.close();
		appLog.warn('run cancelled');
		this.stopped = true;
		this.progress = null;
		this.runStart = 0;
		this.status = this.solution ? 'solved' : this.mesh ? 'meshed' : 'idle';
		// nothing came of it: the results from before
		if (this.shownBefore !== null && !this.pts.some((p) => p.status === 'solved')) this.showStudy(this.shownBefore);
		this.shownBefore = null;
	}

	dispose() {
		this.stopRefine();
		this.feed?.stop();
		this.unsub();
		this.engine.dispose();
		this.reEngine?.dispose();
		this.post.dispose();
	}
}
