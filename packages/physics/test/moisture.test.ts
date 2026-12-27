// SPDX-License-Identifier: GPL-3.0-or-later
// Moisture diffusion and swelling against series and closed forms (validation/moisture/references.py, no engine code) at
// two levels; level 2 halves cell size and time step. Limits as fixed in DevLog-073 s.1.3 before the first run. All sizes
// and material numbers are test numbers. AMP_MOISTURE_PRINT=1 prints each value against its reference; AMP_MOISTURE_FULL=1 adds level 2
// of the 3D plate stress (1.6 GB, 15 s).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { physicsRegistry, prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { cellHeight, frontError, growthError, stepError } from '../src/moisture/front.ts';
import { compileFieldExpr, evalIntegral, locatePoints } from '../../post/src/index.ts';
import { validateSpec } from '@amp/spec';

type Any = any;
const REF = JSON.parse(readFileSync(new URL('../../../validation/moisture/references.json', import.meta.url), 'utf8')) as Any;
const near = (what: string, got: number, want: number, tol: number): void => {
  if (process.env.AMP_MOISTURE_PRINT) console.log(`${what}: ${got.toPrecision(8)} against ${want.toPrecision(8)}, difference ${(got - want).toExponential(2)}, limit ${tol.toExponential(1)}`);
  assert.ok(Math.abs(got - want) <= tol, `${what}: ${got} against ${want} (limit ${tol})`);
};
const m = (v: number): string => `${v} m`;
const rect = (id: string, x: [number, number], y: [number, number]): Any => ({ id, type: 'rect', settings: { size: [m(x[1] - x[0]), m(y[1] - y[0])], center: [m((x[0] + x[1]) / 2), m((y[0] + y[1]) / 2)] } });
const mat = (id: string, D: number, S: number, select: string[], o: Any = {}): Any => ({ id, override: { D_moisture: `${D} m^2/s`, C_sat: `${S} kg/m^3`, ...o }, select });
const sat = (select: string[], w: unknown = 1): Any => ({ id: 'wet', type: 'saturation', select, settings: { w } });
const L = 1e-3, D = 1e-12, S = 5, UNIT = (L * L) / D;   // plate thickness, diffusivity, C_sat, time unit
const timeStudy = (dt: number, out: number[], physics = ['mo']): Any => ({ id: 'st', type: 'time', physics, settings: { start: '0 s', stop: `${out[out.length - 1]} s`, dt: `${dt} s`, method: 'bdf2', output: out.map((t) => `${t} s`) } });
const model = (o: Any): Any => ({
  schema: 'amp-spec/0', id: 's', title: 's', params: {}, geometry: { dim: o.dim ?? 2, ...(o.axisym ? { axisym: true } : {}), features: o.features }, materials: o.materials ?? [mat('a', D, S, o.select)],
  physics: o.physics ?? [{ id: 'mo', type: 'moisture', select: o.select, settings: { w0: 0 }, bcs: o.bcs }], ...(o.couplings ? { couplings: o.couplings } : {}),
  mesh: { size: { hmax: m(o.h) } }, studies: o.studies ?? [timeStudy(o.dt * UNIT, REF.fo.map((f: number) => f * UNIT))],
});
const solve = async (spec: Any, level = 1): Promise<Any> => runStudy(await prepareRun({ spec, library: null, hFactor: 1 / level, dtFactor: 1 / level } as Any));
/** Mass over mass at w = 1 for each stored time, as the integral of C (what a user evaluates). */
const uptake = (s: Any, o: Any = {}): number[] => Array.from(s.steps.values, (_, i) => evalIntegral(s, 'C', { kind: 'domain', ...(o.ids ? { ids: o.ids } : {}) }, { step: i }).value / (o.full ?? s.scalars.mass_full.value));
const compare = async (what: string, spec: Any, ref: number[], limits: [number, number]): Promise<void> => {
  for (const level of [1, 2]) {
    const s = await solve(spec, level), M = uptake(s);
    ref.forEach((r, i) => near(`${what}, level ${level}, D t / L^2 = ${REF.fo[i]}`, M[i]!, r, limits[level - 1]!));
    near(`${what}: scalar mass`, s.scalars.mass.value / s.scalars.mass_full.value, M[M.length - 1]!, 1e-10);
  }
};
const box = (x: number, y: number, z: number): Any => [rect('p', [0, x], [0, y]), { id: 'e', type: 'extrude', settings: { layers: [{ id: 'l', thickness: m(z), sketch: ['p'] }] } }];

test('plate uptake, 2D and 3D, both faces at saturation', async () => {
  await compare('plate 2D', model({ features: [rect('p', [0, L / 8], [0, L])], select: ['dom:p'], bcs: [sat(['bnd:p.top', 'bnd:p.bottom'])], h: L / 12, dt: 1e-3 }), REF.plate, [2e-3, 5e-4]);
  await compare('plate 3D', model({ dim: 3, features: box(L, L / 8, L / 8), select: ['dom:p.l'], bcs: [sat(['bnd:p.left.l', 'bnd:p.right.l'])], h: L / 8, dt: 1e-3 }), REF.plate, [2e-3, 5e-4]);
});

test('growing time steps: plate uptake against the series; heat, moisture and a solid in one study', async () => {
  const spec = (o: Any = {}): Any => { const s = model({ features: [rect('p', [0, L / 8], [0, L])], select: ['dom:p'], bcs: [sat(['bnd:p.top', 'bnd:p.bottom'])], h: L / 12, dt: 1e-4, ...o }); Object.assign(s.studies[0].settings, { growth: 1.2, dtMax: `${4e-3 * UNIT} s` }); return s; };
  await compare('plate, growing steps', spec(), REF.plate, [2e-3, 5e-4]);
  const three = spec({ materials: [mat('a', D, S, ['dom:p'], { ...solidMat, k: '1 W/(m*K)', rho: '1000 kg/m^3', cp: '1000 J/(kg*K)', alpha: '0 1/K' })], couplings: [swell()] });
  three.physics.push({ id: 'ht', type: 'heat', select: ['dom:p'], settings: { T0: '300 K' }, bcs: [{ id: 'T', type: 'temperature', select: ['bnd:p.top'], settings: { T: '300 K' } }] },
    { id: 'so', type: 'elastic', select: ['dom:p'], settings: { model: 'plane-stress' }, bcs: [{ id: 'fix', type: 'fixed', select: ['bnd:p.bottom'] }] });
  three.studies[0].physics = ['mo', 'ht', 'so'];
  const [a, b] = [await solve(spec()), await solve(three)], M = uptake(b);
  assert.equal(b.steps.kind, 'time'); uptake(a).forEach((v, i) => near(`three physics, time ${i}`, M[i]!, v, 1e-12)); assert.ok(b.scalars.u_max.value > 0);
  // a study without a time-dependent physics has nothing that reads growth
  three.studies[0].physics = ['so']; three.couplings = [];
  assert.ok(studyReadiness(three, 'st').reasons.some((r) => /growing time steps \(growth\) are only read by heat and moisture/.test(r)));
});

test('growing time steps and a surface value that switches: stop without dtMax, a warning when dtMax is too large', async () => {
  const spec = (o: Any): Any => { const s = model({ features: [rect('p', [0, L / 8], [0, L])], select: ['dom:p'], bcs: [{ id: 's', type: 'saturation', select: ['bnd:p.top'], settings: { w: `if(t > ${0.5 * UNIT}[s], 1, 0)` } }], h: L / 4, dt: 1e-3 }); s.studies[0].settings = { ...s.studies[0].settings, start: '0 s', stop: `${UNIT} s`, output: [`${UNIT} s`], growth: 1.5, ...o }; return s; };
  await assert.rejects(solve(spec({})), /moisture: growing time steps can pass over a change of the given value/);
  const warned = async (f: number) => ((await solve(spec({ dtMax: `${f * UNIT} s` }))).notes ?? []).some((n: string) => /^warning: growing time steps do not follow/.test(n));
  assert.ok(await warned(0.3)); assert.ok(!(await warned(5e-3)));
});

test('square bar in 2D and 3D and a cube: products of the plate series', async () => {
  // quarter and eighth models, symmetry planes sealed
  const H = L / 2;
  await compare('square bar 2D', model({ features: [rect('p', [0, H], [0, H])], select: ['dom:p'], bcs: [sat(['bnd:p.top', 'bnd:p.right'])], h: L / 12, dt: 1e-3 }), REF.square_bar, [4e-3, 1e-3]);
  await compare('square bar 3D', model({ dim: 3, features: box(H, H, L / 8), select: ['dom:p.l'], bcs: [sat(['bnd:p.top.l', 'bnd:p.right.l'])], h: L / 8, dt: 2e-3 }), REF.square_bar, [4e-3, 1e-3]);
  await compare('cube', model({ dim: 3, features: box(H, H, H), select: ['dom:p.l'], bcs: [sat(['bnd:p.top.l', 'bnd:p.right.l', 'bnd:e.top'])], h: L / 8, dt: 2e-3 }), REF.cube, [4e-3, 1e-3]);
});

test('long and short cylinder, axisymmetric', async () => {
  const o = (bcs: Any, z: number): Any => model({ axisym: true, features: [rect('p', [0, L], [0, z])], select: ['dom:p'], bcs: [sat(bcs)], h: L / 12, dt: 1e-3 });
  await compare('long cylinder', o(['bnd:p.right'], L / 8), REF.cylinder, [4e-3, 1e-3]);
  await compare('cylinder with height = radius', o(['bnd:p.right', 'bnd:p.top', 'bnd:p.bottom'], L), REF.disc_height_equals_radius, [4e-3, 1e-3]);
});

test('surface transfer: series, and C_sat of the material below each part of the surface', async () => {
  const h = (REF.transfer.biot * D) / L;
  // two materials side by side with the same D: h C_sat follows the material, so both fill as one plate and w stays one-dimensional
  const spec = model({ features: [rect('p', [0, L / 8], [0, L]), rect('q', [L / 8, L / 4], [0, L])], select: ['dom:p', 'dom:q'], materials: [mat('a', D, S, ['dom:p']), mat('b', D, 3 * S, ['dom:q'])],
    bcs: [{ id: 'air', type: 'surface-transfer', select: ['bnd:p.top', 'bnd:q.top'], settings: { h: `${h} m/s`, w_ext: 1 } }], h: L / 12, dt: 1e-3 });
  await compare('surface transfer', spec, REF.transfer.M, [2e-3, 5e-4]);
});

const lay = REF.layers;
const twoLayers = (o: Any): Any => {
  const [a, b] = lay.L as [number, number], w = 1e-4;
  return model({ features: [rect('p', [0, a], [0, w]), rect('q', [a, a + b], [0, w])], select: ['dom:p', 'dom:q'], materials: [mat('a', lay.D[0], lay.S[0], ['dom:p']), mat('b', lay.D[1], lay.S[1], ['dom:q'])], h: 5e-5, ...o });
};
/** Values of an expression just left and right of the interface, and one cell inside each layer. */
const sides = (s: Any, expr: string, step?: number): [number, number] => {
  const c = compileFieldExpr(s, expr, step === undefined ? {} : { step }), msh = s.mesh, k = 6, conn = msh.cells.conn as Int32Array, out: number[] = [];
  for (const d of [0, 1]) for (let e = 0; e < conn.length / k; e++) {
    if (msh.cells.domain[e] !== d) continue;
    const a = [0, 1, 2].find((i) => Math.abs(msh.nodes[2 * conn[k * e + i]!]! - lay.L[0]) < 1e-12);
    if (a === undefined) continue;
    const ref = [[0, 0], [1, 0], [0, 1]][a]!, x = msh.nodes.slice(2 * conn[k * e + a]!, 2 * conn[k * e + a]! + 2);
    out[d] = c.evaluate({ mesh: msh, n: 1, cell: Int32Array.of(e), ref: Float64Array.from(ref), x } as Any)[0]!;
    break;
  }
  return out as [number, number];
};

test('two layers with different C_sat: steady flux, w and the jump of the concentration', async () => {
  const spec = twoLayers({ bcs: [{ ...sat(['bnd:p.left']), id: 'in' }, { ...sat(['bnd:q.right'], 0), id: 'out' }], studies: [{ id: 'st', type: 'stationary', physics: ['mo'] }] }), R = lay.steady;
  spec.physics[0].settings = {};
  for (const level of [1, 2]) {
    const s = await solve(spec, level), w = sides(s, 'w'), C = sides(s, 'C'), g = sides(s, 'd(w, x)');
    for (const i of [0, 1] as const) {
      near(`w at the interface, side ${i + 1}`, w[i], R.w_interface, 1e-9);
      near(`C, side ${i + 1}`, C[i], [R.C_side_1, R.C_side_2][i], 1e-9 * R.C_side_2);
      near(`flux, side ${i + 1}`, -lay.D[i] * lay.S[i] * g[i], R.flux, 1e-9 * R.flux);
    }
  }
  assert.ok(Math.abs(R.wrong_flux_with_continuous_C / R.flux - 1) > 0.05, 'the case tells a solver with continuous C apart');
});

test('two layers: uptake from one face against the series of the layered slab', async () => {
  for (const [level, tol] of [[1, 2e-3], [2, 5e-4]] as const) {
    const s = await solve(twoLayers({ bcs: [sat(['bnd:p.left'])], studies: [timeStudy(1080, lay.t)] }), level);
    const M = uptake(s), M2 = uptake(s, { ids: ['dom:q'], full: lay.S[1] * lay.L[1] * 1e-4 });
    lay.t.forEach((t: number, i: number) => {
      near(`layered mass, level ${level}, ${t / 86400} d`, M[i]!, lay.M[i], tol);
      near(`layer 2 mass`, M2[i]!, lay.M_layer_2[i], tol);
      near(`w at the interface`, sides(s, 'w', i)[0], lay.w_interface[i], tol);
    });
  }
});

// ---- swelling
const E = 3e9, nu = 0.35, beta = 2e-4, solidMat = { E: `${E} Pa`, nu, beta_moisture: `${beta} m^3/kg` };
const swell = (settings: Any = {}): Any => ({ id: 'sw', type: 'moisture-swelling', from: 'mo', to: 'so', settings: { w_ref: 0, ...settings } });
/** Value at a point, interpolated in the cell that holds it. */
const at = (s: Any, expr: string, x: number[]): number => compileFieldExpr(s, expr).evaluate(locatePoints(s.mesh, [x]))[0]!;

test('free plate during uptake: stress through the thickness, bending, zero force and moment', async () => {
  const R = REF.free_plate, tEnd = R.fo * UNIT, peak0 = (E * beta * S) / (1 - nu);
  const plate = (kind: string, one: boolean, dim3 = false): Any => {
    const len = 4 * L, axi = kind === 'axisym', sel = dim3 ? 'dom:p.l' : 'dom:p', top = dim3 ? 'bnd:e.top' : 'bnd:p.top', bottom = dim3 ? 'bnd:e.bottom' : 'bnd:p.bottom', suf = dim3 ? '.l' : '';
    const roll = (id: string, b: string): Any => ({ id, type: 'roller', select: [b] });
    return model({ dim: dim3 ? 3 : 2, axisym: axi, features: dim3 ? [rect('p', [0, 3 * L], [0, 3 * L]), { id: 'e', type: 'extrude', settings: { layers: [{ id: 'l', thickness: m(L), sketch: ['p'], nz: 12 }] } }] : [rect('p', [0, len], [0, L])],
      h: dim3 ? L : L / 8, materials: [mat('a', D, S, [sel], solidMat)], couplings: [swell()],
      physics: [{ id: 'mo', type: 'moisture', select: [sel], settings: { w0: 0 }, bcs: [sat(one ? [top] : [top, bottom])] },
        { id: 'so', type: 'elastic', select: [sel], settings: { model: kind }, bcs: [
          ...(axi ? [] : [roll('sx', `bnd:p.left${suf}`)]), ...(dim3 ? [roll('sy', 'bnd:p.bottom.l')] : []),
          { id: 'pin', type: 'displacement', select: [dim3 ? 'pnt:p.p0.l.bottom' : 'pnt:p.p0'], settings: dim3 ? { uz: '0 m' } : { uy: '0 m' } }] }],
      studies: [timeStudy(R.fo * UNIT / 50, [tEnd], ['mo', 'so'])] });
  };
  for (const [kind, one] of [['plane-strain', false], ['plane-strain', true], ['plane-stress', true], ['axisym', true]] as Array<[string, boolean]>) for (const [level, tol] of [[1, 2e-2], [2, 5e-3]] as const) {
    const s = await solve(plate(kind, one), level), r = R[one ? 'top_face' : 'both_faces'], scale = kind === 'plane-stress' ? peak0 * (1 - nu) : peak0;
    const name = kind === 'axisym' ? 'srr' : 'sxx', max = Math.max(...r.stress.map(Math.abs)) * scale;
    R.s.forEach((z: number, i: number) => near(`${kind}, ${one ? 'one face' : 'both faces'}, level ${level}, s = ${z}`, at(s, name, [0, z * L]) / max, (r.stress[i] * scale) / max, tol));
  }
  // zero force and moment over the section, from the integrals a user would evaluate (relative to peak stress x thickness)
  const s = await solve(plate('plane-strain', true), 2), line = { kind: 'boundary', ids: ['bnd:p.left'] } as Any, unit = Math.max(...R.top_face.stress.map(Math.abs)) * peak0 * L;
  near('force', evalIntegral(s, 'sxx', line, { physicsId: 'so' }).value / unit, 0, 5e-3);
  near('moment', evalIntegral(s, `sxx*(y - ${L / 2}[m])`, line, { physicsId: 'so' }).value / (unit * L), 0, 5e-3);
  near('curvature', (-2 * (at(s, 'u.y', [L, L / 2]) - at(s, 'u.y', [0, L / 2]))) / (L * L), ((1 + nu) * R.top_face.curvature_times_L * beta * S) / L, 5e-3 * ((1 + nu) * beta * S) / L);
  // 3D plate, away from its edges
  for (const [level, tol] of (process.env.AMP_MOISTURE_FULL ? [[1, 2e-2], [2, 5e-3]] : [[1, 2e-2]]) as Array<[number, number]>) {
  const c = await solve(plate('3d', true, true), level), max = Math.max(...R.top_face.stress.map(Math.abs));
  R.s.forEach((z: number, i: number) => { for (const n of ['sxx', 'syy']) near(`3D plate, level ${level}, ${n}, s = ${z}`, at(c, n, [0, 0, z * L]) / peak0 / max, R.top_face.stress[i] / max, tol); });
  }
});

test('bilayer: curvature against Timoshenko, both layers swelling and one inert layer outside the moisture domain', async () => {
  const R = REF.bilayer, len = 20 * (R.t1 + R.t2), S2 = 12, x = 5 * (R.t1 + R.t2);
  for (const inert of [false, true]) for (const [level, tol] of [[1, 1e-3], [2, 1e-4]] as const) {
    const wet = inert ? ['dom:p'] : ['dom:p', 'dom:q'];
    const spec = model({ features: [rect('p', [0, len / 2], [0, R.t1]), rect('q', [0, len / 2], [R.t1, R.t1 + R.t2])], h: R.t1 / 2, couplings: [swell()],
      materials: [mat('a', D, S, ['dom:p'], { ...solidMat, E: `${R.E1} Pa`, nu: 0.3, beta_moisture: `${R.e1 / S} m^3/kg` }),
        inert ? { id: 'b', override: { E: `${R.E2} Pa`, nu: 0.3 }, select: ['dom:q'] } : mat('b', D, S2, ['dom:q'], { E: `${R.E2} Pa`, nu: 0.3, beta_moisture: `${R.e2 / S2} m^3/kg` })],
      physics: [{ id: 'mo', type: 'moisture', select: wet, bcs: [sat(['bnd:p.bottom'])] },
        { id: 'so', type: 'elastic', select: ['dom:p', 'dom:q'], settings: { model: 'plane-stress' }, bcs: [{ id: 'sx', type: 'roller', select: ['bnd:p.left', 'bnd:q.left'] }, { id: 'pin', type: 'displacement', select: ['pnt:p.p0'], settings: { uy: '0 m' } }] }],
      studies: [{ id: 'st', type: 'stationary', physics: ['mo', 'so'] }] });
    const s = await solve(spec, level), k = (-2 * (at(s, 'u.y', [x, 0]) - at(s, 'u.y', [0, 0]))) / (x * x), want = inert ? R.curvature_upper_inert : R.curvature_both_swell;
    near(`bilayer${inert ? ', upper layer inert' : ''}, level ${level}: curvature / reference`, k / want, 1, tol);   // convex side up is positive in the reference
    if (inert) { const [cw, cd] = [evalIntegral(s, 'C', { kind: 'domain', ids: ['dom:p'] }).value, evalIntegral(s, 'C', { kind: 'domain', ids: ['dom:q'] }).value]; assert.ok(cw > 0 && cd === 0, `${cd}`); }
  }
});

test('the same model as heat with thermal expansion gives the same numbers (mapping only, not independent)', async () => {
  const D2 = 3e-13, S2 = 14, b2 = 5e-5, h = 2e-9;
  for (const kind of ['plane-stress', 'axisym', '3d', 'boxes']) {
    const dim3 = kind === '3d' || kind === 'boxes', tail = kind === '3d' ? '.l' : '', H = L / 2;
    const features = kind === 'boxes'
      ? [{ id: 'p', type: 'box', settings: { size: [m(H), m(H), m(H)], center: [m(H / 2), m(H / 2), m(H / 2)] } }, { id: 'q', type: 'box', settings: { size: [m(H), m(H), m(H)], center: [m(1.5 * H), m(H / 2), m(H / 2)] } }]
      : [rect('p', [0, H], [0, H]), rect('q', [H, L], [0, H]), ...(dim3 ? [{ id: 'e', type: 'extrude', settings: { layers: [{ id: 'l', thickness: m(H), sketch: ['p', 'q'], nz: 2 }] } }] : [])];
    const sel = [`dom:p${tail}`, `dom:q${tail}`], side = (f: string, n: string): string => (kind === 'boxes' ? `bnd:${f}.${({ left: 'xmin', right: 'xmax', top: 'ymax', bottom: 'ymin' } as Any)[n]}` : `bnd:${f}.${n}${tail}`);
    const solid = { id: 'so', type: 'elastic', select: sel, settings: { model: kind === 'boxes' ? '3d' : kind }, bcs: [{ id: 'fix', type: 'fixed', select: [side('p', 'bottom')] }] };
    const base = { dim: dim3 ? 3 : 2, axisym: kind === 'axisym', features, h: L / 6, studies: [timeStudy(UNIT / 50, [UNIT / 25, UNIT / 10], ['mo', 'so'])] };
    const wet = model({ ...base, materials: [mat('a', D, S, [sel[0]!], solidMat), mat('b', D2, S2, [sel[1]!], { E: '9 GPa', nu: 0.3, beta_moisture: `${b2} m^3/kg` })], couplings: [swell({ w_ref: 0.25 })],
      physics: [{ id: 'mo', type: 'moisture', select: sel, settings: { w0: 0.1 }, bcs: [sat([side('p', 'top')], 0.9), { id: 'air', type: 'surface-transfer', select: [side('q', 'right')], settings: { h: `${h} m/s`, w_ext: 0.7 } }] }, solid] });
    const th = (id: string, d: number, s: number, b: number, select: string[], o: Any): Any => ({ id, override: { k: `${d * s} W/(m*K)`, rho: `${s} kg/m^3`, cp: '1 J/(kg*K)', alpha: `${b * s} 1/K`, ...o }, select });
    const hot = model({ ...base, materials: [th('a', D, S, beta, [sel[0]!], { E: solidMat.E, nu }), th('b', D2, S2, b2, [sel[1]!], { E: '9 GPa', nu: 0.3 })],
      couplings: [{ id: 'te', type: 'thermal-expansion', from: 'mo', to: 'so', settings: { Tref: '0.25 K' } }],
      physics: [{ id: 'mo', type: 'heat', select: sel, settings: { T0: '0.1 K' }, bcs: [{ id: 'wet', type: 'temperature', select: [side('p', 'top')], settings: { T: '0.9 K' } }, { id: 'air', type: 'convection', select: [side('q', 'right')], settings: { h: `${h * S2} W/(m^2*K)`, T_ext: '0.7 K' } }] }, solid] });
    const a = await solve(wet), b = await solve(hot);
    const field = (s: Any, n: string, step?: number): Float64Array => s.fields.find((f: Any) => f.name === n && (step === undefined || f.step === step)).data;
    const worst = (p: Float64Array, q: Float64Array): number => { let d = 0, r = 0; for (let i = 0; i < p.length; i++) { d = Math.max(d, Math.abs(p[i]! - q[i]!)); r = Math.max(r, Math.abs(q[i]!)); } return d / r; };
    for (const i of [0, 1]) near(`${kind}: w and T, step ${i}`, worst(field(a, 'w', i), field(b, 'T', i)), 0, 1e-12);
    for (const n of ['u', 'mises']) near(`${kind}: ${n}`, worst(field(a, n), field(b, n)), 0, 1e-9);
  }
});

test('two uptake stages, mean concentration, humidity that changes, and swelling on top of a thermal strain', async () => {
  // free strip, symmetry supports: only the free strain counts
  const strip = (o: Any): Any => { const s = model({ features: [rect('p', [0, 4 * L], [0, L])], select: ['dom:p'], materials: [mat('a', D, S, ['dom:p'], { ...solidMat, ...o.mat })], h: L / 8, ...o });
    s.physics.push({ id: 'so', type: 'elastic', select: ['dom:p'], settings: { model: 'plane-stress' }, bcs: [{ id: 'sx', type: 'roller', select: ['bnd:p.left'] }, { id: 'sy', type: 'displacement', select: ['pnt:p.p0'], settings: { uy: '0 m' } }] }); return s; };
  const mo = (id: string, settings: Any = {}, w: unknown = 1): Any => ({ id, type: 'moisture', select: ['dom:p'], settings: { w0: 0, ...settings }, bcs: [{ ...sat(['bnd:p.top', 'bnd:p.bottom'], w), id: `${id}_wet` }] });
  const t = 0.1 * UNIT, M = REF.plate[2], stretch = (s: Any): number => at(s, 'u.x', [2 * L, L / 2]) / (2 * L);
  // second stage: ten times slower, 0.4 of the concentration
  const S2 = 0.4 * S, two = await solve(strip({ physics: [mo('m1'), mo('m2', { values: [{ material: 'a', D_moisture: `${D / 5} m^2/s`, C_sat: `${S2} kg/m^3` }] })],
    couplings: [{ ...swell(), id: 's1', from: 'm1' }, { ...swell(), id: 's2', from: 'm2' }], studies: [timeStudy(t / 50, [t], ['m1', 'm2', 'so'])] }), 2);
  const area = 4 * L * L, M2 = REF.plate[0];   // D / 5 at 0.1 is 0.02 of the plate series
  near('two stages: mass', (two.scalars['m1.mass'].value + two.scalars['m2.mass'].value) / area, S * M + S2 * M2, 5e-4 * S);
  near('two stages: elongation', stretch(two) / (beta * S), M + 0.4 * M2, 1e-3);
  // the mean strain leaves no stress and the same elongation
  const mean = await solve(strip({ physics: [mo('mo')], couplings: [swell({ concentration: 'mean' })], studies: [timeStudy(t / 50, [t], ['mo', 'so'])] }), 2);
  near('mean concentration: elongation', stretch(mean) / (beta * S), M, 5e-4);
  near('mean concentration: stress', mean.scalars.mises_max.value / (E * beta * S), 0, 1e-9);
  // w at the surface 1 until t, then 0: difference of two plate series (superposition)
  const dry = await solve(strip({ physics: [mo('mo', {}, `if(t <= ${t * (1 + 1e-9)}[s], 1, 0)`)], studies: [timeStudy(t / 100, [t, 2 * t], ['mo'])] }), 2);
  near('drying: mass left', uptake(dry)[1]!, REF.plate[3] - REF.plate[2], 1e-3);
  // cool-down of 60 K and swelling at the end: both strains, each with its own reference
  const both = strip({ mat: { k: '1 W/(m*K)', rho: '1000 kg/m^3', cp: '1000 J/(kg*K)', alpha: '2e-5 1/K' }, physics: [mo('mo'), { id: 'ht', type: 'heat', select: ['dom:p'], settings: { T0: '300 K' }, bcs: [{ id: 'T', type: 'temperature', select: ['bnd:p.top'], settings: { T: '300 K' } }] }],
    couplings: [swell({ time: `${t} s`, w_ref: 0.1 }), { id: 'te', type: 'thermal-expansion', from: 'ht', to: 'so', settings: { Tref: '360 K' } }], studies: [timeStudy(t / 50, [t, 2 * t], ['mo', 'ht', 'so'])] });
  const s = await solve(both, 2);
  near('thermal and swelling strain', stretch(s), beta * S * (M - 0.1) - 60 * 2e-5, 5e-4 * beta * S);
  assert.ok(s.notes.some((n: string) => /moisture-swelling 'sw': moisture field at t = 100000 s of the time-dependent moisture solution/.test(n)), s.notes.join('\n'));
  // the same with a temperature that changes during the run stops
  both.physics[1].settings.T0 = '310 K';
  await assert.rejects(solve(both), /gives temperatures from 300 to 310 K in its domains during this run.*Hold one uniform temperature/s);
  both.physics[1].settings.T0 = '300 K'; both.physics[1].bcs[0].settings.T = `300[K] + if(t < ${t / 2}[s], 5[K], 0[K])`;
  await assert.rejects(solve(both), /condition 'T' of the heat physics 'ht' changes with time/);
});

test('inputs this solver cannot handle stop with a sentence', async () => {
  const base = (o: Any = {}): Any => model({ features: [rect('p', [0, L], [0, L]), rect('q', [L, 2 * L], [0, L])], select: ['dom:p'], materials: [mat('a', D, S, ['dom:p'], solidMat), mat('b', D, S, ['dom:q'], solidMat)], bcs: [sat(['bnd:p.left'])], h: L / 2, studies: [timeStudy(UNIT / 10, [UNIT / 10])], ...o });
  const edit = (f: (s: Any) => void, o: Any = {}): Any => { const s = base(o); f(s); return s; };
  const bcs = (...list: Any[]): Any => edit((s) => { s.physics[0].bcs = list; });
  const steady = [{ id: 'st', type: 'stationary', physics: ['mo'] }];
  const air = (select: string[]): Any => ({ id: 'air', type: 'surface-transfer', select, settings: { h: '1e-9 m/s', w_ext: 1 } });
  const cases: Array<[string, Any, RegExp]> = [
    ['C_sat of time', edit((s) => { s.materials[0].override.C_sat = `${S}[kg/m^3]*(1 + t/1[s])`; }), /C_sat.*\bt\b/s],
    ['C_sat of place', edit((s) => { s.materials[0].override.C_sat = { expr: `${S}*x`, unit: 'kg/m^3' }; }), /C_sat/],
    ['C_sat = 0', edit((s) => { s.materials[0].override.C_sat = '0 kg/m^3'; }), /C_sat = 0 kg\/m\^3.*Leave a domain that takes no moisture out of the selection/s],
    ['no material value', edit((s) => { delete s.materials[0].override.D_moisture; }), /materials\.a has no D_moisture/],
    ['two temperatures', edit((s) => { s.materials[0].T = '300 K'; s.materials[1].T = '350 K'; s.physics[0].select = ['dom:p', 'dom:q']; }), /state different temperatures \(a 300 K, b 350 K\)/],
    ['no start value', edit((s) => { s.physics[0].settings = {}; }), /w0 is required by the time study/],
    ['no condition, steady', edit((s) => { s.physics[0].bcs = []; s.studies = steady; }), /nothing fixes w: no saturation or surface-transfer/],
    ['condition off the domain', bcs({ ...sat(['bnd:q.right']) }), /'bnd:q.right', which touches no domain of 'mo' and would have no effect/],
    ['two conditions on one surface', bcs(sat(['bnd:p.left']), air(['bnd:p.left'])), /conditions 'wet' and 'air' act on the same surface/],
    ['transfer inside', edit((s) => { s.physics[0].select = ['dom:p', 'dom:q']; s.physics[0].bcs = [air([`bnd:p.right`])]; }), /lies between two moisture domains/],
    ['eigen study', edit((s) => { s.studies = [{ id: 'st', type: 'eigen', physics: ['mo'], settings: { nModes: 1 } }]; }), /'mo' cannot be solved in an eigen study .*moisture is solved in stationary and time studies/],
    ['stage values incomplete', edit((s) => { s.physics[0].select = ['dom:p', 'dom:q']; s.physics[0].settings.values = [{ material: 'a', D_moisture: '1e-13 m^2/s', C_sat: '1 kg/m^3' }]; }), /material 'b' has no value for 'D_moisture'.*must list every material/s],
    ['swelling without coefficient', edit((s) => { delete s.materials[0].override.beta_moisture; s.physics.push({ id: 'so', type: 'elastic', select: ['dom:p'], settings: { model: 'plane-stress' }, bcs: [{ id: 'f', type: 'fixed', select: ['bnd:p.right'] }] }); s.couplings = [swell()]; s.studies[0].physics = ['mo', 'so']; }), /beta_moisture/],
  ];
  for (const [what, spec, re] of cases) await assert.rejects(solve(spec), (e: Error) => { assert.match(e.message, re, what); return true; }, what);
  const eig = edit((s) => { s.physics.push({ id: 'so', type: 'elastic', select: ['dom:p'], settings: { model: 'plane-stress' } }); s.couplings = [swell()]; s.studies = [{ id: 'st', type: 'eigen', physics: ['mo', 'so'], settings: { nModes: 1 } }]; });
  assert.ok(studyReadiness(eig, 'st').reasons.some((r) => /moisture-swelling into an eigen study is not supported/.test(r)));
  assert.equal(validateSpec(base(), physicsRegistry()).ok, true);
});

/** Plate with one exposed face, stored once: relative error of the uptake or loss against the half-space solution, and the notes. */
const front = async (o: { dim?: 3; x: number; n?: number; w0?: number; w?: unknown; biot?: number; method?: string; size?: number; late?: boolean; growth?: number }): Promise<{ error: number; notes: string[] }> => {
  const h = L / (o.size ?? 6), top = o.dim ? 'bnd:e.top' : 'bnd:p.top', sel = o.dim ? 'dom:p.l' : 'dom:p', w0 = o.w0 ?? 0, w1 = (o.w ?? 1) as number;
  const spec = (t: number, H = h): Any => model({ dim: o.dim ?? 2, features: o.dim ? box(L / 3, L / 3, L) : [rect('p', [0, L / 2], [0, L])], select: [sel], h,
    physics: [{ id: 'mo', type: 'moisture', select: [sel], settings: { w0 }, bcs: [o.biot ? { id: 'air', type: 'surface-transfer', select: [top], settings: { h: `${(o.biot * D) / H} m/s`, w_ext: w1 } }
      : sat([top], o.late ? `if(t <= ${t}[s], ${w0}, ${w1})` : w1)] }],
    studies: [{ id: 'st', type: 'time', physics: ['mo'], settings: { start: '0 s', stop: `${o.late ? 2 * t : t} s`, dt: `${t / (o.n ?? 20)} s`, method: o.method ?? 'bdf2', ...(o.growth ? { growth: o.growth } : {}), output: [`${t} s`, ...(o.late ? [`${2 * t} s`] : [])] } }] });
  const msh = (await solve(spec(1e3))).mesh, k = msh.cells.conn.length / msh.cells.domain.length, kf = msh.facets.conn.length / msh.facets.boundary.length;
  let H = 0;   // height of the surface cells
  for (let f = 0; f < msh.facets.boundary.length; f++) if ([top, 'bnd:p.l.top'].includes(msh.entities.boundaries[msh.facets.boundary[f]].id)) {
    const c = Array.from(msh.facets.conn.slice(kf * f, kf * f + kf) as Int32Array);
    for (let e = 0; e < msh.cells.domain.length; e++) { const q = msh.cells.conn.slice(k * e, k * e + k); if (c.every((n) => q.includes(n))) H = Math.max(H, cellHeight(msh, f, e)); }
  }
  const t = (o.x * H) ** 2 / D, s = await solve(spec(t, H)), b = (o.biot ?? 0) * o.x, erfc = (x: number): number => { let a = x, q = x; for (let n = 1; n < 80; n++) { a *= -x * x / n; q += a / (2 * n + 1); } return 1 - (2 / Math.sqrt(Math.PI)) * q; };
  const exact = o.biot ? (H / o.biot) * (Math.exp(b * b) * erfc(b) - 1 + (2 * b) / Math.sqrt(Math.PI)) : 2 * Math.sqrt((D * t) / Math.PI);
  return { error: (s.scalars.mass.value / s.scalars.mass_full.value - w0) / ((w1 - w0) * (exact / L)) - 1, notes: s.notes ?? [] };
};
const coarse = (n: string): boolean => /too large \(measured on a plate/.test(n), few = (n: string): boolean => /too small on a mesh that resolves/.test(n), out = (n: string): boolean => /outside the range/.test(n);

test('a front the mesh does not resolve is said with its measured error, whichever way w steps', async () => {
  for (const dim of [undefined, 3] as const) for (const x of [0.08, 0.1, 0.2, 0.3]) {
    const r = await front({ dim, x }), said = frontError(x) / 100;
    // the stated error is the larger one of the two element types, so it bounds both and is close for tet10
    if (process.env.AMP_MOISTURE_PRINT) console.log(`front, ${dim ?? 2}D, x = ${x}: error ${r.error.toFixed(4)}, stated ${said.toFixed(4)}`);
    assert.ok(r.error <= said * 1.02 + 2e-3, `x = ${x}: ${r.error} against ${said}`);
    if (dim && x < 0.3) assert.ok(r.error >= 0.85 * said, `x = ${x}: ${r.error} against ${said}`);
    assert.equal(r.notes.some(coarse), x < 0.25, `x = ${x}: ${r.notes.join('\n')}`);
    if (x >= 0.3) assert.ok(Math.abs(r.error) < 0.01, `x = ${x}: ${r.error}`);
  }
  const up = await front({ x: 0.1 });
  for (const o of [{ w0: 1, w: 0 }, { w0: 0.3, w: 0.6 }, { w0: 0.6, w: 0.3 }, { w0: 0.3, w: 0.6, late: true }]) {   // drying, a partial step, and one at a later time: the same relative error
    const r = await front({ x: 0.1, ...o });
    near(`step from ${o.w0} to ${o.w}`, r.error, up.error, o.late ? 0.02 : 1e-6);
    assert.ok(r.notes.some((n) => coarse(n) && n.includes(`w steps from ${o.w0} to ${o.w} at 'bnd:p.top' (condition 'wet')`) && /typically about 31 % too large/.test(n)), r.notes.join('\n'));
    assert.ok(r.notes.some(out), r.notes.join('\n'));
  }
  // surface transfer: a gentle one needs no fine mesh, a strong one behaves as saturation
  for (const [biot, x] of [[0.1, 0.1], [3, 0.1], [10, 0.2]] as const) {
    const r = await front({ x, biot }), said = frontError(x, biot) / 100;
    assert.ok(Math.abs(r.error) <= said * 1.05, `transfer ${biot}: ${r.error} against ${said}`);
    assert.equal(r.notes.some(coarse), biot > 1, r.notes.join('\n'));
  }
});

test('too few time steps since the start are said with their measured error', async () => {
  for (const [method, n] of [['bdf2', 1], ['bdf2', 2], ['bdf2', 5], ['bdf1', 5], ['crank-nicolson', 5]] as const) {
    const r = await front({ x: 1, n, method, size: 10 }), said = stepError(n, method) / 100;
    near(`${method}, ${n} steps`, r.error, -said, 0.005);
    assert.equal(r.notes.some(few), n < 5 || method !== 'bdf2', r.notes.join('\n'));
    assert.ok(!r.notes.some(coarse));
  }
});

test('resolved runs say nothing: every step stored, growing steps, graded meshes', async () => {
  const quiet = (what: string, s: Any): void => assert.deepEqual(s.notes ?? [], [], what);
  const plate = (o: Any, settings: Any): Any => { const s = model({ features: [rect('p', [0, L / 8], [0, L])], select: ['dom:p'], bcs: [sat(['bnd:p.top', 'bnd:p.bottom'])], h: L / 16, dt: 1e-3, ...o }); s.studies = [{ id: 'st', type: 'time', physics: ['mo'], settings: { start: '0 s', stop: `${0.2 * UNIT} s`, method: 'bdf2', ...settings } }]; return s; };
  for (const [what, settings] of [['200 steps, no list', { dt: `${1e-3 * UNIT} s` }], ['Crank-Nicolson, no list', { dt: `${2e-3 * UNIT} s`, method: 'crank-nicolson' }], ['growing steps', { dt: `${2e-3 * UNIT} s`, growth: 1.2 }]] as const) {
    const s = await solve(plate({}, settings)); quiet(what, s); near(what, uptake(s).at(-1)!, REF.plate[3], 5e-3);
  }
  // two steps in all are too few even for the last time
  assert.ok((await solve(plate({}, { dt: `${0.1 * UNIT} s` }))).notes.some((n: string) => few(n) && /the last time after w steps .* only 2 time steps have passed/.test(n)));
  for (const [hs, grading] of [[2e-6, 2], [1e-5, 1.3], [1e-5, 2]] as const) {
    const t = 1600, s = model({ features: [rect('p', [0, L / 2], [0, L])], select: ['dom:p'], bcs: [sat(['bnd:p.top'])], h: L / 3, studies: [timeStudy(t / 40, [t])] });
    Object.assign(s.mesh, { size: { hmax: m(L / 3), grading }, refine: [{ select: ['bnd:p.top'], h: m(hs) }] });
    const r = await solve(s); quiet(`graded, ${hs} m, ${grading}`, r); near(`graded, ${hs} m, ${grading}`, uptake(r)[0]!, (2 * Math.sqrt((D * t) / Math.PI)) / L, 1e-4);
  }
  // steps that grow from the step of w on have an error of their own
  for (const [method, growth] of [['bdf2', 2], ['bdf1', 1.5], ['crank-nicolson', 2]] as const) {
    const r = await front({ x: 1, n: 100, method, growth, size: 10 }), e = growthError(growth, method) / 100;
    near(`${method}, growth ${growth}`, r.error, -e, 0.005);
    assert.equal(r.notes.some((n) => /the time steps have grown by up to/.test(n)), method !== 'crank-nicolson', r.notes.join('\n')); assert.ok(!r.notes.some(few) || method !== 'crank-nicolson');
  }
});

test('C is left out of early steps only when it would fill the memory', async () => {
  const s = await solve(model({ features: [rect('p', [0, L / 4], [0, L])], select: ['dom:p'], bcs: [sat(['bnd:p.top'])], h: L / 4, studies: [timeStudy(UNIT * 1e-5, [UNIT * 1e-5, UNIT * 1e-4])] }));
  assert.equal(s.fields.filter((f: Any) => f.name === 'C').length, 2);
});

test('the same moisture into one solid twice stops; a swelling coefficient without moisture is said', async () => {
  const spec = (): Any => { const s = model({ features: [rect('p', [0, L], [0, L]), rect('q', [L, 2 * L], [0, L])], select: ['dom:p'], materials: [mat('a', D, S, ['dom:p'], solidMat), mat('b', D, S, ['dom:q'], solidMat)], h: L / 4,
    bcs: [sat(['bnd:p.top'])], couplings: [swell()], studies: [timeStudy(0.05 * UNIT, [UNIT], ['mo', 'so'])] });
    s.physics.push({ id: 'so', type: 'elastic', select: ['dom:p', 'dom:q'], settings: { model: 'plane-stress' }, bcs: [{ id: 'f', type: 'fixed', select: ['bnd:p.left'] }] }); return s; };
  const idle = (s: Any): string[] => s.notes.filter((n: string) => /beta_moisture is given in/.test(n));
  const one = await solve(spec());
  assert.match(idle(one).join(), /beta_moisture is given in 'dom:q', but no moisture physics that feeds 'so' covers it/);
  const twice = spec(); twice.couplings.push({ ...swell(), id: 'again' });
  await assert.rejects(solve(twice), /couplings 'sw' and 'again' \(moisture-swelling\) both take 'mo' to 'so', which would count its swelling twice/);
  assert.ok(studyReadiness(twice, 'st').reasons.some((r) => /count its swelling twice/.test(r)));
  // no coefficient there, or 0, or a second moisture physics that covers the domain: nothing to say
  const none = spec(); delete none.materials[1].override.beta_moisture; assert.deepEqual(idle(await solve(none)), []);
  const zero = spec(); zero.materials[1].override.beta_moisture = '0 m^3/kg'; assert.deepEqual(idle(await solve(zero)), []);
  const two = spec(); two.physics.push({ id: 'm2', type: 'moisture', select: ['dom:q'], settings: { w0: 0 }, bcs: [{ id: 'wet2', type: 'saturation', select: ['bnd:q.top'], settings: { w: 1 } }] });
  two.couplings.push({ ...swell(), id: 's2', from: 'm2' }); two.studies[0].physics = ['mo', 'm2', 'so']; assert.deepEqual(idle(await solve(two)), []);
});
