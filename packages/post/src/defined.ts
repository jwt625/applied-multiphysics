// SPDX-License-Identifier: GPL-3.0-or-later
// Reading a field only where it is solved (solved.ts): a point elsewhere has no value (NaN), a point on a shared border
// is read from the solved side.

import type { Mesh } from '@amp/spec/types';
import { shape } from '@amp/physics/common/lagrange';
import { FACET_CORNERS, facetCell } from './datasets.ts';
import { locatorFor } from './evaluate.ts';
import { mapToPhysical, NODE_REF, type PointSet } from './points.ts';

/** Reference-coordinate distance up to which a point counts as on the border of its cell. */
const BORDER = 1e-6;

const nodesOf = new WeakMap<Uint8Array, { mesh: Mesh; has: Uint8Array }>();
/** 1 per node that a solved cell has. */
function solvedNodes(mesh: Mesh, on: Uint8Array): Uint8Array {
  const hit = nodesOf.get(on);
  if (hit && hit.mesh === mesh) return hit.has;
  const conn = mesh.cells.conn, k = conn.length / on.length, has = new Uint8Array(mesh.nodes.length / mesh.dim);
  for (let c = 0; c < on.length; c++) if (on[c]) for (let a = 0; a < k; a++) has[conn[k * c + a]!] = 1;
  nodesOf.set(on, { mesh, has });
  return has;
}

/** The point set read on the solved side: points of unsolved cells move to a solved cell that shares the place, or get cell -1. */
export function onSolvedSide(ps: PointSet, on: Uint8Array): PointSet {
  let cell: Int32Array | null = null, ref = ps.ref;
  const { mesh, n } = ps, dim = mesh.dim, type = mesh.cells.type, p = new Float64Array(dim);
  const simplex = type.startsWith('tri') || type.startsWith('tet'), rd = type.startsWith('tri') || type.startsWith('quad') ? 2 : 3;
  const conn = mesh.cells.conn, k = conn.length / on.length, N = new Float64Array(k), dN = new Float64Array(k * rd), at0 = new Float64Array(3);
  let has: Uint8Array | null = null;
  if (ps.facets) {
    const f = ps.facets, ask = [...new Set(Array.from({ length: n }, (_, i) => i).filter((i) => ps.cell[i]! >= 0 && !on[ps.cell[i]!]).flatMap((i) => [f[2 * i]!, f[2 * i + 1]!]))].filter((x) => x >= 0);
    if (!ask.length) return ps;
    const s = facetSides(mesh, ask, [on]), side = new Map(ask.map((x, i) => [x, s[i]!])), L = locatorFor(mesh), r = new Float64Array(3);
    cell = Int32Array.from(ps.cell); ref = Float64Array.from(ps.ref);
    for (let i = 0; i < n; i++) {
      if (cell[i]! < 0 || on[cell[i]!]) continue;
      const c = [f[2 * i]!, f[2 * i + 1]!].map((x) => side.get(x) ?? -1).find((x) => x >= 0) ?? -1;
      for (let d = 0; d < dim; d++) p[d] = ps.x[dim * i + d]!;
      if (c >= 0 && L.inCell(c, p, r, BORDER)) { cell[i] = c; ref.set(r, 3 * i); } else cell[i] = -1;
    }
    return { ...ps, cell, ref };
  }
  for (let i = 0; i < n; i++) {
    const c = ps.cell[i]!;
    if (c < 0 || on[c]) continue;
    if (!cell) { cell = Int32Array.from(ps.cell); ref = Float64Array.from(ps.ref); }
    cell[i] = -1;
    let gap = Infinity, sum = 0;
    for (let d = 0; d < rd; d++) { const r = ps.ref[3 * i + d]!; gap = Math.min(gap, r, simplex ? Infinity : 1 - r); sum += r; }
    if (simplex) gap = Math.min(gap, 1 - sum);
    if (gap > BORDER) continue;
    // a solved cell that shares the place has all nodes of the corner, edge or face the point lies on: without them no search
    has ??= solvedNodes(mesh, on);
    for (let d = 0; d < 3; d++) at0[d] = ps.ref[3 * i + d]!;
    shape(type, at0, N, dN);
    let shared = true;
    for (let a = 0; a < k && shared; a++) if (Math.abs(N[a]!) > 1e-4 && !has[conn[k * c + a]!]) shared = false;
    if (!shared) continue;
    for (let d = 0; d < dim; d++) p[d] = ps.x[dim * i + d]!;
    const at = locatorFor(mesh).locate(p, BORDER, on);
    if (at) { cell[i] = at.cell; ref.set(at.ref, 3 * i); }
  }
  return cell ? { ...ps, cell, ref } : ps;
}

/**
 * The cell each facet is read in, for fields solved in `sets` of cells only: a neighbour that all of them have, -1 for a
 * facet without a solved side (its ends may touch a solved domain; that value is not one of the facet). Fields that lie
 * on different sides leave the first neighbour, and each is read on its own side.
 */
export function facetSides(mesh: Mesh, facets: readonly number[], sets: readonly Uint8Array[]): Int32Array {
  const out = Int32Array.from(facets, (f) => facetCell(mesh, f)), ask = sets.length ? [...out.keys()].filter((i) => !sets.every((on) => on[out[i]!])) : [], R = NODE_REF[mesh.cells.type];
  if (!ask.length || !R) return out;
  const dim = mesh.dim, kf = mesh.facets.conn.length / mesh.facets.boundary.length, nk = FACET_CORNERS[mesh.facets.type]!, conn = mesh.cells.conn, k = conn.length / mesh.cells.domain.length, rd = R.length / k;
  // one point inside each facet, the mean of its corners in the cell found first
  const mid: PointSet = { mesh, n: ask.length, x: new Float64Array(dim * ask.length), cell: new Int32Array(ask.length), ref: new Float64Array(3 * ask.length) }, p = new Float64Array(dim);
  ask.forEach((i, j) => {
    const c = (mid.cell[j] = out[i]!), ref = mid.ref.subarray(3 * j, 3 * j + 3);
    for (let a = 0; a < nk; a++) { const nd = mesh.facets.conn[kf * facets[i]! + a]!; for (let b = 0; b < k; b++) if (conn[k * c + b] === nd) { for (let d = 0; d < rd; d++) ref[d]! += R[rd * b + d]! / nk; break; } }
    mapToPhysical(mesh, c, ref, p); mid.x.set(p, dim * j);
  });
  const sides = sets.map((on) => onSolvedSide(mid, on).cell);
  ask.forEach((i, j) => { const s = sides.map((x) => x[j]!); if (s.some((c) => c < 0)) out[i] = -1; else out[i] = s.find((c) => sets.every((on) => on[c])) ?? out[i]!; });
  return out;
}

/** Text for a place without values, e.g. "not defined here: T is solved in dom:heater, dom:base only". */
export function notDefinedText(names: readonly { field: string; select: readonly string[] }[]): string {
  return names.map((x) => `${x.field} is solved in ${x.select.length > 6 ? `${x.select.slice(0, 6).join(', ')} and ${x.select.length - 6} more` : x.select.join(', ')} only`).join('; ');
}
