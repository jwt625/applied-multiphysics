// SPDX-License-Identifier: GPL-3.0-or-later
// How many cells a mesh will have, before it is built (countFromSpec in spec.ts). The meshers do their own preparation
// with the option `count`: names of refinements, sizes of layers and the size field are theirs, and no second copy of
// their rules is needed. Where the building would start they throw a MeshCount instead. Boxes: the planes of the real
// grid. Sketches, and bodies swept from one: the integral of the size field over each area.
import { curvature, point, type Geometry2D } from '@amp/geom';
import { gradedNodes, layeredNodes, snapClusters } from './grid/spacing.mjs';
import { refinedAxis, type SizeSource } from './boxsize.ts';

export class MeshCount { readonly cells: number; /** triangles of each area of a sketch */ readonly areas: Float64Array | null; constructor(cells: number, areas: Float64Array | null = null) { this.cells = cells; this.areas = areas; } }

/** What `build` would make; an error of its preparation goes on. */
export function counted(build: () => unknown): MeshCount {
  try { build(); } catch (e) { if (e instanceof MeshCount) return e; throw e; }
  throw new Error('mesh: nothing was counted');
}
/** Equal steps of at most d between a and b. */
export const stepsUp = (a: number, b: number, d: number): number => Math.max(1, Math.ceil((b - a) / d - 1e-9));

/** Triangles for an area in units of the squared edge length h: 1.1 vertices for each triangle with equal edges h, and two triangles for each vertex (mesh2d.ts, VERTS_PER_CELL). */
const PER_AREA = (2 * 1.1) / (Math.sqrt(3) / 4);
/** leaves of the integral; past them the size in the middle counts for the rest */
const LEAVES = 60000;

/** Triangles of each area of a sketch from its size field. */
export function countAreas(g: Geometry2D, sizeAt: (x: number, y: number, c?: number) => number, o: { hmax: number; hmin: number; grade: number; maxAngle: number; classify: (x: number, y: number) => number; sources: ReadonlyArray<{ segs: Float64Array }>; /** edges in straight pieces, with the area on each side */ outline: { S: Float64Array; L: Int32Array; R: Int32Array } }): Float64Array {
  const [x0, y0, x1, y1] = g.bbox, nD = g.entities.domains.length, n = new Float64Array(nD), N = 64, W = (x1 - x0) / N, H = (y1 - y0) / N;
  // cells next to a line that is refined: the field can be steep in them although the size in the middle is the largest
  const near = new Uint8Array(N * N), at = (v: number, lo: number, w: number) => Math.min(N - 1, Math.max(0, Math.floor((v - lo) / w)));
  for (const s of o.sources) for (let k = 0; k < s.segs.length; k += 4) {
    const [ax, ay, bx, by] = [s.segs[k]!, s.segs[k + 1]!, s.segs[k + 2]!, s.segs[k + 3]!], m = Math.max(1, Math.ceil(2 * Math.max(Math.abs(bx - ax) / W, Math.abs(by - ay) / H)));
    for (let q = 0; q <= m; q++) { const i = at(ax + ((bx - ax) * q) / m, x0, W), j = at(ay + ((by - ay) * q) / m, y0, H); for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < N && b < N) near[b * N + a] = 1; } }
  }
  let left = LEAVES;
  const add = (x: number, y: number, w: number, h: number, close: boolean): void => {
    const cx = x + w / 2, cy = y + h / 2, c = o.classify(cx, cy), s = Math.max(o.hmin, sizeAt(cx, cy, c)), r = Math.hypot(w, h) / 2;
    if (left > 0 && o.grade * r > 0.5 * s && (close || s < o.hmax * (1 - 1e-9))) { for (const dy of [0, 1]) for (const dx of [0, 1]) add(x + (dx * w) / 2, y + (dy * h) / 2, w / 2, h / 2, close); return; }
    left--;
    if (c >= 0) n[c]! += (PER_AREA * w * h) / s ** 2;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) add(x0 + i * W, y0 + j * H, W, H, near[j * N + i] === 1);
  // an area thinner than its cells, or missed by the points above, has at least the cells that its width asks for
  const A = new Float64Array(nD), P = new Float64Array(nD), { S, L, R } = o.outline;
  for (let k = 0; k < L.length; k++) {
    const ax = S[4 * k]! - x0, ay = S[4 * k + 1]! - y0, bx = S[4 * k + 2]! - x0, by = S[4 * k + 3]! - y0, a = (ax * by - bx * ay) / 2, l = Math.hypot(bx - ax, by - ay);
    if (L[k]! >= 0) { A[L[k]!]! += a; P[L[k]!]! += l; }
    if (R[k]! >= 0) { A[R[k]!]! -= a; P[R[k]!]! += l; }
  }
  for (let c = 0; c < nD; c++) { const a = Math.abs(A[c]!), w = (4 * a) / P[c]!; if (w > 0 && w < o.hmax) n[c] = Math.max(n[c]!, (PER_AREA * a) / Math.max(w, o.hmin) ** 2); }
  // an edge that is short against the cells around it, or bent, is in pieces of its own, each with a few cells beside it
  for (const e of g.edges) {
    const M = e.curve.kind === 'line' ? 1 : 16;
    let l = 0, turn = 0, size = Infinity, p = point(e.curve, 0);
    for (let k = 1; k <= M; k++) { const q = point(e.curve, k / M), d = Math.hypot(q[0] - p[0], q[1] - p[1]), m = point(e.curve, (k - 0.5) / M); l += d; if (M > 1) turn += Math.abs(curvature(e.curve, (k - 0.5) / M)) * d; size = Math.min(size, Math.max(o.hmin, sizeAt(m[0], m[1]))); p = q; }
    const pieces = Math.max(1, Math.ceil(turn / o.maxAngle - 1e-9));
    if (l / pieces < 0.5 * size) for (const c of [e.left, e.right]) if (c >= 0) n[c]! += 2.5 * pieces;
  }
  return n;
}

interface B3 { x: [number, number]; y: [number, number]; z: [number, number] }
/** Cells of a grid of boxes, from the planes along each axis. */
export function countBoxes(boxes: readonly B3[], o: { h: number; hz?: number; ratio: number; growth: number; hmin?: number; halvings: number; snap: number; sources: readonly SizeSource[][] | null }): number {
  const AX = ['x', 'y', 'z'] as const, side = AX.map((a) => boxes.flatMap((b) => b[a])), lo = side.map((v) => Math.min(...v)), hi = side.map((v) => Math.max(...v)), h = [o.h, o.h, o.hz ?? o.h];
  // so many planes that the list of them would be the problem
  if (hi.some((v, d) => (v - lo[d]!) / Math.min(h[d]!, ...(o.sources?.[d] ?? []).map((s) => Math.max(s.h, o.hmin ?? 0))) > 2e5)) return hi.reduce((n, v, d) => n * ((v - lo[d]!) / h[d]! + (o.sources?.[d] ?? []).reduce((m, s) => m + (s.b - s.a) / Math.max(s.h, o.hmin ?? 0), 0)), 1);
  const planes = side.map((v, d) => {
    const B = snapClusters(v, o.snap, [lo[d]!, hi[d]!]).values, plain = Array.from(d < 2 ? gradedNodes(B, h[d]!, o.ratio).nodes : layeredNodes(B, h[d]!, 1, []).nodes) as number[];
    if (!o.sources) return plain;
    const keep = plain.flatMap((x, i) => (i === 0 || i === plain.length - 1 || v.some((q) => Math.abs(q - x) <= 2 * o.snap) ? [i] : []));
    return refinedAxis(plain, keep, { grading: o.growth, ratio: o.ratio, sources: o.sources[d]!, ...(o.hmin !== undefined ? { hmin: o.hmin } : {}) });
  });
  const inside = (b: B3, d: number): number => { const [p, q] = b[AX[d]!]; let n = 0; const v = planes[d]!; for (let i = 1; i < v.length; i++) { const m = (v[i]! + v[i - 1]!) / 2; if (m > p && m < q) n++; } return n; };
  return boxes.reduce((n, b) => n + inside(b, 0) * inside(b, 1) * inside(b, 2), 0) * 8 ** o.halvings;
}
