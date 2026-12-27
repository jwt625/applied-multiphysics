// SPDX-License-Identifier: GPL-3.0-or-later
// Stationary problems whose solution is not determined (DevLog-083): a body whose temperature or potential is held
// nowhere, or a solid that can still move as a rigid body. The matrix is then singular; rounding can let it factor and
// return numbers without meaning (7.65e16 K for an insulated wire with a heat source), so the solvers check before the
// solve. Each connected body is checked by itself. Time, frequency and eigenvalue studies are determined and not checked.

import type { Mesh } from '@amp/spec/types';
import { NPC, nNodes, nCells } from './mesh.ts';

export interface Bodies { count: number; /** body of each node, -1 outside the cells of `mask` */ ofNode: Int32Array; /** ids of the domains of a body */ domains(b: number): string[] }

/** Connected bodies of the cells in `mask` (cells that share a node belong to one body). */
export function bodiesOf(m: Mesh, mask: ArrayLike<number>): Bodies {
  const n = nNodes(m), nc = nCells(m), k = NPC[m.cells.type], conn = m.cells.conn, up = new Int32Array(n).fill(-1);
  const root = (v: number): number => { while (up[v] !== v) { up[v] = up[up[v]!]!; v = up[v]!; } return v; };
  for (let c = 0; c < nc; c++) {
    if (!mask[c]) continue;
    let r = -1;
    for (let a = 0; a < k; a++) {
      const v = conn[k * c + a]!; if (up[v]! < 0) up[v] = v;
      const s = root(v); if (r < 0) r = s; else if (s !== r) up[s] = r;
    }
  }
  const id = new Int32Array(n).fill(-1), ofNode = new Int32Array(n).fill(-1); let count = 0;
  for (let v = 0; v < n; v++) if (up[v]! >= 0) { const r = root(v); if (id[r]! < 0) id[r] = count++; ofNode[v] = id[r]!; }
  return { count, ofNode, domains: (b) => {
    const s = new Set<number>(); for (let c = 0; c < nc; c++) if (mask[c] && ofNode[conn[k * c]!] === b) s.add(m.cells.domain[c]!);
    return [...s].sort((x, y) => x - y).map((d) => m.entities.domains[d]?.id ?? `domain ${d}`);
  } };
}

const where = (B: Bodies, bad: number[]): string => {
  if (B.count === 1) return '';
  const d = bad.flatMap((b) => B.domains(b));
  return ` in the body of ${d.slice(0, 6).join(', ')}${d.length > 6 ? ` and ${d.length - 6} more` : ''}${bad.length > 1 ? ` (${bad.length} separate bodies)` : ''}`;
};

/**
 * Every connected body needs at least one node where `held` is set; else an error made from `text` (it gets the place).
 * `ties`: groups of nodes at one unknown common value (a terminal with a given current, a floating electrode). Such a
 * group holds nothing itself; it passes the hold of one body on to the others it touches.
 */
export function requireHeld(m: Mesh, mask: ArrayLike<number>, held: ArrayLike<number>, text: (place: string) => string, ties: ReadonlyArray<ArrayLike<number>> = []): void {
  const B = bodiesOf(m, mask), ok = new Uint8Array(B.count);
  for (let v = 0; v < B.ofNode.length; v++) if (held[v] && B.ofNode[v]! >= 0) ok[B.ofNode[v]!] = 1;
  for (let more = ties.length > 0; more;) {
    more = false;
    for (const t of ties) {
      const on = [...new Set(Array.from(t, (v) => B.ofNode[v]!))].filter((b) => b >= 0);
      if (on.some((b) => ok[b])) for (const b of on) if (!ok[b]) { ok[b] = 1; more = true; }
    }
  }
  const bad = [...ok.keys()].filter((b) => !ok[b]);
  if (bad.length) throw new Error(text(where(B, bad)));
}

/**
 * Every connected solid body must be held against all rigid motions: translations and rotations (axisymmetric: the shift
 * along the axis). `fixed[dim * v + d]` marks displacement components that are given; at a node in `frames` component d is
 * the one along column d of its frame.
 */
export function requireSupports(m: Mesh, mask: ArrayLike<number>, fixed: ArrayLike<number>, who: string, frames?: Frames): void {
  const dim = m.dim, axi = !!m.axisym, B = bodiesOf(m, mask), nr = axi ? 1 : dim === 3 ? 6 : 3;
  // per body: centre and size, so that rotations and translations count alike; then an orthonormal basis of the motions
  // that the given components stop, complete when it has nr vectors
  const lo = new Float64Array(B.count * dim).fill(Infinity), hi = new Float64Array(B.count * dim).fill(-Infinity), n = B.ofNode.length;
  for (let v = 0; v < n; v++) { const b = B.ofNode[v]!; if (b >= 0) for (let d = 0; d < dim; d++) { const x = m.nodes[dim * v + d]!, i = dim * b + d; if (x < lo[i]!) lo[i] = x; if (x > hi[i]!) hi[i] = x; } }
  const basis: number[][][] = Array.from({ length: B.count }, () => []), x = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    const b = B.ofNode[v]!; if (b < 0 || basis[b]!.length === nr) continue;
    let L = 0; for (let d = 0; d < dim; d++) L = Math.max(L, hi[dim * b + d]! - lo[dim * b + d]!);
    for (let d = 0; d < dim; d++) x[d] = (m.nodes[dim * v + d]! - (lo[dim * b + d]! + hi[dim * b + d]!) / 2) / (L || 1);
    for (let d = 0; d < dim; d++) {
      if (!fixed[dim * v + d]) continue;
      const row = axi ? [frames?.get(v)?.[2 + d] ?? (d === 1 ? 1 : 0)] : motionRow(dim, x, d, frames?.get(v));
      for (const q of basis[b]!) { let s = 0; for (let i = 0; i < nr; i++) s += q[i]! * row[i]!; for (let i = 0; i < nr; i++) row[i] = row[i]! - s * q[i]!; }
      const len = Math.hypot(...row);
      if (len > 1e-6) basis[b]!.push(row.map((r) => r / len));
    }
  }
  const bad = [...basis.keys()].filter((b) => basis[b]!.length < nr);
  if (!bad.length) { if (!axi) requireNoHinge(m, mask, fixed, B, lo, hi, who, frames); return; }
  const free = nr - basis[bad[0]!]!.length, held = nr - free;
  throw new Error(`${who}: the solid${where(B, bad)} can still move as a rigid body (${axi ? 'nothing holds it along the axis' : held ? `${free} of ${nr} rigid motions are free` : 'nothing holds it'}), so a stationary study has no unique displacement. Add a support: fixed, roller, or a displacement condition on a few points`);
}

/** Local directions at a node: dim x dim, column = direction. */
export type Frames = ReadonlyMap<number, Float64Array>;

/** Component d (or along column d of Q) of each rigid motion (translations, then rotations) at the point x. */
export const motionRow = (dim: number, x: number[], d: number, Q?: Float64Array): number[] => {
  if (!Q) return axisRow(dim, x, d);
  const out = new Array<number>(dim === 3 ? 6 : 3).fill(0);
  for (let c = 0; c < dim; c++) axisRow(dim, x, c).forEach((t, i) => { out[i]! += Q[dim * c + d]! * t; });
  return out;
};
const axisRow = (dim: number, x: number[], d: number): number[] => (dim === 2
  ? [d === 0 ? 1 : 0, d === 1 ? 1 : 0, d === 0 ? -x[1]! : x[0]!]
  : [d === 0 ? 1 : 0, d === 1 ? 1 : 0, d === 2 ? 1 : 0, [0, -x[2]!, x[1]!][d]!, [x[2]!, 0, -x[0]!][d]!, [-x[1]!, x[0]!, 0][d]!]);

const TET = [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]], HEX = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];

/** Parts of the bodies: the cells joined through whole sides. */
export interface Parts { /** body of a part */ body: number[]; /** a part of each node, -1 outside */ first: Int32Array; /** nodes shared by two parts: node, its first part, another one */ links: Array<[number, number, number]> }

export function partsOf(m: Mesh, mask: ArrayLike<number>, B: Bodies): Parts {
  const dim = m.dim, k = NPC[m.cells.type], conn = m.cells.conn, nc = nCells(m), n = B.ofNode.length;
  const sides = dim === 3 ? (m.cells.type.startsWith('hex') ? HEX : TET) : m.cells.type.startsWith('quad') ? [[0, 1], [1, 2], [2, 3], [3, 0]] : [[0, 1], [1, 2], [2, 0]];
  const up = Int32Array.from({ length: nc }, (_, c) => c), root = (c: number): number => { while (up[c] !== c) { up[c] = up[up[c]!]!; c = up[c]!; } return c; };
  // sides by their lowest node: a side seen before with the same nodes joins the two cells
  const ns = sides[0]!.length, head = new Int32Array(n).fill(-1), next = new Int32Array(nc * sides.length), key = new Int32Array(nc * sides.length * ns), owner = new Int32Array(nc * sides.length), s = new Array<number>(ns); let count = 0;
  for (let c = 0; c < nc; c++) {
    if (!mask[c]) continue;
    for (const side of sides) {
      for (let a = 0; a < ns; a++) s[a] = conn[k * c + side[a]!]!;
      s.sort((p, q) => p - q);
      let e = head[s[0]!]!;
      search: for (; e >= 0; e = next[e]!) { for (let a = 0; a < ns; a++) if (key[ns * e + a] !== s[a]) continue search; break; }
      if (e >= 0) { up[root(c)] = root(owner[e]!); continue; }
      for (let a = 0; a < ns; a++) key[ns * count + a] = s[a]!;
      owner[count] = c; next[count] = head[s[0]!]!; head[s[0]!] = count++;
    }
  }
  const part = new Map<number, number>(), body: number[] = [];                                       // part of a root cell, body of a part
  const partOf = (c: number): number => { const r = root(c); let p = part.get(r); if (p === undefined) { p = part.size; part.set(r, p); body.push(B.ofNode[conn[k * c]!]!); } return p; };
  for (let c = 0; c < nc; c++) if (mask[c]) partOf(c);
  const first = new Int32Array(n).fill(-1), links: Array<[number, number, number]> = [];            // node, its first part, another part
  for (let c = 0; c < nc; c++) {
    if (!mask[c]) continue; const p = partOf(c);
    for (let a = 0; a < k; a++) { const v = conn[k * c + a]!; if (first[v]! < 0) first[v] = p; else if (first[v] !== p) links.push([v, first[v]!, p]); }
  }
  return { body, first, links };
}

/**
 * Parts of one body that touch only at a point (in 3D also along an edge) turn freely about it. Parts are the cells joined
 * through whole sides; the unknowns are the rigid motions of each part, the rows the given components and the equal
 * displacement of shared nodes.
 */
function requireNoHinge(m: Mesh, mask: ArrayLike<number>, fixed: ArrayLike<number>, B: Bodies, lo: Float64Array, hi: Float64Array, who: string, frames?: Frames): void {
  const dim = m.dim, n = B.ofNode.length, nr = dim === 3 ? 6 : 3, { body, first, links } = partsOf(m, mask, B);
  if (body.length === B.count) return;
  for (let b = 0; b < B.count; b++) {
    const mine = body.flatMap((q, p) => (q === b ? [p] : [])), N = nr * mine.length; if (mine.length < 2) continue;
    const at = new Map(mine.map((p, i) => [p, nr * i])), basis: Float64Array[] = [];
    let L = 0; for (let d = 0; d < dim; d++) L = Math.max(L, hi[dim * b + d]! - lo[dim * b + d]!);
    const add = (v: number, d: number, p: number, q: number, Q?: Float64Array): void => {
      if (basis.length === N) return;
      const x = [0, 0, 0], row = new Float64Array(N); for (let e = 0; e < dim; e++) x[e] = (m.nodes[dim * v + e]! - (lo[dim * b + e]! + hi[dim * b + e]!) / 2) / (L || 1);
      motionRow(dim, x, d, Q).forEach((r, i) => { row[at.get(p)! + i] = r; if (q >= 0) row[at.get(q)! + i] = -r; });
      for (const u of basis) { let t = 0; for (let i = 0; i < N; i++) t += u[i]! * row[i]!; if (t) for (let i = 0; i < N; i++) row[i] = row[i]! - t * u[i]!; }
      const len = Math.hypot(...row); if (len > 1e-6) basis.push(row.map((r) => r / len));
    };
    for (const [v, p, q] of links) if (at.has(p)) for (let d = 0; d < dim; d++) add(v, d, p, q);
    for (let v = 0; v < n; v++) if (B.ofNode[v] === b) for (let d = 0; d < dim; d++) if (fixed[dim * v + d]) add(v, d, first[v]!, -1, frames?.get(v));
    if (basis.length < N) throw new Error(`${who}: ${mine.length} parts of the solid${where(B, [b])} touch only at a point${dim === 3 ? ' or along an edge' : ''} and can turn about it, so a stationary study has no unique displacement. Join them over a side, or support each part`);
  }
}
