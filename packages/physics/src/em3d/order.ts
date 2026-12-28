// SPDX-License-Identifier: GPL-3.0-or-later
// Fill-reducing order for edge elements on tetrahedra: nested dissection of the cells, not of the unknowns. A group of
// cells is halved by a plane through the cell centres; the unknowns shared by both halves lie on a surface of faces and
// form the separator, which is eliminated last (A. George, SIAM J. Numer. Anal. 10, 345 (1973)). Of several planes near the
// middle along x, y and z the one with the smallest separator is taken. Small groups are ordered by minimum degree.

import { amdOrder } from '@amp/core/la/sparse';
import type { Csr } from '../common/scalar.ts';

/** perm (new -> old). dofs: k unknowns per cell in the free numbering (-1 = held); centre: 3 per cell. */
export function cellDissection(pat: Csr, cells: readonly number[], dofs: Int32Array, k: number, centre: Float64Array, leaf = 48): Int32Array {
  const n = pat.n, out: number[] = [], done = new Uint8Array(n), mark = new Int32Array(n).fill(-1), loc = new Int32Array(n).fill(-1);
  let stamp = 0;
  const own = (list: readonly number[]): number[] => {
    const id = stamp++, r: number[] = [];
    for (const t of list) for (let i = 0; i < k; i++) { const d = dofs[k * t + i]!; if (d >= 0 && !done[d] && mark[d] !== id) { mark[d] = id; r.push(d); } }
    return r;
  };
  const byDegree = (nodes: number[]): number[] => {
    if (nodes.length < 3) return nodes;
    nodes.forEach((v, i) => { loc[v] = i; });
    const rowptr = new Int32Array(nodes.length + 1), cols: number[] = [];
    nodes.forEach((v, i) => { for (let p = pat.rowptr[v]!; p < pat.rowptr[v + 1]!; p++) { const w = loc[pat.colidx[p]!]!; if (w >= 0) cols.push(w); } rowptr[i + 1] = cols.length; });
    for (const v of nodes) loc[v] = -1;
    return Array.from(amdOrder({ n: nodes.length, rowptr, colidx: Int32Array.from(cols), nnz: cols.length }), (i) => nodes[i]!);
  };
  /** returns the unknowns of the group in elimination order; those already held by a separator above are marked done */
  const rec = (list: number[]): void => {
    if (list.length <= leaf) { for (const d of byDegree(own(list))) { done[d] = 1; out.push(d); } return; }
    let best: { a: number[]; b: number[]; sep: number[]; cost: number } | null = null;
    for (let ax = 0; ax < 3; ax++) {
      const s = [...list].sort((p, q) => centre[3 * p + ax]! - centre[3 * q + ax]! || p - q), m = s.length, eps = 1e-9 * (centre[3 * s[m - 1]! + ax]! - centre[3 * s[0]! + ax]!);
      if (!(eps > 0)) continue;
      // cuts at the widest gaps between centres in the middle part
      const gaps: Array<[number, number]> = [];
      for (let i = Math.floor(0.38 * m); i < Math.ceil(0.62 * m); i++) if (i > 0) { const g = centre[3 * s[i]! + ax]! - centre[3 * s[i - 1]! + ax]!; if (g > eps) gaps.push([g, i]); }
      gaps.sort((p, q) => q[0] - p[0] || Math.abs(p[1] - m / 2) - Math.abs(q[1] - m / 2));
      for (const i of [...new Set([Math.floor(m / 2), ...gaps.slice(0, 6).map((g) => g[1])])]) {
        const a = s.slice(0, i), b = s.slice(i), idA = stamp++, sep: number[] = [];
        for (const t of a) for (let j = 0; j < k; j++) { const d = dofs[k * t + j]!; if (d >= 0 && !done[d]) mark[d] = idA; }
        const idB = stamp++;
        for (const t of b) for (let j = 0; j < k; j++) { const d = dofs[k * t + j]!; if (d >= 0 && !done[d] && mark[d] === idA) { mark[d] = idB; sep.push(d); } }
        const cost = sep.length * (1 + 2 * Math.abs(i / m - 0.5));
        if (!best || cost < best.cost) best = { a, b, sep, cost };
      }
    }
    if (!best) { for (const d of byDegree(own(list))) { done[d] = 1; out.push(d); } return; }
    const { a, b, sep } = best;
    for (const d of sep) done[d] = 1;
    rec(a); rec(b);
    for (const d of sep) out.push(d);
  };
  rec([...cells]);
  if (out.length !== n) throw new Error(`emw: the elimination order covers ${out.length} of ${n} unknowns`);
  return Int32Array.from(out);
}
