// SPDX-License-Identifier: GPL-3.0-or-later
// The 3D stress loops without new arrays give the same bits as cellStress and symEig3, with heat, a further strain and a tensor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nodalStress, stressInvariants, type ElasticProblem } from '../src/elastic/index.ts';
import { invariants3, nodalStress3 } from '../src/elastic/nodal-stress.ts';
import { testBody } from '../src/gpu/solid-solve.ts';

test('3D stresses: same bits as the general way', () => {
  const { cells: M } = testBody(true), nc = M.nc, mask = new Uint8Array(nc).fill(1); mask[7] = 0;
  const C = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => M.D[6 * i + j]!)), T = Float64Array.from({ length: M.nn }, (_, i) => 300 + Math.sin(i));
  const p: ElasticProblem = { mesh: { dim: 3, nodes: M.X, cells: { type: 'tet10', conn: M.conn, domain: new Int32Array(nc) }, facets: { type: 'tri6', conn: new Int32Array(0), boundary: new Int32Array(0) }, entities: { domains: [], boundaries: [] }, hash: '' } as never, model: '3d', E: new Float64Array(nc).fill(2), nu: new Float64Array(nc).fill(0.3), crystal: { of: M.law!, C: [C] }, bcs: [],
    thermal: { alpha: new Float64Array(nc).fill(1e-5), T, Tref: 293 }, strains: [{ coef: Float64Array.from({ length: nc }, (_, e) => (e % 3) * 1e-4), X: T, ref: 299 }] };
  const u = Float64Array.from({ length: 3 * M.nn }, (_, i) => 1e-3 * Math.sin(1 + 0.37 * i));
  for (const q of [p, { ...p, thermal: undefined, strains: undefined, crystal: undefined } as never as ElasticProblem]) {
    const a = nodalStress(q, u, mask), b = nodalStress3(q, u, mask); assert.deepEqual(b.nodal, a.nodal); assert.deepEqual(b.element, a.element);
    const n = b.element.length / 6, f = (): Float64Array[] => [0, 1, 2, 3].map(() => new Float64Array(n)), x = f(), y = f();
    for (let i = 0; i < n; i++) stressInvariants(a.element, 6, 3, i, x[0]!, x[1]!, x[2]!, x[3]!); invariants3(a.element, n, y[0]!, y[1]!, y[2]!, y[3]!); assert.deepEqual(y, x);
  }
});
