// SPDX-License-Identifier: GPL-3.0-or-later
// "Keep as plot and table": the first plots and the table of a solved study in one operation (DevLog-099). The shown
// picture becomes a plot group, every other solved physics gets the plot that the start page gives it, and the scalars of
// the solution go into an evaluation group with a table, beside the largest and smallest value of the shown quantity.
// Names come from the solution in hand. What the evaluator refuses is found by `refused` and left out before the patch
// is applied. What the model has already is not made again.
import { applyPatch, units, type ResultSection } from '@amp/spec';
import type { JsonPatchOp, Solution } from '@amp/spec/types';
import { resolveEntityIds } from '@amp/geom';
import { givenScalar, storedName } from '@amp/post/pairs';
import { physicsInfo } from '../icons/map.ts';
import { rowOfMode } from '../state/modes.ts';
import { datasetStudy } from '../state/study-results.ts';
import { RECIPES } from '../state/setup-recipes.ts';
import { shapeFor } from '../state/setup-shapes.ts';
import { physicsOf } from './chains.ts';
import { AXIS, idsOf } from './expression-names.ts';
import { allIds, appendPatch, componentExpr, freshId, isWave, quickViewPatch, type PlotCtx, type QuickView } from './plot-ops.ts';
import { runStudies, type ResultsClient, type ResultsRun } from './api.ts';

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x: unknown): O[] => (Array.isArray(x) ? (x.filter(isObj) as O[]) : []);
const str = (x: unknown): string => (typeof x === 'string' ? x : '');
const list = (data: unknown, sec: ResultSection): O[] => arr(isObj(data) && isObj(data.results) ? data.results[sec] : undefined);

/** the type of the entry, for the tree operation and the agent */
export const FIRST_RESULTS = 'plot-and-table';
export const NOT_COMPUTED = 'not computed', THERE = 'the plots and numbers of this study are in the model already';

export interface FirstResults {
	ok: true; patch: JsonPatchOp[]; id: string; pointer: string; note?: string;
	/** the model with the entries, and the entries to evaluate before they are kept: `key` names one for `drop` */
	data: unknown;
	checks: Array<{ key: string; group: string; item: string } | { key: string; dataset: string; expr: string; unit?: string; step?: number }>;
}
export type FirstAnswer = FirstResults | { ok: false; reason: string };

export interface FirstCtx extends PlotCtx {
	/** plain words of a result name (packages/physics, result-words.ts), for the label of the shown picture */
	word?: ((types: readonly string[], name: string, ids?: ReadonlySet<string>) => { text: string } | null) | null;
	/** the single values at every solved point of a sweep */
	points?: ReadonlyArray<Solution['scalars']>;
}

/** the largest numbers of scalars taken into a table, in the order of the solver; bands by their two edges */
const PER_PHYSICS = 6, BANDS = 6, MOST = 12;
/** what was given or describes the mesh and the ports; the parts of a complex value whose size is listed */
const ASIDE = /^(freq|cellsPerDepth|beta|k[xyz]|S\w*_dB)(_\d+)*$/;
const PART = /_(re|im|phase|dB)$/;
/** the modes of a port come last */
const rank = (name: string): number => (/^neff(_\d+)+$/.test(name) ? 1 : 0);
/** a value of a pair of modes: the coupling rate; its parts and other forms are left out */
const PAIR = /_\d+_\d+$/, RATE = /^g0_(\d+)_(\d+)$/;
/** sizes that hang on the amplitude of a mode, which is only normalised */
const SCALED = /^((powerW|V|V_\w+)_\d+|\w+_(max|min))$/;
/** curves of a line plot, all in one unit */
const CURVES = 4;
const NAME = /^[A-Za-z_]\w*(\.[A-Za-z_]\w*)?$/;

const PREFIX: ReadonlyArray<[number, string]> = [[1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'u'], [1e-9, 'n'], [1e-12, 'p'], [1e-15, 'f']];
/** the unit of the solver with the prefix that gives a number from 1 to 1000; lengths stop at the metre */
export function readable(unit: string, v: number): string {
	if (!['m', 'Pa', 'V', 'A', 'W', 'Hz', 'F', 'H', 'N', 'J', 'S', 'ohm'].includes(unit) || !(v > 0)) return unit;
	const p = PREFIX.find(([f]) => v >= f && (f <= 1 || unit !== 'm') && (f >= 1 || unit !== 'Hz'))?.[1] ?? '';
	try { units.parseUnit(p + unit); return p + unit; } catch { return unit; }
}

interface Scalar { expr: string; name: string; unit: string; physics: string; /** it has a value of its own at every step */ stepped: boolean; /** and is more than the step itself or a constant */ varies: boolean; /** of a mode: its number from 1, the name with it, and the name that the word list knows */ mode?: number; id?: string; say?: string }
/** The single values of the solution (of an eigenvalue study those of every mode, numbered as in the table of modes; `bands`: of the path of a band structure): one name for those with a value per step, and not the copies without the name of a physics. */
function scalarsOf(sol: Solution, physics: readonly string[], bands: boolean): Scalar[] {
	const all = sol.scalars ?? {}, st = sol.steps, n = st?.values.length ?? 1, out: Scalar[] = [], seen = new Set<string>();
	const perStep = n > 1 && (st!.kind === 'freq' || (st!.kind === 'param' && st!.unit !== '1')), eigen = st?.kind === 'eigen', stepOf = rowOfMode(sol);
	/** the fields of this physics are those of the modes */
	const swings = (p: string | undefined) => eigen && sol.fields.some((f) => f.step !== undefined && (p === undefined || f.physics === undefined || f.physics === p));
	const tagged = (k: string) => physics.find((p) => k.startsWith(`${p}.`));
	for (const [k, v] of Object.entries(all)) {
		if (!Number.isFinite(v.value) || !NAME.test(k)) continue;
		const own = tagged(k);
		if (!own && physics.some((p) => Object.hasOwn(all, `${p}.${k}`))) continue;
		const m = /^(.*\D)_(\d+)$/.exec(k), base = m?.[1] ?? '', per = perStep && !!m && Array.from({ length: n }, (_, i) => `${base}_${i}`).every((x) => Number.isFinite(all[x]?.value));
		const key = per ? base : k, name = own ? key.slice(own.length + 1) : key, tail = per ? '_0' : '';
		if (seen.has(key) || ASIDE.test(name) || (PART.test(key) && Object.hasOwn(all, `${key.replace(PART, '_abs')}${tail}`))) continue;
		let as: Pick<Scalar, 'mode' | 'id' | 'say'> = {};
		if (swings(own)) {
			const [, what = '', of] = /^(.+)_(\d+)$/.exec(name) ?? [], pair = RATE.exec(name);
			if (bands ? !/^f(min|max)_\d+$/.test(name) || Number(of) >= BANDS : SCALED.test(name) || (PAIR.test(name) && !pair) || Object.hasOwn(all, `${k}_0`)) continue;
			if (!bands && pair) {
				// light and motion number their modes apart, the table of modes counts them in one list
				const moves = physics.find((p) => Object.hasOwn(all, `${p}.meff_0`)), light = physics.find((p) => p !== moves && Object.hasOwn(all, `${p}.f_0`));
				const a = light ? stepOf(`${light}.f`, Number(pair[1])) : null, b = moves ? stepOf(`${moves}.f`, Number(pair[2])) : null;
				if (a === null || b === null || a >= n || b >= n) continue;
				as = { id: `g0_mode${a + 1}_mode${b + 1}`, say: `g0_${a}_${b}` };
			}
			else if (!bands && of) {
				const at = stepOf(k.slice(0, -of.length - 1), Number(of));
				if (at === null || at >= n) continue;
				as = { mode: at + 1, id: `mode${at + 1}_${what}`, say: `${what}_${at}` };
			}
		}
		seen.add(key);
		const y = per ? Array.from({ length: n }, (_, i) => all[`${base}_${i}`]!.value) : [v.value];
		const expr = own || physics.length !== 1 ? key : `${physics[0]}.${key}`;
		out.push({
			expr, name, unit: v.unit === '1' ? '' : readable(v.unit, Math.max(...y.map(Math.abs))), physics: own ?? (physics.length === 1 ? physics[0]! : ''),
			stepped: per, varies: per && y.some((x) => x !== y[0]) && !y.every((x, i) => x === st!.values[i]), ...as,
		});
	}
	const count = new Map<string, number>();
	const edge = (s: Scalar) => 2 * Number(/\d+$/.exec(s.name)?.[0] ?? 0) + (s.name.startsWith('fmax') ? 1 : 0);
	if (eigen && !bands) {
		// one unit for a quantity of all modes, also for a body that moves freely at 0 Hz
		const same = (s: Scalar) => out.filter((x) => x.mode && x.physics === s.physics && x.name.replace(/\d+$/, '') === s.name.replace(/\d+$/, ''));
		const size = (s: Scalar) => Math.abs((all[s.expr] ?? all[s.name])!.value), solver = (s: Scalar) => (all[s.expr] ?? all[s.name])!.unit;
		for (const s of out) if (s.mode && s.unit) s.unit = readable(solver(s), Math.max(...same(s).map(size)));
		// the frequency or index of all modes, then the other values mode by mode, then what belongs to no single mode
		const first = (s: Scalar) => /^(f|neff|E_re)_\d+$/.test(s.name), place = (s: Scalar) => (!s.mode ? 2 : first(s) ? 0 : 1);
		return out.sort((a, b) => place(a) - place(b) || (a.mode ?? 0) - (b.mode ?? 0));
	}
	out.sort((a, b) => (bands && swings(a.physics || undefined) && swings(b.physics || undefined) ? edge(a) - edge(b) : rank(a.name) - rank(b.name)));
	return out.filter((s) => { const c = (count.get(s.physics) ?? 0) + 1; count.set(s.physics, c); return bands || c <= PER_PHYSICS; }).slice(0, MOST);
}

/** steps with values of the fields of a physics; null: one value for all steps */
function stepsOf(sol: Solution, physics: string): number[] | null {
	const f = sol.fields.filter((x) => x.physics === undefined || x.physics === physics), s = [...new Set(f.flatMap((x) => (x.step === undefined ? [] : [x.step])))].sort((a, b) => a - b);
	return s.length ? s : null;
}

/**
 * The patch for the solved study of `ctx`. `quick`: the shown picture (null: a saved plot or none is shown, the plot of
 * the start page stands for it). `drop`: keys of entries that gave no value.
 */
export function firstResults(ctx: FirstCtx, quick: QuickView | null, drop: ReadonlySet<string> = new Set()): FirstAnswer {
	const sol = ctx.sol, mesh = ctx.mesh, study = runStudies(ctx.data, ctx.study)[0];
	if (!sol || !mesh || !study || !isObj(ctx.data)) return { ok: false, reason: NOT_COMPUTED };
	let data: unknown = ctx.data;
	const patch: JsonPatchOp[] = [], checks: FirstResults['checks'] = [], used = allIds(data);
	const put = (p: JsonPatchOp[]) => { patch.push(...p); data = applyPatch(data, p).doc; };
	const physics = physicsOf(data, study), ids = physics.map((p) => str(p.id)), all = arr((data as O).studies), me = all.find((s) => s.id === study)!;
	const sweep = me.type === 'parametric', inner = sweep ? all.find((s) => s.id === (isObj(me.settings) ? me.settings.study : '')) ?? me : me;
	const shown = quick?.physics || ids[0] || '', own = (sec: 'plots' | 'evaluations') => list(ctx.data, sec).filter((g) => g.enabled !== false && datasetStudy(ctx.data, g.data) === study).flatMap((g) => arr(g.items));
	const plotted = new Set(own('plots').filter((i) => i.type === 'surface' || i.type === 'volume').map((i) => i.expr)), said = new Set(own('evaluations').map((i) => `${str(i.type)} ${str(i.expr)}`));

	// the values of a sweep stand on the sweep, not on the study it repeats
	let ds = str(list(data, 'datasets').find((d) => d.type === 'solution' && d.data === study && d.enabled !== false && d.steps === undefined)?.id);
	const fresh = !ds;
	if (fresh) { ds = freshId(used, 'sol'); put(appendPatch(data, 'datasets', { id: ds, type: 'solution', data: study })); }

	// ---- pictures: the shown one first, then one of each other solved physics
	const g = (data as { geometry?: O }).geometry ?? {}, space = Number(g.dim) === 3 ? '3d' as const : g.axisym === true ? '2d-axisym' as const : '2d' as const;
	const couplings = arr((data as O).couplings).filter((c) => ids.includes(str(c.from)) && ids.includes(str(c.to))).map((c) => str(c.type));
	const held = (name: string, p: string) => sol.fields.some((f) => (f.name === name || f.name === `${name}_re`) && (f.physics === undefined || f.physics === p));
	const stepFor = (p: string): { steps?: number } => { const s = stepsOf(sol, p); return !s || !sol.steps || sol.steps.values.length < 2 ? {} : { steps: quick && s.includes(quick.step) ? quick.step : sol.steps.kind === 'eigen' ? s[0]! : s.at(-1)! }; };
	const recipeOf = (p: O): { label: string; items: O[] } | null => {
		const r = RECIPES[str(p.type)]?.({ space, shape: shapeFor(space, couplings), physics: physics.map((x) => str(x.type)), couplings, study: str(inner.type) }), plot = typeof r === 'string' ? undefined : r?.plots.find((x) => !x.line);
		return plot ? { label: plot.label, items: plot.items.map((it) => ({ ...it, expr: str(it.expr).replaceAll('$', str(p.id)) })) } : null;
	};
	/** the field in plain words: "Magnetic vector potential along z" */
	const called = (p: O, field: string, axis = ''): string => {
		const text = ctx.word?.([str(p.type), ...couplings], field, idsOf(ctx.data))?.text;
		return text ? `${text[0]!.toUpperCase()}${text.slice(1)}${AXIS[axis] ? ` ${AXIS[axis]}` : ''}` : physicsInfo(str(p.type)).full;
	};
	const bent = (items: readonly O[], p: string) => items.filter((it) => it.type === 'deformation' && held(str(it.expr).split('.').at(-1)!, p)).map((it) => ({ ...it, id: freshId(used, 'dfm') }));
	/** the first field of a physics, when the plot of the start page has no values here */
	const plain = (p: O): { label: string; items: O[] } | null => {
		const f = sol.fields.find((x) => (x.physics === undefined ? ids.length === 1 : x.physics === p.id) && ['H1P1', 'H1P2', 'DG0'].includes(x.space));
		return f ? { label: called(p, f.name), items: [{ type: 'surface', expr: componentExpr(str(p.id), f.name, -1, f.components, space === '2d-axisym', sol.fields) }] } : null;
	};
	let first = '', main: { expr: string; unit?: string; physics: string } | null = null;
	for (const id of [shown, ...ids.filter((x) => x !== shown)]) {
		const p = physics.find((x) => x.id === id);
		if (!p) continue;
		const recipe = recipeOf(p), before = list(data, 'plots').length;
		let expr = '', unit: unknown, step: number | undefined, key = '';
		if (quick && id === shown) {
			const q = quickViewPatch({ ...ctx, data, study }, quick, ds), made = q && (q.patch.at(-1) as { value: unknown }).value, node = q && (Array.isArray(made) ? made[0] : made) as O;
			if (!node) continue;
			const surf = arr(node.items)[0]!;
			expr = str(surf.expr); unit = surf.unit; key = `picture ${id}`; step = typeof node.steps === 'number' ? node.steps : undefined;
			main = { expr, ...(unit ? { unit: str(unit) } : {}), physics: id };
			if (drop.has(key) || plotted.has(expr)) continue;
			for (const x of [q.id, ...arr(node.items).map((i) => str(i.id))]) used.add(x);
			const same = recipe?.items.some((i) => i.type === 'surface' && i.expr === expr);
			put(appendPatch(data, 'plots', { id: node.id, type: node.type, label: same ? recipe!.label : called(p, quick.field, quick.comp >= 0 && quick.components > 1 ? expr.replace(')', '').split('.').at(-1) : ''), data: ds, ...(step !== undefined ? { steps: step } : {}), items: [...arr(node.items), ...(quick.deformed && recipe ? bent(recipe.items, id) : [])] }));
		} else {
			const choice = [recipe, plain(p)].find((r, i) => r && !drop.has(`${i ? 'field' : 'recipe'} ${id}`));
			if (!choice) continue;
			const surf = choice.items.find((i) => i.type === 'surface')!;
			expr = str(surf.expr); unit = surf.unit; key = `${choice === recipe ? 'recipe' : 'field'} ${id}`;
			if (id === shown) main = { expr, ...(unit && unit !== '1' ? { unit: str(unit) } : {}), physics: id };
			if (plotted.has(expr)) continue;
			const at = stepFor(id);
			step = at.steps;
			put(appendPatch(data, 'plots', { id: freshId(used, space === '3d' ? 'pg3d' : 'pg2d'), type: space === '3d' ? 'plot3d' : 'plot2d', label: choice.label, data: ds, ...at, items: [{ id: freshId(used, 'surf'), ...surf }, ...bent(choice.items, id)] }));
		}
		first ||= `/results/plots/${before}`;
		checks.push({ key, dataset: ds, expr, ...(unit ? { unit: str(unit) } : {}), ...(step !== undefined ? { step } : {}) });
	}

	// ---- numbers
	const steps = sol.steps, n = steps?.values.length ?? 1, many = n > 1 && steps!.kind !== 'eigen' && !sweep, at = main ? stepsOf(sol, main.physics) : null;
	const bands = inner.type === 'bands', eigen = steps?.kind === 'eigen', now = main ? stepFor(main.physics) : {};
	const item = (type: string, name: string, expr: string, unit: string | undefined, more: O = {}): O | null => {
		const key = `${type} ${expr}`;
		if (drop.has(key) || said.has(key)) return null;
		const id = NAME.test(name) && !used.has(name) ? name : freshId(used, `${name}_`);
		used.add(id);
		return { id, type, expr, ...(unit ? { unit } : {}), ...more };
	};
	const name = !main ? '' : (quick && main.physics === shown ? quick.field + (quick.comp >= 0 && quick.components > 1 ? main.expr.slice(main.expr.lastIndexOf('.')).replace('.', '_').replace(')', '') : '') : /\.([A-Za-z]\w*)/.exec(storedName(main.expr, sol.fields))?.[1] ?? 'value').replace(/^.*\./, '');
	// the largest value of the shown quantity is asked for with its place and in the unit of the picture: the solver's own is the same number
	// the picture shows the real part of a wave, and its extremes are of that part
	const sized = main && isWave(ctx, main.expr) ? `real(${main.expr})` : (main?.expr ?? '');
	const twins = new Set(main ? ['max', 'min'].filter((t) => !drop.has(`${t} ${sized}`)).map((t) => `${main!.physics}.${name}_${t}`) : []);
	/** "Frequency of mode 2": the name of the column says it in short */
	const labelOf = (s: Scalar): O => {
		const text = s.say && ctx.word?.([str(physics.find((p) => p.id === s.physics)?.type), ...couplings], s.say, idsOf(ctx.data))?.text;
		return text ? { label: `${text[0]!.toUpperCase()}${text.slice(1)}` } : {};
	};
	const values = scalarsOf(sol, ids, bands).filter((s) => !twins.has(s.expr)).map((s) => ({ s, it: item('global', s.id ?? s.name, givenScalar(sol.scalars, s.expr), s.unit, labelOf(s)) })).filter((x): x is { s: Scalar; it: O } => !!x.it);
	const extremes: O[] = [];
	// the field of a mode has no size of its own
	if (main && !(sweep && steps && !at) && !(eigen && at)) {
		const p = physics.find((x) => x.id === main.physics), sel = (Array.isArray(p?.select) ? p.select.map(String) : []).filter((x) => x.startsWith('dom:')), whole = mesh.entities.domains.map((d) => d.id);
		// waves fade in an absorbing layer: what it holds is no result
		const layer = arr(p?.bcs).filter((b) => b.type === 'pml' && b.enabled !== false).flatMap((b) => (Array.isArray(b.select) ? b.select.map(String) : [])), idx = (x: string[]) => resolveEntityIds(mesh.entities, 'domains', x).indices;
		const off = new Set(layer.length ? idx(layer) : []), over = !sel.length ? whole : off.size ? [...idx(sel)].filter((i) => !off.has(i)).map((i) => whole[i]!) : sel;
		for (const type of ['max', 'min']) {
			const it = over.length ? item(type, `${name}_${type}`, sized, main.unit, { over, method: 'nodal' }) : null;
			if (it) extremes.push(it);
		}
	}
	let group = '';
	const table = (items: O[], label: string, one: boolean): string => {
		if (!items.length) return '';
		const ev = freshId(used, 'ev'), tbl = freshId(used, 'tbl'), pick = eigen ? {} : one && n > 1 && now.steps !== undefined ? { steps: now.steps } : one && n > 1 && items.some((i) => i.type !== 'global') ? { steps: 'last' } : {};
		group ||= `/results/evaluations/${list(data, 'evaluations').length}`;
		put(appendPatch(data, 'evaluations', { id: ev, label, data: ds, ...pick, items }));
		put(appendPatch(data, 'tables', { id: tbl, label, from: ev }));
		for (const i of items) checks.push({ key: `${str(i.type)} ${str(i.expr)}`, group: ev, item: str(i.id) });
		return tbl;
	};
	const line = (tbl: string, items: O[], label: string) => {
		const free = items.filter((i) => !drop.has(`curve ${str(i.type)} ${str(i.expr)}`)), same = free.filter((i) => i.unit === free[0]?.unit).slice(0, CURVES);
		if (!tbl || !same.length) return;
		put(appendPatch(data, 'plots', { id: freshId(used, 'pg1d'), type: 'plot1d', label, items: [{ id: freshId(used, 'tg'), type: 'tablegraph', table: tbl, columns: same.map((i) => str(i.id)) }] }));
	};
	const NUMBERS = 'Main numbers', single = values.map((x) => x.it);
	if (!many) {
		// beside the numbers of all modes a largest value would bring in the column of one eigenvalue: it has its own table
		const apart = eigen && !bands && single.length > 0, t = table(apart ? single : [...single, ...extremes], NUMBERS, true);
		if (sweep) line(t, single, `${NUMBERS} over the sweep`);
		if (apart) table(extremes, 'Largest and smallest value', true);
	} else {
		// a row per step: what has a value at every step; the rest in a table of one row
		const every = !at ? false : at.length === n, rows = [...values.filter((x) => x.s.stepped).map((x) => x.it), ...(every ? extremes : [])], rest = [...values.filter((x) => !x.s.stepped).map((x) => x.it), ...(every ? [] : extremes)];
		const word = steps!.kind === 'time' ? 'time' : steps!.kind === 'freq' ? 'frequency' : 'the steps', moving = values.filter((x) => x.s.varies).map((x) => x.it);
		const t = table(rows, rest.length ? `Main numbers over ${word}` : NUMBERS, false);
		line(t, moving.length ? moving : every && !values.some((x) => x.s.stepped) ? extremes : [], `Main numbers over ${word}`);
		table(rest, NUMBERS, true);
	}
	if (patch.length === (fresh ? 1 : 0)) return { ok: false, reason: THERE };
	const pointer = first || group, [, , sec, i] = pointer.split('/');
	return { ok: true, patch, id: str(list(data, sec as ResultSection)[Number(i)]?.id), pointer, data, checks };
}

/** Keys of the entries without a finite value in this run. */
async function without(r: FirstResults, rc: ResultsClient, run: ResultsRun, points: NonNullable<FirstCtx['points']>): Promise<string[]> {
	const bad: string[] = [], tables = new Map<string, Awaited<ReturnType<ResultsClient['table']>>>();
	for (const c of r.checks) {
		try {
			if ('expr' in c) {
				const v = await rc.nodalValues(r.data, c.expr, run, { dataset: c.dataset, ...(c.step !== undefined ? { step: c.step } : {}), ...(c.unit ? { unit: c.unit } : {}) });
				if (v.error || !v.values?.some(Number.isFinite)) bad.push(c.key);
				continue;
			}
			let t = tables.get(c.group);
			if (!t) tables.set(c.group, (t = await rc.table(r.data, c.group, [run])));
			const k = t.columns.findIndex((x) => x.item === c.item);
			if (k < 0 || !t.rows.length || t.rows.some((row) => typeof row.cells[k] !== 'number' || !Number.isFinite(row.cells[k]))) bad.push(c.key);
		} catch { bad.push(c.key); }
	}
	// when all have values: curves that an earlier one covers
	if (!bad.length) for (const [id, t] of tables) {
		const items = arr(list(r.data, 'evaluations').find((g) => g.id === id)?.items), last = run.solution.steps ? run.solution.steps.values.length - 1 : 0;
		bad.push(...onEarlier(t.columns.flatMap((c, k) => {
			const i = c.kind === 'item' ? items.find((x) => x.id === c.item) : undefined, expr = str(i?.expr), bare = expr.slice(expr.indexOf('.') + 1);
			if (!i) return [];
			// over a sweep the table of this run has one of the points
			const y = t.rows.length > 1 ? t.rows.map((row) => Number(row.cells[k] ?? NaN)) : i.type === 'global' ? points.map((p) => (p[expr] ?? p[bare] ?? p[`${expr}_${last}`] ?? p[`${bare}_${last}`])?.value ?? NaN) : [];
			return [{ name: `curve ${str(i.type)} ${expr}`, unit: c.unit, y }];
		})));
	}
	return bad;
}

/** Names of the curves that lie on an earlier one of the same unit: nowhere further from it than 1e-6 of the largest value. */
export function onEarlier(curves: ReadonlyArray<{ name: string; unit: string; y: readonly number[] }>): string[] {
	const out: string[] = [];
	for (const [i, c] of curves.entries()) {
		const top = Math.max(...c.y.map(Math.abs));
		if (c.y.length && curves.slice(0, i).some((e) => !out.includes(e.name) && e.unit === c.unit && e.y.length === c.y.length && c.y.every((v, k) => Math.abs(v - e.y[k]!) <= 1e-6 * top))) out.push(c.name);
	}
	return out;
}

/** Evaluates what would be made on the shown run, and again what takes the place of an entry that was left out. */
export async function refused(ctx: FirstCtx, quick: QuickView | null, rc: ResultsClient, run: ResultsRun): Promise<Set<string>> {
	const drop = new Set<string>();
	for (let k = 0; k < 8; k++) {
		const r = firstResults(ctx, quick, drop);
		if (!r.ok) break;
		const bad = (await without(r, rc, run, ctx.points?.length ? ctx.points : ctx.sol ? [ctx.sol.scalars] : [])).filter((x) => !drop.has(x));
		if (!bad.length) break;
		for (const b of bad) drop.add(b);
	}
	return drop;
}

/** Whether a plot of the model shows the solved study: then nothing is offered. */
export function hasPlots(data: unknown, study: string | null | undefined): boolean {
	const ok = runStudies(data, study), tables = list(data, 'tables'), groups = list(data, 'evaluations');
	return list(data, 'plots').some((g) => g.enabled !== false && [g.data, ...arr(g.items).map((i) => i.data ?? groups.find((e) => e.id === tables.find((t) => t.id === i.table)?.from)?.data)].some((d) => ok.includes(datasetStudy(data, d) ?? '')));
}
