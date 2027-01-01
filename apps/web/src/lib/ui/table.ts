// SPDX-License-Identifier: GPL-3.0-or-later
// Which lists of the model are edited as a table, and how a cell and its text belong together (TableField.svelte).
import { classifyString, units } from '@amp/spec';
import type { Field } from '../schema/form';
import { cellsOf, pasted, type Pasted } from '../state/rows-ops';
import { plus, sumOf, textOf, times } from '../state/formula';
import { quantityFromText, setComponent, text, vectorBoxes } from './field-values';

type O = Record<string, unknown>;
export type From = Array<number | null>;
export interface Edited { rows: unknown[]; from: From }
/** the new rows from those of the moment the edit is applied; null = nothing to do */
export type RowsEdit = (rows: readonly unknown[]) => Edited | null;

export interface Column {
	head: string; tip: string;
	/** share of the width */ w: number;
	/** where its value stands below the row */ at: string;
	/** its cells hold words, not numbers */ word?: boolean;
	/** unit of a bare number when no other cell has one; '' = a number or a word */ unit: string;
	read(row: unknown): string;
	/** the value to resolve for the tooltip; undefined = a word */ value(row: unknown): unknown;
	write(row: unknown, s: string): unknown;
}
export interface Table { kind: 'points' | 'layers' | 'path'; one: string; columns: Column[]; /** keys of a row that have no column */ shown: ReadonlySet<string> }

const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const said = (v: unknown): string => (isObj(v) && 'unit' in v && !Array.isArray(v.value) ? `${text(v.value)} ${text(v.unit)}` : text(v));
const put = (row: unknown, key: string, v: unknown): O => { const { [key]: _was, ...rest } = isObj(row) ? row : {}; return v === undefined ? rest : isObj(row) && key in row ? { ...row, [key]: v } : { ...rest, [key]: v }; };
const words = (s: string) => s.split(/[\s,;]+/).filter(Boolean);

export function tableOf(f: Field, o: { dim: number; names?: readonly string[] }): Table | null {
	const w = f.widget;
	if (f.value !== undefined && !Array.isArray(f.value)) return null;
	if (w.kind !== 'snippet' && w.kind !== 'rows') return null;
	if (w.kind === 'snippet' && w.items?.point) {
		// a moved level of an extrusion: where a wall is drawn, and where it is at this level or how much the level rises there
		const level = /\/settings\/map\/\d+\/([xyz])$/.exec(f.pointer)?.[1], across = level === 'y' ? 'y' : 'x';
		const n = w.items.n ?? (level ? 2 : o.dim), dim = w.items.dim;
		const rows = (f.value ?? []) as unknown[];
		if (!rows.every((r) => vectorBoxes(r, n).parts.length === n && (Array.isArray(r) || isObj(r)))) return null;
		const heads = level ? [`drawn ${across}`, level === 'z' ? 'rise' : `${level} here`] : (o.names ?? ['x', 'y', 'z']);
		const tips = level ? [`${across} in the sketch`, level === 'z' ? 'how much the level rises there' : `${level} of the same wall at this level`] : heads.map((h) => `${h} of the point`);
		return { kind: 'points', one: 'point', shown: new Set(), columns: Array.from({ length: n }, (_, i): Column => ({
			head: heads[i] ?? String(i + 1), tip: `${tips[i] ?? i + 1}: a number with a unit, or a formula`, w: 1, at: `/${i}`, unit: dim === '1' || dim === '*' ? '' : dim,
			read: (r) => { const v = vectorBoxes(r, n), p = v.parts[i]; return v.unit !== null && typeof p === 'number' ? `${p} ${v.unit}` : said(p); },
			value: (r) => { const v = vectorBoxes(r, n), p = v.parts[i]; return p === '' ? undefined : v.unit !== null && typeof p === 'number' ? { value: p, unit: v.unit } : p; },
			// a comma is no separator here: a whole vector is pasted, not typed into one cell
			write: (r, s) => (s.trim() === '' ? vectorBoxes(r, n).parts.map((p, k) => (k === i ? '' : p)) : (setComponent(r, i, s.trim(), n, dim) ?? Array(n).fill('')))
		})) };
	}
	const it = f.schema.items as O | undefined, props = isObj(it?.properties) ? it!.properties as O : null;
	const quantity = (key: string, head: string, tip: string, unit: string, w = 1): Column => ({ head, tip, w, at: `/${key}`, unit, read: (r) => said(isObj(r) ? r[key] : undefined), value: (r) => (isObj(r) ? r[key] : undefined), write: (r, s) => put(r, key, quantityFromText(s, isObj(r) ? r[key] : undefined, unit || '1')) });
	if (f.key === 'layers' && /^\/geometry\/features\/\d+\/settings\/layers$/.test(f.pointer)) return { kind: 'layers', one: 'layer', shown: new Set(['id', 'thickness', 'sketch', 'nz']), columns: [
		{ head: 'name', tip: 'name of the layer, a part of the names of its bodies; without one it is L and its number', w: 0.9, word: true, at: '/id', unit: '', read: (r) => (isObj(r) ? text(r.id) : ''), value: () => undefined, write: (r, s) => put(r, 'id', s.trim() || undefined) },
		quantity('thickness', 'thickness', 'height of the layer: a length or a formula', 'm'),
		{ head: 'sketches', tip: 'shapes that this layer extrudes, with spaces between them; they stand above the extrusion', w: 1.3, word: true, at: '/sketch', unit: '', read: (r) => (isObj(r) && Array.isArray(r.sketch) ? r.sketch.join(' ') : ''), value: () => undefined, write: (r, s) => put(r, 'sketch', words(s).length ? words(s) : undefined) },
		quantity('nz', 'cells', 'mesh cells through the layer: a whole number or a formula; empty = found from the mesh size', '', 0.6)
	] };
	if (f.key === 'kPath' || (props && Object.keys(props).length === 2 && 'label' in props && 'k' in props)) return { kind: 'path', one: 'point', shown: new Set(['label', 'k']), columns: [
		{ head: 'label', tip: 'what stands at this point of the axis', w: 1, word: true, at: '/label', unit: '', read: (r) => (isObj(r) ? text(r.label) : ''), value: () => undefined, write: (r, s) => put(r, 'label', s.trim() || undefined) },
		{ head: 'k', tip: 'components along the periodic directions, in units of 2 pi over the period, with spaces between them', w: 1.2, at: '/k', unit: '', read: (r) => (isObj(r) && Array.isArray(r.k) ? r.k.join(' ') : ''), value: () => undefined, write: (r, s) => put(r, 'k', words(s).length ? words(s).map((x) => (NUMBER.test(x) ? Number(x) : x)) : undefined) }
	] };
	return null;
}

/** names of the parameters with the unit each is given in ('' = not known) */
export type Names = ReadonlyMap<string, string>;
const fits = (a: string, b: string): boolean => { try { return units.dimEq(units.parseUnit(a).dim, units.parseUnit(b).dim); } catch { return false; } };
/** The unit of a bare number typed into a cell: its own, that of the nearest cell above, of any other cell, that of a
 *  parameter in the formulas of the table, of any parameter of this kind; '' = none of them. */
export function unitFor(t: Table, rows: readonly unknown[], r: number, c: number, names: Names = new Map()): string {
	const u = (row: unknown, k: number) => { const s = t.columns[k]!.read(row), q = s ? classifyString(s) : null; return q?.kind === 'literal' && q.unit !== '1' ? { unit: q.unit, zero: q.value === 0 } : null; };
	if (!t.columns[c]!.unit) return '';
	const own = r < rows.length ? u(rows[r], c) : null;
	if (own && !own.zero) return own.unit;
	const order = [...Array.from({ length: Math.min(r, rows.length) }, (_, i) => Math.min(r, rows.length) - 1 - i), ...Array.from({ length: Math.max(0, rows.length - r - 1) }, (_, i) => r + 1 + i)];
	let zero = own?.unit ?? '';
	for (const k of [c, ...t.columns.keys()]) if (t.columns[k]!.unit) for (const i of order) { const x = u(rows[i], k); if (x && !x.zero) return x.unit; zero ||= x?.unit ?? ''; }
	const kind = t.columns[c]!.unit, used = rows.flatMap((row) => t.columns.flatMap((x) => (x.unit ? (x.read(row).match(/[A-Za-z_]\w*/g) ?? []) : [])));
	return zero || [...used, ...names.keys()].map((n) => names.get(n) ?? '').find((u) => u && fits(u, kind)) || '';
}
const same = (n: number): From => Array.from({ length: n }, (_, i) => i);
const withUnit = (s: string, unit: string) => (unit && NUMBER.test(s.trim()) ? `${Number(s)} ${unit}` : s);

export const typeCell = (t: Table, r: number, c: number, s: string, names?: Names): RowsEdit => (rows) => {
	const out = [...rows], from = same(rows.length), at = Math.min(r, rows.length);
	if (at === rows.length) from.push(null);
	out[at] = t.columns[c]!.write(rows[at], withUnit(s, unitFor(t, rows, at, c, names)));
	return { rows: out, from };
};
export const pasteCells = (t: Table, r: number, c: number, cells: readonly string[][], names?: Names): RowsEdit => (rows) => {
	const at = Math.min(r, rows.length), unit = t.columns.map((_, k) => unitFor(t, rows, at, k, names));
	const out = pasted(rows as unknown[], cells, at, c, t.columns.length, (row, k, s) => t.columns[k]!.write(row, withUnit(s, unit[k]!)));
	return { rows: out, from: [...same(rows.length), ...Array<null>(out.length - rows.length).fill(null)] };
};
export const insertRow = (r: number, row: unknown): RowsEdit => (rows) => { const at = Math.min(r, rows.length); return { rows: [...rows.slice(0, at), row, ...rows.slice(at)], from: [...same(at), null, ...same(rows.length).slice(at)] }; };
export const removeRow = (r: number): RowsEdit => (rows) => (r < rows.length ? { rows: rows.filter((_, i) => i !== r), from: same(rows.length).filter((i) => i !== r) } : null);
export const moveRow = (r: number, by: -1 | 1): RowsEdit => (rows) => {
	const to = r + by, out = [...rows], from = same(rows.length);
	if (r >= rows.length || to < 0 || to >= rows.length) return null;
	[out[r], out[to]] = [out[to], out[r]]; [from[r], from[to]] = [from[to]!, from[r]!];
	return { rows: out, from };
};
export const pasteText = (t: Table, c: number, s: string, names: Names): Pasted | null => cellsOf(s, t.columns.slice(c).map((x) => ({ head: x.head, number: !x.word })), new Set(names.keys()));
/** What a row put in at `r` starts with: the point halfway to its neighbours, or a layer like the one it goes before. */
export function between(t: Table, rows: readonly unknown[], r: number): unknown {
	const a = rows[r - 1], b = rows[r];
	if (t.kind === 'points') {
		const at = (row: unknown, c: Column) => sumOf(c.value(row));
		const mid = a !== undefined && b !== undefined ? t.columns.map((c, k) => {
			const p = at(a, c), q = at(b, c), s = p && q ? textOf(times(plus(p, q), 0.5), c.unit || '1') : null;
			// parts that cancel leave a zero without a unit of its own: that of the table
			return s && /^0 /.test(s) ? `0 ${unitFor(t, rows, r, k) || c.unit || '1'}` : s;
		}) : null;
		return mid && mid.every((x) => x !== null) ? mid : structuredClone(b ?? a ?? t.columns.map(() => ''));
	}
	if (t.kind === 'path') return {};
	const like = b ?? a;
	return isObj(like) ? { ...('thickness' in like ? { thickness: like.thickness } : {}), ...('sketch' in like ? { sketch: structuredClone(like.sketch) } : {}) } : {};
}
