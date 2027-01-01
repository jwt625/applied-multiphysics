// SPDX-License-Identifier: GPL-3.0-or-later
// What a view of a 3D mesh draws, and what lies under the cursor (post worker, DevLog-086). Built once per mesh: the
// element faces and the geometric edges. A view gives the shown bodies, a treatment per face, a condition on the
// elements and the cells that hold values; the answer is the surface of what is left, whole elements, faces between two
// shown cells left out. Positions leave the worker relative to the middle of the mesh box.
import type { Mesh } from '@amp/spec/types';
import { elementCondition } from '@amp/spec/view-elements';
import { bbox3, surfaceOf, type Surface } from './solid3d.ts';
import { bodiesOfFaces, faceTopology, FACE_HIDDEN, FACE_SHOWN, geometryLines, shownFaces, type FaceTopology, type GeometryLines } from './entities.ts';

export type Param = [name: string, value: { si: number; dim: readonly number[] }];
export interface SceneRequest {
	/** 1 per shown body (null: all) */
	dom: Uint8Array | null;
	/** treatment per boundary: FACE_AUTO, FACE_HIDDEN, FACE_SHOWN (null: as the bodies) */
	face: Uint8Array | null;
	/** cells with values (null: all) */
	on: Uint8Array | null;
	/** condition that keeps an element, on all bodies or on those with 1 in `of` */
	where?: { src: string; params: Param[]; of: Uint8Array | null } | null;
	/** also the surface of the left-out cells */
	faint?: boolean;
}
export interface Soup { /** triangles, m relative to c0 */ pos: Float32Array; /** node per vertex */ node: Int32Array }
export interface SceneSurface extends Surface {
	faint: Soup | null;
	/** drawn and all elements */
	cells: number;
	total: number;
	/** why the element condition was not applied */
	error: string;
}
export interface Hit {
	/** distance along the ray, m */
	t: number;
	/** boundary index of the face (-1: inside a body) */
	bnd: number;
	/** body in front of and behind the face, seen along the ray (-1: none, or not shown) */
	near: number;
	far: number;
	/** the face is on the drawn surface */
	drawn: boolean;
}

/** middle of every cell (corner nodes), 3 per cell */
export function cellCentres(m: Mesh): Float64Array {
	const nC = m.cells.domain.length, npe = m.cells.conn.length / nC, d = m.dim, k0 = m.cells.type === 'tet10' ? 4 : m.cells.type === 'tri6' ? 3 : npe, C = m.cells.conn, N = m.nodes, out = new Float64Array(d * nC);
	for (let e = 0; e < nC; e++) for (let k = 0; k < k0; k++) for (let j = 0; j < d; j++) out[d * e + j]! += N[d * C[npe * e + k]! + j]! / k0;
	return out;
}

/** cells kept by a condition (1 each); throws with a message when it does not compile */
export function keptCells(m: Mesh, src: string, params: readonly Param[], of: Uint8Array | null, centres = cellCentres(m)): Uint8Array {
	const d = m.dim, lo = Array<number>(d).fill(Infinity), hi = Array<number>(d).fill(-Infinity);
	for (let i = 0; i < m.nodes.length; i++) { const v = m.nodes[i]!, k = i % d; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v; }
	const keep = elementCondition(src, new Map(params) as unknown as Parameters<typeof elementCondition>[1], d === 2 ? 2 : 3)(centres, lo, hi);
	if (of) for (let e = 0; e < keep.length; e++) if (!of[m.cells.domain[e]!]) keep[e] = 1;
	return keep;
}

export class Scene {
	private readonly m: Mesh;
	readonly topo: FaceTopology;
	private c0: [number, number, number];
	private mids: Float64Array | null = null;
	private geo: GeometryLines | null = null;
	/** cells and faces of the last answer, for the cursor */
	private on: Uint8Array | null = null;
	private face: Uint8Array | null = null;
	/** displacement at the nodes and its scale, as drawn */
	disp: ArrayLike<number> | null = null;
	constructor(m: Mesh) { this.m = m; this.topo = faceTopology(m); this.c0 = bbox3(m.nodes).c; }
	private get centres(): Float64Array { return (this.mids ??= cellCentres(this.m)); }

	lines(): GeometryLines & { bodies: number[][] } { this.geo ??= geometryLines(this.m); return { ...this.geo, bodies: bodiesOfFaces(this.m, this.topo) }; }

	surface(q: SceneRequest): SceneSurface {
		const D = this.m.cells.domain, n = D.length;
		let on: Uint8Array | null = null, error = '';
		const and = (f: (e: number) => boolean) => { on ??= new Uint8Array(n).fill(1); for (let e = 0; e < n; e++) if (on[e] && !f(e)) on[e] = 0; };
		if (q.on) { const s = q.on; and((e) => s[e] === 1); }
		if (q.dom) { const s = q.dom; and((e) => s[D[e]!] === 1); }
		if (q.where) {
			try { const k = keptCells(this.m, q.where.src, q.where.params, q.where.of, this.centres); and((e) => k[e] === 1); }
			catch (e) { error = (e as Error).message; }
		}
		this.on = on; this.face = q.face;
		const list = shownFaces(this.topo, on, q.face), s = surfaceOf(this.m, this.topo, list);
		let faint: Soup | null = null, cells = n;
		if (on) {
			const o: Uint8Array = on;
			cells = o.reduce((a, x) => a + x, 0);
			if (q.faint) { const r = surfaceOf(this.m, this.topo, shownFaces(this.topo, o.map((x) => 1 - x))); faint = { pos: r.pos, node: r.node }; }
		}
		return { ...s, faint, cells, total: n, error };
	}

	/** triangles of whole entities, hidden or not: the closed surface of bodies, and faces */
	soup(dom: Uint8Array | null, bnd: Uint8Array | null): Soup {
		const T = this.topo, D = this.m.cells.domain, out: number[] = [];
		for (let f = 0; f < T.n; f++) {
			const a = dom ? dom[D[T.a[f]!]!] === 1 : false, b = dom && T.b[f]! >= 0 ? dom[D[T.b[f]!]!] === 1 : false;
			if (a !== b || (bnd && T.bnd[f]! >= 0 && bnd[T.bnd[f]!])) out.push(f, b && !a ? T.b[f]! : T.a[f]!);
		}
		const s = surfaceOf(this.m, T, Int32Array.from(out));
		return { pos: s.pos, node: s.node };
	}

	/** Faces along a ray (viewer frame), nearest first: those on the drawn surface and the faces between shown bodies. */
	pick(o: readonly number[], d: readonly number[], scale = 0, clip: { n: readonly number[]; d: number } | null = null): Hit[] {
		const T = this.topo, N = this.m.nodes, D = this.m.cells.domain, on = this.on, c = this.c0, M = this.centres, U = scale ? this.disp : null, hits: Hit[] = [];
		const p = [0, 0, 0, 0, 0, 0, 0, 0, 0];
		const at = (i: number, k: number) => { for (let j = 0; j < 3; j++) p[3 * k + j] = N[3 * i + j]! - c[j]! + (U ? scale * U[3 * i + j]! : 0); };
		const tri = (): number => {
			const e1x = p[3]! - p[0]!, e1y = p[4]! - p[1]!, e1z = p[5]! - p[2]!, e2x = p[6]! - p[0]!, e2y = p[7]! - p[1]!, e2z = p[8]! - p[2]!;
			const px = d[1]! * e2z - d[2]! * e2y, py = d[2]! * e2x - d[0]! * e2z, pz = d[0]! * e2y - d[1]! * e2x, det = e1x * px + e1y * py + e1z * pz;
			if (det === 0) return -1;
			const tx = o[0]! - p[0]!, ty = o[1]! - p[1]!, tz = o[2]! - p[2]!, u = (tx * px + ty * py + tz * pz) / det;
			if (u < -1e-9 || u > 1 + 1e-9) return -1;
			const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0]! * qx + d[1]! * qy + d[2]! * qz) / det;
			return v < -1e-9 || u + v > 1 + 1e-9 ? -1 : (e2x * qx + e2y * qy + e2z * qz) / det;
		};
		for (let f = 0; f < T.n; f++) {
			const a = T.a[f]!, b = T.b[f]!, k = T.bnd[f]!, how = this.face && k >= 0 ? this.face[k]! : 0;
			const sa = !on || on[a] === 1, sb = b >= 0 && (!on || on[b] === 1), drawn = how !== FACE_HIDDEN && (sa !== sb || how === FACE_SHOWN);
			if (!drawn && (k < 0 || how === FACE_HIDDEN || !(sa && sb))) continue;
			const n = T.nodes;
			at(n[4 * f]!, 0); at(n[4 * f + 1]!, 1); at(n[4 * f + 2]!, 2);
			let t = tri();
			if (t <= 0 && n[4 * f + 3]! >= 0) { at(n[4 * f + 2]!, 1); at(n[4 * f + 3]!, 2); t = tri(); }
			if (t <= 0) continue;
			if (clip && clip.n.reduce((s, x, j) => s + x * (o[j]! + t * d[j]!), 0) > clip.d) continue;
			// the cell whose middle lies further along the ray is behind the face
			let s = 0;
			for (let j = 0; j < 3; j++) s += (M[3 * a + j]! - N[3 * n[4 * f]! + j]!) * d[j]!;
			let ref = 0;
			for (let j = 0; j < 3; j++) ref += (o[j]! + t * d[j]! - p[j]!) * d[j]!;
			const aFar = s > ref, A = sa ? D[a]! : -1, B = sb ? D[b]! : -1;
			hits.push({ t, bnd: k, near: aFar ? B : A, far: aFar ? A : B, drawn });
		}
		// faces in one plane differ by rounding only: always the same one first, or a second click would take the other
		return hits.sort((x, y) => (Math.abs(x.t - y.t) > 1e-9 * y.t ? x.t - y.t : y.bnd - x.bnd));
	}
}
