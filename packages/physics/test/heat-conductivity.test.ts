// SPDX-License-Identifier: GPL-3.0-or-later
// Conductivity against temperature and per direction (DevLog-074, tests 4 to 7, 12, 14). References: Kirchhoff transform
// theta(T) = int k dT, which obeys the linear equation, inverted in closed form; fields that solve the anisotropic
// equation exactly. Coefficients are test numbers, not material data, except the silicon table of the library.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, nCells, nNodes, rectTriMesh } from '../src/common/mesh.ts';
import { solveHeat, type HeatProblem } from '../src/heat/index.ts';
import type { ConductivityLaw, KOfT } from '../src/heat/general.ts';
import { conductivityOf } from '../src/heat/spec.ts';
import { heatConductivity, libraryConductivity } from '../src/heat/library.ts';
import { prepareRun, runStudy } from '../src/index.ts';
import { defaultLibrary } from '@amp/materials/node';
import { parseYaml } from '@amp/spec';
import { readFileSync } from 'node:fs';

type Any = any;
const all = (m: Any, laws: ConductivityLaw[]): Pick<HeatProblem, 'k' | 'conductivity'> => ({ k: new Float64Array(nCells(m)).fill(NaN), conductivity: { cell: new Int32Array(nCells(m)), laws } });
const ofT = (value: (T: number) => number, slope: (T: number) => number): KOfT => ({ value, slope, label: 'k' });
const c = (v: number): KOfT => ({ value: () => v, slope: () => 0, constant: true, label: 'k' });
const worst = (m: Any, T: Float64Array, f: (x: number[]) => number): number => { let e = 0; for (let i = 0; i < nNodes(m); i++) e = Math.max(e, Math.abs(T[i]! - f(Array.from(m.nodes.subarray(m.dim * i, m.dim * (i + 1)))))); return e; };

const TA = 600, TB = 300, L = 0.02;
const L0 = 0.02;
const laws: Array<[string, KOfT, (T: number) => number, (th: number) => number]> = [
  // k = 100 (1 + 0.004 (T - 300)): theta = 100 (s + 0.002 s^2), s = T - 300
  ['linear', ofT((T) => 100 * (1 + 0.004 * (T - 300)), () => 0.4), (T) => 100 * ((T - 300) + 0.002 * (T - 300) ** 2), (h) => 300 + (Math.sqrt(1 + 0.008 * h / 100) - 1) / 0.004],
  ['1/T', ofT((T) => 40000 / T, (T) => -40000 / T ** 2), (T) => 40000 * Math.log(T), (h) => Math.exp(h / 40000)],
  ['power', ofT((T) => 148 * (T / 300) ** -1.3, (T) => -1.3 / T * 148 * (T / 300) ** -1.3), (T) => 148 * 300 / -0.3 * (T / 300) ** -0.3, (h) => 300 * (h * -0.3 / (148 * 300)) ** (-1 / 0.3)],
];
for (const [name, k, th, inv] of laws) test(`k(T) ${name}: slab between two temperatures against the Kirchhoff transform`, async () => {
  const flux = (th(TA) - th(TB)) / L, out: number[][] = [];
  for (const n of [32, 64]) {
    const m = rectTriMesh({ x: [0, L], y: [0, L / 8], nx: n, ny: 2, order: 2 });
    const s = await solveHeat({ mesh: m, ...all(m, [{ k: [k] }]), balance: true, bcs: [{ type: 'temperature', select: ['bnd:rect.left'], T: TA }, { type: 'temperature', select: ['bnd:rect.right'], T: TB }] });
    // power through one side from a second run with that flux prescribed
    const q = await solveHeat({ mesh: m, ...all(m, [{ k: [k] }]), balance: true, bcs: [{ type: 'heat-flux', select: ['bnd:rect.left'], q: flux }, { type: 'temperature', select: ['bnd:rect.right'], T: TB }] });
    const ex = (x: number[]) => inv(th(TA) - flux * x[0]!);
    out.push([worst(m, s.T, ex) / TA, worst(m, q.T, ex) / TA, Math.abs(-q.scalars.P_fixed!.value / (flux * L / 8) - 1)]);
    assert.ok(s.scalars.P_error!.value < 1e-9 && s.detail.newton[0]! < 12, `${s.detail.newton} ${s.scalars.P_error!.value}`);
  }
  console.log(`  ${name}: T err ${out.map((o) => o[0]!.toExponential(1))}; with flux given ${out.map((o) => o[1]!.toExponential(1))}; power ${out[1]![2]!.toExponential(1)}`);
  assert.ok(out[1]![0]! < 1e-6 && out[1]![1]! < 1e-6 && out[1]![2]! < 1e-9, out.join(' | '));
});

test('k(T) with a source, and a rod with k = A / T: closed forms', async () => {
  // slab: theta'' = -Q, both sides at TB; rod: k = A / T, T(R) = TB: T = TB exp(Q (R^2 - r^2) / (4 A))
  const A = 40000, Q = 5e8, a = 0.01, k = laws[1]![1];
  const m = rectTriMesh({ x: [0, a], y: [0, a / 8], nx: 48, ny: 2, order: 2 }), src = (mm: Any) => ({ Q: new Float64Array(nCells(mm)).fill(Q) });
  const s = await solveHeat({ mesh: m, ...all(m, [{ k: [k] }]), ...src(m), bcs: [{ type: 'temperature', select: ['bnd:rect.left', 'bnd:rect.right'], T: TB }] });
  const e1 = worst(m, s.T, (x) => TB * Math.exp(Q * x[0]! * (a - x[0]!) / (2 * A))) / TB;
  const r = rectTriMesh({ x: [0, a], y: [0, a / 8], nx: 48, ny: 2, order: 2, axisym: true });
  const u = await solveHeat({ mesh: r, ...all(r, [{ k: [k] }]), ...src(r), balance: true, bcs: [{ type: 'temperature', select: ['bnd:rect.right'], T: TB }] });
  const e2 = worst(r, u.T, (x) => TB * Math.exp(Q * (a * a - x[0]! ** 2) / (4 * A))) / TB;
  console.log(`  slab ${e1.toExponential(1)}, rod ${e2.toExponential(1)}`);
  assert.ok(e1 < 1e-6 && e2 < 1e-6 && u.scalars.P_error!.value < 1e-9);
  assert.ok(Math.abs(-u.scalars.P_fixed!.value / (Q * Math.PI * a * a * a / 8) - 1) < 1e-9);
});

const slabSpec = (settings: Any, mat: Any = { ref: 'materials/silicon' }, T: Any = ['500 K', '300 K']): Any => ({ schema: 'amp-spec/0', id: 'k', title: 'k', params: {},
  geometry: { dim: 2, features: [{ id: 'p', type: 'rect', settings: { size: ['10 mm', '1 mm'], center: ['5 mm', '0.5 mm'] } }] }, materials: [{ id: 'm', ...mat, select: ['dom:p'] }],
  physics: [{ id: 'h', type: 'heat', select: ['dom:p'], settings, bcs: [{ id: 'a', type: 'temperature', select: ['bnd:p.left'], settings: { T: T[0] } }, { id: 'b', type: 'temperature', select: ['bnd:p.right'], settings: { T: T[1] } }] }],
  mesh: { size: { hmax: '0.4 mm' } }, studies: [{ id: 's', type: 'stationary', physics: ['h'] }] });
const run = async (spec: Any): Promise<Any> => runStudy(await prepareRun({ spec } as Any));

test('silicon conductivity of the library at the local temperature: flux against the integral of its log-log table', async () => {
  // table read here again from the material file: printed temperatures and values (Glassbrenner and Slack 1964)
  const tb = (defaultLibrary().get('silicon') as Any).properties.k.table, x: number[] = tb.xs, y: number[] = tb.ys;
  let I = 0; for (let i = 0; i + 1 < x.length; i++) { const lo = Math.max(300, x[i]!), hi = Math.min(500, x[i + 1]!); if (hi <= lo) continue; const p = Math.log(y[i + 1]! / y[i]!) / Math.log(x[i + 1]! / x[i]!), c0 = y[i]! / x[i]! ** p; I += c0 * (hi ** (p + 1) - lo ** (p + 1)) / (p + 1); }
  const s = await run(slabSpec({ conductivityOfT: true, balance: true, conductivity: undefined }));
  const m = rectTriMesh({ x: [0, 0.01], y: [0, 0.001], nx: 20, ny: 2, order: 2 }), k = libraryConductivity(defaultLibrary() as Any, 'silicon')!['']!;
  const q = await solveHeat({ mesh: m, ...all(m, [{ k: [k] }]), bcs: [{ type: 'heat-flux', select: ['bnd:rect.left'], q: I / 0.01 }, { type: 'temperature', select: ['bnd:rect.right'], T: 300 }] });
  const T0 = q.T[0]!;
  console.log(`  integral ${I} W/m, hot side ${T0} K for 500 K`);
  assert.ok(Math.abs(T0 - 500) < 0.02, String(T0));   // 1e-4 of the 200 K difference
  const P = s.scalars.P_fixed_a.value / (I / 0.01 * 0.001) - 1; console.log(`  power through the hot side against the integral: ${P.toExponential(1)}`);
  assert.ok(Math.abs(P) < 1e-4 && Math.abs(s.scalars.P_fixed_a.value + s.scalars.P_fixed_b.value) < 1e-9 * s.scalars.P_fixed_a.value);
  assert.ok(s.scalars.P_error.value < 1e-9 && s.notes.some((n: string) => /^iteration: /.test(n)), s.notes?.join());
  for (const T of [200, 260, 300, 333, 450, 800]) assert.ok(Math.abs(k.value(T) - (defaultLibrary().getProperty('silicon', 'k', { T }).value as number)) < 1e-10, String(T));
});

test('conductivity per direction: linear field is exact for axes turned by 30 degrees, 2D and 3D', async () => {
  const w = Math.PI / 6, C = Math.cos(w), S = Math.sin(w), g = [120, -70, 40];
  for (const dim of [2, 3]) {
    const m: Any = dim === 2 ? rectTriMesh({ x: [0, 1], y: [0, 1], nx: 3, ny: 3, order: 2 }) : boxMesh({ x: [0, 1], y: [0, 1], z: [0, 1], nx: 2, ny: 2, nz: 2, cell: 'tet10' });
    const kk = [10, 2, 5].slice(0, dim), axes = dim === 2 ? [C, S, -S, C] : [C, S, 0, -S, C, 0, 0, 0, 1];
    const K = Array.from({ length: dim }, (_, r) => Array.from({ length: dim }, (_, s) => kk.reduce((q, v, i) => q + v * axes[dim * i + r]! * axes[dim * i + s]!, 0)));
    const T = (x: ArrayLike<number>) => 400 + g.slice(0, dim).reduce((s, v, d) => s + v * x[d]!, 0), q = (d: number) => K[d]!.reduce((s, v, e) => s + v * g[e]!, 0);
    const side = dim === 2 ? ['left', 'right', 'bottom', 'top'].map((n) => `bnd:rect.${n}`) : ['xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax'].map((n) => `bnd:box.${n}`);
    const s = await solveHeat({ mesh: m, ...all(m, [{ k: kk.map(c), axes: Float64Array.from(axes) }]), bcs: [{ type: 'temperature', select: [side[0]!], T: Object.assign((x: ArrayLike<number>) => T(x), { time: false }) },
      ...side.slice(1).map((n, i) => ({ type: 'heat-flux' as const, select: [n], q: (i % 2 === 0 ? 1 : -1) * q((i + 1) >> 1) }))] });
    const e = worst(m, s.T, T); console.log(`  ${dim}D: ${e.toExponential(1)} K`); assert.ok(e < 1e-10 * 500, String(e));
  }
});

test('conductivity per direction: curved field in turned axes, order of quadratic elements', async () => {
  // T = 300 + 50 sin(a s / sqrt(k1)) sinh(a t / sqrt(k2)), (s, t) = coordinates along the turned axes: div K grad T = 0
  const w = Math.PI / 6, C = Math.cos(w), S = Math.sin(w), k1 = 9, k2 = 1, a = 2;
  const T = (x: ArrayLike<number>) => { const s = C * x[0]! + S * x[1]!, t = -S * x[0]! + C * x[1]!; return 300 + 50 * Math.sin(a * s / Math.sqrt(k1)) * Math.sinh(a * t / Math.sqrt(k2)); };
  const e: number[] = [];
  for (const n of [4, 8, 16]) {
    const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: n, ny: n, order: 2 });
    const s = await solveHeat({ mesh: m, ...all(m, [{ k: [c(k1), c(k2)], axes: Float64Array.from([C, S, -S, C]) }]), bcs: [{ type: 'temperature', select: ['bnd:rect.left', 'bnd:rect.right', 'bnd:rect.top', 'bnd:rect.bottom'], T: Object.assign((x: ArrayLike<number>) => T(x), { time: false }) }] });
    e.push(worst(m, s.T, T));
  }
  const rate = Math.log2(e[1]! / e[2]!); console.log(`  errors ${e.map((v) => v.toExponential(1))} K, order ${rate.toFixed(2)}`); assert.ok(rate >= 2.8, `${e}`);
});

test('model entries: principal values with rotation, and the axis of a uniaxial material, give the same field', async () => {
  const ov = { override: { k: { symmetry: 'uniaxial', unit: 'W/(m*K)', components: { perp: 2, par: 6 } } } };
  const conv = (s: Any): Any => { s.physics[0].bcs.push({ id: 'c', type: 'convection', select: ['bnd:p.top'], settings: { h: '500 W/(m^2*K)', T_ext: '280 K' } }); return s; };
  const A = await run(conv(slabSpec({ conductivity: [{ select: ['dom:p'], axis: [Math.cos(0.5), Math.sin(0.5), 0] }] }, ov)));
  const B = await run(conv(slabSpec({ conductivity: [{ select: ['dom:p'], along: ['6 W/(m*K)', '2 W/(m*K)'], rotation: 0.5 }] }, { override: { k: '1 W/(m*K)' } })));
  const D = await run(conv(slabSpec({}, { override: { k: '6 W/(m*K)' } })));
  const ta = A.fields[0].data, tb = B.fields[0].data, td = D.fields[0].data;
  let e = 0, d = 0; for (let i = 0; i < ta.length; i++) { e = Math.max(e, Math.abs(ta[i] - tb[i])); d = Math.max(d, Math.abs(ta[i] - td[i])); }
  assert.ok(e < 1e-12 * 500 && d > 0.1, `${e} ${d}`);
  // axis tilted out of the section: the part in the section has perp + (par - perp) sin^2
  const E = await run(conv(slabSpec({ conductivity: [{ select: ['dom:p'], axis: [1, 0, 1] }] }, ov))), F = await run(conv(slabSpec({ conductivity: [{ select: ['dom:p'], along: ['4 W/(m*K)', '2 W/(m*K)'] }] }, { override: { k: '1 W/(m*K)' } })));
  E.fields[0].data.forEach((v: number, i: number) => assert.ok(Math.abs(v - F.fields[0].data[i]) < 1e-10));
  await assert.rejects(run(slabSpec({}, ov)), /direction-dependent tensor|special axis/);
  await assert.rejects(run(slabSpec({ balance: true }, ov)), /conducts differently along its special axis: state the direction/);
});

test('an expression in T equals the same law in code; units and wrong input are reported', async () => {
  const s = await run(slabSpec({ conductivity: [{ select: ['dom:p'], k: '148[W/(m*K)]*(T/300[K])^(-1.3)' }] }, { override: { rho: '1 kg/m^3' } }));
  const th = laws[2]![2], inv = laws[2]![3], m = s.mesh; let e = 0;
  for (let i = 0; i < nNodes(m); i++) e = Math.max(e, Math.abs(s.fields[0].data[i] - inv(th(500) + (th(300) - th(500)) * m.nodes[2 * i] / 0.01)));
  assert.ok(e < 5e-4, String(e));
  const bad = (k: Any, re: RegExp, T?: Any) => assert.rejects(run(slabSpec({ conductivity: [{ select: ['dom:p'], ...k }] }, { override: { k: '1 W/(m*K)' } }, T)), re);
  await bad({ k: '148[W/(m*K)]*(450[K]-T)/300[K]' }, /conductivity must be positive.*Check the expression/);
  await bad({ k: '3*T' }, /K|dimension/); await bad({ k: '2[W/(m*K)]*x/1[m]' }, /'x' is not available/);
  await bad({ k: '1 W/(m*K)', along: ['1 W/(m*K)', '2 W/(m*K)'] }, /exactly one/); await bad({ along: ['1 W/(m*K)', '2 W/(m*K)', '2 W/(m*K)'] }, /2 values expected/);
  await assert.rejects(run(slabSpec({ conductivityOfT: true }, undefined, ['900 K', '300 K'])), /leaves the range of the conductivity.*given from 200 to 800 K/);
});

test('an iteration that has not converged gives an error and no result, with k(T) and with radiation', async () => {
  const m = rectTriMesh({ x: [0, L], y: [0, L], nx: 4, ny: 1, order: 1 });
  await assert.rejects(solveHeat({ mesh: m, ...all(m, [{ k: [laws[1]![1]] }]), newton: { maxIt: 2 }, bcs: [{ type: 'temperature', select: ['bnd:rect.left'], T: 900 }, { type: 'temperature', select: ['bnd:rect.right'], T: 300 }] }), /did not converge in 2 iterations.*No result is given/);
  await assert.rejects(solveHeat({ mesh: m, k: new Float64Array(nCells(m)).fill(1), newton: { maxIt: 2 }, bcs: [{ type: 'heat-flux', select: ['bnd:rect.left'], q: 1e5 }, { type: 'radiation', select: ['bnd:rect.right'], emissivity: 1, T_amb: 300 }] }), /surface radiation did not converge/);
});

test('hot strip example: both results agree through the integral of the library conductivity over temperature', async () => {
  // same loads and one fixed temperature: int_Tc^T k dT = k(Tc) (T_const - Tc) at every point
  const spec = parseYaml(readFileSync(new URL('../../../sims/silicon-hot-strip.yaml', import.meta.url), 'utf8')).data as Any;
  const s = await runStudy(await prepareRun({ spec, studyId: 'st', physicsId: 'ht' }), { studyId: 'st' }) as Any, f = (n: string) => s.fields.find((q: Any) => q.name === 'T' && q.physics === n).data as Float64Array;
  const a = f('ht'), b = f('hc'), lib = defaultLibrary(), k = (T: number) => lib.getProperty('silicon', 'k', { T }).value as number, th = [0], dT = 0.25;
  for (let i = 0; i < 1400; i++) { const T = 300 + i * dT; th.push(th[i]! + dT / 6 * (k(T) + 4 * k(T + dT / 2) + k(T + dT))); }
  const theta = (T: number) => { const j = Math.floor((T - 300) / dT), T0 = 300 + j * dT; return th[j]! + (T - T0) * k((T + T0) / 2); };
  let e = 0, top = 0; for (let i = 0; i < a.length; i++) if (Number.isFinite(a[i]!)) { e = Math.max(e, Math.abs(300 + theta(Math.max(300, a[i]!)) / k(300) - b[i]!)); top = Math.max(top, a[i]! - b[i]!); }
  console.log(`  largest departure ${e.toExponential(1)} K of ${(Math.max(...b) - 300).toFixed(0)} K; constant value too low by up to ${top.toFixed(0)} K`);
  assert.ok(e < 1e-3 * 187 && top > 100, `${e} ${top}`);
});

test('one library value with conductivityOfT is said to stay constant; k = 0 along an axis names the domain', async () => {
  const lib = defaultLibrary(), notes: string[] = [], one = { get: () => ({ properties: { k: { value: 5, unit: 'W/(m*K)' } } }), getProperty: () => ({ value: 5 }) } as Any, node = [{ type: 'heat', settings: { conductivityOfT: true } }];
  heatConductivity([{ id: 'm', ref: 'materials/x' }], node, () => one, notes); assert.match(notes.join(), /materials\.m .*gives one value of k, so it stays constant although conductivityOfT is set/);
  notes.length = 0; heatConductivity([{ id: 'm', ref: 'materials/silicon' }], node, () => lib as Any, notes); assert.deepEqual(notes, []);
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 4, ny: 4, order: 2 }), p: Any = { mesh: m, ...all(m, [{ k: [c(1), c(0)] }]), Q: new Float64Array(nCells(m)).fill(1) };
  await assert.rejects(solveHeat({ ...p, bcs: [{ type: 'temperature', select: ['bnd:rect.bottom'], T: 300 }] }), /conductivity is 0 along an axis in dom:rect/);
  // determined all the same when every line along the other axis ends at a given temperature
  const s = await solveHeat({ ...p, bcs: [{ type: 'temperature', select: ['bnd:rect.left', 'bnd:rect.right'], T: 300 }] }); assert.ok(Math.abs(s.scalars.T_max!.value - 300.125) < 1e-9);
});

test('k(T) as a formula: the list of all points gives the numbers of single points, laws per direction included', async () => {
  const spec = slabSpec({ conductivity: [] });
  for (const [src, k, dk] of [
    ['100[W/(m*K)]*(T/300[K])^(-1.3)', (T: number) => 100 * (T / 300) ** -1.3, (T: number) => -1.3 / T * 100 * (T / 300) ** -1.3],
    ['1[W/(m*K)]*(5 + 0.01[1/K]*T + 1e-6[1/K^3]*T^3)', (T: number) => 5 + 0.01 * T + 1e-6 * T ** 3, (T: number) => 0.01 + 3e-6 * T * T],
  ] as Array<[string, (T: number) => number, (T: number) => number]>) {
    const L = conductivityOf(spec, src, 'k'), T = Float64Array.from({ length: 500 }, (_, i) => 250 + i), v = new Float64Array(500), s = new Float64Array(500);
    L.many!(T, v, s);
    T.forEach((t, i) => { assert.ok(Math.abs(v[i]! / L.value(t) - 1) < 1e-14 && Math.abs(v[i]! / k(t) - 1) < 1e-13 && Math.abs(s[i]! / L.slope(t) - 1) < 1e-9 && Math.abs(s[i]! / dk(t) - 1) < 1e-6, `${src} ${t}`); });
    // a law per direction with one formula, one constant and another for the rest; more cells than one block
    const m = rectTriMesh({ x: [0, L0], y: [0, L0], nx: 40, ny: 40, order: 1 }), { many: _, ...single } = L, half = Int32Array.from({ length: nCells(m) }, (_, i) => (i % 3 === 0 ? 1 : 0));
    const run = (q: KOfT) => solveHeat({ mesh: m, k: new Float64Array(nCells(m)).fill(NaN), conductivity: { cell: half, laws: [{ k: [q, c(20)] }, { k: [q] }] }, balance: true,
      bcs: [{ type: 'temperature', select: ['bnd:rect.left'], T: 500 }, { type: 'convection', select: ['bnd:rect.top'], h: 5000, T_ext: 300 }] } as HeatProblem);
    const a = await run(L), b = await run(single as KOfT);
    assert.ok(nCells(m) > 2048 && a.detail.newton[0] === b.detail.newton[0]);
    a.T.forEach((t, i) => assert.ok(Math.abs(t / b.T[i]! - 1) < 1e-12));
  }
});
