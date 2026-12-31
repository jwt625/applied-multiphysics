// SPDX-License-Identifier: GPL-3.0-or-later
// 3D post kernels on C2 meshes (DevLog-011 s.1.5), run in the post worker; only display arrays leave it.
// - exterior: boundary faces of tet4 / tet10 (corners) / hex8 / prism6 cells (faces seen once), triangulated,
//   de-indexed so nodal (H1) and per-cell (DG0) values map to vertices directly.
// - slices and isosurfaces: the points of a cut (`cutPoints`), each with its cell and the values of the shape functions
//   there, so that every field is read as the solution has it (DevLog-094). Tetrahedra are cut by the case table of the
//   isosurface kernel of advanced-packaging-atlas app/src/lib/sim/post.ts at fe39985 (GPL-3.0-or-later); hex8 are 6 of
//   them around the 0-6 diagonal in VTK order, prism6 are 3.
import type { Mesh } from '@amp/spec/types';
import { shape } from '@amp/physics/common/lagrange';
import { refinePattern } from './field2d.ts';
import { cellInfo } from './cell-tables.ts';
import { faceTopology, shownFaces, type FaceTopology } from './entities.ts';

type V3 = [number, number, number];

export function bbox3(N: ArrayLike<number>): { lo: V3; hi: V3; c: V3; diag: number } {
	const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
	for (let i = 0; i < N.length; i += 3) for (let k = 0; k < 3; k++) { const v = N[i + k]!; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v; }
	const c: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
	return { lo, hi, c, diag: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) };
}

export { cellInfo };

export interface Surface {
	/** triangle soup: 9 floats per triangle, metres relative to `c0` */
	pos: Float32Array;
	/** node index per vertex (nodal fields and displacement); for tet10 mid-edge vertices the mid-edge node */
	node: Int32Array;
	/** the two corner nodes of the edge of a mid-edge vertex (corner vertices: the node twice), for P1 fields */
	pair: Int32Array;
	/** cell index per vertex (DG0 fields) */
	cell: Int32Array;
	/** boundary index per triangle (-1: inside a body, where the view cut elements away) */
	face: Int32Array;
	/** smooth outward unit normal per vertex (area-weighted over the faces at the node within a 35 deg crease) */
	nrm: Float32Array;
	/** wireframe segments: pairs of node indices; an edge with a node in its middle is two segments through it */
	edges: Int32Array;
	/** feature edges (dihedral angle between the adjacent exterior faces above 30 deg): segments as in `edges` */
	features: Int32Array;
	c0: V3;
}

/** tet10 mid-edge node (VTK order: corners, (01) (12) (02) (03) (13) (23)) of the local corner pair. */
const TET10_MID: Record<string, number> = { '0,1': 4, '1,2': 5, '0,2': 6, '0,3': 7, '1,3': 8, '2,3': 9 };

/**
 * Exterior faces (seen by one cell only), oriented outward (cell centroid test), triangulated. tet10 faces are split
 * into 4 triangles through their mid-edge nodes, so curved faces are drawn curved and P2 nodal values are exact at
 * all 6 face nodes (DevLog-015). `on` (1 per cell): the surface of these cells only.
 */
export function exterior(m: Mesh, on: Uint8Array | null = null): Surface {
	const t = faceTopology(m);
	return surfaceOf(m, t, shownFaces(t, on));
}

/** The surface made of the given faces, as pairs (face of the topology, cell it is seen from; the normal points away from it). */
export function surfaceOf(m: Mesh, topo: FaceTopology, list: Int32Array): Surface {
	const { npe, faces } = cellInfo(m);
	const C = m.cells.conn, N = m.nodes, nn = N.length / 3;
	const quad = m.cells.type === 'tet10';
	const c0 = bbox3(N).c;
	const P = (i: number, k: number) => N[3 * i + k]!;
	const tri: number[] = [], triCell: number[] = [], triPair: number[] = [], triFace: number[] = [];
	// element edges of the drawn faces: end nodes, number of faces, normals of the first two
	const edges: number[] = [], en: number[] = [], ec: number[] = [], em: number[] = [];
	const at = new Map<number, number>();
	const fnormal = (a: number, b: number, c: number): number[] => {
		const u = [P(b, 0) - P(a, 0), P(b, 1) - P(a, 1), P(b, 2) - P(a, 2)], w = [P(c, 0) - P(a, 0), P(c, 1) - P(a, 1), P(c, 2) - P(a, 2)];
		return [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
	};
	const unit = (v: number[]) => { const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1; return [v[0]! / l, v[1]! / l, v[2]! / l]; };
	for (let q = 0; q < list.length; q += 2) {
		const face = list[q]!, cell = list[q + 1]!, bn = topo.bnd[face]!;
		let loc = faces[topo.a[face] === cell ? topo.fa[face]! : topo.fb[face]!]!;
		let f = loc.map((k) => C[npe * cell + k]!);
		// outward: the face normal points away from the cell centroid
		const nc = Math.min(npe, quad ? 4 : npe);
		const cc = [0, 0, 0];
		for (let k = 0; k < nc; k++) for (let d = 0; d < 3; d++) cc[d]! += P(C[npe * cell + k]!, d) / nc;
		const fc = [0, 0, 0];
		for (const n of f) for (let d = 0; d < 3; d++) fc[d]! += P(n, d) / f.length;
		const n0 = fnormal(f[0]!, f[1]!, f[2]!);
		if (n0[0]! * (fc[0]! - cc[0]!) + n0[1]! * (fc[1]! - cc[1]!) + n0[2]! * (fc[2]! - cc[2]!) < 0) { f = [...f].reverse(); loc = [...loc].reverse(); }
		const fn = unit(fnormal(f[0]!, f[1]!, f[2]!));
		const push = (a: number, b: number, c: number, pa: [number, number], pb: [number, number], pc: [number, number]) => { tri.push(a, b, c); triCell.push(cell); triFace.push(bn); triPair.push(...pa, ...pb, ...pc); };
		if (quad && f.length === 3) {
			const mid = (i: number, j: number) => { const a = loc[i]!, b = loc[j]!; return C[npe * cell + TET10_MID[a < b ? `${a},${b}` : `${b},${a}`]!]!; };
			const [A, B, Cc] = f as [number, number, number];
			const ab = mid(0, 1), bc = mid(1, 2), ca = mid(2, 0);
			push(A, ab, ca, [A, A], [A, B], [Cc, A]);
			push(ab, B, bc, [A, B], [B, B], [B, Cc]);
			push(ca, bc, Cc, [Cc, A], [B, Cc], [Cc, Cc]);
			push(ab, bc, ca, [A, B], [B, Cc], [Cc, A]);
		} else for (let k = 1; k + 1 < f.length; k++) push(f[0]!, f[k]!, f[k + 1]!, [f[0]!, f[0]!], [f[k]!, f[k]!], [f[k + 1]!, f[k + 1]!]);
		for (let k = 0; k < f.length; k++) {
			const a = f[k]!, b = f[(k + 1) % f.length]!, key = a < b ? a * nn + b : b * nn + a;
			const e = at.get(key);
			if (e === undefined) { at.set(key, ec.length); edges.push(a, b); const i = loc[k]!, j = loc[(k + 1) % f.length]!; em.push(quad ? C[npe * cell + TET10_MID[i < j ? `${i},${j}` : `${j},${i}`]!]! : -1); ec.push(1); en.push(fn[0]!, fn[1]!, fn[2]!, 0, 0, 0); }
			else { if (ec[e] === 1) for (let d = 0; d < 3; d++) en[6 * e + 3 + d] = fn[d]!; ec[e]!++; }
		}
	}
	// smooth normals: per node, area-weighted triangle normals; each vertex takes those within 35 deg of its own face
	const nT = tri.length / 3;
	const tn = new Float64Array(3 * nT);
	const start = new Int32Array(nn + 1);
	for (let i = 0; i < tri.length; i++) start[tri[i]! + 1]!++;
	for (let i = 0; i < nn; i++) start[i + 1]! += start[i]!;
	const fill = start.slice(0, nn), of = new Int32Array(tri.length);
	for (let t = 0; t < nT; t++) {
		const n = fnormal(tri[3 * t]!, tri[3 * t + 1]!, tri[3 * t + 2]!);
		tn.set(n, 3 * t);
		for (let k = 0; k < 3; k++) of[fill[tri[3 * t + k]!]!++] = t;
	}
	const cosC = Math.cos((35 * Math.PI) / 180);
	const pos = new Float32Array(9 * nT), nrm = new Float32Array(9 * nT), node = new Int32Array(3 * nT), cell = new Int32Array(3 * nT), pair = new Int32Array(6 * nT);
	for (let t = 0; t < nT; t++) {
		const own = unit([tn[3 * t]!, tn[3 * t + 1]!, tn[3 * t + 2]!]);
		for (let k = 0; k < 3; k++) {
			const id = tri[3 * t + k]!, o = 3 * (3 * t + k);
			let sx = 0, sy = 0, sz = 0;
			for (let r = start[id]!; r < start[id + 1]!; r++) {
				const q = of[r]!, qx = tn[3 * q]!, qy = tn[3 * q + 1]!, qz = tn[3 * q + 2]!, l = Math.hypot(qx, qy, qz) || 1;
				if ((qx * own[0]! + qy * own[1]! + qz * own[2]!) / l >= cosC) { sx += qx; sy += qy; sz += qz; }
			}
			const n = unit([sx, sy, sz]);
			for (let d = 0; d < 3; d++) { pos[o + d] = P(id, d) - c0[d]!; nrm[o + d] = n[d]!; }
			node[3 * t + k] = id;
			cell[3 * t + k] = triCell[t]!;
			pair[2 * (3 * t + k)] = triPair[6 * t + 2 * k]!;
			pair[2 * (3 * t + k) + 1] = triPair[6 * t + 2 * k + 1]!;
		}
	}
	const feat: number[] = [], wire: number[] = [];
	const lay = (o: number[], e: number) => { const a = edges[2 * e]!, b = edges[2 * e + 1]!, m = em[e]!; if (m < 0) o.push(a, b); else o.push(a, m, m, b); };
	const cos30 = Math.cos(Math.PI / 6);
	for (let e = 0; e < ec.length; e++) lay(wire, e);
	for (let e = 0; e < ec.length; e++) if (ec[e] === 1 || en[6 * e]! * en[6 * e + 3]! + en[6 * e + 1]! * en[6 * e + 4]! + en[6 * e + 2]! * en[6 * e + 5]! < cos30) lay(feat, e);
	return { pos, node, pair, cell, face: Int32Array.from(triFace), nrm, edges: Int32Array.from(wire), features: Int32Array.from(feat), c0 };
}

/** What is read at the points of a cut: a v + b of one component, of the length of the vector (comp -1), or every component ('all'). */
export interface CutField {
	/** values at the nodes */
	data: ArrayLike<number>;
	components: number;
	comp: number | 'all';
	/** values per (cell, local node), index (cell npe + node) components + component, read instead of `data`: a field that jumps at interfaces */
	perCell?: ArrayLike<number> | null;
	/** values at the corners only (a linear field on cells with middle nodes) */
	p1?: boolean;
	a?: number;
	b?: number;
}

/** Points of a cut through the cells. Fields are read there with the shape functions of the point's own cell. */
export interface CutPoints {
	n: number;
	cell: Int32Array;
	/** reference coordinates, 3 per point */
	ref: Float64Array;
	/** values of the shape functions, one per node of the cell and point */
	w: Float64Array;
	/** three points per triangle */
	index: Uint32Array;
	/** level of division that was used */
	r: number;
}

/** Most triangles of one cut (the number of the 2D view); the level of division goes down to stay below. */
export const CUT_TRIANGLES = 3e5;

/** Largest level up to r with n r^2 triangles below the limit (at least 1). */
const cappedLevel = (n: number, r: number, cap: number): number => Math.max(1, Math.min(r, Math.floor(Math.sqrt(cap / Math.max(1, n)))));

const MIDS10 = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] as const;
const REF: Record<string, number[]> = {
	tet4: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
	hex8: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
	prism6: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1]
};
REF.tet10 = REF.tet4!;
const DN = new Float64Array(30), XI = new Float64Array(3), WT = new Float64Array(10);
/** Shape functions of a cell type at (x, y, z) into WT; tet10 written out, because a cut asks for them at 1e5 points. */
export function weights(type: Mesh['cells']['type'], x: number, y: number, z: number): Float64Array {
	if (type === 'tet10') {
		const l = 1 - x - y - z;
		WT[0] = l * (2 * l - 1); WT[1] = x * (2 * x - 1); WT[2] = y * (2 * y - 1); WT[3] = z * (2 * z - 1);
		WT[4] = 4 * l * x; WT[5] = 4 * x * y; WT[6] = 4 * l * y; WT[7] = 4 * l * z; WT[8] = 4 * x * z; WT[9] = 4 * y * z;
		return WT;
	}
	XI[0] = x; XI[1] = y; XI[2] = z;
	if (type === 'prism6') { const l = 1 - x - y, h = 1 - z; WT[0] = l * h; WT[1] = x * h; WT[2] = y * h; WT[3] = l * z; WT[4] = x * z; WT[5] = y * z; } else shape(type, XI, WT, DN);
	return WT;
}

/** A cell divided k times along its edges: points of the reference cell, the shape functions there, tetrahedra between them. */
interface Net { np: number; ref: Float64Array; w: Float64Array; tets: number[][] }
const nets = new Map<string, Net>();
function netOf(m: Mesh, k: number): Net {
	const type = m.cells.type, key = `${type}${k}`;
	let net = nets.get(key);
	if (net) return net;
	const { npe, tets } = cellInfo(m), ref: number[] = [], out: number[][] = [];
	if (k === 1 || type === 'prism6') { ref.push(...REF[type]!); out.push(...tets); }
	else {
		const ids = new Map<number, number>(), id = (x: number, y: number, z: number) => { const q = (x * (k + 1) + y) * (k + 1) + z; let i = ids.get(q); if (i === undefined) { i = ref.length / 3; ids.set(q, i); ref.push(x / k, y / k, z / k); } return i; };
		if (type === 'hex8') { const H = REF.hex8!; for (let x = 0; x < k; x++) for (let y = 0; y < k; y++) for (let z = 0; z < k; z++) for (const t of tets) out.push(t.map((a) => id(x + H[3 * a]!, y + H[3 * a + 1]!, z + H[3 * a + 2]!))); }
		else {
			// u1 >= u2 >= u3 with u1 = 1 - L0, u2 = L2 + L3, u3 = L3: the cubes of the grid cut along their diagonals. On every
			// face the lines run along its edges, so neighbouring cells meet whatever the order of their nodes.
			const steps = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
			for (let x = 0; x < k; x++) for (let y = 0; y <= x; y++) for (let z = 0; z <= y; z++) for (const s of steps) {
				const u = [x, y, z], v = [[x, y, z]];
				for (const q of s) { u[q]!++; v.push([...u]); }
				if (v.every((p) => p[0]! >= p[1]! && p[1]! >= p[2]!)) out.push(v.map((p) => id(p[0]! - p[1]!, p[1]! - p[2]!, p[2]!)));
			}
		}
	}
	const np = ref.length / 3, w = new Float64Array(npe * np);
	for (let i = 0; i < np; i++) w.set(weights(type, ref[3 * i]!, ref[3 * i + 1]!, ref[3 * i + 2]!).subarray(0, npe), npe * i);
	net = { np, ref: Float64Array.from(ref), w, tets: out };
	nets.set(key, net);
	return net;
}

/** Reader of the values of a field at the nodes of a cell: `q` per node into `V`. */
function reader(m: Mesh, f: CutField): { q: number; V: Float64Array; read: (e: number) => void } {
	const { npe } = cellInfo(m), C = m.cells.conn, nc = f.components, one = nc === 1 || (typeof f.comp === 'number' && f.comp >= 0), j0 = one && nc > 1 ? (f.comp as number) : 0, q = one ? 1 : nc, V = new Float64Array(npe * q), D = f.data, P = f.perCell ?? null, lin = !!f.p1 && npe === 10, nk = lin ? 4 : npe;
	return { q, V, read: (e) => {
		for (let k = 0; k < nk; k++) for (let j = 0; j < q; j++) V[q * k + j] = P ? P[(npe * e + k) * nc + j0 + j]! : D[nc * C[npe * e + k]! + j0 + j]!;
		if (lin) for (let k = 0; k < 6; k++) { const [a, b] = MIDS10[k]!; for (let j = 0; j < q; j++) V[q * (4 + k) + j] = 0.5 * (V[q * a + j]! + V[q * b + j]!); }
	} };
}

/** The values at the corners alone give the field in the cell (it is linear there). */
function isLinear(type: string, V: Float64Array, tol: number): boolean {
	const far = (x: number, y: number) => Math.abs(x - y) > tol;
	if (type === 'tet10') return !MIDS10.some(([a, b], k) => far(V[4 + k]!, 0.5 * (V[a]! + V[b]!)));
	if (type === 'hex8') { const x = V[1]! - V[0]!, y = V[3]! - V[0]!, z = V[4]! - V[0]!; return !(far(V[2]! - V[0]!, x + y) || far(V[5]! - V[0]!, x + z) || far(V[7]! - V[0]!, y + z) || far(V[6]! - V[0]!, x + y + z)); }
	return true;
}

/**
 * The surface f = level. Where f is linear in every cell that it crosses, each is cut once, exactly, and its triangles are
 * divided r times along their edges (the pattern of the 2D view). Otherwise all these cells are divided r times, f is
 * taken at the corners of the pieces, and the crossing on each edge is solved for, so that the surface follows f. Never
 * both ways in one surface: the points on the side between two such cells differ, and the drawing has holes there.
 * Where a side of a cell lies on the surface, the cell with the smaller values has it. `on` (1 per cell): these cells only.
 */
export function cutPoints(m: Mesh, f: CutField, level: number, r: number, on: Uint8Array | null = null): CutPoints {
	const { npe, nC, tets } = cellInfo(m), type = m.cells.type, { q, V, read } = reader(m, f), a = f.a ?? 1, b = f.b ?? 0;
	const at = (w: ArrayLike<number>, o: number): number => {
		if (q === 1) { let s = 0; for (let k = 0; k < npe; k++) s += w[o + k]! * V[k]!; return a * s + b; }
		let t = 0;
		for (let j = 0; j < q; j++) { let s = 0; for (let k = 0; k < npe; k++) s += w[o + k]! * V[q * k + j]!; t += s * s; }
		return a * Math.sqrt(t) + b;
	};
	/** can the level be in the cell: a quadratic goes past its nodal values by less than their spread */
	let lo = 0, hi = 0;
	const near = (past: number): boolean => {
		lo = Infinity; hi = -Infinity;
		for (let k = 0; k < npe; k++) { let v: number; if (q === 1) v = V[k]!; else { let t = 0; for (let j = 0; j < q; j++) t += V[q * k + j]! ** 2; v = Math.sqrt(t); } v = a * v + b; if (v < lo) lo = v; if (v > hi) hi = v; }
		return level >= lo - past * (hi - lo) && level <= hi + past * (hi - lo);
	};
	const linear = () => q === 1 && isLinear(type, V, 1e-9 * Math.abs((hi - lo) / (a || 1)));
	let k = Math.max(1, r), cross = 0, bent = false;
	if (k > 1) {
		for (let e = 0; e < nC; e++) { if (on && !on[e]) continue; read(e); if (near(0)) cross++; bent ||= near(1) && !linear(); }
		// a piece of surface through a tetrahedron divided k times has about 2 k^2 triangles
		k = cappedLevel(2 * tets.length * cross, k, CUT_TRIANGLES);
	}
	// cells cut once: 9 reference coordinates per triangle. Divided cells: their points, each once per cell, and triangles.
	const whole: number[] = [], wc: number[] = [], ref: number[] = [], pc: number[] = [], pieces: number[] = [];
	const nk = Math.max(npe, netOf(m, k).np), S = new Float64Array(nk), P: number[] = [], inside: number[] = [], outside: number[] = [], done = new Int32Array(nk * nk).fill(-1), used: number[] = [];
	/** place of the level on the edge from i to j of the net */
	const crossing = (R: Float64Array, i: number, j: number, exact: boolean): number => {
		let t0 = 0, t1 = 1, s0 = S[i]! - level, s1 = S[j]! - level, t = s0 / (s0 - s1);
		if (exact || s0 === 0 || s1 === 0) return t;
		const f = () => at(weights(type, (1 - t) * R[3 * i]! + t * R[3 * j]!, (1 - t) * R[3 * i + 1]! + t * R[3 * j + 1]!, (1 - t) * R[3 * i + 2]! + t * R[3 * j + 2]!), 0) - level;
		if (q === 1 && type === 'tet10') {
			// a quadratic along the edge: solved from its value in the middle, the root between the ends
			t = 0.5;
			const c2 = 2 * (s0 + s1 - 2 * f()), c1 = s1 - s0 - c2, D = Math.sqrt(Math.max(0, c1 * c1 - 4 * c2 * s0)), g = -0.5 * (c1 + (c1 < 0 ? -D : D)), x = s0 / g;
			return x >= 0 && x <= 1 ? x : g / c2;
		}
		// regula falsi; the end that stays twice counts half
		for (let n = 0, tol = 1e-10 * (hi - lo), was = 0; n < 40; n++) {
			const v = f();
			if (Math.abs(v) <= tol) break;
			if (v > 0 === s0 > 0) { t0 = t; s0 = v; if (was === 1) s1 /= 2; was = 1; } else { t1 = t; s1 = v; if (was === 2) s0 /= 2; was = 2; }
			t = t0 + ((t1 - t0) * s0) / (s0 - s1);
		}
		return t;
	};
	const flat = (L: number[], i: number, j: number, l: number) => {
		const ux = L[3 * j]! - L[3 * i]!, uy = L[3 * j + 1]! - L[3 * i + 1]!, uz = L[3 * j + 2]! - L[3 * i + 2]!, vx = L[3 * l]! - L[3 * i]!, vy = L[3 * l + 1]! - L[3 * i + 1]!, vz = L[3 * l + 2]! - L[3 * i + 2]!;
		return (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2 < 1e-26;
	};
	for (let e = 0; e < nC; e++) {
		if (on && !on[e]) continue;
		read(e);
		if (!near(1)) continue;
		const lin = !bent && linear(), net = netOf(m, lin ? 1 : k);
		if (lin && (level < lo || level > hi)) continue;
		// of a linear field the values at the corners themselves, without the rounding of the sum
		for (let i = 0; i < net.np; i++) S[i] = lin ? a * V[i]! + b : at(net.w, npe * i);
		const L = lin ? P : ref, point = (i: number, j: number): number => {
			const u = i < j ? i : j, v = i < j ? j : i, key = u * nk + v;
			if (!lin && done[key]! >= 0) return done[key]!;
			const t = crossing(net.ref, u, v, lin), n = L.length / 3;
			for (let d = 0; d < 3; d++) L.push((1 - t) * net.ref[3 * u + d]! + t * net.ref[3 * v + d]!);
			if (!lin) { done[key] = n; used.push(key); pc.push(e); }
			return n;
		}, tri = (i: number, j: number, l: number) => {
			if (flat(L, i, j, l)) return;
			if (!lin) { pieces.push(i, j, l); return; }
			for (const v of [i, j, l]) whole.push(P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!);
			wc.push(e);
		};
		for (const t of net.tets) {
			inside.length = outside.length = P.length = 0;
			for (const i of t) (S[i]! >= level ? inside : outside).push(i);
			if (!inside.length || !outside.length) continue;
			if (inside.length === 2) {
				const [i, j] = inside as [number, number], [u, v] = outside as [number, number], A = point(i, u), B = point(i, v), D = point(j, v), F = point(j, u);
				tri(A, B, D); tri(A, D, F);
			} else {
				const one = (inside.length === 1 ? inside : outside)[0]!, [x, y, z] = (inside.length === 1 ? outside : inside) as [number, number, number];
				tri(point(one, x), point(one, y), point(one, z));
			}
		}
		for (const u of used) done[u] = -1;
		used.length = 0;
	}
	const R = cappedLevel(wc.length, Math.max(1, r), Math.max(1, CUT_TRIANGLES - pieces.length / 3)), pat = refinePattern(R), n = pat.np * wc.length + pc.length;
	const out: CutPoints = { n, cell: new Int32Array(n), ref: new Float64Array(3 * n), w: new Float64Array(npe * n), index: new Uint32Array(3 * pat.nSub * wc.length + pieces.length), r: wc.length ? R : k };
	let i = 0, s = 0;
	const put = (e: number, x: number, y: number, z: number) => { out.cell[i] = e; out.ref[3 * i] = x; out.ref[3 * i + 1] = y; out.ref[3 * i + 2] = z; const w = weights(type, x, y, z); for (let d = 0; d < npe; d++) out.w[npe * i + d] = w[d]!; i++; };
	for (let t = 0; t < wc.length; t++) {
		const o = 9 * t;
		for (let d = 0; d < 3 * pat.nSub; d++) out.index[s++] = i + pat.sub[d]!;
		for (let p = 0; p < pat.np; p++) {
			const l0 = pat.L[3 * p]!, l1 = pat.L[3 * p + 1]!, l2 = pat.L[3 * p + 2]!, x = (d: number) => l0 * whole[o + d]! + l1 * whole[o + 3 + d]! + l2 * whole[o + 6 + d]!;
			put(wc[t]!, x(0), x(1), x(2));
		}
	}
	for (const v of pieces) out.index[s++] = i + v;
	for (let v = 0; v < pc.length; v++) put(pc[v]!, ref[3 * v]!, ref[3 * v + 1]!, ref[3 * v + 2]!);
	return out;
}

/** Cut by the plane n . x = d (n unit): the points where the distance from it is zero. A node within rounding of the plane lies on it. */
export function slicePoints(m: Mesh, nrm: V3, d: number, r: number, on: Uint8Array | null = null): CutPoints {
	const N = m.nodes, s = new Float64Array(N.length / 3), tol = 1e-12 * bbox3(N).diag;
	for (let i = 0; i < s.length; i++) { const v = nrm[0] * N[3 * i]! + nrm[1] * N[3 * i + 1]! + nrm[2] * N[3 * i + 2]! - d; s[i] = Math.abs(v) < tol ? 0 : v; }
	return cutPoints(m, { data: s, components: 1, comp: 0 }, 0, r, on);
}

/** Values of a field at the points of a cut, one per point, or every component ('all'). */
export function valuesAt(m: Mesh, p: CutPoints, f: CutField): Float32Array {
	const { npe } = cellInfo(m), { q, V, read } = reader(m, f), all = f.comp === 'all', out = new Float32Array(p.n * (all ? q : 1)), a = f.a ?? 1, b = f.b ?? 0;
	for (let i = 0, e = -1; i < p.n; i++) {
		if (p.cell[i] !== e) read((e = p.cell[i]!));
		let t = 0, s = 0;
		for (let j = 0; j < q; j++) {
			s = 0;
			for (let k = 0; k < npe; k++) s += p.w[npe * i + k]! * V[q * k + j]!;
			if (all) out[q * i + j] = a * s + b; else t += s * s;
		}
		if (!all) out[i] = a * (q === 1 ? s : Math.sqrt(t)) + b;
	}
	return out;
}

/** Places of the points of a cut, 3 per point, relative to c0. */
export function placesAt(m: Mesh, p: CutPoints, c0: V3): Float32Array {
	const { npe } = cellInfo(m), C = m.cells.conn, N = m.nodes, out = new Float32Array(3 * p.n);
	for (let i = 0; i < p.n; i++) for (let d = 0; d < 3; d++) { let s = 0; const o = npe * p.cell[i]!; for (let k = 0; k < npe; k++) s += p.w[npe * i + k]! * N[3 * C[o + k]! + d]!; out[3 * i + d] = s - c0[d]!; }
	return out;
}

/** Total area of a cut (m^2), for tests and diagnostics. */
export function cutArea(p: ArrayLike<number>, index: ArrayLike<number>): number {
	let A = 0;
	for (let t = 0; t < index.length; t += 3) {
		const a = 3 * index[t]!, b = 3 * index[t + 1]!, c = 3 * index[t + 2]!;
		const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!;
		const vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
		A += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
	}
	return A;
}

/** Mean-ratio quality per cell: tets 12 (3|V|)^(2/3) / sum l^2 (1 = regular); hex/prism: min over their tets. */
export function cellQuality(m: Mesh): Float64Array {
	const { npe, nC, tets } = cellInfo(m);
	const C = m.cells.conn, N = m.nodes;
	const out = new Float64Array(nC);
	const tq = (a: number, b: number, c: number, d: number) => {
		const P = (i: number, k: number) => N[3 * i + k]!;
		const u = [P(b, 0) - P(a, 0), P(b, 1) - P(a, 1), P(b, 2) - P(a, 2)];
		const v = [P(c, 0) - P(a, 0), P(c, 1) - P(a, 1), P(c, 2) - P(a, 2)];
		const w = [P(d, 0) - P(a, 0), P(d, 1) - P(a, 1), P(d, 2) - P(a, 2)];
		const V = (u[0]! * (v[1]! * w[2]! - v[2]! * w[1]!) - u[1]! * (v[0]! * w[2]! - v[2]! * w[0]!) + u[2]! * (v[0]! * w[1]! - v[1]! * w[0]!)) / 6;
		let s = 0;
		for (const [x, y] of [[a, b], [a, c], [a, d], [b, c], [b, d], [c, d]] as const) s += (P(x, 0) - P(y, 0)) ** 2 + (P(x, 1) - P(y, 1)) ** 2 + (P(x, 2) - P(y, 2)) ** 2;
		return s > 0 ? (12 * Math.cbrt((3 * Math.abs(V)) ** 2)) / s : 0;
	};
	for (let e = 0; e < nC; e++) {
		let q = Infinity;
		for (const t of tets) q = Math.min(q, tq(C[npe * e + t[0]!]!, C[npe * e + t[1]!]!, C[npe * e + t[2]!]!, C[npe * e + t[3]!]!));
		out[e] = q;
	}
	return out;
}
