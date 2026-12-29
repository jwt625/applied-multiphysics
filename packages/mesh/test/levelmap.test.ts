// SPDX-License-Identifier: GPL-3.0-or-later
// Level maps of a layer stack (leaning walls): exact volumes and areas of a truncated pyramid and a wedge, names and
// cells unchanged, curved walls carried along, refusals that name the place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh } from '@amp/spec/types';
import { meshFromSpec } from '../src/spec.ts';

const spec = (map: unknown, more: { features?: unknown[]; layers?: unknown[]; hmax?: string } = {}) => ({
  schema: 'amp-spec/0', id: 'm', title: 'm', geometry: { dim: 3, features: [...(more.features ?? [{ id: 'box', type: 'rect', settings: { center: ['0 mm', '0 mm'], size: ['2 mm', '1 mm'] } }]),
    { id: 'st', type: 'extrude', settings: { layers: more.layers ?? [{ id: 'low', thickness: '1 mm', sketch: ['box'] }, { id: 'horn', thickness: '3 mm', sketch: ['box'] }], ...(map ? { map } : {}) } }] },
  materials: [], physics: [], studies: [], mesh: { size: { hmax: more.hmax ?? '0.5 mm' } },
});
const mesh = (map: unknown, more = {}, order: 1 | 2 = 1) => meshFromSpec(spec(map, more), { order });
/** Volume of the straight cells by domain id, mm^3. */
const volume = (m: Mesh, id: string): number => {
  const npe = m.cells.type === 'tet10' ? 10 : 4, X = m.nodes; let s = 0;
  for (let c = 0; c < m.cells.domain.length; c++) if (m.entities.domains[m.cells.domain[c]!]!.id === id) {
    const v = [0, 1, 2, 3].map((i) => 3 * m.cells.conn[npe * c + i]!), e = (i: number, d: number) => (X[v[i]! + d]! - X[v[0]! + d]!) * 1e3;
    s += (e(1, 0) * (e(2, 1) * e(3, 2) - e(2, 2) * e(3, 1)) - e(1, 1) * (e(2, 0) * e(3, 2) - e(2, 2) * e(3, 0)) + e(1, 2) * (e(2, 0) * e(3, 1) - e(2, 1) * e(3, 0))) / 6;
  }
  return s;
};
/** Largest distance of the nodes of a wall from the plane through three of its corners, and its area; mm. */
const wall = (m: Mesh, id: string): { off: number; area: number } => {
  const npf = m.facets.type === 'tri6' ? 6 : 3, X = m.nodes, P = (n: number) => [0, 1, 2].map((d) => X[3 * n + d]! * 1e3), all: number[][] = []; let area = 0, N = [0, 0, 0], O = [0, 0, 0];
  for (let f = 0; f < m.facets.boundary.length; f++) if (m.entities.boundaries[m.facets.boundary[f]!]!.id === id) {
    const q = Array.from({ length: npf }, (_, i) => P(m.facets.conn[npf * f + i]!)); all.push(...q);
    const u = q[1]!.map((v, d) => v - q[0]![d]!), w = q[2]!.map((v, d) => v - q[0]![d]!), n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!], l = Math.hypot(...n);
    area += l / 2; N = n.map((v) => v / l); O = q[0]!;
  }
  return { off: Math.max(...all.map((p) => Math.abs(p.reduce((s, v, d) => s + (v - O[d]!) * N[d]!, 0)))), area };
};

test('a widened level turns a box into a truncated pyramid: volume, plates and names', () => {
  // 2 x 1 mm at the throat, 6 x 4 mm at the mouth, 3 mm long
  const map = [{ at: 'horn.top', x: [['-1 mm', '-3 mm'], ['1 mm', '3 mm']], y: [['-0.5 mm', '-2 mm'], ['0.5 mm', '2 mm']] }];
  for (const order of [1, 2] as const) {
    const m = mesh(map, {}, order), flat = mesh(null, {}, order);
    // integral of (2 + 4 t)(1 + 3 t) dz over 3 mm; the lower layer stays 2 x 1 x 1
    assert.ok(Math.abs(volume(m, 'dom:box.horn') / (3 * (2 + 5 + 4)) - 1) < 1e-12 && Math.abs(volume(m, 'dom:box.low') / 2 - 1) < 1e-12);
    const r = wall(m, 'bnd:box.right.horn'); // trapezoid 1 and 4 mm, slant height sqrt(3^2 + 2^2)
    assert.ok(r.off < 1e-12 && Math.abs(r.area / (2.5 * Math.sqrt(13)) - 1) < 1e-12);
    assert.deepEqual([...m.cells.conn], [...flat.cells.conn]); assert.deepEqual(m.entities, flat.entities); assert.notEqual(m.hash, flat.hash);
  }
});

test('a level that rises along x gives a wedge; a map that moves nothing changes no byte', () => {
  const m = mesh([{ at: 'horn.top', z: [['-1 mm', '0 mm'], ['1 mm', '1.5 mm']] }], {}, 2);
  assert.ok(Math.abs(volume(m, 'dom:box.horn') / (2 * (3 + 0.75)) - 1) < 1e-12);
  const lid = wall(m, 'bnd:box.horn.top'); assert.ok(lid.off < 1e-12 && Math.abs(lid.area / Math.hypot(2, 1.5) - 1) < 1e-12);
  assert.equal(mesh([{ at: 'horn.top', x: [['-1 mm', '-1 mm'], ['1 mm', '1 mm']] }], {}, 2).hash, mesh(null, {}, 2).hash);
});

test('a leaning round wall keeps its curve: slanted cylinder', () => {
  const round = { features: [{ id: 'pin', type: 'circle', settings: { center: ['0 mm', '0 mm'], radius: '1 mm' } }], layers: [{ id: 'a', thickness: '2 mm', sketch: ['pin'] }], hmax: '0.6 mm' };
  const m = mesh([{ at: 'a.top', x: [['0 mm', '0.7 mm']] }], round, 2);
  for (let f = 0; f < m.facets.boundary.length; f++) if (m.entities.boundaries[m.facets.boundary[f]!]!.id === 'bnd:pin.edge.a') for (let i = 0; i < 6; i++) {
    const n = 3 * m.facets.conn[6 * f + i]!, z = m.nodes[n + 2]!; assert.ok(Math.abs(Math.hypot(m.nodes[n]! - 0.35 * z, m.nodes[n + 1]!) * 1e3 - 1) < 2e-3);
  }
});

test('a level much narrower than the next one in one direction: more cells along the height, none turned over', () => {
  for (const order of [1, 2] as const) {
    // a tip: 2 mm wide at the bottom, 0.1 mm at the top, 1 mm deep throughout
    const m = mesh([{ at: 'horn.top', x: [['-1 mm', '-0.05 mm'], ['1 mm', '0.05 mm']] }], { hmax: '0.3 mm', layers: [{ id: 'low', thickness: '1 mm', nz: 2, sketch: ['box'] }, { id: 'horn', thickness: '3 mm', nz: 1, sketch: ['box'] }] }, order);
    assert.equal(m.quality!.nInverted, 0);
    assert.ok(Math.abs(volume(m, 'dom:box.horn') / (3 * 1.05) - 1) < 1e-12 && Math.abs(volume(m, 'dom:box.low') / 2 - 1) < 1e-12);
    assert.match(m.warnings!.join(), /layer 'horn' changes its width so much under the level map of 'horn\.top' that .* it has \d+ cells along its height instead of 1/);
    // the layer without a map keeps its two cells
    const z = new Set<number>(); for (let i = 2; i < m.nodes.length; i += 3) if (m.nodes[i]! < 1e-3 - 1e-9) z.add(Math.round(m.nodes[i]! * 1e9));
    assert.equal(z.size, order === 1 ? 2 : 4);
  }
  // a gentle change keeps the cells that were asked for
  assert.equal((mesh([{ at: 'horn.top', x: [['-1 mm', '-1.5 mm'], ['1 mm', '1.5 mm']] }], {}, 1).warnings ?? []).filter((w) => /changes its width/.test(w)).length, 0);
  // round, five times as wide in one direction: the curved cells stay the right way round too
  const round = { features: [{ id: 'pin', type: 'circle', settings: { center: ['0 mm', '0 mm'], radius: '1 mm' } }], layers: [{ id: 'a', thickness: '2 mm', nz: 1, sketch: ['pin'] }], hmax: '0.5 mm' };
  const r = mesh([{ at: 'a.top', x: [['-1 mm', '-5 mm'], ['1 mm', '5 mm']] }], round, 2);
  assert.ok(r.quality!.nInverted === 0 && r.quality!.minJacobianRatioP2! > 0);
});

test('refusals name the level and the place', () => {
  assert.throws(() => mesh([{ at: 'horn.top', x: [['-1 mm', '-1 mm'], ['0.3 mm', '0.5 mm'], ['1 mm', '1 mm']] }]), /level 'horn\.top' bends at x = 0\.3 mm, but no line of the sketches runs there/);
  assert.throws(() => mesh([{ at: 'horn.top', x: [['-1 mm', '1 mm'], ['1 mm', '-1 mm']] }]), /the pairs of x must rise in the drawn and in the moved position \(no folding\)/);
  assert.throws(() => mesh([{ at: 'horn.top', z: [['-1 mm', '0 mm'], ['1 mm', '-4 mm']] }]), /layer 'horn' is turned inside out near \(.*\) by the level map of 'horn\.top', also with 32 times as many cells/);
  assert.throws(() => mesh([{ at: 'roof.top', z: [['0 mm', '1 mm']] }]), /there is no layer 'roof'/);
});

test('a stack along x or y is the stack along z, turned: volumes, names, cells and a leaning wall', () => {
  const map = [{ at: 'horn.top', x: [['-1 mm', '-3 mm'], ['1 mm', '3 mm']], y: [['-0.5 mm', '-2 mm'], ['0.5 mm', '2 mm']] }];
  const turned = (axis: string, order: 1 | 2) => { const s = spec(map) as any; s.geometry.features.at(-1).settings.axis = axis; return meshFromSpec(s, { order }); };
  for (const order of [1, 2] as const) {
    const z = mesh(map, {}, order);
    // sketch x, sketch y and the stack along these axes of the model; a turn, no mirror image: volumes stay positive
    for (const [axis, to] of [['x', [1, 2, 0]], ['y', [2, 0, 1]]] as const) {
      const m = turned(axis, order);
      assert.ok(m.nodes.every((_, i) => m.nodes[i - (i % 3) + to[i % 3]!] === z.nodes[i]));
      assert.deepEqual([...m.cells.conn], [...z.cells.conn]); assert.deepEqual(m.entities, z.entities); assert.notEqual(m.hash, z.hash);
      assert.ok(Math.abs(volume(m, 'dom:box.horn') / 33 - 1) < 1e-12); assert.ok(wall(m, 'bnd:box.right.horn').off < 1e-12);
    }
    assert.equal(turned('z', order).hash, z.hash);
  }
});
