// SPDX-License-Identifier: GPL-3.0-or-later
// Outer surface of a 3D body made of copies, mirrored halves or a revolved section (DevLog-087), for drawing: triangles
// whose corners are points of the solved mesh in an image, so that values come from mapped.ts like everywhere else.
// Faces on which two images touch are inside the body and left out.

import type { CellType, Mesh } from '@amp/spec/types';
import { NPC, nCells } from '@amp/physics/common/mesh';
import { NODE_REF } from './points.ts';
import { place, spaceBox, type MappedSet, type Space } from './space.ts';

export interface BodySurface {
  /** three points per triangle, turned outward */
  points: MappedSet;
  /** unit normal per point; smooth where neighbours differ by less than 35 degrees */
  normal: Float32Array;
  /** domain index per triangle */
  domain: Int32Array;
  /** drawn edges as pairs of points: creases, rims, borders between domains */
  edges: Int32Array;
}
/** no more triangles than this are drawn on a body */
export const MAX_BODY = 400_000;

const TET: [number[], number[]][] = [[[0, 1, 2], [4, 5, 6]], [[0, 1, 3], [4, 8, 7]], [[1, 2, 3], [5, 9, 8]], [[0, 2, 3], [6, 9, 7]]];
const HEX = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
/** Local nodes of the triangles of each side of a cell (3D: faces; 2D: line pieces), and the corners that name the side. */
function sides(t: CellType): { key: number[]; parts: number[][] }[] {
  if (t === 'tet4') return TET.map(([f]) => ({ key: f, parts: [f] }));
  if (t === 'tet10') return TET.map(([[a, b, c], [ab, bc, ca]]) => ({ key: [a!, b!, c!], parts: [[a!, ab!, ca!], [ab!, b!, bc!], [ca!, bc!, c!], [ab!, bc!, ca!]] }));
  if (t === 'hex8') return HEX.map((f) => ({ key: f, parts: [[f[0]!, f[1]!, f[2]!], [f[0]!, f[2]!, f[3]!]] }));
  if (t === 'tri3') return [[0, 1], [1, 2], [2, 0]].map((e) => ({ key: e, parts: [e] }));
  if (t === 'tri6') return [[0, 3, 1], [1, 4, 2], [2, 5, 0]].map(([a, m, b]) => ({ key: [a!, b!], parts: [[a!, m!], [m!, b!]] }));
  if (t === 'quad4') return [[0, 1], [1, 2], [2, 3], [3, 0]].map((e) => ({ key: e, parts: [e] }));
  throw new Error(`the surface of ${t} cells is not drawn`);
}
const wholeCell = (t: CellType): number[][] => (t === 'tri6' ? [[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]] : t === 'quad4' ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]);

/** Number of each triple of whole numbers in order of first appearance: equal triples get the same number. */
function numbered(K: Int32Array): { id: Int32Array; n: number } {
  const n = K.length / 3, size = 2 ** Math.ceil(Math.log2(2 * n + 2)), slot = new Int32Array(size).fill(-1), first: number[] = [], id = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    const a = K[3 * v]!, b = K[3 * v + 1]!, c = K[3 * v + 2]!;
    let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = (h ^ (h >>> 13)) & (size - 1);
    for (;; h = (h + 1) & (size - 1)) {
      const g = slot[h]!;
      if (g < 0) { slot[h] = id[v] = first.length; first.push(3 * v); break; }
      const w = first[g]!;
      if (K[w] === a && K[w + 1] === b && K[w + 2] === c) { id[v] = g; break; }
    }
  }
  return { id, n: first.length };
}

/** `on`: 1 per cell that belongs to the body (absent = all); `open`: leave out the last quarter of a full turn, to see the section. */
export function bodySurface(sp: Space, o: { on?: Uint8Array | null; open?: boolean } = {}): BodySurface {
  if (sp.dim !== 3) throw new Error('a surface needs a 3D body');
  const mesh: Mesh = sp.mesh, t = mesh.cells.type, k = NPC[t], C = mesh.cells.conn, N = mesh.nodes, d = mesh.dim, nc = nCells(mesh), R = NODE_REF[t]!, rd = R.length / k, on = o.on ?? null, S = sides(t);
  const corners = t === 'tri6' ? 3 : t === 'tet10' ? 4 : k;
  // sides that one cell of the body has alone
  const seen = new Map<string, [number, number]>();
  for (let c = 0; c < nc; c++) if (!on || on[c]) S.forEach((s, j) => { const key = s.key.map((a) => C[k * c + a]!).sort((a, b) => a - b).join(); if (!seen.delete(key)) seen.set(key, [c, j]); });
  const X: number[] = [], cell: number[] = [], node: number[] = [], oi: number[] = [], ii: number[] = [], ph: number[] = [];
  const vert = (c: number, a: number, O: number, I: number, phi: number) => {
    const v = C[k * c + a]!;
    X.push(...place(sp, O, I, d === 3 ? [N[3 * v]!, N[3 * v + 1]!, N[3 * v + 2]!] : [N[2 * v]!, N[2 * v + 1]!], phi)); cell.push(c); node.push(a); oi.push(O); ii.push(I); ph.push(phi);
  };
  const at = (n: number) => [X[3 * n]!, X[3 * n + 1]!, X[3 * n + 2]!] as const;
  const cross3 = (a: readonly number[], b: readonly number[], c: readonly number[]) => { const u = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], w = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!]; return [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!]; };
  /** the last triangle is turned away from the point `m` inside the body */
  const outward = (m: readonly number[]) => {
    const n = cell.length - 3, A = at(n), g = cross3(A, at(n + 1), at(n + 2)), s = g[0]! * (A[0] - m[0]!) + g[1]! * (A[1] - m[1]!) + g[2]! * (A[2] - m[2]!);
    if (s >= 0) return;
    for (const L of [cell, node, oi, ii, ph]) [L[n + 1], L[n + 2]] = [L[n + 2]!, L[n + 1]!];
    for (let q = 0; q < 3; q++) [X[3 * n + 3 + q], X[3 * n + 6 + q]] = [X[3 * n + 6 + q]!, X[3 * n + 3 + q]!];
  };
  const middle = (c: number) => { const m = new Array<number>(d).fill(0); for (let a = 0; a < corners; a++) for (let q = 0; q < d; q++) m[q]! += N[d * C[k * c + a]! + q]! / corners; return m; };
  const { lo, size } = spaceBox(sp), tiny = 1e-12 * size;
  const rv = sp.revolve, full = !!rv && rv.sweep > 2 * Math.PI * (1 - 1e-9), sweep = rv ? (full && o.open ? 1.5 * Math.PI : rv.sweep) : 0, closed = full && !o.open;
  const count = sp.inner.length * (rv ? sp.outer.length : 1), sidesN = seen.size * S[0]!.parts.length;
  // a section with very many sides (a thin membrane) is turned in fewer steps, down to 24 a turn; the values at the corners stay exact
  const steps = rv ? Math.max(24, Math.min(Math.max(96, rv.layers), Math.floor((MAX_BODY / (2 * count * sidesN)) * ((2 * Math.PI) / sweep)))) : 0;
  const K = rv ? Math.max(3, Math.ceil((steps * sweep) / (2 * Math.PI))) : 0, ang = (q: number) => rv!.start + (sweep * (closed && q === K ? 0 : q)) / K;
  const each = rv ? 2 * K * sidesN : sidesN;
  // both ends of the sweep show the section: a very fine one with one triangle per cell instead of four
  const body = on ? on.reduce((n, x) => n + (x ? 1 : 0), 0) : nc, whole = wholeCell(t), face = 2 * count * body * whole.length > MAX_BODY / 2 && t === 'tri6' ? [[0, 1, 2]] : whole;
  if (count * each > MAX_BODY * (1 + 1 / 24)) throw new Error(`the surface of this body has more than ${MAX_BODY} triangles: fewer copies or a coarser mesh. Cut planes and lines through it work`);
  for (let O = 0; O < (rv ? sp.outer.length : 1); O++) for (let I = 0; I < sp.inner.length; I++) {
    for (const [c, j] of seen.values()) {
      const m = middle(c);
      if (!rv) { const M = place(sp, O, I, m, 0); for (const T of S[j]!.parts) { for (const a of T) vert(c, a, O, I, 0); outward(M); } continue; }
      for (const [a, b] of S[j]!.parts as [number, number][]) {
        const ra = N[2 * C[k * c + a]!]!, rb = N[2 * C[k * c + b]!]!;
        if (ra <= tiny && rb <= tiny) continue;   // on the axis
        for (let q = 0; q < K; q++) {
          const p0 = ang(q), p1 = ang(q + 1), M = place(sp, O, I, m, rv.start + (sweep * (q + 0.5)) / K);
          if (ra > tiny) { vert(c, a, O, I, p0); vert(c, b, O, I, p0); vert(c, a, O, I, p1); outward(M); }
          if (rb > tiny) { vert(c, b, O, I, p0); vert(c, b, O, I, p1); vert(c, a, O, I, p1); outward(M); }
        }
      }
    }
    // the section itself at both ends of the sweep
    if (rv && !closed) for (const [e, inside] of [[0, 0.5], [K, K - 0.5]] as const) for (let c = 0; c < nc; c++) if (!on || on[c]) {
      const M = place(sp, O, I, middle(c), rv.start + (sweep * inside) / K);
      for (const T of face) { for (const a of T) vert(c, a, O, I, ang(e)); outward(M); }
    }
  }
  // corners that lie at one place; the shift keeps round coordinates away from the borders of the grid
  const h = 1e-7 * size, n = cell.length;
  const { id, n: nId } = numbered(Int32Array.from({ length: 3 * n }, (_, i) => Math.floor((X[i]! - lo[i % 3]!) / h + 0.3183)));
  // a triangle that is there twice lies between two images
  const tri = count > 1 ? numbered(Int32Array.from({ length: n }, (_, v) => id[v]!)
    .map((_, v) => { const q = v - (v % 3), a = id[q]!, b = id[q + 1]!, c = id[q + 2]!, p = Math.min(a, b, c), r = Math.max(a, b, c); return v % 3 === 0 ? p : v % 3 === 1 ? a + b + c - p - r : r; })) : null;
  const twice = tri && new Int32Array(tri.n);
  if (tri) for (const g of tri.id) twice![g]!++;
  const keep: number[] = [];
  for (let v = 0; v < n; v += 3) if (!tri || twice![tri.id[v / 3]!] === 1) keep.push(v);
  const nT = keep.length, V = Int32Array.from({ length: 3 * nT }, (_, i) => keep[Math.floor(i / 3)]! + (i % 3)), tn = new Float64Array(3 * nT), domain = new Int32Array(nT), len = new Float64Array(nT);
  // the triangles at each place: from[p] to from[p + 1] in `uses`
  const from = new Int32Array(nId + 1), uses = new Int32Array(3 * nT);
  for (const v of V) from[id[v]! + 1]!++;
  for (let p = 0; p < nId; p++) from[p + 1]! += from[p]!;
  const next = from.slice();
  keep.forEach((v, j) => {
    const g = cross3(at(v), at(v + 1), at(v + 2));
    tn.set(g, 3 * j); len[j] = Math.hypot(...g) || 1; domain[j] = mesh.cells.domain[cell[v]!]!;
    for (let q = 0; q < 3; q++) uses[next[id[v + q]!]!++] = j;
  });
  const cosC = Math.cos((35 * Math.PI) / 180), cosOf = (a: number, b: number) => (tn[3 * a]! * tn[3 * b]! + tn[3 * a + 1]! * tn[3 * b + 1]! + tn[3 * a + 2]! * tn[3 * b + 2]!) / (len[a]! * len[b]!);
  const normal = new Float32Array(9 * nT), ends = new Int32Array(9 * nT);
  for (let j = 0; j < nT; j++) for (let q = 0; q < 3; q++) {
    const s = [0, 0, 0], v = id[V[3 * j + q]!]!, w = id[V[3 * j + ((q + 1) % 3)]!]!, e = from[v + 1]!;
    for (let u = from[v]!, m = uses[u]!; u < e; m = uses[++u]!) if (cosOf(j, m) >= cosC) for (let a = 0; a < 3; a++) s[a]! += tn[3 * m + a]!;
    const l = Math.hypot(...s) || 1;
    for (let a = 0; a < 3; a++) normal[9 * j + 3 * q + a] = s[a]! / l;
    ends[9 * j + 3 * q] = Math.min(v, w); ends[9 * j + 3 * q + 1] = Math.max(v, w);
  }
  // sides of the drawn triangles: the first one, the second one, and how many share it
  const rim = numbered(ends), R0 = new Int32Array(rim.n).fill(-1), R1 = new Int32Array(rim.n), RN = new Int32Array(rim.n), edges: number[] = [];
  rim.id.forEach((g, i) => { if (!RN[g]!++) R0[g] = i; else if (RN[g] === 2) R1[g] = i; });
  for (let g = 0; g < rim.n; g++) {
    const i = R0[g]!, a = Math.floor(i / 3), b = Math.floor(R1[g]! / 3);
    if (RN[g] !== 2 || domain[a] !== domain[b] || cosOf(a, b) < cosC) edges.push(i, 3 * a + ((i + 1) % 3));
  }
  const m = V.length, x = new Float64Array(d * m), Xo = new Float64Array(3 * m), ref = new Float64Array(3 * m), pick = (L: number[]) => Int32Array.from(V, (v) => L[v]!);
  for (let i = 0; i < m; i++) {
    const v = V[i]!, c = cell[v]!, a = node[v]!, g = C[k * c + a]!;
    for (let q = 0; q < d; q++) x[d * i + q] = N[d * g + q]!;
    for (let q = 0; q < 3; q++) Xo[3 * i + q] = X[3 * v + q]!;
    for (let q = 0; q < rd; q++) ref[3 * i + q] = R[rd * a + q]!;
  }
  return { points: { mesh, n: m, x, cell: pick(cell), ref, map: { space: sp, X: Xo, outer: pick(oi), inner: pick(ii), phi: rv ? Float64Array.from(V, (v) => ph[v]!) : null } }, normal, domain, edges: Int32Array.from(edges) };
}
