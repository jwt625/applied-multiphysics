// SPDX-License-Identifier: GPL-3.0-or-later
// Result records of the models checked against measured data (`amp-measured/0`, DevLog-082 s.2; eval/measured/*.json,
// written by the eval harness). Pure: shape check with reasons, pass counts per model, and the param patch of one
// measured condition. Nothing here repairs a record: a bad one is reported, never shown as a result.
import { classifyString, units } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { unitLabel } from '../gfx/units.ts';
import { mainOf } from '../library/helpers.ts';
import type { Grades } from '../library/grades.ts';

export type TargetStatus = 'pass' | 'fail' | 'info' | 'pending';
/** what the simulated value is compared with; only `measured` counts as measured data */
export type Reference = 'measured' | 'simulated_by_authors' | 'computed';

export interface MeasuredTarget {
	id: string;
	/** the measured condition, plain words */
	label: string;
	/** model; null = computed from several models of the record */
	sim: string | null;
	/** params of the condition: a number (in the param's own unit), a literal ("364 nm") or {value, unit} */
	params: Record<string, unknown>;
	/** study to run; absent = the model's first study */
	study: string | null;
	unit: string;
	/** reference value; null when the limit is a range or a sign */
	measured: number | null;
	measured_unc: number | null;
	reference: Reference;
	simulated: number | null;
	error_rel: number | null;
	/** the limit in words: "3 %", "0.15 MHz", "0.9 to 5.6 dB/cm" */
	limit: string;
	gated: boolean;
	status: TargetStatus;
	note: string | null;
}

export interface MeasuredRecord {
	schema: 'amp-measured/0';
	case: string;
	sims: string[];
	title: string;
	citation: string;
	doi: string | null;
	run: { date: string; command: string; harness: string };
	targets: MeasuredTarget[];
	simple_formula: string | null;
	known_issue: string | null;
	/** learned after the measured values were known; changes no value and no verdict */
	later_findings?: Array<{ date: string; text: string }>;
}

export type Parsed = { record: MeasuredRecord; problems: [] } | { record: null; problems: string[] };

const STATUSES: readonly string[] = ['pass', 'fail', 'info', 'pending'];
const REFERENCES: readonly string[] = ['measured', 'simulated_by_authors', 'computed'];
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isText = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';

/** Shape check of a parsed record. Every problem is listed; one is enough to refuse the record. */
export function checkRecord(x: unknown): Parsed {
	const p: string[] = [];
	if (!isObj(x)) return { record: null, problems: ['not an object'] };
	if (x.schema !== 'amp-measured/0') p.push(`schema is ${JSON.stringify(x.schema)}, expected "amp-measured/0"`);
	for (const k of ['case', 'title', 'citation'] as const) if (!isText(x[k])) p.push(`${k} is missing`);
	if (x.doi != null && !isText(x.doi)) p.push('doi is not text');
	if (!Array.isArray(x.sims) || !x.sims.length || !x.sims.every(isText)) p.push('sims is not a list of model ids');
	const run = isObj(x.run) ? x.run : {};
	if (!isText(run.date) || !/^\d{4}-\d{2}-\d{2}/.test(run.date)) p.push('run.date is not an ISO date');
	for (const k of ['simple_formula', 'known_issue'] as const) if (x[k] != null && typeof x[k] !== 'string') p.push(`${k} is not text`);
	if (x.later_findings != null && !(Array.isArray(x.later_findings) && x.later_findings.every((l: unknown) => isObj(l) && isText(l.text) && typeof l.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(l.date)))) p.push('later_findings is not a list of {date, text}');
	if (!Array.isArray(x.targets) || !x.targets.length) p.push('targets is empty');
	else x.targets.forEach((t: unknown, i) => {
		if (!isObj(t)) { p.push(`target ${i + 1} is not an object`); return; }
		const at = `target ${i + 1}`;
		for (const k of ['id', 'label', 'limit'] as const) if (!isText(t[k])) p.push(`${at}: ${k} is missing`);
		if (t.sim != null && !isText(t.sim)) p.push(`${at}: sim is not text`);
		if (typeof t.reference !== 'string' || !REFERENCES.includes(t.reference)) p.push(`${at}: reference is ${JSON.stringify(t.reference)}`);
		if (isText(t.sim) && Array.isArray(x.sims) && !x.sims.includes(t.sim)) p.push(`${at}: model ${t.sim} is not in sims`);
		if (typeof t.unit !== 'string') p.push(`${at}: unit is missing`);
		if (t.params != null && !isObj(t.params)) p.push(`${at}: params is not an object`);
		if (t.study != null && !isText(t.study)) p.push(`${at}: study is not text`);
		for (const k of ['measured', 'measured_unc', 'simulated', 'error_rel'] as const) if (t[k] != null && !isNum(t[k])) p.push(`${at}: ${k} is not a number`);
		if (t.note != null && typeof t.note !== 'string') p.push(`${at}: note is not text`);
		if (typeof t.gated !== 'boolean') p.push(`${at}: gated is not true or false`);
		if (typeof t.status !== 'string' || !STATUSES.includes(t.status)) p.push(`${at}: status is ${JSON.stringify(t.status)}`);
		else if (t.status === 'pass' || t.status === 'fail') {
			// a verdict needs its evidence, and must agree with it
			if (!isNum(t.simulated)) p.push(`${at}: ${t.status} without a simulated value`);
			const lim = isText(t.limit) ? /^([\d.eE+-]+) %$/.exec(t.limit) : null; // the limit is rounded to 4 digits in the record
			if (isNum(t.error_rel) && lim && Math.abs(Math.abs(t.error_rel) * 100 / Number(lim[1]) - 1) > 1e-3 && (Math.abs(t.error_rel) * 100 <= Number(lim[1])) !== (t.status === 'pass')) p.push(`${at}: ${t.status}, but the error is ${t.error_rel} and the limit ${t.limit}`);
		}
	});
	if (p.length) return { record: null, problems: p };
	const r = x as unknown as MeasuredRecord;
	return { record: { ...r, doi: r.doi ?? null, simple_formula: r.simple_formula ?? null, known_issue: r.known_issue ?? null, targets: r.targets.map((t) => ({ ...t, params: t.params ?? {}, measured_unc: t.measured_unc ?? null, measured: t.measured ?? null, sim: t.sim ?? null, study: t.study ?? null, simulated: t.simulated ?? null, error_rel: t.error_rel ?? null, note: t.note ?? null })) }, problems: [] };
}

export function parseRecord(text: string): Parsed {
	let x: unknown;
	try { x = JSON.parse(text); } catch (e) { return { record: null, problems: [`not valid JSON: ${(e as Error).message}`] }; }
	return checkRecord(x);
}

/** Conditions a model takes part in: its own, those of its main model and helpers (library/helpers.ts), and the ones
 *  computed from several models of the record. */
export const rowsOf = (r: MeasuredRecord, sim: string): MeasuredTarget[] => r.targets.filter((t) => (t.sim === null ? r.sims.includes(sim) : mainOf(t.sim) === mainOf(sim)));

/** A point solved with the clamped and with the unclamped crystal constants (ids `<point>_clamped...`, `<point>_unclamped...`)
 *  is one measured value: it is within the limit only when both results are. Every other target is its own point. */
const pointId = (t: MeasuredTarget): string => t.id.replace(/_(?:un)?clamped(?=_|$)/, '');
export function pointsOf(rows: readonly MeasuredTarget[]): MeasuredTarget[][] {
	const by = new Map<string, MeasuredTarget[]>();
	for (const t of rows) { const k = `${t.reference} ${t.gated} ${pointId(t)}`; by.set(k, [...(by.get(k) ?? []), t]); }
	return [...by.values()];
}
const pointStatus = (p: readonly MeasuredTarget[]): TargetStatus => (['fail', 'pending', 'info', 'pass'] as const).find((s) => p.some((t) => t.status === s))!;
export const PAIR_RULE = 'a point counts only when the results with the clamped and with the unclamped crystal are both within the limit';

/** Outcome of one model over every record that has a condition of it. Counts are of measured values only. */
export interface MeasuredSummary {
	/** graded values: within the limit / all / over the limit / without a value */
	pass: number;
	graded: number;
	fail: number;
	pending: number;
	/** measured values shown for information, not graded */
	info: number;
	/** graded comparisons with something else than a measurement (the authors' simulation, a calculation): within / all */
	otherPass: number;
	/** the values are points of two results each, both of which must pass (pointsOf) */
	pairs?: true;
	other: number;
	citations: string[];
	/** ISO date of the newest run */
	date: string;
	/** accuracy of every value (library/grades.ts), added by files.ts */
	grades?: Grades;
}

export function summarize(records: readonly MeasuredRecord[]): Record<string, MeasuredSummary> {
	const out: Record<string, MeasuredSummary> = {};
	for (const r of records) for (const sim of r.sims) for (const p of pointsOf(rowsOf(r, sim))) {
		const t = p[0]!, status = pointStatus(p);
		const s = (out[sim] ??= { pass: 0, graded: 0, fail: 0, pending: 0, info: 0, otherPass: 0, other: 0, citations: [], date: '' });
		if (p.length > 1) s.pairs = true;
		if (t.reference !== 'measured') {
			if (t.gated) { s.other++; if (status === 'pass') s.otherPass++; }
		} else if (t.gated) {
			s.graded++;
			if (status === 'pass') s.pass++;
			else if (status === 'fail') s.fail++;
			else s.pending++;
		} else s.info++;
		if (!s.citations.includes(r.citation)) s.citations.push(r.citation);
		const d = r.run.date.slice(0, 10);
		if (d > s.date) s.date = d;
	}
	return out;
}

/** "3/4" (within the limit / computed), "4/4, 2 pending"; "not graded" when the record only has values for information */
export const countLabel = (s: MeasuredSummary): string => (s.graded ? `${s.pass}/${s.graded - s.pending}${s.pending ? `, ${s.pending} pending` : ''}` : 'not graded');
export const outcome = (s: MeasuredSummary): 'pass' | 'fail' | 'pending' | 'info' => (s.fail ? 'fail' : !s.graded ? 'info' : s.pending ? 'pending' : 'pass');

export function countTip(s: MeasuredSummary): string {
	const parts = s.graded ? [`${s.pass} of ${s.graded - s.pending} measured ${s.pairs ? `points within limits (${PAIR_RULE})` : 'values within their limits'}`] : ['compared with measured values, none graded'];
	if (s.fail) parts.push(`${s.fail} outside`);
	if (s.pending) parts.push(`${s.pending} pending: not computed`);
	if (s.info) parts.push(`${s.info} for information`);
	if (s.other) parts.push(`${s.otherPass} of ${s.other} other comparisons (calculated references) within limits`);
	return `${parts.join(', ')} (run ${s.date})`;
}

// ---------------------------------------------------------------------------------------------- conditions as edits
type Def = number | string | ({ value: number | string; unit?: string } & Record<string, unknown>);

/** Spec value of param definition `def` set to `v`, in the definition's own form; null when `v` cannot be read. */
function setDef(def: Def, v: unknown): unknown {
	const lit = typeof v === 'string' ? classifyString(v) : null;
	const num = isNum(v) ? v : lit?.kind === 'literal' ? lit.value : isObj(v) && isNum(v.value) ? v.value : null;
	if (num === null) return null;
	// a bare number, also as text, is in the param's own unit
	const unit = lit?.kind === 'literal' ? (lit.unit === '1' ? null : lit.unit) : isObj(v) && typeof v.unit === 'string' ? v.unit : null;
	if (isObj(def)) return { ...def, value: num, ...(unit !== null ? { unit } : {}) };
	if (typeof def === 'number') return unit === null || unit === '1' ? num : `${num} ${unit}`;
	const d = classifyString(def);
	const u = unit ?? (d.kind === 'literal' ? d.unit : null);
	return u === null ? null : u === '1' ? String(num) : `${num} ${u}`;
}

const same = (a: unknown, b: unknown): boolean => {
	if (isObj(a) && isObj(b)) { const k = new Set([...Object.keys(a), ...Object.keys(b)]); return [...k].every((x) => same(a[x], b[x])); }
	return Array.isArray(a) ? JSON.stringify(a) === JSON.stringify(b) : a === b;
};

export interface ConditionEdit {
	/** empty when the model is already at the condition */
	patch: JsonPatchOp[];
	/** why the condition cannot be set; '' = it can */
	reason: string;
}

/**
 * The edit that puts the model at the condition of target `t`. A param that another condition of the model sets and this
 * one does not goes back to the value of the original file, so the result does not depend on the rows clicked before.
 */
export function conditionEdit(t: MeasuredTarget, all: readonly MeasuredTarget[], current: unknown, original: unknown, sim: string | null = t.sim): ConditionEdit {
	const cur = ((current as { params?: Record<string, Def> } | null)?.params ?? {}), org = ((original as { params?: Record<string, Def> } | null)?.params ?? {});
	const patch: JsonPatchOp[] = [];
	const mineOf = all.filter((x) => x.sim === t.sim);
	if (t.sim === null && t.simulated === null) return { patch, reason: 'no model of this value exists' };
	if (t.sim === null) return { patch, reason: 'the value is computed from several models' };
	if (t.sim !== sim) return { patch, reason: 'solved on another model' };
	if (!Object.keys(t.params).length && !t.study) return { patch, reason: 'the value is computed from several solves' };
	const names = new Set([...mineOf.flatMap((x) => Object.keys(x.params)), ...Object.keys(t.params)]);
	for (const n of names) {
		const mine = n in t.params;
		if (cur[n] === undefined) { if (mine) return { patch: [], reason: `the model has no parameter ${n}` }; continue; }
		if (!mine && org[n] === undefined) continue;
		const value = mine ? setDef(org[n] ?? cur[n], t.params[n]) : org[n];
		if (value === null) return { patch: [], reason: `the value of ${n} cannot be read` };
		if (!same(cur[n], value)) patch.push({ op: 'replace', path: `/params/${n}`, value } as JsonPatchOp);
	}
	return { patch, reason: '' };
}

/** "w 364 nm, h 230 nm" of the condition's params */
export function paramsText(t: MeasuredTarget): string {
	return Object.entries(t.params).map(([k, v]) => `${k} ${isObj(v) ? `${String(v.value)}${v.unit && v.unit !== '1' ? ` ${String(v.unit)}` : ''}` : String(v)}`).join(', ');
}

/**
 * Assumptions of a model: the spec's `assumptions` texts, and the sentence after "Assumed:" in the comment block at the
 * top of the sims file (where the models of published papers state them, DevLog-082 s.1).
 */
export function modelAssumptions(text: string, data: unknown): string[] {
	const listed = ((data as { assumptions?: unknown[] } | null)?.assumptions ?? []).map((a) => (typeof a === 'string' ? a : isObj(a) && typeof a.text === 'string' ? a.text : '')).filter(Boolean);
	const head = /^(?:#.*\n)+/.exec(text)?.[0].replace(/^#\s?/gm, '').replace(/\s+/g, ' ') ?? '';
	const m = /\bAssumed(?: \([^)]*\))?: (.+?)\.(?=\s+[A-Z]|\s*$)/.exec(head)?.[1];
	return [...listed, ...(m ? [`${m[0]!.toUpperCase()}${m.slice(1)}`] : [])];
}

/** https link of a DOI given as "10.x/y", "doi:10.x/y" or a doi.org URL; null for anything else */
export function doiUrl(doi: string | null): string | null {
	const m = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/\S+)$/i.exec(doi?.trim() ?? '');
	return m ? `https://doi.org/${encodeURI(m[1]!)}` : null;
}

/** Largest distance between a simulated value of a record and a mode of the solution shown (another mesh: the last digits
 *  differ), relative. */
const MODE_REL = 0.005;

/** Mode of an eigen solution that a measured row names: the one nearest to its simulated value, or null when the row's
 *  value is not an eigenvalue of that kind (another unit) or no mode is that close (the search ran elsewhere). */
export function stepOfTarget(t: Pick<MeasuredTarget, 'simulated' | 'unit'>, steps: { values: ArrayLike<number>; unit?: string }): number | null {
	if (t.simulated === null || !steps.unit) return null;
	let x: number;
	try {
		const a = units.parseUnit(t.unit), b = units.parseUnit(steps.unit);
		if (a.dim.join() !== b.dim.join() || a.dim.every((d) => d === 0)) return null;
		x = (t.simulated * a.factor) / b.factor;
	} catch { return null; }
	let best = -1, d = MODE_REL * Math.abs(x);
	for (let i = 0; i < steps.values.length; i++) { const e = Math.abs(steps.values[i]! - x); if (e <= d) { d = e; best = i; } }
	return best < 0 ? null : best;
}

/** Solved after the measured values were known (the record says so at the start of the note); never graded. */
export const notBlind = (t: MeasuredTarget): boolean => !t.gated && /^Not blind\b/.test(t.note ?? '');

/** Another set of inputs, shown beside the result and never graded (the note says so). */
export const isVariation = (t: MeasuredTarget): boolean => /^Not graded: variation\b/.test(t.note ?? '');

/** The computed value is a zero that the model assumes, not a result (the note says so); it has no accuracy. */
export const isAssumed = (t: MeasuredTarget): boolean => t.simulated === 0 && /\bzero is an assumption\b/.test(t.note ?? '');

/** Label, unit and limit as shown. Percent, dB and ksi are not units of the model files: such values are recorded as plain
 *  numbers with the unit in the label, and are shown with their unit here. A limit is never a bare number. */
export function shown(t: MeasuredTarget): { label: string; unit: string; limit: string } {
	const bare = /^[\d.eE+-]+$/.test(t.limit);
	if (t.unit === '1') {
		const ksi = t.label.replace(/ \(number in ksi\)$/, ''), pc = t.label.replace(/, percent$/, '');
		if (ksi !== t.label) return { label: ksi, unit: 'ksi', limit: bare ? `${t.limit} ksi` : t.limit };
		const db = t.label.replace(/ in dB(?=,|$)/, '');
		if (db !== t.label) return { label: db, unit: 'dB', limit: bare ? `${t.limit} dB` : t.limit };
		if (pc !== t.label) return { label: pc, unit: '%', limit: bare ? `${t.limit} points` : t.limit };
	}
	return { label: t.label, unit: t.unit, limit: bare ? `${t.limit} abs.` : t.limit };
}

/** Absolute difference of a value whose limit is absolute only, in the unit of the limit ("abs." without a unit); null for any other. */
export function diffOfTarget(t: MeasuredTarget): { value: number; unit: string } | null {
	const unit = /^[\d.eE+-]+ (?!%|to )(.+)$/.exec(shown(t).limit)?.[1];
	if (!unit || unit.includes(' or ') || t.simulated === null || t.measured === null) return null;
	// a unit that the model files do not know stands in the label
	return { value: t.simulated - t.measured, unit: unit === 'abs.' ? /\(number in ([^)]+)\)/.exec(t.label)?.[1]?.replace(/^inches$/, 'in') ?? unit : unitLabel(unit) };
}

/** The other model of a record that carries the blind (or the corrected) result of this one; null when it has both or none. */
export function counterpart(r: MeasuredRecord, sim: string): { sim: string; kind: 'blind' | 'corrected'; pass: number; graded: number } | null {
	const mine = rowsOf(r, sim), corrected = (s: string) => { const x = rowsOf(r, s); return x.length > 0 && x.every(notBlind); };
	for (const s of r.sims) {
		if (s === sim) continue;
		const g = pointsOf(rowsOf(r, s).filter((t) => t.gated));
		if (mine.length && corrected(sim) && g.length) return { sim: s, kind: 'blind', pass: g.filter((p) => pointStatus(p) === 'pass').length, graded: g.length };
		if (corrected(s) && !mine.some(notBlind)) return { sim: s, kind: 'corrected', pass: 0, graded: 0 };
	}
	return null;
}
