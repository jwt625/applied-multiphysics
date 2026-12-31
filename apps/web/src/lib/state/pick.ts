// SPDX-License-Identifier: GPL-3.0-or-later
// Picking for a selection field, pure (DevLog-089 s.9): what a stored name stands for on the drawn geometry, what a
// click adds and takes away, the outside faces of a body, and what the other entries of the same list hold already.
import type { Mesh } from '@amp/spec/types';
import { resolveEntityIds } from '@amp/geom';
import type { Level } from '../post/entities.ts';
import { arr, getKeys, isObj, keysAt, str, type O } from './edit-base.ts';

const KEY = { dom: 'domains', bnd: 'boundaries', edg: 'edges', pnt: 'points' } as const;
type Table = Mesh['entities'];
export const kindOf = (id: string): Level | null => (/^(dom|bnd|edg|pnt):/.exec(id)?.[1] as Level | undefined) ?? null;
export const listAt = (data: unknown, pointer: string): string[] => { const k = keysAt(data, pointer); return k ? arr(getKeys(data, k)).filter((x): x is string => typeof x === 'string') : []; };

/** what each stored name stands for: ids of the drawn parts; none for a name that fits nothing */
export function meaning(t: Table | null | undefined, ids: readonly string[]): Map<string, string[]> {
	const out = new Map<string, string[]>();
	for (const x of ids) { const l = kindOf(x), k = l && KEY[l], L = k ? (t?.[k] ?? []) : []; out.set(x, k && t ? resolveEntityIds(t as Parameters<typeof resolveEntityIds>[0], k, [x]).indices.map((i) => L[i]!.id) : []); }
	return out;
}

/** The name to store for a drawn part. Solids are cut at every height where one of them ends, and the parts are counted by
 *  these heights (`cyl.side.z1`), so another body can change the count. The name of the shape itself stays, and is taken
 *  whenever it stands for this part alone. */
export function lastingName(t: Table | null | undefined, id: string): string {
	const l = kindOf(id), e = l && t?.[KEY[l]]?.find((x) => x.id === id) as { parent?: string[]; ancestors?: string[] } | undefined, own = id.split('.')[0]!.replace(/#\d+$/, '');
	if (!e || !l) return id;
	const fit = [...new Set([...(e.parent ?? []), ...(e.ancestors ?? [])])].filter((p) => p !== id && p.split('.')[0] === own && meaning(t, [p]).get(p)!.length === 1);
	return fit.sort((a, b) => a.length - b.length)[0] ?? id;
}

export interface Change { add: string[]; remove: string[] }
/** Take parts into a selection, or out of it. A name that stands for several parts gives way to the ones that stay. */
export function change(t: Table | null | undefined, stored: readonly string[], parts: readonly string[], on: boolean): Change {
	const m = meaning(t, stored), held = new Set([...m.values()].flat());
	if (on) return { add: parts.filter((p) => !held.has(p) && !stored.includes(p)), remove: [] };
	const go = new Set(parts), remove = stored.filter((x) => go.has(x) || m.get(x)!.some((p) => go.has(p)));
	const kept = new Set(stored.filter((x) => !remove.includes(x)).flatMap((x) => m.get(x)!));
	return { remove, add: [...new Set(remove.flatMap((x) => m.get(x)!))].filter((p) => !go.has(p) && !kept.has(p)) };
}

/** entries beside the one at `pointer` that hold parts in the same way: conditions of its physics, or other materials */
export function siblings(data: unknown, pointer: string): O[] {
	const m = /^(\/physics\/\d+\/bcs|\/materials|\/mesh\/refine)\/(\d+)\/select$/.exec(pointer);
	if (!m) return [];
	const k = keysAt(data, m[1]!);
	return k ? arr(getKeys(data, k)).filter((x, i): x is O => i !== Number(m[2]) && isObj(x)) : [];
}
export function heldByOthers(data: unknown, t: Table | null | undefined, pointer: string): Set<string> {
	return new Set(siblings(data, pointer).filter((x) => x.enabled !== false).flatMap((x) => [...meaning(t, arr(x.select).filter((s): s is string => typeof s === 'string')).values()].flat()));
}

/** Faces around the solved bodies: exactly one of the bodies beside them belongs to the physics (all bodies when it says none). */
export function outsideFaces(data: unknown, t: Table, bodiesOf: readonly number[][], pointer: string): string[] {
	const m = /^\/physics\/(\d+)\//.exec(pointer), own = m ? listAt(data, `/physics/${m[1]}/select`) : [];
	const set = new Set([...meaning(t, own).values()].flat()), all = !set.size;
	return t.boundaries.filter((_, i) => (bodiesOf[i] ?? []).filter((d) => all || set.has(t.domains[d]?.id ?? '')).length === 1).map((b) => b.id);
}
/** those of one body */
export function facesOfBody(t: Table, bodiesOf: readonly number[][], outside: readonly string[], body: string): string[] {
	const d = t.domains.findIndex((x) => x.id === body), on = new Set(outside);
	return d < 0 ? [] : t.boundaries.filter((b, i) => on.has(b.id) && bodiesOf[i]?.includes(d)).map((b) => b.id);
}

export interface SameAs { label: string; ids: string[] }
/** Selections elsewhere in the model that fit a field of these kinds, each list once. */
export function sameAs(data: unknown, pointer: string, kinds: readonly string[]): SameAs[] {
	const out: SameAs[] = [], seen = new Set([[...listAt(data, pointer)].sort().join(' ')]);
	const take = (label: string, v: unknown, at: string) => {
		const ids = arr(v).filter((x): x is string => typeof x === 'string'), key = [...ids].sort().join(' ');
		if (at === pointer || !ids.length || seen.has(key) || !ids.every((x) => kinds.includes(kindOf(x) ?? ''))) return;
		seen.add(key); out.push({ label, ids });
	};
	if (!isObj(data)) return out;
	arr(data.materials).forEach((m, i) => isObj(m) && take(`material ${str(m.id)}`, m.select, `/materials/${i}/select`));
	arr(data.physics).forEach((p, i) => {
		if (!isObj(p)) return;
		take(str(p.id), p.select, `/physics/${i}/select`);
		arr(p.bcs).forEach((b, j) => isObj(b) && take(`${str(b.id)} of ${str(p.id)}`, b.select, `/physics/${i}/bcs/${j}/select`));
	});
	return out;
}

/** the name of a shape without the number of the piece (`#2`) or of the height (`.z1`); null for a name without one */
export const wholeOf = (id: string): string | null => { const b = id.replace(/#\d+$/, '').replace(/\.z\d+(?=\.|$)/, ''); return b === id ? null : b; };
/** Numbered names in use whose shape has another number of pieces than before: they can mean another piece now. */
export function movedPieces(before: ReadonlyMap<string, number>, now: ReadonlyMap<string, number>, used: Iterable<string>): string[] {
	return [...new Set(used)].filter((x) => { const w = wholeOf(x), a = w === null ? undefined : before.get(w); return a !== undefined && a !== (now.get(w!) ?? 0); });
}
/** number of pieces per name that was cut */
export function pieceCounts(t: Table): Map<string, number> {
	const out = new Map<string, number>();
	for (const L of [t.domains, t.boundaries, t.edges ?? [], t.points ?? []]) for (const e of L) { const w = wholeOf(e.id); if (w !== null) out.set(w, (out.get(w) ?? 0) + 1); }
	return out;
}
/** every name of a part that the model stores */
export function usedNames(data: unknown, out: string[] = []): string[] {
	if (typeof data === 'string') { if (kindOf(data)) out.push(data); } else if (Array.isArray(data)) for (const x of data) usedNames(x, out);
	else if (isObj(data)) for (const [k, v] of Object.entries(data)) if (!['views', 'provenance', 'assumptions', 'missing', 'title', 'description', 'label'].includes(k)) usedNames(v, out);
	return out;
}
