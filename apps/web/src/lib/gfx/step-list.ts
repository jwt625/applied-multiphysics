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
		const name = b ?? a!, re = `${name.replace(/_(re|im|abs|arg)$/, '')}_re`, own = sol.fields.filter((f) => !b || f.physics === undefined || f.physics === a);
		let fs: FieldData[] = own.filter((f) => f.name === name);
		if (!fs.length) fs = own.filter((f) => f.name === re);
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

// ---------------------------------------------------------------- line plots
/** items of a line plot that are drawn at one step: values along a line, a far field */
const atStep = (it: { type?: unknown; enabled?: unknown }) => it.enabled !== false && (it.type === 'linegraph' || it.type === 'farfield');
/** The plot with those items at `step`; the model stays. Curves of one quantity at several steps are then the same curve: one is drawn, without the name of its own step. */
export function plotAt(g: PlotGroup, step: number): PlotGroup {
	const what = ({ id: _i, label: _l, steps: _s, ...it }: PlotGroup['items'][number]) => JSON.stringify(it), n = new Map<string, number>(), seen = new Set<string>();
	for (const it of g.items) if (atStep(it)) n.set(what(it), (n.get(what(it)) ?? 0) + 1);
	return { ...g, items: g.items.flatMap((it) => {
		if (!atStep(it)) return [it];
		const k = what(it), { label: _l, ...bare } = it;
		if (n.get(k) === 1) return [{ ...it, steps: step }];
		if (seen.has(k)) return [];
		seen.add(k);
		return [{ ...bare, steps: step } as typeof it];
	}) };
}
/**
 * Steps a line plot offers and those it names: null when nothing in it is drawn at a step, or another study is solved.
 * Without a named step the last one is drawn, as in results/plot-data.ts.
 */
export function lineSteps(data: unknown, g: PlotGroup, sol: Pick<Solution, 'fields' | 'steps'>, solved: readonly string[]): { have: number[]; named: number[] } | null {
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
	return { have, named: [...named].sort((a, b) => a - b) };
}
function rootOf(data: unknown, id: unknown): O | undefined {
	const ds = list(isObj(data) && isObj(data.results) ? data.results.datasets : null);
	let d = ds.find((x) => x.id === id);
	for (let k = 0; d && d.type !== 'solution' && k < 64; k++) d = ds.find((x) => x.id === d!.data);
	return d;
}

// ---------------------------------------------------------------- the shown step into the model
/** Patch that writes `step` where the plot names its own: at the items that state one, else at the plot. `item`: the one that sets the colours of a map; line plots have none. */
export function saveStep(data: unknown, plot: string, step: number, st: Steps | undefined, item?: string): JsonPatchOp[] {
	const plots = isObj(data) && isObj(data.results) && Array.isArray(data.results.plots) ? (data.results.plots as O[]) : [], i = plots.findIndex((g) => g?.id === plot);
	if (i < 0) return [];
	const at = `/results/plots/${i}`, its = Array.isArray(plots[i]!.items) ? (plots[i]!.items as O[]) : [];
	/** a step that is stated by its value stays stated by its value */
	const as = (old: unknown): unknown => {
		if (!st || !isObj(old) || !Array.isArray(old.values) || typeof old.unit !== 'string') return step;
		try {
			const a = units.parseUnit(st.unit || '1'), b = units.parseUnit(old.unit);
			return { values: [Number(((st.values[step]! * a.factor + a.offset - b.offset) / b.factor).toPrecision(12))], unit: old.unit };
		} catch { return step; }
	};
	const own = its.flatMap((it, j) => (item !== undefined ? it.id === item : atStep(it)) ? [{ it, p: `${at}/items/${j}/steps` }] : []);
	const stated = own.filter((x) => x.it.steps !== undefined);
	// curves over the steps in the same plot keep their selection: then each item gets its own
	const others = item === undefined && its.some((it) => it.enabled !== false && !atStep(it) && it.steps === undefined);
	if (others) return own.flatMap((x) => setOp(data, x.p, as(x.it.steps ?? plots[i]!.steps)));
	return [...stated.flatMap((x) => setOp(data, x.p, as(x.it.steps))), ...(stated.length < own.length ? setOp(data, `${at}/steps`, as(getAt(data, `${at}/steps`))) : [])];
}
