// SPDX-License-Identifier: GPL-3.0-or-later
// Whether two models, or two values of them, mean the same: after the spec parser filled in the defaults, entry by entry
// and by id. The order of entries and of names in a selection does not count; what differs is listed by its place.
import { canonicalJson, classifyString, parseYaml, resolveParams, resolveQuantity, sha256Hex, units, validateSpec, type Registry } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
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
const bare = (v: unknown): unknown => { if (isObj(v) && v.unit === '1' && 'value' in v) { const { unit: _u, ...rest } = v; v = rest; } if (!isObj(v) || !('value' in v) || Array.isArray(v.value)) return v; const o = Object.fromEntries(Object.entries(v).filter(([k]) => !TEXTS.includes(k))); return Object.keys(o).length > 1 ? o : o.value; };
/** unit of a material property when none is written */
const baseUnit = (at: string): string => { const p = /\/override\/([^/]+)$/.exec(at)?.[1]; return (p && units0().get(p)) || '1'; };
let known: Map<string, string> | null = null;
const units0 = () => (known ??= new Map(physicsRegistry().list('property').map((r) => [r.type, r.unit ?? '1'])));
/** a value by direction with the unit at each component: {unit: GPa, components: {C11: 160}} is {C11: 160 GPa} */
const spread = (v: unknown, at: string): unknown => { if (!isObj(v) || typeof v.symmetry !== 'string' || !isObj(v.components)) return v; const u = v.unit ?? baseUnit(at); return { symmetry: v.symmetry, components: Object.fromEntries(Object.entries(v.components).map(([k, x]) => [k, typeof x === 'number' && u !== '1' ? { value: x, unit: u } : x])) }; };
/** `table`: drawn parts, for selections */
export function differ(a0: unknown, b0: unknown, at = '', table?: unknown): string[] {
	// one step is the same as a list with that step (post/src/datasets.ts)
	const lone = (v: unknown) => (at.endsWith('/steps') && Array.isArray(v) && v.length === 1 ? v[0] : v), a = spread(list(bare(lone(a0))), at), b = spread(list(bare(lone(b0))), at), say = (x: unknown) => { const s = JSON.stringify(x) ?? 'nothing'; return s.length > 120 ? `${s.slice(0, 120)}...` : s; };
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

/** Two ways of writing one thing made one: a level between two layers is the top of the lower one (geom/src/spec.ts:59-63), and
 *  dispersion without values is dispersion switched on (physics/src/prepare.ts:398-401) */
export function canon(d: O): O {
	for (const f of (Array.isArray(d.geometry?.features) ? d.geometry.features : []) as O[]) {
		const L = f.settings?.layers, up = (at: unknown) => { const id = /^(.+)\.bottom$/.exec(String(at))?.[1], k = id && Array.isArray(L) ? L.findIndex((x: O) => x.id === id) : -1; return k > 0 ? `${L[k - 1].id}.top` : at; };
		if (Array.isArray(f.settings?.map)) for (const m of f.settings.map) if (isObj(m) && m.at !== undefined) m.at = up(m.at);
	}
	for (const p of (Array.isArray(d.physics) ? d.physics : []) as O[]) if (isObj(p.settings?.dispersion) && !Object.keys(p.settings.dispersion).length) p.settings.dispersion = true;
	return d;
}
/** the parts of two models that count; `left`: blocks that are not rebuilt by decision and stand in the original */
export function compareModels(built: string, original: string, reg: Registry, table: unknown): { differ: string[]; left: string[]; valid: boolean } {
	const read = (t: string) => { const d = canon(parseYaml(t).data as O), v = validateSpec(d, reg); return { d: (v.spec ?? d) as O, raw: d, ok: !!v.spec && v.ok }; };
	const a = read(built), b = read(original), out: string[] = [];
	for (const k of ['params', 'geometry', 'materials', 'physics', 'couplings', 'mesh', 'studies', 'results', 'views']) { const none = (x: unknown) => x === undefined || (typeof x === 'object' && !!x && !Object.keys(x).length); if (!none(a.d[k]) || !none(b.d[k])) out.push(...differ(a.d[k], b.d[k], k, table)); }
	const left = ['description', 'provenance', 'assumptions', 'missing'].filter((k) => b.raw[k] !== undefined);
	return { differ: out, left, valid: a.ok };
}

/** Key of everything that enters mesh and solution: every quantity as the number that the engine reads, selections as the
 *  parts they stand for, the order of entries as it is. Texts, sources, views and results are left out. Two models with
 *  one key give the same numbers. */
export async function solveKey(text: string, reg: Registry, table: unknown): Promise<string> {
	const raw = canon(parseYaml(text).data as O), v = validateSpec(raw, reg), d = (v.spec ?? raw) as O, { scope } = resolveParams(d.params ?? {});
	/** the number of a value; a formula keeps its text too, because a sweep changes what it gives */
	const exact = (x: unknown): unknown => {
		if (x === undefined || x === null || typeof x === 'boolean') return x ?? null;
		const t = isObj(x) && typeof x.expr === 'string' ? asText(x) : isObj(x) && typeof x.value === 'string' ? (x.unit && x.unit !== '1' ? `${x.value} ${x.unit}` : x.value) : x;
		try { const q = resolveQuantity(t, scope); if (!q.na) { const n = [q.si, units.formatUnit(q.dim)]; return typeof t === 'string' && classifyString(t).kind !== 'literal' ? [t.replace(/\s+/g, ''), ...n] : n; } } catch { /* a word, or a formula of the coordinates */ }
		return typeof t === 'string' ? t.replace(/\s+/g, '') : t;
	};
	const walk = (x: unknown, at: string): unknown => {
		x = spread(list(bare(x)), at);
		if (Array.isArray(x)) {
			if (x.length && x.every((y) => typeof y === 'string' && KIND.test(y))) return [...new Set([...meaning(table as never, x as string[])].flatMap(([k, p]) => (p.length ? p : [k])))].sort();
			return x.map((y, i) => walk(y, `${at}/${i}`));
		}
		if (isObj(x) && !isQuantity(x)) return Object.fromEntries(Object.entries(x).filter(([k, y]) => !['description', 'label', 'title'].includes(k) && y !== undefined && !(Array.isArray(y) && !y.length)).map(([k, y]) => [k, walk(y, `${at}/${k}`)]));
		return exact(x);
	};
	return sha256Hex(canonicalJson(Object.fromEntries(['params', 'geometry', 'materials', 'physics', 'couplings', 'mesh', 'studies'].map((k) => [k, walk(d[k] && Object.keys(d[k]).length ? d[k] : null, k)]))));
}
