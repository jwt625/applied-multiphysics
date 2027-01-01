// SPDX-License-Identifier: GPL-3.0-or-later
// Mesh of a layer stack (@amp/geom buildStack / stackFromSolids; DevLog-044): one 2D mesh of the overlay of every
// layer sketch, swept through the z planes of each layer. tet4: every prism -> 3 tets by the minimum-global-index rule
// (Dompierre, Labbe, Vallet, Camarero 1999; layered.mjs), side quads cut by the same rule, so the mesh conforms across
// layers and domains. tet10: lift of the 2D tri6 mesh: the mid node of the edge (v, p)-(w, q) is (2D mid node of vw,
// (z_p + z_q) / 2), or (x_v, (z_p + z_q) / 2) for v = w. The prism map is quadratic in (x, y) and linear in z, i.e.
// degree 2 in each tet's barycentric coordinates, so this is its exact P2 interpolant (walls on circles / ellipses
// get mid nodes on the exact curve). Facets: caps (tri3 / tri6; +z where a domain lies below, else -z) and walls
// (outward on exterior walls; interfaces out of the lower-index domain). Nodes are numbered plane-major (2D vertex
// v on plane p before compaction: v + N p), mid nodes after the vertices in order of first use by the cells.

import { type Curve, type Mesh, type Stack, type WallScale, capKey, point, project, detmath, resolveEntityIds, selectIndices, type EntityTable } from '@amp/geom';
import { mesh2d, type MeshOptions2D } from './mesh2d.ts';
import { subdivideInterval, splitPrism, splitQuad } from './layered.mjs';
import { ellipseNormal, leanShifts } from './lean.ts';
import { pairPeriodicNodes } from './periodic.ts';
import { meshHash, tagHash } from './sha256.ts';
import { tetQuality, tetMinDihedralDeg } from './quality.ts';
import type { Projector } from './refine.ts';
import { counted, MeshCount, stepsUp } from './count.ts';
import { cut, Warp } from './levelmap.ts';
import { bendNodes } from './bend.ts';

export interface StackMeshOptions {
  mesh2d?: MeshOptions2D;
  /** default cell size along z (m) of layers without nz / dz; default mesh2d.hmax */
  dz?: number;
  order?: 1 | 2;
  /** opt-in in-plane refinement of thin layers (dimensionless; off when absent; DevLog-065 D6): a layer whose z cell
   * height dz gives maxLayerAspect * dz < hmax refines the 2D mesh of its sketch area to h = maxLayerAspect * dz */
  maxLayerAspect?: number;
  /** periodic conditions (selections of 3D boundaries): the side walls of each pair get the same mesh */
  periodic?: Array<{ id: string; select: string[]; turn?: true }>;
}

const projectors = new WeakMap<Mesh, Projector>();
/** min dihedral (deg) below which meshStack warns: a design threshold, not a sourced value (DevLog-055 s.9 R1) */
export const FLAT_TET_DEG = 5;
/** Projector of a meshStack mesh (new nodes on curved walls onto the exact 2D curve, z kept), for refineUniform. */
export const stackProjector = (m: Mesh): Projector | undefined => projectors.get(m);

const TET_E = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] as const;
/** Barycentric points at which the Jacobian of a curved cell is looked at: corners, middles of the sides, centre. */
const LOOK: number[][] = [...[0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((k) => (i === k ? 1 : 0))), ...TET_E.map(([a, b]) => [0, 1, 2, 3].map((k) => (k === a || k === b ? 0.5 : 0))), [0.25, 0.25, 0.25, 0.25]];
/** Smallest determinant over the largest one of a tet10. */
function bent(X: ArrayLike<number>, C: ArrayLike<number>, c: number): number {
  let lo = Infinity, hi = 0;
  const J = new Float64Array(9);
  for (const L of LOOK) {
    J.fill(0);
    for (let v = 0; v < 10; v++) {
      const g = (z: number): number => { if (v < 4) return z === v ? 4 * L[v]! - 1 : 0; const [a, b] = TET_E[v - 4]!; return 4 * ((a === z ? L[b]! : 0) + (b === z ? L[a]! : 0)); }, g0 = g(0);
      for (let z = 0; z < 3; z++) { const w = g(z + 1) - g0; for (let d = 0; d < 3; d++) J[3 * z + d]! += w * X[3 * C[10 * c + v]! + d]!; }
    }
    const det = J[0]! * (J[4]! * J[8]! - J[5]! * J[7]!) - J[1]! * (J[3]! * J[8]! - J[5]! * J[6]!) + J[2]! * (J[3]! * J[7]! - J[4]! * J[6]!);
    lo = Math.min(lo, det); hi = Math.max(hi, Math.abs(det));
  }
  return lo / hi;
}
/** Whether a curved side turns a cell over (level maps, which otherwise keep every curve). */
const curlsOver = (X: ArrayLike<number>, C: ArrayLike<number>): boolean => { for (let c = 0; c < C.length / 10; c++) if (!(bent(X, C, c) > 0)) return true; return false; };
/** Cells that a curved side turns over get straight sides (their neighbours share them); null when there are none. */
function straighten(X: number[], C: Int32Array): { cells: number; near: number[] } | null {
  const done = new Set<number>(), nc = C.length / 10;
  let near: number[] = [];
  for (let round = 0; round < 5; round++) {
    let more = false;
    for (let c = 0; c < nc; c++) {
      if (done.has(c) || !(bent(X, C, c) < 0.02)) continue;
      const off = TET_E.map(([a, b], e) => [0, 1, 2].map((d) => X[3 * C[10 * c + 4 + e]! + d]! - 0.5 * (X[3 * C[10 * c + a]! + d]! + X[3 * C[10 * c + b]! + d]!)));
      done.add(c);
      const size = Math.max(...TET_E.map(([a, b]) => Math.hypot(...[0, 1, 2].map((d) => X[3 * C[10 * c + a]! + d]! - X[3 * C[10 * c + b]! + d]!))));
      if (!off.some((o) => Math.hypot(...o) > 1e-9 * size)) continue;
      more = true;
      if (!near.length) near = [0, 1, 2].map((d) => X[3 * C[10 * c]! + d]!);
      TET_E.forEach((_, e) => { for (let d = 0; d < 3; d++) X[3 * C[10 * c + 4 + e]! + d]! -= off[e]![d]!; });
    }
    if (!more) break;
  }
  return near.length ? { cells: done.size, near } : null;
}

const TRI_E = [[0, 1], [1, 2], [2, 0]] as const;

// sample points (barycentric) of the P2 Jacobian check: corners, edge midpoints, centroid
const JPTS: number[][] = [
  [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1],
  ...TET_E.map(([i, j]) => { const L = [0, 0, 0, 0]; L[i] = 0.5; L[j] = 0.5; return L; }), [0.25, 0.25, 0.25, 0.25],
];
/** min over cells of det J / det J(straight) of the P2 map at the corners, edge midpoints and centroid (cheap
 * screen; refine.ts curvedQuality integrates with 125 points per cell, about 50x slower here). */
function p2MinJacobianRatio(N: Float64Array, C: Int32Array): number {
  let min = Infinity;
  const J = new Float64Array(9), dN = new Float64Array(30);
  const det = (A: Float64Array) => A[0]! * (A[4]! * A[8]! - A[5]! * A[7]!) - A[1]! * (A[3]! * A[8]! - A[5]! * A[6]!) + A[2]! * (A[3]! * A[7]! - A[4]! * A[6]!);
  for (let c = 0; c < C.length / 10; c++) {
    const v = (a: number, k: number) => N[3 * C[10 * c + a]! + k]!;
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) J[3 * r + k] = v(k + 1, r) - v(0, r);
    const d0 = det(J);
    for (const L of JPTS) {
      // dN_a / dxi_k, xi_k = L_k (k = 1..3), L_0 = 1 - sum
      for (let k = 0; k < 3; k++) {
        const dL = (i: number) => (i === 0 ? -1 : i === k + 1 ? 1 : 0);
        for (let i = 0; i < 4; i++) dN[3 * i + k] = (4 * L[i]! - 1) * dL(i);
        TET_E.forEach(([i, j], e) => { dN[3 * (4 + e) + k] = 4 * (dL(i) * L[j]! + L[i]! * dL(j)); });
      }
      J.fill(0);
      for (let a = 0; a < 10; a++) for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) J[3 * r + k]! += v(a, r) * dN[3 * a + k]!;
      min = Math.min(min, det(J) / d0);
    }
  }
  return min;
}

/** Quality of a tet4 / tet10 mesh: straight-cell metrics (tetQuality on the corners; volume of the straight cells)
 * and, for tet10, the P2 Jacobian screen. Used for meshStack output and its nested refinements. */
export function stackQuality(m: Mesh): Record<string, number> {
  const p2 = m.cells.type === 'tet10';
  const q = tetQuality(m.nodes, m.cells.conn, p2 ? 10 : 4);
  const out: Record<string, number> = { minShape: q.minShape, meanShape: q.meanShape, nPoor: q.nPoor, nInverted: q.nInverted, volume: q.measure };
  if (q.minDihedralDeg !== undefined) { out.minDihedralDeg = q.minDihedralDeg; out.maxDihedralDeg = q.maxDihedralDeg!; }
  if (p2) out.minJacobianRatioP2 = p2MinJacobianRatio(m.nodes, m.cells.conn);
  return out;
}

/** length with an SI prefix, 3 significant digits (warning text) */
const fmtLen = (x: number) => {
  const [f, u] = x >= 1 ? [1, 'm'] : x >= 1e-3 ? [1e3, 'mm'] : x >= 1e-6 ? [1e6, 'um'] : [1e9, 'nm'];
  return `${Number((x * f).toPrecision(3))} ${u}`;
};
/** z cell height of a layer (as the z planes below: nz, else dz, else the default hz) */
const layerDz = (L: Stack['layers'][number], hz: number, count = false) => (L.z[1] - L.z[0]) / (L.nz ?? (count ? stepsUp(L.z[0], L.z[1], L.dz ?? hz) : subdivideInterval(L.z[0], L.z[1], L.dz ?? hz).length));
/** 2D sketch domain ids of a layer without split suffixes, for a mesh.refine suggestion */
const layerDomains = (L: Stack['layers'][number]) => [...new Set((L.sketch?.entities.domains ?? []).map((d) => d.id.replace(/(#\d+)+$/, '')))];

/**
 * Flat-tet guidance (DevLog-065 D5): per layer, the worst tet (min dihedral at the corner nodes); one warning per layer
 * below FLAT_TET_DEG naming the layer, the worst cell's in-plane edge and height, and the remedy by its shape: wider
 * than tall (a thin layer under coarse in-plane cells), taller than wide (in-plane cells refined below the layer's z
 * cells, also by refinement meant for another layer: the 2D mesh is shared by every layer), or a thin 2D triangle.
 */
/** Model axis of sketch x, sketch y and the stack: a turn without mirroring. */
export const axesOf = (st: Pick<Stack, 'axis'>): readonly [number, number, number] => (st.axis === 'x' ? [1, 2, 0] : st.axis === 'y' ? [2, 0, 1] : [0, 1, 2]);

function flatLayerWarnings(st: Stack, m: Mesh): string[] {
  const npe = m.cells.type === 'tet10' ? 10 : 4, C = m.cells.conn, D = m.cells.domain, X = m.nodes, [ia, ib, ic] = axesOf(st);
  const worst = st.layers.map(() => ({ deg: Infinity, c: -1 }));
  const one = new Int32Array(4), buf = new Float64Array(24);
  for (let c = 0; c < D.length; c++) {
    for (let a = 0; a < 4; a++) one[a] = C[npe * c + a]!;
    const d = tetMinDihedralDeg(X, one, buf);
    const w = worst[st.domInfo[D[c]!]!.layer]!;
    if (d < w.deg) { w.deg = d; w.c = c; }
  }
  const out: string[] = [];
  st.layers.forEach((L, k) => {
    const { deg, c } = worst[k]!;
    if (!(deg < FLAT_TET_DEG)) return;
    // the worst cell's prism: distinct (x, y) of its corners = its 2D triangle; z extent = its z cell height
    const xy: Array<[number, number]> = [];
    let z0 = Infinity, z1 = -Infinity;
    for (let a = 0; a < 4; a++) {
      const v = C[npe * c + a]!, x = X[3 * v + ia]!, y = X[3 * v + ib]!, z = X[3 * v + ic]!;
      z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      if (!xy.some((p) => p[0] === x && p[1] === y)) xy.push([x, y]);
    }
    const dz = z1 - z0;
    let h = 0, minAng = 180;
    for (let i = 0; i < xy.length; i++) {
      const p = xy[i]!, q = xy[(i + 1) % xy.length]!, r = xy[(i + 2) % xy.length]!;
      h = Math.max(h, detmath.hyp2(q[0] - p[0], q[1] - p[1]));
      const ux = q[0] - p[0], uy = q[1] - p[1], vx = r[0] - p[0], vy = r[1] - p[1];
      minAng = Math.min(minAng, Math.abs(detmath.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) * 180 / Math.PI);
    }
    const doms = layerDomains(L);
    const list = doms.slice(0, 4).join(', ') + (doms.length > 4 ? `, ... (${doms.length} domains)` : '');
    const cause = xy.length === 3 && minAng < FLAT_TET_DEG
      ? `its 2D triangle is thin (min angle ${minAng.toFixed(2)} deg: a sliver or near tangency in the sketches). Remedy: simplify the sketch there or add a refinement there`
      : h > dz
        ? `the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: a refinement on the bodies of this layer (${list}) with an element size close to the height of a cell, or a smaller largest element size; all layers share one mesh of the sketches, so thick layers over the refined area need more cells through them to stay well shaped`
        : `the cell is much taller than wide (the elements in the plane are finer than the cells of this layer are high, possibly for another layer: all layers share one mesh of the sketches). Remedy: more cells through this layer, or a coarser mesh in the plane over it`;
    out.push(`flat tetrahedra in layer '${L.id}': min dihedral angle ${deg.toFixed(2)} deg (below ${FLAT_TET_DEG} deg) in a cell ${fmtLen(h)} wide and ${fmtLen(dz)} high; ${cause}`);
  });
  return out;
}

/** The overlay boundaries under the side walls of each periodic condition. Caps need nothing: every plane has the same triangles. */
function periodicWalls(st: Stack, conds: ReadonlyArray<{ id: string; select: string[]; turn?: true }>): Array<{ id: string; select: string[]; turn?: true }> {
  const nL = st.layers.length;
  return conds.map((c) => {
    const want = new Set(selectIndices(st.entities, 'boundaries', c.select));
    return { ...c, select: st.overlay.entities.boundaries.filter((_, b) => st.layers.some((_L, k) => { const b2 = st.bndSrc[b * nL + k]!; return b2 >= 0 && want.has(st.sideIndex[st.sideOff[k]! + b2]!); })).map((b) => b.id) };
  }).filter((c) => c.select.length);
}

/**
 * The 2D mesh with its vertices renumbered so that partners on periodic sides come in the same order: the walls are cut
 * into triangles by vertex number, and so opposite walls get the same diagonals.
 */
function alikeNumbered(m: Mesh, sides: ReadonlyArray<{ id: string; select: string[]; turn?: true }>): Mesh {
  const k = m.cells.type === 'tri6' ? 6 : 3, C = m.cells.conn, F = m.facets.conn, X = m.nodes;
  let N = 0;
  for (let t = 0; t < C.length; t += k) for (let i = 0; i < 3; i++) N = Math.max(N, C[t + i]! + 1);
  const up = Int32Array.from({ length: N }, (_, i) => i), root = (v: number): number => { while (up[v] !== v) v = up[v]!; return v; };
  let tol = 0;
  for (const s of sides) {
    const want = new Set(selectIndices(m.entities, 'boundaries', s.select)), facets: number[] = [];
    m.facets.boundary.forEach((b, f) => { if (want.has(b)) facets.push(f); });
    const p = pairPeriodicNodes(m, facets, `periodic condition '${s.id}'`, undefined, s.turn);
    tol = Math.max(tol, p.sides.tol);
    p.a.forEach((a, i) => { const b = p.b[i]!; if (a >= N || b >= N) return; const x = root(a), y = root(b); if (x !== y) up[Math.max(x, y)] = Math.min(x, y); });
  }
  // by class, and within a class by position, an order that a translation keeps (a turn has two in a class, and only their order against other classes counts)
  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => root(a) - root(b) || (Math.abs(X[2 * a]! - X[2 * b]!) > tol ? X[2 * a]! - X[2 * b]! : X[2 * a + 1]! - X[2 * b + 1]!));
  const to = new Int32Array(N), nodes = X.slice();
  order.forEach((v, i) => { to[v] = i; nodes[2 * i] = X[2 * v]!; nodes[2 * i + 1] = X[2 * v + 1]!; });
  // vertices are the numbers below N, mid nodes come after them
  const map = (c: Int32Array) => c.map((v) => (v < N ? to[v]! : v));
  return { ...m, nodes, cells: { ...m.cells, conn: map(C) }, facets: { ...m.facets, conn: map(F) } };
}

/**
 * Refinements of a body whose mesh is swept from a 2D one: names of the 2D sketch stay as they are; a name that only the
 * body has (a face chosen in the picture) becomes what lies below it in the sketch. `under` gives these 2D names of an
 * entity of the body. A name that neither has is left for the error of the 2D mesher.
 */
export function refineInSketch(sketch: EntityTable, body: EntityTable, refine: MeshOptions2D['refine'], under: (kind: 'domains' | 'boundaries' | 'points', i: number) => string[]): MeshOptions2D['refine'] {
  const KIND = { 'dom:': 'domains', 'bnd:': 'boundaries', 'pnt:': 'points' } as const;
  return refine?.map((r) => {
    const select = r.select.flatMap((id) => {
      const kind = KIND[id.slice(0, 4) as keyof typeof KIND];
      if (!kind || !resolveEntityIds(sketch, kind, [id]).unknown.length) return [id];
      const on = resolveEntityIds(body, kind, [id]);
      return on.unknown.length ? [id] : on.indices.flatMap((i) => under(kind, i));
    });
    return { ...r, select: [...new Set(select)] };
  });
}

/** What of the overlay lies below an entity of a stack: the curves of a wall, the areas of a cap or a layer, a point. */
function belowInOverlay(st: Stack): (kind: 'domains' | 'boundaries' | 'points', i: number) => string[] {
  const nL = st.layers.length, E = st.overlay.entities;
  const areas = (on: (f: number) => boolean) => E.domains.filter((_, f) => on(f)).map((d) => d.id);
  return (kind, i) => {
    if (kind === 'domains') return areas((f) => st.layers.some((_, k) => st.dom3[f * nL + k] === i));
    if (kind === 'points') { const v = st.pointAt[i]!.v; return (E.points ?? []).filter((_, p) => st.overlay.pointVertex[p] === v).map((p) => p.id); }
    const b = st.bndInfo[i]!;
    if (b.kind === 'side') return E.boundaries.filter((_, c) => { const b2 = st.bndSrc[c * nL + b.layer]!; return b2 >= 0 && st.sideIndex[st.sideOff[b.layer]! + b2] === i; }).map((c) => c.id);
    return areas((f) => (b.plane > 0 ? st.dom3[f * nL + b.plane - 1]! : -1) === b.below && (b.plane < nL ? st.dom3[f * nL + b.plane]! : -1) === b.above);
  };
}

export function meshStack(st: Stack, o: StackMeshOptions = {}): Mesh {
  const t0 = performance.now();
  const order = o.order ?? 1;
  const ov = st.overlay;
  const hz = o.dz ?? o.mesh2d?.hmax ?? detmath.hyp2(ov.bbox[2] - ov.bbox[0], ov.bbox[3] - ov.bbox[1]) / 20;
  const opt2: MeshOptions2D = { ...o.mesh2d, order };
  if (opt2.refine) opt2.refine = refineInSketch(ov.entities, st.entities, opt2.refine, belowInOverlay(st))!;
  if (o.maxLayerAspect !== undefined) {
    if (!(o.maxLayerAspect > 0) || !Number.isFinite(o.maxLayerAspect)) throw new Error(`mesh: stack ${st.id}: maxLayerAspect must be a finite number > 0`);
    const hmax = o.mesh2d?.hmax ?? detmath.hyp2(ov.bbox[2] - ov.bbox[0], ov.bbox[3] - ov.bbox[1]) / 20;
    const extra = st.layers.flatMap((L) => {
      if (!L.sketch) return [];
      const h = o.maxLayerAspect! * layerDz(L, hz, opt2.count);
      // the overlay faces of this layer: overlay domains carry `dom:<layer>/<sketch domain>` as id or ancestor
      return h < hmax ? [{ select: L.sketch.entities.domains.map((d) => `dom:${L.id}/${d.id.replace(/^dom:/, '')}`), h }] : [];
    });
    if (extra.length) opt2.refine = [...(opt2.refine ?? []), ...extra];
  }
  // sides that a turn maps onto each other are paired about an axis along z (periodic.ts); sides that repeat along a line in any direction
  if (st.axis && o.periodic?.some((p) => p.turn)) throw new Error(`mesh: stack ${st.id}: sides that repeat around an axis (m) need the stack along z, and it stands along ${st.axis}; stack along z, or give k for sides that repeat along a line`);
  if (opt2.count) {
    const flat = counted(() => mesh2d(ov, opt2)), n = flat.areas!, nL = st.layers.length;
    throw new MeshCount(3 * st.layers.reduce((a, L, k) => a + (L.nz ?? stepsUp(L.z[0], L.z[1], L.dz ?? hz)) * n.reduce((b, x, f) => b + (st.dom3[f * nL + k]! >= 0 ? x : 0), 0), 0), null, flat.over);
  }
  const sides = periodicWalls(st, o.periodic ?? []);
  const m2 = sides.length ? alikeNumbered(mesh2d(ov, { ...opt2, periodic: sides }), sides) : mesh2d(ov, opt2);
  const t2d = performance.now();
  const nL = st.layers.length;
  const npe2 = order === 2 ? 6 : 3;
  const T = m2.cells.conn, TD = m2.cells.domain, nT = TD.length;
  let N = 0;
  for (let t = 0; t < nT; t++) for (let i = 0; i < 3; i++) N = Math.max(N, T[npe2 * t + i]! + 1);
  const X2 = m2.nodes;
  // counter-clockwise corner triples
  const tri = new Int32Array(3 * nT);
  for (let t = 0; t < nT; t++) {
    const a = T[npe2 * t]!, b = T[npe2 * t + 1]!, c = T[npe2 * t + 2]!;
    const ar = (X2[2 * b]! - X2[2 * a]!) * (X2[2 * c + 1]! - X2[2 * a + 1]!) - (X2[2 * c]! - X2[2 * a]!) * (X2[2 * b + 1]! - X2[2 * a + 1]!);
    tri.set(ar >= 0 ? [a, b, c] : [a, c, b], 3 * t);
  }
  // the nodes of a level map are moved after meshing (levelmap.ts)
  const warp = st.maps?.length ? new Warp(st, st.maps) : null;
  const cellsUp = (L: Stack['layers'][number]): number[] => subdivideInterval(L.z[0], L.z[1], L.nz ? (L.z[1] - L.z[0]) / L.nz : (L.dz ?? hz));
  // z planes
  const zs: number[] = [st.layers[0]!.z[0]];
  const layerStart: number[] = [], finer: string[] = [];
  st.layers.forEach((L, k) => {
    layerStart.push(zs.length - 1);
    const up = cellsUp(L), f = warp ? warp.cutsNeeded(k, up, N, X2, tri, (t) => st.dom3[TD[t]! * nL + k]! >= 0) : 1;
    if (f > 1) finer.push(`stack ${st.id}: layer '${L.id}' changes its width so much under the level map of ${warp!.names(k)} that cells of its full height would turn inside out; it has ${f * up.length} cells along its height instead of ${up.length}`);
    zs.push(...cut(L.z[0], up, f));
  });
  layerStart.push(zs.length - 1);
  const nP = zs.length;
  // leaning walls: movement of the 2D nodes at every z plane, linear between the planes of a layer
  const moved = st.lean ? leanShifts(st, m2, N) : null;
  const shift: Array<Float64Array | null> | null = moved && zs.map((z, p) => {
    let k = 0;
    while (k < nL - 1 && layerStart[k + 1]! <= p) k++;
    const a = moved[k]!, b = moved[k + 1]!, L = st.layers[k]!, t = p === layerStart[k] ? 0 : p === layerStart[k + 1] ? 1 : (z - L.z[0]) / (L.z[1] - L.z[0]);
    if (t === 0 || t === 1) return t ? b : a;
    return a || b ? X2.map((_, i) => (1 - t) * (a ? a[i]! : 0) + t * (b ? b[i]! : 0)) : null;
  });
  if (warp && moved) throw new Error(`mesh: stack ${st.id}: level maps and sloped walls cannot be combined`);
  if (warp && o.periodic?.length) throw new Error(`mesh: stack ${st.id}: a level map (extrude map) and periodic sides cannot be combined`);
  warp?.checkKinks(X2, tri, (t, k) => st.dom3[TD[t]! * nL + k]! >= 0);
  const layerOf = (p: number): number => { let k = nL - 1; while (k > 0 && layerStart[k]! > p) k--; return k; };
  const gx = (g: number) => X2[2 * (g % N)]! + (shift?.[Math.floor(g / N)]?.[2 * (g % N)] ?? 0), gy = (g: number) => X2[2 * (g % N) + 1]! + (shift?.[Math.floor(g / N)]?.[2 * (g % N) + 1] ?? 0), gz = (g: number) => zs[Math.floor(g / N)]!;
  const vol = (a: number, b: number, c: number, d: number) => {
    const ux = gx(b) - gx(a), uy = gy(b) - gy(a), uz = gz(b) - gz(a);
    const vx = gx(c) - gx(a), vy = gy(c) - gy(a), vz = gz(c) - gz(a);
    const wx = gx(d) - gx(a), wy = gy(d) - gy(a), wz = gz(d) - gz(a);
    return ux * (vy * wz - vz * wy) - uy * (vx * wz - vz * wx) + uz * (vx * wy - vy * wx);
  };
  // a prism that turns over: the walls have moved through each other
  if (shift) for (let k = 0; k < nL; k++) for (let t = 0; t < nT; t++) {
    if (st.dom3[TD[t]! * nL + k]! < 0) continue;
    const [a, b, c] = [tri[3 * t]!, tri[3 * t + 1]!, tri[3 * t + 2]!], at = (p: number) => { const o = N * p; return (gx(b + o) - gx(a + o)) * (gy(c + o) - gy(a + o)) - (gx(c + o) - gx(a + o)) * (gy(b + o) - gy(a + o)); };
    const whole = (X2[2 * b]! - X2[2 * a]!) * (X2[2 * c + 1]! - X2[2 * a + 1]!) - (X2[2 * c]! - X2[2 * a]!) * (X2[2 * b + 1]! - X2[2 * a + 1]!);
    for (let p = layerStart[k]!; p <= layerStart[k + 1]!; p++) if (!(at(p) > 1e-3 * whole)) throw new Error(`mesh: stack ${st.id}: the leaning walls of layer '${st.layers[k]!.id}' or of a layer beside it cross each other or another wall near (${Number(gx(a + N * p).toPrecision(4))}, ${Number(gy(a + N * p).toPrecision(4))}, ${Number(zs[p]!.toPrecision(4))}) m; use a smaller angle, a thinner layer or more room between the walls`);
  }
  // cells (global ids before compaction)
  const used = new Uint8Array(N * nP);
  const conn: number[] = [], dom: number[] = [];
  const G = new Int32Array(6);
  for (let k = 0; k < nL; k++)
    for (let t = 0; t < nT; t++) {
      const d3 = st.dom3[TD[t]! * nL + k]!;
      if (d3 < 0) continue;
      for (let p = layerStart[k]!; p < layerStart[k + 1]!; p++) {
        for (let i = 0; i < 3; i++) { G[i] = tri[3 * t + i]! + N * p; G[i + 3] = tri[3 * t + i]! + N * (p + 1); }
        for (let i = 0; i < 6; i++) used[G[i]!] = 1;
        splitPrism(G, (a, b, c, d) => {
          if (vol(a, b, c, d) < 0) conn.push(a, c, b, d); else conn.push(a, b, c, d);
          dom.push(d3);
        });
      }
    }
  // facets: caps, plane by plane
  const fconn: number[] = [], fb: number[] = [];
  for (let j = 0; j <= nL; j++) {
    const p = layerStart[j]!;
    for (let t = 0; t < nT; t++) {
      const f = TD[t]!;
      const b = j > 0 ? st.dom3[f * nL + j - 1]! : -1, a = j < nL ? st.dom3[f * nL + j]! : -1;
      if (b < 0 && a < 0) continue;
      const ci = st.capIndex.get(capKey(j, b, a));
      if (ci === undefined) throw new Error(`mesh: stack ${st.id}: no cap entity on plane ${j} for domains ${b} / ${a}`);
      const A = tri[3 * t]! + N * p, B = tri[3 * t + 1]! + N * p, C = tri[3 * t + 2]! + N * p;
      if (b >= 0) fconn.push(A, B, C); else fconn.push(A, C, B);
      fb.push(ci);
    }
  }
  // walls from the 2D boundary segments; the domain left / right of a segment from the CCW triangle holding it
  const dirTri = new Map<number, number>();
  for (let t = 0; t < nT; t++) for (const [i, j] of TRI_E) dirTri.set(tri[3 * t + i]! * N + tri[3 * t + j]!, t);
  const fnpe2 = order === 2 ? 3 : 2;
  const FS = m2.facets.conn, FB = m2.facets.boundary;
  const sideCurves = new Map<number, Array<{ curve: Curve; /** leaning: way outwards per height, from z0 */ grow?: number; z0?: number; /** outline in proportion, and the layer's planes */ scale?: WallScale; z?: [number, number] }>>();
  const tmp: number[] = [];
  for (let s = 0; s < FB.length; s++) {
    const a = FS[fnpe2 * s]!, b = FS[fnpe2 * s + 1]!, bo = FB[s]!;
    const tl = dirTri.get(a * N + b), tr = dirTri.get(b * N + a);
    const fl = tl === undefined ? -1 : TD[tl]!, fr = tr === undefined ? -1 : TD[tr]!;
    for (let k = 0; k < nL; k++) {
      const Dl = fl >= 0 ? st.dom3[fl * nL + k]! : -1, Dr = fr >= 0 ? st.dom3[fr * nL + k]! : -1;
      if (Dl === Dr) continue;
      const b2 = st.bndSrc[bo * nL + k]!;
      const si = b2 >= 0 ? st.sideIndex[st.sideOff[k]! + b2]! : -1;
      if (si < 0) throw new Error(`mesh: stack ${st.id}: wall between domains ${Dl} / ${Dr} in layer ${st.layers[k]!.id} has no sketch boundary (overlay ${ov.entities.boundaries[bo]!.id})`);
      if (!sideCurves.has(si)) sideCurves.set(si, []);
      const outOfLeft = Dr < 0 || (Dl >= 0 && Dl < Dr);
      for (let p = layerStart[k]!; p < layerStart[k + 1]!; p++) {
        const q = outOfLeft ? [a + N * p, b + N * p, b + N * (p + 1), a + N * (p + 1)] : [a + N * p, a + N * (p + 1), b + N * (p + 1), b + N * p];
        tmp.length = 0;
        splitQuad(q, tmp);
        fconn.push(...tmp);
        fb.push(si, si);
      }
    }
  }
  // exact curves of the curved walls (projector)
  for (const [i, e] of ov.edges.entries()) {
    if (e.curve.kind === 'line') continue;
    for (let k = 0; k < nL; k++) {
      const b2 = st.bndSrc[e.boundary * nL + k]!;
      const si = b2 >= 0 ? st.sideIndex[st.sideOff[k]! + b2]! : -1;
      const t = st.lean?.[i * nL + k] ?? 0, L = st.layers[k]!, c = e.curve;
      if (si >= 0 && sideCurves.has(si)) sideCurves.get(si)!.push(st.scaled && st.scaled[i * nL + k]! >= 0 ? { curve: c, scale: st.scales![st.scaled[i * nL + k]!]!, z: L.z } : t ? { curve: c, grow: (c.a1 > c.a0 ? -t : t) * (L.drawn === 'bottom' ? 1 : -1), z0: L.drawn === 'bottom' ? L.z[0] : L.z[1] } : { curve: c });
    }
  }
  // compaction (monotone: keeps the min-index diagonals) and P2 mid nodes
  const map = new Int32Array(N * nP).fill(-1);
  let nv = 0;
  for (let g = 0; g < used.length; g++) if (used[g]) map[g] = nv++;
  const coords: number[] = new Array(3 * nv);
  for (let g = 0; g < used.length; g++) if (map[g]! >= 0) { const i = map[g]!; coords[3 * i] = gx(g); coords[3 * i + 1] = gy(g); coords[3 * i + 2] = gz(g); }
  if (warp) {
    for (let g = 0; g < used.length; g++) if (map[g]! >= 0) warp.at(gx(g), gy(g), gz(g), layerOf(Math.floor(g / N))).forEach((v, d) => { coords[3 * map[g]! + d] = v; });
    for (let c = 0; c < dom.length; c++) {
      const v = [0, 1, 2, 3].map((i) => 3 * map[conn[4 * c + i]!]!), e = (i: number, d: number) => coords[v[i]! + d]! - coords[v[0]! + d]!;
      const V = e(1, 0) * (e(2, 1) * e(3, 2) - e(2, 2) * e(3, 1)) - e(1, 1) * (e(2, 0) * e(3, 2) - e(2, 2) * e(3, 0)) + e(1, 2) * (e(2, 0) * e(3, 1) - e(2, 1) * e(3, 0));
      if (!(V > 0)) warp.fail(st.domInfo[dom[c]!]!.layer, [0, 1, 2].map((d) => v.reduce((s, i) => s + coords[i + d]! / 4, 0)));
    }
  }
  let C: Int32Array, FC: Int32Array;
  if (order === 1) {
    C = Int32Array.from(conn, (g) => map[g]!);
    FC = Int32Array.from(fconn, (g) => map[g]!);
  } else {
    const mid2 = new Map<number, number>();
    for (let t = 0; t < nT; t++) for (let e = 0; e < 3; e++) {
      const a = T[6 * t + TRI_E[e]![0]]!, b = T[6 * t + TRI_E[e]![1]]!;
      mid2.set(a < b ? a * N + b : b * N + a, T[6 * t + 3 + e]!);
    }
    const mids = new Map<string, number>();
    const off = (v: number, p: number, i: 0 | 1) => shift?.[p]?.[2 * v + i] ?? 0;
    const mid = (u: number, w: number) => {
      const key = u < w ? `${u},${w}` : `${w},${u}`;
      let id = mids.get(key);
      if (id !== undefined) return id;
      const v1 = u % N, v2 = w % N;
      let x: number, y: number;
      if (v1 === v2) { x = X2[2 * v1]!; y = X2[2 * v1 + 1]!; }
      else {
        const m = mid2.get(v1 < v2 ? v1 * N + v2 : v2 * N + v1);
        if (m === undefined) throw new Error('mesh: stack P2 lift: 3D edge without a 2D edge');
        x = X2[2 * m]!; y = X2[2 * m + 1]!;
        const pu = Math.floor(u / N), pw = Math.floor(w / N);
        if (shift && (shift[pu] || shift[pw])) {
          // a straight side stays straight; a side on a circle takes the mean of its places at the two planes
          const sx = 0.5 * (X2[2 * v1]! + X2[2 * v2]!), sy = 0.5 * (X2[2 * v1 + 1]! + X2[2 * v2 + 1]!), len = detmath.hyp2(X2[2 * v1]! - X2[2 * v2]!, X2[2 * v1 + 1]! - X2[2 * v2 + 1]!);
          if (detmath.hyp2(x - sx, y - sy) > 1e-9 * len) { x += 0.5 * (off(m, pu, 0) + off(m, pw, 0)); y += 0.5 * (off(m, pu, 1) + off(m, pw, 1)); }
          else { x = 0.5 * (gx(u) + gx(w)); y = 0.5 * (gy(u) + gy(w)); }
        }
      }
      if (v1 === v2 && shift) { x = 0.5 * (gx(u) + gx(w)); y = 0.5 * (gy(u) + gy(w)); }
      id = coords.length / 3;
      const z = 0.5 * (gz(u) + gz(w));
      if (!warp) coords.push(x, y, z);
      else {
        // straight edges stay straight, the bulge of a curved one moves along
        const ax = 0.5 * (gx(u) + gx(w)), ay = 0.5 * (gy(u) + gy(w)), k = layerOf(Math.min(Math.floor(u / N), Math.floor(w / N))), P = warp.at(x, y, z, k), A = warp.at(ax, ay, z, k);
        for (let d = 0; d < 3; d++) coords.push(0.5 * (coords[3 * map[u]! + d]! + coords[3 * map[w]! + d]!) + (x === ax && y === ay ? 0 : P[d]! - A[d]!));
      }
      mids.set(key, id);
      return id;
    };
    const nc = conn.length / 4;
    C = new Int32Array(10 * nc);
    for (let c = 0; c < nc; c++) {
      const v = [conn[4 * c]!, conn[4 * c + 1]!, conn[4 * c + 2]!, conn[4 * c + 3]!];
      for (let i = 0; i < 4; i++) C[10 * c + i] = map[v[i]!]!;
      TET_E.forEach(([i, j], e) => { C[10 * c + 4 + e] = mid(v[i]!, v[j]!); });
    }
    const nf = fconn.length / 3;
    FC = new Int32Array(6 * nf);
    for (let f = 0; f < nf; f++) {
      const v = [fconn[3 * f]!, fconn[3 * f + 1]!, fconn[3 * f + 2]!];
      for (let i = 0; i < 3; i++) FC[6 * f + i] = map[v[i]!]!;
      TRI_E.forEach(([i, j], e) => {
        const key = v[i]! < v[j]! ? `${v[i]},${v[j]}` : `${v[j]},${v[i]}`;
        const id = mids.get(key);
        if (id === undefined) throw new Error('mesh: stack facet edge is not a cell edge');
        FC[6 * f + 3 + e] = id;
      });
    }
  }
  const straight = order === 2 && (shift || (warp && curlsOver(coords, C))) ? straighten(coords, C) : null;
  if (st.bend) {
    if (o.periodic?.length) throw new Error(`mesh: stack ${st.id}: a bent stack (extrude bend) and periodic sides cannot be combined`);
    bendNodes({ id: st.id, bend: st.bend }, coords);
    if (order === 2 && curlsOver(coords, C)) throw new Error(`mesh: stack ${st.id}: bend: cells are too long for a radius of ${Number((Math.abs(st.bend.radius) * 1e3).toPrecision(6))} mm and turn over; use a smaller mesh size`);
  }
  // a stack along x or y: the finished body is turned, which moves no cell against another
  const nodes = Float64Array.from(coords), ax = axesOf(st);
  if (st.axis) for (let i = 0; i < coords.length; i++) nodes[i - (i % 3) + ax[i % 3]!] = coords[i]!;
  const D = Int32Array.from(dom), FBo = Int32Array.from(fb);
  const mesh: Mesh = {
    dim: 3, nodes, cells: { type: order === 2 ? 'tet10' : 'tet4', conn: C, domain: D },
    facets: { type: order === 2 ? 'tri6' : 'tri3', conn: FC, boundary: FBo }, entities: st.entities, hash: meshHash(nodes, C),
  };
  // 3D tag hash: domain and boundary ids (stack point ids derive from the sketch and layer ids; DevLog-065 D4)
  mesh.tagHash = tagHash(D, FC, FBo, [...st.entities.domains, ...st.entities.boundaries].map((e) => e.id));
  if (st.entities.points) {
    // point entity -> node: overlay vertex (PSLG vertices keep their coordinates in mesh2d) on the point's plane
    const pos = new Map<string, number>();
    for (let v = 0; v < N; v++) pos.set(`${X2[2 * v]},${X2[2 * v + 1]}`, v);
    const OV = ov.vertices;
    mesh.pointNode = Int32Array.from(st.pointAt, ({ plane, v }) => {
      const v2 = pos.get(`${OV[2 * v]},${OV[2 * v + 1]}`);
      return v2 === undefined ? -1 : map[v2 + N * layerStart[plane]!]!;
    });
  }
  if (st.axis) mesh.stackAxis = ax[2] as 0 | 1;
  if (st.bend) mesh.bent = true;
  mesh.quality = stackQuality(mesh);
  const md = mesh.quality.minDihedralDeg;
  const flat = md !== undefined && md < FLAT_TET_DEG ? flatLayerWarnings(st, mesh) : [];
  if (straight) st.warnings.push(`stack ${st.id}: ${straight.cells} cells beside a round wall that leans were turned over by its curve, the first near (${straight.near.map((x) => Number(x.toPrecision(4))).join(', ')}) m; their sides are straight now, so the wall is flat there. Use smaller cells along that wall to follow it`);
  const warnings = [...new Set([...st.warnings, ...finer, ...(m2.warnings ?? []), ...flat])];
  if (warnings.length) mesh.warnings = warnings;
  mesh.stats = {
    nodes: nodes.length / 3, cells: dom.length, facets: fb.length, tris2d: nT, planes: nP, layers: nL,
    mesh2d_ms: t2d - t0, total_ms: performance.now() - t0,
  };
  // projector for nested refinement: nodes on a curved wall onto its exact 2D curve (z kept)
  const pq: [number, number] = [0, 0];
  if (!warp && !st.bend) projectors.set(mesh, (b, p) => {
    const cs = sideCurves.get(b);
    if (!cs?.length) return;
    pq[0] = p[ax[0]]!; pq[1] = p[ax[1]]!;
    let best = Infinity, bx = pq[0], by = pq[1];
    for (const { curve, grow, z0, scale, z } of cs) {
      if (scale) {
        // back to the drawn outline, onto it, and out again
        const u = (p[ax[2]]! - z![0]) / (z![1] - z![0]), f = [0, 1].map((d) => (1 - u) * scale.at[0][d as 0 | 1] + u * scale.at[1][d as 0 | 1]) as [number, number], c = scale.center, back: [number, number] = [c[0] + (pq[0] - c[0]) / f[0], c[1] + (pq[1] - c[1]) / f[1]];
        for (const g of [0, 0.25, 0.5, 0.75, 1]) {
          const q = point(curve, project(curve, back, g)), x = c[0] + f[0] * (q[0] - c[0]), y = c[1] + f[1] * (q[1] - c[1]), d = detmath.hyp2(x - pq[0], y - pq[1]);
          if (d < best) { best = d; bx = x; by = y; }
        }
        continue;
      }
      const cv: Curve = grow && curve.kind === 'arc' ? { ...curve, r: curve.r + grow * (p[ax[2]]! - z0!) } : curve;
      for (const g of [0, 0.25, 0.5, 0.75, 1]) {
        const q = point(cv, project(cv, pq, g));
        if (grow && cv.kind === 'earc') { const n = ellipseNormal(cv, q[0], q[1]), w = grow * (p[ax[2]]! - z0!); q[0] += w * n[0]; q[1] += w * n[1]; }
        const d = detmath.hyp2(q[0] - pq[0], q[1] - pq[1]);
        if (d < best) { best = d; bx = q[0]; by = q[1]; }
      }
    }
    p[ax[0]] = bx; p[ax[1]] = by;
  });
  return mesh;
}
