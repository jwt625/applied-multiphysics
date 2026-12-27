// SPDX-License-Identifier: GPL-3.0-or-later
// Periodic faces of a piezoelectric body (lane transducer-cells, 2026-12-27). Displacement and potential repeat from
// cell to cell with the factor exp(-i k.a), as in elastic/bloch.ts: a node i is tied to one node r(i) of its class,
// u_i = p_i u_r. Partners share their unknowns; with a wavevector the element matrices are multiplied by conj(p_a) p_b
// when they are added (piezo.ts), so one map of unknowns serves all cases. An electrode has one voltage: with a factor
// other than 1 it cannot reach both sides of the cell unless that voltage is 0.

import type { Mesh } from '@amp/spec/types';
import { jacobiEigen } from '@amp/core/la/sparse';
import { NPC, facetsOn } from '../common/mesh.ts';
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
export function tiesOf(m: Mesh, conds: readonly SolidPeriodic[], hasU: Uint8Array, hasV: Uint8Array): Ties {
  const sel = conds.map((c) => facetsOn(m, c.select));
  const pm = new PeriodicNodes(m, conds.map((c, i) => ({ id: c.id, facets: sel[i]!, ...(c.k !== undefined ? { k: c.k } : {}) })));
  const turned = isTurned(conds), k = pm.kFromReduced(conds.map((c) => (turned ? c.k ?? 0 : 0))), p = pm.phases(k), root = pm.root;
  for (let v = 0; v < pm.nn; v++) {
    const r = root[v]!;
    if (hasU[v] !== hasU[r] || hasV[v] !== hasV[r]) throw new Error(`piezo: periodic condition: at (${place(m, v)}) m and its partner at (${place(m, r)}) m the two sides belong to different physics; both sides of the cell must be alike`);
  }
  conds.forEach((c, i) => wholeSides(m, c.id, sel[i]!, hasU, hasV));
  return { root, re: p.re, im: p.im, turned, k, lattice: pm.lattice };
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
