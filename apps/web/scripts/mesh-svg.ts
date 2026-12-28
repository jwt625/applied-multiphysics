// SPDX-License-Identifier: GPL-3.0-or-later
// Still picture of a mesh as lines (DevLog-090): the element edges in the view of src/lib/landing/mesh-lines.ts, the parts
// of each that lie behind the body cut out exactly, as one SVG path. For scripts/banner-media.ts.
import { STAGE, view, type Lines } from '../src/lib/landing/mesh-lines.ts';

export function svg(m: Lines, cam: { az: number; el: number; swing: number; zoom: number }, ink: string): { text: string; edges: number; pieces: number } {
	const v = view(m.half, cam, 0, STAGE.w, STAGE.h), nV = m.pos.length / 3, X = new Float64Array(nV), Y = new Float64Array(nV), Z = new Float64Array(nV);
	const dot = (a: readonly number[], p: readonly number[]) => a[0]! * p[0]! + a[1]! * p[1]! + a[2]! * p[2]!;
	for (let i = 0; i < nV; i++) {
		const p = [0, 1, 2].map((k) => ((2 * m.pos[3 * i + k]!) / 65535 - 1) * m.half[k]!), z = v.dist - dot(v.dir, p);
		X[i] = v.x + (v.f * dot(v.right, p)) / z; Y[i] = v.y - (v.f * dot(v.up, p)) / z;
		// one over the distance changes evenly along a line of the picture
		Z[i] = v.dist / z;
	}
	// triangles by the squares of the picture that they touch
	const G = 12, grid = new Map<number, number[]>(), sq = (x: number) => Math.floor(x / G);
	const over = (i: number[], f: (k: number) => void) => { const xs = i.map((k) => X[k]!), ys = i.map((k) => Y[k]!), a1 = sq(Math.max(...xs)), b1 = sq(Math.max(...ys)); for (let a = sq(Math.min(...xs)); a <= a1; a++) for (let b = sq(Math.min(...ys)); b <= b1; b++) f(b * 10000 + a); };
	for (let t = 0; t < m.tri.length; t += 3) over([m.tri[t]!, m.tri[t + 1]!, m.tri[t + 2]!], (k) => { const l = grid.get(k); if (l) l.push(t); else grid.set(k, [t]); });
	const lines: Array<[number, number, number, number]> = [];
	for (let s = 0; s < m.seg.length; s += 2) {
		const a = m.seg[s]!, b = m.seg[s + 1]!, near = new Set<number>(), hid: Array<[number, number]> = [];
		over([a, b], (k) => { for (const t of grid.get(k) ?? []) near.add(t); });
		for (const t of near) {
			const p = m.tri[t]!, q = m.tri[t + 1]!, r = m.tri[t + 2]!, D = (X[q]! - X[p]!) * (Y[r]! - Y[p]!) - (X[r]! - X[p]!) * (Y[q]! - Y[p]!);
			if (Math.abs(D) < 1e-9) continue;
			// weights of the corners and how far the triangle lies in front, at both ends of the line; between them all change evenly
			const w = (i: number) => { const u = ((X[i]! - X[p]!) * (Y[r]! - Y[p]!) - (X[r]! - X[p]!) * (Y[i]! - Y[p]!)) / D, x = ((X[q]! - X[p]!) * (Y[i]! - Y[p]!) - (X[i]! - X[p]!) * (Y[q]! - Y[p]!)) / D; return [1 - u - x, u, x, (1 - u - x) * Z[p]! + u * Z[q]! + x * Z[r]! - Z[i]! - 3e-4]; };
			const A = w(a), B = w(b);
			let lo = 0, hi = 1;
			for (let k = 0; k < 4 && lo < hi; k++) { const f = A[k]!, d = B[k]! - f; if (Math.abs(d) < 1e-14) { if (f < 0) hi = -1; } else if (d > 0) lo = Math.max(lo, -f / d); else hi = Math.min(hi, -f / d); }
			if (hi - lo > 1e-6) hid.push([lo, hi]);
		}
		hid.sort((x, y) => x[0] - y[0]);
		const dx = X[b]! - X[a]!, dy = Y[b]! - Y[a]!, L = Math.hypot(dx, dy), add = (f: number, t: number) => { if ((t - f) * L > 0.15) lines.push([X[a]! + f * dx, Y[a]! + f * dy, X[a]! + t * dx, Y[a]! + t * dy]); };
		let from = 0;
		for (const [x, y] of hid) { if (x > from) add(from, x); from = Math.max(from, y); }
		if (from < 1) add(from, 1);
	}
	// in tenths of a unit; lines that meet are written as one
	const q = lines.map((l) => l.map((x) => Math.round(10 * x)) as [number, number, number, number]).filter((l) => l[0] !== l[2] || l[1] !== l[3]), ends = new Map<string, number[]>(), used = new Uint8Array(q.length);
	q.forEach((l, i) => { for (const k of [`${l[0]},${l[1]}`, `${l[2]},${l[3]}`]) { const e = ends.get(k); if (e) e.push(i); else ends.set(k, [i]); } });
	const num = (x: number, y: number) => `${x}${y < 0 ? '' : ' '}${y}`;
	let d = '';
	for (let i = 0; i < q.length; i++) {
		if (used[i]) continue;
		let [x, y] = q[i]!;
		d += `M${num(x, y)}l`;
		for (let k: number | undefined = i, first = true; k !== undefined; first = false) {
			used[k] = 1;
			const l: number[] = q[k]!, back = l[0] !== x || l[1] !== y, nx = l[back ? 0 : 2]!, ny = l[back ? 1 : 3]!;
			d += (first || nx < x ? '' : ' ') + num(nx - x, ny - y); x = nx; y = ny;
			k = ends.get(`${x},${y}`)!.find((e) => !used[e]);
		}
	}
	return { text: `<svg xmlns="http://www.w3.org/2000/svg" width="${STAGE.w}" height="${STAGE.h}" viewBox="0 0 ${10 * STAGE.w} ${10 * STAGE.h}"><path fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" d="${d}"/></svg>\n`, edges: m.seg.length / 2, pieces: q.length };
}
