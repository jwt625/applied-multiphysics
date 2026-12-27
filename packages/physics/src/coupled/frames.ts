// SPDX-License-Identifier: GPL-3.0-or-later
// Supports that hold a displacement along a direction that is not a coordinate axis, and the forces of all supports
// (DevLog-072). At a node with such a support the unknowns are the components along an orthonormal frame Q (columns);
// its first columns span every held direction of the node, so a held component is eliminated like any other fixed one.
// K' = Q_a^T K_ab Q_b and F' = Q_a^T F_a keep the block pattern of the matrix.

import type { Mesh } from '@amp/spec/types';
import { NPC, facetNodes, facetsOn } from '../common/mesh.ts';
import type { Csr } from '../common/scalar.ts';

/** Node -> frame Q (dim x dim, row = coordinate, column = local direction). */
export type NodeFrames = Map<number, Float64Array>;

/** What a roller holds: a coordinate axis, or a unit vector n (u . n = 0). */
export type RollerDirection = { axis: number } | { n: number[] };

/**
 * Direction of a roller: `normal` when given (any length), else the coordinate axis normal to the boundary, else the
 * normal of a flat oblique boundary. A curved boundary, or several sides together, needs `normal` or separate conditions.
 */
export function rollerDirection(m: Mesh, select: readonly string[], normal: readonly number[] | undefined): RollerDirection {
  const dim = m.dim, at = select.join(', ');
  if (normal) {
    const len = Math.hypot(...normal);
    if (normal.length !== dim) throw new Error(`elastic: roller on ${at}: normal needs ${dim} components`);
    if (!(len > 0) || !Number.isFinite(len)) throw new Error(`elastic: roller on ${at}: normal must not be zero`);
    const n = normal.map((v) => v / len), nz = n.flatMap((v, d) => (v !== 0 ? [d] : []));
    return nz.length === 1 ? { axis: nz[0]! } : { n };
  }
  const fs = facetsOn(m, select), ns = facetNodes(m, fs);
  const lo = new Float64Array(dim).fill(Infinity), hi = new Float64Array(dim).fill(-Infinity);
  for (const v of ns) for (let d = 0; d < dim; d++) { const x = m.nodes[dim * v + d]!; lo[d] = Math.min(lo[d]!, x); hi[d] = Math.max(hi[d]!, x); }
  let span = 0, axis = -1;
  for (let d = 0; d < dim; d++) span = Math.max(span, hi[d]! - lo[d]!);
  for (let d = 0; d < dim; d++) if (hi[d]! - lo[d]! <= 1e-12 * span) axis = d;
  if (axis >= 0) return { axis };
  // flat boundary: mean of the side normals (corner nodes), then every node must lie in the plane
  const kf = NPC[m.facets.type], X = (v: number, d: number) => m.nodes[dim * v + d]!, sum = new Array<number>(dim).fill(0);
  for (const f of fs) {
    const [a, b, c] = [0, 1, 2].map((i) => m.facets.conn[kf * f + i]!) as [number, number, number];
    const u = Array.from({ length: dim }, (_, d) => X(b, d) - X(a, d));
    const w = dim === 2 ? [] : Array.from({ length: 3 }, (_, d) => X(c, d) - X(a, d));
    const g = dim === 2 ? [u[1]!, -u[0]!] : [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
    const s = g.reduce((t, v, d) => t + v * sum[d]!, 0) < 0 ? -1 : 1;
    for (let d = 0; d < dim; d++) sum[d]! += s * g[d]!;
  }
  const len = Math.hypot(...sum), n = sum.map((v) => v / len), v0 = ns[0]!;
  let off = 0;
  for (const v of ns) { let s = 0; for (let d = 0; d < dim; d++) s += (X(v, d) - X(v0, d)) * n[d]!; off = Math.max(off, Math.abs(s)); }
  if (!(off <= 1e-9 * span)) throw new Error(`elastic: roller on ${at}: the boundary is not one flat side, so it has no single normal. Opposite or perpendicular sides each need their own roller condition; on a curved side give the direction to hold (settings.normal)`);
  return { n };
}

/**
 * Turn the unknowns of the nodes on oblique rollers into local frames. `fixed` and `value` (node * dim + component) hold
 * the conditions along the coordinate axes and are rewritten to local components at those nodes.
 */
export function buildFrames(m: Mesh, oblique: ReadonlyArray<{ select: string[]; n: number[] }>, fixed: Uint8Array, value: Float64Array): NodeFrames {
  const dim = m.dim, dirs = new Map<number, number[][]>();
  for (const o of oblique) for (const v of facetNodes(m, facetsOn(m, o.select))) { const l = dirs.get(v); if (l) l.push(o.n); else dirs.set(v, [o.n]); }
  const out: NodeFrames = new Map();
  for (const [v, list] of dirs) {
    const rows: Array<{ a: number[]; c: number }> = [];
    for (let d = 0; d < dim; d++) if (fixed[dim * v + d]) rows.push({ a: Array.from({ length: dim }, (_, i) => (i === d ? 1 : 0)), c: value[dim * v + d]! });
    for (const n of list) rows.push({ a: n, c: 0 });
    const big = Math.max(...rows.map((r) => Math.abs(r.c))), q: number[][] = [], g: number[] = [];
    const add = (a: number[], c: number, held: boolean): void => {
      let r = a.slice(), rest = c;
      for (let pass = 0; pass < 2; pass++) q.forEach((u, j) => { const s = u.reduce((t, x, i) => t + x * r[i]!, 0); r = r.map((x, i) => x - s * u[i]!); rest -= s * (g[j] ?? 0); });
      const len = Math.hypot(...r);
      if (len > 1e-6) { q.push(r.map((x) => x / len)); if (held) g.push(rest / len); return; }
      if (held && Math.abs(rest) > 1e-6 * big) throw new Error(`elastic: the conditions at (${Array.from({ length: dim }, (_, d) => m.nodes[dim * v + d]!.toPrecision(6)).join(', ')}) m contradict each other: a roller holds a direction along which another condition gives a displacement`);
    };
    for (const r of rows) add(r.a, r.c, true);
    const held = q.length;
    for (let d = 0; d < dim && q.length < dim; d++) add(Array.from({ length: dim }, (_, i) => (i === d ? 1 : 0)), 0, false);
    const Q = new Float64Array(dim * dim);
    for (let j = 0; j < dim; j++) for (let i = 0; i < dim; i++) Q[dim * i + j] = q[j]![i]!;
    out.set(v, Q);
    for (let j = 0; j < dim; j++) { fixed[dim * v + j] = j < held ? 1 : 0; value[dim * v + j] = j < held ? g[j]! : 0; }
  }
  return out;
}

/** Local components of a nodal vector -> coordinate components (in place); `back`: the other way. */
export function turnVector(frames: NodeFrames, dim: number, x: Float64Array, back = false): void {
  const t = new Float64Array(dim);
  for (const [v, Q] of frames) {
    for (let i = 0; i < dim; i++) { let s = 0; for (let j = 0; j < dim; j++) s += (back ? Q[dim * j + i]! : Q[dim * i + j]!) * x[dim * v + j]!; t[i] = s; }
    x.set(t, dim * v);
  }
}

/** K' = Q^T K Q in place, for a matrix with full dim x dim blocks per node pair (rows dim * node + component). */
export function turnMatrix(frames: NodeFrames, pat: Csr, K: Float64Array, dim: number): void {
  if (!frames.size) return;
  const nn = pat.n / dim, B = new Float64Array(dim * dim), T = new Float64Array(dim * dim);
  for (let v = 0; v < nn; v++) {
    const Qv = frames.get(v), r0 = pat.rowptr[dim * v]!, len = pat.rowptr[dim * v + 1]! - r0;
    for (let z = 0; z < len; z += dim) {
      const w = pat.colidx[r0 + z]! / dim, Qw = frames.get(w);
      if (!Number.isInteger(w)) throw new Error('elastic: internal: the matrix has no full node blocks');
      if (!Qv && !Qw) continue;
      for (let i = 0; i < dim; i++) for (let j = 0; j < dim; j++) B[dim * i + j] = K[pat.rowptr[dim * v + i]! + z + j]!;
      if (Qw) { for (let i = 0; i < dim; i++) for (let j = 0; j < dim; j++) { let s = 0; for (let k = 0; k < dim; k++) s += B[dim * i + k]! * Qw[dim * k + j]!; T[dim * i + j] = s; } B.set(T); }
      if (Qv) { for (let i = 0; i < dim; i++) for (let j = 0; j < dim; j++) { let s = 0; for (let k = 0; k < dim; k++) s += Qv[dim * k + i]! * B[dim * k + j]!; T[dim * i + j] = s; } B.set(T); }
      for (let i = 0; i < dim; i++) for (let j = 0; j < dim; j++) K[pat.rowptr[dim * v + i]! + z + j] = B[dim * i + j]!;
    }
  }
}

/** One support for the force split: nodes and the directions it holds there. */
export interface Support { id: string; nodes: ArrayLike<number>; dirs: number[][] }

/**
 * Force of each support on the body from the nodal forces r = K u - F (coordinate components). A node held by several
 * supports: r is split along their directions, earlier supports first (a direction already held adds nothing).
 */
export function supportForces(dim: number, r: Float64Array, supports: readonly Support[]): number[][] {
  const at = new Map<number, Array<{ s: number; a: number[] }>>();
  supports.forEach((s, i) => { for (const v of Array.from(s.nodes)) { let l = at.get(v); if (!l) at.set(v, (l = [])); for (const a of s.dirs) l.push({ s: i, a }); } });
  const out = supports.map(() => new Array<number>(dim).fill(0));
  for (const [v, list] of at) {
    const use: Array<{ s: number; a: number[]; q: number[] }> = [];
    for (const { s, a } of list) {
      let q = a.slice();
      for (let pass = 0; pass < 2; pass++) for (const u of use) { const t = u.q.reduce((x, y, i) => x + y * q[i]!, 0); q = q.map((x, i) => x - t * u.q[i]!); }
      const len = Math.hypot(...q);
      if (len > 1e-6) use.push({ s, a, q: q.map((x) => x / len) });
    }
    // r = sum lambda_k a_k: back substitution, a_k = combination of q_1 .. q_k
    let rest = Array.from({ length: dim }, (_, d) => r[dim * v + d]!);
    for (let k = use.length - 1; k >= 0; k--) {
      const { s, a, q } = use[k]!, dot = (x: number[]) => x.reduce((t, y, i) => t + y * q[i]!, 0), lam = dot(rest) / dot(a);
      rest = rest.map((x, i) => x - lam * a[i]!);
      for (let d = 0; d < dim; d++) out[s]![d]! += lam * a[d]!;
    }
  }
  return out;
}
