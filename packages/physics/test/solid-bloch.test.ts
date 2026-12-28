// SPDX-License-Identifier: GPL-3.0-or-later
// Waves in periodic solids against closed forms (lane solid-periodic, 2026-12-27). Material values are test inputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { studyReadiness } from '../src/index.ts';
import { cell2d, folded, lamb, path, rayleigh, run, rytov, speeds, worst, type Iso } from './solid-bloch-common.ts';
import { solveElasticBloch } from '../src/elastic/bloch.ts';
import { boxMesh, nCells } from '../src/common/mesh.ts';

const A: Iso = { E: 1e11, nu: 0.25, rho: 5000 }, B: Iso = { E: 3e10, nu: 0.35, rho: 2500 };
const s = speeds(A), q = (v: number | number[], unit: string) => ({ value: v, unit });

for (const model of ['plane-strain', 'plane-stress'] as const) test(`uniform cell, ${model}: folded plane waves of both kinds, error falls with h^4`, async () => {
  const ks = [[0.17, 0.31], [0.5, 0.5]], errs: number[] = [];
  for (const h of [0.25, 0.125]) {
    const r = await run(cell2d({ layers: [{ d: 1, m: A }], b: 0.8, h, model, study: path(...ks), n: 8 }));
    errs.push(Math.max(...ks.map((k, i) => worst(r.bands.f[i]!, folded(r.bands.lattice.b, k, () => [model === 'plane-strain' ? s.cL : s.cPlate, s.cT], 8)))));
    assert.ok(r.detail.orthogonality < 1e-5, `orthogonality ${r.detail.orthogonality}`);
    assert.ok(r.stats.residual! < 1e-6, `residual ${r.stats.residual}`);
  }
  assert.ok(errs[1]! < 3e-4 && errs[0]! / errs[1]! > 10, `errors ${errs}`);
});

test('uniform cell of a turned cubic crystal: plane waves of the Christoffel equation', async () => {
  const c11 = 1.66e11, c12 = 0.64e11, c44 = 0.8e11, rho = 2330, t = Math.PI / 6;   // test inputs
  // c_ijkl of the crystal, its direction [cos t, sin t, 0] along x, contracted with the wave direction (written out here, not taken from the solver)
  const d = (i: number, j: number) => (i === j ? 1 : 0), R = [[Math.cos(t), -Math.sin(t), 0], [Math.sin(t), Math.cos(t), 0], [0, 0, 1]];
  const waves = (K: number[]): number[] => {
    const l = Math.hypot(...K) || 1, n = [0, 1, 2].map((i) => (R[i]![0]! * K[0]! + R[i]![1]! * K[1]!) / l), G = [[0, 0], [0, 0]];
    for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) for (let j = 0; j < 3; j++) for (let m = 0; m < 3; m++) G[i]![k]! += (c12 * d(i, j) * d(k, m) + c44 * (d(i, k) * d(j, m) + d(i, m) * d(j, k)) + (c11 - c12 - 2 * c44) * (i === j && j === k && k === m ? 1 : 0)) * n[j]! * n[m]!;
    const p = (G[0]![0]! + G[1]![1]!) / 2, r = Math.hypot((G[0]![0]! - G[1]![1]!) / 2, G[0]![1]!);
    return [Math.sqrt((p + r) / rho), Math.sqrt((p - r) / rho)];
  };
  const r = await run(cell2d({ layers: [{ d: 1, m: A }], b: 0.8, h: 0.125, study: path([0.17, 0.31]), n: 8,
    materials: [{ id: 'm', override: { C: { symmetry: 'cubic', unit: 'Pa', components: { C11: c11, C12: c12, C44: c44 } }, rho: q(rho, 'kg/m^3') }, select: ['dom:l0'] }],
    crystals: [{ material: 'm', x: [Math.cos(t), Math.sin(t), 0], y: [-Math.sin(t), Math.cos(t), 0] }] }));
  const e = worst(r.bands.f[0]!, folded(r.bands.lattice.b, [0.17, 0.31], waves, 8)), iso = worst(r.bands.f[0]!, folded(r.bands.lattice.b, [0.17, 0.31], () => [s.cL, s.cT], 8));
  assert.ok(e < 1e-3 && iso > 0.02, `crystal ${e}, isotropic ${iso}`);
});

test('surface wave of a half space (cell three wavelengths deep): Rayleigh speed', async () => {
  const r = await run(cell2d({ layers: [{ d: 0.05, m: A }], b: 3, h: 0.05, py: false, bcs: [{ id: 'floor', type: 'fixed', select: ['bnd:l0.bottom'] }], study: { type: 'eigen', settings: {} }, n: 3, kx: 0.05 }));
  assert.ok(Math.abs(r.scalars.f_0!.value / rayleigh(A) - 1) < 5e-5, `${r.scalars.f_0!.value} ${rayleigh(A)}`);
  assert.ok(r.scalars.f_1!.value > s.cT, 'the next mode is a bulk wave');
  // the amplitude dies out with depth
  const u = r.fields.find((f) => f.name === 'normU')!, y = r.nodes; let top = 0, deep = 0;
  u.data.forEach((v, i) => { if (y[2 * i + 1]! > 2.99) top = Math.max(top, v); if (y[2 * i + 1]! < 1) deep = Math.max(deep, v); });
  assert.ok(deep < 0.02 * top, `${deep} ${top}`);
});

test('layers of two materials: Rytov dispersion of both kinds, inside the bands and at the gap edges', async () => {
  const l = [{ d: 0.4, m: A }, { d: 0.6, m: B }], ks = [[0.2, 0], [0.5, 0]];
  const r = await run(cell2d({ layers: l, b: 0.1, h: 0.05, study: path(...ks), n: 8 }));
  const ref = (k: number) => (['cL', 'cT'] as const).flatMap((c) => rytov(l.map((x) => ({ d: x.d, c: speeds(x.m)[c], rho: x.m.rho })), k, 2e4, 8)).sort((a, b) => a - b).slice(0, 8);
  ks.forEach((k, i) => { const e = worst(r.bands.f[i]!, ref(k[0]!)); assert.ok(e < 1.5e-4, `k ${k}: ${e}`); });
  assert.ok(ref(0.5)[1]! / ref(0.5)[0]! > 1.3, 'the reference has a gap');
});

test('free plate: Rayleigh-Lamb modes in 2D; with the sideways waves in 3D, on a box grid', async () => {
  const k = (2 * Math.PI * 0.05) / 0.1, r = await run(cell2d({ layers: [{ d: 0.1, m: A }], b: 1, h: 0.08, py: false, study: { type: 'eigen', settings: {} }, n: 7, kx: 0.05 }));
  const e = worst(r.bands.f[0]!, lamb(A, 1, k, 2e4).slice(0, 7));
  assert.ok(e < 5e-4, `2D ${e}`);
  const b = await run(solid(['xmin', 'xmax'], ['ymin', 'ymax'], { type: 'eigen', settings: { nModes: 7 } }, [0.1, 0]));
  const K = (2 * Math.PI * 0.1) / 0.3, ref = [...lamb(A, 1, K, 1e4), ...[0, 1, 2, 3].map((n) => (s.cT * Math.hypot(K, n * Math.PI)) / (2 * Math.PI))].sort((x, y) => x - y).slice(0, 7);
  assert.ok(worst(b.bands.f[0]!, ref) < 1.5e-3, `3D ${worst(b.bands.f[0]!, ref)}`);
});

/** Box 0.3 x 0.4 x 1 m of material A with two periodic pairs. */
function solid(a: string[], b: string[], study: Record<string, unknown>, k?: number[]): Record<string, unknown> {
  return { schema: 'amp-spec/0', id: 'c', title: 'c', geometry: { dim: 3, features: [{ id: 'c', type: 'box', settings: { center: q([0.15, 0.2, 0.5], 'm'), size: q([0.3, 0.4, 1], 'm') } }] },
    materials: [{ id: 'm', override: { E: q(A.E, 'Pa'), nu: A.nu, rho: q(A.rho, 'kg/m^3') }, select: ['dom:c'] }],
    physics: [{ id: 's', type: 'elastic', select: ['dom:c'], settings: { model: '3d' }, bcs: [a, b].filter((x) => x.length).map((p, i) => ({ id: `p${i}`, type: 'periodic', select: p.map((x) => `bnd:c.${x}`), ...(k ? { settings: { k: k[i] } } : {}) })) }],
    mesh: { size: { hmax: q(0.17, 'm') } }, studies: [{ id: 'st', physics: ['s'], ...study }] };
}

test('3D cell with three periodic directions: folded plane waves; rest motions at the zone centre are 0 Hz and counted', async () => {
  const m = boxMesh({ x: [0, 0.6], y: [0, 0.8], z: [0, 1], nx: 4, ny: 5, nz: 6, cell: 'tet10' }), n = nCells(m), fill = (v: number) => new Float64Array(n).fill(v);
  const at = (d: string) => ({ id: d, select: [`bnd:box.${d}min`, `bnd:box.${d}max`] }), base = { mesh: m, model: '3d' as const, E: fill(A.E), nu: fill(A.nu), rho: fill(A.rho), bcs: [], nModes: 6 };
  const r = await solveElasticBloch({ ...base, periodic: [at('x'), at('y'), at('z')], path: { kPath: [{ label: 'a', k: [0.1, 0.2, 0.3] }, { label: 'G', k: [0, 0, 0] }], interpolate: 0 } });
  const b = (r as unknown as { wave2d: { bands: { f: number[][]; lattice: { b: number[][] } } } }).wave2d.bands;
  assert.ok(worst(b.f[0]!, folded(b.lattice.b, [0.1, 0.2, 0.3], () => [s.cL, s.cT, s.cT], 6)) < 3e-3, `${b.f[0]}`);
  assert.deepEqual(b.f[1]!.map((f) => f === 0), [true, true, true, false, false, false]);
  // a bar with one periodic direction can also turn about its axis; bending waves next to the centre are not taken for rest
  const bar = await solveElasticBloch({ ...base, periodic: [at('z')], path: { kPath: [{ label: 'G', k: [0] }, { label: 'a', k: [0.01] }], interpolate: 0 } });
  const f = (bar as unknown as { wave2d: { bands: { f: number[][] } } }).wave2d.bands.f;
  assert.deepEqual(f[0]!.map((v) => v === 0), [true, true, true, true, false, false]);
  const kz = 2 * Math.PI * 0.01, bend = [0.6, 0.8].map((h) => (kz * kz * h * Math.sqrt(A.E / 12 / A.rho)) / (2 * Math.PI));
  assert.ok(worst(f[1]!.slice(0, 2), bend) < 2e-3, `${f[1]} ${bend}`);
  assert.ok(Math.abs((f[1]![3]! * 2 * Math.PI) / kz / Math.sqrt(A.E / A.rho) - 1) < 1e-3, 'lengthwise wave of a bar');
});

test('eigen study at a wavevector equals the path; modes are followed through a crossing', async () => {
  const cell = (study: { type: string; settings: Record<string, unknown> }, kx?: number) => run(cell2d({ layers: [{ d: 1, m: A }], b: 0.25, h: 0.2, study, n: 5, ...(kx !== undefined ? { kx } : {}) }));
  const p = await cell({ type: 'bands', settings: { kPath: [{ label: 'G', k: [0.02, 0] }, { label: 'X', k: [0.48, 0] }], interpolate: 8 } }), e = await cell({ type: 'eigen', settings: {} }, 0.48);
  p.bands.f.at(-1)!.forEach((f, i) => assert.ok(Math.abs(e.scalars[`f_${i}`]!.value / f - 1) < 1e-9));
  // the lengthwise wave starts as the second mode, crosses the folded sideways wave and stays on its straight line
  const line = p.bands.kReduced.map((k) => k[0]! * s.cL), last = p.bands.f.length - 1;
  line.forEach((f, i) => assert.ok(Math.abs(p.scalars[`follow_1_${i}`]!.value / f - 1) < 2e-3, `point ${i}`));
  assert.equal(p.bands.follow[0]![1], 1);
  assert.equal(p.bands.follow[last]![1], 2, 'third in the list behind the crossing');
});

test('what a periodic solid does not take is refused', async () => {
  const cell = (o: Record<string, unknown>, study: { type: string; settings: Record<string, unknown> } = { type: 'eigen', settings: {} }) => run(cell2d({ layers: [{ d: 1, m: A }], b: 1, h: 0.4, py: false, study, n: 2, ...o } as Parameters<typeof cell2d>[0]));
  await assert.rejects(cell({}, { type: 'stationary', settings: {} }), /periodic conditions of a solid are used by eigen, bands and frequency studies; a stationary study would ignore them/);
  await assert.rejects(cell({ bcs: [{ id: 'f', type: 'fixed', select: ['bnd:l0.left'] }] }), /give both sides the same wall conditions/);
  await assert.rejects(cell({ bcs: [] }, { type: 'bands', settings: { kPath: [{ label: 'a', k: [0.1, 0.1] }] } }), /1 periodic direction/);
});

test('modes of equal frequency that part are followed one by one: the four rest motions of a bar at the zone centre', async () => {
  const m = boxMesh({ x: [0, 0.6], y: [0, 0.8], z: [0, 1], nx: 2, ny: 2, nz: 3, cell: 'tet10' }), n = nCells(m), fill = (v: number) => new Float64Array(n).fill(v);
  const r = await solveElasticBloch({ mesh: m, model: '3d', E: fill(A.E), nu: fill(A.nu), rho: fill(A.rho), bcs: [], nModes: 5, periodic: [{ id: 'z', select: ['bnd:box.zmin', 'bnd:box.zmax'] }], path: { kPath: [{ label: 'G', k: [0] }, { label: 'a', k: [0.06] }], interpolate: 2 } });
  const b = (r as unknown as { wave2d: { bands: { f: number[][]; follow: number[][] } } }).wave2d.bands;
  for (const row of b.follow) assert.deepEqual(row.slice(0, 4), [0, 1, 2, 3]);
});

test('shipped model of surface waves: the ten frequencies of a free plate', async () => {
  const r = await run(parseYaml(readFileSync(new URL('../../../sims/surface-wave-cell.yaml', import.meta.url), 'utf8')).data as Record<string, unknown>);
  const ref = lamb({ E: 165e9, nu: 0.22, rho: 2330 }, 1e-6, (2 * Math.PI) / 2e-6, 3e10).slice(0, 10), f = ref.map((_, i) => r.scalars[`f_${i}`]!.value);
  assert.ok(worst(f, ref) < 1e-4, `${f} ${ref}`);
});

test('very long waves: a bending wave is never 0 Hz, and a frequency that rounding hides is named', async () => {
  const wave = (h: number, k: number) => run(cell2d({ layers: [{ d: 1, m: A }], b: h, h: 0.2, py: false, study: { type: 'eigen', settings: {} }, n: 3, kx: k }));
  const thin = (h: number, k: number) => 2 * Math.PI * k * k * h * Math.sqrt(A.E / 12 / A.rho / (1 - A.nu ** 2));
  const said = (r: { notes?: string[] }) => (r.notes ?? []).filter((n) => /not resolved/.test(n)).length;
  for (const [h, k] of [[0.8, 1e-4], [0.2, 3e-4], [0.8, 1e-5]] as const) { const r = await wave(h, k); assert.ok(Math.abs(r.bands.f[0]![0]! / thin(h, k) - 1) < 1e-5, `${h} ${k}: ${r.bands.f[0]![0]}, plate ${thin(h, k)}`); assert.equal(said(r), 0); }
  const hidden = await wave(0.8, 1e-8), centre = await wave(0.8, 0);
  assert.ok(hidden.bands.f[0]![0]! > 0); assert.equal(said(hidden), 1);
  assert.deepEqual(centre.bands.f[0]!.map((f) => f === 0), [true, true, false]);
});

test('what cannot be solved is said before the run, in the words of the run', async () => {
  const spec = (study: { type: string; settings: Record<string, unknown> }, o = {}) => cell2d({ layers: [{ d: 1, m: A }], b: 1, h: 0.5, py: false, study, n: 2, ...o }) as any;
  const bands = (k: number[]) => ({ type: 'bands', settings: { kPath: [{ label: 'a', k }] } }), open = spec(bands([0.1])); open.physics[0].bcs = [];
  const axi = spec({ type: 'eigen', settings: {} }); axi.geometry.axisym = true; axi.physics[0].settings.model = 'axisym';
  const light = (s: any, periodic = true) => { s.physics[0].type = 'emw-2d'; s.physics[0].settings = { polarization: 'TM' }; s.materials[0].override = { eps_r: 1, mu_r: 1 }; if (!periodic) s.physics[0].bcs = []; return s; };
  const swept = spec({ type: 'stationary', settings: {} }); swept.studies.push({ id: 'sw', type: 'parametric', physics: ['s'], settings: { study: 'st', sweep: [] } });
  const said = (s: any, id: string, re: RegExp) => assert.ok(studyReadiness(s, id).reasons.some((r) => re.test(r)), `${re}: ${studyReadiness(s, id).reasons}`);
  said(spec({ type: 'stationary', settings: {} }), 'st', /a stationary study would ignore them/); said(swept, 'sw', /a stationary study would ignore them/);
  said(open, 'st', /needs a cell with one or more periodic/); said(axi, 'st', /not supported in an axisymmetric model/);
  for (const s of [spec(bands([0.1, 0.2])), light(spec(bands([0.1, 0.2])))]) { said(s, 'st', /path point 'a': k has 2 components but the cell has 1 periodic direction/); await assert.rejects(run(s), /k has 2 components but the cell has 1 periodic direction/); }
  said(light(spec(bands([0.1])), false), 'st', /needs periodic conditions/);
  for (const s of [spec(bands([0.1])), light(spec(bands([0.1]))), spec({ type: 'eigen', settings: {} })]) assert.deepEqual(studyReadiness(s, 'st').reasons, []);
});

test('three equal loose blocks at a very long wave: every mode three times', async () => {
  const m = boxMesh({ x: [0, 5], y: [0, 1], z: [0, 1], nx: 5, ny: 1, nz: 1, cell: 'tet4' }), mask = Uint8Array.from({ length: nCells(m) }, (_, e) => (Math.floor([0, 1, 2, 3].reduce((x, a) => x + m.nodes[3 * m.cells.conn[4 * e + a]!]! / 4, 0)) % 2 ? 0 : 1)), on = (v: number) => Float64Array.from(mask, (x) => (x ? v : NaN));
  for (const [nModes, split] of [[6, true], [18, false]] as const) {
    const r = await solveElasticBloch({ mesh: m, model: '3d', E: on(1e11), nu: on(0.3), rho: on(5000), mask, bcs: [], nModes, split, periodic: [{ id: 'y', select: ['bnd:box.ymin', 'bnd:box.ymax'] }], path: { kPath: [{ label: 'a', k: [1e-3] }], interpolate: 0 } } as never), f = (r as unknown as { wave2d: { bands: { f: number[][] } } }).wave2d.bands.f[0]!;
    for (let i = 0; i < nModes; i += 3) assert.ok(Math.abs(f[i + 2]! / f[i]! - 1) < 1e-4, `${f}`);
    assert.equal(r.warnings, undefined);
  }
});
