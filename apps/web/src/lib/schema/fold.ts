// SPDX-License-Identifier: GPL-3.0-or-later
// Which fields of a settings form are in view and which fold into the "N more" row at the end of their group. In view:
// required fields, fields with a value other than the schema default, fields with an issue, and fields in `kept` (shown
// earlier or pointed at while the same node is selected). A group is in view when it is required or one of its fields is.
import { resolveQuantity } from '@amp/spec';
import type { Field, SchemaWalker } from './form';

export interface FoldView {
	/** pointers with an issue */
	issues: readonly string[];
	/** pointers that stay in view (and with them the groups around them) */
	kept?: ReadonlySet<string>;
}
/** groups nested deeper than this are edited as text (Settings.svelte) */
export const MAX_DEPTH = 4;

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const within = (p: string, group: string) => p === group || p.startsWith(`${group}/`);
const covers = (pointer: string, ps: Iterable<string>): boolean => { for (const p of ps) if (within(p, pointer)) return true; return false; };

/** the same value: "5 mm" is {value: 0.005, unit: m}. An expression over parameters equals only the same expression */
export function sameValue(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (a === undefined || b === undefined || a === null || b === null) return false;
	if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
	if (Array.isArray(a) || Array.isArray(b) || typeof a === 'boolean' || typeof b === 'boolean') return false;
	const quantity = (x: unknown) => { try { const r = resolveQuantity(x, new Map()); return r.na ? null : r; } catch { return null; } };
	const qa = quantity(a), qb = quantity(b);
	if (qa && qb) return qa.dim.every((d, i) => d === qb.dim[i]) && Math.abs(qa.si - qb.si) <= 1e-12 * Math.max(Math.abs(qa.si), Math.abs(qb.si));
	if (!isObj(a) || !isObj(b)) return false;
	const ka = Object.keys(a);
	return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && sameValue(a[k], b[k]));
}

export const isGroup = (f: Field, depth: number): boolean => f.widget.kind === 'object' && depth < MAX_DEPTH;
/** fields of a group of the form */
export const groupFields = (w: SchemaWalker, data: unknown, f: Field): Field[] => w.fields(data, f.pointer, f.value ?? {});

export function inView(w: SchemaWalker, data: unknown, f: Field, depth: number, v: FoldView): boolean {
	if (f.required || covers(f.pointer, v.issues) || (v.kept && covers(f.pointer, v.kept))) return true;
	if (f.value === undefined) return false;
	if ('default' in f.schema && sameValue(f.value, f.schema.default)) return false;
	if (!isGroup(f, depth)) return true;
	return Object.keys(isObj(f.value) ? f.value : {}).length > 0 && groupFields(w, data, f).some((c) => inView(w, data, c, depth + 1, v) && c.value !== undefined);
}

/** Pointers of the fields in view, groups included: what `kept` takes up while the node stays selected. */
export function pointersInView(w: SchemaWalker, data: unknown, fields: readonly Field[], v: FoldView, depth = 0): string[] {
	return fields.filter((f) => inView(w, data, f, depth, v)).flatMap((f) => [f.pointer, ...(isGroup(f, depth) ? pointersInView(w, data, groupFields(w, data, f), v, depth + 1) : [])]);
}

/** Pointer of the first field with this key in the form (outer groups first), or null. */
export function findField(w: SchemaWalker, data: unknown, fields: readonly Field[], key: string, depth = 0): string | null {
	const hit = fields.find((f) => f.key === key);
	if (hit) return hit.pointer;
	for (const f of fields) if (isGroup(f, depth)) { const p = findField(w, data, groupFields(w, data, f), key, depth + 1); if (p) return p; }
	return null;
}
