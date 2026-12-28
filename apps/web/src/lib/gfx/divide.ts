// SPDX-License-Identifier: GPL-3.0-or-later
// Faces of tet10 cells divided for drawing (DevLog-094). The surface of a body comes as 12 points per face, 4 triangles
// through the middle nodes (post/solid3d.ts). A complex field that moves, or the length of a vector, is not one quadratic
// per face that the shader could evaluate: its components are taken with the quadratic basis of the face at the points of
// a finer pattern, the one of the 2D view, and combined there. Values at the nodes are unchanged.
import { p2, refinePattern } from '../post/field2d.ts';
import { CUT_TRIANGLES } from '../post/solid3d.ts';
import type { Drawable } from './viewer3d.ts';

/** True when a triangle soup is a sequence of tet10 face groups as solid3d `exterior` writes them: 4 sub-triangles
 *  (A ab ca) (ab B bc) (ca bc C) (ab bc ca), detected from the repeated mid-edge positions. */
export function p2Groups(pos: Float32Array): boolean {
	const n = pos.length / 3;
	if (!n || n % 12) return false;
	const eq = (i: number, j: number) => pos[3 * i] === pos[3 * j] && pos[3 * i + 1] === pos[3 * j + 1] && pos[3 * i + 2] === pos[3 * j + 2];
	for (let g = 0; g < n; g += 12)
		if (!(eq(g + 3, g + 1) && eq(g + 9, g + 1) && eq(g + 6, g + 2) && eq(g + 11, g + 2) && eq(g + 7, g + 5) && eq(g + 10, g + 5))) return false;
	return true;
}

/** the 6 nodes of a face among its 12 points: corners, then the middles of 01, 12, 20 */
const NODE = [0, 4, 8, 1, 5, 2];

/** Every face divided r times; as it is when that adds nothing (r up to 2, linear cells), and less on large models. */
export function divideFaces(d: Drawable, r: number): Drawable {
	const nF = d.pos.length / 36, R = Math.min(r, Math.floor(Math.sqrt(CUT_TRIANGLES / Math.max(1, nF))));
	if (R <= 2 || d.index || !p2Groups(d.pos)) return d;
	const pat = refinePattern(R), W = new Float64Array(6 * pat.np), w = new Float64Array(6), n = nF * pat.np;
	for (let p = 0; p < pat.np; p++) { p2(pat.L[3 * p]!, pat.L[3 * p + 1]!, pat.L[3 * p + 2]!, w); W.set(w, 6 * p); }
	const on = (A: Float32Array, nc: number): Float32Array => {
		const o = new Float32Array(nc * n);
		for (let f = 0, i = 0; f < nF; f++) for (let p = 0; p < pat.np; p++) for (let c = 0; c < nc; c++, i++) { let s = 0; for (let k = 0; k < 6; k++) s += W[6 * p + k]! * A[nc * (12 * f + NODE[k]!) + c]!; o[i] = s; }
		return o;
	};
	const may = (A: Float32Array | null | undefined, nc: number) => (A ? on(A, nc) : null), nrm = may(d.nrm, 3), index = new Uint32Array(3 * pat.nSub * nF);
	if (nrm) for (let i = 0; i < nrm.length; i += 3) { const l = Math.hypot(nrm[i]!, nrm[i + 1]!, nrm[i + 2]!) || 1; for (let k = 0; k < 3; k++) nrm[i + k]! /= l; }
	for (let f = 0, i = 0; f < nF; f++) for (const s of pat.sub) index[i++] = f * pat.np + s;
	return { ...d, pos: on(d.pos, 3), val: on(d.val, 1), index, nrm, disp: may(d.disp, 3), dispIm: may(d.dispIm, 3), wave: d.wave ? { re: on(d.wave.re, d.wave.nc), im: may(d.wave.im, d.wave.nc), nc: d.wave.nc } : null };
}
