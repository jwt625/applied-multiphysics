// SPDX-License-Identifier: GPL-3.0-or-later
// Cut planes through a 3D body (a 3D solution, its copies, a revolved section; DevLog-087) and the pictures of flat bodies.
// The plane is mapped back into each copy and cuts the elements there; every triangle keeps its element, so a field that
// jumps between elements or materials stays sharp and no point has to be searched. Straight-sided cells are cut exactly;
// a cell with curved sides is first divided into straight ones that follow it. On a face between two cells the plane takes
// the cell on the side its normal points away from; a face with one cell is that cell's. A revolved section: a plane through the axis shows the section itself, a
// plane across it is integrated exactly over the angle, any other plane is made of flat triangles whose corners lie on the
// true body.

import type { CellType, Mesh } from '@amp/spec/types';
import { NPC, nCells } from '@amp/physics/common/mesh';
import { FRESH } from '@amp/spec/fresh';
import { defaultRule } from '@amp/physics/common/lagrange';
import { domainQuad, type LineDataset, type QuadSet } from './datasets.ts';
import { locatorFor } from './evaluate.ts';
import { NODE_REF } from './points.ts';
import { refinePattern, resolutionLevel } from './refine.mjs';
import { boxOf, imageOf, lineIn, locateIn, place, sweepRule, unplace, type MappedSet, type Space } from './space.ts';

/** Triangles with their own corners (three points each), flat coordinates, material and drawn borders. */
export interface Triangles {
  points: MappedSet;
  /** 2 per point: coordinates in the picture (m) */
  uv: Float64Array;
  /** domain index per triangle */
  domain: Int32Array;
  /** border lines: u, v of both ends, 4 per line, and the boundary index of each */
  lines: Float64Array;
  boundary: Int32Array;
}
export interface PlaneDataset {
  kind: 'plane';
  mesh: Mesh;
  space: Space;
  /** middle of the coordinates in the plane, its two directions and the normal */
  origin: number[]; u: number[]; v: number[]; normal: number[];
  /** distances of the parallel planes from `point` along the normal */
  offsets: number[];
  tri: Triangles;
  points: MappedSet;
  /** what the reader of a value should know: the side taken on a border between domains */
  notes: string[];
  /** cells with curved sides are divided */
  curved: boolean;
  /** quadrature parts, built when first asked for; `m` = azimuthal order of the solution */
  quads: (m: number) => QuadSet[];
}

const TAU = 2 * Math.PI;
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: readonly number[], b: readonly number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];

/** Directions of the picture of a plane: z (or y, for a plane across z) points up, x or y to the right where possible. */
export function planeAxes(normal: readonly number[]): { u: number[]; v: number[]; n: number[] } {
  const l = Math.hypot(...normal);
  if (!(l > 0)) throw new Error('the normal of the plane is zero');
  const n = normal.map((x) => x / l), up = Math.abs(n[2]!) > 1 - 1e-9 ? [0, 1, 0] : [0, 0, 1], a = dot(up, n);
  let v = up.map((x, i) => x - a * n[i]!);
  const lv = Math.hypot(...v); v = v.map((x) => x / lv + 0);
  let u = cross(v, n);
  const big = u.reduce((m, x, i) => (Math.abs(x) > Math.abs(u[m]!) + 1e-9 ? i : m), 0);
  if (u[big]! < 0) u = u.map((x) => -x);
  return { u: u.map((x) => x + 0), v, n };
}

const FACES: Partial<Record<CellType, number[][]>> = {
  tet4: [[0, 1, 2], [0, 1, 3], [1, 2, 3], [0, 2, 3]], tet10: [[0, 1, 2], [0, 1, 3], [1, 2, 3], [0, 2, 3]],
  hex8: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]],
};
const facetMemo = new WeakMap<Mesh, Map<string, number>>();
const keyOf = (ns: number[]) => ns.sort((a, b) => a - b).join();
/** Boundary index of a cell face, -1 for a face between two cells of one part. */
function facetMap(mesh: Mesh): Map<string, number> {
  let m = facetMemo.get(mesh);
  if (!m) {
    m = new Map();
    const t = mesh.facets.type, k = NPC[t], c = t === 'line2' || t === 'line3' ? 2 : t === 'quad4' ? 4 : 3, C = mesh.facets.conn;
    for (let f = 0; f * k < C.length; f++) m.set(keyOf(Array.from(C.subarray(k * f, k * f + c))), mesh.facets.boundary[f]!);
    facetMemo.set(mesh, m);
  }
  return m;
}

/** Growing lists of the points and lines of a picture. */
class Out {
  X: number[] = []; q: number[] = []; ref: number[] = []; cell: number[] = []; o: number[] = []; i: number[] = []; phi: number[] = []; dom: number[] = []; w: number[] = []; ends: number[] = []; bnd: number[] = [];
  point(X: readonly number[], q: ArrayLike<number>, ref: ArrayLike<number>, c: number, o: number, i: number, phi: number): void {
    this.X.push(...X); for (let k = 0; k < q.length; k++) this.q.push(q[k]!);
    this.ref.push(ref[0]!, ref[1]!, ref[2] ?? 0); this.cell.push(c); this.o.push(o); this.i.push(i); this.phi.push(phi);
  }
  set(sp: Space): MappedSet {
    return { mesh: sp.mesh, n: this.cell.length, x: Float64Array.from(this.q), cell: Int32Array.from(this.cell), ref: Float64Array.from(this.ref), map: { space: sp, X: Float64Array.from(this.X), outer: Int32Array.from(this.o), inner: Int32Array.from(this.i), phi: sp.revolve ? Float64Array.from(this.phi) : null } };
  }
}
type Vertex = { X: number[]; q: number[]; ref: number[]; phi: number };
/** Pictures stop here: the browser would not draw more */
export const MAX_TRIANGLES = 1_500_000;
class TooMany extends Error { constructor() { super('the picture of this dataset has too many triangles: fewer copies or a coarser mesh'); } }
/** A cut is divided less from here on */
const FINE_TRIANGLES = 300_000;

/** Reference coordinates of q in cell c; a point of a curved cell next to its corner-only shape keeps the estimate. */
function refIn(mesh: Mesh, c: number, q: ArrayLike<number>, guess: ArrayLike<number>): number[] {
  const r = new Float64Array(3);
  return locatorFor(mesh).inCell(c, q, r, 0.02) ? [r[0]!, r[1]!, r[2]!] : [guess[0]!, guess[1]!, guess[2] ?? 0];
}

/**
 * A convex polygon of one cell as triangles, each divided `r` times along its sides, so that fields are drawn with their curvature.
 * `piece`: it belongs to a straight piece of a curved cell; its reference coordinates are then linear on the piece, as
 * close to the cell as the piece itself.
 */
function addPolygon(out: Out, sp: Space, vs: Vertex[], c: number, o: number, i: number, r: number, piece: boolean, quad: { n: number; pts: ArrayLike<number>; wts: ArrayLike<number> } | null): void {
  const mesh = sp.mesh, refOf = (q: ArrayLike<number>, guess: number[]) => (piece ? guess : refIn(mesh, c, q, guess));
  const mid = (ws: readonly (readonly [Vertex, number])[]): Vertex => {
    const sum = (f: (v: Vertex) => number[]) => ws.reduce<number[]>((s, [v, w]) => f(v).map((x, k) => (s[k] ?? 0) + w * x), []);
    const X = sum((v) => v.X), guess = sum((v) => v.ref);
    if (!sp.revolve) { const q = sum((v) => v.q); return { X, q, ref: refOf(q, guess), phi: 0 }; }
    const u = unplace(sp, o, i, X), q = u ? u.q : sum((v) => v.q);
    return { ...FRESH, X, q, ref: refOf(q, guess), phi: u ? u.phi : vs[0]!.phi };
  };
  const put = (v: Vertex) => out.point(v.X, v.q, v.ref, c, o, i, v.phi), dom = mesh.cells.domain[c]!;
  for (let k = 1; k + 1 < vs.length; k++) {
    const A = vs[0]!, B = vs[k]!, C = vs[k + 1]!, area = 0.5 * Math.hypot(...cross(B.X.map((x, j) => x - A.X[j]!), C.X.map((x, j) => x - A.X[j]!)));
    if (!(area > 0)) continue;
    if (quad) { for (let g = 0; g < quad.n; g++) { const a = quad.pts[2 * g]!, b = quad.pts[2 * g + 1]!; put(mid([[A, 1 - a - b], [B, a], [C, b]])); out.w.push(2 * area * quad.wts[g]!); } continue; }
    if (out.dom.length > MAX_TRIANGLES) throw new TooMany();
    if (r === 1) { put(A); put(B); put(C); out.dom.push(dom); continue; }
    // the corners themselves, so that the drawn borders end on points of the triangles
    const { L, np, sub } = refinePattern(r), P = Array.from({ length: np }, (_, p) => { const w = [L[3 * p]!, L[3 * p + 1]!, L[3 * p + 2]!] as const, one = w.indexOf(1); return one >= 0 ? [A, B, C][one]! : mid([[A, w[0]], [B, w[1]], [C, w[2]]]); });
    for (let t = 0; t < sub.length; t += 3) { for (let q = 0; q < 3; q++) put(P[sub[t + q]!]!); out.dom.push(dom); }
  }
}

/** Polygon where the plane s = 0 crosses a convex cell; each side carries the face it lies on. */
function crossSection(s: ArrayLike<number>, faces: readonly (readonly number[])[], at: (a: number, b: number) => Vertex, pos: (x: number) => boolean): { vs: Vertex[]; face: number[] } | null {
  const pts = new Map<string, Vertex>(), next: Array<{ a: string; b: string; f: number }> = [];
  faces.forEach((F, f) => {
    const hit: string[] = [];
    for (let k = 0; k < F.length; k++) {
      const a = F[k]!, b = F[(k + 1) % F.length]!;
      if (pos(s[a]!) === pos(s[b]!)) continue;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!pts.has(key)) pts.set(key, a < b ? at(a, b) : at(b, a));
      hit.push(key);
    }
    if (hit.length === 2) next.push({ ...FRESH, a: hit[0]!, b: hit[1]!, f });
  });
  if (next.length < 3) return null;
  const vs: Vertex[] = [], face: number[] = [], left = [...next];
  let cur = left[0]!.a;
  while (left.length) {
    const k = left.findIndex((e) => e.a === cur || e.b === cur);
    if (k < 0) break;
    const e = left.splice(k, 1)[0]!;
    vs.push(pts.get(cur)!); face.push(e.f);
    cur = e.a === cur ? e.b : e.a;
  }
  return vs.length >= 3 ? { vs, face } : null;
}

type Rule = { n: number; pts: ArrayLike<number>; wts: ArrayLike<number> };
interface CutArgs { /** division of the triangles */ r: number; /** every cell halved so often, with the other cells of the picture; absent: each as its own bend needs */ halve?: number | undefined; quad: Rule | null; /** on the small pieces of a curved cell */ fine?: Rule; layers: number }

/** Bend of each cell: largest distance of a middle node from the middle of its edge, over the length of the edge. */
const bendMemo = new WeakMap<Mesh, Float64Array | null>();
const MIDS: Partial<Record<CellType, [number, number, number][]>> = { tri6: [[0, 1, 3], [1, 2, 4], [2, 0, 5]], tet10: [[0, 1, 4], [1, 2, 5], [0, 2, 6], [0, 3, 7], [1, 3, 8], [2, 3, 9]] };
function bends(mesh: Mesh): Float64Array | null {
  let out = bendMemo.get(mesh);
  if (out !== undefined) return out;
  const E = MIDS[mesh.cells.type], d = mesh.dim, k = NPC[mesh.cells.type], C = mesh.cells.conn, N = mesh.nodes;
  out = null;
  if (E) for (let c = 0; c < nCells(mesh); c++) for (const [a, b, m] of E) {
    let l = 0, s = 0;
    for (let q = 0; q < d; q++) { const x = N[d * C[k * c + a]! + q]!, y = N[d * C[k * c + b]! + q]!; l += (y - x) ** 2; s += (N[d * C[k * c + m]! + q]! - (x + y) / 2) ** 2; }
    const v = Math.sqrt(s / l);
    if (v > 1e-7) { out ??= new Float64Array(nCells(mesh)); out[c] = Math.max(out[c]!, v); }
  }
  bendMemo.set(mesh, out);
  return out;
}
/** A straight piece of a cell: its corners in the mesh and in the reference cell; `side`: side of the whole cell that each of its sides lies on (-1: inside). */
interface Piece { x: number[][]; ref: number[][]; side: number[] }
const TRI_REF = [[0, 0], [1, 0], [0, 1]], TET_REF = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** Corner references of the pieces of a triangle or tetrahedron after `level` halvings. */
const halves = new Map<string, number[][][]>();
function piecesOf(tet: boolean, level: number): number[][][] {
  const key = `${tet}${level}`;
  let P = halves.get(key);
  if (!P) {
    P = level === 0 ? [tet ? TET_REF : TRI_REF] : piecesOf(tet, level - 1).flatMap((v) => {
      const m = (a: number, b: number) => v[a]!.map((x, q) => (x + v[b]![q]!) / 2), [a, b, c, d] = v as [number[], number[], number[], number[]];
      if (!tet) { const ab = m(0, 1), bc = m(1, 2), ca = m(2, 0); return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]; }
      const ab = m(0, 1), bc = m(1, 2), ac = m(0, 2), ad = m(0, 3), bd = m(1, 3), cd = m(2, 3);
      return [[a, ab, ac, ad], [ab, b, bc, bd], [ac, bc, c, cd], [ad, bd, cd, d], [ab, bc, ac, ad], [ab, bc, bd, ad], [bc, ac, ad, cd], [bc, bd, ad, cd]];
    });
    halves.set(key, P);
  }
  return P;
}
/** Halvings after which the sides stray from the curve by less than `tol` of an edge. */
const levelOf = (bend: number, tol: number, most: number) => (bend > 0 ? Math.max(0, Math.min(most, Math.ceil(Math.log(bend / tol) / Math.log(4)))) : 0);
/** Sides of a triangle and a tetrahedron as in FACES, by the reference coordinate that is zero (or their sum one) on them. */
const zeroOn = (tet: boolean, r: readonly number[]): boolean[] => { const e = 1e-9, sum = 1 - r[0]! - r[1]! - (tet ? r[2]! : 0); return tet ? [r[2]! < e, r[1]! < e, sum < e, r[0]! < e] : [r[1]! < e, sum < e, r[0]! < e]; };
const EDGES3 = [[0, 1], [1, 2], [2, 0]];
/** The corners of all pieces once, with the weights of the nodes of the cell at each; per piece its corners and sides. */
interface Net { refs: number[][]; w: Float64Array[]; of: number[][]; side: number[][] }
const nets = new Map<string, Net>();
function netOf(t: CellType, level: number): Net {
  const key = `${t}${level}`;
  let net = nets.get(key);
  if (net) return net;
  const tet = t === 'tet10', k = NPC[t], F = tet ? FACES.tet4! : EDGES3, ids = new Map<string, number>();
  net = { ...FRESH, refs: [], w: [], of: [], side: [] };
  for (const ref of piecesOf(tet, level)) {
    net.of.push(ref.map((r) => {
      const id = r.join(), had = ids.get(id);
      if (had !== undefined) return had;
      const L = tet ? [1 - r[0]! - r[1]! - r[2]!, r[0]!, r[1]!, r[2]!] : [1 - r[0]! - r[1]!, r[0]!, r[1]!], w = new Float64Array(k);
      L.forEach((l, a) => { w[a] = l * (2 * l - 1); });
      for (const [a, b, m] of MIDS[t]!) w[m] = 4 * L[a]! * L[b]!;
      ids.set(id, net!.refs.length); net!.w.push(w);
      return net!.refs.push([r[0]!, r[1]!, r[2] ?? 0]) - 1;
    }));
    const on = ref.map((r) => zeroOn(tet, r));
    net.side.push(F.map((f) => F.findIndex((_, s) => f.every((a) => on[a]![s]))));
  }
  nets.set(key, net);
  return net;
}
function pieces(mesh: Mesh, c: number, level: number): Piece[] {
  const t = mesh.cells.type, d = mesh.dim, k = NPC[t], C = mesh.cells.conn, N = mesh.nodes, net = netOf(t, level);
  const X = net.w.map((w) => { const x = new Array<number>(d).fill(0); for (let a = 0; a < k; a++) { const n = d * C[k * c + a]!; for (let q = 0; q < d; q++) x[q]! += w[a]! * N[n + q]!; } return x; });
  return net.of.map((v, p): Piece => ({ x: v.map((i) => X[i]!), ref: v.map((i) => net.refs[i]!), side: net.side[p]! }));
}

/** What a cut met on the way. */
interface Seen { borders: Set<string>; touched: boolean }

/** Cut of the plane n . X = c with every copy. */
function cutAll(out: Out, sp: Space, n: readonly number[], c: number, a: CutArgs, outers: readonly number[], seen: Seen): void {
  const mesh = sp.mesh, d = mesh.dim, k = NPC[mesh.cells.type], C = mesh.cells.conn, N = mesh.nodes, nc = nCells(mesh), R = NODE_REF[mesh.cells.type]!, rd = R.length / k, fm = facetMap(mesh), size = boxOf(mesh).size, bend = bends(mesh);
  // a corner within rounding of the plane lies on it
  const eps = 1e-12 * size, clean = (x: number) => (Math.abs(x) < eps ? 0 : x), below = (x: number) => x >= 0, above = (x: number) => x > 0;
  const side = (P: Vertex, Q: Vertex, f: string) => { const b = a.quad ? undefined : fm.get(f); if (b !== undefined) { out.ends.push(...P.X, ...Q.X); out.bnd.push(b); } };
  const level = (cell: number) => a.halve ?? (bend ? levelOf(bend[cell]!, a.quad ? 2e-3 : 8e-3, a.quad ? 4 : 3) : 0);
  /** cell of the body right beside a point of the plane, `w` = -1 on the side the normal points away from */
  const beside = (vs: readonly Vertex[], w: number): number => { const X = [0, 1, 2].map((q) => vs.reduce((s, v) => s + v.X[q]!, 0) / vs.length + w * 1e-7 * size * n[q]!); return locateIn(sp, X).cell[0]!; };
  /** One straight piece with the signed distances s of its corners. */
  const cut = (cell: number, o: number, i: number, s: ArrayLike<number>, nk: number, F: readonly (readonly number[])[], at: (x: number, y: number) => Vertex, piece: boolean, border: (f: number) => string | null): void => {
    let p = 0;
    for (let v = 0; v < nk; v++) if (below(s[v]!)) p++;
    if (p === 0) return;
    const flat = F.findIndex((f) => f.every((v) => s[v] === 0));
    if (p === nk && flat < 0) return;
    const poly = crossSection(s, F, at, p === nk ? above : below);
    if (!poly) return;
    if (flat >= 0) {
      // the plane runs along this side: the cell below it counts, the one above only where there is none below
      seen.touched = true;
      if (p === nk && beside(poly.vs, -1) >= 0) return;
      if (p < nk && !a.quad) { const other = beside(poly.vs, 1); if (other >= 0 && mesh.cells.domain[other] !== mesh.cells.domain[cell]) seen.borders.add(`${mesh.cells.domain[cell]},${mesh.cells.domain[other]}`); }
    }
    addPolygon(out, sp, poly.vs, cell, o, i, piece ? 1 : a.r, piece, (piece && a.fine) || a.quad);
    poly.face.forEach((f, j) => { const b = border(f); if (b !== null) side(poly.vs[j]!, poly.vs[(j + 1) % poly.vs.length]!, b); });
  };
  for (const o of outers) for (let i = 0; i < sp.inner.length; i++) {
    if (!sp.revolve) {
      const F = FACES[mesh.cells.type];
      if (!F) throw new Error(`cut planes through ${mesh.cells.type} cells are not supported`);
      const g = sp.inner[i]!, m = [0, 1, 2].map((q) => g.R[q]! * n[0]! + g.R[3 + q]! * n[1]! + g.R[6 + q]! * n[2]!), e = c - dot(n, g.t), nk = F.length === 4 ? 4 : 8, s = new Float64Array(nk), S = new Float64Array(N.length / 3), dist = (x: ArrayLike<number>) => clean(m[0]! * x[0]! + m[1]! * x[1]! + m[2]! * x[2]! - e);
      for (let v = 0; v < S.length; v++) S[v] = clean(m[0]! * N[3 * v]! + m[1]! * N[3 * v + 1]! + m[2]! * N[3 * v + 2]! - e);
      const vertex = (cell: number, t: number, p: readonly number[], q: readonly number[], rp: readonly number[], rq: readonly number[]): Vertex => { const x = [0, 1, 2].map((j) => (1 - t) * p[j]! + t * q[j]!); return { ...FRESH, X: place(sp, 0, i, x, 0), q: x, ref: [0, 1, 2].map((j) => (1 - t) * rp[j]! + t * rq[j]!), phi: 0 }; };
      for (let cell = 0; cell < nc; cell++) {
        const l = level(cell);
        if (l) {
          let lo = Infinity, hi = -Infinity;
          for (let v = 0; v < k; v++) { const x = S[C[k * cell + v]!]!; lo = Math.min(lo, x); hi = Math.max(hi, x); }
          // a curved side reaches past its nodes by less than the spread of them
          if (lo > hi - lo || hi < lo - hi) continue;
          for (const P of pieces(mesh, cell, l)) { for (let v = 0; v < 4; v++) s[v] = dist(P.x[v]!); cut(cell, 0, i, s, 4, F, (x, y) => vertex(cell, s[x]! / (s[x]! - s[y]!), P.x[x]!, P.x[y]!, P.ref[x]!, P.ref[y]!), true, (f) => (P.side[f]! < 0 ? null : keyOf(F[P.side[f]!]!.map((x) => C[k * cell + x]!)))); }
          continue;
        }
        for (let v = 0; v < nk; v++) s[v] = S[C[k * cell + v]!]!;
        const at = (x: number, y: number): Vertex => { const A = C[k * cell + x]!, B = C[k * cell + y]!; return vertex(cell, s[x]! / (s[x]! - s[y]!), [N[3 * A]!, N[3 * A + 1]!, N[3 * A + 2]!], [N[3 * B]!, N[3 * B + 1]!, N[3 * B + 2]!], [R[3 * x]!, R[3 * x + 1]!, R[3 * x + 2]!], [R[3 * y]!, R[3 * y + 1]!, R[3 * y + 2]!]); };
        cut(cell, 0, i, s, nk, F, at, false, (f) => keyOf(F[f]!.map((x) => C[k * cell + x]!)));
      }
      continue;
    }
    // revolved section: rings of prisms between two azimuths; corners 0..nk-1 at the first, nk..2nk-1 at the second
    const rv = sp.revolve, G = sp.outer[o]!, g = sp.inner[i]!, m = [0, 1, 2].map((q) => G.R[q]! * n[0]! + G.R[3 + q]! * n[1]! + G.R[6 + q]! * n[2]!), e = c - dot(n, G.t), nk = mesh.cells.type === 'quad4' ? 4 : 3;
    const h = Math.hypot(m[0]!, m[1]!), a0 = Math.atan2(m[1]!, m[0]!), K = Math.max(2, Math.ceil((a.layers * rv.sweep) / TAU)), cs = new Float64Array(K + 1), fi = new Float64Array(K + 1), high = (z: number) => m[2]! * (g.R[3]! * z + g.t[1]!) - e;
    for (let q = 0; q <= K; q++) { fi[q] = rv.start + (rv.sweep * q) / K; cs[q] = h * Math.cos(fi[q]! - a0); }
    const F = [Array.from({ length: nk }, (_, x) => x), Array.from({ length: nk }, (_, x) => nk + x), ...Array.from({ length: nk }, (_, x) => [x, (x + 1) % nk, nk + ((x + 1) % nk), nk + x])];
    const s = new Float64Array(2 * nk);
    for (let cell = 0; cell < nc; cell++) {
      const V = Array.from({ length: nk }, (_, v) => C[k * cell + v]!), whole: Piece[] = [{ x: V.map((v) => [N[2 * v]!, N[2 * v + 1]!]), ref: V.map((_, x) => [R[rd * x]!, R[rd * x + 1]!, 0]), side: V.map((_, x) => x) }];
      let lo = Infinity, hi = -Infinity;
      const l = level(cell);
      for (let v = 0; v < (l ? k : nk); v++) { const w = C[k * cell + v]!, r = Math.abs(N[2 * w]!), z = high(N[2 * w + 1]!); lo = Math.min(lo, z - h * r); hi = Math.max(hi, z + h * r); }
      const over = l ? hi - lo : 0;
      if (lo - over > eps || hi + over < -eps) continue;
      for (const P of l ? pieces(mesh, cell, l) : whole) {
        const rr = P.x.map((x) => x[0]!), zz = P.x.map((x) => high(x[1]!));
        if (Math.min(...zz.map((z, v) => z - h * rr[v]!)) > eps || Math.max(...zz.map((z, v) => z + h * rr[v]!)) < -eps) continue;
        for (let q = 0; q < K; q++) {
          let p = 0, z = 0;
          for (let v = 0; v < nk; v++) { s[v] = clean(rr[v]! * cs[q]! + zz[v]!); s[nk + v] = clean(rr[v]! * cs[q + 1]! + zz[v]!); p += (below(s[v]!) ? 1 : 0) + (below(s[nk + v]!) ? 1 : 0); z += (s[v] === 0 ? 1 : 0) + (s[nk + v] === 0 ? 1 : 0); }
          if (p === 0 || (p === 2 * nk && z < 3)) continue;
          const at = (x: number, y: number): Vertex => {
            const A = x % nk, B = y % nk, t = s[x]! / (s[x]! - s[y]!), pt = [0, 1].map((j) => (1 - t) * P.x[A]![j]! + t * P.x[B]![j]!), ref = [0, 1].map((j) => (1 - t) * P.ref[A]![j]! + t * P.ref[B]![j]!);
            let phi = fi[x < nk ? q : q + 1]!;
            if (A === B) {
              // along the ring of one corner: the azimuth at which the ring meets the plane
              const w = Math.acos(Math.max(-1, Math.min(1, -zz[A]! / (h * rr[A]!)))), l = fi[q]!, u = fi[q + 1]!, mid = (l + u) / 2, near = (v: number) => v + TAU * Math.round((mid - v) / TAU), c1 = near(a0 + w), c2 = near(a0 - w);
              phi = Math.max(l, Math.min(u, Math.abs(c1 - mid) < Math.abs(c2 - mid) ? c1 : c2));
            }
            return { ...FRESH, X: place(sp, o, i, pt, phi), q: pt, ref, phi };
          };
          cut(cell, o, i, s, 2 * nk, F, at, l > 0, (f) => { const b = f > 1 ? P.side[f - 2]! : -1; return b < 0 ? null : keyOf([V[b]!, V[(b + 1) % nk]!]); });
        }
      }
    }
  }
}

/** Cells of the mesh as triangles (corners), per cell. */
const cellTris = (t: CellType): number[][] => (t === 'quad4' ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]);
/** The mesh itself, put into one image at one azimuth: a flat body, or the section seen on a plane through the axis. */
function wholeMesh(out: Out, sp: Space, o: number, i: number, phi: number, split: boolean): void {
  const mesh = sp.mesh, k = NPC[mesh.cells.type], C = mesh.cells.conn, N = mesh.nodes, R = NODE_REF[mesh.cells.type]!;
  const vert = (c: number, a: number): Vertex => { const v = C[k * c + a]!, q = [N[2 * v]!, N[2 * v + 1]!]; return { ...FRESH, X: place(sp, o, i, q, phi), q, ref: [R[2 * a]!, R[2 * a + 1]!, 0], phi }; };
  const put = (c: number, v: Vertex) => out.point(v.X, v.q, v.ref, c, o, i, phi);
  for (let c = 0; c < nCells(mesh); c++) {
    if (out.dom.length > MAX_TRIANGLES) throw new TooMany();
    if (mesh.cells.type === 'tri6' && split) { const v = [0, 1, 2, 3, 4, 5].map((a) => vert(c, a)); for (const t of [[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]]) { for (const a of t) put(c, v[a]!); out.dom.push(mesh.cells.domain[c]!); } }
    else for (const t of cellTris(mesh.cells.type)) { for (const a of t) put(c, vert(c, a)); out.dom.push(mesh.cells.domain[c]!); }
  }
  const kf = NPC[mesh.facets.type], FC = mesh.facets.conn;
  for (let f = 0; f * kf < FC.length; f++) {
    const e = kf === 3 ? [[0, 2], [2, 1]] : [[0, 1]];
    for (const p of e) { for (const a of p) { const v = FC[kf * f + a]!; out.ends.push(...place(sp, o, i, [N[2 * v]!, N[2 * v + 1]!], phi)); } out.bnd.push(mesh.facets.boundary[f]!); }
  }
}
function triangles(out: Out, sp: Space, flat: (X: ArrayLike<number>) => [number, number]): Triangles {
  const D = sp.dim, n = out.cell.length, uv = new Float64Array(2 * n), lines = new Float64Array((2 * out.ends.length) / D);
  for (let j = 0; j < n; j++) uv.set(flat(out.X.slice(D * j, D * j + D)), 2 * j);
  for (let j = 0; j * D < out.ends.length; j++) lines.set(flat(out.ends.slice(D * j, D * j + D)), 2 * j);
  return { points: out.set(sp), uv, domain: Int32Array.from(out.dom), lines, boundary: Int32Array.from(out.bnd) };
}

/** Picture of a flat (2D) body: every copy, triangle by triangle. */
export function flatBody(sp: Space): Triangles {
  if (sp.dim !== 2) throw new Error('a flat picture needs a 2D dataset: cut a plane through a 3D one');
  const out = new Out(), fine = sp.mesh.cells.type === 'tri6' && 4 * nCells(sp.mesh) * sp.inner.length <= MAX_TRIANGLES / 2;
  for (let i = 0; i < sp.inner.length; i++) wholeMesh(out, sp, 0, i, 0, fine);
  return triangles(out, sp, (X) => [X[0]!, X[1]!]);
}

const isQuadratic = (m: Mesh) => m.cells.type === 'tet10' || m.cells.type === 'tri6';
/** Cut plane through a 3D body: `point` on it, its normal, and more parallel planes at `offsets` along the normal. */
export function planeIn(sp: Space, point: readonly number[], normal: readonly number[], offsets: readonly number[] = []): PlaneDataset {
  if (sp.dim !== 3) throw new Error('a cut plane needs a 3D dataset');
  const { u, v, n } = planeAxes(normal), c0 = dot(n, point), { size } = boxOf(sp.mesh), all = [0, ...offsets.filter((x) => x !== 0)], origin = n.map((x) => x * c0 + 0);
  // offsets repeat the plane at another place: they are drawn over each other in the picture and add up in an integral
  const mode = (o: number, c: number): 'through' | 'across' | 'other' => {
    if (!sp.revolve) return 'other';
    const G = sp.outer[o]!, m = [0, 1, 2].map((q) => G.R[q]! * n[0]! + G.R[3 + q]! * n[1]! + G.R[6 + q]! * n[2]!), e = c - dot(n, G.t);
    return Math.hypot(m[0]!, m[1]!) < 1e-9 ? 'across' : Math.abs(m[2]!) < 1e-9 && Math.abs(e) < 1e-9 * size ? 'through' : 'other';
  };
  const azimuths = (o: number): number[] => { const G = sp.outer[o]!, m = [0, 1].map((q) => G.R[q]! * n[0]! + G.R[3 + q]! * n[1]! + G.R[6 + q]! * n[2]!), a = Math.atan2(m[1]!, m[0]!) + Math.PI / 2, rv = sp.revolve!; return [a, a + Math.PI].filter((x) => { if (rv.sweep >= TAU - 1e-12) return true; let y = (x - rv.start) % TAU; if (y < 0) y += TAU; return y <= rv.sweep + 1e-9 || y >= TAU - 1e-9; }); };
  const outers = Array.from({ length: sp.revolve ? sp.outer.length : 1 }, (_, o) => o);
  const planes = all.map((f) => c0 + f), seen: Seen = { borders: new Set(), touched: false }, sum = (f: (out: Out, c: number) => void): Out => {
    const out = new Out();
    for (const c of planes) f(out, c);
    return out;
  };
  // a body with curved cells: all its cells are halved alike. Where one is and its neighbour is not, or less often, the points on
  // the side between them differ, and the picture has holes there.
  const split = isQuadratic(sp.mesh), bend = bends(sp.mesh);
  let halve = bend ? Math.max(sp.revolve ? 1 : 2, levelOf(bend.reduce((m, x) => Math.max(m, x), 0), 8e-3, 3)) : 0;
  const picture = (r: number): Out => sum((out, c) => {
    if (sp.revolve) for (const o of outers) if (mode(o, c) === 'through') for (const phi of azimuths(o)) for (let i = 0; i < sp.inner.length; i++) wholeMesh(out, sp, o, i, phi, split);
    cutAll(out, sp, n, c, { ...FRESH, r, halve: halve || undefined, quad: null, layers: Math.max(96, sp.revolve?.layers ?? 0) }, outers.filter((o) => mode(o, c) !== 'through'), seen);
  });
  // as finely as the 2D view, less for a very large cut
  let level = sp.revolve ? (split ? 2 : 1) : sp.mesh.cells.type === 'tet4' ? 1 : resolutionLevel('normal'), pic: Out | null = null;
  for (;;) {
    const least = (halve || level) <= 1;
    // far too many triangles end the picture early; only the coarsest one may not
    try { pic = picture(level); } catch (e) { if (least || !(e instanceof TooMany)) throw e; pic = null; }
    if (pic && (least || pic.dom.length <= FINE_TRIANGLES)) break;
    if (halve) halve--; else level--;
  }
  const tri = triangles(pic, sp, (X) => [dot(X, u), dot(X, v)]);
  let parts: { m: number; q: QuadSet[] } | null = null;
  const quads = (m: number): QuadSet[] => {
    if (parts && (parts.m === m || !sp.revolve)) return parts.q;
    const q: QuadSet[] = [], rule = defaultRule('tri3', 5), fine = defaultRule('tri3', 2);
    const cut = sum((out, c) => cutAll(out, sp, n, c, { ...FRESH, r: 1, quad: rule, fine, layers: 720 }, outers.filter((o) => mode(o, c) === 'other'), seen));
    if (cut.cell.length) q.push({ points: cut.set(sp), w: Float64Array.from(cut.w), rdim: 2 });
    if (sp.revolve) for (const c of planes) for (const o of outers) {
      const kind = mode(o, c);
      if (kind === 'through') { const d = domainQuad(sp.mesh); for (const phi of azimuths(o)) for (let i = 0; i < sp.inner.length; i++) q.push({ points: imageOf(sp, d.points, o, i, phi), w: d.w, rdim: 2 }); }
      if (kind === 'across') {
        // a circle or ring: along the radius per element, times the rule for the angle
        const G = sp.outer[o]!, z = (c - dot(n, G.t)) * (G.R[2]! * n[0]! + G.R[5]! * n[1]! + G.R[8]! * n[2]!), { lo, hi } = boxOf(sp.mesh), flat: Space = { ...sp, dim: 2, axisym: true, revolve: null, mirrors: [], arrays: [] };
        const line = (h: number) => lineIn(flat, [lo[0]!, h], [hi[0]!, h], { n: 2 }), away = (G.R[2]! * n[0]! + G.R[5]! * n[1]! + G.R[8]! * n[2]!) * 1e-7 * size;
        // along a border of cells: those the normal points away from, and the others only beside them
        const under = seen.touched ? line(z - away) : line(z), rest = seen.touched ? line(z + away) : null;
        for (const [L, not] of [[under, null], ...(rest ? [[rest, under]] : [])] as Array<[LineDataset, LineDataset | null]>) {
          const taken = (s: number) => { for (let q = 0; not && q < not.pieces.length; q += 2) if (s > not.pieces[q]! && s < not.pieces[q + 1]!) return true; return false; };
          const l = L.quad, at = l.points as MappedSet;
          // the cells of the shifted line, read on the plane itself
          if (rest) { const ref = new Float64Array(3), Lc = locatorFor(sp.mesh); for (let j = 0; j < at.n; j++) if (at.cell[j]! >= 0) { const g = sp.inner[at.map.inner[j]!]!; at.x[2 * j + 1] = g.R[3]! * (z - g.t[1]!); if (Lc.inCell(at.cell[j]!, at.x.subarray(2 * j, 2 * j + 2), ref, 1e-5)) at.ref.set(ref, 3 * j); } }
          for (const [phi, wt] of sweepRule(sp, m)) {
            const X = new Float64Array(3 * at.n), w = new Float64Array(at.n);
            for (let j = 0; j < at.n; j++) { X.set(place(sp, o, at.map.inner[j]!, at.x.subarray(2 * j, 2 * j + 2), phi), 3 * j); w[j] = taken(l.s![j]!) ? 0 : l.w[j]! * wt * at.x[2 * j]!; }
            q.push({ points: { mesh: sp.mesh, n: at.n, x: at.x, cell: at.cell, ref: at.ref, map: { space: sp, X, outer: new Int32Array(at.n).fill(o), inner: at.map.inner, phi: new Float64Array(at.n).fill(phi) } } as MappedSet, w, rdim: 2 });
          }
        }
      }
    }
    parts = { ...FRESH, m, q };
    return q;
  };
  const dom = (k: string) => (sp.mesh.entities.domains[Number(k)] as { id?: string } | undefined)?.id ?? `domain ${k}`;
  const notes = [...seen.borders].map((b) => { const [x, y] = b.split(',') as [string, string]; return `the plane lies on the border of ${dom(x)} and ${dom(y)}: values are those of ${dom(x)}, the side its normal points away from`; });
  return { ...FRESH, kind: 'plane', notes, curved: !!bends(sp.mesh), mesh: sp.mesh, space: sp, origin, u, v, normal: n, offsets: all, tri, points: tri.points, quads };
}
