// SPDX-License-Identifier: GPL-3.0-or-later
// Mesh adapter and reference tables shared by the cavity solver (index.ts) and the driven solver (driven.ts).

import type { Mesh } from '@amp/spec/types';
import { ndBasis, curlOf, pairIndex, evalVector, TET_EDGES } from '@amp/core/fem/hcurl';
import { NPC, nCells } from '../common/mesh.ts';
import { tetRule } from '../common/quad.ts';
import { shapeTable } from '../common/lagrange.ts';

/** Speed of light in vacuum, exact by the SI definition of the metre (CODATA 2018). */
export const C0 = 299792458;

// ------------------------------------------------------------------------------------------------- mesh adapter

export interface HcurlMesh {
  nodes: Float64Array; nNodes: number; tets: Int32Array; nTets: number; edges: Int32Array; nEdges: number;
  tetEdges: Int32Array; edgeIndex: (a: number, b: number) => number | undefined;
  /** tet10 geometry nodes per tet in VTK order of the sorted vertices (null for tet4 meshes) */
  geo10: Int32Array | null;
  /** cell index of every tet (same order as the C2 mesh) */
  curved: Uint8Array;
}

/** APA em3d mesh shape (DevLog-002 contract request 3) from a C2 tet4 / tet10 mesh: vertices sorted per tet. */
export function toHcurlMesh(m: Mesh, curvedTol = 1e-9): HcurlMesh {
  if (m.dim !== 3 || (m.cells.type !== 'tet4' && m.cells.type !== 'tet10')) throw new Error(`the 3D wave solver needs a mesh of tetrahedra (got ${m.cells.type})`);
  const k = NPC[m.cells.type], nT = nCells(m), nN = m.nodes.length / 3;
  const tets = new Int32Array(4 * nT);
  const geo10 = m.cells.type === 'tet10' ? new Int32Array(10 * nT) : null;
  const curved = new Uint8Array(nT);
  const map = new Map<number, number>();
  const edges: number[] = [];
  const tetEdges = new Int32Array(6 * nT);
  const key = (a: number, b: number) => (a < b ? a * nN + b : b * nN + a);
  const VTK_E: Array<[number, number]> = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]];
  const perm = [0, 1, 2, 3];
  for (let t = 0; t < nT; t++) {
    const v = [0, 1, 2, 3].map((i) => m.cells.conn[k * t + i]!);
    perm.sort((i, j) => v[i]! - v[j]!);
    for (let i = 0; i < 4; i++) tets[4 * t + i] = v[perm[i]!]!;
    for (let e = 0; e < 6; e++) {
      const [i, j] = TET_EDGES[e] as [number, number];
      const a = tets[4 * t + i]!, b = tets[4 * t + j]!;
      const kk = key(a, b);
      let id = map.get(kk);
      if (id === undefined) { id = edges.length / 2; map.set(kk, id); edges.push(a, b); }
      tetEdges[6 * t + e] = id;
    }
    if (geo10) {
      // original mid node of the original local edge (p, q)
      const midOrig = (p: number, q: number) => {
        const e = VTK_E.findIndex(([x, y]) => (x === p && y === q) || (x === q && y === p));
        return m.cells.conn[k * t + 4 + e]!;
      };
      for (let i = 0; i < 4; i++) geo10[10 * t + i] = tets[4 * t + i]!;
      VTK_E.forEach(([i, j], e) => { geo10[10 * t + 4 + e] = midOrig(perm[i]!, perm[j]!); });
      for (let e = 0; e < 6; e++) {
        const [i, j] = VTK_E[e]!;
        const a = geo10[10 * t + i]!, b = geo10[10 * t + j]!, c = geo10[10 * t + 4 + e]!;
        let dev = 0, len = 0;
        for (let d = 0; d < 3; d++) {
          dev += (m.nodes[3 * c + d]! - 0.5 * (m.nodes[3 * a + d]! + m.nodes[3 * b + d]!)) ** 2;
          len += (m.nodes[3 * a + d]! - m.nodes[3 * b + d]!) ** 2;
        }
        if (Math.sqrt(dev) > curvedTol * Math.sqrt(len)) curved[t] = 1;
      }
    }
  }
  if (geo10) refuseTurned(m.nodes, geo10, curved);
  return {
    nodes: m.nodes, nNodes: nN, tets, nTets: nT, edges: Int32Array.from(edges), nEdges: edges.length / 2, tetEdges,
    edgeIndex: (a, b) => map.get(key(a, b)), geo10, curved,
  };
}

/** The matrices take |det J|, since sorted vertices give either sign: a curved cell whose sign changes inside would pass unseen. */
function refuseTurned(X: Float64Array, geo10: Int32Array, curved: Uint8Array): void {
  const rule = tetRule(4), { dN } = shapeTable('tet10', rule), J = new Float64Array(9);
  for (let t = 0; t < curved.length; t++) {
    if (!curved[t]) continue;
    let up = false, down = false;
    for (let q = 0; q < rule.n; q++) {
      J.fill(0);
      for (let a = 0; a < 10; a++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) J[3 * r + c]! += X[3 * geo10[10 * t + a]! + r]! * dN[(q * 10 + a) * 3 + c]!;
      const det = J[0]! * (J[4]! * J[8]! - J[5]! * J[7]!) - J[1]! * (J[3]! * J[8]! - J[5]! * J[6]!) + J[2]! * (J[3]! * J[7]! - J[4]! * J[6]!);
      if (det > 0) up = true; else down = true;
    }
    if (up && down) throw new Error(`em3d: a curved side turns a mesh cell over near (${[0, 1, 2].map((d) => Number(X[3 * geo10[10 * t]! + d]!.toPrecision(4))).join(', ')}) m; use smaller cells along the curved walls there`);
  }
}

/**
 * Values at the nodes of each cell, 3 per node, brought in place from the order of the solver (sorted vertices) to that of
 * `mesh.cells.conn`, in which `FieldData.elementNodal` is read. Once per array: a second call would mix them up.
 */
export function inCellOrder(m: Mesh, hm: HcurlMesh, ...arrays: Float64Array[]): void {
  const k = NPC[m.cells.type], own = hm.geo10 ?? hm.tets, conn = m.cells.conn, from = new Int32Array(k), was = new Float64Array(3 * k);
  for (let t = 0; t < hm.nTets; t++) {
    let same = true;
    for (let a = 0; a < k; a++) { const v = conn[k * t + a]!; let b = 0; while (own[k * t + b] !== v) b++; from[a] = b; if (a !== b) same = false; }
    if (same) continue;
    for (const x of arrays) { was.set(x.subarray(3 * k * t, 3 * k * (t + 1))); for (let a = 0; a < k; a++) for (let d = 0; d < 3; d++) x[3 * (k * t + a) + d] = was[3 * from[a]! + d]!; }
  }
}

// ------------------------------------------------------------------------------------------ curved element tables

export interface RefTables { nq: number; nb: number; w: Float64Array; Nref: Float64Array; Cref: Float64Array; dN: Float64Array }
const refCache = new Map<string, RefTables>();

/** Reference ND basis values and curls (nq x nb x 3) and tet10 shape derivatives (nq x 10 x 3) on a tet rule. */
export function refTables(order: 1 | 2, nGauss: number): RefTables {
  const key = `${order}:${nGauss}`;
  const hit = refCache.get(key);
  if (hit) return hit;
  const rule = tetRule(nGauss);
  const B = ndBasis(order, 4) as unknown[][];
  const C = B.map((f) => curlOf(f, 4) as Array<[number, number[], number]>);
  const gRef = Float64Array.from([-1, -1, -1, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const { pairs } = pairIndex(4) as unknown as { pairs: Array<[number, number]> };
  const cr = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
  const X = pairs.map(([k, m]) => cr(Array.from(gRef.subarray(3 * k, 3 * k + 3)), Array.from(gRef.subarray(3 * m, 3 * m + 3))));
  const nq = rule.n, nb = B.length;
  const Nref = new Float64Array(nq * nb * 3), Cref = new Float64Array(nq * nb * 3);
  const out = new Float64Array(3);
  for (let q = 0; q < nq; q++) {
    const x = rule.pts[3 * q]!, y = rule.pts[3 * q + 1]!, z = rule.pts[3 * q + 2]!;
    const l = [1 - x - y - z, x, y, z];
    for (let a = 0; a < nb; a++) {
      evalVector(B[a], l, gRef, 3, out);
      Nref.set(out, 3 * (q * nb + a));
      let c0 = 0, c1 = 0, c2 = 0;
      for (const [c, al, p] of C[a]!) {
        let v = c;
        al.forEach((ak, kk) => { if (ak) v *= l[kk]! ** ak; });
        c0 += v * X[p]![0]!; c1 += v * X[p]![1]!; c2 += v * X[p]![2]!;
      }
      Cref[3 * (q * nb + a)] = c0; Cref[3 * (q * nb + a) + 1] = c1; Cref[3 * (q * nb + a) + 2] = c2;
    }
  }
  const t10 = shapeTable('tet10', rule);
  const r = { nq, nb, w: rule.wts, Nref, Cref, dN: t10.dN };
  refCache.set(key, r);
  return r;
}
