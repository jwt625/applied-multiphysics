// SPDX-License-Identifier: GPL-3.0-or-later
// Arrows of a vector field in 3D (pure): evenly spread nodes of the mesh, and their shape as one triangle soup.
import type { Mesh } from '@amp/spec/types';

/** One node per box of an even grid over the mesh (about `n` boxes along the longest side), the one nearest to its middle. */
export function spreadNodes(m: Mesh, on: Uint8Array | null, n = 12): Int32Array {
	const N = m.nodes, C = m.cells.conn, nC = m.cells.domain.length, npe = C.length / nC, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
	for (let i = 0; i < N.length; i++) { const v = N[i]!, k = i % 3; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v; }
	const w = Math.max(...hi.map((x, k) => x - lo[k]!)) / n, num = hi.map((x, k) => Math.max(1, Math.round((x - lo[k]!) / w))), step = hi.map((x, k) => (x - lo[k]!) / num[k]! || 1);
	const best = new Map<number, { i: number; d: number }>(), seen = new Uint8Array(N.length / 3);
	for (let e = 0; e < nC; e++) {
		if (on && !on[e]) continue;
		for (let k = 0; k < npe; k++) {
			const i = C[npe * e + k]!;
			if (seen[i]) continue;
			seen[i] = 1;
			let key = 0, d = 0;
			for (let j = 0; j < 3; j++) { const q = (N[3 * i + j]! - lo[j]!) / step[j]!, c = Math.min(num[j]! - 1, Math.floor(q)); key = key * num[j]! + c; d += (step[j]! * (q - c - 0.5)) ** 2; }
			const b = best.get(key);
			if (!b || d < b.d) best.set(key, { i, d });
		}
	}
	return Int32Array.from([...best.values()].map((b) => b.i).sort((a, b) => a - b));
}

/** Arrows from the nodes along the vectors, the longest one `len` long (m); positions relative to c0. */
export function arrowShape(m: Mesh, at: Int32Array, vec: ArrayLike<number>, c0: readonly number[], len: number, longest = 0): { pos: Float32Array; node: Int32Array; max: number } {
	let max = longest;
	if (!max) for (const i of at) max = Math.max(max, Math.hypot(vec[3 * i]!, vec[3 * i + 1]!, vec[3 * i + 2]!));
	const pos: number[] = [], node: number[] = [], S = 6;
	for (const i of at) {
		const v = [vec[3 * i]!, vec[3 * i + 1]!, vec[3 * i + 2]!], n = Math.hypot(...v), L = max > 0 ? (len * n) / max : 0;
		// too short to read as an arrow
		if (!(L > 0.04 * len)) continue;
		const d = v.map((x) => x / n), a = Math.abs(d[2]!) < 0.9 ? [0, 0, 1] : [1, 0, 0];
		let u = [d[1]! * a[2]! - d[2]! * a[1]!, d[2]! * a[0]! - d[0]! * a[2]!, d[0]! * a[1]! - d[1]! * a[0]!];
		const ul = Math.hypot(...u); u = u.map((x) => x / ul);
		const w = [d[1]! * u[2]! - d[2]! * u[1]!, d[2]! * u[0]! - d[0]! * u[2]!, d[0]! * u[1]! - d[1]! * u[0]!];
		const o = [0, 1, 2].map((k) => m.nodes[3 * i + k]! - c0[k]!), head = Math.min(0.32 * len, 0.45 * L), rh = 0.36 * head, rs = 0.36 * rh;
		const p = (s: number, r: number, t: number) => { const c = Math.cos((2 * Math.PI * t) / S), q = Math.sin((2 * Math.PI * t) / S); return [0, 1, 2].map((k) => o[k]! + s * d[k]! + r * (c * u[k]! + q * w[k]!)); };
		const tri = (...P: number[][]) => { for (const q of P) { pos.push(...q); node.push(i); } };
		for (let t = 0; t < S; t++) {
			tri(p(0, rs, t), p(0, rs, t + 1), p(L - head, rs, t + 1)); tri(p(0, rs, t), p(L - head, rs, t + 1), p(L - head, rs, t));
			tri(p(L - head, rh, t), p(L - head, rh, t + 1), p(L, 0, 0)); tri(p(L - head, rh, t + 1), p(L - head, rh, t), p(L - head, 0, 0));
		}
	}
	return { pos: Float32Array.from(pos), node: Int32Array.from(node), max };
}
