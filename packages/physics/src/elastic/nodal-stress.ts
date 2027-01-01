// SPDX-License-Identifier: GPL-3.0-or-later
// Stresses at the cell nodes of a 3D solid without new arrays per point (the general way is cellStress in index.ts).
// Same operations in the same order, so the same bits: a term that is a product with 0 is left out, which changes no sum
// that starts at +0. Test: nodal-stress.test.ts.
import { gatherX, physGrad, shapeTable, type ShapeTable } from '../common/lagrange.ts';
import { NPC, nCells, nNodes } from '../common/mesh.ts';
import { freeStrainAt } from './strain.ts';
import { lawOf } from './crystal.ts';
import { refNodes, type ElasticProblem } from './index.ts';

/** Node averages and the values at the nodes of each cell ((cell k + a) 6 + j; NaN for cells outside the physics). */
export function nodalStress3(p: ElasticProblem, u: Float64Array, mask: Uint8Array): { nodal: Float64Array; element: Float64Array } {
  const m = p.mesh, type = m.cells.type, k = NPC[type], nn = nNodes(m), nc = nCells(m), conn = m.cells.conn, ref = refNodes(type);
  const t: ShapeTable = shapeTable(type, { dim: 3, n: ref.length, pts: Float64Array.from(ref.flat()), wts: new Float64Array(ref.length).fill(1) });
  const acc = new Float64Array(6 * nn), cnt = new Float64Array(nn), el = new Float64Array(6 * nc * k).fill(NaN), X = new Float64Array(3 * k), G = new Float64Array(3 * k), eps = new Float64Array(6), s = new Float64Array(6), U = new Float64Array(3 * k);
  const th = p.thermal;
  for (let e = 0; e < nc; e++) {
    if (!mask[e]) continue;
    gatherX(m.nodes, 3, conn, e, k, X); gatherX(u, 3, conn, e, k, U);
    const law = lawOf(p.crystal, '3d', e), E = p.E[e]!, nu = p.nu[e]!, lam = (E * nu) / ((1 + nu) * (1 - 2 * nu)), mu = E / (2 * (1 + nu)), dia = lam + 2 * mu;
    for (let q = 0; q < k; q++) {
      physGrad(t, q, X, 3, G);
      let a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0, a5 = 0;
      for (let a = 0; a < 3 * k; a += 3) {
        const gx = G[a]!, gy = G[a + 1]!, gz = G[a + 2]!, x = U[a]!, y = U[a + 1]!, z = U[a + 2]!;
        a0 += gx * x; a1 += gy * y; a2 += gz * z; a3 += gz * y; a3 += gy * z; a4 += gz * x; a4 += gx * z; a5 += gy * x; a5 += gx * y;
      }
      let dT = 0; if (th) { for (let a = 0; a < k; a++) dT += t.N[q * k + a]! * th.T[conn[k * e + a]!]!; dT -= th.Tref; }
      const e1 = p.strains ? freeStrainAt(p.strains, conn, k, e, t.N, q * k) : 0;
      if (law) {
        const e0 = (th ? th.alpha[e]! * dT : 0) + e1; eps[0] = a0; eps[1] = a1; eps[2] = a2; eps[3] = a3; eps[4] = a4; eps[5] = a5;
        for (let i = 0; i < 6; i++) { let v = -law.beta[i]! * e0; for (let j = 0; j < 6; j++) v += law.D[6 * i + j]! * eps[j]!; s[i] = v; }
      } else {
        const eth = (th ? th.alpha[e]! : 0) * dT; a0 -= eth; a1 -= eth; a2 -= eth; if (e1) { a0 -= e1; a1 -= e1; a2 -= e1; }
        s[0] = 0 + dia * a0 + lam * a1 + lam * a2; s[1] = 0 + lam * a0 + dia * a1 + lam * a2; s[2] = 0 + lam * a0 + lam * a1 + dia * a2; s[3] = 0 + mu * a3; s[4] = 0 + mu * a4; s[5] = 0 + mu * a5;
      }
      const v = conn[k * e + q]!, o = 6 * (k * e + q);
      for (let j = 0; j < 6; j++) { acc[6 * v + j]! += s[j]!; el[o + j] = s[j]!; }
      cnt[v]!++;
    }
  }
  for (let v = 0; v < nn; v++) if (cnt[v]) for (let j = 0; j < 6; j++) acc[6 * v + j]! /= cnt[v]!;
  return { nodal: acc, element: el };
}

/** von Mises and principal stresses (descending) of n stresses xx yy zz yz xz xy; as symEig3 in index.ts. */
export function invariants3(sig: Float64Array, n: number, mises: Float64Array, s1: Float64Array, s2: Float64Array, s3: Float64Array): void {
  for (let i = 0; i < n; i++) {
    const o = 6 * i, xx = sig[o]!, yy = sig[o + 1]!, zz = sig[o + 2]!, yz = sig[o + 3]!, xz = sig[o + 4]!, xy = sig[o + 5]!;
    mises[i] = Math.sqrt(0.5 * ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2) + 3 * (yz ** 2 + xz ** 2 + xy ** 2));
    const p1 = xy * xy + xz * xz + yz * yz, qm = (xx + yy + zz) / 3;
    if (p1 <= 1e-30 * (qm * qm + 1e-300)) { const t = [xx, yy, zz].sort((a, b) => b - a); s1[i] = t[0]!; s2[i] = t[1]!; s3[i] = t[2]!; continue; }
    const p2 = (xx - qm) ** 2 + (yy - qm) ** 2 + (zz - qm) ** 2 + 2 * p1, pp = Math.sqrt(p2 / 6);
    const b0 = (xx - qm) / pp, b1 = xy / pp, b2 = xz / pp, b4 = (yy - qm) / pp, b5 = yz / pp, b8 = (zz - qm) / pp;
    const det = b0 * (b4 * b8 - b5 * b5) - b1 * (b1 * b8 - b5 * b2) + b2 * (b1 * b5 - b4 * b2), r = Math.max(-1, Math.min(1, det / 2)), phi = Math.acos(r) / 3;
    const e1 = qm + 2 * pp * Math.cos(phi), e3 = qm + 2 * pp * Math.cos(phi + (2 * Math.PI) / 3);
    s1[i] = e1; s2[i] = 3 * qm - e1 - e3; s3[i] = e3;
  }
}
