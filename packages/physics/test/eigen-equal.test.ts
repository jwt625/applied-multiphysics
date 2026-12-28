// SPDX-License-Identifier: GPL-3.0-or-later
// Equal eigenvalues in the searches without a mass product (waves in solid and fluid together, waveguide modes): k equal
// parts that share no node have every value of one part k times.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockArnoldi } from '@amp/core/la/arnoldi';
import type { Mesh } from '@amp/spec/types';
import { checkWindow, completeSearch } from '../src/common/count.ts';
import { markOpen } from '../src/common/eigen.ts';
import { makeMesh, nCells, rectTriMesh } from '../src/common/mesh.ts';
import { solveAcousticStructure } from '../src/coupled/fsi.ts';
import { kernelMesh } from '../src/modes/index.ts';
import { buildVectorModel, solveVectorModes } from '../src/modes/vector-mode.mjs';

/** The mesh k times side by side. */
function copies(m: Mesh, k: number, pitch: number, domain: (y: number, x: number) => number, domains: string[]): Mesh {
  const nn = m.nodes.length / 2, nc = nCells(m), per = m.cells.conn.length / nc, times = (a: ArrayLike<number>, shift: number) => Int32Array.from({ length: k * a.length }, (_, i) => a[i % a.length]! + shift * Math.floor(i / a.length));
  const at = (e: number, d: number) => [0, 1, 2].reduce((s, a) => s + m.nodes[2 * m.cells.conn[per * e + a]! + d]! / 3, 0);
  return makeMesh({ ...m, nodes: Float64Array.from({ length: 2 * k * nn }, (_, i) => m.nodes[i % (2 * nn)]! + (i % 2 ? 0 : pitch * Math.floor(i / (2 * nn)))),
    cells: { ...m.cells, conn: times(m.cells.conn, nn), domain: Int32Array.from({ length: k * nc }, (_, e) => domain(at(e % nc, 1), at(e % nc, 0))) },
    facets: { ...m.facets, conn: times(m.facets.conn, nn), boundary: times(m.facets.boundary, 0) }, entities: { ...m.entities, domains: domains.map((id) => ({ id })) } } as never);
}
const same = (got: ArrayLike<number>, ref: number[], tol: number) => assert.ok(got.length >= ref.length && ref.every((v, i) => Math.abs(got[i]! / v - 1) < tol), `${Array.from(got)} | ${ref}`);

test('a double value that rounding splits into a complex pair counts as two', () => {
  const d = [5, 5, 3, 2, 1.5, 1, 0.5, 0.4, 0.3, 0.2, 0.1, 0.05], op = (X: Float64Array[]) => X.map((x) => { const y = x.map((v, i) => v * d[i]!); y[0]! += 1e-7 * x[1]!; y[1]! -= 1e-7 * x[0]!; return y; });
  const o = { nWant: 3, blockSize: 2, maxBasis: 12, tol: 1e-6, X0: null, maxRestarts: 5, seed: 1, realOnly: true };
  assert.ok(blockArnoldi(d.length, op, o).mu.every((m) => m.re < 4));
  const r = blockArnoldi(d.length, op, { ...o, pairs: true });
  same(r.mu.map((m) => m.re), [5, 5, 3], 1e-6);
  const [a, b] = r.vecs.map((v) => v.re), dot = a!.reduce((s, v, i) => s + v * b![i]!, 0);
  assert.ok(Math.abs(dot) < 0.99, `two different vectors: ${dot}`);
});

test('window count: a missing value is seen, and the search repeats until none is missing', () => {
  const all = [1, 2, 2, 4], count = (t: number) => all.filter((v) => v < t).length;
  assert.equal(checkWindow({ lambda: [1, 2, 4], sigma: 0.5, count, settled: true }).lacking, 1);
  assert.ok(checkWindow({ lambda: all, sigma: 0.5, count, settled: true }).ok);
  assert.ok(checkWindow({ lambda: all, sigma: 0.5, count: () => null, settled: true }).reason);
  // the count keeps clear of a value by its error: 4 found as 3.9999 counts no value as missing
  assert.ok(checkWindow({ lambda: [1, 2, 2, 3.9999], error: [0, 0, 0, 2e-5], sigma: 0.5, count, settled: true }).ok);
  assert.ok(checkWindow({ lambda: [1, 2, 2, 3.9], error: [0, 0, 0, 0.1], sigma: 0.5, count, settled: true }).reason, 'a value with a large error is not passed');
  // a count ends in the gap behind the values asked for
  assert.ok(checkWindow({ lambda: all, sigma: 0.5, count, keep: 3, settled: true }).intervals.every((i) => i.hi > 2.5 && i.hi < 4));
  // no eigenvalue lies below the shift, so a value there is wrong
  assert.ok(checkWindow({ lambda: [0.1, 1, 2, 2, 4], sigma: 0.5, count, settled: true }).reason);
  const r = completeSearch({ first: [1, 2, 4], look: (l) => ({ lambda: l, settled: true }), keep: 3, sigma: 0.5, count, again: (k) => (k > 1 ? all : [1, 2, 4]) });
  assert.deepEqual([r.result, r.check.status], [all, 'retried']);
});

for (const loss of [0, 1e-5]) test(`equal guides side by side${loss ? ', with losses' : ''}: every mode as often as there are guides`, () => {
  const box = rectTriMesh({ x: [0, 6e-6], y: [0, 6e-6], nx: 16, ny: 16 });
  const modes = (k: number, n: number, lossy: boolean, more = {}) => {
    const mesh = kernelMesh(copies(box, k, 12e-6, () => 0, ['dom:a']), []).mesh as { nTris: number; tri: Int32Array; x: Float64Array; y: Float64Array };
    const eps = new Float64Array(4 * mesh.nTris);
    for (let t = 0; t < mesh.nTris; t++) {
      const at = (c: Float64Array) => [0, 1, 2].reduce((s, a) => s + c[mesh.tri[3 * t + a]!]! / 3, 0), v = Math.abs((at(mesh.x) % 12) - 3) < 0.5 && Math.abs(at(mesh.y) - 3) < 0.5 ? 2.56 : 2.25;
      eps.set([v, 0, v, v], 4 * t);
    }
    const r = solveVectorModes(buildVectorModel(mesh as never, { order: 1 }), 1, { eps, numModes: n, fields: false, ...(lossy ? { epsIm: eps.map((v) => v * loss) } : {}), ...more } as never) as { modes: Array<{ neff: number }>; complete: { status: string } | null };
    return { neff: r.modes.map((m) => m.neff), complete: r.complete };
  };
  const one = modes(1, 3, false, { blockSize: 4, maxBasis: 80 }).neff, r = modes(2, 4, loss > 0);
  same(r.neff, [one[0]!, one[0]!, one[1]!, one[1]!], loss ? 1e-6 : 1e-9);
  if (!loss) assert.equal(r.complete?.status, 'retried');
});

test('equal cells of a membrane under a closed fluid: every frequency as often as there are cells', async () => {
  const box = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 12, ny: 10, order: 2 });
  const run = async (k: number, nModes: number) => {
    const m = copies(box, k, 1.5, (y) => (y < 0.1 ? 0 : 1), ['dom:solid', 'dom:fluid']), solid = Uint8Array.from(m.cells.domain, (d) => (d === 0 ? 1 : 0)), fluid = solid.map((v) => 1 - v), of = (on: Uint8Array, v: number) => Float64Array.from(on, (x) => (x ? v : NaN));
    const r = await solveAcousticStructure({ mesh: m, model: 'plane-strain', solid, fluid, E: of(solid, 1e5), nu: of(solid, 0.3), rhoS: of(solid, 1000), c: of(fluid, 1500), rhoF: of(fluid, 1000), solidBcs: [{ type: 'fixed', select: ['bnd:rect.left', 'bnd:rect.right'] }], nModes } as never);
    return Array.from((r as unknown as { steps: { values: number[] } }).steps.values);
  };
  const one = (await run(1, 5)).filter((v) => v > 1e-3), two = (await run(2, 8)).filter((v) => v > 1e-3);
  same(two, one.flatMap((v) => [v, v]).slice(0, two.length), 1e-6);
});

test('four equal plates under closed water: eighteen modes, each of a plate four times', async () => {
  const box = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 3, ny: 3 });
  const run = async (k: number, nModes: number) => {
    const m = copies(box, k, 1.5, (y) => (y < 1 / 3 ? 0 : 1), ['dom:solid', 'dom:fluid']), solid = Uint8Array.from(m.cells.domain, (d) => (d === 0 ? 1 : 0)), fluid = solid.map((v) => 1 - v), of = (on: Uint8Array, v: number) => Float64Array.from(on, (x) => (x ? v : NaN));
    const r = await solveAcousticStructure({ mesh: m, model: 'plane-strain', solid, fluid, E: of(solid, 1.9e9), nu: of(solid, 0.3), rhoS: of(solid, 1000), c: of(fluid, 1500), rhoF: of(fluid, 1000), solidBcs: [{ type: 'fixed', select: ['bnd:rect.left', 'bnd:rect.right'] }], nModes } as never);
    assert.equal(r.warnings, undefined);
    return Array.from(r.steps!.values).filter((v) => v > 1e-3);
  };
  const one = await run(1, 6), four = await run(4, 18);
  assert.ok(four.length >= 14, `${four}`);
  same(four, one.flatMap((v) => [v, v, v, v]).slice(0, four.length), 1e-6);
});

/** Loose bodies and closed fluid on a coarse mesh, k times: `rows` from the bottom, S solid, F fluid. */
async function loose(rows: string[], k: number, order: 1 | 2, nModes: number, s: { E: number; rho: number }, f: { c: number; rho: number }) {
  const nx = rows[0]!.length, ny = rows.length, box = rectTriMesh({ x: [0, nx], y: [0, ny], nx, ny, order });
  const m = copies(box, k, nx + 1, (y, x) => 'SF.'.indexOf(rows[Math.floor(y)]![Math.floor(x)]!), ['dom:solid', 'dom:fluid', 'dom:none']), on = (d: number) => Uint8Array.from(m.cells.domain, (v) => (v === d ? 1 : 0)), solid = on(0), fluid = on(1), of = (q: Uint8Array, v: number) => Float64Array.from(q, (x) => (x ? v : NaN));
  const r = await solveAcousticStructure({ mesh: m, model: 'plane-strain', solid, fluid, E: of(solid, s.E), nu: of(solid, 0.3), rhoS: of(solid, s.rho), c: of(fluid, f.c), rhoF: of(fluid, f.rho), solidBcs: [], nModes });
  assert.equal(r.warnings, undefined);
  return { f: Array.from(r.steps!.values), res: Array.from(r.detail.eigResidual as Float64Array) };
}

test('a search that reaches all of a small mesh: every mode is one, three equal bodies have it three times', async () => {
  const run = (k: number, n: number) => loose(['SSF', 'SSS', '.SS'], k, 1, n, { E: 5.14e5, rho: 19300 }, { c: 1480, rho: 1.2 });
  const one = await run(1, 7), three = await run(3, 19);
  three.f.forEach((v, i) => assert.ok(v === 0 || (v > 0 && three.res[i]! < 1e-6), `mode ${i}: ${v} Hz, residual ${three.res[i]}`));
  assert.equal(one.f.filter((v) => v === 0).length, 3);
  assert.equal(three.f.filter((v) => v === 0).length, 9);
  same(three.f.slice(9), one.f.slice(3).flatMap((v) => [v, v, v]).slice(0, 10), 1e-8);
});

test('thick loose body between two closed fluids: modes at 0 Hz, and not called slender', async () => {
  // each: two pressures and three motions, less the one that changes both volumes
  const r = await loose(['FF', 'SS', 'FF'], 2, 2, 12, { E: 7.1e6, rho: 1000 }, { c: 5000, rho: 13600 });
  assert.equal(r.f.filter((v) => v === 0).length, 8, `${r.f}`);
  assert.ok(r.f[8]! > 1, `${r.f}`);
});

test('a list that is not proved complete carries a code', () => {
  const sol: { warnings?: Array<{ code: 'modes-open'; text: string }> } = {};
  assert.equal(markOpen(sol, [null]).warnings, undefined);
  assert.deepEqual(markOpen(sol, [null, 'why']).warnings, [{ code: 'modes-open', text: 'why' }]);
});
