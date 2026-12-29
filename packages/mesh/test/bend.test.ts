// SPDX-License-Identifier: GPL-3.0-or-later
// Layer stacks bent to an arc: exact volume, faces and lengths of a ring segment, names unchanged, refusals in words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh } from '@amp/spec/types';
import { meshFromSpec } from '../src/spec.ts';

/** Strip 60 x 20 mm, two layers of 2 and 1 mm, z from 0. */
const spec = (bend: unknown, more: Record<string, unknown> = {}, hmax = '4 mm') => ({
  schema: 'amp-spec/0', id: 'm', title: 'm', geometry: { dim: 3, features: [{ id: 'strip', type: 'rect', settings: { center: ['30 mm', '10 mm'], size: ['60 mm', '20 mm'] } },
    { id: 'st', type: 'extrude', settings: { layers: [{ id: 'low', thickness: '2 mm', nz: 1, sketch: ['strip'] }, { id: 'up', thickness: '1 mm', nz: 1, sketch: ['strip'] }], ...(bend ? { bend } : {}), ...more } }] },
  materials: [], physics: [], studies: [], mesh: { size: { hmax } },
});
const mesh = (bend: unknown, order: 1 | 2 = 2, more = {}, hmax?: string): Mesh => meshFromSpec(spec(bend, more, hmax), { order });
/** Volume of a domain with curved sides (mm^3): divergence theorem on its quadratic faces would need normals, so cells: 4-point rule of the P2 map. */
const volume = (m: Mesh, id: string): number => {
  const a = 0.5854101966249685, b = 0.1381966011250105, E = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] as const, D = [[-1, -1, -1], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
  let s = 0;
  for (let c = 0; c < m.cells.domain.length; c++) if (m.entities.domains[m.cells.domain[c]!]!.id === id) for (let q = 0; q < 4; q++) {
    const L = [0, 1, 2, 3].map((i) => (i === q ? a : b)), J = Array.from({ length: 3 }, () => [0, 0, 0]);
    for (let i = 0; i < 10; i++) for (let e = 0; e < 3; e++) {
      const g = i < 4 ? (4 * L[i]! - 1) * D[i]![e]! : 4 * (L[E[i - 4]![0]]! * D[E[i - 4]![1]]![e]! + L[E[i - 4]![1]]! * D[E[i - 4]![0]]![e]!);
      for (let d = 0; d < 3; d++) J[d]![e]! += m.nodes[3 * m.cells.conn[10 * c + i]! + d]! * 1e3 * g;
    }
    const [r, t, u] = J as [number[], number[], number[]];
    s += (r[0]! * (t[1]! * u[2]! - t[2]! * u[1]!) - r[1]! * (t[0]! * u[2]! - t[2]! * u[0]!) + r[2]! * (t[0]! * u[1]! - t[1]! * u[0]!)) / 24;
  }
  return s;
};
const nodesOn = (m: Mesh, id: string): number[][] => {
  const k = m.facets.type === 'tri6' ? 6 : 3, on = new Set<number>();
  for (let f = 0; f < m.facets.boundary.length; f++) if (m.entities.boundaries[m.facets.boundary[f]!]!.id === id) for (let i = 0; i < k; i++) on.add(m.facets.conn[k * f + i]!);
  assert.ok(on.size > 3, id);
  return [...on].map((n) => [0, 1, 2].map((d) => m.nodes[3 * n + d]! * 1e3));
};

test('a strip bent to a radius is a ring segment: volumes, broad faces, end faces, names and cells', () => {
  const flat = mesh(null);
  for (const [R, level] of [[50, 0], [50, 3], [-40, 0]] as const) {
    const m = mesh({ radius: `${R} mm`, level: `${level} mm` }), a = 60 / R, zc = level + R;
    // sector of angle a between the radii R - (z - level) of the two faces, 20 mm wide
    const exact = (z0: number, z1: number) => Math.abs((a / 2) * ((zc - z0) ** 2 - (zc - z1) ** 2)) * 20;
    assert.ok(Math.abs(volume(m, 'dom:strip.low') / exact(0, 2) - 1) < 2e-5 && Math.abs(volume(m, 'dom:strip.up') / exact(2, 3) - 1) < 2e-5, `R ${R}`);
    for (const [id, z] of [['bnd:strip.low.bottom', 0], ['bnd:strip.low.top', 2], ['bnd:strip.up.top', 3]] as const) for (const p of nodesOn(m, id)) assert.ok(Math.abs(Math.hypot(p[0]!, p[2]! - zc) - Math.abs(zc - z)) < 1e-10);
    // the wide end stays where it is drawn, the far one is a plane through the centre line at the angle a
    for (const p of nodesOn(m, 'bnd:strip.left.low')) assert.ok(Math.abs(p[0]!) < 1e-12);
    for (const p of nodesOn(m, 'bnd:strip.right.low')) assert.ok(Math.abs(p[0]! * Math.cos(a) - (zc - p[2]!) * Math.sin(a)) < 1e-10);
    assert.deepEqual([...m.cells.conn], [...flat.cells.conn]); assert.deepEqual(m.entities, flat.entities); assert.notEqual(m.hash, flat.hash);
  }
});

test('a very large radius leaves the body flat; the ends of a positive radius rise', () => {
  const flat = mesh(null), m = mesh({ radius: '1e9 m' });
  assert.ok(m.nodes.every((v, i) => Math.abs(v - flat.nodes[i]!) < 1e-11));
  assert.ok(nodesOn(mesh({ radius: '50 mm' }), 'bnd:strip.right.low').every((p) => p[2]! > 25));
  assert.ok(nodesOn(mesh({ radius: '-50 mm' }), 'bnd:strip.right.low').every((p) => p[2]! < -25));
});

test('a bent stack along y is the bent stack along z, turned', () => {
  const z = mesh({ radius: '50 mm' }), y = mesh({ radius: '50 mm' }, 2, { axis: 'y' });
  assert.ok(z.nodes.every((v, i) => y.nodes[i - (i % 3) + [2, 0, 1][i % 3]!] === v));
});

test('refusals say what to change', () => {
  assert.throws(() => mesh({ radius: '2.5 mm' }), /the body reaches the centre line of the arc, 2\.5 mm from the level 0 mm; use a larger radius or a thinner body/);
  assert.throws(() => mesh({ radius: '9 mm' }), /60 mm at a radius of 9 mm is a full turn or more/);
  assert.throws(() => mesh({ radius: '0 mm' }), /the radius of bend is 0; leave bend out for a flat body/);
});
