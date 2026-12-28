// SPDX-License-Identifier: GPL-3.0-or-later
// Modes at 0 Hz are the motions that the supports leave free, however thin the body is (DevLog-033). References: beam
// theory (roots 1.8751, 4.7300, 7.8532), clamped circular plate (10.2158). Material numbers are examples.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../src/index.ts';
import { boxMesh, rectTriMesh, nCells, nNodes } from '../src/common/mesh.ts';
import { freeMotions } from '../src/common/rigid.ts';
import { solveElasticModes } from '../src/elastic/modal.ts';
import { solidModesAxisym } from '../src/optomech/axisym.ts';
import { isoD } from '../src/coupled/assemble.ts';
import { solvePiezo } from '../src/coupled/piezo.ts';
import { solveAcousticStructure } from '../src/coupled/fsi.ts';
import { isotropicStiffness, piezoMatrix } from '../src/coupled/tensors.ts';
import type { Mesh } from '@amp/spec/types';

type Any = any;
const E = 200e9, nu = 0.3, rho = 8000, all = (m: Mesh, v: number): Float64Array => new Float64Array(nCells(m)).fill(v);
const beam = (root: number, h: number): number => ((root ** 2 / (2 * Math.PI)) * Math.sqrt(E / rho) * h) / Math.sqrt(12);
const zeros = (s: Any): number => Array.from(s.steps.values as Float64Array).filter((f) => f === 0).length;
const said = (s: Any): string => ((s.notes ?? []) as string[]).filter((n) => /slender/.test(n)).join();
const rect = (h: number, nx: number, more: Any = {}): Mesh => rectTriMesh({ x: [0, 1], y: [0, h], nx, ny: 1, order: 2, ...more });
const modes = (m: Mesh, model: Any, bcs: Any[], nModes: number, shiftHz?: number): Promise<Any> => solveElasticModes({ mesh: m, model, E: all(m, E), nu: all(m, nu), rho: all(m, rho), bcs, nModes, ...(shiftHz ? { shiftHz } : {}) });
const left = { type: 'fixed' as const, select: ['bnd:rect.left'] };

test('held and free beams from h/L = 1e-1 to 1e-4 against beam theory', async () => {
  for (const h of [1e-1, 1e-2, 1e-3, 3e-4, 2e-4, 1e-4]) {
    const m = rect(h, Math.min(200, 4 / h)), tol = h > 0.05 ? 0.06 : 0.005, a = await modes(m, 'plane-stress', [left], 2), b = await modes(m, 'plane-stress', [], 5);
    assert.ok(Math.abs(a.steps.values[0] / beam(1.8751040687, h) - 1) < tol, `held, h/L ${h}: ${a.steps.values}`);
    assert.equal(zeros(a), 0); assert.equal(zeros(b), 3);
    assert.ok(Math.abs(b.steps.values[3] / beam(4.7300407449, h) - 1) < tol && b.steps.values[4] > b.steps.values[3], `free, h/L ${h}: ${b.steps.values}`);
  }
  await assert.rejects(modes(rect(1e-5, 100), 'plane-stress', [left], 1), /too slender/);
});

test('slender bodies: the first modes are right or the run stops, whatever the mesh, the number of modes and the search', async () => {
  const near = (s: Any, ref: number[], what: string): void => ref.forEach((f, i) => assert.ok(f === 0 ? s.steps.values[i] === 0 : Math.abs(s.steps.values[i] / f - 1) < 0.007, `${what}: ${s.steps.values} for ${ref}`));
  const roots = [1.8751040687, 4.694091133, 7.8547574382];
  // one mode alone was a mixture of the first two, or the first was absent
  for (const [h, nx] of [[9e-5, 100], [8e-5, 50], [7e-5, 50], [7e-5, 400], [5e-5, 400]] as const) for (const n of nx > 100 ? [1] : [1, 3]) near(await modes(rect(h, nx), 'plane-stress', [left], n), roots.slice(0, n).map((b) => beam(b, h)), `held ${h}, ${nx} cells`);
  // search near a frequency
  for (const [h, i] of [[5e-4, 0], [2.5e-4, 1], [2e-4, 0], [2e-4, 1]] as const) for (const k of [0.9, 1.03]) near(await modes(rect(h, k < 1 ? 100 : 400), 'plane-stress', [left], 1, k * beam(roots[i]!, h)), [beam(roots[i]!, h)], `search ${h}, mode ${i + 1}`);
  near(await modes(rect(5e-5, 100), 'plane-stress', [], 1, 1.03 * beam(4.7300407449, 5e-5)), [beam(4.7300407449, 5e-5)], 'free, search');
  // free bodies: all zeros are in the list
  near(await modes(rect(1.5e-4, 400), 'plane-stress', [], 5), [0, 0, 0, beam(4.7300407449, 1.5e-4), beam(7.8532046241, 1.5e-4)], 'free');
  const plate = (q: number, h: number): number => (q / (2 * Math.PI)) * h * Math.sqrt(E / (12 * rho * (1 - nu * nu)));
  near(await modes(rect(5e-5, 100, { axisym: true }), 'axisym', [], 2), [0, plate(9.003, 5e-5)], 'free disc');
  // linear cells (far too stiff in bending) and two layers: the same as in a much wider search
  for (const m of [rect(2e-4, 60, { order: 1 }), rect(1e-4, 60, { ny: 2 })]) near(await modes(m, 'plane-strain', [left], 1), [(await modes(m, 'plane-strain', [left], 14)).steps.values[0]], 'other cells');
});

test('slender beam on a roller at its end, turned against the axes: the same as along the axes', async () => {
  const h = 2e-4, m = rect(h, 100), t = 0.6, X = Float64Array.from(m.nodes), end = [{ type: 'roller' as const, select: ['bnd:rect.left'] }];
  for (let v = 0; v < nNodes(m); v++) { const x = m.nodes[2 * v]!, y = m.nodes[2 * v + 1]!; X[2 * v] = Math.cos(t) * x - Math.sin(t) * y; X[2 * v + 1] = Math.sin(t) * x + Math.cos(t) * y; }
  // free to shift across its axis, end held upright: half of a free beam of twice the length
  const ref = beam(4.7300407449 / 2, h);
  for (const q of [m, { ...m, nodes: X }]) { const s = await modes(q, 'plane-stress', end, 2); assert.ok(s.steps.values[0] === 0 && Math.abs(s.steps.values[1] / ref - 1) < 0.005, `${s.steps.values} for ${ref}`); }
});

test('the same from a spec: 1 mm x 200 nm cantilever', async () => {
  const s: Any = await runStudy(await prepareRun({ library: null, spec: { schema: 'amp-spec/0', id: 'b', title: 'b', params: {}, geometry: { dim: 2, features: [{ id: 'q', type: 'rect', settings: { size: ['1 mm', '200 nm'], center: ['0.5 mm', '100 nm'] } }] },
    materials: [{ id: 's', override: { E: '200 GPa', nu, rho: '8000 kg/m^3' }, select: ['dom:q'] }], physics: [{ id: 'el', type: 'elastic', select: ['dom:q'], settings: { model: 'plane-stress' }, bcs: [{ id: 'c', type: 'fixed', select: ['bnd:q.left'] }] }],
    mesh: { size: { hmax: '2 um' } }, studies: [{ id: 'e', type: 'eigen', physics: ['el'], settings: { nModes: 2 } }] } } as Any));
  assert.ok(Math.abs(s.steps.values[0] / (1e3 * beam(1.8751040687, 2e-4)) - 1) < 0.005, String(s.steps.values));
  assert.ok(!((s.notes ?? []) as string[]).some((n) => /rigid-body/.test(n)));
});

test('motions left free by the supports: 2D, axisymmetric, 3D, several bodies, hinges', () => {
  const count = (m: Mesh, hold: (x: number[]) => number[], mask = new Uint8Array(nCells(m)).fill(1)): number => {
    const D = m.dim, fixed = new Uint8Array(nNodes(m) * D);
    for (let v = 0; v < nNodes(m); v++) for (const d of hold(Array.from(m.nodes.subarray(D * v, D * v + D)))) fixed[D * v + d] = 1;
    return freeMotions(m, mask, fixed).length;
  };
  const p = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 4, ny: 4, order: 2 }), thin = rect(1e-5, 40), b = boxMesh({ x: [0, 1], y: [0, 1], z: [0, 1], nx: 2, ny: 2, nz: 2, cell: 'tet10' });
  const axi = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 3, ny: 3, order: 2, axisym: true });
  assert.deepEqual([count(p, () => []), count(p, (x) => (x[0] === 0 ? [0] : [])), count(p, (x) => (x[0] === 0 && x[1] === 0 ? [0, 1] : [])), count(p, (x) => (x[0] === 0 ? [0, 1] : [])), count(thin, (x) => (x[0] === 0 ? [0, 1] : []))], [3, 1, 1, 0, 0]);
  assert.deepEqual([count(axi, () => []), count(axi, (x) => (x[0] === 0 ? [0] : [])), count(axi, (x) => (x[1] === 0 ? [1] : []))], [1, 1, 0]);
  assert.deepEqual([count(b, () => []), count(b, (x) => (x[2] === 0 ? [2] : [])), count(b, (x) => (x[0] === 0 && x[2] === 0 ? [0, 1, 2] : [])), count(b, (x) => (x[0] === 0 ? [0, 1, 2] : []))], [6, 3, 1, 0]);
  // cells of opposite quarters only: two parts that share the middle point; and a body cut in two
  const mid = (e: number): number[] => [0, 1].map((d) => [0, 1, 2].reduce((s, a) => s + p.nodes[2 * p.cells.conn[6 * e + a]! + d]! / 3, 0));
  const quarters = Uint8Array.from({ length: nCells(p) }, (_, e) => { const [x, y] = mid(e); return (x! < 0.5) === (y! < 0.5) ? 1 : 0; }), halves = Uint8Array.from({ length: nCells(p) }, (_, e) => (mid(e)[0]! < 0.25 || mid(e)[0]! > 0.75 ? 1 : 0));
  assert.deepEqual([count(p, () => [], quarters), count(p, (x) => (x[0] === 0 ? [0, 1] : []), quarters), count(p, () => [], halves), count(p, (x) => (x[0] === 0 ? [0, 1] : []), halves)], [4, 1, 6, 3]);
});

test('thin bodies in 3D and in axisymmetry; partly held; search at a frequency', async () => {
  const h = 2e-4, strip = boxMesh({ x: [0, 1], y: [0, 0.004], z: [0, h], nx: 60, ny: 1, nz: 1, cell: 'tet10' }), hold = { type: 'fixed' as const, select: ['bnd:box.xmin'] };
  const a = await modes(strip, '3d', [hold], 2), b = await modes(strip, '3d', [], 7), c = await modes(strip, '3d', [{ type: 'displacement', select: ['bnd:box.ymin', 'bnd:box.ymax'], component: 1, value: 0 }], 4);
  assert.ok(zeros(a) === 0 && zeros(b) === 6 && zeros(c) === 3);
  assert.ok(Math.abs(a.steps.values[0] / beam(1.8751040687, h) - 1) < 0.05 && Math.abs(b.steps.values[6] / beam(4.7300407449, h) - 1) < 0.05);
  // an elastic mode found alone near its frequency is not taken for a rigid one
  const m = rect(3e-4, 400), f = beam(4.7300407449, 3e-4), near = await modes(m, 'plane-stress', [], 1, f);
  assert.ok(Math.abs(near.steps.values[0] / f - 1) < 0.01, String(near.steps.values));
  const disc = rectTriMesh({ x: [0, 1], y: [0, 3e-4], nx: 300, ny: 1, order: 2, axisym: true }), rim = [{ type: 'fixed' as const, select: ['bnd:rect.right'] }];
  const plate = ((10.2158 / (2 * Math.PI)) * 3e-4 * Math.sqrt(E / (12 * rho * (1 - nu * nu)))), d = await modes(disc, 'axisym', rim, 2), D = isoD('axisym', E, nu);
  const o = (bcs: Any[]): Any => solidModesAxisym({ mesh: disc, mask: new Uint8Array(nCells(disc)).fill(1), D: () => D, rho: all(disc, rho), bcs, nModes: 2, shiftHz: null });
  assert.ok(Math.abs(d.steps.values[0] / plate - 1) < 0.01 && Math.abs(o(rim).freqs[0] / plate - 1) < 0.01);
  assert.ok(o([]).freqs[0] === 0 && o([]).freqs[1] > 0 && zeros(await modes(disc, 'axisym', [], 2)) === 1);
});

test('coupled runs: thin held bodies keep their first frequency, free ones their zeros', async () => {
  const eps = 1e-11, mat = { rho, C: isotropicStiffness(E, nu), e: piezoMatrix('hexagonal-6mm', { e15: 1e-3, e31: 1e-3, e33: 1e-3 }), eps: [[eps, 0, 0], [0, eps, 0], [0, 0, eps]] };
  const pz = (h: number, nx: number, bcs: Any[], nModes: number): Promise<Any> => { const m = rect(h, nx), one = new Uint8Array(nCells(m)).fill(1); return solvePiezo({ mesh: m, model: 'plane-strain', solid: one, dielectric: one, matOf: new Int32Array(nCells(m)), mats: [mat], solidBcs: bcs, ground: ['bnd:rect.bottom'], potentials: [], floating: [], study: { kind: 'eigen', nModes } }); };
  const wide = 1 / Math.sqrt(1 - nu * nu);
  for (const h of [1e-2, 1e-3, 3e-4]) {
    const a = await pz(h, Math.min(400, 4 / h), [left], 2), b = await pz(h, Math.min(400, 4 / h), [], 4);
    assert.ok(zeros(a) === 0 && zeros(b) === 3);
    assert.ok(Math.abs(a.steps.values[0] / (wide * beam(1.8751040687, h)) - 1) < 0.03);
    assert.equal(said(a) !== '', h < 5e-4);
  }
  // solid below, light fluid above; the lid is open (p = 0) or shut
  const fs = (h: number, nx: number, bcs: Any[], open: boolean, nModes: number, fl = { c: 340, rho: 1e-6 }, shiftHz?: number): Promise<Any> => {
    const m0 = rectTriMesh({ x: [0, 1], y: [0, 2 * h], nx, ny: 2, order: 2 }), nc = nCells(m0), up = Array.from({ length: nc }, (_, e) => [0, 1, 2].reduce((s, a) => s + m0.nodes[2 * m0.cells.conn[6 * e + a]! + 1]! / 3, 0) > h);
    const pick = (x: boolean, v: number): Float64Array => Float64Array.from(up, (u) => (u === x ? v : NaN));
    return solveAcousticStructure({ mesh: m0, model: 'plane-strain', solid: Uint8Array.from(up, (u) => (u ? 0 : 1)), fluid: Uint8Array.from(up, (u) => (u ? 1 : 0)), E: pick(false, E), nu: pick(false, nu), rhoS: pick(false, rho), c: pick(true, fl.c), rhoF: pick(true, fl.rho), solidBcs: bcs, ...(open ? { pressureZero: ['bnd:rect.top'] } : {}), nModes, ...(shiftHz ? { shiftHz } : {}) } as Any);
  };
  const guide = [{ type: 'displacement' as const, select: ['bnd:rect.left', 'bnd:rect.right'], component: 0, value: 0 }];
  for (const h of [1e-2, 1e-3, 3e-4]) {
    const a = await fs(h, Math.min(400, 2 / h), [left], true, 2);
    assert.ok(zeros(a) === 0 && Math.abs(a.steps.values[0] / (wide * beam(1.8751040687, h)) - 1) < 0.05);
    assert.equal(said(a) !== '', h < 5e-4);
  }
  await assert.rejects(fs(1.5e-4, 100, [left], true, 2), /too slender/);
  // searched for near its first frequency the list is complete too, and says so
  const near = await fs(1e-3, 100, [left], true, 2, { c: 340, rho: 1e-6 }, 0.8);
  assert.ok(near.warnings === undefined && Math.abs(near.steps.values[0] / (wide * beam(1.8751040687, 1e-3)) - 1) < 0.01);
  // guided piston (shift up is free): open lid 1 zero, shut lid 1 zero (uniform pressure) and the gas spring
  const p = await fs(0.1, 10, guide, true, 3), s = await fs(0.1, 10, guide, false, 3, { c: 340, rho: 1.2 }), f = await fs(0.1, 10, [], false, 6, { c: 340, rho: 1.2 });
  assert.ok(zeros(p) === 1 && zeros(s) === 1);
  // free solid under a shut lid: the search may leave out some of its three zeros, never the gas spring
  const spring = f.steps.values[zeros(f)];
  assert.ok(zeros(f) >= 1 && zeros(f) <= 3 && Math.abs(spring / s.steps.values[1] - 1) < 1e-3, String(f.steps.values));
  const shut = await fs(3e-4, 400, [left], false, 3, { c: 340, rho: 1e-10 });
  assert.ok(zeros(shut) === 1 && Math.abs(shut.steps.values[1] / (wide * beam(1.8751040687, 3e-4)) - 1) < 0.1);
  assert.ok(Math.abs(s.steps.values[1] / (Math.sqrt((1.2 * 340 ** 2) / 0.1 / (rho * 0.1)) / (2 * Math.PI)) - 1) < 0.01);
});
