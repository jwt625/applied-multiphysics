// SPDX-License-Identifier: GPL-3.0-or-later
// Cartesian PML by complex coordinate stretching for wave2d (DevLog-042 s.1.3). Inner box = bounding box of the nodes of
// the non-PML cells of the physics; outer box = bounding box of all physics cells. Beyond the inner box along x (or y)
// a PML point is stretched with s(d) = 1 - j f_max (d / L)^p, d = distance beyond the inner box, L = PML thickness on
// that side, f_max = -(p + 1) ln(R0) / (2 k L): a reflecting wall behind the layer then returns a normally incident
// wave with amplitude R0 in the continuum (exp(-2 k int_0^L f)). k is the wavenumber of the PML cell (real part).

import type { Mesh } from '@amp/spec/types';
import { NPC, nCells } from '../common/mesh.ts';
import { FRESH } from '@amp/spec/fresh';

export interface Box { x0: number; x1: number; y0: number; y1: number }

export interface PmlModel {
  /** per cell: 1 = PML cell */
  cell: Uint8Array;
  inner: Box;
  outer: Box;
  /** per cell R0 and order (PML cells only) */
  R0: Float64Array;
  order: Float64Array;
  /** ring around a point: the layer stretches along the radius from r0 to r1 instead of along x and y */
  ring?: { x: number; y: number; r0: number; r1: number };
}

/**
 * Bounding box of the nodes of the cells with include[c] set and, when given, exclude[c] not set. Typed-array masks,
 * not a per-cell callback: with callbacks, Chrome 151 returned the box of all physics cells for the non-PML box
 * (DevLog-054 section 7). The cause is the record built behind the loop, see @amp/spec/fresh.
 */
export function cellBox(mesh: Mesh, include: Uint8Array, exclude?: Uint8Array): Box | null {
  const k = NPC[mesh.cells.type], nc = nCells(mesh);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let c = 0; c < nc; c++) {
    if (!include[c] || (exclude !== undefined && exclude[c])) continue;
    for (let a = 0; a < k; a++) {
      const n = mesh.cells.conn[k * c + a]!;
      const x = mesh.nodes[2 * n]!, y = mesh.nodes[2 * n + 1]!;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return x0 <= x1 ? { ...FRESH, x0, x1, y0, y1 } : null;
}

/** Build the PML model; throws when a PML cell lies inside the inner box (non box-like layout). */
export function buildPml(mesh: Mesh, active: Uint8Array, pmlCell: Uint8Array, R0: Float64Array, order: Float64Array): PmlModel {
  const inner = cellBox(mesh, active, pmlCell);
  const outer = cellBox(mesh, active);
  if (!inner || !outer) throw new Error('pml: no non-PML cells in the physics selection (the PML must surround an interior region)');
  const k = NPC[mesh.cells.type], nc = nCells(mesh);
  const span = Math.max(outer.x1 - outer.x0, outer.y1 - outer.y0);
  const tol = 1e-9 * span;
  for (let c = 0; c < nc; c++) {
    if (!pmlCell[c] || !active[c]) continue;
    let cx = 0, cy = 0;
    for (let a = 0; a < 3; a++) { const n = mesh.cells.conn[k * c + a]!; cx += mesh.nodes[2 * n]! / 3; cy += mesh.nodes[2 * n + 1]! / 3; }
    if (cx > inner.x0 + tol && cx < inner.x1 - tol && cy > inner.y0 + tol && cy < inner.y1 - tol)
      throw new Error(`pml: PML cell ${c} (centroid ${cx.toPrecision(4)}, ${cy.toPrecision(4)} m) lies inside the box of the non-PML region [${inner.x0.toPrecision(4)}, ${inner.x1.toPrecision(4)}] x [${inner.y0.toPrecision(4)}, ${inner.y1.toPrecision(4)}] m; PML layers must be Cartesian slabs and corners outside that box`);
  }
  return { cell: pmlCell, inner, outer, R0, order };
}

/**
 * A ring around `center`: r -> r - j int f dr with the same profile as the slabs. The outer edge should be a circle
 * around the centre (or part of one, in a model cut along a mirror line).
 */
export function buildRing(mesh: Mesh, active: Uint8Array, pmlCell: Uint8Array, R0: Float64Array, order: Float64Array, center: readonly [number, number]): PmlModel {
  const inner = cellBox(mesh, active, pmlCell), outer = cellBox(mesh, active);
  if (!inner || !outer) throw new Error('pml: no non-PML cells in the physics selection (the PML must surround an interior region)');
  const k = NPC[mesh.cells.type], nc = nCells(mesh);
  let r0 = 0, r1 = 0, lo = Infinity;
  for (let c = 0; c < nc; c++) if (active[c]) for (let a = 0; a < k; a++) {
    const n = mesh.cells.conn[k * c + a]!, r = Math.hypot(mesh.nodes[2 * n]! - center[0], mesh.nodes[2 * n + 1]! - center[1]);
    if (pmlCell[c]) { lo = Math.min(lo, r); r1 = Math.max(r1, r); } else r0 = Math.max(r0, r);
  }
  if (!(lo > r0 * (1 - 1e-6))) throw new Error(`pml: the layer must lie outside a circle around its center: it begins at a distance of ${lo.toPrecision(4)} m, but the rest of the model reaches ${r0.toPrecision(4)} m`);
  return { ...FRESH, cell: pmlCell, inner, outer, R0, order, ring: { ...FRESH, x: center[0], y: center[1], r0, r1 } };
}

/** Ring: [s_r re, im, s_phi re, im] and the radial direction (cos, sin) at (x, y); s_r = dR/dr, s_phi = R/r, R = r - j int f. */
export function stretchRing(p: PmlModel, c: number, x: number, y: number, kc: number, out: Float64Array): Float64Array {
  const g = p.ring!, dx = x - g.x, dy = y - g.y, r = Math.hypot(dx, dy), L = g.r1 - g.r0, ord = p.order[c]!;
  const t = Math.min(1, Math.max(0, (r - g.r0) / L)), fmax = (-(ord + 1) * Math.log(p.R0[c]!)) / (2 * kc * L);
  out[0] = 1; out[1] = -fmax * Math.pow(t, ord); out[2] = 1; out[3] = (-fmax * L * Math.pow(t, ord + 1)) / ((ord + 1) * r);
  out[4] = dx / r; out[5] = dy / r;
  return out;
}

/** Stretch factors at (x, y) of PML cell c with wavenumber kc (1/m): [sx_re, sx_im, sy_re, sy_im]. */
export function stretch(p: PmlModel, c: number, x: number, y: number, kc: number, out: Float64Array): Float64Array {
  out[0] = 1; out[1] = 0; out[2] = 1; out[3] = 0;
  if (!p.cell[c]) return out;
  const { inner: I, outer: O } = p;
  const lnR = Math.log(p.R0[c]!), ord = p.order[c]!;
  const one = (d: number, L: number): number => {
    if (!(d > 0) || !(L > 0)) return 0;
    const fmax = (-(ord + 1) * lnR) / (2 * kc * L);
    return fmax * Math.pow(Math.min(1, d / L), ord);
  };
  const fx = x < I.x0 ? one(I.x0 - x, I.x0 - O.x0) : x > I.x1 ? one(x - I.x1, O.x1 - I.x1) : 0;
  const fy = y < I.y0 ? one(I.y0 - y, I.y0 - O.y0) : y > I.y1 ? one(y - I.y1, O.y1 - I.y1) : 0;
  out[1] = -fx; out[3] = -fy;
  return out;
}
