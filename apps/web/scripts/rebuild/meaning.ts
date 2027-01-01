// SPDX-License-Identifier: GPL-3.0-or-later
// Whether two models, or two values of them, mean the same: after the spec parser filled in the defaults, entry by entry
// and by id. The order of entries and of names in a selection does not count; what differs is listed by its place.
import { classifyString, parseYaml, resolveQuantity, units, validateSpec, type Registry } from '@amp/spec';
import { meaning } from '../../src/lib/state/pick.ts';
import type { O } from './page.ts';

const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const KIND = /^(dom|bnd|edg|pnt):/;
/** "(a + 1)*1[K]" for {expr: a + 1, unit: K}: the form that a field takes */
export const asText = (v: O): string => `(${v.expr})${v.unit && v.unit !== '1' ? `*1[${v.unit}]` : ''}`;
/** one value in one form: a literal as its SI number and dimension, anything else as text */
function plain(v: unknown): string {
	if (isObj(v) && typeof v.expr === 'string' && Object.keys(v).every((k) => ['expr', 'unit'].includes(k))) v = asText(v);
	if (isObj(v) && typeof v.value === 'string') v = v.unit && v.unit !== '1' ? `${v.value} ${v.unit}` : v.value;
	if (v === undefined || v === null || typeof v === 'boolean') return String(v);
	if (typeof v === 'number' || (isObj(v) && typeof v.value === 'number') || (typeof v === 'string' && classifyString(v).kind === 'literal')) try { const q = resolveQuantity(v, new Map()); if (!q.na) return `${Number(q.si.toPrecision(13))} ${units.formatUnit(q.dim)}`; } catch { /* a word */ }
	return typeof v === 'string' ? v.replace(/\s+/g, '') : JSON.stringify(v);
}
const isQuantity = (v: unknown) => !isObj(v) || (Object.keys(v).every((k) => ['value', 'unit'].includes(k)) && !Array.isArray(v.value)) || (typeof v.expr === 'string' && Object.keys(v).length <= 2);
const list = (v: unknown): unknown => (isObj(v) && Array.isArray(v.value) && Object.keys(v).every((k) => ['value', 'unit'].includes(k)) ? v.value.map((x: unknown) => ({ value: x, unit: v.unit ?? '1' })) : v);

/** keys that are texts for people or sources: not rebuilt by decision */
export const TEXTS = ['description'];
/** a value without the text that stands beside it: {value: 1.2, description: ...} is 1.2 */
const bare = (v: unknown): unknown => { if (!isObj(v) || !('value' in v) || !TEXTS.some((k) => k in v)) return v; const o = Object.fromEntries(Object.entries(v).filter(([k]) => !TEXTS.includes(k))); return Object.keys(o).length > 1 ? o : o.value; };
/** `table`: drawn parts, for selections */
export function differ(a0: unknown, b0: unknown, at = '', table?: unknown): string[] {
	// one step is the same as a list with that step (post/src/datasets.ts)
	const lone = (v: unknown) => (at.endsWith('/steps') && Array.isArray(v) && v.length === 1 ? v[0] : v), a = list(bare(lone(a0))), b = list(bare(lone(b0))), say = (x: unknown) => { const s = JSON.stringify(x) ?? 'nothing'; return s.length > 120 ? `${s.slice(0, 120)}...` : s; };
	const no = () => [`${at}: ${say(a0)} instead of ${say(b0)}`];
	if (Array.isArray(a) && Array.isArray(b)) {
		if ([...a, ...b].length && [...a, ...b].every((x) => typeof x === 'string' && KIND.test(x))) {
			const say2 = (l: string[]) => (table ? [...new Set([...meaning(table as never, l)].flatMap(([k, v]) => (v.length ? v : [k])))] : l).sort().join(' ');
			return say2(a as string[]) === say2(b as string[]) ? [] : no();
		}
		const byId = [...a, ...b].length && [...a, ...b].every((x) => isObj(x) && typeof x.id === 'string');
		if (byId) {
			const ids = [...new Set([...b, ...a].map((x) => (x as O).id as string))];
			return ids.flatMap((id) => { const x = a.find((y) => (y as O).id === id), y = b.find((z) => (z as O).id === id); return !x ? [`${at}/${id}: missing`] : !y ? [`${at}/${id}: not in the original`] : differ(x, y, `${at}/${id}`, table); });
		}
		return a.length === b.length ? a.flatMap((x, i) => differ(x, b[i], `${at}/${i}`, table)) : no();
	}
	if (isObj(a) && isObj(b) && !(isQuantity(a) && isQuantity(b))) {
		// a parameter: its number with its unit is one value, text and range stand beside it
		if ('value' in a && 'value' in b) { const split = ({ value, unit, ...more }: O) => [{ value, ...(unit === undefined ? {} : { unit }) }, more] as const, [p, q] = [split(a), split(b)]; return [...differ(p[0], q[0], at, table), ...differ(p[1], q[1], at, table)]; }
		return [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !TEXTS.includes(k)).flatMap((k) => {
			const empty = (x: unknown) => x === undefined || (Array.isArray(x) && !x.length) || (isObj(x) && !Object.keys(x).length);
			return empty(a[k]) && empty(b[k]) ? [] : differ(a[k], b[k], `${at}/${k}`, table);
		});
	}
	return plain(a) === plain(b) ? [] : no();
}
export const same = (a: unknown, b: unknown, table?: unknown): boolean => !differ(a, b, '', table).length;

/** the parts of two models that count; `left`: blocks that are not rebuilt by decision and stand in the original */
export function compareModels(built: string, original: string, reg: Registry, table: unknown): { differ: string[]; left: string[]; valid: boolean } {
	const read = (t: string) => { const d = parseYaml(t).data as O, v = validateSpec(d, reg); return { d: (v.spec ?? d) as O, raw: d, ok: !!v.spec && v.ok }; };
	const a = read(built), b = read(original), out: string[] = [];
	for (const k of ['params', 'geometry', 'materials', 'physics', 'couplings', 'mesh', 'studies', 'results', 'views']) out.push(...differ(a.d[k], b.d[k], k, table));
	const left = ['description', 'provenance', 'assumptions', 'missing'].filter((k) => b.raw[k] !== undefined);
	return { differ: out, left, valid: a.ok };
}
