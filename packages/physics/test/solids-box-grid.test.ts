// SPDX-License-Identifier: GPL-3.0-or-later
// Graded box grids in the solvers (DevLog-072). Reference of the condenser: conformal map of a half strip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../src/index.ts';

type Any = any;
const EPS0 = 8.8541878188e-12;
/** Complete elliptic integral K(k) by the arithmetic-geometric mean. */
const K = (k: number): number => { let a = 1, b = Math.sqrt(1 - k * k); for (let i = 0; i < 40; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)]; return Math.PI / (2 * a); };

// Box 0 < x < 8, 0 < z < 1 (m): ground below, electrode on top for x < 2, insulating elsewhere. w = cosh(pi (x + i z)) maps
// the half strip to a half plane with the electrode on (-c, -1) and the ground on (1, inf), c = cosh(2 pi). The strip ends at
// x = 8, where the field has decayed by exp(-3 pi).
const condenser = (mesh: Any): Any => ({
  schema: 'amp-spec/0', id: 'c', title: 'c', params: {},
  geometry: { dim: 3, features: [{ id: 'm', type: 'box', settings: { size: ['2 m', '1 m', '1 m'], center: ['1 m', '0.5 m', '0.5 m'] } }, { id: 'o', type: 'box', settings: { size: ['6 m', '1 m', '1 m'], center: ['5 m', '0.5 m', '0.5 m'] } }] },
  materials: [{ id: 'v', override: { eps_r: 1 }, select: ['dom:m', 'dom:o'] }],
  physics: [{ id: 'es', type: 'electrostatics', select: ['dom:m', 'dom:o'], bcs: [{ id: 'g', type: 'ground', select: ['bnd:m.zmin', 'bnd:o.zmin'] }, { id: 't', type: 'terminal', select: ['bnd:m.zmax'] }] }],
  mesh, studies: [{ id: 'st', type: 'stationary', physics: ['es'] }],
});

test('condenser with an open electrode edge: graded grid against the conformal map and against uniform grids', async () => {
  const c = Math.cosh(2 * Math.PI), l = (c - 1) / (c + 1), exact = (EPS0 * K(Math.sqrt(l))) / K(Math.sqrt(1 - l));
  const go = async (mesh: Any, hFactor = 1): Promise<{ err: number; cells: number }> => {
    const p = await prepareRun({ spec: condenser(mesh), library: null, hFactor } as Any), s: Any = await runStudy(p);
    const C = Object.entries(s.scalars).find(([k]) => /^C_/.test(k))![1] as { value: number };
    return { err: C.value / exact - 1, cells: s.mesh.cells.domain.length };
  };
  const graded = { size: { hmax: '1 m', grading: 0.3 }, refine: [{ select: ['bnd:m.xmax', 'bnd:m.zmax'], h: '0.02 m' }] };
  const g = await go(graded), g2 = await go(graded, 0.5), u1 = await go({ size: { hmax: '0.1 m' } }), u2 = await go({ size: { hmax: '0.05 m' } });
  console.log('condenser, relative error (cells): graded', g, g2, 'uniform', u1, u2);
  assert.ok(g2.cells === 8 * g.cells);
  assert.ok(Math.abs(g.err) < 5e-3 && Math.abs(g2.err) < 0.6 * Math.abs(g.err));
  assert.ok(Math.abs(g.err) < Math.abs(u2.err) && g.cells < u2.cells / 20);
});

test('elasticity on a graded box and on a box with thin cells along z: uniform stress is exact, levels nested', async () => {
  const bar = (mesh: Any): Any => ({ schema: 'amp-spec/0', id: 'b', title: 'b', params: {},
    geometry: { dim: 3, features: [{ id: 'b', type: 'box', settings: { size: ['2 m', '1 m', '1 m'], center: ['1 m', '0.5 m', '0.5 m'] } }] },
    materials: [{ id: 's', override: { E: '100 GPa', nu: 0.3 }, select: ['dom:b'] }],
    physics: [{ id: 'el', type: 'elastic', select: ['dom:b'], settings: { model: '3d' }, bcs: [...['x', 'y', 'z'].map((d) => ({ id: d, type: 'roller', select: [`bnd:b.${d}min`] })), { id: 'l', type: 'boundary-load', select: ['bnd:b.xmax'], settings: { traction: ['1 MPa', '0 Pa', '0 Pa'] } }] }],
    mesh, studies: [{ id: 'st', type: 'stationary', physics: ['el'] }] });
  const n: number[] = [];
  for (const [mesh, f] of [[{ size: { hmax: '1 m', hmaxZ: '0.25 m' } }, 1], [{ size: { hmax: '1 m' }, refine: [{ select: ['bnd:b.xmin'], h: '0.05 m' }] }, 1], [{ size: { hmax: '1 m' }, refine: [{ select: ['bnd:b.xmin'], h: '0.05 m' }] }, 0.5]] as Array<[Any, number]>) {
    const s: Any = await runStudy(await prepareRun({ spec: bar(mesh), library: null, hFactor: f } as Any));
    assert.equal(s.mesh.cells.type, 'tet10');
    n.push(s.mesh.cells.domain.length);
    for (const v of s.fields.find((x: Any) => x.name === 'sxx').data) assert.ok(Math.abs(v / 1e6 - 1) < 1e-9);
  }
  assert.equal(n[0], 6 * 2 * 4); assert.equal(n[2], 8 * n[1]!);
  const said = async (grading: number): Promise<boolean> => (await prepareRun({ spec: bar({ size: { hmax: '1 m', grading }, refine: [{ select: ['bnd:b.xmin'], h: '0.05 m' }] }), library: null } as Any) as Any).notes.some((x: string) => /acts like 0\.26/.test(x));
  assert.deepEqual([await said(0.3), await said(5)], [false, true]);
});
