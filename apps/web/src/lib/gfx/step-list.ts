// SPDX-License-Identifier: GPL-3.0-or-later
// The list of modes, frequencies or times of a solution: its name, its entries counted from 1, the step before and after,
// a plot drawn at a chosen step, and that step written into the model. In the model file `steps` counts from 0.
import { units, type PlotGroup } from '@amp/spec';
import type { FieldData, JsonPatchOp, Solution } from '@amp/spec/types';
import { plotSteps } from '../results/adapter.ts';
import { getAt, setOp } from '../state/diff.ts';
import { datasetStudy } from '../state/study-results.ts';
import { stepsIn, stepText } from './step-pick.ts';
import { fmt, fmtEng } from './ticks.ts';
import { unitLabel } from './units.ts';

type Steps = NonNullable<Solution['steps']>;
type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (x: unknown): O[] => (Array.isArray(x) ? x.filter(isObj) : []);

/** what the steps of a solution are called: Mode, Frequency, Time, a name the solver gives (Angle), else Step */
export function stepWord(st: Pick<Steps, 'kind' | 'name'> | null | undefined): string {
	const name = st?.name ?? '';
	return st?.kind === 'eigen' ? 'Mode' : st?.kind === 'freq' ? 'Frequency' : st?.kind === 'time' ? 'Time' : name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Step';
}
const WORD_OF: Readonly<Record<string, string>> = { eigen: 'Mode', mode: 'Mode', bands: 'Mode', frequency: 'Frequency', time: 'Time' };
/** The same from the study alone, before it is solved; of a sweep, the study it repeats. `count`: number of modes it asks for. */
export function studySteps(data: unknown, study: string | null): { word: string; count: number } {
	const all = list(isObj(data) ? data.studies : null), of = (id: unknown) => all.find((x) => x.id === id), own = of(study);
	const st = own?.type === 'parametric' && isObj(own.settings) ? of(own.settings.study) : own, n = isObj(st?.settings) ? st.settings.nModes : undefined;
	return { word: WORD_OF[String(st?.type)] ?? 'Step', count: typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 1000 ? n : 0 };
}

/** value of a step with its unit: "1.234 MHz" */
export function stepValue(st: Pick<Steps, 'kind' | 'values' | 'unit'>, i: number): string {
	const v = st.values[i];
	if (v === undefined) return '';
	if (st.kind === 'freq' || st.unit === 'Hz') { const e = fmtEng(v, st.unit ?? 'Hz', 4); return `${e.num} ${e.unit}`; }
	const u = unitLabel(st.unit);
	return `${fmt(v)}${u && u !== '1' ? ` ${u}` : ''}`;
}
/** entry of a list: "7: 1.234 MHz" */
export const entry = (i: number, value: string): string => (value ? `${i + 1}: ${value}` : String(i + 1));

/** Steps at which every field named in an expression is stored; none when no such field has steps. A formula of single values holds at all. */
export function exprSteps(expr: string, sol: Pick<Solution, 'fields' | 'steps'>): number[] {
	const all = stepsIn(sol.fields).filter((x, i, a) => a.indexOf(x) === i);
	let out: number[] | null = null, fixed = false;
	for (const [, a, b] of expr.matchAll(/(?<![\w.])([A-Za-z_]\w*)(?:\.([A-Za-z_]\w*))?/g)) {
		// a complex field is stored as its real and imaginary part
		const name = b ?? a!, own = sol.fields.filter((f) => !b || f.physics === undefined || f.physics === a);
		// one name may be real at some steps (0 Hz) and a wave at others
		const of = (n: string): FieldData[] => own.filter((f) => f.name === n || f.name === `${n}_im` || f.name === `${n}_re`);
		// p_abs, where only the two parts are stored
		const fs = of(name).length ? of(name) : of(name.replace(/_(re|im|abs)$/, ''));
		if (!fs.length) { if (!b && (a === 't' || a === 'freq')) out ??= all; continue; }
		const have = new Set(stepsIn(fs));
		if (!have.size) fixed = true;
		else out = (out ?? all).filter((k) => have.has(k));
	}
	return out ?? (fixed ? [] : all);
}

/** why nothing is drawn, counted from 1 like the lists */
export const missingStep = (name: string, word: string, k: number, have: readonly number[]): string => `${name} has no ${word.toLowerCase()} ${k + 1} (it has ${stepText(have.map((x) => x + 1))})`;

/** The entry `by` places on in the list from step `now`; null at the end of the list. A step outside the list goes to the nearest one on that side. */
export function nextStep(have: readonly number[], now: number, by: 1 | -1): number | null {
	return (by > 0 ? have.find((k) => k > now) : have.findLast((k) => k < now)) ?? null;
}
/** Does the key belong to a field, a list or a box that is open? */
export function keyIsTaken(t: EventTarget | null): boolean {
	const e = t as HTMLElement | null;
	if (!e?.closest) return false;
	if (e.isContentEditable || e.closest('textarea, select, [role=dialog], [role=menu], [role=listbox], dialog')) return true;
	return e.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'button'].includes((e as HTMLInputElement).type);
}
/** -1 for "[", 1 for "]", else 0. Some keyboards need AltGr for them, which also reads as Ctrl. */
export function stepKey(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'getModifierState'>): 0 | 1 | -1 {
	if (e.metaKey || (e.ctrlKey && !e.getModifierState('AltGraph'))) return 0;
	return e.key === '[' ? -1 : e.key === ']' ? 1 : 0;
}

// ---------------------------------------------------------------- names that tell a step
const ORDER = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const COUNTED = '(?:waves?|(?:over)?tones?|bands?|levels?|states?|resonances?|harmonics?|pairs?|modes?)', NTH = `(?:(\\d+)(?:st|nd|rd|th)|(${ORDER.join('|')}|lowest))`;
const LISTED = new RegExp(`\\bmodes?\\s*(\\d+)|\\b${NTH}\\s+modes?\\b`, 'gi'), OWN_COUNT = new RegExp(`\\b${COUNTED}\\s*\\d|\\b${NTH}\\s+(?:[a-z]+\\s+)?${COUNTED}\\b`, 'i');
/**
 * Does a name written by the author tell another step than `step`, which is not the one it was written for: a frequency or
 * time by its value ("162 MHz"), or a mode by a number? "Mode 3" counts as the list does; "third bending tone" or "pair 2"
 * is a count of the author's own and holds for no other mode. Words such as "swinging sideways" cannot be judged.
 */
export function tellsOther(text: string, step: number, st: Steps | null | undefined): boolean {
	const t = text.replace(/_/g, ' ');
	if (st?.kind === 'eigen') {
		const listed = [...t.matchAll(LISTED)].map(([, n, nth, w]) => Number(n ?? nth ?? Math.max(0, ORDER.indexOf(w!.toLowerCase())) + 1));
		if (listed.some((n) => n !== step + 1) || OWN_COUNT.test(t.replace(LISTED, ''))) return true;
	}
	return st?.values[step] !== undefined && valuesIn(t, st).some((x) => !x.is(step));
}
interface Written { at: number; text: string; digits: number; /** the value of a step in the unit of the text */ of: (k: number) => number; /** is it the value of step `k`, as exactly as it is written */ is: (k: number) => boolean }
/** The numbers in a name that have a unit of the steps ("1.62 GHz" in a study over frequency). */
function valuesIn(text: string, st: Steps): Written[] {
	if (!st.unit || st.unit === '1') return [];
	let own: ReturnType<typeof units.parseUnit>;
	try { own = units.parseUnit(st.unit); } catch { return []; }
	return [...text.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)\s?([A-Za-z\u00b5\u03bc]+)\b/g)].flatMap((m) => {
		try {
			const a = units.parseUnit(m[2]!), n = m[1]!, digits = n.split('.')[1]?.length ?? 0;
			if (!units.dimEq(a.dim, own.dim)) return [];
			const of = (k: number) => (st.values[k]! * own.factor + own.offset - a.offset) / a.factor;
			return [{ at: m.index, text: n, digits, of, is: (k: number) => Math.abs(of(k) - Number(n)) <= 0.501 * 10 ** -digits }];
		} catch { return []; }
	});
}
/**
 * A name with the value of `step` in place of the old one, in its unit and with its decimals (more where they would hide
 * the value). '' when that is not certain: modes, whose words may describe the old shape; no value or several; a value
 * that is not the one of the old step `was` (undefined: not known, then of any step).
 */
export function withValue(text: string, step: number, st: Steps | null | undefined, was: number | undefined): string {
	if (!st || st.kind === 'eigen' || st.values[step] === undefined) return '';
	const all = valuesIn(text, st), x = all[0];
	if (!x || all.length > 1) return '';
	const before = text.slice(0, x.at);
	// "100 and 500 Hz", "1 to 2 GHz", "-5 V"
	if (/(?:\d\s*(?:,|and|or|to|\/|&)\s*|[-\u2013\u2212\u00b1]\s*)$/.test(before)) return '';
	if (was !== undefined ? !x.is(was) : !Array.from(st.values).some((_, k) => x.is(k))) return '';
	const v = x.of(step), fixed = v.toFixed(x.digits), to = Math.abs(Number(fixed) - v) > 0.01 * Math.abs(v) ? String(Number(v.toPrecision(3))) : fixed;
	return `${before}${to}${text.slice(x.at + x.text.length)}`;
}
/** The one step of a selection; -1: several or none that can be read, undefined: no selection. */
function oneStep(sel: unknown, st: Steps | null | undefined): number | undefined {
	if (sel === undefined || !st) return undefined;
	try {
		// every step counts as stored here: only its place in the list is asked for
		const k = plotSteps(sel, { steps: st, fields: Array.from(st.values, (_, step) => ({ step })) } as unknown as Solution);
		return k?.length === 1 ? (k[0] === 'last' ? st.values.length - 1 : k[0]) : -1;
	} catch { return -1; }
}

// ---------------------------------------------------------------- line plots
/** items of a line plot that are drawn at one step: values along a line, a far field */
const atStep = (it: { type?: unknown; enabled?: unknown }) => it.enabled !== false && (it.type === 'linegraph' || it.type === 'farfield');
/** The plot with those items at `step`; the model stays. Curves of one quantity at several steps are then the same curve: one is drawn, without the name of its own step. A name that tells another step gets the new value, or is left out. */
export function plotAt(g: PlotGroup, step: number, st?: Steps | null): PlotGroup {
	const what = ({ id: _i, label: _l, steps: _s, ...it }: PlotGroup['items'][number]) => JSON.stringify(it), n = new Map<string, number>(), seen = new Set<string>();
	for (const it of g.items) if (atStep(it)) n.set(what(it), (n.get(what(it)) ?? 0) + 1);
	return { ...g, items: g.items.flatMap((it) => {
		if (!atStep(it)) return [it];
		const k = what(it), { label, ...bare } = it;
		if (seen.has(k)) return [];
		seen.add(k);
		const was = oneStep(it.steps ?? g.steps, st), name = !label || was === step || !tellsOther(label, step, st) ? label : withValue(label, step, st, was);
		return [{ ...bare, ...(n.get(k) === 1 && name ? { label: name } : {}), steps: step } as typeof it];
	}) };
}
/**
 * Steps a line plot offers and those it names: null when nothing in it is drawn at a step, or another study is solved.
 * Without a named step the last one is drawn, as in results/plot-data.ts. `ids`: the items drawn from the solved study.
 */
export function lineSteps(data: unknown, g: PlotGroup, sol: Pick<Solution, 'fields' | 'steps'>, solved: readonly string[]): { have: number[]; named: number[]; ids: string[] } | null {
	const its = g.items.filter((it) => atStep(it) && solved.includes(datasetStudy(data, it.data ?? g.data) ?? ''));
	if (!its.length || !sol.steps || sol.steps.values.length < 2) return null;
	const n = sol.steps.values.length, every = Array.from({ length: n }, (_, i) => i);
	let have = every;
	const named = new Set<number>();
	for (const it of its) {
		if (it.type === 'linegraph') { const s = new Set(exprSteps(String(it.expr), sol)); have = have.filter((k) => s.has(k)); }
		let sel: Array<number | 'last'> | null = null;
		try { sel = plotSteps(it.steps ?? g.steps ?? rootOf(data, it.data ?? g.data)?.steps, sol as Solution); } catch { /* said by the plot */ }
		const drawn = !sel?.length ? ['last' as const] : it.type === 'farfield' ? [sel.at(-1)!] : sel;
		for (const k of drawn) named.add(k === 'last' ? (it.type === 'farfield' ? n - 1 : (have.at(-1) ?? n - 1)) : k);
	}
	return { have, named: [...named].sort((a, b) => a - b), ids: its.map((it) => it.id) };
}
function rootOf(data: unknown, id: unknown): O | undefined {
	const ds = list(isObj(data) && isObj(data.results) ? data.results.datasets : null);
	let d = ds.find((x) => x.id === id);
	for (let k = 0; d && d.type !== 'solution' && k < 64; k++) d = ds.find((x) => x.id === d!.data);
	return d;
}

// ---------------------------------------------------------------- the shown step into the model
/** The setting that gives a line plot its steps: of the first of the items that states them, else of the plot. */
export function stepsAt(data: unknown, plot: string, ids: readonly string[]): string {
	const plots = plotsOf(data), i = plots.findIndex((g) => g?.id === plot), j = ((plots[i]?.items ?? []) as O[]).findIndex((it) => ids.includes(String(it?.id)) && it.steps !== undefined);
	return `/results/plots/${i}${j < 0 ? '' : `/items/${j}`}`;
}
const plotsOf = (data: unknown): O[] => (isObj(data) && isObj(data.results) && Array.isArray(data.results.plots) ? (data.results.plots as O[]) : []);
/** The step at which the plot draws an item before the new one is saved; -1: several, undefined: not said by the model. */
function stepBefore(data: unknown, g: O, it: O, st: Steps | undefined): number | undefined {
	const sel = it.steps ?? g.steps ?? rootOf(data, it.data ?? g.data)?.steps;
	return sel === undefined ? (g.type === 'plot1d' && st ? st.values.length - 1 : undefined) : oneStep(sel, st);
}
/** The name that a plot gets with `step` because its own tells another one; '' when it keeps its own. Without a label the id is its name. */
export function newName(data: unknown, plot: string, step: number, st: Steps | undefined, ids: readonly string[]): string {
	const g = plotsOf(data).find((x) => x?.id === plot);
	if (!g || !tellsOther(String(g.label || g.id), step, st)) return '';
	const its = list(g.items).filter((it) => ids.includes(String(it.id))), was = new Set(its.map((it) => stepBefore(data, g, it, st)));
	const kept = g.label && was.size === 1 ? withValue(String(g.label), step, st, [...was][0]) : '';
	if (kept) return kept;
	const expr = [...new Set(its.map((it) => String(it.expr ?? it.quantity ?? '')))];
	const value = st ? stepValue(st, step) : '', at = st?.kind === 'freq' && value ? value : `${stepWord(st)} ${st?.kind !== 'eigen' && value ? value : step + 1}`;
	return expr.length === 1 && /^[\w.]+$/.test(expr[0]!) ? `${at}, ${expr[0]}` : at;
}
/** Names of items that tell another step than `step`, of the curves `ids` or of all in a map, and the names they get; '' when the name goes. */
export function itemNames(data: unknown, plot: string, step: number, st: Steps | undefined, ids: readonly string[]): Array<{ id: string; old: string; to: string }> {
	const g = plotsOf(data).find((x) => x?.id === plot), its = list(g?.items), base = its.find((it) => ids.includes(String(it.id)));
	return its.flatMap((it) => {
		if (!g || (g.type === 'plot1d' && !ids.includes(String(it.id))) || typeof it.label !== 'string' || !tellsOther(it.label, step, st)) return [];
		// all items of a map are drawn at the step of the one that sets the colours
		return [{ id: String(it.id), old: it.label, to: withValue(it.label, step, st, stepBefore(data, g, g.type === 'plot1d' ? it : (base ?? it), st)) }];
	});
}
/**
 * Patch that writes `step` where the plot names its own: at those of the items `ids` that state one, else at the plot. For
 * a map `ids` is the item that sets the colours, whose step all others follow; for a line plot all that lineSteps gives.
 * Names that tell another step get the new value (withValue) or go: a curve is then named by its quantity, a plot by newName. Not for a line plot that
 * draws several steps: they would all become one.
 */
export function saveStep(data: unknown, plot: string, step: number, st: Steps | undefined, ids: readonly string[]): JsonPatchOp[] {
	const plots = plotsOf(data), i = plots.findIndex((g) => g?.id === plot);
	if (i < 0) return [];
	const at = `/results/plots/${i}`, its = Array.isArray(plots[i]!.items) ? (plots[i]!.items as O[]) : [], flat = plots[i]!.type === 'plot1d';
	/** a step that is stated by its value stays stated by its value */
	const as = (old: unknown): unknown => {
		if (!st || !isObj(old) || !Array.isArray(old.values) || typeof old.unit !== 'string') return step;
		try {
			const a = units.parseUnit(st.unit || '1'), b = units.parseUnit(old.unit);
			return { values: [Number(((st.values[step]! * a.factor + a.offset - b.offset) / b.factor).toPrecision(12))], unit: old.unit };
		} catch { return step; }
	};
	const own = its.flatMap((it, j) => (ids.includes(String(it.id)) ? [{ it, p: `${at}/items/${j}/steps` }] : []));
	if (!own.length) return [];
	const stated = own.filter((x) => x.it.steps !== undefined), name = newName(data, plot, step, st, ids), renamed = new Map(itemNames(data, plot, step, st, ids).map((x) => [x.id, x.to]));
	const names = [...(name ? setOp(data, `${at}/label`, name) : []), ...its.flatMap((it, j) => (renamed.has(String(it.id)) ? setOp(data, `${at}/items/${j}/label`, renamed.get(String(it.id)) || undefined) : []))];
	// what else follows the steps of a line plot (curves over the steps, curves of another study, hidden ones) keeps its selection: then each item gets its own
	const others = flat && its.some((it) => !ids.includes(String(it.id)) && it.steps === undefined);
	if (others) return [...own.flatMap((x) => setOp(data, x.p, as(x.it.steps ?? plots[i]!.steps))), ...names];
	return [...stated.flatMap((x) => setOp(data, x.p, as(x.it.steps))), ...(stated.length < own.length ? setOp(data, `${at}/steps`, as(getAt(data, `${at}/steps`))) : []), ...names];
}
