// SPDX-License-Identifier: GPL-3.0-or-later
// Outer surface of a solved mesh for the background of the banner (DevLog-090), as lines: what scripts/banner-media.ts writes
// and mesh-draw.ts draws. Only element edges are lines; the sides that divide a curved face are marked and stay invisible.
// File (gzip): u32 vertices, u32 triangles, f32 half size of the box in x y z; then positions in 16 bit over the box (all x,
// all y, all z, each as step from the one before), corners of the triangles in 16 bit as distance below the next unused
// vertex (of both lists first the low bytes, then the high ones), and one byte per triangle whose bits 0 to 2 say that side
// 01, 12, 20 is an element edge. Pure (test/banner.test.ts).

export interface Lines { /** half size of the box */ half: [number, number, number]; /** x y z of each vertex, 0..65535 over the box */ pos: Uint16Array; tri: Uint16Array; /** ends of the element edges, each once */ seg: Uint16Array }

/** straight parts of a curved element edge */
const PARTS = 4;
/** faces of a tet10 with their mid nodes: corners a b c, mids ab bc ca (node order of packages/mesh/src/refine.ts) */
const FACES = [[0, 2, 1, 6, 5, 4], [0, 1, 3, 4, 8, 7], [1, 2, 3, 5, 9, 8], [0, 3, 2, 7, 9, 6]] as const;

/** outer surface of a mesh of tet10; curved faces are divided so that they follow the shape */
export function outer(nodes: ArrayLike<number>, conn: ArrayLike<number>): { pos: number[]; tri: number[]; bits: number[] } {
	const once = new Map<string, number[] | null>();
	for (let c = 0; c < conn.length; c += 10) for (const F of FACES) {
		const f = F.map((k) => conn[c + k]!), key = f.slice(0, 3).sort((a, b) => a - b).join();
		once.set(key, once.has(key) ? null : f);
	}
	const at = (n: number): number[] => [nodes[3 * n]!, nodes[3 * n + 1]!, nodes[3 * n + 2]!], pos: number[] = [], tri: number[] = [], bits: number[] = [], ids = new Map<string, number>();
	const put = (key: string, p: () => number[]) => { let i = ids.get(key); if (i === undefined) { ids.set(key, (i = pos.length / 3)); pos.push(...p()); } return i; };
	/** the mid node lies off the middle by more than a thousandth of the length */
	const bent = (a: number, b: number, m: number) => { const A = at(a), B = at(b), M = at(m); return Math.hypot(...M.map((x, k) => x - (A[k]! + B[k]!) / 2)) > 1e-3 * Math.hypot(...A.map((x, k) => x - B[k]!)); };
	const faces = [...once.values()].filter((f) => f !== null).map((f) => ({ f, n: bent(f[0]!, f[1]!, f[3]!) || bent(f[1]!, f[2]!, f[4]!) || bent(f[2]!, f[0]!, f[5]!) ? PARTS : 1 }));
	/** edges, by their mid nodes, that an undivided face draws in one piece: a divided one beside it leaves them out */
	const whole = new Set(faces.flatMap(({ f, n }) => (n === 1 ? f.slice(3) : [])));
	for (const { f, n } of faces) {
		const [a, b, c] = f as [number, number, number], side = f.slice(3).map((m) => n === 1 || !whole.has(m));
		const P = f.map(at);
		// point i, j of the face: weights 1 - (i + j) / n, i / n, j / n of the corners a b c
		const point = (i: number, j: number) => {
			const v = i / n, w = j / n, u = 1 - v - w, N = [u * (2 * u - 1), v * (2 * v - 1), w * (2 * w - 1), 4 * u * v, 4 * v * w, 4 * w * u];
			const on = (p: number, q: number, k: number) => (k === 0 ? `${p}` : k === n ? `${q}` : p < q ? `${p}-${q}:${k}` : `${q}-${p}:${n - k}`);
			const key = j === 0 ? on(a, b, i) : i === 0 ? on(a, c, j) : i + j === n ? on(b, c, j) : `${a},${b},${c}:${i},${j}`;
			return put(key, () => [0, 1, 2].map((k) => N.reduce((s, x, m) => s + x * P[m]![k]!, 0)));
		};
		for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) {
			tri.push(point(i, j), point(i + 1, j), point(i, j + 1)); bits.push((side[0] && j === 0 ? 1 : 0) | (side[1] && i + j + 1 === n ? 2 : 0) | (side[2] && i === 0 ? 4 : 0));
			if (i + j + 2 <= n) { tri.push(point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)); bits.push(0); }
		}
	}
	return { pos, tri, bits };
}

export function encode(m: { pos: number[]; tri: number[]; bits: number[] }): Uint8Array {
	const nT = m.bits.length, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
	m.pos.forEach((x, i) => { lo[i % 3] = Math.min(lo[i % 3]!, x); hi[i % 3] = Math.max(hi[i % 3]!, x); });
	// vertices in the order of their first use, so that most numbers are small
	const as = new Map<number, number>(), order: number[] = [], idx: number[] = [];
	for (const v of m.tri) { const next = as.size; let k = as.get(v); if (k === undefined) { as.set(v, (k = next)); order.push(v); } idx.push(next - k); }
	const nV = order.length, pos: number[] = [];
	if (nV > 65535) throw new Error(`${nV} vertices do not fit 16 bit`);
	for (let k = 0; k < 3; k++) { let last = 0; for (const v of order) { const q = Math.round(((m.pos[3 * v + k]! - lo[k]!) / (hi[k]! - lo[k]! || 1)) * 65535); pos.push((q - last) & 65535); last = q; } }
	const out = new Uint8Array(20 + 6 * nV + 7 * nT), d = new DataView(out.buffer);
	d.setUint32(0, nV, true); d.setUint32(4, nT, true);
	for (let k = 0; k < 3; k++) d.setFloat32(8 + 4 * k, (hi[k]! - lo[k]!) / 2, true);
	let at = 20;
	for (const list of [pos, idx]) { list.forEach((x, i) => { out[at + i] = x & 255; out[at + list.length + i] = x >> 8; }); at += 2 * list.length; }
	out.set(m.bits, at);
	return out;
}

export function decode(b: Uint8Array): Lines {
	const d = new DataView(b.buffer, b.byteOffset, b.byteLength), nV = d.getUint32(0, true), nT = d.getUint32(4, true);
	if (b.length !== 20 + 6 * nV + 7 * nT) throw new Error('not a mesh file');
	const pos = new Uint16Array(3 * nV), tri = new Uint16Array(3 * nT), P = 20, T = P + 6 * nV, B = T + 6 * nT;
	for (let k = 0; k < 3; k++) for (let v = 0, last = 0; v < nV; v++) { const i = k * nV + v; last = (last + b[P + i]! + 256 * b[P + 3 * nV + i]!) & 65535; pos[3 * v + k] = last; }
	for (let i = 0, next = 0; i < tri.length; i++) { const x = b[T + i]! + 256 * b[T + 3 * nT + i]!; tri[i] = next - x; if (!x) next++; }
	const seen = new Set<number>(), seg: number[] = [];
	for (let i = 0; i < tri.length; i++) {
		if (!(b[B + ((i / 3) | 0)]! & (1 << i % 3))) continue;
		const p = tri[i]!, q = tri[i % 3 === 2 ? i - 2 : i + 1]!, key = p < q ? p * 65536 + q : q * 65536 + p;
		if (!seen.has(key)) { seen.add(key); seg.push(p, q); }
	}
	return { half: [d.getFloat32(8, true), d.getFloat32(12, true), d.getFloat32(16, true)], pos, tri, seg: new Uint16Array(seg) };
}

/** size the picture is laid out for: it covers the banner, and the body stands right of what lies in front */
export const STAGE = { w: 1120, h: 480, x: 0.64 } as const;
export interface View { /** middle of the body, px */ x: number; y: number; /** px of a unit length at a unit distance */ f: number; right: number[]; up: number[]; /** to the camera */ dir: number[]; dist: number; near: number; far: number }
/** camera of a mesh in a box of w x h px; `at` 0..1 is the time in one swing. Perspective of the workbench */
export function view(half: readonly number[], c: { az: number; el: number; swing: number; zoom: number }, at: number, w: number, h: number): View {
	const rad = Math.PI / 180, a = (c.az + c.swing * Math.cos(2 * Math.PI * at)) * rad, e = c.el * rad, open = 17.5 * rad, r = Math.hypot(...half), dist = (1.08 * r) / Math.sin(open) / c.zoom;
	return { x: STAGE.x * w, y: h / 2, f: (Math.max(w / STAGE.w, h / STAGE.h) * STAGE.h) / 2 / Math.tan(open), right: [-Math.sin(a), Math.cos(a), 0], up: [-Math.cos(a) * Math.sin(e), -Math.sin(a) * Math.sin(e), Math.cos(e)], dir: [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)], dist, near: dist - 1.05 * r, far: dist + 1.05 * r };
}
