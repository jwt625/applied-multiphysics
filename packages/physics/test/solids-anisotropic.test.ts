// SPDX-License-Identifier: GPL-3.0-or-later
// Direction-dependent elasticity, rollers along a direction and support forces (DevLog-072). References: closed forms for
// cubic and orthotropic bars, the isotropic path, the same body unturned, and guided waves of a crystal plate from
// validation/solids/plate_waves.py (own through-thickness solution, checked by partial waves and Rayleigh-Lamb).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { prepareRun, runStudy, stiffnessInUse } from '../src/index.ts';
import { orientationMatrix } from '../src/elastic/crystal.ts';
import { rotateStiffness, stiffnessMatrix } from '../src/coupled/tensors.ts';

type Any = any;
const SI = { symmetry: 'cubic', unit: 'GPa', components: { C11: 165.64, C12: 63.94, C44: 79.51 } };   // Hall 1967, materials/silicon.yaml
const rel = (a: number, b: number): number => Math.abs(a / b - 1);
const run = async (spec: Any, o: Any = {}): Promise<Any> => runStudy(await prepareRun({ spec, library: null, ...o } as Any));
const field = (s: Any, n: string): Float64Array => s.fields.find((f: Any) => f.name === n).data;
const near = (got: ArrayLike<number>, want: number, tol: number, scale = Math.abs(want)): void => { for (let i = 0; i < got.length; i++) assert.ok(Math.abs(got[i]! - want) <= tol * scale, `${i}: ${got[i]} against ${want}`); };

/** Box 4 x 1 x 1 m pulled along x by 1 MPa on rollers. */
const bar = (mat: Any, el: Any = {}, o: Any = {}): Any => ({
  schema: 'amp-spec/0', id: 'bar', title: 'bar', params: {},
  geometry: { dim: 3, features: [{ id: 'b', type: 'box', settings: { size: ['4 m', '1 m', '1 m'], center: ['2 m', '0.5 m', '0.5 m'] } }] },
  materials: [{ id: 's', select: ['dom:b'], ...mat }],
  physics: [{ id: 'el', type: 'elastic', select: ['dom:b'], settings: { model: '3d', ...el }, bcs: [
    { id: 'x0', type: 'roller', select: ['bnd:b.xmin'] }, { id: 'y0', type: 'roller', select: ['bnd:b.ymin'] }, { id: 'z0', type: 'roller', select: ['bnd:b.zmin'] },
    { id: 'pull', type: 'boundary-load', select: ['bnd:b.xmax'], settings: { traction: ['1 MPa', '0 Pa', '0 Pa'] } }, ...(o.bcs ?? [])] }],
  mesh: { size: { hmax: '1 m' } }, studies: [{ id: 'st', type: 'stationary', physics: ['el'] }],
});
/** Rectangle 2 x 1 m in 2D. */
const sheet = (mat: Any, settings: Any, bcs: Any[], o: Any = {}): Any => ({
  schema: 'amp-spec/0', id: 'sheet', title: 'sheet', params: {},
  geometry: { dim: 2, ...(o.axisym ? { axisym: true } : {}), features: o.features ?? [{ id: 'p', type: 'rect', settings: { size: ['2 m', '1 m'], center: ['1 m', '0.5 m'] } }] },
  materials: [{ id: 's', select: ['dom:p'], ...mat }], physics: [{ id: 'el', type: 'elastic', select: ['dom:p'], settings, bcs }],
  mesh: { size: { hmax: o.h ?? '0.4 m' } }, studies: [o.study ?? { id: 'st', type: 'stationary', physics: ['el'] }],
});

// The transverse strains differ across a low-symmetry direction, and shear appears for [123]: the bar is then held only
// against rigid motion, so its stress stays uniform.
test('cubic bar pulled along [100], [110], [111] and [123]: Young modulus and Poisson ratios of the closed formula', async () => {
  const { C11, C12, C44 } = SI.components, det = (C11 - C12) * (C11 + 2 * C12);
  const s11 = (C11 + C12) / det, s12 = -C12 / det, s44 = 1 / C44, S = s11 - s12 - s44 / 2;
  for (const [x, y] of [[[1, 0, 0], [0, 1, 0]], [[1, 1, 0], [-1, 1, 0]], [[1, 1, 1], [1, -1, 0]], [[1, 2, 3], [3, 0, -1]]] as number[][][]) {
    const l = x!.map((v) => v / Math.hypot(...x!)), m = y!.map((v) => v / Math.hypot(...y!));
    const exx = (s11 - 2 * S * ((l[0]! * l[1]!) ** 2 + (l[1]! * l[2]!) ** 2 + (l[2]! * l[0]!) ** 2)) * 1e-3;   // 1 MPa / GPa
    const eyy = (s12 + S * l.reduce((t, v, i) => t + v * v * m[i]! ** 2, 0)) * 1e-3;
    const spec = bar({ override: { C: SI } }, { crystals: [{ material: 's', x, y }] });
    spec.geometry.features = [{ id: 'r', type: 'rect', settings: { size: ['4 m', '1 m'], center: ['2 m', '0.5 m'] } }, { id: 'b', type: 'extrude', settings: { layers: [{ id: 'one', thickness: '1 m', sketch: ['r'] }] } }];
    spec.materials[0].select = ['dom:r']; spec.physics[0].select = ['dom:r'];
    spec.physics[0].bcs = [
      { id: 'pull', type: 'boundary-load', select: ['bnd:r.right'], settings: { traction: ['1 MPa', '0 Pa', '0 Pa'] } },
      { id: 'push', type: 'boundary-load', select: ['bnd:r.left'], settings: { traction: ['-1 MPa', '0 Pa', '0 Pa'] } },
      { id: 'a', type: 'displacement', select: ['pnt:r.p0.one.bottom'], settings: { ux: '0 m', uy: '0 m', uz: '0 m' } },
      { id: 'c', type: 'displacement', select: ['pnt:r.p1.one.bottom'], settings: { uy: '0 m', uz: '0 m' } },
      { id: 'd', type: 'displacement', select: ['pnt:r.p3.one.bottom'], settings: { uz: '0 m' } }];
    const sol = await run(spec), u = field(sol, 'u'), X = sol.mesh.nodes as Float64Array;
    near(field(sol, 'sxx'), 1e6, 1e-9);
    let n = 0;
    for (let v = 0; v < X.length / 3; v++) {
      const [px, py, pz] = [X[3 * v]!, X[3 * v + 1]!, X[3 * v + 2]!];
      if (py === 0 && pz === 0 && px === 4) { assert.ok(rel(u[3 * v]!, 4 * exx) < 1e-9, `${x}: ${u[3 * v]! / 4} against ${exx}`); n++; }
      if (px === 0 && pz === 0 && py === 1) { assert.ok(rel(u[3 * v + 1]!, eyy) < 1e-9, `${x}: ${u[3 * v + 1]} against ${eyy}`); n++; }
    }
    assert.equal(n, 2);
  }
});

const E = 160e9, nu = 0.25, lam = (E * nu) / ((1 + nu) * (1 - 2 * nu)), mu = E / (2 * (1 + nu));
const ISO = { override: { E: '160 GPa', nu, rho: '2329 kg/m^3', alpha: '1e-6 1/K' } };
const ISO_C = { override: { C: { symmetry: 'cubic', unit: 'Pa', components: { C11: lam + 2 * mu, C12: lam, C44: mu } }, rho: '2329 kg/m^3', alpha: '1e-6 1/K' } };
const ISO_S = { override: { compliance: { symmetry: 'orthotropic', unit: '1/Pa', components: { S11: 1 / E, S22: 1 / E, S33: 1 / E, S12: -nu / E, S13: -nu / E, S23: -nu / E, S44: 1 / mu, S55: 1 / mu, S66: 1 / mu } } } };

test('an isotropic tensor, turned or not, gives the solution from E and nu in every model', async () => {
  const load = { id: 'l', type: 'boundary-load', select: ['bnd:p.right'], settings: { traction: ['1 MPa', '2 MPa'] } }, fix = { id: 'f', type: 'fixed', select: ['bnd:p.left'] };
  const cry = [{ material: 's', x: [1, 2, 3], y: [3, 0, -1] }];
  const same = (a: Any, b: Any): void => { for (const f of a.fields) { const g = field(b, f.name); let big = 0; for (const v of f.data) big = Math.max(big, Math.abs(v)); if (big > 0) for (let i = 0; i < g.length; i++) assert.ok(Math.abs(g[i]! - f.data[i]) <= 1e-10 * Math.max(big, f.unit === 'Pa' ? 1e6 : 0), `${f.name} ${i}: ${g[i]} ${f.data[i]}`); } };
  for (const model of ['plane-stress', 'plane-strain', 'axisym']) {
    const ax = model === 'axisym', o = { axisym: ax }, bcs = ax ? [{ ...fix, select: ['bnd:p.bottom'] }, { ...load, select: ['bnd:p.top'] }] : [fix, load];
    const a = await run(sheet(ISO, { model }, bcs, o));
    for (const mat of [ISO_C, ISO_S]) for (const s of [{}, { crystals: cry }]) same(a, await run(sheet(mat, { model, ...s }, bcs, o)));
  }
  const l3 = [{ id: 'side', type: 'boundary-load', select: ['bnd:b.ymax'], settings: { traction: ['0 Pa', '1 MPa', '3 MPa'] } }];
  same(await run(bar(ISO, {}, { bcs: l3 })), await run(bar(ISO_C, { crystals: cry }, { bcs: l3 })));
});

test('plane stress, orthotropic sheet turned by 30 deg: closed modulus and shear coupling off the axis', async () => {
  // test numbers of a unidirectional composite: E1 140 GPa, E2 10 GPa, nu12 0.3, G12 5 GPa
  const S = { S11: 1 / 140, S22: 1 / 10, S33: 1 / 10, S12: -0.3 / 140, S13: -0.3 / 140, S23: -0.4 / 10, S44: 2.8 / 10, S55: 1 / 5, S66: 1 / 5 }, t = Math.PI / 6;
  const c = Math.cos(t), s = Math.sin(t);
  const sxx = S.S11 * c ** 4 + S.S22 * s ** 4 + (2 * S.S12 + S.S66) * (s * c) ** 2;
  const syy = S.S12 * (s ** 4 + c ** 4) + (S.S11 + S.S22 - S.S66) * (s * c) ** 2;
  const spec = sheet({ override: { compliance: { symmetry: 'orthotropic', unit: '1/GPa', components: S } } }, { model: 'plane-stress', crystals: [{ material: 's', x: [1, 0, 0], y: [0, 1, 0], rotation: '30 deg' }] }, [
    { id: 'r', type: 'boundary-load', select: ['bnd:p.right'], settings: { traction: ['1 MPa', '0 Pa'] } }, { id: 'l', type: 'boundary-load', select: ['bnd:p.left'], settings: { traction: ['-1 MPa', '0 Pa'] } },
    { id: 'a', type: 'displacement', select: ['pnt:p.p0'], settings: { ux: '0 m', uy: '0 m' } }, { id: 'b', type: 'displacement', select: ['pnt:p.p1'], settings: { uy: '0 m' } }]);
  const sol = await run(spec), u = field(sol, 'u'), X = sol.mesh.nodes as Float64Array;
  let n = 0;
  for (let v = 0; v < X.length / 2; v++) {
    if (X[2 * v] === 2 && X[2 * v + 1] === 0) { assert.ok(rel(u[2 * v]!, 2 * sxx * 1e-3) < 1e-9); n++; }
    if (X[2 * v] === 0 && X[2 * v + 1] === 1) { assert.ok(rel(u[2 * v + 1]!, syy * 1e-3) < 1e-9); n++; }
  }
  assert.equal(n, 2);
});

test('guided waves of a (001) silicon plate along [100] and [110] against the through-thickness solution', async () => {
  const ref = JSON.parse(fs.readFileSync(new URL('../../../validation/solids/plate_waves.json', import.meta.url), 'utf8'));
  const strip = (x: number[], h: string): Any => sheet({ override: { C: SI, rho: '2329 kg/m^3' } }, { model: 'plane-strain', crystals: [{ material: 's', x, y: [0, 0, 1] }] },
    [{ id: 'ends', type: 'roller', select: ['bnd:p.left'] }, { id: 'end2', type: 'roller', select: ['bnd:p.right'] }],
    { h, features: [{ id: 'p', type: 'rect', settings: { size: ['40 um', '10 um'], center: ['20 um', '0 um'] } }], study: { id: 'e', type: 'eigen', physics: ['el'], settings: { nModes: 11 } } });
  for (const [name, x] of [['100', [1, 0, 0]], ['110', [1, 1, 0]]] as Array<[string, number[]]>) {
    const err: number[] = [];
    for (const h of ['5 um', '2.5 um', '1.25 um']) {
      const f = (await run(strip(x, h))).steps.values as number[];
      assert.ok(f[0]! < 1e3);   // free shift along the normal
      err.push(Math.max(...ref.cases[name].f_Hz.slice(0, 10).map((r: number, i: number) => rel(f[i + 1]!, r))));
    }
    const order = Math.log2(err[1]! / err[2]!);
    console.log(`plate waves [${name}]: largest relative error of 10 modes ${err.map((e) => e.toExponential(2)).join(', ')}, order ${order.toFixed(2)}`);
    assert.ok(err[2]! < 1e-4 && order > 3, `${err} ${order}`);
  }
});

const sum = (s: Any, c: string): number => s.scalars[`R${c}_total`].value + s.scalars[`load_${c}`].value;

test('body turned by 30 deg on oblique rollers equals the unturned body; reactions balance the loads', async () => {
  // rectangle 2 x 1 on rollers left and bottom, loaded at the top; the same as a polygon turned about the origin
  const t = Math.PI / 6, c = Math.cos(t), s = Math.sin(t), rot = (p: number[]) => [c * p[0]! - s * p[1]!, s * p[0]! + c * p[1]!];
  const poly = (turn: boolean): Any => {
    const pts = [[0, 0], [2, 0], [2, 1], [0, 1]].map((p) => (turn ? rot(p) : p).map((v) => `${v} m`)), dir = (v: number[]) => (turn ? rot(v) : v).map((x) => `${x} MPa`);
    return sheet(ISO, { model: 'plane-stress', reactions: true, thickness: '2 m' }, [
      { id: 'left', type: 'roller', select: ['bnd:p.e3'] }, { id: 'bottom', type: 'roller', select: ['bnd:p.e0'] },
      { id: 'top', type: 'boundary-load', select: ['bnd:p.e2'], settings: { traction: dir([3, -2]) } }], { features: [{ id: 'p', type: 'polygon', settings: { points: pts } }], h: '10 m' });
  };
  const a = await run(poly(false), { hFactor: 1 }), b = await run(poly(true), { hFactor: 1 });
  assert.equal(a.mesh.nodes.length, b.mesh.nodes.length);
  const ua = field(a, 'u'), ub = field(b, 'u'), X = a.mesh.nodes, Y = b.mesh.nodes;
  let hit = 0, big = 0; for (const v of ua) big = Math.max(big, Math.abs(v));
  for (let v = 0; v < X.length / 2; v++) {
    const p = rot([X[2 * v], X[2 * v + 1]]), w = Array.from({ length: Y.length / 2 }, (_, i) => i).find((i) => Math.hypot(Y[2 * i] - p[0]!, Y[2 * i + 1] - p[1]!) < 1e-9);
    if (w === undefined) continue;
    const q = rot([ua[2 * v]!, ua[2 * v + 1]!]); hit++;
    assert.ok(Math.hypot(ub[2 * w]! - q[0]!, ub[2 * w + 1]! - q[1]!) < 1e-9 * big);
  }
  assert.equal(hit, X.length / 2);
  for (const x of [a, b]) for (const k of ['x', 'y']) assert.ok(Math.abs(sum(x, k)) < 1e-9 * 12e6);
  assert.ok(rel(a.scalars.load_x.value, 12e6) < 1e-12 && a.scalars.load_x.unit === 'N');
  assert.ok(rel(a.scalars.Ry_bottom.value, 8e6) < 1e-9 && rel(a.scalars.Rx_left.value, -12e6) < 1e-9 && Math.abs(a.scalars.Rx_bottom.value) < 1);
  // the turned bottom roller pushes along its own normal
  const n = rot([0, 1]); assert.ok(rel(b.scalars.Rx_bottom.value, 8e6 * n[0]!) < 1e-9 && rel(b.scalars.Ry_bottom.value, 8e6 * n[1]!) < 1e-9);
});

test('support forces in 3D (direct and iterative) and on the full circle in axisymmetry', async () => {
  const bcs = [{ id: 'side', type: 'boundary-load', select: ['bnd:b.ymax'], settings: { traction: ['0 Pa', '1 MPa', '3 MPa'] } }];
  const spec = bar({ override: { C: SI } }, { crystals: [{ material: 's', x: [1, 2, 3], y: [3, 0, -1] }], reactions: true }, { bcs });
  spec.physics[0].bcs[0].type = 'fixed';
  const d = await run(spec);
  for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(sum(d, k)) < 1e-9 * 12e6, k);
  const it = structuredClone(spec); it.studies[0].settings = { solver: 'amg-pcg' };
  const i = await run(it);
  for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(sum(i, k)) < 1e-6 * 12e6, `${k} ${sum(i, k)}`);
  assert.ok(rel(i.scalars.u_max.value, d.scalars.u_max.value) < 1e-6);
  // cylinder radius 2, height 1, pressed at the top with 1 MPa: pi r^2 p
  const a = await run(sheet(ISO, { model: 'axisym', reactions: true }, [{ id: 'base', type: 'fixed', select: ['bnd:p.bottom'] }, { id: 'press', type: 'pressure', select: ['bnd:p.top'], settings: { p: '1 MPa' } }], { axisym: true }));
  assert.ok(rel(a.scalars.Rz_base.value, 4e6 * Math.PI) < 1e-9 && a.scalars.Rx_total === undefined);
});

test('heated crystal that cannot expand: stress -(C11 + 2 C12) alpha dT in 3D and plane strain, support forces included', async () => {
  const mat = { override: { C: SI, alpha: '2e-6 1/K', k: '1 W/(m*K)' } }, cry = [{ material: 's', x: [1, 1, 0], y: [-1, 1, 0] }];
  const hot = (spec: Any, sides: string[]): Any => {
    spec.physics[0].bcs = sides.map((s, i) => ({ id: `h${i}`, type: 'roller', select: [s] }));
    spec.physics.unshift({ id: 'ht', type: 'heat', select: spec.physics[0].select, bcs: [{ id: 'T', type: 'temperature', select: sides, settings: { T: '393 K' } }] });
    spec.couplings = [{ id: 'te', type: 'thermal-expansion', from: 'ht', to: 'el', settings: { Tref: '293 K' } }];
    spec.studies[0].physics = ['ht', 'el'];
    return spec;
  };
  const want = -(165.64 + 2 * 63.94) * 1e9 * 2e-6 * 100;
  const d3 = await run(hot(bar(mat, { crystals: cry, reactions: true }), ['xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax'].map((x) => `bnd:b.${x}`)), { physicsId: 'el' });
  for (const n of ['sxx', 'syy', 'szz']) near(field(d3, n), want, 1e-9);
  const R = d3.scalars['Rx_h1'] ?? d3.scalars['el.Rx_h1'];
  assert.ok(rel(R.value, want) < 1e-9, String(R.value));   // 1 m^2 face, pushed back along -x
  const d2 = await run(hot(sheet(mat, { model: 'plane-strain', crystals: cry }, []), ['left', 'right', 'top', 'bottom'].map((x) => `bnd:p.${x}`)), { physicsId: 'el' });
  for (const n of ['sxx', 'syy', 'szz']) near(field(d2, n), want, 1e-9);
});

test('modes and iterative solve with oblique rollers equal those of the unturned body', async () => {
  const t = Math.PI / 5, rot = (p: number[]) => [Math.cos(t) * p[0]! - Math.sin(t) * p[1]!, Math.sin(t) * p[0]! + Math.cos(t) * p[1]!];
  const poly = (turn: boolean, study: Any): Any => sheet(ISO, { model: 'plane-strain' }, [{ id: 'left', type: 'roller', select: ['bnd:p.e3'] }, { id: 'bottom', type: 'roller', select: ['bnd:p.e0'] },
    ...(study.type === 'eigen' ? [] : [{ id: 'top', type: 'pressure', select: ['bnd:p.e2'], settings: { p: '1 MPa' } }])],
  { features: [{ id: 'p', type: 'polygon', settings: { points: [[0, 0], [2, 0], [2, 1], [0, 1]].map((p) => (turn ? rot(p) : p).map((v) => `${v} m`)) } }], h: '0.3 m', study });
  const eig = { id: 'e', type: 'eigen', physics: ['el'], settings: { nModes: 4 } }, it = { id: 'st', type: 'stationary', physics: ['el'], settings: { solver: 'amg-pcg' } };
  const a = await run(poly(false, eig)), b = await run(poly(true, eig));
  // the triangulation of the turned body may differ: agreement within the mesh error, exact answer for the uniform state
  a.steps.values.forEach((f: number, i: number) => assert.ok(rel(b.steps.values[i], f) < 2e-4, `${f} ${b.steps.values[i]}`));
  const s = await run(poly(true, it));
  assert.match(String(s.stats.solver), /amg/);
  near(field(s, 'mises'), 1e6 * Math.sqrt(1 - nu + nu * nu), 1e-6);
});

test('roller along a given direction on a curved side; displacement as an expression of the position', async () => {
  const disk = (load: string[], more: Any[] = []): Any => sheet(ISO, { model: 'plane-strain', reactions: true }, [{ id: 'arc', type: 'roller', select: ['bnd:p.edge'], ...(more.length ? { settings: { normal: [1, 1] } } : {}) }, { id: 'l', type: 'boundary-load', select: ['bnd:p.edge'], settings: { traction: load } }, ...more],
    { features: [{ id: 'p', type: 'circle', settings: { radius: '2 m', center: ['0 m', '0 m'] } }] });
  await assert.rejects(run(disk(['1 MPa', '0 Pa'])), /not one flat side/);
  await assert.rejects(run(disk(['1 MPa', '0 Pa'], [{ id: 'n', type: 'free', select: ['bnd:p.edge'] }])), /rigid/);   // free along (1, -1)
  const sq = sheet(ISO, { model: 'plane-stress' }, [{ id: 'd', type: 'displacement', select: ['bnd:p.left', 'bnd:p.right', 'bnd:p.top', 'bnd:p.bottom'], settings: { ux: '1e-3*x + 2e-3*y', uy: '-1e-3*y' } }]);
  const s = await run(sq), u = field(s, 'u'), X = s.mesh.nodes;
  for (let v = 0; v < X.length / 2; v++) assert.ok(Math.abs(u[2 * v]! - 1e-3 * X[2 * v] - 2e-3 * X[2 * v + 1]) < 1e-14 && Math.abs(u[2 * v + 1]! + 1e-3 * X[2 * v + 1]) < 1e-14);
  near(field(s, 'sxx'), (E / (1 - nu * nu)) * (1e-3 - nu * 1e-3), 1e-9);
});

test('inputs that would give a silent wrong answer stop with a way out', async () => {
  const fix = [{ id: 'f', type: 'fixed', select: ['bnd:p.left'] }], C = { override: { C: SI, rho: '1 kg/m^3' } };
  const go = (mat: Any, settings: Any, o: Any = {}) => run(sheet(mat, settings, fix, o));
  await assert.rejects(go(C, { model: 'plane-strain', crystals: [{ material: 's', x: [1, 2, 3], y: [3, 0, -1] }] }), /use a 3D model/);
  await assert.rejects(go(C, { model: 'axisym', crystals: [{ material: 's', x: [1, 0, 0], y: [0, 1, 0] }] }, { axisym: true }), /not axisymmetric/);
  await assert.rejects(go(C, { model: 'plane-stress', crystals: [{ material: 's', x: [1, 0, 0] }] }), /exactly two of x, y, z/);
  await assert.rejects(go(C, { model: 'plane-stress', crystals: [{ material: 's', x: [1, 0, 0], y: [1, 1, 0] }] }), /not perpendicular/);
  await assert.rejects(go(C, { model: 'plane-stress', crystals: [{ material: 'q', x: [1, 0, 0], y: [0, 1, 0] }] }), /does not have/);
  await assert.rejects(go({ override: { E: '1 GPa', nu: 0.3 } }, { model: 'plane-stress', crystals: [{ material: 's', x: [1, 0, 0], y: [0, 1, 0] }] }), /no stiffness tensor/);
  await assert.rejects(go({ override: { C: { symmetry: 'cubic', unit: 'GPa', components: { C11: 100, C12: 120, C44: 50 } } } }, { model: 'plane-stress' }), /not positive definite/);
  const n = (await go({ override: { ...C.override, E: '1 GPa', nu: 0.3 } }, { model: 'plane-stress' })).notes as string[];
  assert.ok(n.some((x) => /E and nu of the model are not used/.test(x)) && n.some((x) => /crystal axes x, y, z along the model axes/.test(x)));
});

// 1 m cube of S or C, elastic and electrostatics coupled, pulled along x with free sides: every strain is uniform
const S = { symmetry: 'orthotropic', unit: '1/TPa', components: { S11: 10, S22: 20, S33: 25, S12: -3, S13: -2, S23: -5, S44: 40, S55: 30, S66: 25 } };
const coupled = (override: Any, extra: Any = {}): Any => ({
  schema: 'amp-spec/0', id: 'c', title: 'c', params: {}, geometry: { dim: 3, features: [{ id: 'b', type: 'box', settings: { size: ['1 m', '1 m', '1 m'], center: ['0.5 m', '0.5 m', '0.5 m'] } }] },
  materials: [{ id: 's', override: { rho: '1000 kg/m^3', eps_r: 4, ...override }, select: ['dom:b'] }],
  physics: [{ id: 'el', type: 'elastic', select: ['dom:b'], settings: { model: '3d' }, bcs: [...['x', 'y', 'z'].map((d) => ({ id: d, type: 'roller', select: [`bnd:b.${d}min`] })), { id: 'p', type: 'pressure', select: ['bnd:b.xmax'], settings: { p: '-1 MPa' } }] },
    { id: 'es', type: 'electrostatics', select: ['dom:b'], bcs: [{ id: 'g', type: 'ground', select: ['bnd:b.zmin'] }] }],
  couplings: [{ id: 'pz', type: 'piezoelectric', from: 'el', to: 'es', ...extra }], mesh: { size: { hmax: '0.6 m' } }, studies: [{ id: 'st', type: 'stationary', physics: ['el', 'es'] }],
});
const corner = (s: Any): number[] => { const X = s.mesh.nodes, u = field(s, 'u'); for (let v = 0; v < X.length / 3; v++) if (X[3 * v] === 1 && X[3 * v + 1] === 1 && X[3 * v + 2] === 1) return [u[3 * v]!, u[3 * v + 1]!, u[3 * v + 2]!]; return []; };

test('piezoelectric run: takes the compliance tensor also when E and nu are given, says so, and turns it', async () => {
  const both = { compliance: S, E: '200 GPa', nu: 0.3 }, c = S.components;
  const s = await run(coupled(both));
  [c.S11, c.S12, c.S13].forEach((v, i) => assert.ok(rel(corner(s)[i]!, v * 1e-12 * 1e6) < 1e-9, `${i}: ${corner(s)}`));
  assert.ok(s.notes.some((x: string) => /E and nu of the model are not used/.test(x)));
  // model x along the third axis of the tensor, z along its first (quarter turn about y)
  const t = await run(coupled(both, { settings: { crystals: [{ material: 's', cut: 'y', propagation: 'x' }] } }));
  [c.S33, c.S23, c.S13].forEach((v, i) => assert.ok(rel(corner(t)[i]!, v * 1e-12 * 1e6) < 1e-9, `turned ${i}: ${corner(t)}`));
  const iso = await run(coupled({ E: '200 GPa', nu: 0.3 }));
  assert.ok(rel(corner(iso)[0]!, 1e6 / 200e9) < 1e-9 && !iso.notes?.some((x: string) => /not used/.test(x)));
  await assert.rejects(run(coupled({ compliance: S, C: SI })), /C or compliance, not both/);
});

test('piezoelectric run: crystals of the solid turn the materials they list and leave the others to the coupling', async () => {
  // cube of silicon pulled along x; the coupling turns by 90 deg, which a cubic tensor does not show
  const cube = (settings: Any, solid?: Any[], over: Any = { C: SI }): Any => { const s = coupled({ C: SI }, { settings }); s.physics[0].settings = { ...s.physics[0].settings, ...(solid ? { crystals: solid } : {}) }; s.materials[0].override = { ...s.materials[0].override, ...over }; if (!('C' in over)) delete s.materials[0].override.C; return s; };
  const { C11, C12, C44 } = SI.components, det = (C11 - C12) * (C11 + 2 * C12), s11 = (C11 + C12) / det, s12 = -C12 / det, turned = s11 - (s11 - s12 - 0.5 / C44) / 2;
  const euler = { euler: ['0 deg', '90 deg', '90 deg'] }, si = [{ material: 's', x: [1, 1, 0], z: [0, 0, 1] }], ux = (s: Any): number => corner(s)[0]!;
  assert.ok(rel(ux(await run(cube(euler))), s11 * 1e-9 * 1e6) < 1e-9);
  const t = await run(cube(euler, si));
  assert.ok(rel(ux(t), turned * 1e-9 * 1e6) < 1e-9, `${ux(t)}`);
  assert.ok(t.notes.some((x: string) => /stiffness of the crystal.*crystal axis x along \(0\.707, -?0\.707, 0\)/.test(x)), t.notes.join('\n'));
  // the stiffness along [110] is (C11 + C12 + 2 C44) / 2
  const R = orientationMatrix(si[0] as Any), Ct = rotateStiffness(stiffnessMatrix('cubic', { C11, C12, C44 }), R);
  assert.ok(rel(Ct[0]![0]!, (C11 + C12 + 2 * C44) / 2) < 1e-12 && rel(Ct[2]![2]!, C11) < 1e-12);
  // only the listed material: the other one keeps the turn of the coupling
  const words = (id: string): string => stiffnessInUse({ params: {}, materials: [{ id: 'A', ref: 'materials/a', select: ['dom:a'] }, { id: 'B', ref: 'materials/b', select: ['dom:b'] }], physics: [{ id: 'el', type: 'elastic', select: ['dom:a', 'dom:b'], settings: { model: '3d', crystals: [{ material: 'A', x: [1, 1, 0], z: [0, 0, 1] }] } }, { id: 'es', type: 'electrostatics', select: ['dom:a'] }],
    couplings: [{ id: 'pz', type: 'piezoelectric', from: 'el', to: 'es', settings: { euler: ['90 deg', '0 deg', '0 deg'] } }], studies: [{ id: 'e', type: 'eigen', physics: ['el', 'es'] }] } as Any, id, true).join();
  assert.match(words('A'), /crystal axis x along \(0\.707, -?0\.707, 0\)/);
  assert.equal(words('B'), 'C of the crystal; crystal axis x along y, crystal axis y along -x, crystal axis z along z of the model');
  await assert.rejects(run(cube({ crystals: [{ material: 's', cut: 'y', propagation: 'z' }] }, si)), /stand both at 'el' and at the coupling 'pz'/);
  await assert.rejects(run(cube(euler, [...si, ...si])), /lists the material 's' twice/);
  await assert.rejects(run(cube(euler, [{ material: 'q', x: [1, 1, 0], z: [0, 0, 1] }])), /names the material 'q'/);
  await assert.rejects(run(cube(euler, si, { E: '160 GPa', nu: 0.2 })), /no stiffness tensor C/);
});

test('acoustic-structure and optomechanical runs stop at a compliance tensor, which they do not read', async () => {
  const fsi = (over: Any): Any => ({
    schema: 'amp-spec/0', id: 'f', title: 'f', params: {}, geometry: { dim: 2, features: [{ id: 'a', type: 'rect', settings: { size: ['0.1 m', '0.5 m'], center: ['0 m', '0.25 m'] } }, { id: 'w', type: 'rect', settings: { size: ['0.1 m', '1 m'], center: ['0 m', '1 m'] } }] },
    materials: [{ id: 's', override: { E: '1 GPa', nu: 0.25, rho: '1000 kg/m^3', ...over }, select: ['dom:a'] }, { id: 'f', override: { c: '1500 m/s', rho: '1000 kg/m^3' }, select: ['dom:w'] }],
    physics: [{ id: 'el', type: 'elastic', select: ['dom:a'], settings: { model: 'plane-strain' }, bcs: [{ id: 'b', type: 'fixed', select: ['bnd:a.bottom'] }] }, { id: 'ac', type: 'acoustics', select: ['dom:w'] }],
    couplings: [{ id: 'c', type: 'acoustic-structure', from: 'el', to: 'ac' }], mesh: { size: { hmax: '0.1 m' } }, studies: [{ id: 'e', type: 'eigen', physics: ['el', 'ac'], settings: { nModes: 2 } }] });
  assert.ok((await run(fsi({}))).steps.values.length > 0);
  await assert.rejects(run(fsi({ compliance: S })), /overrides the compliance tensor.*remove compliance or the coupling/);
  const YAML = createRequire(new URL('../../eval/package.json', import.meta.url))('yaml') as { parse(s: string): Any };
  const disk = YAML.parse(fs.readFileSync(new URL('../../../sims/gaas-microdisk-om.yaml', import.meta.url), 'utf8'));
  for (const m of disk.materials) m.override = { ...m.override, compliance: S };
  await assert.rejects(async () => runStudy(await prepareRun({ spec: disk, hFactor: 4 } as Any)), /optomechanical: material '.*' overrides the compliance tensor/);
});

test('roller and a displacement along the same axis: stop where they contradict, in either order', async () => {
  const roll = { id: 'r', type: 'roller', select: ['bnd:p.left'] }, base = { id: 'b', type: 'roller', select: ['bnd:p.bottom'] };
  const move = (side: string, v: string): Any => ({ id: 'd', type: 'displacement', select: [`bnd:p.${side}`], settings: { ux: v } });
  const go = (bcs: Any[]): Promise<Any> => run(sheet(ISO, { model: 'plane-stress' }, bcs));
  for (const bcs of [[roll, base, move('left', '1 mm')], [move('left', '1 mm'), base, roll], [roll, base, move('top', '1 mm')]]) await assert.rejects(go(bcs), /contradict each other: the roller on bnd:p\.left holds the x direction/);
  await go([roll, base, move('left', '0 mm')]);
  await go([roll, base, move('right', '1 mm')]);
  await go([roll, base, move('top', '1e-3*x')]);   // zero where the roller holds
});

test('axisymmetric cylinder: uz is the axial displacement; a component that the model does not have stops', async () => {
  const fixed = { id: 'b', type: 'displacement', select: ['bnd:p.bottom'], settings: { uz: '0 m' } };
  const top = (settings: Any): Any => ({ id: 't', type: 'displacement', select: ['bnd:p.top'], settings });
  const go = (bcs: Any[], axisym = true): Promise<Any> => run(sheet(ISO, { model: axisym ? 'axisym' : 'plane-stress', reactions: true }, bcs, { axisym }));
  // pulled by 1 mm over 1 m, held radially at both ends or not
  const s = await go([fixed, top({ uz: '1 mm' })]);
  near(field(s, 'szz'), 160e9 * 1e-3, 1e-9);
  assert.ok(rel(s.scalars.Rz_t.value, 160e6 * Math.PI * 4) < 1e-9 && rel(s.scalars.Rz_b.value, -160e6 * Math.PI * 4) < 1e-9);
  const both = await go([fixed, top({ ux: '0 m', uz: '1 mm' })]), old = await go([fixed, top({ ux: '0 m', uy: '1 mm' })]);
  assert.deepEqual(field(both, 'u'), field(old, 'u'));
  assert.ok(both.scalars.u_max.value > 0.99e-3);
  await assert.rejects(go([fixed, top({ uy: '1 mm', uz: '1 mm' })]), /both name the axial direction/);
  await assert.rejects(go([{ ...fixed, settings: { uy: '0 m' } }, top({ ux: '0 m', uz: '1 mm' })], false), /a 2D model has no displacement uz/);
  const load = (traction: Any): Any => ({ id: 'l', type: 'boundary-load', select: ['bnd:p.top'], settings: { traction } });
  near(field(await go([fixed, load(['0 Pa', '1 MPa'])]), 'szz'), 1e6, 1e-9);
  near(field(await go([fixed, load({ value: [0, 1, 0], unit: 'MPa' })]), 'szz'), 1e6, 1e-9);
  await assert.rejects(go([fixed, load(['0 Pa', '0 Pa', '1 MPa'])]), /takes 2 components, \[radial, axial\]; 3 given/);
});

test('library silicon: isotropic with a note that names the way to its tensor, or its tensor when listed', async () => {
  const plate = (settings: Any): Any => sheet({ ref: 'materials/silicon' }, { model: 'plane-stress', ...settings }, [
    { id: 'l', type: 'roller', select: ['bnd:p.left'] }, { id: 'b', type: 'roller', select: ['bnd:p.bottom'] }, { id: 'r', type: 'boundary-load', select: ['bnd:p.right'], settings: { traction: ['1 MPa', '0 Pa'] } }]);
  const go = async (s: Any): Promise<Any> => runStudy(await prepareRun({ spec: plate(s) } as Any));
  const iso = await go({}), dir = await go({ crystals: [{ material: 's', x: [1, 1, 0], z: [0, 0, 1] }] });
  const ux = (s: Any): number => { const X = s.mesh.nodes, u = field(s, 'u'); for (let v = 0; v < X.length / 2; v++) if (X[2 * v] === 2) return u[2 * v]!; return NaN; };
  assert.ok(iso.notes.some((x: string) => /solves it as isotropic, from E and nu \(E = 162\.58 GPa.*crystals/.test(x)), iso.notes.join('\n'));
  assert.ok(!dir.notes?.some((x: string) => /isotropic/.test(x)));
  assert.ok(dir.notes.some((x: string) => /solved with the stiffness of the crystal.*crystal axis x along \(0\.707, -?0\.707, 0\)/.test(x)), dir.notes.join('\n'));
  assert.ok(rel(ux(iso), 2e6 / 162.58e9) < 1e-4);
  const { C11, C12, C44 } = SI.components, det = (C11 - C12) * (C11 + 2 * C12), s11 = (C11 + C12) / det, s12 = -C12 / det;
  assert.ok(rel(ux(dir), 2e-3 * (s11 - (s11 - s12 - 0.5 / C44) / 2)) < 1e-9);
});

test('which stiffness a solid uses is said in the same words for a solid alone and with a coupling', () => {
  const spec = (couplings: Any[], crystals?: Any[], studies: Any[] = [{ id: 'both', type: 'eigen', physics: ['solid', 'es'] }]): Any => ({ params: {}, materials: [{ id: 'Si', ref: 'materials/silicon', select: ['dom:a'] }],
    physics: [{ id: 'solid', type: 'elastic', select: ['dom:a'], settings: { model: '3d', ...(crystals ? { crystals } : {}) } }, { id: 'es', type: 'electrostatics', select: ['dom:a'] }], couplings, studies });
  const pz = { id: 'pz', type: 'piezoelectric', from: 'solid', to: 'es', settings: { euler: ['0 deg', '90 deg', '0 deg'] } };
  assert.match(stiffnessInUse(spec([]), 'Si', true).join(), /^E and nu, an average over all directions/);
  assert.match(stiffnessInUse(spec([]), 'Si', false).join(), /^E and nu, the same in all directions$/);
  assert.equal(stiffnessInUse(spec([pz]), 'Si', true).join(), 'C of the crystal; crystal axis x along x, crystal axis y along z, crystal axis z along -y of the model');
  assert.equal(stiffnessInUse(spec([], [{ material: 'Si', x: [1, 0, 0], z: [0, 0, 1] }]), 'Si', true).join(), 'C of the crystal; crystal axes x, y, z along the model axes x, y, z');
  // a study of the solid alone does not run the coupling, so it uses the average
  const two = stiffnessInUse(spec([pz], undefined, [{ id: 'alone', type: 'eigen', physics: ['solid'] }, { id: 'both', type: 'eigen', physics: ['solid', 'es'] }]), 'Si', true);
  assert.equal(two.length, 2); assert.match(two[0]!, /^alone: E and nu/); assert.match(two[1]!, /^both: C of the crystal/);
});
