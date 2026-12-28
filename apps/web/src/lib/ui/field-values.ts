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

/** One quantity; a bare number keeps the unit of `prev` when that is {value, unit}. */
export function quantityFromText(s: string, prev: unknown): unknown {
	const t = s.trim();
	if (t === '') return undefined;
	if (NUMBER.test(t)) return isObj(prev) && typeof prev.unit === 'string' ? { value: Number(t), unit: prev.unit } : Number(t);
	return t;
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

const one = (s: string): unknown => (s === '' ? '' : quantityFromText(s, undefined));

/** A whole vector typed in one box; null when the text is a single component. */
export function vectorFromText(s: string): unknown[] | { value: number[]; unit: string } | null {
	const list = pieces(s);
	return list && (sharedUnit(list) ?? list.map(one));
}

/** What the boxes of a vector show: at least `n` of them. `unit`: the common unit of the form {value: [..], unit}. */
export function vectorBoxes(value: unknown, n: number): { parts: unknown[]; unit: string | null } {
	const shared = isObj(value) && Array.isArray(value.value) ? value : null;
	const parts = shared ? [...(shared.value as unknown[])] : Array.isArray(value) ? [...value] : [];
	while (parts.length < n) parts.push('');
	return { parts, unit: shared ? String(shared.unit ?? '') : null };
}

/** The vector after component `i` was typed. */
export function setComponent(value: unknown, i: number, s: string, n: number): unknown {
	const whole = vectorFromText(s);
	if (whole) return whole;
	const t = s.trim(), { parts, unit } = vectorBoxes(value, n);
	if (unit !== null && NUMBER.test(t) && parts.every((p, k) => k === i || typeof p === 'number')) return { value: parts.map((p, k) => (k === i ? Number(t) : p)), unit };
	const own = unit === null ? parts : parts.map((p) => (typeof p === 'number' ? (unit === '1' ? p : `${p} ${unit}`) : p));
	const units = [...new Set(own.flatMap((p, k) => { const c = k !== i && typeof p === 'string' && p ? classifyString(p) : null; return c?.kind === 'literal' && c.unit !== '1' ? [c.unit] : []; }))];
	// a bare number beside components in one unit is in that unit, as written into the box
	own[i] = NUMBER.test(t) && units.length === 1 ? `${t} ${units[0]}` : one(t);
	return own.every((p) => p === '') ? undefined : own;
}

/** A list or another structure as written in the model file. `list`: the field takes a list, brackets may be left out. */
export function structureFromText(s: string, list: boolean): unknown {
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
