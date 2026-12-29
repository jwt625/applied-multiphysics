// SPDX-License-Identifier: GPL-3.0-or-later
// Tension of a stretched surface in a driven solid. A film under the same tension T (force per length) in every direction
// resists being tilted: a small motion u of its surface adds the energy 1/2 T int sum_i |grad_s u_i|^2 dS, with grad_s the
// gradient along the surface. This is the stiffness that the pre-stress T / h of a film of thickness h gives it. Mass and
// bending of the film come from the solid that is drawn. In 2D the surface is a line and T the force per length out of
// the plane. The tension does no work of its own and has no loss.

import type { Mesh } from '@amp/spec/types';
import { nFacets, facetsOn } from '../common/mesh.ts';
import { cellOrder, facetTable } from '../common/scalar.ts';
import { facetJac, gatherX } from '../common/lagrange.ts';
import { facetCells, slotOf } from './assemble.ts';
import type { Csr } from '../common/scalar.ts';

export interface SurfaceTension { id: string; select: string[]; T: number }

/** Adds the tension to K over the unknowns map[node * nComp + d]; `solid`: cells that move, `open`: cells of an absorbing layer. */
export function addTension(m: Mesh, list: readonly SurfaceTension[], solid: Uint8Array, open: (cell: number) => boolean, map: Int32Array, nComp: number, pat: Csr, K: Float64Array): void {
  if (!list.length) return;
  const dim = m.dim, fc = facetCells(m, solid), tf = facetTable(m, 2 * cellOrder(m) + 2), kf = tf.nn, X = new Float64Array(kf * dim), G = new Float64Array(kf * dim), Ke = new Float64Array(kf * kf), of = new Int32Array(nFacets(m)).fill(-1);
  list.forEach((b, i) => {
    for (const f of facetsOn(m, b.select)) {
      if (of[f]! >= 0) throw new Error(`elastic: '${b.id}' and '${list[of[f]!]!.id}' put a tension on the same face; keep one of them`);
      of[f] = i;
      if (fc[f]! < 0) throw new Error(`elastic: the tension '${b.id}' is not on the solid`);
      if (open(fc[f]!)) throw new Error(`elastic: the tension '${b.id}' runs into an absorbing layer; end the stretched face before it`);
      gatherX(m.nodes, dim, m.facets.conn, f, kf, X); Ke.fill(0);
      for (let q = 0; q < tf.rule.n; q++) {
        const w = facetJac(tf, q, X, dim) * tf.rule.wts[q]!;
        G.fill(0);
        if (dim === 2) {
          let tx = 0, ty = 0;
          for (let a = 0; a < kf; a++) { const g = tf.dN[q * kf + a]!; tx += X[2 * a]! * g; ty += X[2 * a + 1]! * g; }
          const L2 = tx * tx + ty * ty;
          for (let a = 0; a < kf; a++) { const g = tf.dN[q * kf + a]! / L2; G[2 * a] = g * tx; G[2 * a + 1] = g * ty; }
        } else {
          const t1 = [0, 0, 0], t2 = [0, 0, 0], o = q * kf * 2;
          for (let a = 0; a < kf; a++) for (let d = 0; d < 3; d++) { t1[d]! += X[3 * a + d]! * tf.dN[o + 2 * a]!; t2[d]! += X[3 * a + d]! * tf.dN[o + 2 * a + 1]!; }
          const dot = (p: number[], r: number[]) => p[0]! * r[0]! + p[1]! * r[1]! + p[2]! * r[2]!, g11 = dot(t1, t1), g22 = dot(t2, t2), g12 = dot(t1, t2), det = g11 * g22 - g12 * g12;
          for (let a = 0; a < kf; a++) { const u = tf.dN[o + 2 * a]!, v = tf.dN[o + 2 * a + 1]!, a1 = (g22 * u - g12 * v) / det, a2 = (g11 * v - g12 * u) / det; for (let d = 0; d < 3; d++) G[3 * a + d] = a1 * t1[d]! + a2 * t2[d]!; }
        }
        for (let a = 0; a < kf; a++) for (let c = 0; c < kf; c++) { let s = 0; for (let d = 0; d < dim; d++) s += G[dim * a + d]! * G[dim * c + d]!; Ke[a * kf + c]! += b.T * w * s; }
      }
      for (let a = 0; a < kf; a++) for (let c = 0; c < kf; c++) for (let d = 0; d < dim; d++) {
        const i = map[nComp * m.facets.conn[kf * f + a]! + d]!, j = map[nComp * m.facets.conn[kf * f + c]! + d]!;
        if (i >= 0 && j >= 0) K[slotOf(pat, i, j)]! += Ke[a * kf + c]!;
      }
    }
  });
}
