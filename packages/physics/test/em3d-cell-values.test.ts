// SPDX-License-Identifier: GPL-3.0-or-later
// Values per cell of driven 3D waves (FieldData.elementNodal) stand in the node order of mesh.cells.conn, whatever that
// order is. The solver sorts the corners of every cell; the cells here list theirs in other orders.
// TE10 in a WR-10 guide: E = y sin(pi x / a) exp(-j beta z), H from curl E = -j w mu0 H.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh } from '@amp/spec/types';
import { boxMesh } from '../src/common/mesh.ts';
import { C0, ETA0, drive } from './em3d-common.ts';

const a = 2.54e-3, b = 1.27e-3, L = 2e-3, f = 95e9, k0 = (2 * Math.PI * f) / C0, beta = Math.sqrt(k0 * k0 - (Math.PI / a) ** 2), wmu = k0 * ETA0;
const bcs = [{ id: 'w', type: 'pec', select: ['xmin', 'xmax', 'ymin', 'ymax'].map((s) => `bnd:box.${s}`) }, { id: 'p1', type: 'port', select: ['bnd:box.zmin'], settings: {} }, { id: 'p2', type: 'port', select: ['bnd:box.zmax'], settings: {} }];
const MID = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] as const, EVEN = [[0, 1, 2, 3], [1, 2, 0, 3], [2, 0, 1, 3], [1, 0, 3, 2], [3, 2, 1, 0], [2, 3, 0, 1], [3, 0, 2, 1], [0, 3, 1, 2]] as const;

/** A guide whose cells begin at different corners (even orders, so that no cell is turned inside out); `half`: the cells beyond z = L / 2 are a domain of their own. */
function guide(cell: 'tet4' | 'tet10', half: boolean): Mesh {
  const m = boxMesh({ x: [0, a], y: [0, b], z: [0, L], nx: 6, ny: 4, nz: 6, cell }), k = cell === 'tet10' ? 10 : 4, conn = m.cells.conn, nT = conn.length / k;
  for (let t = 0; t < nT; t++) {
    const was = Array.from(conn.subarray(k * t, k * (t + 1))), p = EVEN[t % EVEN.length]!;
    p.forEach((v, i) => { conn[k * t + i] = was[v]!; });
    if (k === 10) MID.forEach(([i, j], e) => { const x = p[i]!, y = p[j]!; conn[k * t + 4 + e] = was[4 + MID.findIndex(([u, v]) => (u === x && v === y) || (u === y && v === x))]!; });
    if (half) m.cells.domain[t] = [0, 1, 2, 3].reduce((s, i) => s + m.nodes[3 * conn[k * t + i]! + 2]! / 4, 0) > L / 2 ? 1 : 0;
  }
  if (half) m.entities.domains.push({ ...m.entities.domains[0]!, id: 'dom:far' });
  return m;
}
const field = (s: Awaited<ReturnType<typeof drive>>, name: string) => s.fields.find((x) => x.name === name) as { data: Float64Array; elementNodal?: Float64Array };
/** Largest |value of a cell at its node - value at that node| over the largest of `of`. */
const apart = (m: Mesh, v: Float64Array, at: (node: number, d: number) => number, comps = [0, 1, 2], use: (node: number) => boolean = () => true): number => {
  let e = 0; m.cells.conn.forEach((n, q) => { if (use(n)) for (const d of comps) e = Math.max(e, Math.abs(v[3 * q + d]! - at(n, d))); });
  return e;
};

for (const cell of ['tet4', 'tet10'] as const) {
  test(`${cell}: H in every cell against its nodal mean and against TE10`, async () => {
    const m = guide(cell, false), k = cell === 'tet10' ? 10 : 4, s = await drive({ mesh: m, f, bcs }), H = ['H_re', 'H_im'].map((n) => field(s, n)), E = ['E_re', 'E_im'].map((n) => field(s, n).data), x = m.nodes;
    let sorted = 0; for (let t = 0; t < m.cells.conn.length / k; t++) { const c = m.cells.conn.subarray(k * t, k * t + 4); if (c[0]! < c[1]! && c[1]! < c[2]! && c[2]! < c[3]!) sorted++; }
    assert.ok(sorted < m.cells.conn.length / k / 4, 'the cells are not sorted');
    const mid = x.findIndex((_, i) => i % 3 === 0 && Math.abs(x[i]! - a / 2) + Math.abs(x[i + 1]! - b / 2) + Math.abs(x[i + 2]!) < 1e-9) / 3, e0 = [E[0]![3 * mid + 1]!, E[1]![3 * mid + 1]!], size = Math.hypot(e0[0]!, e0[1]!) * beta / wmu;
    // e = e0 exp(-j beta z); H_x = -beta / (w mu0) sin(pi x / a) e, H_z = j (pi / a) / (w mu0) cos(pi x / a) e
    const exact = (part: number) => (n: number, d: number): number => {
      const c = Math.cos(beta * x[3 * n + 2]!), i = -Math.sin(beta * x[3 * n + 2]!), re = e0[0]! * c - e0[1]! * i, im = e0[0]! * i + e0[1]! * c, u = (Math.PI * x[3 * n]!) / a;
      return d === 0 ? (-beta / wmu) * Math.sin(u) * (part ? im : re) : d === 2 ? (Math.PI / a / wmu) * Math.cos(u) * (part ? re : -im) : 0;
    };
    H.forEach((h, part) => {
      const mean = apart(m, h.elementNodal!, (n, d) => h.data[3 * n + d]!) / size, theory = apart(m, h.elementNodal!, exact(part)) / size;
      // 0.08 and 0.10 with these cells; 0.52 and 0.51 in the order of the solver
      assert.ok(mean < 0.12 && theory < 0.12, `nodal mean ${mean}, theory ${theory}`);
    });
  });

  test(`${cell}: E at an interface of two media, tangential part equal on both sides`, async () => {
    const m = guide(cell, true), s = await drive({ mesh: m, f, bcs, materials: { slab: { eps_r: 4, mu_r: 1 } }, on: { 'dom:far': 'slab' } }), E = field(s, 'E_re'), I = field(s, 'E_im'), x = m.nodes;
    const size = Math.max(...E.data.map(Math.abs)), on = (n: number) => Math.abs(x[3 * n + 2]! - L / 2) < 1e-9;
    for (const F of [E, I]) {
      const wall = apart(m, F.elementNodal!, (n, d) => F.data[3 * n + d]!, [0, 1], on) / size, all = apart(m, F.elementNodal!, (n, d) => F.data[3 * n + d]!) / size;
      // 0.04 and 0.05; 0.51 in the order of the solver
      assert.ok(wall < 0.06 && all < 0.06, `interface ${wall}, everywhere ${all}`);
    }
  });
}
