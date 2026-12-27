// SPDX-License-Identifier: GPL-3.0-or-later
// Graded box grids (DevLog-072): cell sizes, growth, owners and names, nested levels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradedAxis } from '../src/boxsize.ts';
import { meshBoxes, type Box3 } from '../src/boxgrid.ts';
import { meshFromSpec } from '../src/spec.ts';

const boxes: Box3[] = [{ id: 'a', x: [0, 2], y: [0, 1], z: [0, 1] }, { id: 'b', x: [2, 5], y: [0, 1], z: [0, 1] }];
const coords = (m: { nodes: Float64Array }, d: number): number[] => [...new Set(Array.from({ length: m.nodes.length / 3 }, (_, i) => m.nodes[3 * i + d]!))].sort((p, q) => p - q);

test('graded axis: planes kept, sizes follow h0 + g dist up to hmax, uniform without sources', () => {
  const u = gradedAxis([0, 1, 3], { hmax: 0.3, grading: 0.3, sources: [] });
  assert.equal(u.x.length, 1 + 4 + 7);
  u.x.forEach((v, i) => assert.ok(Math.abs(v - (i <= 4 ? i / 4 : 1 + (2 * (i - 4)) / 7)) < 1e-14));
  const s = { hmax: 0.5, grading: 0.25, sources: [{ a: 1, b: 1, h: 0.01 }, { a: 4, b: 6, h: 0.1 }] }, g = gradedAxis([0, 1, 6, 10], s);
  for (const p of [0, 1, 6, 10]) assert.ok(g.x.includes(p));
  const size = (x: number): number => Math.min(0.5, 0.01 + 0.25 * Math.abs(x - 1), 0.1 + 0.25 * Math.max(4 - x, x - 6, 0));
  for (let i = 1; i < g.x.length; i++) {
    const d = g.x[i]! - g.x[i - 1]!;
    assert.ok(d > 0 && d <= Math.max(size(g.x[i]!), size(g.x[i - 1]!)) * (1 + 1e-9), `${i}: ${d}`);
    if (i > 1) assert.ok(d / (g.x[i - 1]! - g.x[i - 2]!) < 1.5 && (g.x[i - 1]! - g.x[i - 2]!) / d < 1.5);
  }
  const f = gradedAxis([0, 1, 6, 10], { ...s, halvings: 1 });
  assert.equal(f.x.length, 2 * g.x.length - 1);
  g.x.forEach((v, i) => assert.equal(f.x[2 * i], v));
  assert.equal(Math.min(...gradedAxis([0, 1], { hmax: 0.5, hmin: 0.1, grading: 0.3, sources: [{ a: 0, b: 0, h: 0.001 }] }).x.slice(1)) > 0.05, true);
});

test('graded box grid: volume, names, conforming cells, nested levels; growth only along the refined direction', () => {
  const o = { h: 0.5, refine: [{ select: ['bnd:a.xmax'], h: 0.02 }], growth: 0.3 };
  const plain = meshBoxes(boxes, { h: 0.5 }), m = meshBoxes(boxes, o), f = meshBoxes(boxes, { ...o, halvings: 1 });
  assert.deepEqual(m.entities, plain.entities);
  for (const q of [m, f]) {
    assert.ok(Math.abs(q.quality!.volume! / 5 - 1) < 1e-12 && q.quality!.nInverted === 0);
    // each inner face belongs to two cells, each outer face to one: every quad of the cells is counted
    const n = new Map<string, number>(), C = q.cells.conn;
    for (let e = 0; e < C.length / 8; e++) for (const t of [[0, 4, 7, 3], [1, 2, 6, 5], [0, 1, 5, 4], [3, 7, 6, 2], [0, 3, 2, 1], [4, 5, 6, 7]]) { const k = t.map((a) => C[8 * e + a]!).sort((p, r) => p - r).join(); n.set(k, (n.get(k) ?? 0) + 1); }
    const { nx, ny, nz } = q.stats as { nx: number; ny: number; nz: number };
    assert.equal([...n.values()].filter((v) => v === 1).length, 2 * (nx * ny + ny * nz + nx * nz));
    assert.ok([...n.values()].every((v) => v <= 2));
  }
  assert.equal(f.cells.domain.length, 8 * m.cells.domain.length);
  assert.deepEqual(coords(m, 1), coords(plain, 1));
  const x = coords(m, 0), i = x.indexOf(2), fine = new Set(coords(f, 0));
  assert.ok(x[i + 1]! - 2 < 0.0245 && 2 - x[i - 1]! < 0.0245 && x[i + 1]! - 2 > 0.01);
  assert.ok(x.every((v) => fine.has(v)));
});

test('box model: hmaxZ, refinement of a box, messages', () => {
  const spec = (mesh: object, extra: object[] = []): Record<string, unknown> => ({ params: {}, geometry: { dim: 3, features: [{ id: 'a', type: 'box', settings: { size: ['2 m', '1 m', '1 m'], center: ['1 m', '0.5 m', '0.5 m'] } }, ...extra] }, mesh });
  assert.deepEqual([0, 1, 2].map((d) => coords(meshFromSpec(spec({ size: { hmax: '0.5 m', hmaxZ: '0.1 m' } })), d).length), [5, 3, 11]);
  assert.deepEqual([0, 1, 2].map((d) => coords(meshFromSpec(spec({ size: { hmax: '0.5 m' }, refine: [{ select: ['dom:a'], h: '0.25 m' }] })), d).length), [9, 5, 5]);
  assert.throws(() => meshFromSpec(spec({ size: { hmax: '0.5 m' }, refine: [{ select: ['bnd:a.left'], h: '0.1 m' }] })), /names no box or box face/);
  assert.throws(() => meshFromSpec(spec({ size: { hmax: '0.5 m' }, refine: [{ select: ['dom:a'], h: '1 mm' }] })), /more than .* nodes/);
  assert.throws(() => meshFromSpec(spec({ size: { hmax: '0.5 m', hmaxZ: '0.1 m' } }, [{ id: 'c', type: 'cylinder', settings: { radius: '0.2 m', height: '1 m', axis: 'z', base: ['1 m', '0.5 m', '1 m'] } }])), /made of boxes only/);
});
