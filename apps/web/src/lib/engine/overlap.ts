// SPDX-License-Identifier: GPL-3.0-or-later
// Bodies that lie in each other while a model is being built: for the picture only, the smaller one is taken out, built
// by itself and laid over the others, so that all are drawn under their own names and can be picked. The model itself
// stays unfinished until one is cut out of the other, or they are joined or divided.
import type { Mesh } from '@amp/geom';
import type { FeatureNodeLike } from '@amp/geom/spec';

type F = FeatureNodeLike;
type S = Record<string, unknown>;
export interface Overlap {
	a: string;
	b: string;
	/** outline of the part they share: two points per piece, in m; empty where it is not worked out */
	lines: Float64Array;
}
/** how the kernel and the mesher name bodies that lie in each other */
const MEET = [/overlapping domains (.+?) without a boolean/, /3D solids (.+?) overlap in z/, /equal-priority overlap (.+?) - \d+ cells/];
const LAYER = /layer (\S+) sketch:/;
export const layered = (f: F) => f.type === 'extrude' || f.type === 'revolve';
const names = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(names) : v && typeof v === 'object' ? Object.values(v).flatMap(names) : []);
const usesOf = (L: readonly F[], f: F) => { const s = new Set(names(f.settings)); return L.filter((x) => x !== f && s.has(x.id)); };
/** the shapes with everything they are made from, in the order of the model */
export function closure(L: readonly F[], ids: readonly string[]): F[] {
	const on = new Set(ids);
	for (let n = -1; n !== on.size;) { n = on.size; for (const f of L) if (on.has(f.id)) for (const x of usesOf(L, f)) on.add(x.id); }
	return L.filter((f) => on.has(f.id));
}
/** shapes that stand in the geometry as they are: no boolean or array has used them up */
export function standing(L: readonly F[]): F[] {
	const gone = new Set<string>();
	for (const f of L) if (!layered(f)) { const s = (f.settings ?? {}) as S; for (const x of usesOf(L, f)) if (!(f.type === 'difference' && s.keepTools && s.base !== x.id)) gone.add(x.id); }
	return L.filter((f) => !layered(f) && !gone.has(f.id));
}
/** the shape that a body of the kernel belongs to: its name without piece and copy, or what was made from that */
function ownerOf(L: readonly F[], body: string): string | null {
	const stand = new Set(standing(L).map((f) => f.id));
	let id = body.split('&')[0]!.replace(/#\d+$/, '');
	while (!L.some((f) => f.id === id)) { const up = id.replace(/\.[^.]*$/, ''); if (up === id) return null; id = up; }
	for (let n = L.length; n > 0 && !stand.has(id); n--) { const by = L.find((f) => !layered(f) && usesOf(L, f).some((x) => x.id === id)); if (!by) return null; id = by.id; }
	return stand.has(id) ? id : null;
}
/** shapes that a fault says lie in each other; null for other faults, and for copies of one array */
export function meeting(L: readonly F[], why: string): string[] | null {
	const m = MEET.map((r) => r.exec(why)).find(Boolean);
	if (!m) return null;
	const ids = m[1]!.split(/, | \/ /).map((x) => ownerOf(L, x)), own = [...new Set(ids)];
	return own.length > 1 && !own.includes(null) ? (own as string[]) : null;
}

const listOf = (f: F): string[][] => { const s = (f.settings ?? {}) as S; return f.type === 'revolve' ? [(s.sketch as string[]) ?? []] : ((s.layers as S[] | undefined) ?? []).map((l) => (l.sketch as string[]) ?? []); };
/** an extrusion or a turned body with other parts in its sketches */
function withParts(f: F, part: (list: string[], row: number) => string[]): F {
	const s = (f.settings ?? {}) as S;
	if (f.type === 'revolve') return { ...f, settings: { ...s, sketch: part((s.sketch as string[]) ?? [], 0) } };
	return { ...f, settings: { ...s, layers: ((s.layers as S[] | undefined) ?? []).map((l, i) => {
		const sketch = part((l.sketch as string[]) ?? [], i), lean = (l.slopes as Array<{ of?: string }> | undefined)?.filter((x) => sketch.includes(x.of ?? ''));
		const { slopes: _s, ...rest } = l;
		return { ...rest, sketch, ...(lean?.length ? { slopes: lean } : {}) };
	}) } };
}
/** The shapes without `id`, and `id` by itself. `beside`: the shapes it lies in. */
export function apart(L: readonly F[], id: string, beside: readonly string[]): { rest: F[]; own: F[] } | null {
	const ext = L.find(layered);
	if (ext) {
		const rows = listOf(ext).flatMap((l, i) => (l.includes(id) && l.some((x) => beside.includes(x)) ? [i] : []));
		if (!rows.length) return null;
		const swap = (f: (l: string[], i: number) => string[]) => L.map((x) => (x === ext ? withParts(ext, f) : x));
		return { rest: swap((l, i) => (rows.includes(i) ? l.filter((x) => x !== id) : l)), own: swap((l, i) => (rows.includes(i) ? [id] : [])) };
	}
	// something else is made from it: it cannot be taken out alone
	if (L.some((f) => usesOf(L, f).some((x) => x.id === id))) return null;
	const own = closure(L, [id]), left = L.filter((f) => f.id !== id), stand = new Set(standing(L).map((f) => f.id)), need = new Set(closure(left, left.filter((f) => stand.has(f.id) || !own.includes(f)).map((f) => f.id)).map((f) => f.id));
	const rest = left.filter((f) => need.has(f.id));
	return rest.length ? { rest, own } : null;
}
/** the layers (their places in the list) where both stand; null = no layers in this model */
export const sharedRows = (L: readonly F[], a: string, b: string): number[] | null => { const ext = L.find((f) => f.type === 'extrude'); return ext ? listOf(ext).flatMap((l, i) => (l.includes(a) && l.includes(b) ? [i] : [])) : null; };
export const layerOf = (why: string): string | null => LAYER.exec(why)?.[1] ?? null;

const SOLID = new Set(['box', 'cylinder']);
/** what the list of missing things says about a pair */
export function overlapSays(o: Overlap, data: unknown): string {
	const F = ((data as { geometry?: { features?: F[] } } | null)?.geometry?.features ?? []) as F[], t = F.find((f) => f.id === o.b)?.type ?? '';
	return `lies in ${o.a}: ${SOLID.has(t) || (t === 'array' && !F.some((f) => layered(f)) && F.some((f) => SOLID.has(f.type))) ? 'boxes and cylinders cannot share space; let them only touch, or draw them as sketches of an extrusion' : 'take one out of the other, join them, or divide them where they meet'}`;
}

// ---- one mesh of several, for the picture
type Cells = { type: string; conn: Int32Array; domain: Int32Array };
const key = (a: number, b: number, n: number) => (a < b ? a * n + b : b * n + a);
/** bricks as tetrahedra, six each, neighbours fitting to each other */
function asTets(m: Mesh): Mesh {
	if (m.cells.type !== 'hex8') return m;
	const T = [[0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6], [0, 5, 1, 6]], n = m.nodes.length / 3, C = m.cells.conn, nC = m.cells.domain.length, conn = new Int32Array(24 * nC), domain = new Int32Array(6 * nC), cut = new Set<number>();
	for (let e = 0; e < nC; e++) T.forEach((t, i) => { const v = t.map((k) => C[8 * e + k]!); conn.set(v, 24 * e + 4 * i); domain[6 * e + i] = m.cells.domain[e]!; for (let p = 0; p < 4; p++) for (let q = 0; q < p; q++) cut.add(key(v[p]!, v[q]!, n)); });
	const Q = m.facets.conn, nF = m.facets.boundary.length, tri = new Int32Array(6 * nF), boundary = new Int32Array(2 * nF);
	for (let i = 0; i < nF; i++) {
		const [a, b, c, d] = [Q[4 * i]!, Q[4 * i + 1]!, Q[4 * i + 2]!, Q[4 * i + 3]!];
		tri.set(cut.has(key(a, c, n)) ? [a, b, c, a, c, d] : [a, b, d, b, c, d], 6 * i);
		boundary[2 * i] = boundary[2 * i + 1] = m.facets.boundary[i]!;
	}
	return { ...m, cells: { type: 'tet4', conn, domain }, facets: { type: 'tri3', conn: tri, boundary } };
}
/** The meshes laid into each other, each with nodes of its own. A body that an earlier one has is not repeated. */
export function joined(parts: readonly Mesh[]): Mesh {
	const same = parts.every((p) => p.cells.type === parts[0]!.cells.type), M = same ? parts : parts.map(asTets), dim = M[0]!.dim;
	const nodes: number[] = [], conn: number[] = [], domain: number[] = [], fconn: number[] = [], boundary: number[] = [], pointNode: number[] = [];
	const E = { domains: [] as Mesh['entities']['domains'], boundaries: [] as Mesh['entities']['boundaries'], points: [] as Mesh['entities']['domains'] };
	const at = (L: Mesh['entities']['domains'], e: Mesh['entities']['domains'][number]) => { const i = L.findIndex((x) => x.id === e.id); return i < 0 ? L.push(e) - 1 : i; };
	for (const m of M) {
		const C: Cells = m.cells, w = C.conn.length / C.domain.length, fw = m.facets.conn.length / Math.max(1, m.facets.boundary.length), had = new Set(E.domains.map((d) => d.id));
		const dom = m.entities.domains.map((d) => (had.has(d.id) ? -1 : at(E.domains, d))), to = new Int32Array(m.nodes.length / dim).fill(-1), bnd = new Map<number, number>();
		for (let e = 0; e < C.domain.length; e++) {
			const d = dom[C.domain[e]!]!;
			if (d < 0) continue;
			domain.push(d);
			for (let k = 0; k < w; k++) { const n = C.conn[w * e + k]!; if (to[n]! < 0) { to[n] = nodes.length / dim; for (let j = 0; j < dim; j++) nodes.push(m.nodes[dim * n + j]!); } conn.push(to[n]!); }
		}
		for (let i = 0; i < m.facets.boundary.length; i++) {
			const v = [...m.facets.conn.subarray(fw * i, fw * (i + 1))].map((n) => to[n]!);
			if (v.includes(-1)) continue;
			const b = m.facets.boundary[i]!;
			if (!bnd.has(b)) bnd.set(b, at(E.boundaries, m.entities.boundaries[b]!));
			fconn.push(...v); boundary.push(bnd.get(b)!);
		}
		(m.entities.points ?? []).forEach((p, i) => { const n = m.pointNode?.[i] ?? -1; if (n >= 0 && to[n]! >= 0 && !E.points.some((x) => x.id === p.id)) { E.points.push(p); pointNode.push(to[n]!); } });
	}
	return {
		dim, ...(M[0]!.axisym ? { axisym: true } : {}), nodes: Float64Array.from(nodes),
		cells: { type: M[0]!.cells.type, conn: Int32Array.from(conn), domain: Int32Array.from(domain) }, facets: { type: M[0]!.facets.type, conn: Int32Array.from(fconn), boundary: Int32Array.from(boundary) },
		entities: { domains: E.domains, boundaries: E.boundaries, points: E.points }, pointNode: Int32Array.from(pointNode), hash: M.map((m) => m.hash.slice(0, 16)).join(''),
	};
}

// ---- the part two bodies share
/** lines of a flat mesh, two points each */
export function outline(m: Mesh): number[] {
	const w = m.facets.type === 'line3' ? 3 : 2, out: number[] = [];
	for (let i = 0; i < m.facets.boundary.length; i++) for (const k of [0, 1]) { const n = m.facets.conn[w * i + k]!; out.push(m.nodes[2 * n]!, m.nodes[2 * n + 1]!); }
	return out;
}
/** A flat outline at both ends of a height, with lines between them at its corners. `put`: place of (u, v, height). */
export function raised(L: readonly number[], z: readonly [number, number], put: (u: number, v: number, h: number) => number[]): number[] {
	const out: number[] = [], ends = new Map<string, { p: number[]; d: number[][] }>();
	for (let i = 0; i < L.length; i += 4) {
		const a = [L[i]!, L[i + 1]!], b = [L[i + 2]!, L[i + 3]!];
		for (const h of z) out.push(...put(a[0]!, a[1]!, h), ...put(b[0]!, b[1]!, h));
		for (const [p, q] of [[a, b], [b, a]] as const) { const k = p.join(), e = ends.get(k) ?? { p, d: [] }, l = Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!); e.d.push([(q[0]! - p[0]!) / l, (q[1]! - p[1]!) / l]); ends.set(k, e); }
	}
	// a corner: the two pieces do not go on in nearly one direction
	for (const { p, d } of ends.values()) if (d.length !== 2 || d[0]![0]! * d[1]![0]! + d[0]![1]! * d[1]![1]! > -0.9) out.push(...put(p[0]!, p[1]!, z[0]), ...put(p[0]!, p[1]!, z[1]));
	return out;
}
/** an outline as closed paths, where its pieces meet */
export function loops(L: ArrayLike<number>): number[][] {
	const k = (x: number, y: number) => `${x} ${y}`, next = new Map<string, number[]>(), left = new Set<number>(), out: number[][] = [];
	for (let i = 0; i + 3 < L.length; i += 4) { left.add(i); for (const s of [k(L[i]!, L[i + 1]!), k(L[i + 2]!, L[i + 3]!)]) next.set(s, [...(next.get(s) ?? []), i]); }
	for (const i of left) {
		left.delete(i);
		const P = [L[i]!, L[i + 1]!, L[i + 2]!, L[i + 3]!];
		for (;;) { const x = P.at(-2)!, y = P.at(-1)!, j = next.get(k(x, y))!.find((q) => left.has(q)); if (j === undefined) break; left.delete(j); const first = L[j] === x && L[j + 1] === y; P.push(L[j + (first ? 2 : 0)]!, L[j + (first ? 3 : 1)]!); }
		out.push(P);
	}
	return out;
}
