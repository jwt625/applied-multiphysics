// SPDX-License-Identifier: GPL-3.0-or-later
// Text typed in a settings field -> value of the model (FieldEditor.svelte). Nothing typed is dropped: what is not a
// number stays as the expression it is, and the check of the model says when it cannot be read.
//   vector: one box per component. A component not typed yet is '' in the model, which the check lists as "no value
//     yet". In {value: [..], unit} an expression turns the vector into a list of quantities, each with its own unit.
//   lists: "1, 2, 5 GHz", "[a, 2*a]" and nested lists as written in the model file; quotes are not needed.
import { classifyString, parseYaml } from '@amp/spec';

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
export const text = (v: unknown): string => (v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v));

/** A list or a value with a unit as it is typed: 32 s, 40 s; the file form stays where the short one would be read as something else. */
export function shownText(v: unknown, list = Array.isArray(v), items?: { dim: string; point: boolean; n: number }): string {
	const plain = (x: unknown): string | null => {
		if (typeof x === 'string') return /^(true|false|null|~|)$/.test(x.trim()) || /^["'#&*!|>%@`{[]|: |\s#/.test(x) ? null : x;
		if (typeof x === 'number') return String(x);
		if (isObj(x) && Object.keys(x).length === 2 && typeof x.value === 'number' && typeof x.unit === 'string') return x.unit === '1' ? String(x.value) : `${x.value} ${x.unit}`;
		if (!Array.isArray(x)) return null;
		const p = x.map(plain);
		return p.includes(null) ? null : `[${p.join(', ')}]`;
	};
	if (typeof v !== 'object' || v === null) return text(v);
	const s = plain(v), forms = s === null ? [] : list && Array.isArray(v) ? [s.slice(1, -1), s] : [s];
	// what is typed again has to mean the same
	const same = (a: unknown, b: unknown): boolean => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => same(x, b[i])) : a === b || (plain(a) !== null && plain(a) === plain(b)));
	return forms.find((t) => t !== '' && same(v, structureFromText(t, list, items))) ?? text(v);
}

/** unit of a literal such as "5 mm" ('' = none, or no literal) */
function unitOf(v: unknown, zeroToo = true): string {
	const c = typeof v === 'string' && v ? classifyString(v) : null;
	return c?.kind === 'literal' && c.unit !== '1' && (zeroToo || c.value !== 0) ? c.unit : '';
}
/** the unit a box states: '' for a pure number or any quantity */
const stated = (dim: string | undefined): string => (!dim || dim === '1' || dim === '*' ? '' : dim);

/** One quantity; a bare number keeps the unit of `prev`, else it is in the unit the box states (`dim`). */
export function quantityFromText(s: string, prev: unknown, dim?: string): unknown {
	const t = s.trim();
	if (t === '') return undefined;
	if (!NUMBER.test(t)) return t;
	if (isObj(prev) && typeof prev.unit === 'string') return { value: Number(t), unit: prev.unit };
	const was = unitOf(prev);
	if (was) return `${t} ${was}`;
	return stated(dim) ? { value: Number(t), unit: stated(dim) } : Number(t);
}

/** What is typed over a formula with a unit beside it. A value with a unit, or a formula that is a quantity by itself (`own`),
 *  takes the place of both: times the old unit it would be something else. */
export function formulaFromText(s: string, prev: { expr: string; unit: string }, own: (t: string) => boolean): unknown {
	const t = s.trim();
	if (t === '') return undefined;
	if (NUMBER.test(t)) return { value: Number(t), unit: prev.unit };
	return unitOf(t) || (t !== prev.expr && own(t)) ? t : { ...prev, expr: t };
}

/** Bare numbers of a list: in the unit of the others when they share one, in the stated one when none has any; 0 always. */
function withUnits(list: unknown[], dim: string | undefined): unknown[] {
	const u = stated(dim);
	if (!u) return list;
	const found = new Set<string>();
	const look = (v: unknown): void => { if (Array.isArray(v)) v.forEach(look); else { const x = unitOf(v, false); if (x) found.add(x); } };
	look(list);
	const unit = found.size > 1 ? '' : ([...found][0] ?? u);
	const put = (v: unknown): unknown => (Array.isArray(v) ? v.map(put) : typeof v === 'number' && (unit || v === 0) ? `${v} ${unit || u}` : v);
	return list.map(put);
}

/** Pieces between the commas (or semicolons) at the outer level; null when there is only one. */
function pieces(s: string): string[] | null {
	const t = s.trim().replace(/^\[([\s\S]*)\]$/, (m, inner: string) => (balanced(inner) ? inner : m));
	const out: string[] = [];
	let depth = 0, from = 0;
	for (let i = 0; i < t.length; i++) {
		const c = t[i]!;
		if ('([{'.includes(c)) depth++;
		else if (')]}'.includes(c)) depth--;
		else if ((c === ',' || c === ';') && depth === 0) { out.push(t.slice(from, i)); from = i + 1; }
	}
	out.push(t.slice(from));
	const list = out.map((x) => x.trim().replace(/^(["'])(.*)\1$/, '$2'));
	return list.length > 1 || t !== s.trim() ? list : null;
}
function balanced(s: string): boolean {
	let d = 0;
	for (const c of s) { if (c === '[') d++; else if (c === ']' && --d < 0) return false; }
	return d === 0;
}

/** "352, 352, 20 um": the unit after the last number holds for all of them, when the others are bare numbers. */
function sharedUnit(list: string[]): { value: number[]; unit: string } | null {
	const last = classifyString(list.at(-1) ?? '');
	if (list.length < 2 || last.kind !== 'literal' || last.unit === '1' || !list.slice(0, -1).every((x) => NUMBER.test(x))) return null;
	return { value: [...list.slice(0, -1).map(Number), last.value], unit: last.unit };
}

/** "all", "off" or names: true, false or a list; and back. */
export function someFromText(s: string): unknown {
	const t = s.trim(), l = t.toLowerCase();
	return t === '' ? undefined : ['all', 'on', 'true', 'yes'].includes(l) ? true : ['off', 'none', 'false', 'no'].includes(l) ? false : t.replace(/[[\]"']/g, ' ').split(/[\s,;]+/).filter(Boolean);
}
export const someText = (v: unknown): string => (v === true ? 'all' : v === false ? 'off' : Array.isArray(v) ? v.join(', ') : text(v));

const one = (s: string): unknown => (s === '' ? '' : quantityFromText(s, undefined));

/** A whole vector typed in one box; null when the text is a single component. */
export function vectorFromText(s: string, dim?: string): unknown[] | { value: number[]; unit: string } | null {
	const list = pieces(s);
	if (!list) return null;
	if (stated(dim) && list.every((x) => NUMBER.test(x))) return { value: list.map(Number), unit: stated(dim) };
	return sharedUnit(list) ?? withUnits(list.map(one), dim);
}

/** What the boxes of a vector show: at least `n` of them. `unit`: the common unit of the form {value: [..], unit}. */
export function vectorBoxes(value: unknown, n: number): { parts: unknown[]; unit: string | null } {
	const shared = isObj(value) && Array.isArray(value.value) ? value : null;
	const parts = shared ? [...(shared.value as unknown[])] : Array.isArray(value) ? [...value] : [];
	while (parts.length < n) parts.push('');
	return { parts, unit: shared ? String(shared.unit ?? '') : null };
}

/** A vector as the list that the model takes where it allows no common unit. */
export const asList = (v: unknown): unknown => (isObj(v) && Array.isArray(v.value) ? v.value.map((x) => (v.unit === undefined || v.unit === '1' ? x : `${String(x)} ${String(v.unit)}`)) : v);

/** The vector after component `i` was typed. */
export function setComponent(value: unknown, i: number, s: string, n: number, dim?: string): unknown {
	const whole = vectorFromText(s, dim);
	if (whole) return whole;
	const t = s.trim(), { parts, unit } = vectorBoxes(value, n);
	if (unit !== null && NUMBER.test(t) && parts.every((p, k) => k === i || typeof p === 'number')) return { value: parts.map((p, k) => (k === i ? Number(t) : p)), unit };
	const own = unit === null ? parts : parts.map((p) => (typeof p === 'number' ? (unit === '1' ? p : `${p} ${unit}`) : p));
	const units = (zeroToo: boolean) => [...new Set(own.flatMap((p, k) => (k === i ? [] : unitOf(p, zeroToo) || [])))];
	// a bare number is in the unit it had, else in the one the other components share (that of a 0 counts last), else in
	// the one the empty box states; it is written into the box
	const near = units(false), all = units(true), was = unitOf(own[i], false);
	const u = was || (near.length === 1 ? near[0]! : near.length ? '' : all.length === 1 && !stated(dim) ? all[0]! : stated(dim));
	own[i] = !NUMBER.test(t) ? one(t) : u ? `${t} ${u}` : Number(t) === 0 && stated(dim) ? `0 ${stated(dim)}` : one(t);
	return own.every((p) => p === '') ? undefined : own;
}

/** The same for a vector of plain numbers, such as a direction: the first number typed sets the others to 0. A box that is
 *  emptied later stays empty, so that the last one takes the vector out of the model. */
export function setNumber(value: unknown, i: number, s: string, n: number, dim?: string): unknown {
	const x = asList(setComponent(value, i, s, n, dim));
	return value === undefined && Array.isArray(x) ? x.map((y) => (y === '' ? 0 : y)) : x;
}

/**
 * A list or another structure as written in the model file. `list`: the field takes a list, brackets may be left out.
 * `items`: what its elements are; a single point may be typed without the outer brackets.
 */
export function structureFromText(s: string, list: boolean, items?: { dim: string; point: boolean; n: number }): unknown {
	const v = readStructure(s, list);
	if (!items || !Array.isArray(v)) return v;
	const leaf = (x: unknown) => typeof x === 'number' || typeof x === 'string';
	return withUnits(items.point && v.length === items.n && v.every(leaf) ? [v] : v, items.dim);
}
function readStructure(s: string, list: boolean): unknown {
	const t = s.trim();
	if (t === '') return undefined;
	const flat = list && !(/^\[[\s\S]*\]$/.test(t) && balanced(t.slice(1, -1))) ? `[${t}]` : t;
	const parts = list ? pieces(flat) : null;
	if (parts && !parts.some((p) => /^[[{]/.test(p))) {
		const kept = parts.filter((p) => p !== ''), shared = sharedUnit(kept);
		return shared ? shared.value.map((v) => `${v} ${shared.unit}`) : kept.map(one);
	}
	// inside a flow list a comma ends a text, so "[0 mm, 1 mm]" needs no quotes
	const y = parseYaml(`v: ${flat}\n`);
	if (!y.issues.length && isObj(y.data)) return y.data.v;
	return t;
}
