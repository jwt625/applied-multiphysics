// SPDX-License-Identifier: GPL-3.0-or-later
// Periodic cells in 3D (lane solid-periodic, 2026-12-27): opposite side walls of a layer stack get the same triangles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meshFromSpec } from '../src/spec.ts';
import { pairPeriodicFaces, refineUniform } from '../src/index.ts';
import type { Mesh } from '@amp/geom';

const q = (v: number | number[]) => ({ value: v, unit: 'um' });
const cell = [[0, 0], [2, 0], [3, 1.7], [1, 1.7]], walls = [['e3', 'e1'], ['e0', 'e2']];
/** Skew cell of two layers with a disc in the lower one; two periodic pairs on the side walls. */
const spec = (periodic: boolean) => ({
  params: {}, geometry: { dim: 3, features: [
    { id: 'cell', type: 'polygon', settings: { points: cell.map(q) } }, { id: 'disc', type: 'circle', settings: { center: q([1.4, 0.8]), radius: q(0.35) } },
    { id: 'bg', type: 'difference', settings: { base: 'cell', tools: ['disc'], keepTools: true } }, { id: 'top', type: 'polygon', settings: { points: cell.map(q) } },
    { id: 'st', type: 'extrude', settings: { layers: [{ id: 'lo', thickness: q(0.6), nz: 2, sketch: ['bg', 'disc'] }, { id: 'up', thickness: q(0.4), nz: 1, sketch: ['top'] }] } }] },
  physics: [{ id: 's', bcs: periodic ? walls.map((w, i) => ({ id: `p${i}`, type: 'periodic', select: w.flatMap((e) => [`bnd:cell.${e}`, `bnd:top.${e}`]) })) : [] }],
  mesh: { size: { hmax: q(0.5) } },
});
const facetsOf = (m: Mesh, w: string[]): number[] => { const ids = new Set(m.entities.boundaries.flatMap((b, i) => (w.some((e) => [b.id, ...(b.parent ?? []), ...(b.ancestors ?? [])].some((x) => x === `bnd:cell.${e}` || x === `bnd:top.${e}`)) ? [i] : []))); return Array.from(m.facets.boundary).flatMap((b, f) => (ids.has(b) ? [f] : [])); };

/** Triangles of the first wall without a translated twin on the second (corner nodes only). */
function unlike(m: Mesh, w: string[]): number {
  const fs = facetsOf(m, w), k = m.facets.type === 'tri6' ? 6 : 3, p = pairPeriodicFaces(m, fs, 'pair'), to = new Map(Array.from(p.a, (a, i) => [a, p.b[i]!]));
  const tri = (f: number) => [0, 1, 2].map((i) => m.facets.conn[k * f + i]!), key = (t: number[]) => t.slice().sort((a, b) => a - b).join();
  const all = new Set(fs.map((f) => key(tri(f))));
  return fs.filter((f) => tri(f).every((v) => to.has(v)) && !all.has(key(tri(f).map((v) => to.get(v)!)))).length;
}

test('layer stack: both pairs of side walls match in nodes and triangles, also after refinement', () => {
  for (const order of [1, 2] as const) {
    const m = meshFromSpec(spec(true), { order }), fine = refineUniform(m);
    for (const x of [m, fine]) for (const w of walls) assert.equal(unlike(x, w), 0);
    const V = 2 * 1.7 * 1 * 1e-18, X = m.nodes, C = m.cells.conn, n = order === 2 ? 10 : 4;
    let v = 0;
    for (let c = 0; c < C.length; c += n) { const [a, b, d, e] = [0, 1, 2, 3].map((i) => [0, 1, 2].map((k) => X[3 * C[c + i]! + k]!)) as number[][], s = (p: number[]) => p.map((t, i) => t - a![i]!), [f, g, h] = [s(b!), s(d!), s(e!)] as [number[], number[], number[]]; const vol = (f[0]! * (g[1]! * h[2]! - g[2]! * h[1]!) - f[1]! * (g[0]! * h[2]! - g[2]! * h[0]!) + f[2]! * (g[0]! * h[1]! - g[1]! * h[0]!)) / 6; assert.ok(vol > 0); v += vol; }
    assert.ok(Math.abs(v / V - 1) < 1e-9, `volume ${v}`);
  }
});

test('faces that cannot be paired are named', () => {
  const m = meshFromSpec(spec(true));
  assert.throws(() => pairPeriodicFaces(m, facetsOf(m, ['e1']), 'pair'), /one plane/);
  assert.throws(() => pairPeriodicFaces(m, facetsOf(m, ['e0', 'e1']), 'pair'), /neither of two parallel planes/);
  const half = facetsOf(m, ['e1', 'e3']).filter((f) => m.entities.boundaries[m.facets.boundary[f]!]!.id !== 'bnd:top.e1.up');
  assert.throws(() => pairPeriodicFaces(m, half, 'pair'), /has no partner at/);
});
