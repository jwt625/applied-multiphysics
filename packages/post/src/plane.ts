// SPDX-License-Identifier: GPL-3.0-or-later
// Cut planes through a 3D body (a 3D solution, its copies, a revolved section; DevLog-087) and the pictures of flat bodies.
// The plane is mapped back into each copy and cuts the elements there; every triangle keeps its element, so a field that
// jumps between elements or materials stays sharp and no point has to be searched. Straight-sided cells are cut exactly;
// a cell with curved sides is cut by its corners. A revolved section: a plane through the axis shows the section itself, a
// plane across it is integrated exactly over the angle, any other plane is made of flat triangles whose corners lie on the
// true body.

import type { CellType, Mesh } from '@amp/spec/types';
import { NPC, nCells } from '@amp/physics/common/mesh';
import { FRESH } from '@amp/spec/fresh';
import { defaultRule } from '@amp/physics/common/lagrange';
import { domainQuad, type QuadSet } from './datasets.ts';
import { locatorFor } from './evaluate.ts';
import { NODE_REF } from './points.ts';
import { boxOf, imageOf, lineIn, place, sweepRule, unplace, type MappedSet, type Space } from './space.ts';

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

/** Reference coordinates of q in cell c; a point of a curved cell next to its corner-only shape keeps the estimate. */
function refIn(mesh: Mesh, c: number, q: ArrayLike<number>, guess: ArrayLike<number>): number[] {
  const r = new Float64Array(3);
  return locatorFor(mesh).inCell(c, q, r, 0.02) ? [r[0]!, r[1]!, r[2]!] : [guess[0]!, guess[1]!, guess[2] ?? 0];
}

/** A convex polygon of one cell as triangles; `split`: each in four, so that quadratic fields are drawn with their curvature. */
function addPolygon(out: Out, sp: Space, vs: Vertex[], c: number, o: number, i: number, split: boolean, quad: { n: number; pts: ArrayLike<number>; wts: ArrayLike<number> } | null): void {
  const mesh = sp.mesh;
  const mid = (ws: readonly (readonly [Vertex, number])[]): Vertex => {
    const sum = (f: (v: Vertex) => number[]) => ws.reduce<number[]>((s, [v, w]) => f(v).map((x, k) => (s[k] ?? 0) + w * x), []);
    const X = sum((v) => v.X), guess = sum((v) => v.ref);
    if (!sp.revolve) { const q = sum((v) => v.q); return { X, q, ref: refIn(mesh, c, q, guess), phi: 0 }; }
    const u = unplace(sp, o, i, X), q = u ? u.q : sum((v) => v.q);
    return { ...FRESH, X, q, ref: refIn(mesh, c, q, guess), phi: u ? u.phi : vs[0]!.phi };
  };
  const put = (v: Vertex) => out.point(v.X, v.q, v.ref, c, o, i, v.phi), dom = mesh.cells.domain[c]!;
  for (let k = 1; k + 1 < vs.length; k++) {
    const A = vs[0]!, B = vs[k]!, C = vs[k + 1]!, area = 0.5 * Math.hypot(...cross(B.X.map((x, j) => x - A.X[j]!), C.X.map((x, j) => x - A.X[j]!)));
    if (!(area > 0)) continue;
    if (quad) { for (let g = 0; g < quad.n; g++) { const a = quad.pts[2 * g]!, b = quad.pts[2 * g + 1]!; put(mid([[A, 1 - a - b], [B, a], [C, b]])); out.w.push(2 * area * quad.wts[g]!); } continue; }
    if (out.dom.length > MAX_TRIANGLES) throw new Error('the picture of this dataset has too many triangles: fewer copies or a coarser mesh');
    if (!split) { put(A); put(B); put(C); out.dom.push(dom); continue; }
    const ab = mid([[A, 0.5], [B, 0.5]]), bc = mid([[B, 0.5], [C, 0.5]]), ca = mid([[C, 0.5], [A, 0.5]]);
    for (const t of [[A, ab, ca], [ab, B, bc], [ca, bc, C], [ab, bc, ca]] as const) { t.forEach(put); out.dom.push(dom); }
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

interface CutArgs { split: boolean; quad: { n: number; pts: ArrayLike<number>; wts: ArrayLike<number> } | null; layers: number }

/** Cut of the plane n . X = c with every copy; `flip`: which side a corner on the plane counts to. */
function cutAll(out: Out, sp: Space, n: readonly number[], c: number, a: CutArgs, flip: boolean, outers: readonly number[]): void {
  const mesh = sp.mesh, d = mesh.dim, k = NPC[mesh.cells.type], C = mesh.cells.conn, N = mesh.nodes, nc = nCells(mesh), R = NODE_REF[mesh.cells.type]!, rd = R.length / k, fm = facetMap(mesh), size = boxOf(mesh).size;
  // a corner within rounding of the plane lies on it
  const eps = 1e-12 * size, clean = (x: number) => (Math.abs(x) < eps ? 0 : x), pos = flip ? (x: number) => x > 0 : (x: number) => x >= 0;
  const side = (P: Vertex, Q: Vertex, f: string) => { const b = a.quad ? undefined : fm.get(f); if (b !== undefined) { out.ends.push(...P.X, ...Q.X); out.bnd.push(b); } };
  for (const o of outers) for (let i = 0; i < sp.inner.length; i++) {
    if (!sp.revolve) {
      const F = FACES[mesh.cells.type];
      if (!F) throw new Error(`cut planes through ${mesh.cells.type} cells are not supported`);
      const g = sp.inner[i]!, m = [0, 1, 2].map((q) => g.R[q]! * n[0]! + g.R[3 + q]! * n[1]! + g.R[6 + q]! * n[2]!), e = c - dot(n, g.t), nk = F.length === 4 ? 4 : 8, s = new Float64Array(nk), S = new Float64Array(N.length / 3);
      for (let v = 0; v < S.length; v++) S[v] = clean(m[0]! * N[3 * v]! + m[1]! * N[3 * v + 1]! + m[2]! * N[3 * v + 2]! - e);
      for (let cell = 0; cell < nc; cell++) {
        let p = 0;
        for (let v = 0; v < nk; v++) { s[v] = S[C[k * cell + v]!]!; if (pos(s[v]!)) p++; }
        if (p === 0 || p === nk) continue;
        const at = (x: number, y: number): Vertex => { const t = s[x]! / (s[x]! - s[y]!), A = C[k * cell + x]!, B = C[k * cell + y]!, q = [0, 1, 2].map((j) => (1 - t) * N[3 * A + j]! + t * N[3 * B + j]!); return { ...FRESH, X: place(sp, 0, i, q, 0), q, ref: [0, 1, 2].map((j) => (1 - t) * R[3 * x + j]! + t * R[3 * y + j]!), phi: 0 }; };
        const poly = crossSection(s, F, at, pos);
        if (!poly) continue;
        addPolygon(out, sp, poly.vs, cell, 0, i, a.split, a.quad);
        poly.face.forEach((f, j) => side(poly.vs[j]!, poly.vs[(j + 1) % poly.vs.length]!, keyOf(F[f]!.map((x) => C[k * cell + x]!))));
      }
      continue;
    }
    // revolved section: rings of prisms between two azimuths; corners 0..nk-1 at the first, nk..2nk-1 at the second
    const rv = sp.revolve, G = sp.outer[o]!, g = sp.inner[i]!, m = [0, 1, 2].map((q) => G.R[q]! * n[0]! + G.R[3 + q]! * n[1]! + G.R[6 + q]! * n[2]!), e = c - dot(n, G.t), nk = mesh.cells.type === 'quad4' ? 4 : 3;
    const h = Math.hypot(m[0]!, m[1]!), a0 = Math.atan2(m[1]!, m[0]!), K = Math.max(2, Math.ceil((a.layers * rv.sweep) / TAU)), nv = N.length / 2, rr = new Float64Array(nv), zz = new Float64Array(nv), cs = new Float64Array(K + 1), fi = new Float64Array(K + 1);
    for (let v = 0; v < nv; v++) { rr[v] = N[2 * v]!; zz[v] = m[2]! * (g.R[3]! * N[2 * v + 1]! + g.t[1]!) - e; }
    for (let q = 0; q <= K; q++) { fi[q] = rv.start + (rv.sweep * q) / K; cs[q] = h * Math.cos(fi[q]! - a0); }
    const F = [Array.from({ length: nk }, (_, x) => x), Array.from({ length: nk }, (_, x) => nk + x), ...Array.from({ length: nk }, (_, x) => [x, (x + 1) % nk, nk + ((x + 1) % nk), nk + x])];
    const s = new Float64Array(2 * nk);
    for (let cell = 0; cell < nc; cell++) {
      const V = Array.from({ length: nk }, (_, v) => C[k * cell + v]!);
      let lo = Infinity, hi = -Infinity;
      for (const v of V) { lo = Math.min(lo, zz[v]! - h * rr[v]!); hi = Math.max(hi, zz[v]! + h * rr[v]!); }
      if (lo > eps || hi < -eps) continue;
      for (let q = 0; q < K; q++) {
        let p = 0;
        for (let v = 0; v < nk; v++) { s[v] = clean(rr[V[v]!]! * cs[q]! + zz[V[v]!]!); s[nk + v] = clean(rr[V[v]!]! * cs[q + 1]! + zz[V[v]!]!); p += (pos(s[v]!) ? 1 : 0) + (pos(s[nk + v]!) ? 1 : 0); }
        if (p === 0 || p === 2 * nk) continue;
        const at = (x: number, y: number): Vertex => {
          const A = V[x % nk]!, B = V[y % nk]!, t = s[x]! / (s[x]! - s[y]!), pt = [(1 - t) * N[2 * A]! + t * N[2 * B]!, (1 - t) * N[2 * A + 1]! + t * N[2 * B + 1]!], ref = [0, 1].map((j) => (1 - t) * R[rd * (x % nk) + j]! + t * R[rd * (y % nk) + j]!);
          let phi = fi[x < nk ? q : q + 1]!;
          if (A === B) {
            // along the ring of one corner: the azimuth at which the ring meets the plane
            const w = Math.acos(Math.max(-1, Math.min(1, -zz[A]! / (h * rr[A]!)))), l = fi[q]!, u = fi[q + 1]!, mid = (l + u) / 2, near = (v: number) => v + TAU * Math.round((mid - v) / TAU), c1 = near(a0 + w), c2 = near(a0 - w);
            phi = Math.max(l, Math.min(u, Math.abs(c1 - mid) < Math.abs(c2 - mid) ? c1 : c2));
          }
          return { ...FRESH, X: place(sp, o, i, pt, phi), q: pt, ref, phi };
        };
        const poly = crossSection(s, F, at, pos);
        if (!poly) continue;
        addPolygon(out, sp, poly.vs, cell, o, i, a.split, a.quad);
        poly.face.forEach((f, j) => { if (f > 1) side(poly.vs[j]!, poly.vs[(j + 1) % poly.vs.length]!, keyOf([V[f - 2]!, V[(f - 1) % nk]!])); });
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
    if (out.dom.length > MAX_TRIANGLES) throw new Error('the picture of this dataset has too many triangles: fewer copies or a coarser mesh');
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
  const planes = all.map((f) => c0 + f), sum = (f: (out: Out, c: number, flip: boolean) => void): Out => {
    const out = new Out();
    for (const c of planes) {
      const from = out.cell.length;
      f(out, c, false);
      // a plane on the flat side of the body touches the cells from one side only
      if (out.cell.length === from) f(out, c, true);
    }
    return out;
  };
  const split = isQuadratic(sp.mesh), pic = sum((out, c, flip) => {
    if (sp.revolve) for (const o of outers) if (mode(o, c) === 'through') for (const phi of azimuths(o)) for (let i = 0; i < sp.inner.length; i++) wholeMesh(out, sp, o, i, phi, split);
    cutAll(out, sp, n, c, { ...FRESH, split, quad: null, layers: Math.max(96, sp.revolve?.layers ?? 0) }, flip, outers.filter((o) => mode(o, c) !== 'through'));
  });
  const tri = triangles(pic, sp, (X) => [dot(X, u), dot(X, v)]);
  let parts: { m: number; q: QuadSet[] } | null = null;
  const quads = (m: number): QuadSet[] => {
    if (parts && (parts.m === m || !sp.revolve)) return parts.q;
    const q: QuadSet[] = [], rule = defaultRule('tri3', 5);
    const cut = sum((out, c, flip) => cutAll(out, sp, n, c, { split: false, quad: rule, layers: 720 }, flip, outers.filter((o) => mode(o, c) === 'other')));
    if (cut.cell.length) q.push({ points: cut.set(sp), w: Float64Array.from(cut.w), rdim: 2 });
    if (sp.revolve) for (const c of planes) for (const o of outers) {
      const kind = mode(o, c);
      if (kind === 'through') { const d = domainQuad(sp.mesh); for (const phi of azimuths(o)) for (let i = 0; i < sp.inner.length; i++) q.push({ points: imageOf(sp, d.points, o, i, phi), w: d.w, rdim: 2 }); }
      if (kind === 'across') {
        // a circle or ring: along the radius per element, times the rule for the angle
        const G = sp.outer[o]!, z = (c - dot(n, G.t)) * (G.R[2]! * n[0]! + G.R[5]! * n[1]! + G.R[8]! * n[2]!), { lo, hi } = boxOf(sp.mesh), flat: Space = { ...sp, dim: 2, axisym: true, revolve: null, mirrors: [], arrays: [] };
        const l = lineIn(flat, [lo[0]!, z], [hi[0]!, z], { n: 2 }).quad, at = l.points as MappedSet;
        for (const [phi, wt] of sweepRule(sp, m)) {
          const X = new Float64Array(3 * at.n), w = new Float64Array(at.n);
          for (let j = 0; j < at.n; j++) { X.set(place(sp, o, at.map.inner[j]!, at.x.subarray(2 * j, 2 * j + 2), phi), 3 * j); w[j] = l.w[j]! * wt * at.x[2 * j]!; }
          q.push({ points: { mesh: sp.mesh, n: at.n, x: at.x, cell: at.cell, ref: at.ref, map: { space: sp, X, outer: new Int32Array(at.n).fill(o), inner: at.map.inner, phi: new Float64Array(at.n).fill(phi) } } as MappedSet, w, rdim: 2 });
        }
      }
    }
    parts = { ...FRESH, m, q };
    return q;
  };
  return { ...FRESH, kind: 'plane', mesh: sp.mesh, space: sp, origin, u, v, normal: n, offsets: all, tri, points: tri.points, quads };
}
