// SPDX-License-Identifier: GPL-3.0-or-later
// Picking for a selection field, pure (DevLog-089 s.9): what a stored name stands for on the drawn geometry, what a
// click adds and takes away, the outside faces of a body, and what the other entries of the same list hold already.
import type { Mesh } from '@amp/spec/types';
import { resolveEntityIds } from '@amp/geom';
import type { Level } from '../post/entities.ts';
import { arr, getKeys, insideCopy, isObj, keysAt, selPieces, str, type Arrays, type O } from './edit-base.ts';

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
	const l = kindOf(id), e = l && t?.[KEY[l]]?.find((x) => x.id === id) as { parent?: string[]; ancestors?: string[] } | undefined, own = id.split('.')[0]!.replace(/#\d+$/, ''), copy = /^\w+:[^.&]+(?:\.\d+)+(?=[.&#]|$)/.exec(id)?.[0];
	if (!e || !l) return id;
	// `teeth.top` is every copy as soon as the array has more than one: the number stays
	const mine = (p: string) => !copy || (p.startsWith(copy) && !/^\d/.test(p.slice(copy.length)));
	const fit = [...new Set([...(e.parent ?? []), ...(e.ancestors ?? [])])].filter((p) => p !== id && p.split('.')[0] === own && mine(p) && meaning(t, [p]).get(p)!.length === 1);
	return fit.sort((a, b) => a.length - b.length)[0] ?? id;
}

/** A name of an array in words: 'teeth.top, copy 3', 'teeth.top, all copies'; null for other names. `used`: shapes that an array repeats. */
export function copyWords(A: Arrays, used: ReadonlySet<string>, id: string): string | null {
	const s = selPieces(id), p = s?.pieces[0];
	if (!s || s.pieces.length > 1 || !p || !(A.has(p) || used.has(p))) return null;
	const n = A.has(p) ? (/^(?:\.\d+)+/.exec(insideCopy(A, p, s.subs[0]!).before)?.[0] ?? '') : '';
	return `${p}${s.rest.slice(n.length)}, ${n ? `copy ${n.slice(1).replaceAll('.', ', ')}` : 'all copies'}`;
}
/** For names of single copies in a list: the list with the name of all copies in their place. */
export function allCopies(A: Arrays, list: readonly string[]): SameAs[] {
	const whole = (x: string) => { const s = selPieces(x), p = s?.pieces[0], n = s?.pieces.length === 1 && p && A.has(p) ? /^(?:\.\d+)+/.exec(s.rest)?.[0] : undefined; return n ? `${s!.kind}:${p}${s!.rest.slice(n.length)}` : null; };
	return [...new Set(list.map(whole))].filter((x): x is string => x !== null).map((w) => ({ label: w.replace(/^\w+:/, ''), ids: [...new Set(list.map((x) => (whole(x) === w ? w : x)))] }));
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

/** drawn parts that stored names stand for */
export const covered = (t: Table | null | undefined, ids: readonly string[]): Set<string> => new Set([...meaning(t, ids).values()].flat());

/** Names added to a list: one whose parts are all in it already is left out (`had`), and the name of a whole takes the
 *  place of the names of its parts. */
export function merged(t: Table | null | undefined, stored: readonly string[], more: readonly string[]): { ids: string[]; had: string[] } {
	let ids = [...stored];
	const had: string[] = [];
	for (const x of new Set(more)) {
		const parts = meaning(t, [x]).get(x)!, held = covered(t, ids);
		if (ids.includes(x) || (parts.length && parts.every((p) => held.has(p)))) { had.push(x); continue; }
		const m = meaning(t, ids);
		ids = [...ids.filter((y) => !m.get(y)!.length || !m.get(y)!.every((p) => parts.includes(p))), x];
	}
	return { ids, had };
}

/** A click carried out on a list: `also` = parts that come along because the name of a taken one stands for them too
 *  (overlapping shapes), `stuck` = the name that keeps parts which were to go; the list is then unchanged. */
export function carry(t: Table | null | undefined, stored: readonly string[], parts: readonly string[], on: boolean): { ids: string[]; also: string[]; stuck: string | null } {
	const x = change(t, stored, parts, on), ids = [...new Set([...stored.filter((y) => !x.remove.includes(y)), ...x.add.map((y) => lastingName(t, y))])];
	const was = covered(t, stored), now = meaning(t, ids);
	if (!on) { const hold = ids.find((y) => now.get(y)!.some((p) => parts.includes(p))); if (hold) return { ids: [...stored], also: [], stuck: hold }; }
	return { ids, also: on ? [...new Set([...now.values()].flat())].filter((p) => !was.has(p) && !parts.includes(p)) : [], stuck: null };
}
/** the parts whose names stand for nothing another entry holds */
export function clearOf(t: Table | null | undefined, parts: readonly string[], held: ReadonlySet<string>): string[] {
	return parts.filter((p) => !held.has(p) && ![...covered(t, [lastingName(t, p)])].some((x) => held.has(x)));
}

// ---- the entry a selection belongs to, also after its list has changed
const keyOf = (e: unknown): string => (isObj(e) && typeof e.id === 'string' && e.id ? `id ${e.id}` : JSON.stringify(isObj(e) ? { ...e, select: undefined } : e));
/** a place in the model with the entries of every list on the way to it */
export interface Track { pointer: string; levels: Array<{ index: number; keys: string[] }> }
export function track(data: unknown, pointer: string): Track {
	const levels: Track['levels'] = [];
	let at = data;
	for (const raw of pointer.split('/').slice(1)) {
		if (Array.isArray(at) && /^\d+$/.test(raw)) levels.push({ index: Number(raw), keys: at.map(keyOf) });
		at = (at as Record<string, unknown> | null | undefined)?.[raw.replace(/~1/g, '/').replace(/~0/g, '~')];
	}
	return { pointer, levels };
}
/** Where the entry is now: by its id (without one: by what it says), or in its place when only itself was edited or
 *  renamed. null: it is gone. */
export function follow(data: unknown, t: Track): string | null {
	const seg = t.pointer.split('/').slice(1);
	let at = data, n = 0;
	for (let k = 0; k < seg.length; k++) {
		const L = /^\d+$/.test(seg[k]!) ? t.levels[n] : undefined;
		if (L && Array.isArray(at)) {
			n++;
			const now = at.map(keyOf), want = L.keys[L.index]!, hits = now.flatMap((x, i) => (x === want ? [i] : []));
			const i = now[L.index] === want ? L.index : hits.length === 1 ? hits[0]! : now.length === L.keys.length && now.every((x, j) => j === L.index || x === L.keys[j]) ? L.index : -1;
			if (i < 0) return null;
			seg[k] = String(i);
		}
		const next = (at as Record<string, unknown> | null | undefined)?.[seg[k]!.replace(/~1/g, '/').replace(/~0/g, '~')];
		// the list itself can be left out of the model; the entry cannot
		if (next === undefined && k < seg.length - 1) return null;
		at = next;
	}
	return `/${seg.join('/')}`;
}

/** What was typed into fields, by their places, after an edit of the model: at the new place of its entry, or gone with it. */
export function movedWords<T>(data: unknown, typed: ReadonlyMap<string, T>, tracks: ReadonlyMap<string, Track>): { typed: Map<string, T>; tracks: Map<string, Track>; changed: boolean } {
	const out = new Map<string, T>(), next = new Map<string, Track>();
	let changed = false;
	for (const [p, w] of typed) {
		const t = tracks.get(p), to = t ? follow(data, t) : p;
		if (to !== p) changed = true;
		if (to !== null) { out.set(to, w); next.set(to, track(data, to)); }
	}
	return { typed: out, tracks: next, changed };
}

/** entries beside the one at `pointer` that hold parts in the same way: conditions of its physics that are switched on, or other materials */
export function siblings(data: unknown, pointer: string): O[] {
	const m = /^(\/physics\/\d+\/bcs|\/physics\/\d+\/settings\/\w+|\/materials|\/mesh\/refine)\/(\d+)\/select$/.exec(pointer);
	if (!m) return [];
	const k = keysAt(data, m[1]!);
	return k ? arr(getKeys(data, k)).filter((x, i): x is O => i !== Number(m[2]) && isObj(x) && x.enabled !== false) : [];
}
export function heldByOthers(data: unknown, t: Table | null | undefined, pointer: string): Set<string> {
	return new Set(siblings(data, pointer).flatMap((x) => [...meaning(t, arr(x.select).filter((s): s is string => typeof s === 'string')).values()].flat()));
}

/** Edges on the axis r = 0 of a turned model: no surface, nothing can be set there. */
export function axisEdges(m: Pick<Mesh, 'dim' | 'axisym' | 'nodes' | 'facets' | 'entities'>): Set<string> {
	if (!m.axisym || m.dim !== 2) return new Set();
	const F = m.facets, w = F.conn.length / F.boundary.length, off = new Set<number>(), seen = new Set<number>();
	let R = 0;
	for (let i = 0; i < m.nodes.length; i += 2) R = Math.max(R, Math.abs(m.nodes[i]!));
	for (let i = 0; i < F.boundary.length; i++) { seen.add(F.boundary[i]!); for (let j = 0; j < w; j++) if (Math.abs(m.nodes[2 * F.conn[w * i + j]!]!) > 1e-9 * R) off.add(F.boundary[i]!); }
	return new Set([...seen].filter((b) => !off.has(b)).map((b) => m.entities.boundaries[b]!.id));
}

/** Faces around the solved bodies: exactly one of the bodies beside them belongs to the physics (all bodies when it says none). */
export function outsideFaces(data: unknown, t: Table, bodiesOf: readonly number[][], pointer: string, axis: ReadonlySet<string> = new Set()): string[] {
	const m = /^\/physics\/(\d+)\//.exec(pointer), own = m ? listAt(data, `/physics/${m[1]}/select`) : [];
	const set = new Set([...meaning(t, own).values()].flat()), all = !set.size;
	return t.boundaries.filter((b, i) => !axis.has(b.id) && (bodiesOf[i] ?? []).filter((d) => all || set.has(t.domains[d]?.id ?? '')).length === 1).map((b) => b.id);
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

/** every name that stands for a part of the drawn geometry: of the pieces, and of the shapes and faces they come from */
export const namesIn = (t: Mesh['entities']): string[] => [...new Set(Object.values(t).flatMap((l) => ((l ?? []) as Array<{ id: string; parent?: string[]; ancestors?: string[] }>).flatMap((e) => [e.id, ...(/#\d+$/.test(e.id) ? [e.id.replace(/#\d+$/, '')] : []), ...(e.parent ?? []), ...(e.ancestors ?? [])])))];
