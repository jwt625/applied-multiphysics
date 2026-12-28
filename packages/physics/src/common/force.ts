// SPDX-License-Identifier: GPL-3.0-or-later
// Total force of a static field on a body, from the stress of the field in the cells around it. With a function g that is
// 1 on the body and falls to 0 across the first layer of cells around it, and a stress without divergence there,
//   F_i = closed integral of T_ij n_j dS = - int T_ij d_j g dV,   T_ij = E_i D_j - (E . D / 2) delta_ij  (or H_i B_j - ...).
// For linear matter this is the derivative of the discrete energy when the nodes of the body are moved, so it needs no
// values at the surface itself and converges as the energy does. One implementation for 2D (per metre), axisymmetric
// (force along the axis) and 3D.

import type { Mesh } from '@amp/spec/types';
import { NPC, cellMask, facetsOn, nCells, nNodes } from './mesh.ts';
import { cellOrder } from './scalar.ts';
import { defaultRule, gatherX, physGrad, shapeTable } from './lagrange.ts';

export interface ForceBody { id: string; /** domains, or the boundaries of a body that is not solved */ select: string[] }
export interface FieldForce {
  /** N, in 2D N/m; axisymmetric: [NaN, force along the axis]. NaN: not given (see notes) */
  F: number[];
  notes: string[];
}
/**
 * The two fields at a point of a cell. `Gu`: gradient of the potential, `u` its value, `r` the radius (axisymmetric);
 * E and D go to `out` as [E..., D...].
 */
export type FieldPair = (cell: number, Gu: ArrayLike<number>, u: number, r: number, out: Float64Array) => void;

const MIDS: Record<string, number[][]> = { tri6: [[0, 1], [1, 2], [2, 0]], tet10: [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] };
const CORNERS: Record<string, number> = { tri3: 3, tri6: 3, quad4: 4, tet4: 4, tet10: 4, hex8: 8 };

export interface Layer { body: ForceBody; /** 1 on the corners that belong to the body */ on: Uint8Array; own: Uint8Array; /** solved cells around the body */ cells: number[]; /** directions with no result */ lost: boolean[]; notes: string[] }

/**
 * The cells around a body, with everything that forbids a force. `source(cell)`: what in a cell the field acts on (a
 * current, a magnet), or null; `value(cell)`: its relative permittivity or permeability. `repeat`: nodes that are one node of
 * the repeating field, and the facets of those sides; the body then goes on across them, and the force is that on one period.
 */
export function layerAround(m: Mesh, mask: Uint8Array, body: ForceBody, source: (cell: number) => string | null, value: (cell: number) => number, repeat?: { classes: number[][]; facets: Set<number> }): Layer {
  const k = NPC[m.cells.type], nv = CORNERS[m.cells.type], nc = nCells(m), dim = m.dim, conn = m.cells.conn, X = m.nodes;
  if (!nv) throw new Error(`${body.id}: a force is not available on cells of type ${m.cells.type}`);
  const doms = body.select.filter((s) => s.startsWith('dom:')), bnds = body.select.filter((s) => s.startsWith('bnd:'));
  if (doms.length && bnds.length) throw new Error(`${body.id}: select the domains of the body, or its boundaries when it is left out of the calculation, not both`);
  const own = doms.length ? cellMask(m, doms) : new Uint8Array(nc), on = new Uint8Array(nNodes(m)), kf = NPC[m.facets.type];
  for (let e = 0; e < nc; e++) if (own[e]) for (let a = 0; a < nv; a++) on[conn[k * e + a]!] = 1;
  const cf = dim === 2 ? 2 : m.facets.type === 'quad4' ? 4 : 3;
  const skin = bnds.length ? facetsOn(m, bnds) : [];
  for (const f of skin) for (let a = 0; a < cf; a++) on[m.facets.conn[kf * f + a]!] = 1;
  for (const l of repeat?.classes ?? []) if (l.some((v) => on[v])) for (const v of l) on[v] = 1;
  const domain = (e: number): string => m.entities.domains[m.cells.domain[e]!]!.id;
  const cells: number[] = [], values = new Map<number, string>();
  for (let e = 0; e < nc; e++) {
    if (!mask[e] || own[e]) continue;
    let some = false; for (let a = 0; a < nv; a++) if (on[conn[k * e + a]!]) some = true;
    if (!some) continue;
    const s = source(e);
    if (s) throw new Error(`${body.id}: the body touches ${domain(e)}, which ${s}. The force would hold a part of the force on that domain too: leave a gap, or select both`);
    cells.push(e); values.set(value(e), domain(e));
  }
  if (!cells.length) throw new Error(`${body.id}: no solved domain lies around the body, so there is no surface to take the force on`);
  const notes: string[] = [], lost = new Array<boolean>(dim).fill(false);
  const inMatter = [...values].filter(([v]) => Math.abs(v - 1) > 1e-3);
  if (inMatter.length) notes.push(`${body.id}: the body touches ${inMatter.map(([, d]) => d).join(', ')}. The force is that of the field in this material, as in a liquid; the forces that a solid there passes on are not in it`);
  // outer faces of the solved region next to the body: there its surface is cut, and what acts across the cut is not known
  const key = (v: number[]): string => v.sort((a, b) => a - b).join(' '), near = new Map<string, { v: number[]; n: number }>();
  for (let f = 0; f < m.facets.boundary.length; f++) {
    if (repeat?.facets.has(f)) continue;
    const v = Array.from(m.facets.conn.subarray(kf * f, kf * f + cf));
    if (v.some((x) => on[x])) near.set(key([...v]), { v, n: 0 });
  }
  const faces = facesOf(m.cells.type);
  for (let e = 0; e < nc; e++) {
    if (!mask[e]) continue;
    let some = false; for (let a = 0; a < nv; a++) if (on[conn[k * e + a]!]) some = true;
    if (some) for (const q of faces) { const h = near.get(key(q.map((a) => conn[k * e + a]!))); if (h) h.n += own[e] ? 1 : h.v.every((x) => on[x]) ? 2 : 1; }
  }
  for (const { v, n } of near.values()) {
    if (n !== 1) continue;   // inside, or the surface of a body that is not solved
    const p = v.map((x) => Array.from(X.subarray(dim * x, dim * x + dim))), a = p[1]!.map((x, i) => x - p[0]![i]!);
    const b = dim === 3 ? p[2]!.map((x, i) => x - p[0]![i]!) : [];
    const nn = dim === 2 ? [a[1]!, -a[0]!] : [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!], l = Math.hypot(...nn);
    nn.forEach((c, i) => { if (Math.abs(c) > 1e-6 * l) lost[i] = true; });
  }
  if (m.axisym) lost[0] = true;
  const names = m.axisym ? ['r', 'z'] : ['x', 'y', 'z'];
  if (lost.every(Boolean)) throw new Error(`${body.id}: the body reaches the outer boundary of the solved region${m.axisym ? ' away from the axis' : ''}, so no closed surface lies around it and its force is not defined. Leave a gap to the boundary`);
  const cut = names.filter((_, i) => lost[i] && !(m.axisym && i === 0));
  if (cut.length) notes.push(`${body.id}: the outer boundary of the solved region cuts the body. The force along ${cut.join(' and ')} is left out, since what acts across the cut is not known; the other force is that on the part inside the model`);
  return { body, on, own, cells, lost, notes };
}

/** Local corner faces of a cell. */
function facesOf(type: string): number[][] {
  if (type.startsWith('tri')) return [[0, 1], [1, 2], [2, 0]];
  if (type === 'quad4') return [[0, 1], [1, 2], [2, 3], [3, 0]];
  if (type === 'hex8') return [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  return [[1, 2, 3], [0, 3, 2], [0, 1, 3], [0, 2, 1]];
}

/** The force on the body of `L` for the solution `u` (values at the nodes). */
export function fieldForce(m: Mesh, L: Layer, u: Float64Array, pair: FieldPair): number[] {
  const type = m.cells.type, k = NPC[type], nv = CORNERS[type]!, dim = m.dim, conn = m.cells.conn, axi = !!m.axisym;
  const t = shapeTable(type, defaultRule(type, 2 * cellOrder(m) + 2)), X = new Float64Array(dim * k), G = new Float64Array(dim * k);
  const g = new Float64Array(k), Gu = new Float64Array(dim), Gg = new Float64Array(dim), out = new Float64Array(2 * dim), F = new Array<number>(dim).fill(0);
  for (const e of L.cells) {
    gatherX(m.nodes, dim, conn, e, k, X);
    for (let a = 0; a < nv; a++) g[a] = L.on[conn[k * e + a]!]!;
    MIDS[type]?.forEach(([a, b], i) => { g[nv + i] = (g[a!]! + g[b!]!) / 2; });
    for (let q = 0; q < t.rule.n; q++) {
      let w = physGrad(t, q, X, dim, G) * t.rule.wts[q]!, r = 0, val = 0;
      Gu.fill(0); Gg.fill(0);
      for (let a = 0; a < k; a++) {
        const N = t.N[q * k + a]!, v = u[conn[k * e + a]!]!;
        val += N * v; if (axi) r += N * X[dim * a]!;
        for (let d = 0; d < dim; d++) { Gu[d]! += G[dim * a + d]! * v; Gg[d]! += G[dim * a + d]! * g[a]!; }
      }
      if (axi) w *= 2 * Math.PI * r;
      pair(e, Gu, val, r, out);
      let ED = 0, Dg = 0; for (let d = 0; d < dim; d++) { ED += out[d]! * out[dim + d]!; Dg += out[dim + d]! * Gg[d]!; }
      for (let d = 0; d < dim; d++) F[d]! -= w * (out[d]! * Dg - 0.5 * ED * Gg[d]!);
    }
  }
  return F.map((v, d) => (L.lost[d] ? NaN : v));
}

/** Names of the components as they appear in the scalars F_<id>_<component>. */
export const forceAxes = (m: Mesh): string[] => (m.axisym ? ['r', 'z'] : ['x', 'y', 'z'].slice(0, m.dim));
export const forceUnit = (m: Mesh): string => (m.dim === 2 && !m.axisym ? 'N/m' : 'N');
