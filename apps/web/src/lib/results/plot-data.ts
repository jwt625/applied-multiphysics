// SPDX-License-Identifier: GPL-3.0-or-later
// Data of plot groups (DevLog-027 s.1.2): 1D series (line graph, point graph, global, table graph) and the 2D overlay
// items (max / min markers, point markers, boundary line colours, arrows) of a group, from the spec and the displayed
// run. Every value comes from R3's ResultsClient (results/api.ts: the @amp/post kernels through results/adapter.ts in
// the post worker); this module only arranges them for drawing.
// Honesty rules (DevLog-023 s.3.1): values in absolute units (the item's unit, else SI); a value that cannot be
// computed carries its reason (shown, never drawn as a number); each max / min states its method; pieces of a cut line
// in crossing mode and separate chains of an edge are separate polylines (NaN between them), so the jumps of
// discontinuous expressions (d(), DG0) stay visible.
import { resultsOf, units, type PlotGroup, type PlotItem } from '@amp/spec';
import { lengthUnit, unitLabel } from '../gfx/units.ts';
import { datasetStudy, itemStudy, notSolvedText, sweepOfTable, unsolvedStudy } from '../state/study-results.ts';
import { isLetGo, LET_GO, type KeptTables } from '../state/kept-runs.ts';
import { sweepMap, sweepSeries, type SweepLike, type SweepMap } from '../state/sweep.ts';
import { evalGaps, NOT_HELD, quantityView, sweepQuantities, type EvalSweepLike } from '../workbench/sweep-evals.ts';
import type { FieldData, Mesh } from '@amp/spec/types';
import { storedName } from '@amp/post/pairs';
import { fmtEng, hertzOf } from '../gfx/ticks.ts';
import { angleTable, type AngleTable } from '../gfx/pattern3d.ts';
import { plotSteps } from './adapter.ts';
import { density, evalGlobal, independentLevels, levelSpacings, wignerLevels } from '@amp/post';
import type { LiveSteps } from '../state/live-steps.ts';
import { runStudies, type ResultsClient, type ResultsRun, type Solved } from './api.ts';
import type { Series } from './LinePlot.svelte';

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown) => (typeof x === 'string' ? x : '');

export const enabledItems = (g: PlotGroup | null | undefined): PlotItem[] => (g && Array.isArray(g.items) ? g.items.filter((i) => isObj(i) && i.enabled !== false) : []);
export function plotGroup(data: unknown, id: string | null | undefined): PlotGroup | null {
	if (!id) return null;
	return resultsOf(data).plots.find((p) => p.id === id) ?? null;
}
/** Plot groups that read a dataset (directly or through an item). */
export function groupsReading(data: unknown, dataset: string): string[] {
	return resultsOf(data).plots.filter((p) => p.data === dataset || (Array.isArray(p.items) && p.items.some((i) => isObj(i) && i.data === dataset))).map((p) => p.id);
}

/** Length display unit (the model size decides: mm for a 50 mm model). */
export function lengthDisplay(mesh: Mesh | null | undefined): { unit: string; f: number } {
	if (!mesh) return { unit: 'm', f: 1 };
	const d = mesh.dim, N = mesh.nodes;
	let size = 0;
	for (let k = 0; k < d; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < N.length; i += d) { const v = N[i]!; if (v < lo) lo = v; if (v > hi) hi = v; } size = Math.max(size, hi - lo); }
	return size < 1e-4 ? { unit: 'um', f: 1e6 } : size < 0.2 ? { unit: 'mm', f: 1e3 } : size < 2 ? { unit: 'cm', f: 1e2 } : { unit: 'm', f: 1 };
}
/** SI value -> unit (length units of the x axis). */
function lengthConv(unit: string | undefined, mesh: Mesh | null | undefined): { unit: string; f: number } {
	if (!unit) return lengthDisplay(mesh);
	try { const u = units.parseUnit(unit); return { unit, f: 1 / u.factor }; } catch { return lengthDisplay(mesh); }
}
const unitText = (u: string) => unitLabel(u) || '1';

export interface Plot1DData {
	series: Series[];
	xLabel: string;
	yLabel: string;
	/** reasons items are not drawn, per item id */
	errors: Array<{ id: string; message: string }>;
	/** facts shown in the status line (coverage of cut lines, step) */
	notes: string[];
	/** a table graph drawn as a map over two swept parameters (alone in its group) */
	map?: { map: SweepMap; name: string; tip: string };
	/** a table graph over two swept angles, drawn as a 3D pattern (alone in its group) */
	pattern?: { table: AngleTable; name: string; unit: string; tip: string };
	/** datasets drawn (for the 2D overlay of the split view) */
	datasets: string[];
	ms: number;
}

/** Insert NaN between pieces (crossing mode: 3 points per element piece) and chains (edges): separate polylines. */
function breaks(n: number, pieces: Float64Array | undefined, chains: Array<[number, number]> | undefined): number[] {
	const out: number[] = [];
	if (pieces && pieces.length / 2 * 3 === n) { for (let k = 3; k < n; k += 3) out.push(k); return out; }
	if (chains && chains.length > 1) for (const [a] of chains.slice(1)) out.push(a);
	return out;
}
function withBreaks(x: Float64Array, y: Float64Array, at: number[]): { x: Float64Array; y: Float64Array } {
	if (!at.length) return { x, y };
	const n = x.length + at.length, X = new Float64Array(n), Y = new Float64Array(n);
	let o = 0, b = 0;
	for (let i = 0; i < x.length; i++) {
		if (b < at.length && at[b] === i) { X[o] = NaN; Y[o] = NaN; o++; b++; }
		X[o] = x[i]!; Y[o] = y[i]!; o++;
	}
	return { x: X, y: Y };
}

/** A parametric sweep of the session: its points with the values of the evaluation items (workbench/session.svelte.ts). */
export type SweepValues = Omit<SweepLike, 'points'> & { points: ReadonlyArray<SweepLike['points'][number] & EvalSweepLike['points'][number]> };

/** Evaluation group of a table graph whose dataset is the sweep itself, else null. */
export function sweepGroupOf(spec: unknown, it: PlotItem, sweep: SweepValues | null | undefined): string | null {
	if (!sweep || it.type !== 'tablegraph') return null;
	const r = resultsOf(spec), t = r.tables.find((x) => x.id === it.table), ev = r.evaluations.find((x) => x.id === t?.from);
	return ev && datasetStudy(spec, ev.data) === sweep.studyId ? ev.id : null;
}

/** The plot group draws a table over the running sweep, and a solved point has given it a value: it grows with the run. */
export function growsWith(spec: unknown, group: string | null, sweep: SweepValues | null): boolean {
	const g = group && sweep ? plotGroup(spec, group) : null;
	return !!g && g.enabled !== false && (g.items ?? []).some((it) => {
		const ev = it.enabled === false ? null : sweepGroupOf(spec, it, sweep);
		return ev !== null && sweep!.points.some((p) => p.status === 'solved' && Object.values(p.evals ?? {}).some((e) => e.group === ev && e.value !== null && (!Array.isArray(it.columns) || it.columns.includes(e.name))));
	});
}

/** The plot group draws single values over the steps of the run that is going on, and one of them is there: it grows with the run. */
export function growsLive(spec: unknown, group: string | null, live: LiveSteps | null, params: ResultsRun['params']): boolean {
	const g = group && live ? plotGroup(spec, group) : null;
	if (!g || g.enabled === false || g.type !== 'plot1d') return false;
	const studies = runStudies(spec, live!.study), { solution } = live!, r = resultsOf(spec), last = live!.k;
	const here = (data: unknown, expr: unknown): boolean => {
		if (typeof expr !== 'string' || !studies.includes(datasetStudy(spec, data) ?? '')) return false;
		// a value of the run, not a constant of the model
		try { evalGlobal(solution, expr, { params, step: last }); } catch { return false; }
		try { evalGlobal(null, expr, { params }); return false; } catch { return true; }
	};
	const one = (sel: unknown): boolean => { const k = plotSteps(sel, solution); return k !== null && k.length < 2; };
	return enabledItems(g).some((it) => {
		if (one(it.steps ?? g.steps)) return false;
		if (it.type === 'global') return here(it.data ?? g.data, it.expr);
		// a table over a sweep grows with its points (growsWith), not with the steps of one of them
		const ev = it.type === 'tablegraph' && !sweepOfTable(spec, it) ? r.evaluations.find((x) => x.id === r.tables.find((t) => t.id === it.table)?.from) : undefined;
		return !!ev && (ev.items ?? []).some((e) => e.type === 'global' && (!Array.isArray(it.columns) || it.columns.includes(e.id)) && here(ev.data, e.expr));
	});
}
/** First line plot of the model that grows with the run. */
export const firstGrowing = (spec: unknown, live: LiveSteps | null, params: ResultsRun['params']): string | null => resultsOf(spec).plots.find((g) => growsLive(spec, g.id, live, params))?.id ?? null;

/** The finished steps as a run that the plots read. The worker gets no mesh: only single values are asked for. */
export function liveRun(spec: unknown, live: LiveSteps, params: ResultsRun['params'], key: string): ResultsRun {
	const { solution } = live, none = new Float64Array(0), ids = new Int32Array(0);
	const mesh = { hash: solution.meshHash, dim: 2, nodes: none, cells: { type: 'tri3', conn: ids, domain: ids }, facets: { type: 'line2', conn: ids, boundary: ids }, entities: { domains: [], boundaries: [] } } as unknown as Mesh;
	return { key, solution, mesh, params, studies: runStudies(spec, live.study), label: '' };
}

const FAR_FIELD_NAMES: Record<string, string> = { directivity: 'directivity', gain: 'gain', realizedGain: 'realized gain', rcs: 'radar cross section' };
/** Far field of a driven 3D wave (`sol.wave3d`, contracts C5) as a table of directions, or why there is none. */
export function farFieldTable(sol: unknown, quantity: string, step: number | 'last' = 'last'): AngleTable | string {
	const w = (sol as { wave3d?: { perFrequency: Array<{ farField?: { theta: number[]; phi: number[] } & Record<string, ArrayLike<number> | undefined> }> } }).wave3d;
	if (!w) return 'a far field needs a solved frequency study of the 3D waves (emw)';
	const ff = w.perFrequency[step === 'last' ? w.perFrequency.length - 1 : step]?.farField;
	if (!ff) return 'this run has no far field: the model needs an open boundary (matched layer or absorbing boundary)';
	const v = ff[quantity];
	return v ? { theta: ff.theta, phi: ff.phi, v } : `${FAR_FIELD_NAMES[quantity] ?? quantity} is not in this far field; it has ${Object.keys(FAR_FIELD_NAMES).filter((k) => ff[k]).map((k) => FAR_FIELD_NAMES[k]).join(', ')}`;
}

/** Longest name of a curve in the legend, characters. */
const NAME_MAX = 36;
/** Names for the legend: a long one ends at a pause or a space, or starts later where two would read the same. */
export function legendNames(names: readonly string[]): string[] {
	const head = (n: string): string => {
		if (n.length <= NAME_MAX) return n;
		const s = n.slice(0, NAME_MAX), pause = Math.max(...[', ', '; ', '. ', ': ', ' ('].map((c) => s.lastIndexOf(c)));
		return `${s.slice(0, pause >= 12 ? pause : Math.max(s.lastIndexOf(' '), 12)).trimEnd()}\u2026`;
	};
	const tail = (n: string): string => { const s = n.slice(-(NAME_MAX - 1)); return `\u2026${s.slice(s.indexOf(' ') + 1)}`; };
	const first = names.map(head);
	return names.map((n, i) => (n.length > NAME_MAX && names.some((m, j) => m !== n && first[j] === first[i]) ? tail(n) : first[i]!));
}

const NOT_IN_MEMORY = 'the fields of this point of the sweep are not in memory: they are solved again when the point is shown';
/** What an item of a line plot is drawn from: the run of its study, and the sweep when that study is one. */
export interface PlotSource { run: ResultsRun | null; sweep: SweepValues | null; /** why there is no run */ why?: string; tables?: KeptTables; /** the results are those of a point of a sweep over the study: its label */ point?: string }
/** Series of a 1D plot group on one run; a table over a parametric study is drawn over the swept parameter (`sweep`).
 *  `of`: the results of each study by its name (null: none), so that items of several studies read their own. */
export async function plot1dData(rc: ResultsClient, spec: unknown, g: PlotGroup, shown: ResultsRun | null, shownSweep: SweepValues | null = null, of?: (study: string) => PlotSource | null): Promise<Plot1DData> {
	let run = shown!, sweep = shownSweep;
	const t0 = performance.now();
	const out: Plot1DData = { series: [], xLabel: '', yLabel: '', errors: [], notes: [], datasets: [], ms: 0 };
	const yUnits = new Set<string>(), xLabels = new Set<string>();
	// lines over the arc length without a unit of their own (x in m until the end): one unit for all of them, from the longest
	const arcs: Array<{ series: Series; x: Float64Array }> = [];
	const ARC = 'arc length';
	const stepped = new Set<Series>();
	/** lines read at a point of a sweep: its label, which the shortening of names never cuts */
	const points = new Map<Series, string>();
	/** `steps` of the item, its group or its dataset; null: none stated (a line graph then reads the last step) */
	const stepsOf = (it: PlotItem) => {
		const r = resultsOf(spec).datasets;
		let d = r.find((x) => x.id === (it.data ?? g.data));
		for (let k = 0; d && d.type !== 'solution' && k < 64; k++) d = r.find((x) => x.id === (d as { data?: string }).data);
		return plotSteps(it.steps ?? g.steps ?? d?.steps, run.solution);
	};
	const stepName = (k: number | 'last'): string => {
		const st = run.solution.steps, v = st?.values[k === 'last' ? st.values.length - 1 : k];
		if (!st || v === undefined) return `step ${k}`;
		if (st.unit === 'Hz') { const e = fmtEng(v, 'Hz', 4); return `${e.num} ${e.unit}`; }
		return `${Number(v.toPrecision(4))}${st.unit && st.unit !== '1' ? ` ${unitLabel(st.unit)}` : ''}`;
	};
	for (const it of enabledItems(g)) {
		const name = it.label ?? `${it.expr ?? it.table ?? it.id}`;
		const before = out.series.length;
		let point = '';
		const fail = (message: string) => out.errors.push({ id: it.id, message: run && isLetGo(run.solution) ? LET_GO : message });
		try {
			const own = of ? itemStudy(spec, g, it) : null, src = own === null ? { run: shown, sweep: shownSweep } : of!(own);
			run = src?.run as ResultsRun; sweep = src?.sweep ?? null;
			if (!src) { fail(notSolvedText(own!)); continue; }
			point = 'point' in src ? (src.point ?? '') : '';
			if (!run && !sweepGroupOf(spec, it, sweep)) { fail(src.why || (point ? NOT_IN_MEMORY : 'no solution on the current mesh')); continue; }
			if (run && isLetGo(run.solution) && (it.type === 'linegraph' || it.type === 'pointgraph')) { fail(LET_GO); continue; }
			if (it.type === 'farfield' || it.type === 'spacings') {
				// drawn from the solution itself, without the results adapter, which asks this for all other items
				const st = datasetStudy(spec, it.data ?? g.data);
				if (st !== null && !run.studies.includes(st)) { fail(notSolvedText(st)); continue; }
			}
			if (it.type === 'linegraph') {
				const ds = str(it.data ?? g.data);
				const picks = stepsOf(it) ?? [undefined], base = name;
				for (const step of picks) {
				const name = picks.length > 1 ? `${base}, ${stepName(step!)}` : base;
				let y = await rc.datasetValues(spec, ds, str(it.expr), run, { ...(step !== undefined ? { step } : {}), ...(it.unit ? { unit: it.unit } : {}) });
				if (y.error || !y.values) { fail(y.error ?? 'no values'); continue; }
				let x: Float64Array, xl: string, autoUnit = false;
				if (!it.x || it.x === 'arc') {
					autoUnit = typeof it.xunit !== 'string';
					const L = typeof it.xunit === 'string' ? lengthConv(it.xunit, run.mesh) : { unit: 'm', f: 1 };
					x = (y.s ?? new Float64Array(0)).map((v) => v * L.f);
					xl = autoUnit ? ARC : `${ARC} (${unitLabel(L.unit)})`;
				} else {
					const xv = await rc.datasetValues(spec, ds, str(it.x), run, { ...(step !== undefined ? { step } : {}), ...(typeof it.xunit === 'string' ? { unit: it.xunit } : {}) });
					if (xv.error || !xv.values) { fail(`x: ${xv.error ?? 'no values'}`); continue; }
					// a coordinate without a unit of its own is read in the length unit of the view, like the arc length
					const L = xv.unit === 'm' && typeof it.xunit !== 'string' ? lengthUnit(xv.values.reduce((m, v) => (Math.abs(v) > m ? Math.abs(v) : m), 0)) : null;
					x = L ? xv.values.map((v) => v * L.f) : xv.values;
					xl = `${it.x} (${L ? unitLabel(L.unit) : unitText(xv.unit)})`;
				}
				// the displacement of an eigenmode has no amplitude: normalized to its largest value on the line, as in the field view
				if (run.solution.steps?.kind === 'eigen' && y.siUnit === 'm') {
					let mx = 0;
					for (const v of y.values) if (Math.abs(v) > mx) mx = Math.abs(v);
					if (mx > 0) y = { ...y, values: y.values.map((v) => v / mx), unit: 'normalized' };
				}
				const br = withBreaks(x, y.values!, breaks(y.values!.length, y.pieces, y.chains));
				out.series.push({ name, x: br.x, y: br.y, tip: `${it.id}: ${it.expr} [${unitText(y.unit)}] on ${ds} (${y.type}${y.pieces ? ', element-crossing points: 3 per element piece, pieces drawn apart' : y.chains && y.chains.length > 1 ? `, ${y.chains.length} chains drawn apart` : ''}${y.continuous ? '' : '; discontinuous across elements'})${y.outside.length ? `; ${y.outside.length} points outside the mesh (not drawn)` : ''}` });
				if (autoUnit) arcs.push({ series: out.series.at(-1)!, x: br.x });
				yUnits.add(unitText(y.unit)); xLabels.add(xl);
				if (y.length !== undefined && y.covered !== undefined && y.covered < y.length * (1 - 1e-9)) out.notes.push(`${ds}: ${((100 * y.covered) / y.length).toFixed(1)} % of the line inside the mesh`);
				for (const n of y.notes ?? []) if (!out.notes.includes(`${ds}: ${n}`)) out.notes.push(`${ds}: ${n}`);
				if (picks.length > 1) stepped.add(out.series.at(-1)!);
				if (!out.datasets.includes(ds)) out.datasets.push(ds);
				}
			} else if (it.type === 'pointgraph') {
				const ds = str(it.data ?? g.data);
				const st = run.solution.steps;
				const all = st ? st.values.length : 1, sel = stepsOf(it)?.map((k) => (k === 'last' ? all - 1 : k)) ?? Array.from({ length: all }, (_, k) => k), n = sel.length;
				let pts: Float64Array[] | null = null, unit = '';
				const xs = new Float64Array(n);
				for (let k = 0; k < n; k++) {
					const v = await rc.datasetValues(spec, ds, str(it.expr), run, { step: sel[k]!, ...(it.unit ? { unit: it.unit } : {}) });
					if (v.error || !v.values) { fail(v.error ?? 'no values'); pts = null; break; }
					pts ??= Array.from({ length: v.values.length }, () => new Float64Array(n));
					v.values.forEach((val, j) => { pts![j]![k] = val; });
					if (!k) for (const n of v.notes ?? []) if (!out.notes.includes(`${ds}: ${n}`)) out.notes.push(`${ds}: ${n}`);
					xs[k] = v.stepValue ?? sel[k]!;
					unit = v.unit;
				}
				if (!pts) continue;
				pts.forEach((y, j) => out.series.push({ name: pts!.length > 1 ? `${name} #${j + 1}` : name, x: xs, y, markers: true, tip: `${it.id}: ${it.expr} [${unitText(unit)}] at point ${j + 1} of ${ds}` }));
				yUnits.add(unitText(unit)); xLabels.add(st ? `${st.kind} (${unitText(st.unit)})` : 'step');
			} else if (it.type === 'farfield') {
				if (out.pattern) { fail('one pattern per plot group'); continue; }
				const picks = stepsOf(it) ?? ['last'], step = picks[picks.length - 1]!, t = farFieldTable(run.solution, str(it.quantity), step);
				if (typeof t === 'string') { fail(t); continue; }
				if (picks.length > 1) out.notes.push(`pattern at ${stepName(step)}, the last of ${picks.length} steps`);
				out.pattern = { table: t, name: `${it.label ?? FAR_FIELD_NAMES[str(it.quantity)] ?? str(it.quantity)}, ${stepName(step)}`, unit: it.quantity === 'rcs' ? 'm^2' : '1', tip: `${it.id}: ${str(it.quantity)} at ${stepName(step)}, ${t.theta.length} x ${t.phi.length} directions` };
			} else if (it.type === 'spacings') {
				const st = run.solution.steps;
				if (st?.kind !== 'eigen') { fail('the statistics of spacings need the modes of an eigen study'); continue; }
				if (enabledItems(g).length > 1) { fail('a histogram of spacings stands alone in its plot group'); continue; }
				const width = typeof it.width === 'number' ? it.width : 0.25, { s } = levelSpacings(st.values, run.mesh.dim === 3 ? 3 : 2), h = density(s, width), n = Math.ceil((h.length * width) / 0.05), at = Float64Array.from({ length: n + 1 }, (_, i) => i * 0.05);
				const x = [0], y = [0];
				h.forEach((v, i) => { x.push(i * width, (i + 1) * width); y.push(v, v); });
				x.push(h.length * width); y.push(0);
				out.series.push({ name: it.label ?? `${st.values.length} modes`, x: Float64Array.from(x), y: Float64Array.from(y), tip: `${it.id}: spacings of ${st.values.length} neighbouring modes over their mean at that frequency, in bins of ${width}; area 1` },
					{ name: 'independent', x: at, y: at.map(independentLevels), dash: true, tip: 'exp(-s): levels placed independently of each other, as in simple shapes such as a rectangle' },
					{ name: 'random matrix', x: at, y: at.map(wignerLevels), dash: true, tip: '(pi/2) s exp(-pi s^2/4), the formula of Wigner: levels of large random symmetric matrices, which keep apart' });
				yUnits.add('per mean spacing'); xLabels.add('spacing over mean spacing');
			} else if (sweep && sweepGroupOf(spec, it, sweep)) {
				const group = sweepGroupOf(spec, it, sweep)!;
				const qs = sweepQuantities(sweep).filter((q) => q.kind === 'eval' && q.group === group && (!Array.isArray(it.columns) || it.columns.includes(q.name)));
				if (!qs.length) { fail('no sweep point evaluated yet'); continue; }
				if (it.as === 'map' || it.as === 'pattern') {
					const q = qs[0]!;
					if (qs.length > 1) { fail(`a ${it.as} shows one column: name it in columns (${qs.map((x) => x.name).join(', ')})`); continue; }
					if (out.map || out.pattern) { fail('one map or pattern per plot group'); continue; }
					const m = sweepMap({ ...sweep, points: quantityView(sweep.points, q) }, q.key);
					if (typeof m === 'string') { fail(m); continue; }
					if (it.as === 'pattern') { const t = angleTable({ ...m, unit: q.unit }); if (typeof t === 'string') fail(t); else out.pattern = { table: t, name: q.label ?? q.name, unit: q.unit, tip: `${it.id}: ${q.tip}; over ${sweep.studyId}` }; continue; }
					out.map = { map: { ...m, unit: q.unit }, name: q.label ?? q.name, tip: `${it.id}: ${q.tip}; over ${sweep.studyId}` };
					continue;
				}
				for (const q of qs) {
					const c = sweepSeries({ ...sweep, points: quantityView(sweep.points, q) }, q.key);
					for (const x of c.series) out.series.push({ name: x.name === q.key ? q.label ?? q.name : `${q.label ?? q.name}, ${x.name}`, x: Float64Array.from(x.x), y: Float64Array.from(x.y), markers: true, line: true, tip: `${it.id}: ${q.tip}; over ${sweep.studyId}` });
					yUnits.add(unitText(q.unit)); xLabels.add(c.xLabel);
				}
				const gone = qs.filter((q) => evalGaps(sweep!, q.key, group).includes(NOT_HELD));
				if (gone.length) fail(`${gone.map((q) => q.label ?? q.name).join(', ')}: ${NOT_HELD}`);
			} else if (sweepOfTable(spec, it)) {
				// a single run is one point of the sweep
				fail(notSolvedText(sweepOfTable(spec, it)!));
			} else if (it.type === 'global' || it.type === 'tablegraph') {
				const whole = it.type === 'global'
					? await rc.evaluate(spec, { data: str(it.data ?? g.data), kind: 'global', expr: str(it.expr), ...(it.unit ? { unit: it.unit } : {}) }, [run])
					: (src.tables?.get(str(it.table)) ?? await rc.table(spec, str(it.table), [run]));
				if (whole.errors.length) { fail(whole.errors.join('; ')); continue; }
				if (it.as === 'map' || it.as === 'pattern') { fail(`a ${it.as} needs the solved sweep: compute the parametric study of its table`); continue; }
				// the steps the plot names; a table keeps its own selection when the plot names none
				const only = it.steps ?? g.steps, keep = only === undefined ? null : new Set(plotSteps(only, run.solution)!.map((k) => (k === 'last' ? (run.solution.steps?.values.length ?? 1) - 1 : k)));
				const t = keep ? { ...whole, rows: whole.rows.filter((r) => keep.has(r.step)) } : whole;
				if (!t.rows.length) { fail('no value at the steps of this plot'); continue; }
				const xi = t.columns.findIndex((c) => c.kind === 'step');
				const ii = t.columns.findIndex((c) => c.kind === 'index');
				const cols = t.columns.map((c, k) => ({ c, k })).filter(({ c }) => c.kind === 'item' && (it.type === 'global' || !Array.isArray(it.columns) || it.columns.includes(c.item ?? '')));
				const xcol = xi >= 0 ? xi : ii;
				const xs = Float64Array.from(t.rows.map((r, k) => (xcol >= 0 && typeof r.cells[xcol] === 'number' ? (r.cells[xcol] as number) : k + 1)));
				for (const { c, k } of cols) {
					const ys = Float64Array.from(t.rows.map((r) => (typeof r.cells[k] === 'number' ? (r.cells[k] as number) : NaN)));
					const errs = t.rows.map((r) => r.errors[k]).filter(Boolean);
					if (errs.length === t.rows.length) { fail(`${c.name}: ${errs[0]}`); continue; }
					out.series.push({ name: it.type === 'global' ? name : c.label ?? c.name, x: xs, y: ys, markers: true, tip: `${it.id}: ${c.tip}` });
					yUnits.add(unitText(c.unit));
				}
				xLabels.add(xcol >= 0 ? `${t.columns[xcol]!.name}${t.columns[xcol]!.unit ? ` (${t.columns[xcol]!.unit})` : ''}` : 'row');
			} else fail(`${it.type}: not a 1D item`);
		} catch (e) { fail(e instanceof Error ? e.message : String(e)); }
		finally { if (point) for (const q of out.series.slice(before)) points.set(q, point); }
	}
	if (out.map && out.series.length) { out.series = []; out.errors.push({ id: g.id, message: 'the lines of this group are not drawn: a map stands alone in its plot group' }); }
	// a curve drawn over another (e.g. a closed form over the FE values) is dashed, so both stay visible where they agree
	out.series.forEach((s, k) => { if (k % 2 === 1 && !s.markers && !stepped.has(s)) s.dash = true; });
	if (arcs.length) {
		const L = lengthUnit(arcs.reduce((m, a) => a.x.reduce((q, v) => (v > q ? v : q), m), 0));
		for (const a of arcs) a.series.x = a.x.map((v) => v * L.f);
		const labels = [...xLabels].map((l) => (l === ARC ? `${ARC} (${unitLabel(L.unit)})` : l));
		xLabels.clear();
		for (const l of labels) xLabels.add(l);
	}
	// frequencies in kHz, MHz, GHz ... by the largest one
	const hertz = [...xLabels];
	if (hertz.length && hertz.every((l) => l.endsWith(' (Hz)'))) {
		const [f, unit] = hertzOf('Hz', out.series.reduce((m, q) => Array.from(q.x).reduce((n, v) => (Math.abs(v) > n ? Math.abs(v) : n), m), 0));
		if (f !== 1) {
			for (const q of out.series) q.x = Float64Array.from(q.x, (v) => v / f);
			xLabels.clear();
			for (const l of hertz) xLabels.add(l.replace(/Hz\)$/, `${unit})`));
		}
	}
	const full = out.series.map((x) => x.name);
	// numbers without a unit whose names all end in the same words in brackets, such as "(% of the input)": those name the axis
	const said = new Set(full.map((n) => /\([^()]+\)$/.exec(n)?.[0] ?? ''));
	legendNames(full).forEach((n, k) => { const x = out.series[k]!; if (n === full[k]) return; x.name = n; if (!x.tip?.includes(full[k]!)) x.tip = `${full[k]}${x.tip ? `\n${x.tip}` : ''}`; });
	out.xLabel = [...xLabels].join(' | ') || 'x';
	out.yLabel = yUnits.has('1') && yUnits.size === 1 && full.length > 1 && said.size === 1 && !said.has('') ? [...said][0]! : yUnits.size === 1 ? `${[...new Set(out.series.map((s) => s.name))].length === 1 ? `${out.series[0]!.name} ` : ''}(${[...yUnits][0]})` : [...yUnits].map((u) => `(${u})`).join(' | ');
	for (const [q, at] of points) q.name = `${q.name} (${at})`;
	out.ms = performance.now() - t0;
	return out;
}

// ---------------------------------------------------------------------------------------------------- 2D overlays

export interface Marker2D { x: number; y: number; label: string; tip: string; kind?: 'probe' }
export interface Overlay2D {
	markers: Marker2D[];
	/** boundary segments (x0 y0 x1 y1, m) binned by colour */
	lines: Array<{ segs: Float64Array; color: string }>;
	lineRange: { min: number; max: number; unit: string; expr: string } | null;
	/** arrows: x y vx vy per arrow (m; v already scaled to a world length) */
	arrows: Float64Array | null;
	/** mesh node of each arrow (a deformed view moves the arrow with its node) */
	/** length of the longest arrow (m) */
	arrowMax: number;
	arrowNodes: Int32Array | null;
	arrowNote: string;
	errors: Array<{ id: string; message: string }>;
}

/** Whole-mesh domain ids (max / min of a plot item reduce over the full dataset). */
const allDomains = (mesh: Mesh) => mesh.entities.domains.map((d) => d.id);

/** The group with the stored name of a field where an item names a wave or a part of one (`solid.sxx` is `solid.sxx_re`), for the drawing. The plot's own text stays in `said`. */
export function storedGroup(g: PlotGroup, fields: readonly FieldData[], step?: number): PlotGroup {
	let other = false;
	const items = g.items.map((it) => {
		const expr = typeof it.expr === 'string' ? storedName(it.expr, fields, step) : it.expr;
		if (expr === it.expr) return it;
		other = true;
		return { ...it, expr, said: it.expr } as PlotItem;
	});
	return other ? { ...g, items } : g;
}
/** The expression as the plot has it. */
export const said = (it: PlotItem | null | undefined): string => str((it as { said?: unknown } | null | undefined)?.said ?? it?.expr);

/** Max / min markers and point markers of a plot2d group (async; the post worker evaluates). */
export async function overlay2d(rc: ResultsClient, spec: unknown, g: PlotGroup, run: ResultsRun, cmap: (t: number) => string, lu: { unit: string; f: number }, o: { step?: number | 'last'; eigen?: boolean } = {}): Promise<Overlay2D> {
	// one step for every item (the step the colour field shows); eigenmodes have no absolute amplitude: no numbers
	const so = o.step !== undefined ? { step: o.step } : {};
	const out: Overlay2D = { markers: [], lines: [], lineRange: null, arrows: null, arrowMax: 0, arrowNodes: null, arrowNote: '', errors: [] };
	const fmt = (v: number) => (Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(2) : String(Number(v.toPrecision(4))));
	for (const it of enabledItems(g)) {
		const fail = (message: string) => out.errors.push({ id: it.id, message });
		try {
			if (it.type === 'maxmin') {
				const show = str(it.show) || 'both';
				for (const kind of show === 'both' ? (['max', 'min'] as const) : ([show as 'max' | 'min'])) {
					const ask = (expr: string) => rc.evaluate(spec, { data: str(it.data ?? g.data), kind, expr, ...(it.unit ? { unit: it.unit } : {}), over: allDomains(run.mesh), method: (it.method as 'nodal') ?? 'nodal', ...(o.step !== undefined ? { steps: o.step } : {}) }, [run]);
					let t = await ask(str(it.expr));
					// the picture shows the real part of a wave, and so do its marks
					if ((t.errors[0] ?? t.rows.at(-1)?.errors.find(Boolean) ?? '').includes('is complex')) t = await ask(`real(${str(it.expr)})`);
					const k = t.columns.findIndex((c) => c.kind === 'item');
					const row = t.rows.at(-1);
					const v = row?.cells[k], m = row?.meta[k];
					if (t.errors.length || typeof v !== 'number' || !m?.at) { fail(t.errors[0] ?? row?.errors[k] ?? `${kind}: no value`); continue; }
					const u = t.columns[k]!.unit;
					out.markers.push({ x: m.at[0]!, y: m.at[1]!, label: o.eigen ? `${kind} ${said(it)}` : `${kind} ${fmt(v)}${u ? ` ${u}` : ''}`, tip: o.eigen ? `${it.id}: ${kind} of ${said(it)} at (${fmt(m.at[0]! * lu.f)}, ${fmt(m.at[1]! * lu.f)}) ${lu.unit}; method ${m.method ?? it.method}; eigenmode: the amplitude is arbitrary, no value shown` : `${it.id}: ${kind} of ${said(it)} = ${v} ${u} at (${fmt(m.at[0]! * lu.f)}, ${fmt(m.at[1]! * lu.f)}) ${lu.unit}; method ${m.method ?? it.method}${m.n ? `, ${m.n} points` : ''}` });
				}
			} else if (it.type === 'point') {
				const ds = str(it.data);
				const v = await rc.datasetValues(spec, ds, typeof it.expr === 'string' && !o.eigen ? it.expr : null, run, { ...so, ...(it.unit ? { unit: it.unit } : {}) });
				if (v.error) { fail(v.error); continue; }
				for (let i = 0; i < v.points.length / v.dim; i++) {
					const x = v.points[v.dim * i]!, y = v.points[v.dim * i + 1]!, val = v.values?.[i];
					out.markers.push({ x, y, kind: 'probe', label: val !== undefined ? (Number.isFinite(val) ? `${fmt(val)}${v.unit ? ` ${v.unit}` : ''}` : 'N/A') : `${ds}`, tip: `${it.id}: ${ds} point ${i + 1} at (${fmt(x * lu.f)}, ${fmt(y * lu.f)}) ${lu.unit}${val !== undefined ? `; ${said(it)} = ${Number.isFinite(val) ? `${val} ${v.unit}` : 'N/A (outside the mesh)'}` : ''}` });
				}
			} else if (it.type === 'line') {
				const nv = await rc.nodalValues(spec, str(it.expr), run, { ...so, ...(it.unit ? { unit: it.unit } : {}), ...(g.data ? { dataset: str(g.data) } : {}) });
				if (nv.error || !nv.values) { fail(nv.error ?? 'no values'); continue; }
				const m = run.mesh, f = m.facets, npf = f.type === 'line3' ? 3 : 2, N = m.nodes, V = nv.values;
				const sel = Array.isArray(it.select) && it.select.length ? new Set(it.select as string[]) : null;
				const bOk = m.entities.boundaries.map((b) => !sel || sel.has(b.id) || !!b.parent?.some((p) => sel.has(p)) || [...sel].some((s) => b.id.startsWith(`${s}#`)));
				let lo = Infinity, hi = -Infinity;
				const segs: Array<[number, number, number, number, number]> = [];
				for (let i = 0; i < f.conn.length / npf; i++) {
					if (!bOk[f.boundary[i]!]) continue;
					const ids = npf === 3 ? [f.conn[3 * i]!, f.conn[3 * i + 2]!, f.conn[3 * i + 1]!] : [f.conn[2 * i]!, f.conn[2 * i + 1]!];
					for (let k = 0; k + 1 < ids.length; k++) {
						const a = ids[k]!, b = ids[k + 1]!, v = 0.5 * (V[a]! + V[b]!);
						if (!Number.isFinite(v)) continue;
						lo = Math.min(lo, v); hi = Math.max(hi, v);
						segs.push([N[2 * a]!, N[2 * a + 1]!, N[2 * b]!, N[2 * b + 1]!, v]);
					}
				}
				const NB = 32, bins: number[][] = Array.from({ length: NB }, () => []);
				for (const [x0, y0, x1, y1, v] of segs) { const t = hi > lo ? (v - lo) / (hi - lo) : 0.5; bins[Math.min(NB - 1, Math.floor(t * NB))]!.push(x0, y0, x1, y1); }
				out.lines = bins.map((b, k) => ({ segs: Float64Array.from(b), color: cmap((k + 0.5) / NB) })).filter((b) => b.segs.length);
				out.lineRange = { min: lo, max: hi, unit: nv.unit, expr: said(it) };
			} else if (it.type === 'arrow') {
				const m = run.mesh;
				const comps = m.axisym ? ['r', 'z'] : ['x', 'y'];
				const [vx, vy] = await Promise.all(comps.map((c) => rc.nodalValues(spec, `${str(it.expr)}.${c}`, run, { ...so, ...(g.data ? { dataset: str(g.data) } : {}) })));
				if (vx!.error || vy!.error || !vx!.values || !vy!.values) { fail(vx!.error ?? vy!.error ?? 'no values (arrow expressions name a vector field)'); continue; }
				// one arrow per cell of a 24 x 24 grid over the bounding box: the mesh node nearest the cell centre
				const N = m.nodes, n = N.length / 2, G = 24;
				let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
				for (let i = 0; i < n; i++) { x0 = Math.min(x0, N[2 * i]!); x1 = Math.max(x1, N[2 * i]!); y0 = Math.min(y0, N[2 * i + 1]!); y1 = Math.max(y1, N[2 * i + 1]!); }
				const h = Math.max(x1 - x0, y1 - y0) / G, nx = Math.max(1, Math.ceil((x1 - x0) / h)), ny = Math.max(1, Math.ceil((y1 - y0) / h));
				const best = new Int32Array(nx * ny).fill(-1), bd = new Float64Array(nx * ny).fill(Infinity);
				for (let i = 0; i < n; i++) {
					const gx = Math.min(nx - 1, Math.floor((N[2 * i]! - x0) / h)), gy = Math.min(ny - 1, Math.floor((N[2 * i + 1]! - y0) / h));
					const d = (N[2 * i]! - (x0 + (gx + 0.5) * h)) ** 2 + (N[2 * i + 1]! - (y0 + (gy + 0.5) * h)) ** 2;
					if (d < bd[gy * nx + gx]!) { bd[gy * nx + gx] = d; best[gy * nx + gx] = i; }
				}
				let vmax = 0;
				for (const i of best) if (i >= 0) vmax = Math.max(vmax, Math.hypot(vx!.values[i]!, vy!.values[i]!));
				const sc = vmax > 0 ? (0.8 * h) / vmax : 0, A: number[] = [], nodes: number[] = [];
				for (const i of best) if (i >= 0 && Number.isFinite(vx!.values[i]!) && Number.isFinite(vy!.values[i]!)) { A.push(N[2 * i]!, N[2 * i + 1]!, sc * vx!.values[i]!, sc * vy!.values[i]!); nodes.push(i); }
				out.arrows = Float64Array.from(A);
				out.arrowMax = 0.8 * h;
				out.arrowNodes = Int32Array.from(nodes);
				out.arrowNote = `${it.id}: arrows of ${said(it)} at the mesh node nearest each cell of a ${nx} x ${ny} grid; length proportional to |v|, longest = 0.8 cell (max |v| = ${fmt(vmax)} ${vx!.siUnit})`;
			}
		} catch (e) { fail(e instanceof Error ? e.message : String(e)); }
	}
	return out;
}

/** A field reference `<physics>.<field>[.<comp>]` of an expression: the field name and component index (-1: scalar). */
export function fieldRef(expr: string | undefined, fields: ReadonlyArray<{ name: string; components: number; physics?: string }>, physics: string[], axisym: boolean): { name: string; comp: number; physics?: string } | null {
	const m = /^([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)(?:\.(x|y|z|r|phi))?$/.exec((expr ?? '').trim());
	if (!m || !physics.includes(m[1]!)) return null;
	// merged multiphysics solutions (C11): a field tagged with another physics is not this one
	const f = fields.find((x) => x.name === m[2] && (x.physics === undefined || x.physics === m[1]));
	if (!f) return null;
	const ph = f.physics !== undefined ? { physics: f.physics } : {};
	if (!m[3]) return f.components === 1 ? { name: f.name, comp: -1, ...ph } : null;
	const names = axisym ? (f.components === 3 ? ['r', 'phi', 'z'] : ['r', 'z']) : ['x', 'y', 'z'];
	const c = names.indexOf(m[3]);
	return c >= 0 && c < f.components ? { name: f.name, comp: c, ...ph } : null;
}

/** What a 2D or 3D group draws for its base expression: a field of the shown solution (`ref`), nothing because the group
 *  reads a study that is not the solved one (`other`: a field of the same name there is not the field of this group), or,
 *  with neither, an expression for the results adapter. */
export function baseField(data: unknown, g: PlotGroup | null, expr: string | undefined, sol: { fields: ReadonlyArray<{ name: string; components: number; physics?: string }> } | null, solved: Solved, physics: string[], axisym: boolean): { ref: ReturnType<typeof fieldRef>; other: string | null } {
	const other = g && sol ? unsolvedStudy(data, g.data, solved) : null;
	return { ref: g && sol && !other ? fieldRef(expr, sol.fields, physics, axisym) : null, other };
}

/** The plot item that names the field and step the quick view opens on, of `items` whose field the solution has: the first
 *  of a plot of the solved study; else the first of all, which names the quantity only, since its step counts in another study. */
export function openingItem<T extends { group: string; expr: string; step?: number | 'last'; steps?: unknown }>(data: unknown, items: T[], solved: Solved): T | null {
	const own = items.find((r) => !unsolvedStudy(data, plotGroup(data, r.group)?.data, solved));
	return own ?? (items[0] ? { ...items[0], step: undefined, steps: undefined } : null);
}
