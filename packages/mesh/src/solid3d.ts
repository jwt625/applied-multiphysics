// SPDX-License-Identifier: GPL-3.0-or-later
// 3D meshes swept from a 2D mesh: layered extrusion along z (prism6 or tet4 by the min-index split, layered.mjs) and
// revolution about the z axis (x = r; tet4, axis nodes merged, degenerate tets dropped). Facet tags follow the 3D
// entity tables of @amp/geom (extrudeLayered / revolve). Facet orientation: normal pointing out of the domain on the
// left of the 2D boundary segment (extrude sides, revolve sides), +z on interfaces and tops, -z on bottoms.

import { type Geometry2D, type Layer, type Mesh, buildGeometry2D, extrudeLayered, revolve, detmath, point, project } from '@amp/geom';
import { mesh2d, type MeshOptions2D } from './mesh2d.ts';
import { subdivideInterval, splitPrism, splitQuad } from './layered.mjs';
import { meshHash, tagHash } from './sha256.ts';
import { tetQuality, solidQuality } from './quality.ts';
import { refineInSketch, stackQuality } from './stack.ts';
import { counted, MeshCount, stepsUp } from './count.ts';
import { toP2, cylinderProjector, type Projector } from './refine.ts';
import { FRESH } from '@amp/spec/fresh';

export interface LayerMesh extends Layer {
  /** cell size along z in this layer (m); default options.dz */
  dz?: number;
  /** z grading: first cell size at both layer ends (m) and growth ratio (APA zPlanes) */
  dzMin?: number;
  growth?: number;
}
export interface ExtrudeOptions { mesh2d?: MeshOptions2D; dz?: number; cell?: 'tet4' | 'prism6' }

function tetVol(N: Float64Array, a: number, b: number, c: number, d: number) {
  const ux = N[3 * b]! - N[3 * a]!, uy = N[3 * b + 1]! - N[3 * a + 1]!, uz = N[3 * b + 2]! - N[3 * a + 2]!;
  const vx = N[3 * c]! - N[3 * a]!, vy = N[3 * c + 1]! - N[3 * a + 1]!, vz = N[3 * c + 2]! - N[3 * a + 2]!;
  const wx = N[3 * d]! - N[3 * a]!, wy = N[3 * d + 1]! - N[3 * a + 1]!, wz = N[3 * d + 2]! - N[3 * a + 2]!;
  return (ux * (vy * wz - vz * wy) - uy * (vx * wz - vz * wx) + uz * (vx * wy - vy * wx)) / 6;
}

/** Compact used nodes (monotone renumbering keeps the min-index diagonals) and build the C2 mesh. */
function finish(
  N: Float64Array, used: Uint8Array, cellType: 'tet4' | 'prism6', conn: number[], dom: number[],
  fType: 'tri3', fconn: number[], fb: number[], f2: { conn: number[]; boundary: number[] } | null, ent: Mesh['entities'],
): Mesh {
  const map = new Int32Array(used.length).fill(-1);
  let nn = 0;
  for (let i = 0; i < used.length; i++) if (used[i]) map[i] = nn++;
  const nodes = new Float64Array(3 * nn);
  for (let i = 0; i < used.length; i++) if (map[i]! >= 0) nodes.set(N.subarray(3 * i, 3 * i + 3), 3 * map[i]!);
  const C = Int32Array.from(conn, (v) => map[v]!), D = Int32Array.from(dom);
  const FC = Int32Array.from(fconn, (v) => map[v]!), FB = Int32Array.from(fb);
  const mesh: Mesh = {
    dim: 3, nodes, cells: { type: cellType, conn: C, domain: D }, facets: { type: fType, conn: FC, boundary: FB },
    entities: ent, hash: meshHash(nodes, C),
  };
  if (f2) mesh.facets2 = { type: 'quad4', conn: Int32Array.from(f2.conn, (v) => map[v]!), boundary: Int32Array.from(f2.boundary) };
  mesh.tagHash = tagHash(D, FC, FB, [...ent.domains, ...ent.boundaries].map((e) => e.id));
  const q = cellType === 'tet4' ? tetQuality(nodes, C) : solidQuality(nodes, C, 'prism6');
  mesh.quality = { ...FRESH, minShape: q.minShape, meanShape: q.meanShape, nPoor: q.nPoor, nInverted: q.nInverted, volume: q.measure };
  if (q.minDihedralDeg !== undefined) { mesh.quality.minDihedralDeg = q.minDihedralDeg; mesh.quality.maxDihedralDeg = q.maxDihedralDeg!; }
  return mesh;
}

export function meshExtruded(g: Geometry2D, layers: LayerMesh[], o: ExtrudeOptions = {}): Mesh {
  const t0 = performance.now();
  const E = extrudeLayered(g, layers);
  if (o.mesh2d?.count) { const flat = counted(() => mesh2d(g, o.mesh2d)); throw new MeshCount((o.cell === 'prism6' ? 1 : 3) * flat.cells * layers.reduce((a, L) => a + stepsUp(L.z[0], L.z[1], L.dz ?? o.dz ?? o.mesh2d!.hmax!), 0), null, flat.over); }
  const m2 = mesh2d(g, { ...o.mesh2d, order: 1 });
  const t2d = performance.now();
  const cell = o.cell ?? 'tet4';
  const nD = g.entities.domains.length, nL = layers.length;
  const dzDef = o.dz ?? o.mesh2d?.hmax ?? detmath.hyp2(g.bbox[2] - g.bbox[0], g.bbox[3] - g.bbox[1]) / 20;
  const zs: number[] = [layers[0]!.z[0]];
  const layerStart: number[] = [];
  for (const L of layers) {
    layerStart.push(zs.length - 1);
    zs.push(...subdivideInterval(L.z[0], L.z[1], L.dz ?? dzDef, L.dzMin ?? 0, L.growth ?? 1.5));
  }
  layerStart.push(zs.length - 1);
  const nV2 = m2.nodes.length / 2, nP = zs.length;
  const N = new Float64Array(3 * nV2 * nP);
  for (let p = 0; p < nP; p++)
    for (let v = 0; v < nV2; v++) N.set([m2.nodes[2 * v]!, m2.nodes[2 * v + 1]!, zs[p]!], 3 * (v + nV2 * p));
  const used = new Uint8Array(nV2 * nP);
  const conn: number[] = [], dom: number[] = [];
  const T = m2.cells.conn, TD = m2.cells.domain, nT = TD.length;
  const G = new Int32Array(6);
  for (let k = 0; k < nL; k++)
    for (let t = 0; t < nT; t++) {
      const d3 = E.domainIndex[TD[t]! * nL + k]!;
      if (d3 < 0) continue;
      for (let p = layerStart[k]!; p < layerStart[k + 1]!; p++) {
        for (let i = 0; i < 3; i++) { G[i] = T[3 * t + i]! + nV2 * p; G[i + 3] = T[3 * t + i]! + nV2 * (p + 1); }
        for (let i = 0; i < 6; i++) used[G[i]!] = 1;
        if (cell === 'prism6') { conn.push(...G); dom.push(d3); continue; }
        splitPrism(G, (a, b, c, d) => {
          if (tetVol(N, a, b, c, d) < 0) conn.push(a, c, b, d); else conn.push(a, b, c, d);
          dom.push(d3);
        });
      }
    }
  const fconn: number[] = [], fb: number[] = [];
  const f2 = cell === 'prism6' ? { conn: [] as number[], boundary: [] as number[] } : null;
  // caps on layer-boundary planes
  for (let j = 0; j <= nL; j++) {
    const p = layerStart[j]!;
    for (let t = 0; t < nT; t++) {
      const d = TD[t]!;
      const ci = E.capIndex[j * nD + d]!;
      if (ci < 0) continue;
      const below = j > 0 && E.domainIndex[d * nL + j - 1]! >= 0;
      const a = T[3 * t]! + nV2 * p, b = T[3 * t + 1]! + nV2 * p, c = T[3 * t + 2]! + nV2 * p;
      if (below) fconn.push(a, b, c); else fconn.push(a, c, b);
      fb.push(ci);
    }
  }
  // sides from the 2D boundary segments
  const FS = m2.facets.conn, FBd = m2.facets.boundary;
  const tmp: number[] = [];
  for (let s = 0; s < FBd.length; s++) {
    const b2 = FBd[s]!, a = FS[2 * s]!, b = FS[2 * s + 1]!;
    for (let k = 0; k < nL; k++) {
      const si = E.sideIndex[b2 * nL + k]!;
      if (si < 0) continue;
      for (let p = layerStart[k]!; p < layerStart[k + 1]!; p++) {
        const q = [a + nV2 * p, b + nV2 * p, b + nV2 * (p + 1), a + nV2 * (p + 1)];
        if (f2) { f2.conn.push(...q); f2.boundary.push(si); continue; }
        tmp.length = 0;
        splitQuad(q, tmp);
        fconn.push(...tmp);
        fb.push(si, si);
      }
    }
  }
  const mesh = finish(N, used, cell, conn, dom, 'tri3', fconn, fb, f2, E.entities);
  mesh.stats = {
    nodes: mesh.nodes.length / 3, cells: dom.length, facets: fb.length + (f2 ? f2.boundary.length : 0), tris2d: nT, planes: nP,
    mesh2d_ms: t2d - t0, total_ms: performance.now() - t0,
  };
  return mesh;
}

export interface RevolveOptions { id: string; angle?: number; sectors: number; mesh2d?: MeshOptions2D; /** 2: tet10 with mid nodes at the middle angle on the revolved 2D mid nodes, so every wall is curved */ order?: 1 | 2 }

const revolved = new WeakMap<Mesh, Projector>();
/** Projector of a meshRevolved mesh: new nodes on revolved curves onto the exact 2D curve at their own angle. */
export const revolveProjector = (m: Mesh): Projector | undefined => revolved.get(m);

export function meshRevolved(g: Geometry2D, o: RevolveOptions): Mesh {
  const t0 = performance.now();
  const angle = o.angle ?? 2 * Math.PI;
  const R = revolve(g, o.id, angle);
  const full = Math.abs(angle - 2 * Math.PI) <= 1e-12;
  const order = o.order ?? 1, k2 = order === 2 ? 6 : 3, f2 = order === 2 ? 3 : 2;
  const opt2 = { ...o.mesh2d, order };
  // a face chosen on the turned body: its curve, or for the two ends the area
  if (opt2.refine) opt2.refine = refineInSketch(g.entities, R.entities, opt2.refine, (kind, i) => {
    const b = kind === 'boundaries' ? R.sideIndex.indexOf(i) : -1;
    if (b >= 0) return [g.entities.boundaries[b]!.id];
    const d = kind === 'domains' ? R.domainIndex.indexOf(i) : Math.max(R.startIndex.indexOf(i), R.endIndex.indexOf(i));
    return d >= 0 ? [g.entities.domains[d]!.id] : [];
  })!;
  if (opt2.count) { const flat = counted(() => mesh2d(g, opt2)); throw new MeshCount(3 * o.sectors * flat.cells, null, flat.over); }
  const m2 = mesh2d(g, opt2);
  const t2d = performance.now();
  const nS = o.sectors;
  if (!(Number.isInteger(nS) && nS >= 3)) throw new Error('mesh: revolve needs >= 3 sectors');
  let nV2 = m2.nodes.length / 2;
  if (order === 2) { nV2 = 0; for (let t = 0; t < m2.cells.domain.length; t++) for (let i = 0; i < 3; i++) nV2 = Math.max(nV2, m2.cells.conn[6 * t + i]! + 1); }
  const nPl = full ? nS : nS + 1;
  const tol = 1e-12 * Math.max(g.bbox[2] - g.bbox[0], g.bbox[3] - g.bbox[1]);
  const onAxis = new Uint8Array(nV2);
  for (let v = 0; v < nV2; v++) if (Math.abs(m2.nodes[2 * v]!) <= tol) onAxis[v] = 1;
  const id = (v: number, s: number) => (onAxis[v] ? v : v + nV2 * (full ? s % nS : s));
  const N = new Float64Array(3 * nV2 * nPl);
  for (let s = 0; s < nPl; s++) {
    const [sn, c] = detmath.sinCos((angle * s) / nS);
    for (let v = 0; v < nV2; v++) {
      const r = onAxis[v] ? 0 : m2.nodes[2 * v]!;
      N.set([r * c, r * sn, m2.nodes[2 * v + 1]!], 3 * (v + nV2 * s));
    }
  }
  const used = new Uint8Array(nV2 * nPl);
  const conn: number[] = [], dom: number[] = [];
  const T = m2.cells.conn, TD = m2.cells.domain, nT = TD.length;
  const G = new Int32Array(6);
  // order 2: 2D mid nodes by vertex pair, and the position of every used edge's mid node
  const mid2 = new Map<number, number>(), mids = new Map<number, [number, number, number]>(), nAll = nV2 * nPl, pair = (a: number, b: number): number => (a < b ? a * nAll + b : b * nAll + a);
  if (order === 2) for (let t = 0; t < nT; t++) for (const [e, [i, j]] of [[0, 1], [1, 2], [2, 0]].entries()) mid2.set(pair(T[6 * t + i!]!, T[6 * t + j!]!), T[6 * t + 3 + e]!);
  const addMids = (s: number, c: readonly number[]): void => {
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const key = pair(c[i]!, c[j]!); if (mids.has(key)) continue;
      const a = c[i]! % nV2, b = c[j]! % nV2, m = a === b ? a : mid2.get(pair(a, b))!;
      // angle in units of the sector; a vertex on the axis has the angle of the other end
      const at = (g: number): number | null => { const v = g % nV2; return onAxis[v] ? null : Math.floor(g / nV2) === s ? s : s + 1; };
      const p = at(c[i]!), q = at(c[j]!), [sn, cs] = detmath.sinCos((angle * ((p ?? q ?? s) + (q ?? p ?? s))) / 2 / nS), r = p === null && q === null ? 0 : m2.nodes[2 * m]!;
      mids.set(key, [r * cs, r * sn, m2.nodes[2 * m + 1]!]);
    }
  };
  let dropped = 0;
  for (let s = 0; s < nS; s++)
    for (let t = 0; t < nT; t++) {
      for (let i = 0; i < 3; i++) { G[i] = id(T[k2 * t + i]!, s); G[i + 3] = id(T[k2 * t + i]!, s + 1); }
      splitPrism(G, (a, b, c, d) => {
        if (a === b || a === c || a === d || b === c || b === d || c === d) { dropped++; return; }
        used[a] = used[b] = used[c] = used[d] = 1;
        if (tetVol(N, a, b, c, d) < 0) conn.push(a, c, b, d); else conn.push(a, b, c, d);
        if (order === 2) addMids(s, [a, b, c, d]);
        dom.push(TD[t]!);
      });
    }
  const fconn: number[] = [], fb: number[] = [];
  const FS = m2.facets.conn, FBd = m2.facets.boundary;
  const tmp: number[] = [];
  for (let k = 0; k < FBd.length; k++) {
    const si = R.sideIndex[FBd[k]!]!;
    if (si < 0) continue;
    const a = FS[f2 * k]!, b = FS[f2 * k + 1]!;
    for (let s = 0; s < nS; s++) {
      tmp.length = 0;
      splitQuad([id(a, s), id(a, s + 1), id(b, s + 1), id(b, s)], tmp);
      for (let q = 0; q < tmp.length; q += 3) {
        const x = tmp[q]!, y = tmp[q + 1]!, z = tmp[q + 2]!;
        if (x === y || y === z || x === z) continue;
        fconn.push(x, y, z);
        fb.push(si);
      }
    }
  }
  if (!full)
    for (let t = 0; t < nT; t++) {
      const d = TD[t]!;
      const a = T[k2 * t]!, b = T[k2 * t + 1]!, c = T[k2 * t + 2]!;
      fconn.push(id(a, 0), id(b, 0), id(c, 0));
      fb.push(R.startIndex[d]!);
      fconn.push(id(a, nS), id(c, nS), id(b, nS));
      fb.push(R.endIndex[d]!);
    }
  const flat = finish(N, used, 'tet4', conn, dom, 'tri3', fconn, fb, null, R.entities);
  const mesh = order === 2 ? withMids(flat, conn, fconn, (a, b) => mids.get(pair(a, b))!) : flat;
  const curves = new Map<number, Array<Geometry2D['edges'][number]['curve']>>();
  for (const e of g.edges) { const si = R.sideIndex[e.boundary]!; if (si >= 0) curves.set(si, [...(curves.get(si) ?? []), e.curve]); }
  revolved.set(mesh, (b, p) => {
    const cs = curves.get(b), r = detmath.hyp2(p[0]!, p[1]!); if (!cs || !(r > 0)) return;
    let best = Infinity, x = r, z = p[2]!;
    for (const c of cs) for (const t of [0, 0.25, 0.5, 0.75, 1]) { const q = point(c, project(c, [r, p[2]!], t)), d = detmath.hyp2(q[0] - r, q[1] - p[2]!); if (d < best) { best = d; x = q[0]; z = q[1]; } }
    p[0] = (p[0]! * x) / r; p[1] = (p[1]! * x) / r; p[2] = z;
  });
  // area between chord (order 1) or parabola (order 2) and the arc of one sector, as a share of the sector
  const al = angle / nS, [sa, ca] = detmath.sinCos(al), [sh, ch] = detmath.sinCos(al / 2), lost = 1 - (order === 2 ? sa / 2 + (4 / 3) * sh * (1 - ch) : sa / 2) / (al / 2), warnings: string[] = [];
  if (order === 2 ? lost > 0.002 : al > Math.PI / 3 + 1e-9) warnings.push(`revolve '${o.id}': ${nS} sectors of ${((al * 180) / Math.PI).toPrecision(3)} degrees lose ${(100 * lost).toPrecision(2)} % of the volume of round parts; use more sectors (absent: at most 45 degrees each)`);
  const poor = mesh.quality?.nPoor ?? 0;
  if (poor) warnings.push(`revolve '${o.id}': ${poor} of ${dom.length} cells are thin (shape below 0.1): the cell size in the sketch and the length of the sector differ much; change the largest element size or the number of sectors`);
  if (warnings.length) mesh.warnings = warnings;
  mesh.stats = { nodes: mesh.nodes.length / 3, cells: dom.length, facets: fb.length, tris2d: nT, sectors: nS, droppedDegenerate: dropped, mesh2d_ms: t2d - t0, total_ms: performance.now() - t0 };
  return mesh;
}

/** Straight mesh -> tet10 / tri6 with given mid nodes; conn and fconn are the vertex numbers before compaction. */
function withMids(m: Mesh, conn: readonly number[], fconn: readonly number[], at: (a: number, b: number) => [number, number, number]): Mesh {
  const C = m.cells.conn, F = m.facets.conn, coords = Array.from(m.nodes), ids = new Map<number, number>(), nv = m.nodes.length / 3;
  const id = (a: number, b: number, ga: number, gb: number): number => { const key = a < b ? a * nv + b : b * nv + a; let i = ids.get(key); if (i === undefined) { i = coords.length / 3; coords.push(...at(ga, gb)); ids.set(key, i); } return i; };
  const nT = C.length / 4, nF = F.length / 3, C2 = new Int32Array(10 * nT), F2 = new Int32Array(6 * nF);
  for (let t = 0; t < nT; t++) { for (let i = 0; i < 4; i++) C2[10 * t + i] = C[4 * t + i]!; [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]].forEach(([i, j], e) => { C2[10 * t + 4 + e] = id(C[4 * t + i!]!, C[4 * t + j!]!, conn[4 * t + i!]!, conn[4 * t + j!]!); }); }
  for (let f = 0; f < nF; f++) { for (let i = 0; i < 3; i++) F2[6 * f + i] = F[3 * f + i]!; [[0, 1], [1, 2], [2, 0]].forEach(([i, j], e) => { F2[6 * f + 3 + e] = id(F[3 * f + i!]!, F[3 * f + j!]!, fconn[3 * f + i!]!, fconn[3 * f + j!]!); }); }
  const nodes = Float64Array.from(coords), out: Mesh = { ...m, nodes, cells: { type: 'tet10', conn: C2, domain: m.cells.domain }, facets: { type: 'tri6', conn: F2, boundary: m.facets.boundary }, hash: meshHash(nodes, C2) };
  out.tagHash = tagHash(m.cells.domain, F2, m.facets.boundary, [...m.entities.domains, ...m.entities.boundaries].map((e) => e.id));
  out.quality = stackQuality(out);
  return out;
}

export interface CylinderSpec { id: string; radius: number; height: number; base: [number, number, number]; axis: 'x' | 'y' | 'z' }

/**
 * Single circular cylinder (spec feature `cylinder`) as an extruded disk, tet4 or prism6, with the 3D primitive IDs:
 * domain `dom:<id>`, boundaries `bnd:<id>.side`, `bnd:<id>.bottom` (at base), `bnd:<id>.top`. Axis x / y use the
 * cyclic frames (u, v, w) -> (y, z, x) / (z, x, y), which keep orientation.
 */
export function meshCylinder(c: CylinderSpec, o: ExtrudeOptions & { order?: 1 | 2 } = {}): Mesh {
  const g = buildGeometry2D({ features: [{ id: c.id, type: 'circle', c: [0, 0], r: c.radius }] });
  // a face chosen on the body: the circle below the side, the disk below an end
  const body: Mesh['entities'] = { domains: [{ id: `dom:${c.id}` }], boundaries: ['side', 'bottom', 'top'].map((x) => ({ id: `bnd:${c.id}.${x}` })) };
  const refine = o.mesh2d?.refine && refineInSketch(g.entities, body, o.mesh2d.refine, (kind, i) => (kind === 'boundaries' && i === 0 ? g.entities.boundaries : g.entities.domains).map((e) => e.id));
  const m = meshExtruded(g, [{ id: 'L', z: [0, c.height] }], refine ? { ...o, mesh2d: { ...o.mesh2d, refine } } : o);
  const rename: Record<string, string> = {
    [`dom:${c.id}.L0`]: `dom:${c.id}`, [`bnd:${c.id}.edge.L0`]: `bnd:${c.id}.side`,
    [`bnd:${c.id}.L0.bottom`]: `bnd:${c.id}.bottom`, [`bnd:${c.id}.L0.top`]: `bnd:${c.id}.top`,
  };
  const ren = (e: { id: string }) => ({ id: rename[e.id] ?? e.id });
  m.entities = { domains: m.entities.domains.map(ren), boundaries: m.entities.boundaries.map(ren) };
  const N = m.nodes, nn = N.length / 3;
  const perm = c.axis === 'z' ? [0, 1, 2] : c.axis === 'x' ? [1, 2, 0] : [2, 0, 1]; // local u, v, w -> physical index
  const out = new Float64Array(N.length);
  for (let i = 0; i < nn; i++) for (let k = 0; k < 3; k++) out[3 * i + perm[k]!] = N[3 * i + k]! + c.base[perm[k]!]!;
  m.nodes = out;
  m.hash = meshHash(out, m.cells.conn);
  m.tagHash = tagHash(m.cells.domain, m.facets.conn, m.facets.boundary, [...m.entities.domains, ...m.entities.boundaries].map((e) => e.id));
  // order 2 (L4 follow-up): tet10, mid-edge nodes of edges on the side surface on the exact cylinder
  if (o.order === 2) return toP2(m, { project: cylinderSideProjector(m, c) });
  return m;
}

/** Radial projector onto the side surface of a meshCylinder mesh (for toP2 / refineUniform). */
export function cylinderSideProjector(m: Mesh, c: CylinderSpec): Projector {
  const side = m.entities.boundaries.findIndex((b) => b.id === `bnd:${c.id}.side`);
  return cylinderProjector([side], c.radius, c.base, c.axis);
}
