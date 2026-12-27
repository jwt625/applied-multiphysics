// SPDX-License-Identifier: GPL-3.0-or-later
// Length grid of the 3D view (pure): the three walls of the model box behind the model, lines at round lengths, and the
// numbers along the box edges that face the camera.
import { fmt, niceTicks } from './ticks.ts';
import { unitLabel } from './units.ts';

export interface GridLabel { p: [number, number, number]; text: string; axis: 0 | 1 | 2 }
export interface Grid3D { lines: Float32Array; labels: GridLabel[] }

/** Side of the box a wall stands on per axis: away from the camera (-1 or 1); `toward` = target to camera. */
export const wallSides = (toward: readonly number[]): string => toward.map((x) => (x > 0 ? '-' : '+')).join('');

/** `half`: half extents of the box about the viewer origin (m), `c0`: model coordinates of the origin, `lu`: length unit. */
export function grid3d(half: readonly number[], c0: readonly number[], sides: string, lu: { unit: string; f: number }, count = 6): Grid3D {
	const big = Math.max(...half), H = half.map((h) => Math.max(h, 0.02 * big) * 1.04), at = [0, 1, 2].map((k) => (sides[k] === '-' ? -1 : 1) * H[k]!);
	const step = (() => { const t = niceTicks(-big * lu.f, big * lu.f, count); return t.length > 1 ? t[1]! - t[0]! : 2 * big * lu.f; })();
	const ticks = [0, 1, 2].map((k) => { const lo = (c0[k]! - H[k]!) * lu.f, hi = (c0[k]! + H[k]!) * lu.f, out: number[] = []; for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + 1e-9 * step; i++) out.push(i * step); return out; });
	const lines: number[] = [], labels: GridLabel[] = [];
	for (let k = 0; k < 3; k++) {
		const [a, b] = [(k + 1) % 3, (k + 2) % 3] as [number, number];
		// wall normal to k: lines along a at ticks of b, and the reverse, with its frame
		for (const [u, v] of [[a, b], [b, a]] as const)
			for (const x of [...ticks[v]!.map((q) => q / lu.f - c0[v]!), -H[v]!, H[v]!]) {
				const p = [0, 0, 0], q = [0, 0, 0];
				p[k] = q[k] = at[k]!; p[v] = q[v] = x; p[u] = -H[u]!; q[u] = H[u]!;
				lines.push(...p, ...q);
			}
	}
	// numbers: x and y on the floor or ceiling wall, at the box edge near the camera; z on the upright edge at the side
	for (let k = 0; k < 3; k++) for (const [i, x] of ticks[k]!.entries()) {
		const p: [number, number, number] = [0, 0, 0];
		p[k] = x / lu.f - c0[k]!;
		if (k < 2) { p[1 - k] = -at[1 - k]! * 1.06; p[2] = at[2]!; } else { p[0] = at[0]!; p[1] = -at[1]! * 1.06; }
		labels.push({ p, text: `${fmt(Math.abs(x) < 1e-9 * step ? 0 : x, 4)}${i === ticks[k]!.length - 1 ? ` ${unitLabel(lu.unit)}` : ''}`, axis: k as 0 | 1 | 2 });
	}
	return { lines: Float32Array.from(lines), labels };
}
