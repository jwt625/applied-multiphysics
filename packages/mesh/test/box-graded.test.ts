// SPDX-License-Identifier: GPL-3.0-or-later
// Refined box grids (DevLog-072): cell sizes, growth, never coarser than the plain grid, owners and names, nested levels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { refinedAxis } from '../src/boxsize.ts';
import { meshBoxes, type Box3 } from '../src/boxgrid.ts';
import { meshFromSpec } from '../src/spec.ts';

const boxes: Box3[] = [{ id: 'a', x: [0, 2], y: [0, 1], z: [0, 1] }, { id: 'b', x: [2, 5], y: [0, 1], z: [0, 1] }];
const coords = (m: { nodes: Float64Array }, d: number): number[] => [...new Set(Array.from({ length: m.nodes.length / 3 }, (_, i) => m.nodes[3 * i + d]!))].sort((p, q) => p - q);

const steps = (x: number[]): number[] => x.slice(1).map((v, i) => v - x[i]!);
const worst = (d: number[]): number => Math.max(1, ...d.slice(1).map((v, i) => Math.max(v / d[i]!, d[i]! / v)));
/** largest ratio of a cell of `x` to a cell of `plain` that it overlaps */
const coarser = (x: number[], plain: number[]): number => {
  let r = 0; const e = 1e-9 * (plain[plain.length - 1]! - plain[0]!);
  for (let i = 1; i < x.length; i++) for (let j = 1; j < plain.length; j++) if (x[i - 1]! < plain[j]! - e && x[i]! > plain[j - 1]! + e) r = Math.max(r, (x[i]! - x[i - 1]!) / (plain[j]! - plain[j - 1]!));
  return r;
};

test('refined axis: box planes kept, size at a face and in a box, growth up to the plain size, plain planes without a source', () => {
  const plain = Array.from({ length: 21 }, (_, i) => i / 2), keep = [0, 2, 12, 20], o = { grading: 0.25, ratio: 1.3 };
  assert.deepEqual(refinedAxis(plain, keep, { ...o, sources: [] }), plain);
  assert.deepEqual(refinedAxis(plain, keep, { ...o, sources: [{ a: 1, b: 1, h: 0.5 }] }), plain);
  const x = refinedAxis(plain, keep, { ...o, sources: [{ a: 1, b: 1, h: 0.01 }, { a: 4, b: 6, h: 0.1 }] }), d = steps(x);
  for (const p of [0, 1, 6, 10]) assert.ok(x.includes(p));
  const size = (v: number): number => Math.min(0.5, 0.01 + 0.25 * Math.abs(v - 1), 0.1 + 0.25 * Math.max(4 - v, v - 6, 0));
  d.forEach((v, i) => assert.ok(v > 0 && v <= Math.max(size(x[i]!), size(x[i + 1]!)) * (1 + 1e-9), `${i}: ${v}`));
  const i = x.indexOf(1); assert.ok(d[i]! <= 0.01 * (1 + 1e-9) && d[i - 1]! <= 0.01 * (1 + 1e-9) && d[i]! > 0.007);
  assert.ok(worst(d) <= 1.3 * (1 + 1e-9));
  assert.ok(steps(refinedAxis([0, 0.5, 1], [0, 2], { ...o, hmin: 0.1, sources: [{ a: 0, b: 0, h: 0.001 }] }))[0]! > 0.05);
  // a large growth is limited by the ratio, also next to the face
  const g = steps(refinedAxis([0, 0.5, 1], [0, 2], { grading: 5, ratio: 1.3, sources: [{ a: 0, b: 0, h: 0.01 }] }));
  assert.ok(g[0]! <= 0.01 * (1 + 1e-9) && worst(g) <= 1.3 * (1 + 1e-9));
});

test('a refinement makes no cell larger, in any direction, and keeps the ratio of neighbours: 40 random sets of boxes', () => {
  // narrow electrode on a box: refining the ground face leaves the planes along x and y as they are
  const el: Box3[] = [{ id: 'l', x: [0, 0.49], y: [0, 1], z: [0, 0.5] }, { id: 'e', x: [0.49, 0.51], y: [0, 1], z: [0, 0.5] }, { id: 'r', x: [0.51, 1], y: [0, 1], z: [0, 0.5] }];
  const p0 = meshBoxes(el, { h: 0.25 }), p1 = meshBoxes(el, { h: 0.25, refine: [{ select: ['bnd:l.zmin'], h: 0.02 }] });
  assert.ok(coords(p0, 0).length > 8);
  for (const d of [0, 1]) assert.deepEqual(coords(p1, d), coords(p0, d));
  let seed = 7;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647, len = (): number => 10 ** (-2 * rnd());
  for (let c = 0; c < 40; c++) {
    // 2 x 1 x 2 boxes with sizes over two decades
    const X = [0, len()], Y = [0, len()], Z = [0, len()]; X.push(X[1]! + len()); Z.push(Z[1]! + len());
    const list: Box3[] = [0, 1].flatMap((i) => [0, 1].map((k) => ({ id: `b${i}${k}`, x: [X[i]!, X[i + 1]!] as [number, number], y: [Y[0]!, Y[1]!] as [number, number], z: [Z[k]!, Z[k + 1]!] as [number, number] })));
    const h = 0.15 + 0.3 * rnd(), hz = c % 2 ? h : 0.5 * h, face = ['xmin', 'xmax', 'ymin', 'zmin', 'zmax'][Math.floor(5 * rnd())]!;
    const refine = [{ select: [`bnd:b${c % 2}${(c >> 1) % 2}.${face}`], h: h * 10 ** (-1.5 * rnd()) }, ...(c % 3 ? [] : [{ select: ['dom:b01'], h: 0.5 * h }])];
    const plain = meshBoxes(list, { h, hz }), m = meshBoxes(list, { h, hz, refine, growth: [0.1, 0.3, 5][c % 3]! });
    assert.ok(Math.abs(m.quality!.volume! / plain.quality!.volume! - 1) < 1e-12 && m.quality!.nInverted === 0);
    assert.deepEqual(m.entities, plain.entities);
    for (const d of [0, 1, 2]) {
      const x = coords(m, d), q = coords(plain, d), same = x.length === q.length && x.every((v, i) => v === q[i]);
      assert.ok(coarser(x, q) <= 1 + 1e-6, `set ${c}, axis ${d}: ${coarser(x, q)}`);
      if (!same) assert.ok(worst(steps(x)) <= 1.3 * (1 + 1e-6), `set ${c}, axis ${d}: ratio ${worst(steps(x))}`);
    }
  }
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
  assert.throws(() => meshFromSpec(spec({ size: { hmax: '0.5 m' }, refine: [{ select: ['dom:a'], h: '1 mm' }] })), /at most 2,000,000 can be built in a grid of boxes/);
  assert.throws(() => meshFromSpec(spec({ size: { hmax: '0.5 m', hmaxZ: '0.1 m' } }, [{ id: 'c', type: 'cylinder', settings: { radius: '0.2 m', height: '1 m', axis: 'z', base: ['1 m', '0.5 m', '1 m'] } }])), /made of boxes only/);
});
