// SPDX-License-Identifier: GPL-3.0-or-later
// Accuracy of every compared value of a model, from both sources (DevLog-091): the comparisons with published values and
// formulas (./compared.json) and the measured records (../measured/record.ts). Pure. The levels are computed here from
// the numbers (./accuracy.ts); nothing of them is stored.
//
// Values that count for the model: those with a limit set beforehand; if it has none, its informational values. The
// others are not left out silently: `info` holds their levels, and the hover card states them. Comparisons with another
// solver whose values are not published (./solver-levels.ts) come with a ready level; they count beside the others.
import { fmt } from '../gfx/ticks.ts';
import { unitLabel } from '../gfx/units.ts';
import { countLevels, errorOf, isBelowUncertainty, isTemperature, LEVELS, levelOf, noCounts, totalOf, type Counts, type Level, type Pair } from './accuracy.ts';
import { comparedOf, diffOf, kindOf, shownRow, type ComparedRow } from './compared.ts';
import { diffOfTarget, isAssumed, isVariation, notBlind, pointsOf, rowsOf, shown, type MeasuredRecord, type MeasuredTarget } from '../measured/record.ts';
import { solverCounts } from './solver-levels.ts';
import TEMPERATURES from './temperatures.json' with { type: 'json' };

const BASES = TEMPERATURES as Record<string, { K: number; what: string }>;
export interface Grade {
	label: string;
	simulated: string;
	/** with the uncertainty of the measurement where the source states one; it does not soften the level */
	reference: string;
	unit: string;
	/** (simulated - reference) / scale */
	error: number;
	level: Level;
	/** absolute difference, shown instead of the error where the limit is absolute; the level still follows from `error` */
	diff?: { value: number; unit: string };
	/** what the reference is: measured, published simulation, formula, benchmark, another solver */
	kind: string;
	/** what else the error needs: the zero of a temperature, the scale of a small value, the difference in dB, not blind */
	note: string;
	counts: boolean;
}
/** Outcome for one model: the values that count, the levels of the others, and the values furthest off. */
/** Worst value of one kind among those worse than 10 %: `size` in `unit`, which is % or the unit of absolute limits. */
export interface Off { size: number; unit: string; label: string }
export interface Grades { /** the counted values have a limit */ limited: boolean; counts: Counts; info: Counts; /** largest error of the counted values */ max: number; /** worst of each kind, % first; only when one of them is absolute */ offs?: Off[]; /** worst first, at most `KEEP` */ worst: Grade[]; /** part of `counts` that has a level only, no published value (./solver-levels.ts) */ unpublished?: Counts; /** the same part of `info`; the card lists these one by one */ unpublishedInfo?: Counts; /** values without a level because of their uncertainty: how many, and why; absent without any */ small?: string }
export const KEEP = 6;

const BY: Readonly<Record<string, string>> = { measured: 'measured', simulated_by_authors: 'published simulation', computed: 'calculated', paper_measured: 'measured', paper_sim: 'published simulation', closed_form: 'formula', benchmark: 'benchmark', solver_ref: 'another solver' };
export const pct = (error: number): string => `${error > 0 ? '+' : ''}${fmt(100 * error, 2)} %`;
const signed = (d: { value: number; unit: string }): string => `${d.value > 0 ? '+' : ''}${fmt(d.value, 3)} ${d.unit}`;
/** Error as shown: the absolute difference where the limit is absolute, else in percent. */
export const errorText = (g: Pick<Grade, 'error' | 'diff'>): string => (g.diff ? signed(g.diff) : pct(g.error));
/** Beside an absolute difference: the percentage its level follows from. */
const withPct = (error: number, note: string): string => [`${pct(error)}, which gives the level`, note].filter(Boolean).join('; ');

function noteOf(p: Pair, all: readonly Pair[], error: number, unit: string, sim: string | null, more: string): string {
	const out: string[] = [];
	if (isTemperature(p)) { const b = sim ? BASES[sim] : undefined, z = b?.K ?? 273.15; out.push(`counted from ${fmt(p.unit === 'degC' ? z - 273.15 : p.unit === 'mK' ? 1000 * z : z, 5)} ${unitLabel(p.unit)}${b ? `, the ${b.what} of the model` : ''}`); }
	else if (unit !== 'dB' && (Math.abs(error - errorOf({ ...p, series: '' }, [])!) > 1e-12 || p.reference === 0)) out.push('the reference is zero: error relative to the largest one of the series');
	if (unit === 'dB') out.push(`${fmt(Math.abs(p.simulated! - p.reference!), 2)} dB apart, compared as power`);
	if (more) out.push(more);
	return out.join('; ');
}

// ------------------------------------------------------------------------------------- comparisons with calculations
const pairOf = (sim: string, r: ComparedRow): Pair => ({ simulated: r.computed, reference: r.reference, unit: r.unit, metric: r.metric, series: `${r.case} ${r.metric.replace(/[\d.]+/g, '')}`, base: BASES[sim]?.K ?? null, label: r.unit === 'dB' ? shownRow(r).label : '' });
const loose = (r: ComparedRow): boolean => !!r.bounds && r.computed >= r.bounds[0] && r.computed <= r.bounds[1];
/** Why a model whose reference is a pair of bounds has no accuracy; null for any other. */
export function boundsReason(sim: string): string | null {
	const r = comparedOf(sim)?.rows.find(loose);
	return r ? `The calculation gives two bounds, ${fmt(100 * (r.bounds![1] / r.bounds![0] - 1), 2)} % apart. The value lies between them; its error is not known better` : null;
}
/** Row with its accuracy; null for a value without a scale (a balance that should be zero). */
export function gradeRow(sim: string, r: ComparedRow, rows: readonly ComparedRow[]): Grade | null {
	const p = pairOf(sim, r), all = rows.map((x) => pairOf(sim, x)), error = errorOf(p, all);
	// bounds too far apart say only that the value is possible, not how far off it is
	if (error === null || (loose(r) && levelOf(error) === 'off')) return null;
	const v = shownRow(r), diff = diffOf(r), note = noteOf(p, all, error, v.unit, sim, loose(r) ? 'the exact value lies between two bounds; error against the farther one' : '');
	return { label: v.label, simulated: v.computed, reference: v.reference, unit: v.unit, error, ...(diff ? { diff } : {}), level: levelOf(error), kind: BY[r.form] ?? kindOf(r), counts: r.gated, note: diff ? withPct(error, note) : note };
}

// ------------------------------------------------------------------------------------------------- measured records
const pairOfTarget = (t: MeasuredTarget): Pair => { const v = shown(t); return { simulated: t.simulated, reference: t.measured, unit: v.unit, metric: t.id, series: `${v.label.split(/[,(]/)[0]}`, base: (t.sim && BASES[t.sim]?.K) || null, uncertainty: t.measured_unc, label: v.label }; };
const withUnc = (t: MeasuredTarget): string => `${fmt(t.measured!, 5)}${t.measured_unc !== null ? ` ± ${fmt(t.measured_unc, 2)}` : ''}`;
/** Why a value has no level although both numbers are there: its reference is smaller than its uncertainty. Null for any other. */
export function smallReason(t: MeasuredTarget): string | null {
	return !isVariation(t) && !isAssumed(t) && t.simulated !== null && isBelowUncertainty(pairOfTarget(t)) ? `the reference is smaller than its uncertainty (${withUnc(t)} ${unitLabel(shown(t).unit)})` : null;
}
/** The same for all values of a table in one sentence; empty without any. */
export function smallText(ts: readonly MeasuredTarget[]): string {
	const why = ts.map(smallReason).filter((x) => x !== null), n = why.length;
	return n === 1 ? `1 value has no level: ${why[0]}` : n ? `${n} values have no level: ${why[0]!.replace('(', '(for example ')}` : '';
}
/** A measured (or calculated) value of a record with its accuracy; null without two numbers, for another set of
 *  inputs, and for a zero that the model assumes (a place inside a part taken as rigid); also for a
 *  reference smaller than its uncertainty (`smallReason`). */
export function gradeTarget(t: MeasuredTarget, all: readonly MeasuredTarget[]): Grade | null {
	if (isVariation(t) || isAssumed(t) || smallReason(t)) return null;
	const p = pairOfTarget(t), ps = all.map(pairOfTarget), error = errorOf(p, ps);
	if (error === null) return null;
	const v = shown(t), diff = diffOfTarget(t), note = noteOf(p, ps, error, v.unit, t.sim, notBlind(t) ? 'not blind' : '');
	return { label: v.label, simulated: fmt(t.simulated!, 5), reference: withUnc(t), unit: unitLabel(v.unit), error, ...(diff ? { diff } : {}), level: levelOf(error), kind: BY[t.reference]!, counts: t.gated, note: diff ? withPct(error, note) : note };
}

const size = (g: Grade) => Math.abs(g.error);
/** Of several kinds the worst each: percent first, then the units in order of appearance. */
const worstOffs = (xs: readonly Off[]): Off[] => {
	const by = new Map<string, Off>();
	for (const x of xs) if (x.size > (by.get(x.unit)?.size ?? -1)) by.set(x.unit, x);
	return [...by.values()].sort((a, b) => Number(b.unit === '%') - Number(a.unit === '%'));
};
const offsOf = (gs: readonly Grade[]): Off[] => worstOffs(gs.filter((g) => g.level === 'off').map((g) => ({ size: g.diff ? Math.abs(g.diff.value) : 100 * size(g), unit: g.diff?.unit ?? '%', label: g.label })));
/** Values of one model, however many sources; null when none has an accuracy. */
export function collect(all: readonly Grade[]): Grades | null {
	if (!all.length) return null;
	const limited = all.some((g) => g.counts), counted = all.filter((g) => g.counts || !limited), rest = all.filter((g) => !counted.includes(g));
	const worst = [...counted].sort((a, b) => size(b) - size(a));
	const offs = offsOf(counted);
	return { limited, counts: countLevels(counted.map((g) => g.level)), info: countLevels(rest.map((g) => g.level)), max: size(worst[0]!), ...(offs.some((o) => o.unit !== '%') ? { offs } : {}), worst: worst.slice(0, KEEP) };
}
const add = (x: Counts, y: Counts): Counts => ({ l3: x.l3 + y.l3, l2: x.l2 + y.l2, l1: x.l1 + y.l1, off: x.off + y.off });
/** Two sources of one model: values without a limit do not count beside values with one. */
export function merge(a: Grades | null, b: Grades | null): Grades | null {
	if (!a || !b) return a ?? b;
	const small = [a.small, b.small].filter(Boolean).join('. ');
	if (a.limited !== b.limited) { const [x, y] = a.limited ? [a, b] : [b, a]; return { ...x, info: add(x.info, add(y.counts, y.info)), ...(small ? { small } : {}) }; }
	const offs = worstOffs([a, b].flatMap((g) => g.offs ?? (g.counts.off && g.worst[0]?.level === 'off' ? [{ size: 100 * g.max, unit: '%', label: g.worst[0].label }] : [])));
	return { ...(offs.some((o) => o.unit !== '%') ? { offs } : {}), limited: a.limited, counts: add(a.counts, b.counts), info: add(a.info, b.info), max: Math.max(a.max, b.max), worst: [...a.worst, ...b.worst].sort((x, y) => size(y) - size(x)).slice(0, KEEP), ...(small ? { small } : {}) };
}
/** The same result twice: one computed value against two references, or a transmittance that is 1 - R of the same case. */
const sameResult = (a: ComparedRow, b: ComparedRow): boolean => a.gated === b.gated && ((a.computed === b.computed && a.unit === b.unit)
	|| (a.case === b.case && [a.metric, b.metric].sort().join() === 'R,T' && Math.abs(a.reference + b.reference - 1) < 1e-9 && Math.abs(a.computed + b.computed - 1) < 1e-9));
/** One value per result: of the same result twice, the one further off counts. The table still lists every row. */
export function gradesOfCompared(sim: string): Grade[] {
	const rows = comparedOf(sim)?.rows ?? [], kept: { r: ComparedRow; g: Grade }[] = [];
	for (const r of rows) {
		const g = gradeRow(sim, r, rows), i = kept.findIndex((k) => sameResult(k.r, r));
		if (!g) continue;
		if (i < 0) kept.push({ r, g });
		else if (size(g) > size(kept[i]!.g)) kept[i] = { r, g };
	}
	return kept.map((k) => k.g);
}
/** The model as it opens against published values, formulas and other solvers; null without any level. */
export function gradesOf(sim: string): Grades | null {
	const g = collect(gradesOfCompared(sim)), s = solverCounts(sim);
	if (!s) return g;
	const base = g ?? { limited: false, counts: noCounts(), info: noCounts(), max: 0, worst: [] };
	return { ...base, counts: add(base.counts, s.counts), info: add(base.info, s.info), unpublished: s.counts, unpublishedInfo: s.info };
}
/** A fresh value of a stored comparison that falls into another level than the stored one: what moved; null if none did.
 *  For the browser smoke and `scripts/compared-models.ts --levels`, after a change of the engine. */
export function levelMoved(sim: string, x: { case: string; metric: string; reference: number; value: number }): string | null {
	const rows = comparedOf(sim)?.rows ?? [], r = rows.find((y) => y.case === x.case && y.metric === x.metric && (y.reference === x.reference || !!y.bounds?.includes(x.reference)));
	if (!r) return null;
	const was = gradeRow(sim, r, rows), now = gradeRow(sim, { ...r, computed: x.value }, rows), text = (g: Grade | null) => (g ? `${pct(g.error)} (${LEVELS.find((l) => l.id === g.level)!.text})` : 'none');
	return was?.level === now?.level ? null : `${x.case} ${x.metric}: accuracy ${text(now)}, recorded ${text(was)}; run scripts/compared-models.ts if the change is wanted`;
}
/** A point solved with the clamped and the unclamped crystal is one value: the result further off counts. */
export function gradesOfRecord(r: MeasuredRecord, sim: string): Grade[] {
	return pointsOf(rowsOf(r, sim)).flatMap((p) => { const g = p.map((t) => gradeTarget(t, r.targets)).filter((x) => x !== null).sort((a, b) => size(b) - size(a))[0]; return g ? [g] : []; });
}
/** For the pages, which carry the outcome of the records and not the records. */
export function gradeRecords(records: readonly MeasuredRecord[]): Record<string, Grades> {
	const by = new Map<string, { g: Grade[]; t: MeasuredTarget[] }>();
	for (const r of records) for (const sim of r.sims) { const b = by.get(sim) ?? { g: [], t: [] }; b.g.push(...gradesOfRecord(r, sim)); b.t.push(...rowsOf(r, sim)); by.set(sim, b); }
	return Object.fromEntries([...by].flatMap(([sim, { g, t }]) => { const c = collect(g), small = smallText(t); return c ? [[sim, small ? { ...c, small } : c]] : []; }));
}

// -------------------------------------------------------------------------------------------------------------- texts
/** "0.1 % ×2": one small tag per level that has a value; the last one states the largest error, unless it belongs to a
 *  comparison whose values are not published. */
/** "15.8 mK", "110 %" */
export const offText = (o: Off): string => `${fmt(o.size, o.unit === '%' ? 2 : 3)} ${o.unit}`;
export interface LevelTag { kind: Level; text: string; tip: string }
export function levelTags(g: Pick<Grades, 'counts' | 'max' | 'offs' | 'unpublished'>): LevelTag[] {
	return LEVELS.flatMap(({ id, text, tip }) => {
		const n = g.counts[id];
		if (!n) return [];
		const known = id === 'off' && !g.unpublished?.off, offs = (g.offs ?? [{ size: 100 * g.max, unit: '%', label: '' }]).map((o) => ({ text: offText(o), label: o.label }));
		const off = offs.map((o) => o.text).join(', ');
		return [{ kind: id, text: `${known ? `off ${off}` : text}${n > 1 ? ` ×${n}` : ''}`, tip: `${n === 1 ? '1 value' : `${n} values`} ${tip}${known ? `, ${n > 1 ? 'up to ' : ''}${offs.map((o) => (o.label ? `${o.text} (${o.label})` : o.text)).join(' and ')}` : ''}` }];
	});
}
/** "5 more for information: 2 within 10 %, 3 worse"; empty without such values. `listed`: named elsewhere. */
export function infoText(all: Counts, listed: Counts = noCounts()): string {
	const c: Counts = { l3: all.l3 - listed.l3, l2: all.l2 - listed.l2, l1: all.l1 - listed.l1, off: all.off - listed.off }, n = totalOf(c);
	return n ? `${n} more for information: ${LEVELS.filter((l) => c[l.id]).map((l) => `${c[l.id]} ${l.id === 'off' ? 'worse than 10 %' : `within ${l.text}`}`).join(', ')}` : '';
}
