// SPDX-License-Identifier: GPL-3.0-or-later
// Periodic faces of a piezoelectric body (lane transducer-cells, 2026-12-27). Displacement and potential repeat from
// cell to cell with the factor exp(-i k.a), as in elastic/bloch.ts: a node i is tied to one node r(i) of its class,
// u_i = p_i u_r. Partners share their unknowns; with a wavevector the element matrices are multiplied by conj(p_a) p_b
// when they are added (piezo.ts), so one map of unknowns serves all cases. An electrode has one voltage: with a factor
// other than 1 it cannot reach both sides of the cell unless that voltage is 0.

import type { Mesh } from '@amp/spec/types';
import { jacobiEigen } from '@amp/core/la/sparse';
import { NPC, facetNodes, facetsOn } from '../common/mesh.ts';
import { PeriodicNodes } from '../common/bloch.ts';
import type { SolidPeriodic } from '../elastic/bloch.ts';

export interface Ties {
  /** class of a node: its lowest node */
  root: Int32Array;
  /** u_i = p_i u_root */
  re: Float64Array; im: Float64Array;
  /** some factor is not 1 */
  turned: boolean;
  /** wavevector (1/m) and lattice vectors */
  k: number[]; lattice: number[][];
}

/** Whole numbers of k.a / (2 pi) are the same as none: the factor is then exactly 1. */
export const isTurned = (conds: readonly SolidPeriodic[] | undefined): boolean => !!conds?.some((c) => Math.abs((c.k ?? 0) - Math.round(c.k ?? 0)) > 1e-12);

const place = (m: Mesh, v: number): string => Array.from({ length: m.dim }, (_, d) => m.nodes[m.dim * v + d]!.toPrecision(5)).join(', ');

/** Node classes and factors; `hasU`, `hasV`: nodes that carry a displacement and a potential. */
export function tiesOf(m: Mesh, conds: readonly SolidPeriodic[], hasU: Uint8Array, hasV: Uint8Array, matOf?: ArrayLike<number>): Ties {
  const sel = conds.map((c) => facetsOn(m, c.select));
  const pm = new PeriodicNodes(m, conds.map((c, i) => ({ id: c.id, facets: sel[i]!, ...(c.k !== undefined ? { k: c.k } : {}) })));
  const turned = isTurned(conds), k = pm.kFromReduced(conds.map((c) => (turned ? c.k ?? 0 : 0))), p = pm.phases(k), root = Int32Array.from(pm.root);
  conds.forEach((c, i) => { if (c.uniform) evenAlong(m, c, sel[i]!, pm.lattice[i]!, root, p, matOf); });
  for (let v = 0; v < pm.nn; v++) {
    const r = root[v]!;
    if (hasU[v] !== hasU[r] || hasV[v] !== hasV[r]) throw new Error(`piezo: periodic condition: at (${place(m, v)}) m and its partner at (${place(m, r)}) m the two sides belong to different physics; both sides of the cell must be alike`);
  }
  conds.forEach((c, i) => wholeSides(m, c.id, sel[i]!, hasU, hasV));
  return { root, re: p.re, im: p.im, turned, k, lattice: pm.lattice };
}

/**
 * Nothing varies between the two sides: every node takes the unknowns of the node on the first side that lies on the same
 * line along the translation d. On a mesh of prisms (split or not) the functions left are exactly those of the section.
 */
function evenAlong(m: Mesh, c: SolidPeriodic, facets: readonly number[], d: readonly number[], root: Int32Array, p: { re: Float64Array; im: Float64Array }, matOf?: ArrayLike<number>): void {
  const what = `piezo: periodic condition '${c.id}' with uniform: true`, nn = root.length, k = NPC[m.cells.type], len = Math.hypot(...d);
  if (m.dim !== 3) throw new Error(`${what}: it belongs to a 3D slice; a 2D model has no direction along which nothing varies`);
  if (Math.abs((c.k ?? 0) - Math.round(c.k ?? 0)) > 1e-12) throw new Error(`${what}: a wavevector along this pair is a variation between the sides; remove k or uniform`);
  // two coordinates across d
  const n = d.map((x) => x / len), a0 = Math.abs(n[0]!) < 0.6 ? [1, 0, 0] : [0, 1, 0], cross = (u: number[], v: number[]): number[] => [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  const e1 = cross(n, a0), l1 = Math.hypot(...e1), s = e1.map((x) => x / l1), t = cross(n, s), dot = (v: number, e: readonly number[]): number => m.nodes[3 * v]! * e[0]! + m.nodes[3 * v + 1]! * e[1]! + m.nodes[3 * v + 2]! * e[2]!;
  let size = 0;
  for (let v = 0; v < nn; v++) size = Math.max(size, Math.abs(dot(v, s)), Math.abs(dot(v, t)));
  const tol = 1e-9 * size, grid = new Map<string, number[]>(), at = (v: number): [number, number] => [Math.round(dot(v, s) / (4 * tol)), Math.round(dot(v, t) / (4 * tol))];
  const near = (v: number): number => {
    const [x, y] = at(v);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const u of grid.get(`${x + i},${y + j}`) ?? []) if (Math.hypot(dot(u, s) - dot(v, s), dot(u, t) - dot(v, t)) < 2 * tol) return u;
    return -1;
  };
  // one node for each line, of either side
  for (const v of facetNodes(m, facets)) if (near(v) < 0) { const h = at(v).join(','), l = grid.get(h); if (l) l.push(v); else grid.set(h, [v]); }
  // class of a node = that of its node on the side; the class keeps its lowest node, to which the factors refer
  const of = Int32Array.from(root, (_, v) => { const u = near(v); if (u < 0) throw new Error(`${what}: the node at (${place(m, v)}) m has no partner on the sides. The body must be the same all the way between them, on an extruded mesh`); return u; }), low = new Map<number, number>(), re = Float64Array.from(p.re), im = Float64Array.from(p.im), old = Int32Array.from(root);
  for (let v = 0; v < nn; v++) { const r = old[of[v]!]!; if (!low.has(r)) low.set(r, v); }
  for (let v = 0; v < nn; v++) { const u = of[v]!, w = low.get(old[u]!)!, z = of[w]!; root[v] = w; p.re[v] = re[u]! * re[z]! + im[u]! * im[z]!; p.im[v] = im[u]! * re[z]! - re[u]! * im[z]!; }
  // cells stand on one another, and in the same material
  const seen = new Map<string, number>(), corners = m.cells.type.startsWith('tet') ? 4 : k;
  for (let e = 0; e < m.cells.domain.length; e++) {
    const foot = [...new Set(Array.from({ length: corners }, (_, a) => of[m.cells.conn[k * e + a]!]!))].sort((x, y) => x - y);
    if (corners === 4 && foot.length !== 3) throw new Error(`${what}: the mesh between the sides is not extruded`);
    if (!matOf) continue;
    const h = foot.join(','), i = seen.get(h);
    if (i === undefined) seen.set(h, matOf[e]!); else if (i !== matOf[e]) throw new Error(`${what}: near (${place(m, m.cells.conn[k * e]!)}) m the material changes between the sides`);
  }
}
/** The condition must hold on all of both sides: a part left out would be a free, charge-free surface inside the crystal. */
function wholeSides(m: Mesh, id: string, facets: number[], hasU: Uint8Array, hasV: Uint8Array): void {
  const dim = m.dim, kf = NPC[m.facets.type], nf = m.facets.conn.length / kf, x = (f: number, a: number, d: number): number => m.nodes[dim * m.facets.conn[kf * f + a]! + d]!;
  const f0 = facets[0]!, e = [1, 2].map((a) => Array.from({ length: dim }, (_, d) => x(f0, a, d) - x(f0, 0, d)));
  const n = dim === 2 ? [-e[0]![1]!, e[0]![0]!] : [e[0]![1]! * e[1]![2]! - e[0]![2]! * e[1]![1]!, e[0]![2]! * e[1]![0]! - e[0]![0]! * e[1]![2]!, e[0]![0]! * e[1]![1]! - e[0]![1]! * e[1]![0]!];
  const len = Math.hypot(...n), at = (f: number, a: number): number => { let s = 0; for (let d = 0; d < dim; d++) s += (n[d]! / len) * x(f, a, d); return s; };
  let lo = Infinity, hi = -Infinity;
  for (const f of facets) { const t = at(f, 0); lo = Math.min(lo, t); hi = Math.max(hi, t); }
  const tol = 1e-7 * (hi - lo), mine = new Set(facets);
  for (let f = 0; f < nf; f++) {
    if (mine.has(f)) continue;
    let on = true;
    const t0 = at(f, 0);
    if (Math.abs(t0 - lo) > tol && Math.abs(t0 - hi) > tol) continue;
    for (let a = 0; a < dim && on; a++) { const t = at(f, a), v = m.facets.conn[kf * f + a]!; on = Math.abs(t - t0) < tol && (hasU[v] === 1 || hasV[v] === 1); }
    if (on) throw new Error(`piezo: the boundary ${m.entities.boundaries[m.facets.boundary[f]!]!.id} lies on a side of the periodic cell but not in the condition '${id}'; select all boundaries of both sides`);
  }
}

/** Combinations of motions without strain (nodal displacements) that are the same on both sides of every pair (k = 0). */
export function repeating(free: readonly Float64Array[], dim: number, root: Int32Array): Float64Array[] {
  const m = free.length;
  if (!m) return [];
  const H = new Float64Array(m * m), d = new Float64Array(m);
  let size = 0;
  for (let v = 0; v < root.length; v++) {
    const r = root[v]!;
    if (r === v) continue;
    for (let c = 0; c < dim; c++) {
      for (let i = 0; i < m; i++) { const a = free[i]![dim * v + c]!, b = free[i]![dim * r + c]!; d[i] = a - b; size += a * a + b * b; }
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) H[m * i + j]! += d[i]! * d[j]!;
    }
  }
  const e = jacobiEigen(H, m), out: Float64Array[] = [];
  for (let q = 0; q < m; q++) {
    if (e.values[q]! > 1e-14 * size) continue;
    const u = new Float64Array(free[0]!.length);
    for (let i = 0; i < m; i++) { const c = e.vectors[m * i + q]!; for (let t = 0; t < u.length; t++) u[t]! += c * free[i]![t]!; }
    out.push(u);
  }
  return out;
}
