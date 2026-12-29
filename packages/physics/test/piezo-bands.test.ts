// SPDX-License-Identifier: GPL-3.0-or-later
// Bands of a piezoelectric cell: a uniform plate against partial waves, the elastic bands without piezoelectric constants,
// the eigen study at every point, the zone centre without an electrode, and what is refused (lane solids-a, 2026-12-28).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, nCells, rectTriMesh } from '../src/common/mesh.ts';
import { solvePiezo } from '../src/coupled/piezo.ts';
import { solvePiezoDriven } from '../src/coupled/piezo-driven.ts';
import { solvePiezoBands } from '../src/coupled/piezo-bands.ts';
import { solveElasticBloch } from '../src/elastic/bloch.ts';
import { runStudy } from '../src/driver.ts';
import { prepareRun } from '../src/prepare.ts';
import { piezoReadiness } from '../src/couplings/twoway.ts';
import { ceramic, isotropic, plateWaves } from './piezo-waves-common.ts';
import type { SolidBands } from '../src/elastic/bloch.ts';

const a = 1e-3, h = 0.5 * a, m0 = ceramic(0.4), eps = [[1e-10, 0, 0], [0, 1e-10, 0], [0, 0, 1e-10]];
const plate = (mats: unknown[], half = false) => {
  const mesh = rectTriMesh({ x: [0, a / 2], y: [-h, 0], nx: 6, ny: 6, order: 2 }), nc = nCells(mesh);
  return { mesh, model: 'plane-strain' as const, solid: new Uint8Array(nc).fill(1), dielectric: new Uint8Array(nc).fill(1), matOf: Int32Array.from({ length: nc }, (_, e) => (half && mesh.nodes[2 * mesh.cells.conn[6 * e]!]! + mesh.nodes[2 * mesh.cells.conn[6 * e + 1]!]! + mesh.nodes[2 * mesh.cells.conn[6 * e + 2]!]! > 0.75 * a ? 1 : 0)), mats: mats as Array<typeof m0>,
    solidBcs: [], ground: [] as string[], potentials: [], floating: [], periodic: [{ id: 'px', select: ['bnd:rect.left', 'bnd:rect.right'] }] };
};
const way = (ks: number[], interpolate = 0) => ({ kPath: ks.map((k, i) => ({ label: `P${i}`, k: [k] })), interpolate });
const bandsOf = (s: object): SolidBands => (s as { wave2d: { bands: SolidBands } }).wave2d.bands;

test('uniform plate, free and shorted: the plate waves of the closed form at every point, and the eigen study there', async () => {
  for (const ground of [[], ['bnd:rect.top', 'bnd:rect.bottom']]) {
    const c = { ...plate([m0]), ground }, s = await solvePiezoBands({ ...c, path: way([0.1, 0.4], 1), nModes: 4 }), b = bandsOf(s);
    assert.equal(b.f.length, 3);
    assert.ok((s as { notes?: string[] }).notes!.every((n) => n.startsWith('bands: ')), `${(s as { notes?: string[] }).notes}`);
    for (const [i, [kr]] of (b.kReduced as Array<[number]>).entries()) {
      // waves of the cell and those folded back by one period
      const ref = [kr, 1 - kr].flatMap((x) => { const k = (2 * Math.PI * x) / (a / 2); return plateWaves(m0, h, k, ground.length > 0, 300, 14000).map((v) => (v * k) / (2 * Math.PI)); });
      b.f[i]!.forEach((f, j) => assert.ok(ref.some((x) => Math.abs(f / x - 1) < (j < 2 ? 1e-3 : 4e-3)), `k ${kr}: ${f} not in ${ref}`));
      const one = await solvePiezo({ ...c, periodic: [{ ...c.periodic[0]!, k: kr }], study: { kind: 'eigen', nModes: 4 } });
      one.steps!.values.forEach((f, j) => assert.ok(Math.abs(b.f[i]![j]! / f - 1) < 1e-9));
    }
  }
});

test('no piezoelectric constants: the elastic bands of two solids, with the same modes followed', async () => {
  const E = [200e9, 3e9], nu = [0.3, 0.35], rho = [7800, 1200], c = plate([0, 1].map((i) => ({ ...isotropic(E[i]!, nu[i]!, rho[i]!), eps })), true), path = way([0, 0.5], 4);
  const pick = (v: number[]) => Float64Array.from(c.matOf, (i) => v[i]!);
  const x = await solvePiezoBands({ ...c, path, nModes: 6 }), y = await solveElasticBloch({ mesh: c.mesh, model: 'plane-strain', E: pick(E), nu: pick(nu), rho: pick(rho), bcs: [], periodic: c.periodic, path, nModes: 6 });
  const p = bandsOf(x), q = bandsOf(y);
  assert.deepEqual(p.f[0]!.slice(0, 2), [0, 0]);
  q.f.forEach((r, i) => r.forEach((f, j) => assert.ok(Math.abs(p.f[i]![j]! - f) <= 1e-7 * f, `${i} ${j}: ${p.f[i]![j]} ${f}`)));
  assert.deepEqual(p.follow, q.follow); assert.deepEqual(p.distance, q.distance); assert.deepEqual(p.fieldSteps, q.fieldSteps); assert.deepEqual(p.lattice, q.lattice);
  assert.equal(x.scalars.fmin_3!.value, Math.min(...p.f.map((r) => r[3]!)));
});

test('zone centre without an electrode: two shifts at 0 Hz, thickness modes of the closed form, the same after a whole turn', async () => {
  const c = plate([m0]), s = await solvePiezoBands({ ...c, path: way([0, 1]), nModes: 6 }), [f, w] = bandsOf(s).f as [number[], number[]];
  assert.equal(f.filter((v) => v === 0).length, 2);
  f.slice(2).forEach((v, i) => assert.ok(Math.abs(v / w[i + 2]! - 1) < 1e-10));
  // no field along the plate and no charge on its faces: stiffened by the coupling across the plate, f = n sqrt(c / rho) / (2 h)
  const stiff = (I: number, J: number) => m0.C[I]![J]! + (m0.e[1]![I]! * m0.e[1]![J]!) / m0.eps[1]![1]!, [A, B, D] = [stiff(1, 1), stiff(1, 5), stiff(5, 5)], c1 = (A + D) / 2 - Math.hypot((A - D) / 2, B);
  for (const n of [1, 2]) { const x = (n * Math.sqrt(c1 / m0.rho)) / (2 * h); assert.ok(f.some((v) => Math.abs(v / x - 1) < 2e-3), `${x} not in ${f}`); }
  assert.ok((s as { notes?: string[] }).notes!.some((n) => n.includes('no mean value')));
  const V = s.fields.find((x) => x.name === 'V_abs' && x.step === 3)!.data;
  assert.ok(V.every(Number.isFinite) && Math.max(...V) > 0);
});

test('3D cell with a hole and air: the inside factored once gives the same modes as a factor at every wavevector', async () => {
  const mesh = boxMesh({ x: [0, a], y: [0, a], z: [0, 0.9 * a], nx: 3, ny: 3, nz: 3, cell: 'tet4' }), nc = nCells(mesh), solid = new Uint8Array(nc);
  // a bar along x and one along y in the middle layer
  for (let e = 0; e < nc; e++) { const c = [0, 1, 2].map((d) => { let t = 0; for (let i = 0; i < 4; i++) t += mesh.nodes[3 * mesh.cells.conn[4 * e + i]! + d]! / 4; return Math.floor(t / ((d === 2 ? 0.3 : 1 / 3) * a)); }); if (c[2] === 1 && (c[0] === 1 || c[1] === 1)) solid[e] = 1; }
  const air = { rho: NaN, eps: [[8.854e-12, 0, 0], [0, 8.854e-12, 0], [0, 0, 8.854e-12]] }, side = (d: string) => ({ id: d, select: [`bnd:box.${d}min`, `bnd:box.${d}max`] });
  const c = { mesh, model: '3d' as const, solid, dielectric: new Uint8Array(nc).fill(1), matOf: Int32Array.from(solid, (v) => 1 - v), mats: [m0, air] as Array<typeof m0>, solidBcs: [], ground: [], potentials: [], floating: [], periodic: [side('x'), side('y')], nModes: 8,
    path: { kPath: [[0.2, 0], [0.5, 0], [0.5, 0.31]].map((k, i) => ({ label: `P${i}`, k })), interpolate: 0 } };
  const x = await solvePiezoBands({ ...c, split: false }), y = await solvePiezoBands({ ...c, split: true }), p = bandsOf(x), q = bandsOf(y);
  p.f.forEach((r, i) => r.forEach((f, j) => assert.ok(Math.abs(q.f[i]![j]! / f - 1) < 1e-8, `${i} ${j}: ${f} ${q.f[i]![j]}`)));
  assert.match(y.stats.solver, /inside of the cell/);
  for (const n of ['normu', 'V_abs']) { const g = (s: typeof x) => s.fields.find((v) => v.name === n && v.step === 0)!.data, u = g(x), v = g(y), top = u.reduce((t, z) => (z > t ? z : t), 0); u.forEach((z, i) => assert.ok(Number.isNaN(z) ? Number.isNaN(v[i]!) : Math.abs(z - v[i]!) < 1e-5 * top)); }
  assert.ok([...(x as { notes?: string[] }).notes!, ...(y as { notes?: string[] }).notes!].every((n) => n.startsWith('bands: ')));
});

test('run from a model file, and refused: no path along a direction that does not repeat, terminals with elements, a stationary study with sides', async () => {
  await assert.rejects(solvePiezoBands({ ...plate([m0]), path: { kPath: [{ label: 'M', k: [0.5, 0.5] }], interpolate: 0 }, nModes: 2 }), /k has 2 components/);
  const spec = (bcs: object[], es: object[] = []) => ({ geometry: { dim: 2, features: [{ id: 'r', type: 'rect', settings: { size: ['1 mm', '1 mm'], center: ['0 mm', '0 mm'] } }] }, materials: [], physics: [{ id: 'u', type: 'elastic', select: ['dom:r'], bcs }, { id: 'v', type: 'electrostatics', select: ['dom:r'], bcs: es }],
    couplings: [{ id: 'pz', type: 'piezoelectric', from: 'u', to: 'v' }], studies: [{ id: 's', type: 'bands', physics: ['u', 'v'], settings: { kPath: [{ label: '0', k: [0] }] } }] });
  const run: any = spec([{ id: 'p', type: 'periodic', select: ['bnd:r.left', 'bnd:r.right'] }]);
  run.physics.forEach((p: any, i: number) => { p.settings = i ? {} : { model: 'plane-strain' }; });
  Object.assign(run, { schema: 'amp-spec/0', id: 'x', title: 'x', mesh: { size: { hmax: '0.5 mm' } }, materials: [{ id: 'm', override: { E: '10 GPa', nu: '0.3', rho: '1000 kg/m^3', eps_r: '4' }, select: ['dom:r'] }] });
  const sol = await runStudy(await prepareRun(run, { studyId: 's' }) as never);
  assert.equal(bandsOf(sol).f[0]!.length, 8); assert.equal(sol.scalars.f_1_0!.value, 0);
  const say = (s: ReturnType<typeof spec>) => piezoReadiness(s as never, s.couplings[0] as never, s.studies[0] as never).join('; ');
  const sides = { id: 'p', type: 'periodic', select: ['bnd:r.left', 'bnd:r.right'] };
  assert.equal(say(spec([sides])), '');
  assert.match(say(spec([])), /needs a cell/);
  assert.match(say(spec([sides], [{ id: 't', type: 'terminal', select: ['bnd:r.top'], settings: { parallel: { C: '1 pF' } } }])), /length|not solved in the bands study/);
});

test('potential that does not repeat: a short cell without charge on any side is stiffened by both components of the field', async () => {
  const L = h / 16, mesh = rectTriMesh({ x: [0, L], y: [-h, 0], nx: 1, ny: 12, order: 2 }), nc = nCells(mesh), ones = new Uint8Array(nc).fill(1);
  const c = { mesh, model: 'plane-strain' as const, solid: ones, dielectric: ones, matOf: new Int32Array(nc), mats: [m0], solidBcs: [], ground: [], potentials: [], floating: [], periodic: [{ id: 'px', select: ['bnd:rect.left', 'bnd:rect.right'] }], path: way([0]), nModes: 4 };
  const first = async (openPotential: boolean): Promise<{ f: number; notes: string[] }> => { const s = await solvePiezoBands({ ...c, openPotential }); return { f: bandsOf(s).f[0]!.find((v) => v > 0)!, notes: (s as { notes?: string[] }).notes! }; };
  /** lowest thickness mode; e D / eps e with the whole permittivity where no charge moves in either direction, or with E along the plate 0 */
  const ref = (both: boolean): number => {
    const [[p, q], [, r]] = m0.eps as [[number, number], [number, number]], det = p * r - q * q, inv = both ? [[r / det, -q / det], [-q / det, p / det]] : [[0, 0], [0, 1 / r]];
    const k = (I: number, J: number) => m0.C[I]![J]! + [0, 1].reduce((t, c) => t + [0, 1].reduce((s, d) => s + m0.e[c]![I]! * inv[c]![d]! * m0.e[d]![J]!, 0), 0), [A, B, D] = [k(1, 1), k(1, 5), k(5, 5)];
    return Math.sqrt(((A + D) / 2 - Math.hypot((A - D) / 2, B)) / m0.rho) / (2 * h);
  };
  const open = await first(true), tied = await first(false);
  assert.ok(ref(true) / ref(false) > 1.02, 'the two cases differ');
  assert.ok(Math.abs(open.f / ref(true) - 1) < 3e-3, `${open.f} ${ref(true)}`);
  assert.ok(Math.abs(tied.f / ref(false) - 1) < 1e-3, `${tied.f} ${ref(false)}`);
  assert.ok(open.notes.some((n) => n.includes('does not repeat')) && !open.notes.some((n) => n.includes('no mean value')));
});

test('potential that does not repeat, at a wavevector: the free constant of the potential is no mode, so the count finds every listed mode and no other', async () => {
  for (const [nx, ny, k] of [[4, 6, 0.25], [5, 7, 0.4], [6, 8, 0.1], [3, 9, 0.33]] as const) {
    const mesh = rectTriMesh({ x: [0, h], y: [-h, 0], nx, ny, order: 2 }), nc = nCells(mesh), ones = new Uint8Array(nc).fill(1);
    const c = { mesh, model: 'plane-strain' as const, solid: ones, dielectric: ones, matOf: new Int32Array(nc), mats: [m0], solidBcs: [], ground: [], potentials: [], floating: [], openPotential: true };
    const sides = { id: 'px', select: ['bnd:rect.left', 'bnd:rect.right'] };
    const low = await solvePiezo({ ...c, periodic: [{ ...sides, k }], study: { kind: 'eigen', nModes: 6 } }), f = low.steps!.values;
    const near = await solvePiezo({ ...c, periodic: [{ ...sides, k }], study: { kind: 'eigen', nModes: 4, shiftHz: (f[2]! + f[3]!) / 2 } });
    const path = await solvePiezoBands({ ...c, periodic: [sides], path: way([k]), nModes: 6 });
    for (const s of [low, near, path]) assert.deepEqual(((s as { notes?: string[] }).notes ?? []).filter((n) => n.includes('may be missing')), [], `${nx} x ${ny}, k ${k}`);
    near.steps!.values.forEach((v) => assert.ok([...f].some((w) => Math.abs(v / w - 1) < 1e-8) || v > f[5]!, `${v}`));
    bandsOf(path).f[0]!.forEach((v, i) => assert.ok(Math.abs(v / f[i]! - 1) < 1e-7));
    // the reference of the potential is its mean over the cell: for equal triangles the mean over the middles of their sides
    const driven = await solvePiezoDriven({ ...c, solidBcs: [{ type: 'traction', select: ['bnd:rect.top'], t: [0, 1e5] }], terminals: [], periodic: [{ ...sides, k }], freqs: [1e6] });
    assert.ok(!((driven as { notes?: string[] }).notes ?? []).some((n) => n.includes('nearly singular')));
    for (const [s, step] of [[low, 5], [path, 5], [driven, 0]] as const) for (const name of ['V_re', 'V_im']) {
      const V = s.fields.find((x) => x.name === name && x.step === step)!.data; let sum = 0, big = 0;
      for (let e = 0; e < nc; e++) for (let q = 3; q < 6; q++) { const v = V[mesh.cells.conn[6 * e + q]!]!; sum += v; big = Math.max(big, Math.abs(v)); }
      assert.ok(Math.abs(sum / (3 * nc)) < 1e-9 * big, `${name} ${sum} ${big}`);
    }
  }
});
