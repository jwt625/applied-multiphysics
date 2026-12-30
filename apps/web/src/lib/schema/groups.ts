// SPDX-License-Identifier: GPL-3.0-or-later
// The Settings form of a node as a tree of named groups. Fields the schema requires stand alone; its nested objects are
// groups; the loose optional fields of a node form one group, "Options"; the overrides of a material are grouped by kind
// of property. A group with one field is that field. A group starts open when it holds a set value, a required field or
// an issue, or nothing but groups; an open group shows all its fields.
import { resolveQuantity } from '@amp/spec';
import { quantityLabel, unitLabel } from '../gfx/units.ts';
import { stepForm } from '../ui/step-form.ts';
import type { Field, SchemaWalker } from './form.ts';

export interface Group { /** path in the node, the same for all nodes of a type */ id: string; title: string; tip: string; items: Item[]; required: boolean; pointer: string }
export type Item = { field: Field; group?: undefined } | { group: Group; field?: undefined };

/** Kinds of material properties, in the order shown. Every property of the registry stands in one (test/setting-groups.test.ts). */
export const PROPERTY_GROUPS: Readonly<Record<string, readonly string[]>> = {
	Mechanical: ['rho', 'E', 'nu', 'G', 'C', 'compliance', 'loss_factor', 'C10', 'C01', 'bulk_modulus'],
	Thermal: ['k', 'cp', 'alpha', 'Tg'],
	Electrical: ['eps_r', 'tan_delta', 'sigma', 'rho_e', 'tcr'],
	Magnetic: ['mu_r', 'remanence', 'london_depth'],
	Optical: ['n', 'kappa', 'dndT'],
	'Piezo- and electro-optic': ['e_piezo', 'r_eo', 'p_pe'],
	Fluid: ['c', 'mu'],
	Moisture: ['D_moisture', 'C_sat', 'beta_moisture'],
};

/** groups nested deeper than this are edited as text */
const MAX_DEPTH = 4;
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const within = (p: string, group: string) => p === group || p.startsWith(`${group}/`);
/** outOfPlane -> Out of plane; a symbol such as r_eo stays */
const titleOf = (key: string) => { if (key.includes('_')) return key; const w = key.replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`); return w.charAt(0).toUpperCase() + w.slice(1); };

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

const group = (id: string, title: string, tip: string, items: Item[], pointer: string, required = false): Item[] =>
	items.length > 1 || items[0]?.group ? [{ group: { id, title, tip, items, pointer, required } }] : items;

/** Groups and fields of a node. `material`: the node is a material. */
export function formItems(w: SchemaWalker, data: unknown, node: string, fields: readonly Field[], material = false): Item[] {
	const nested = (fs: readonly Field[], depth: number): Item[] => fs.flatMap((f) => {
		if (f.widget.kind !== 'object' || depth >= MAX_DEPTH) return [{ field: f }];
		const inner = w.fields(data, f.pointer, f.value ?? {}), id = f.pointer.slice(node.length + 1);
		const over = material && id === 'override';
		const items = over ? byKind(nested(inner, depth + 1), id, f.pointer) : nested(inner, depth + 1);
		return group(id, over ? 'Overrides' : titleOf(f.key), over ? 'Values stated here stand in place of the library values' : (f.description ?? f.key), items, f.pointer, f.required);
	});
	const isGroup = (f: Field) => f.widget.kind === 'object';
	// the library reference of a material stands with its id, also while it is empty
	const loose = fields.filter((f) => !f.required && !isGroup(f) && !(material && f.key === 'ref')), few = loose.length < 2;
	const top = nested(fields.filter((f) => few || !loose.includes(f)), 0);
	const options = few ? [] : group('options', 'Options', '', nested(loose, 0), node);
	const single = top.filter((i) => i.field), groups = top.filter((i) => i.group);
	return material ? [...single, ...options, ...groups] : [...single, ...groups, ...options];
}
function byKind(items: Item[], id: string, pointer: string): Item[] {
	const key = (i: Item) => (i.field ?? i.group!).pointer.slice(pointer.length + 1), left = new Set(items);
	const out = Object.entries(PROPERTY_GROUPS).flatMap(([kind, props]) => {
		const mine = props.flatMap((p) => items.find((i) => key(i) === p) ?? []);
		for (const i of mine) left.delete(i);
		return group(`${id}/${kind}`, kind, '', mine, pointer);
	});
	return [...out, ...left];
}

export const fieldsOf = (items: readonly Item[]): Field[] => items.flatMap((i) => (i.field ? [i.field] : fieldsOf(i.group!.items)));
export const groupsOf = (items: readonly Item[]): Group[] => items.flatMap((i) => (i.group ? [i.group, ...groupsOf(i.group.items)] : []));
/** ids of the groups around a pointer, outer first */
export const pathTo = (items: readonly Item[], pointer: string): string[] => items.flatMap((i) => (i.group && fieldsOf([i]).some((f) => within(pointer, f.pointer)) ? [i.group.id, ...pathTo(i.group.items, pointer)] : []));
/** a field by its key, those outside groups first */
export const findField = (items: readonly Item[], key: string): string | null => (items.find((i) => i.field?.key === key) ?? { field: fieldsOf(items).find((f) => f.key === key) }).field?.pointer ?? null;

export const isSet = (f: Field): boolean => f.value !== undefined && !('default' in f.schema && sameValue(f.value, f.schema.default)) && !(isObj(f.value) && !Object.keys(f.value).length);
export const issuesIn = (g: Group, issues: readonly string[]): number => { const fs = fieldsOf(g.items); return issues.filter((p) => fs.some((f) => within(p, f.pointer))).length; };

export function startsOpen(g: Group, issues: readonly string[]): boolean {
	const required = (x: Group): boolean => x.items.some((i) => (i.field ? i.field.required : i.group!.required && required(i.group!)));
	return g.items.every((i) => i.group) || fieldsOf(g.items).some(isSet) || (g.required && required(g)) || issuesIn(g, issues) > 0;
}

/** a value in few words */
export function valueText(v: unknown): string {
	if (isObj(v) && isObj(v.components)) return `${Object.entries(v.components).map(([k, x]) => `${k} ${valueText(x)}`).join(', ')} ${unitLabel(typeof v.unit === 'string' ? v.unit : '')}`.trim();
	if (isObj(v) && 'value' in v) return `${Array.isArray(v.value) ? v.value.join(', ') : String(v.value)} ${unitLabel(typeof v.unit === 'string' ? v.unit : '')}`.trim();
	if (Array.isArray(v) && v.every((x) => typeof x !== 'object')) return v.join(' ');
	return typeof v === 'string' ? quantityLabel(v) : typeof v === 'boolean' ? (v ? 'on' : 'off') : JSON.stringify(v);
}
/** `steps` of a results node goes by what its data has (`word`: Mode, Frequency, Time), counted from 1 */
const named = (word?: string) => (f: Field): string => (word && f.key === 'steps' ? word.toLowerCase() : f.key);
const stepsText = (v: unknown): string => { const s = stepForm(v); return s.kind === 'one' ? String(s.step + 1) : 'text' in s ? s.text : s.kind; };
/** What a closed group says at its right: the values set, their number when they are long, or that it is empty. */
export function summary(g: Group, word?: string): string {
	const name = named(word);
	const set = fieldsOf(g.items).filter(isSet);
	if (!set.length) return g.id === 'options' ? `not set: ${fieldsOf(g.items).map(name).join(', ')}` : 'empty';
	const text = set.map((f) => `${name(f)} = ${name(f) !== f.key ? stepsText(f.value) : valueText(f.value)}`).join(', ');
	return text.length <= 36 ? text : `${set.length} set`;
}
export const groupTip = (g: Group, word?: string): string => `${g.tip ? `${g.tip}\n` : ''}${fieldsOf(g.items).map(named(word)).join(', ')}`;
