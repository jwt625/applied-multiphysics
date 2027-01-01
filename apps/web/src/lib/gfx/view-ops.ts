// SPDX-License-Identifier: GPL-3.0-or-later
// Views of the model (CONTRACTS C12, DevLog-086), pure: which entities a view shows, the edits behind Hide, Show only,
// Show all and Invert, what a click at a level selects, and the model patch that saves a view with its picture.
import { nested, without as dropped } from '../schema/nested.ts';
import type { Mesh } from '@amp/spec/types';
import type { View } from '@amp/spec';
import { parseMeet, viewLevel } from '@amp/spec/view-elements';
import { entityName, FACE_AUTO, FACE_HIDDEN, FACE_SHOWN, type Level, type LineEntity, type PointEntity } from '../post/entities.ts';
import type { Hit } from '../post/scene.ts';

interface Named { id: string; label?: string; parent?: string[]; ancestors?: string[] }
export interface Entity { id: string; label: string }
/** entities of a mesh by level; `bodiesOf` per face, `facesOf` per edge and point */
export interface Entities { dim: 2 | 3; dom: Named[]; bnd: Named[]; edg: LineEntity[]; pnt: PointEntity[]; bodiesOf: number[][] }
export const LEVELS: readonly Level[] = ['dom', 'bnd', 'edg', 'pnt'];

const base = (id: string) => id.replace(/#.*$/, '');
/** Per name, the entities made from it: those that carry it, with `#k` for a piece, or name it as a parent. Made once per
 *  list of a mesh: pointing at one of many names asks for all of them again. */
const made = new WeakMap<readonly Named[], Map<string, number[]>>();
function byName(L: readonly Named[]): Map<string, number[]> {
	let m = made.get(L);
	if (!m) {
		m = new Map();
		for (const [i, e] of L.entries()) for (const x of new Set([e.id, ...(e.parent ?? []), ...(e.ancestors ?? [])].flatMap((n) => [n, base(n)]))) { const at = m.get(x); if (at) at.push(i); else m.set(x, [i]); }
		made.set(L, m);
	}
	return m;
}
const levelOf = (id: string) => viewLevel(id) as Level | null;

/** Indices at each level that the ids name; ids that name nothing on this mesh. */
export function find(E: Entities, ids: readonly string[] | undefined): Record<Level, number[]> & { unknown: string[] } {
	const out = { dom: [] as number[], bnd: [] as number[], edg: [] as number[], pnt: [] as number[], unknown: [] as string[] };
	const seen = { dom: new Set<number>(), bnd: new Set<number>(), edg: new Set<number>(), pnt: new Set<number>() };
	for (const id of ids ?? []) {
		const l = levelOf(id);
		if (!l) { out.unknown.push(id); continue; }
		const L = E[l] as Named[], hit: number[] = [];
		if (l === 'dom' || l === 'bnd') hit.push(...(byName(L).get(id) ?? [])); else L.forEach((e, i) => { if (e.id === id) hit.push(i); });
		// an edge named by its faces: names inside may stand for several pieces; without ~k all pieces of it
		const m = !hit.length && (l === 'edg' || l === 'pnt') ? parseMeet(id) : null;
		if (m) {
			const sets = m.faces.map((f) => new Set(byName(E.bnd).get(f)));
			(L as unknown as LineEntity[]).forEach((e, i) => { if (e.faces.length === sets.length && sets.every((q) => e.faces.some((f) => q.has(f)))) hit.push(i); });
			const one = m.piece ? hit[m.piece - 1] : undefined;
			if (m.piece) hit.splice(0, hit.length, ...(one !== undefined ? [one] : []));
		}
		if (hit.length) { for (const i of hit) if (!seen[l].has(i)) { seen[l].add(i); out[l].push(i); } } else out.unknown.push(id);
	}
	return out;
}

export interface Shown {
	dom: Uint8Array;
	/** treatment per face for the drawing (post/entities.ts) */
	face: Uint8Array;
	/** per level: 1 = visible */
	bnd: Uint8Array;
	edg: Uint8Array;
	pnt: Uint8Array;
	/** nothing is hidden */
	all: boolean;
	unknown: string[];
}
const flags = (n: number, v: number) => new Uint8Array(n).fill(v);

/** A hidden body takes its own faces with it, a face its edges, an edge its points; `show` brings one back on its own. */
export function resolve(E: Entities, v: View | null | undefined): Shown {
	const none = v?.base === 'none', H = find(E, v?.hide), S = find(E, v?.show);
	const dom = flags(E.dom.length, none ? 0 : 1);
	for (const i of H.dom) dom[i] = 0;
	for (const i of S.dom) dom[i] = 1;
	const face = flags(E.bnd.length, FACE_AUTO);
	for (const i of H.bnd) face[i] = FACE_HIDDEN;
	for (const i of S.bnd) face[i] = FACE_SHOWN;
	// one sheet of a 2D model: its boundaries stay with either neighbour
	const bnd = Uint8Array.from(E.bnd, (_, i) => (face[i] === FACE_HIDDEN ? 0 : face[i] === FACE_SHOWN || (E.bodiesOf[i]?.length ? E.bodiesOf[i]!.some((d) => dom[d]) : !none) ? 1 : 0));
	const rest = (L: ReadonlyArray<{ faces: number[] }>, hide: number[], show: number[]) => {
		const o = Uint8Array.from(L, (e) => (e.faces.length ? (e.faces.some((f) => bnd[f]) ? 1 : 0) : none ? 0 : 1));
		for (const i of hide) o[i] = 0;
		for (const i of show) o[i] = 1;
		return o;
	};
	const edg = rest(E.edg, H.edg, S.edg), pnt = rest(E.pnt, H.pnt, S.pnt);
	return { dom, face, bnd, edg, pnt, all: ![dom, bnd, edg, pnt].some((a) => a.includes(0)), unknown: [...H.unknown, ...S.unknown] };
}

/** a view without empty parts; null when nothing is left */
export function tidy(v: View): View | null {
	const out = Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== undefined && x !== null && !(Array.isArray(x) && !x.length) && !(k === 'base' && x === 'all') && !(typeof x === 'object' && !Array.isArray(x) && !Object.keys(x).length))) as View;
	return Object.keys(out).length ? out : null;
}
/** A view with one value set or taken away (undefined), at its place in the view. Bodies chosen for a condition go with it. */
export function withValue(v: View | null, rel: string, x: unknown): View | null {
	const at = x === undefined && rel === '/elements/where' ? '/elements' : rel;
	return tidy((x === undefined ? dropped(v ?? {}, at) : nested((v ?? {}) as Record<string, unknown>, at, x)) as View);
}
const without = (L: readonly string[] | undefined, ids: readonly string[]) => (L ?? []).filter((x) => !ids.includes(x));
const more = (L: readonly string[] | undefined, ids: readonly string[]) => [...(L ?? []), ...ids.filter((x) => !L?.includes(x))];

const visible = (E: Entities, s: Shown, id: string) => { const l = levelOf(id); if (!l) return false; const i = (E[l] as Named[]).findIndex((e) => e.id === id); return i >= 0 && s[l][i] === 1; };

export function hide(E: Entities, v: View | null, ids: readonly string[]): View | null {
	const next = { ...v, show: without(v?.show, ids) }, s = resolve(E, next);
	return tidy({ ...next, hide: more(v?.hide, ids.filter((id) => visible(E, s, id))) });
}
export function show(E: Entities, v: View | null, ids: readonly string[]): View | null {
	const next = { ...v, hide: without(v?.hide, ids) }, s = resolve(E, next);
	return tidy({ ...next, show: more(v?.show, ids.filter((id) => !visible(E, s, id))) });
}
/** only these; the rest as an outline unless the view says how */
export const showOnly = (v: View | null, ids: readonly string[]): View | null => tidy({ ...v, base: 'none', hide: [], show: [...ids], rest: v?.rest ?? 'outline' });
export const showAll = (v: View | null): View | null => { const { base: _b, hide: _h, show: _s, rest: _r, ...w } = v ?? {}; return tidy(w); };
/** at one level: what is visible is hidden, what is hidden is shown */
export function invert(E: Entities, v: View | null, level: Level): View | null {
	const s = resolve(E, v)[level], id = (E[level] as Named[]).map((e) => e.id), on = id.filter((_, i) => s[i]), off = id.filter((_, i) => !s[i]);
	if (level === 'dom') {
		const keep = (L: readonly string[] | undefined) => (L ?? []).filter((x) => levelOf(x) !== 'dom');
		return on.length <= off.length ? tidy({ ...v, base: 'all', hide: [...keep(v?.hide), ...on], show: keep(v?.show) }) : tidy({ ...v, base: 'none', hide: keep(v?.hide), show: [...keep(v?.show), ...off] });
	}
	return show(E, hide(E, v, on), off);
}

/** bodies of a flat mesh at a point, the last drawn first */
export function bodiesAt(m: Mesh, x: number, y: number): number[] {
	const N = m.nodes, C = m.cells.conn, D = m.cells.domain, w = C.length / D.length, out: number[] = [];
	for (let e = D.length - 1; e >= 0; e--) {
		if (out.includes(D[e]!)) continue;
		const [a, b, c] = [2 * C[w * e]!, 2 * C[w * e + 1]!, 2 * C[w * e + 2]!], side = (p: number, q: number) => (N[q]! - N[p]!) * (y - N[p + 1]!) - (N[q + 1]! - N[p + 1]!) * (x - N[p]!), s = [side(a, b), side(b, c), side(c, a)];
		if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) out.push(D[e]!);
	}
	return out;
}

/** what a click selects at body or face level, nearest first: repeated clicks go to the next one behind */
export function along(E: Entities, hits: readonly Hit[], level: 'dom' | 'bnd'): string[] {
	const out: string[] = [], add = (i: number) => { const id = i >= 0 ? E[level][i]?.id : undefined; if (id && !out.includes(id)) out.push(id); };
	for (const h of hits) if (level === 'bnd') add(h.bnd); else { add(h.near); add(h.far); }
	return out;
}
/** the next candidate after a click at the same place, else the first */
export function nextOf(cands: readonly string[], last: string | null, same: boolean): string | null {
	const i = same && last ? cands.indexOf(last) : -1;
	return cands[(i + 1) % Math.max(1, cands.length)] ?? null;
}

/** Lines or points near the cursor on the screen (px), nearest first in `tol`; what lies behind the surface comes last. */
export function nearLines(P: Float32Array, of: ArrayLike<number>, x: number, y: number, tol: number, front: number): number[] {
	const best = new Map<number, { d: number; back: boolean }>();
	for (let i = 0; i < of.length; i++) {
		const ax = P[6 * i]!, ay = P[6 * i + 1]!, az = P[6 * i + 2]!, bx = P[6 * i + 3]!, by = P[6 * i + 4]!, bz = P[6 * i + 5]!;
		if (!(az > 0 && bz > 0)) continue;
		const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
		const d = Math.hypot(ax + t * dx - x, ay + t * dy - y);
		if (d > tol) continue;
		const back = az + t * (bz - az) > front, k = of[i]!, b = best.get(k);
		if (!b || Number(back) < Number(b.back) || (back === b.back && d < b.d)) best.set(k, { d, back });
	}
	return [...best].sort((a, b) => Number(a[1].back) - Number(b[1].back) || a[1].d - b[1].d).map(([k]) => k);
}

export const nameOf = (E: Entities, id: string): string => { const l = levelOf(id), e = l ? (E[l] as Named[]).find((x) => x.id === id) : undefined; return e ? entityName(e) : id.replace(/^(dom|bnd|edg|pnt)[: ]/, ''); };

export interface Row { /** unique in the list (a face stands under both of its bodies) */ key: string; id: string; label: string; level: Level; depth: number; kids: number; open: boolean; on: boolean }
/** Rows of the entity list: bodies with their faces, faces with their edges; `q` filters by name over every level. */
export function rows(E: Entities, s: Shown, open: ReadonlySet<string>, q = ''): Row[] {
	const out: Row[] = [], text = q.trim().toLowerCase();
	const row = (level: Level, i: number, depth: number, key: string, kids: number): boolean => { const e = (E[level] as Named[])[i]!, o = open.has(key); out.push({ key, id: e.id, label: entityName(e), level, depth, kids, open: o, on: s[level][i] === 1 }); return o; };
	if (text) {
		for (const l of LEVELS) (E[l] as Named[]).forEach((e, i) => { if (entityName(e).toLowerCase().includes(text) || e.id.toLowerCase().includes(text)) row(l, i, 0, e.id, 0); });
		return out;
	}
	const facesOf: number[][] = E.dom.map(() => []);
	E.bodiesOf.forEach((b, f) => b.forEach((d) => facesOf[d]?.push(f)));
	const edgesOf: number[][] = E.bnd.map(() => []);
	E.edg.forEach((e, i) => e.faces.forEach((f) => edgesOf[f]?.push(i)));
	E.dom.forEach((d, i) => { if (row('dom', i, 0, d.id, facesOf[i]!.length)) for (const f of facesOf[i]!) if (row('bnd', f, 1, `${d.id} ${E.bnd[f]!.id}`, edgesOf[f]!.length)) for (const k of edgesOf[f]!) row('edg', k, 2, `${d.id} ${E.bnd[f]!.id} ${E.edg[k]!.id}`, 0); });
	return out;
}

// ---- where a view is saved
export type Picture = { kind: 'geometry' | 'mesh' } | { kind: 'plot'; id: string };
type Spec = { views?: { geometry?: View; mesh?: View }; results?: { plots?: Array<{ id?: unknown; view?: View }> } } | null;
export function savedView(data: unknown, p: Picture | null): View | null {
	const d = data as Spec;
	return !p ? null : p.kind === 'plot' ? (d?.results?.plots?.find((g) => g?.id === p.id)?.view ?? null) : (d?.views?.[p.kind] ?? null);
}
/** The picture that a row of the model tree stands for, with the place of its view in the model; null: none. */
export function pictureAt(data: unknown, row: string): { picture: Picture; at: string } | null {
	if (row === '/geometry' || row === '/mesh') return { picture: { kind: row === '/mesh' ? 'mesh' : 'geometry' }, at: `/views${row}` };
	const i = /^\/results\/plots\/(\d+)$/.exec(row), g = i ? (data as { results?: { plots?: Array<{ id?: unknown; type?: unknown }> } } | null)?.results?.plots?.[Number(i[1])] : undefined;
	return g && (g.type === 'plot2d' || g.type === 'plot3d') ? { picture: { kind: 'plot', id: String(g.id) }, at: `${row}/view` } : null;
}
type PatchOp = { op: 'add' | 'replace'; path: string; value: unknown } | { op: 'remove'; path: string };
export function viewPatch(data: unknown, p: Picture, v: View | null): PatchOp[] {
	const d = data as Spec, old = savedView(data, p);
	if (p.kind === 'plot') {
		const i = d?.results?.plots?.findIndex((g) => g?.id === p.id) ?? -1, path = `/results/plots/${i}/view`;
		return i < 0 || (!v && !old) ? [] : v ? [{ op: old ? 'replace' : 'add', path, value: v }] : [{ op: 'remove', path }];
	}
	const other = d?.views?.[p.kind === 'mesh' ? 'geometry' : 'mesh'];
	if (!v) return !old ? [] : [{ op: 'remove', path: other ? `/views/${p.kind}` : '/views' }];
	return d?.views ? [{ op: old ? 'replace' : 'add', path: `/views/${p.kind}`, value: v }] : [{ op: 'add', path: '/views', value: { [p.kind]: v } }];
}

/** cursor over the 3D picture: ray in the viewer frame, px on the canvas */
export interface Pointer3D { kind: 'move' | 'click' | 'out'; o: [number, number, number]; d: [number, number, number]; x: number; y: number; shift: boolean; touch: boolean; project: (P: Float32Array) => Float32Array }

/** Entities of a level that lie whole inside a rectangle on the screen. `P`: ends of the line pieces (px), `of`: edge per
 *  piece, `Q`: the points (px); a face counts with all its edges, a body with all its faces. */
export function inBox(E: Entities, P: Float32Array, of: ArrayLike<number>, Q: Float32Array, r: readonly [number, number, number, number], level: Level): number[] {
	const inside = (A: Float32Array, i: number) => A[3 * i + 2]! > 0 && A[3 * i]! >= r[0] && A[3 * i]! <= r[2] && A[3 * i + 1]! >= r[1] && A[3 * i + 1]! <= r[3];
	const whole = (o: Uint8Array) => [...o].flatMap((x, i) => (x === 1 ? [i] : []));
	if (level === 'pnt') return E.pnt.flatMap((_, i) => (inside(Q, i) ? [i] : []));
	// 1 in, 2 out, 0 no edge
	const edg = new Uint8Array(E.edg.length), bnd = new Uint8Array(E.bnd.length), dom = new Uint8Array(E.dom.length);
	for (let i = 0; i < of.length; i++) if (edg[of[i]!] !== 2) edg[of[i]!] = inside(P, 2 * i) && inside(P, 2 * i + 1) ? 1 : 2;
	if (level === 'edg') return whole(edg);
	E.edg.forEach((e, i) => e.faces.forEach((f) => { if (edg[i] && bnd[f] !== 2) bnd[f] = edg[i]!; }));
	if (level === 'bnd') return whole(bnd);
	E.bodiesOf.forEach((b, f) => b.forEach((d) => { if (bnd[f] && dom[d] !== 2) dom[d] = bnd[f]!; }));
	return whole(dom);
}
