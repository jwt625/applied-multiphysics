// SPDX-License-Identifier: GPL-3.0-or-later
// Bodies, faces, edges and points of a mesh as things that can be shown, hidden and picked (DevLog-086).
// - faceTopology: every element face once, with its one or two cells and its boundary (typed hash, no strings).
// - geometryLines: geometric edges and points of a 3D mesh, derived from its boundary facets: an element edge belongs to
//   a geometric edge when the boundaries that meet there differ from its surroundings, at the rim of a sheet, or at a
//   sharp bend within one boundary. Names: the boundaries that meet (`edg bnd:a ^ bnd:b`, `~k` for several pieces,
//   counted along x, y, z; points likewise with `pnt`), so a name survives a new mesh of the same geometry. In 2D the edges are the boundaries themselves.
// - shownFaces: the faces a view draws: seen by exactly one shown cell, minus hidden faces, plus faces shown on their own.
import type { Mesh } from '@amp/spec/types';
import { cellInfo } from './cell-tables.ts';

/** level of an entity: body, face, edge, point (2D: area, boundary, point) */
export type Level = 'dom' | 'bnd' | 'edg' | 'pnt';

export interface FaceTopology {
	/** number of different element faces */
	n: number;
	/** 4 corner nodes per face in the order of its first cell; -1 as the fourth node of a triangle */
	nodes: Int32Array;
	/** first and second cell of the face (-1: none) and the local face number in each */
	a: Int32Array;
	b: Int32Array;
	fa: Uint8Array;
	fb: Uint8Array;
	/** boundary index (mesh.entities.boundaries), -1 inside a body */
	bnd: Int32Array;
}

/** corner nodes of a facet cell type */
const CORNERS: Record<string, number> = { tri3: 3, tri6: 3, quad4: 4 };
const NPF: Record<string, number> = { tri3: 3, tri6: 6, quad4: 4 };
type Facets = Mesh['facets'];
/** both facet blocks of a mesh (prisms: triangles and quadrilaterals) */
export const facetBlocks = (m: Mesh): Facets[] => { const f2 = (m as Mesh & { facets2?: Facets }).facets2; return [m.facets, f2].filter((f): f is Facets => !!f); };

/** the three smallest of 3 or 4 different nodes, sorted: they name an element face (two faces never share three corners) */
function low3(x: number, y: number, z: number, w: number, out: Int32Array) {
	let a = x, b = y, c = z, t: number;
	if (a > b) { t = a; a = b; b = t; }
	if (b > c) { t = b; b = c; c = t; }
	if (a > b) { t = a; a = b; b = t; }
	if (w >= 0 && w < c) { c = w; if (b > c) { t = b; b = c; c = t; } if (a > b) { t = a; a = b; b = t; } }
	out[0] = a; out[1] = b; out[2] = c;
}

export function faceTopology(m: Mesh): FaceTopology {
	const { npe, nC, faces } = cellInfo(m);
	const C = m.cells.conn, cap = nC * faces.length;
	let size = 1024;
	while (size < 2 * cap) size *= 2;
	const slot = new Int32Array(size).fill(-1), mask = size - 1;
	const key = new Int32Array(3 * cap), nodes = new Int32Array(4 * cap).fill(-1);
	const a = new Int32Array(cap), b = new Int32Array(cap).fill(-1), fa = new Uint8Array(cap), fb = new Uint8Array(cap);
	const k3 = new Int32Array(3);
	let n = 0;
	const find = (): number => {
		let h = (Math.imul(k3[0]!, 73856093) ^ Math.imul(k3[1]!, 19349663) ^ Math.imul(k3[2]!, 83492791)) & mask;
		for (;;) {
			const s = slot[h]!;
			if (s < 0) return -1 - h;
			if (key[3 * s] === k3[0] && key[3 * s + 1] === k3[1] && key[3 * s + 2] === k3[2]) return s;
			h = (h + 1) & mask;
		}
	};
	for (let e = 0; e < nC; e++)
		for (let f = 0; f < faces.length; f++) {
			const F = faces[f]!, o = npe * e;
			const w = F.length > 3 ? C[o + F[3]!]! : -1;
			low3(C[o + F[0]!]!, C[o + F[1]!]!, C[o + F[2]!]!, w, k3);
			const s = find();
			if (s >= 0) { b[s] = e; fb[s] = f; continue; }
			slot[-1 - s] = n;
			key.set(k3, 3 * n);
			for (let k = 0; k < F.length; k++) nodes[4 * n + k] = C[o + F[k]!]!;
			a[n] = e; fa[n] = f; n++;
		}
	const bnd = new Int32Array(n).fill(-1);
	for (const F of facetBlocks(m)) {
		const npf = NPF[F.type], nc = CORNERS[F.type];
		if (!npf || !nc) continue;
		for (let i = 0; i < F.boundary.length; i++) {
			const o = npf * i;
			low3(F.conn[o]!, F.conn[o + 1]!, F.conn[o + 2]!, nc > 3 ? F.conn[o + 3]! : -1, k3);
			const s = find();
			if (s >= 0) bnd[s] = F.boundary[i]!;
		}
	}
	return { n, nodes: nodes.slice(0, 4 * n), a: a.slice(0, n), b: b.slice(0, n), fa: fa.slice(0, n), fb: fb.slice(0, n), bnd };
}

/** how a face is treated: as its bodies are, hidden, or shown although its bodies are not */
export const FACE_AUTO = 0, FACE_HIDDEN = 1, FACE_SHOWN = 2;

/** Faces to draw as pairs (face, cell it is seen from). `on`: 1 per shown cell (null: all); `face`: treatment per boundary. */
export function shownFaces(t: FaceTopology, on: Uint8Array | null, face: Uint8Array | null = null): Int32Array {
	const out: number[] = [];
	for (let f = 0; f < t.n; f++) {
		const a = t.a[f]!, b = t.b[f]!, ona = !on || on[a] === 1, onb = b >= 0 && (!on || on[b] === 1), k = t.bnd[f]!;
		const how = face && k >= 0 ? face[k]! : FACE_AUTO;
		if (how === FACE_HIDDEN) continue;
		if (ona !== onb) out.push(f, ona ? a : b);
		else if (how === FACE_SHOWN) out.push(f, a);
	}
	return Int32Array.from(out);
}

export interface GeometryLines {
	/** element edges on geometric edges, straight pieces (through the mid-edge node of a curved element): node pairs */
	seg: Int32Array;
	/** index into `edges` per piece */
	of: Int32Array;
	edges: LineEntity[];
	points: PointEntity[];
}
/** `faces`: boundary indices that meet here */
export interface LineEntity { id: string; label: string; faces: number[] }
export interface PointEntity { id: string; label: string; node: number; faces: number[] }

/** a bend above this angle (deg) is an edge within one boundary, or a point within one edge; element edges of a round
 *  face or arc with 10 or more pieces stay below it */
const BEND = 40;

type Named = { id: string; label?: string; parent?: string[] };
/** text of an entity for people: its label, else its id without the kind */
export const entityName = (e: Named): string => e.label || e.id.replace(/^(dom|bnd|edg|pnt):/, '');

/** name of an edge or point where boundaries meet */
export const meetId = (ids: readonly string[], piece = 0): string => [...ids].sort().join(' ^ ') + (piece ? ` ~${piece}` : '');

export function geometryLines(m: Mesh): GeometryLines {
	const N = m.nodes, B = m.entities.boundaries as Named[], nn = N.length / 3;
	// element edges of the facets: boundaries, facet normals, number of facets
	const at = new Map<number, number>();
	const ea: number[] = [], eb: number[] = [], em: number[] = [], cnt: number[] = [];
	const bs: number[][] = [], nrm: number[][] = [];
	for (const F of facetBlocks(m)) {
		const npf = NPF[F.type], nc = CORNERS[F.type];
		if (!npf || !nc) continue;
		const quad2 = F.type === 'tri6';
		for (let i = 0; i < F.boundary.length; i++) {
			const o = npf * i, A = F.conn[o]!, P = F.conn[o + 1]!, Q = F.conn[o + 2]!;
			const u = [0, 1, 2].map((d) => N[3 * P + d]! - N[3 * A + d]!), v = [0, 1, 2].map((d) => N[3 * Q + d]! - N[3 * A + d]!);
			const c = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.hypot(c[0]!, c[1]!, c[2]!) || 1;
			const nf = [c[0]! / l, c[1]! / l, c[2]! / l], b = F.boundary[i]!;
			for (let k = 0; k < nc; k++) {
				const p = F.conn[o + k]!, q = F.conn[o + ((k + 1) % nc)]!, key = p < q ? p * nn + q : q * nn + p;
				let e = at.get(key);
				if (e === undefined) { e = ea.length; at.set(key, e); ea.push(p); eb.push(q); em.push(quad2 ? F.conn[o + 3 + k]! : -1); cnt.push(0); bs.push([]); nrm.push([]); }
				cnt[e]!++;
				if (!bs[e]!.includes(b)) bs[e]!.push(b);
				if (nrm[e]!.length < 6) nrm[e]!.push(...nf);
			}
		}
	}
	const cosB = Math.cos((BEND * Math.PI) / 180);
	// geometric edges: element edges grouped by the boundaries that meet
	const geo: number[] = [], group = new Map<string, number>(), gOf: number[] = [], gFaces: number[][] = [];
	for (let e = 0; e < ea.length; e++) {
		const L = bs[e]!;
		if (L.length < 2 && cnt[e] !== 1) {
			const n = nrm[e]!;
			// the winding of facets is not consistent, so only the angle between the planes counts
			if (cnt[e]! > 2 || Math.abs(n[0]! * n[3]! + n[1]! * n[4]! + n[2]! * n[5]!) >= cosB) continue;
		}
		L.sort((x, y) => x - y);
		const key = L.join(',');
		let g = group.get(key);
		if (g === undefined) { g = gFaces.length; group.set(key, g); gFaces.push(L); }
		geo.push(e); gOf.push(g);
	}
	const byNode = new Map<number, number[]>();
	geo.forEach((e, i) => { for (const x of [ea[e]!, eb[e]!]) { const l = byNode.get(x); if (l) l.push(i); else byNode.set(x, [i]); } });
	// direction of piece i away from node x, by the mid-edge node when there is one (half the bend of a coarse arc)
	const dir = (i: number, x: number) => {
		const e = geo[i]!, y = em[e]! >= 0 ? em[e]! : ea[e] === x ? eb[e]! : ea[e]!;
		const d = [N[3 * y]! - N[3 * x]!, N[3 * y + 1]! - N[3 * x + 1]!, N[3 * y + 2]! - N[3 * x + 2]!], l = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
		return d.map((q) => q / l);
	};
	const corner = new Set<number>();
	for (const [x, l] of byNode) {
		if (l.length !== 2 || gOf[l[0]!] !== gOf[l[1]!]) { corner.add(x); continue; }
		const p = dir(l[0]!, x), q = dir(l[1]!, x);
		if (-(p[0]! * q[0]! + p[1]! * q[1]! + p[2]! * q[2]!) < cosB) corner.add(x);
	}
	// chains between points
	const chain = new Int32Array(geo.length).fill(-1), chains: Array<{ g: number; c: number[] }> = [];
	for (let s = 0; s < geo.length; s++) {
		if (chain[s]! >= 0) continue;
		const id = chains.length, c = [0, 0, 0], stack = [s];
		let k = 0;
		chain[s] = id;
		while (stack.length) {
			const i = stack.pop()!, e = geo[i]!;
			for (let d = 0; d < 3; d++) c[d]! += (N[3 * ea[e]! + d]! + N[3 * eb[e]! + d]!) / 2;
			k++;
			for (const x of [ea[e]!, eb[e]!]) if (!corner.has(x)) for (const j of byNode.get(x)!) if (chain[j]! < 0) { chain[j] = id; stack.push(j); }
		}
		chains.push({ g: gOf[s]!, c: c.map((q) => q / k) });
	}
	let size = 0;
	for (let i = 0; i < N.length; i++) size = Math.max(size, Math.abs(N[i]!));
	const tol = 1e-6 * (size || 1);
	const order = (p: number[], q: number[]) => { for (let d = 0; d < 3; d++) if (Math.abs(p[d]! - q[d]!) > tol) return p[d]! - q[d]!; return 0; };
	/** pieces with the same faces are counted along x, y, z */
	const number = <T extends { key: string; c: number[] }>(L: T[]): Map<T, number> => {
		const by = new Map<string, T[]>(), out = new Map<T, number>();
		for (const x of L) { const l = by.get(x.key); if (l) l.push(x); else by.set(x.key, [x]); }
		for (const l of by.values()) { l.sort((p, q) => order(p.c, q.c)); l.forEach((x, i) => out.set(x, l.length > 1 ? i + 1 : 0)); }
		return out;
	};
	const nameOf = (faces: number[], piece: number) => ({ id: meetId(faces.map((f) => B[f]?.id ?? `bnd:${f}`), piece), label: `${faces.map((f) => (B[f] ? entityName(B[f]) : String(f))).join(' / ')}${piece ? ` #${piece}` : ''}` });
	const ch = chains.map((x) => ({ ...x, key: gFaces[x.g]!.join(',') })), cn = number(ch);
	const edges = ch.map((x) => { const q = nameOf(gFaces[x.g]!, cn.get(x)!); return { id: `edg ${q.id}`, label: q.label, faces: gFaces[x.g]! }; });
	const seg: number[] = [], of: number[] = [];
	geo.forEach((e, i) => {
		if (em[e]! >= 0) { seg.push(ea[e]!, em[e]!, em[e]!, eb[e]!); of.push(chain[i]!, chain[i]!); }
		else { seg.push(ea[e]!, eb[e]!); of.push(chain[i]!); }
	});
	// points: named ones of the model first, then the other corners
	const named = new Map<number, Named>();
	const pn = (m as Mesh & { pointNode?: Int32Array }).pointNode;
	(m.entities.points as Named[] | undefined)?.forEach((p, i) => { const x = pn?.[i] ?? -1; if (x >= 0 && !named.has(x)) named.set(x, p); });
	const facesAt = (x: number) => [...new Set((byNode.get(x) ?? []).flatMap((i) => gFaces[gOf[i]!]!))].sort((p, q) => p - q);
	const pts = [...corner].filter((x) => !named.has(x)).map((node) => { const faces = facesAt(node); return { node, faces, key: faces.join(','), c: [N[3 * node]!, N[3 * node + 1]!, N[3 * node + 2]!] }; });
	const pk = number(pts);
	const points: PointEntity[] = [
		...[...named].map(([node, p]) => ({ id: p.id, label: entityName(p), node, faces: facesAt(node) })),
		...pts.map((p) => { const q = nameOf(p.faces, pk.get(p)!); return { id: `pnt ${q.id}`, label: q.label, node: p.node, faces: p.faces }; })
	];
	return { seg: Int32Array.from(seg), of: Int32Array.from(of), edges, points };
}

/** Bodies on either side of each boundary. */
export function bodiesOfFaces(m: Mesh, t: FaceTopology): number[][] {
	const out: number[][] = m.entities.boundaries.map(() => []), D = m.cells.domain;
	for (let f = 0; f < t.n; f++) {
		const k = t.bnd[f]!;
		if (k < 0) continue;
		for (const e of [t.a[f]!, t.b[f]!]) if (e >= 0 && !out[k]!.includes(D[e]!)) out[k]!.push(D[e]!);
	}
	return out;
}

/** Entities of a 2D mesh: bodies on either side of each boundary, and points: named ones, else where boundaries meet. */
export function entities2d(m: Mesh): { bodies: number[][]; points: PointEntity[] } {
	const F = m.facets, nn = m.nodes.length / 2, npf = F.type === 'line3' ? 3 : 2, npe = m.cells.type === 'tri6' ? 6 : 3, B = m.entities.boundaries as Named[];
	const at = new Map<number, number>(), key = (a: number, b: number) => (a < b ? a * nn + b : b * nn + a), ends = new Map<number, number[]>();
	F.boundary.forEach((b, i) => {
		const p = F.conn[npf * i]!, q = F.conn[npf * i + 1]!;
		at.set(key(p, q), b);
		for (const x of [p, q]) { const l = ends.get(x) ?? []; if (!l.includes(b)) l.push(b); ends.set(x, l); }
	});
	const bodies: number[][] = B.map(() => []), C = m.cells.conn;
	for (let e = 0; e < m.cells.domain.length; e++) for (let k = 0; k < 3; k++) {
		const b = at.get(key(C[npe * e + k]!, C[npe * e + ((k + 1) % 3)]!)), d = m.cells.domain[e]!;
		if (b !== undefined && !bodies[b]!.includes(d)) bodies[b]!.push(d);
	}
	const named = new Map<number, Named>(), pn = (m as Mesh & { pointNode?: Int32Array }).pointNode;
	(m.entities.points as Named[] | undefined)?.forEach((p, i) => { const x = pn?.[i] ?? -1; if (x >= 0 && !named.has(x)) named.set(x, p); });
	const pts = [...ends].filter(([x, l]) => l.length > 1 && !named.has(x)).map(([node, l]) => ({ node, faces: l.sort((a, b) => a - b), key: l.join(',') }));
	const many = new Map<string, typeof pts>();
	for (const p of pts) { const l = many.get(p.key); if (l) l.push(p); else many.set(p.key, [p]); }
	for (const l of many.values()) l.sort((p, q) => m.nodes[2 * p.node]! - m.nodes[2 * q.node]! || m.nodes[2 * p.node + 1]! - m.nodes[2 * q.node + 1]!);
	return { bodies, points: [
		...[...named].map(([node, p]) => ({ id: p.id, label: entityName(p), node, faces: ends.get(node) ?? [] })),
		...pts.map((p) => { const l = many.get(p.key)!, k = l.length > 1 ? l.indexOf(p) + 1 : 0; return { id: `pnt ${meetId(p.faces.map((f) => B[f]!.id), k)}`, label: `${p.faces.map((f) => entityName(B[f]!)).join(' / ')}${k ? ` #${k}` : ''}`, node: p.node, faces: p.faces }; })
	] };
}
