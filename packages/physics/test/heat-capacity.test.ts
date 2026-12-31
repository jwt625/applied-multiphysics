// SPDX-License-Identifier: GPL-3.0-or-later
// Heat capacity against temperature (DevLog/lanes/2026-12-30-heat-cp-of-t.md). References: a body of one temperature with
// C = a T and C = b T^3 in closed form; bodies with k and C both proportional to T, whose T^2 obeys the linear equation
// d(T^2)/dt = D div grad T^2, D = k1 / a, so that its modes and its half-space solutions are exact. Coefficients are test
// numbers, not material data, except the tables of the library.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, nCells, nNodes, rectTriMesh } from '../src/common/mesh.ts';
import { SIGMA_SB, solveHeat, type HeatProblem } from '../src/heat/index.ts';
import { HeatContent } from '../src/heat/storage.ts';
import { libraryCurve } from '../src/heat/library.ts';
import { solveHarmonic } from '../src/heat/harmonic.ts';
import { constantK, type KOfT } from '../src/heat/general.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { defaultLibrary } from '@amp/materials/node';

type Any = any;
const power = (c: number, n: number): KOfT => ({ value: (T) => c * T ** n, slope: (T) => c * n * T ** (n - 1), label: 'test law' });
const fill = (m: Any, v: number) => new Float64Array(nCells(m)).fill(v), ones = (m: Any) => new Uint8Array(nCells(m)).fill(1);
/** the whole mesh with heat capacity cp(T) (density 1) and, when given, conductivity k(T) */
const body = (m: Any, cp: KOfT, k: KOfT | number): Any => ({ mesh: m, k: fill(m, typeof k === 'number' ? k : NaN), capacity: { cell: new Int32Array(nCells(m)), laws: [{ cp, rho: 1 }] },
  ...(typeof k === 'number' ? {} : { conductivity: { cell: new Int32Array(nCells(m)), laws: [{ k: [k] }] } }) });
const worst = (m: Any, T: Float64Array, f: (x: number[]) => number): number => { let e = 0; for (let i = 0; i < nNodes(m); i++) { const v = f(Array.from(m.nodes.subarray(m.dim * i, m.dim * (i + 1)))); e = Math.max(e, Math.abs(T[i]! / v - 1)); } return e; };
const e1 = (v: number): string => v.toExponential(1), order = (e: number[]): number[] => e.slice(1).map((v, i) => Math.log2(e[i]! / v));
const L = 0.01, a = 2, b = 3000, COLD = 0.02, WARM = 0.1;
const small = () => rectTriMesh({ x: [0, L], y: [0, L], nx: 2, ny: 2, order: 2 });

test('stored heat of a curve: powers, a table with kinks, a jump, a range', () => {
  for (const n of [1, 3, -2, 1.5]) { const H = new HeatContent(power(2, n)), at = (T: number) => H.at(T); at(0.05); for (const [p, q] of [[0.02, 0.1], [0.001, 300], [40, 41]] as const) { const ex = 2 / (n + 1) * (q ** (n + 1) - p ** (n + 1)), got = H.at(q).H - H.at(p).H; assert.ok(Math.abs(got / ex - 1) < 2e-12, `${n} ${p} ${q} ${got / ex - 1}`); assert.ok(Math.abs(at(q).cp / (2 * q ** n) - 1) < 1e-11); } }
  // straight lines between 1 K: 1, 2 K: 5, 4 K: 3; outside the end values hold
  const line: KOfT = { value: (T) => (T < 1 ? 1 : T < 2 ? 1 + 4 * (T - 1) : T < 4 ? 5 - (T - 2) : 3), slope: () => 0, range: [1, 4], breaks: [1, 2, 4], label: 'table' }, G = new HeatContent(line), g = (T: number) => G.at(T).H;
  assert.ok(Math.abs(g(4) - g(1) - (3 + 8)) < 1e-13 && Math.abs(g(3) - g(1.5) - (2 + 4.5)) < 1e-13 && Math.abs(g(6) - g(4) - 6) < 1e-13 && Math.abs(g(1) - g(0.5) - 0.5) < 1e-13);
  const step = new HeatContent({ value: (T) => (T < 1.2345 ? 1 : 100), slope: () => 0, label: 'jump' }); step.at(1);
  assert.ok(Math.abs(step.at(2).H - step.at(1).H - (0.2345 + 76.55)) < 1e-10);
  assert.ok(Number.isNaN(new HeatContent(power(1, 1)).at(-1).H));
});

test('one temperature, constant power: T(t) in closed form for C = a T and C = b T^3, also when C grows by 125 in one step', async () => {
  const rows: string[] = [];
  for (const [n, c] of [[1, a], [3, b]] as const) for (const method of ['bdf1', 'bdf2'] as const) for (const steps of [1, 7]) {
    const E = c / (n + 1) * (WARM ** (n + 1) - COLD ** (n + 1)), Q = E / 10, m = small();   // 20 to 100 mK in 10 s
    const s = await solveHeat({ ...body(m, power(c, n), 1), Q: fill(m, Q), bcs: [], balance: true, transient: { t0: 0, t1: 10, dt: 10 / steps, T0: COLD, method } });
    let e = 0; s.steps!.values.forEach((t, i) => { const T = (COLD ** (n + 1) + (n + 1) * Q * t / c) ** (1 / (n + 1)); for (const v of s.fields[i]!.data) e = Math.max(e, Math.abs(v / T - 1)); });
    rows.push(`T^${n} ${method} ${steps}: ${e1(e)} (${Math.max(...s.detail.newton)} iterations)`);
    assert.ok(e < 1e-10 && s.scalars.E_error!.value < 1e-12 && Math.abs(s.scalars.E_stored!.value / (E * L * L) - 1) < 1e-11, `${rows.at(-1)} ${s.scalars.E_error!.value}`);
  }
  console.log(`  ${rows.join('\n  ')}`);
});

test('one temperature, C grows by 1e6 in one step', async () => {
  const m = small(), E = b / 4 * (2 ** 4 - COLD ** 4), s = await solveHeat({ ...body(m, power(b, 3), 1), Q: fill(m, E), bcs: [], transient: { t0: 0, t1: 1, dt: 1, T0: COLD, method: 'bdf1' } });
  console.log(`  ${s.detail.newton[0]} iterations`); assert.ok(worst(m, s.T, () => 2) < 1e-10);
});

test('one temperature, loss as T^4 - Tb^4 through the surface: closed forms, second order in time', async () => {
  // C = b T^3: T^4 decays as exp(-4 B t / b); C = a T: T^2 = Tb^2 coth(2 B Tb^2 t / a + arcoth(T0^2 / Tb^2)); B = eps sigma / L
  const B = SIGMA_SB / L, u0 = WARM ** 4, ub = COLD ** 4, vb = COLD ** 2, c0 = 0.5 * Math.log((WARM ** 2 + vb) / (WARM ** 2 - vb));
  for (const [name, cp, end, ex] of [['T^3', power(4 * B, 3), 3, (t: number) => (ub + (u0 - ub) * Math.exp(-t)) ** 0.25], ['T', power(2 * B * vb, 1), 0.4, (t: number) => Math.sqrt(vb / Math.tanh(t + c0))]] as Array<[string, KOfT, number, (t: number) => number]>) {
    const e: number[] = [], m = small();
    for (const n of name === 'T' ? [160, 320, 640] : [40, 80, 160]) {
      const s = await solveHeat({ ...body(m, cp, 1), bcs: [{ type: 'radiation', select: ['bnd:rect.right'], emissivity: 1, T_amb: COLD }], balance: true, transient: { t0: 0, t1: end, dt: end / n, T0: WARM, method: 'bdf2' } });
      let w = 0; s.steps!.values.forEach((t, i) => { for (const v of s.fields[i]!.data) w = Math.max(w, Math.abs(v / ex(t) - 1)); }); e.push(w);
      assert.ok(s.scalars.E_error!.value < 1e-9, String(s.scalars.E_error!.value));
    }
    console.log(`  C as ${name}: errors ${e.map(e1)}, order ${order(e).map((v) => v.toFixed(2))}`); assert.ok(e[2]! < 2e-4 && order(e)[1]! > 1.8, `${e}`);
  }
});

test('block on a weak link with k as T^(n-1): decay to the bath by T^n - Tb^n, n = 2 and 4', async () => {
  // block x < L with large k; link of length l without heat capacity to speak of, to a bath at x = L + l
  for (const n of [2, 4]) {
    const l = L / 4, m: Any = rectTriMesh({ x: [0, L + l], y: [0, L / 4], nx: 20, ny: 1, order: 2 }), kap = 1, C = 1, lam = kap / (l * L) / C;   // C(T) = C T^(n-1): d(T^n)/dt = -lam (T^n - Tb^n)
    const link = Int32Array.from({ length: nCells(m) }, (_, c) => (Math.min(...[0, 1, 2].map((i) => m.nodes[2 * m.cells.conn[6 * c + i]!]!)) > L * (1 - 1e-9) ? 1 : 0));
    const p: Any = { mesh: m, k: fill(m, NaN), conductivity: { cell: link, laws: [{ k: [constantK(1e7 * kap * WARM ** (n - 1))] }, { k: [power(kap, n - 1)] }] }, capacity: { cell: link, laws: [{ cp: power(C, n - 1), rho: 1 }, { cp: power(1e-8 * C, n - 1), rho: 1 }] },
      bcs: [{ type: 'temperature', select: ['bnd:rect.right'], T: COLD }], balance: true, response: [{ id: 'warm', boundaries: ['bnd:rect.left'], take: 'max', levels: [0.05] }] };
    const e: number[] = [], T0 = (x: ArrayLike<number>) => (x[0]! <= L ? WARM : (WARM ** n + (COLD ** n - WARM ** n) * (x[0]! - L) / l) ** (1 / n));
    for (const N of [50, 100]) {
      const s = await solveHeat({ ...p, transient: { t0: 0, t1: 3 / lam, dt: 3 / lam / N, T0, method: 'bdf2' } }), left = s.fields.map((f) => f.data[0]!);
      e.push(Math.max(...left.map((T, i) => Math.abs(T / (COLD ** n + (WARM ** n - COLD ** n) * Math.exp(-lam * s.steps!.values[i]!)) ** (1 / n) - 1))));
      if (N === 100) { const ex = Math.log((WARM ** n - COLD ** n) / (0.05 ** n - COLD ** n)) / lam; assert.ok(ex > 3 / lam || Math.abs(s.scalars.time_warm_T1!.value / ex - 1) < 1e-3, `${s.scalars.time_warm_T1?.value} ${ex}`); }
      assert.ok(s.scalars.E_error!.value < 1e-9);
    }
    console.log(`  n = ${n}: ${e.map(e1)}`); assert.ok(e[1]! < 5e-4 && e[0]! / e[1]! > 3, `${e}`);
  }
});

const J0 = (x: number): number => { let s = 1, t = 1; for (let k = 1; k < 30; k++) { t *= -(x * x) / (4 * k * k); s += t; } return s; };
test('k and C both as T: a decaying mode of T^2 in a slab, a square, a rod and a cube, with the energy balance', async () => {
  const COLD = 0.04, WARM = 0.08, k1 = 4, D = k1 / a, S = (v: number) => Math.sin(Math.PI * v / L), j = 2.404825557695773;
  const cases: Array<[string, (n: number) => Any, string[], (x: ArrayLike<number>) => number, number, number[]]> = [
    ['slab', (n) => rectTriMesh({ x: [0, L], y: [0, L / 8], nx: n, ny: 1, order: 2 }), ['bnd:rect.left', 'bnd:rect.right'], (x) => S(x[0]!), (Math.PI / L) ** 2, [8, 16, 32]],
    ['square', (n) => rectTriMesh({ x: [0, L], y: [0, L], nx: n, ny: n, order: 2 }), ['left', 'right', 'top', 'bottom'].map((q) => `bnd:rect.${q}`), (x) => S(x[0]!) * S(x[1]!), 2 * (Math.PI / L) ** 2, [4, 8]],
    ['rod', (n) => rectTriMesh({ x: [0, L], y: [0, L / 8], nx: n, ny: 1, order: 2, axisym: true }), ['bnd:rect.right'], (x) => J0(j * x[0]! / L), (j / L) ** 2, [8, 16, 32]],
    ['cube', (n) => boxMesh({ x: [0, L], y: [0, L], z: [0, L], nx: n, ny: n, nz: n, cell: 'tet10' }), ['xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax'].map((q) => `bnd:box.${q}`), (x) => S(x[0]!) * S(x[1]!) * S(x[2]!), 3 * (Math.PI / L) ** 2, [2, 3]],
  ];
  const th = (f: number) => Math.sqrt(COLD ** 2 + (WARM ** 2 - COLD ** 2) * f);
  for (const [name, mesh, held, phi, l2, ns] of cases) {
    const end = 1 / (D * l2), e: number[] = []; let E = 0;
    for (const n of ns) {
      const m = mesh(n), N = name === 'cube' ? 4 * n : 10 * n, s = await solveHeat({ ...body(m, power(a, 1), power(k1, 1)), bcs: [{ type: 'temperature', select: held, T: COLD }], balance: true,
        transient: { t0: 0, t1: end, dt: end / N, T0: Object.assign((x: ArrayLike<number>) => th(Math.max(0, phi(x))), { time: false }), save: [end], method: 'bdf2' } });
      e.push(worst(m, s.T, (x) => th(Math.max(0, phi(x)) * Math.exp(-1)))); E = Math.max(E, s.scalars.E_error!.value, s.scalars.P_error!.value);
    }
    console.log(`  ${name}: errors ${e.map(e1)}, order ${order(e).map((v) => v.toFixed(2))}, balance ${e1(E)}`);
    assert.ok(E < 1e-11 && e.at(-1)! < (({ cube: 5e-2, square: 1e-3 } as Any)[name] ?? 1e-4) && order(e).at(-1)! > 1.7, `${name} ${e} ${E}`);
  }
});

test('k and C both as T, half-space: constant flux and a jump of the surface temperature', async () => {
  // u = T^2: flux q: u = u0 + (2 q / k1) (2 sqrt(D t / pi) exp(-s^2) - x erfc(s)); surface at Ts: u = u0 + (Ts^2 - u0) erfc(s); s = x / (2 sqrt(D t))
  const erfc = (x: number): number => { let s = 0; const n = 4000, h = (6 - Math.min(x, 6)) / n; for (let i = 0; i <= n; i++) { const z = Math.min(x, 6) + i * h; s += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * Math.exp(-z * z); } return 2 / Math.sqrt(Math.PI) * s * h / 3; };
  const k1 = 4, D = k1 / a, end = (L / 10) ** 2 / D, u0 = COLD ** 2, r = 2 * Math.sqrt(D * end), q = (WARM ** 2 - u0) * k1 / 4 / Math.sqrt(D * end / Math.PI);
  const m = rectTriMesh({ x: [0, L], y: [0, L / 50], nx: 100, ny: 1, order: 2 }), tr = { t0: 0, t1: end, dt: end / 400, growth: 1.05, dtMax: end / 100, T0: COLD, save: [end], method: 'bdf2' as const };
  const F = await solveHeat({ ...body(m, power(a, 1), power(k1, 1)), bcs: [{ type: 'heat-flux', select: ['bnd:rect.left'], q }], balance: true, transient: tr });
  const J = await solveHeat({ ...body(m, power(a, 1), power(k1, 1)), bcs: [{ type: 'temperature', select: ['bnd:rect.left'], T: WARM }], balance: true, transient: tr });
  const ef = worst(m, F.T, (x) => Math.sqrt(u0 + 2 * q / k1 * (2 * Math.sqrt(D * end / Math.PI) * Math.exp(-((x[0]! / r) ** 2)) - x[0]! * erfc(x[0]! / r)))), ej = worst(m, J.T, (x) => Math.sqrt(u0 + (WARM ** 2 - u0) * erfc(x[0]! / r)));
  console.log(`  flux ${e1(ef)}, jump ${e1(ej)}; energy error ${e1(F.scalars.E_error!.value)}, ${e1(J.scalars.E_error!.value)}`);
  assert.ok(ef < 2e-4 && ej < 2e-4 && F.scalars.E_error!.value < 1e-12 && J.scalars.E_error!.value < 1e-12);
});

test('conduction faster than storing by 1e12: same result; a step that asks for heat below 0 K, and a coarse mesh at a sudden change, say so', async () => {
  const B = SIGMA_SB / L, m = small(), run = (k: number, n: number, method: 'bdf1' | 'bdf2' = 'bdf2') => solveHeat({ ...body(m, power(4 * B, 3), k), bcs: [{ type: 'radiation', select: ['bnd:rect.right'], emissivity: 1, T_amb: COLD }], balance: true, transient: { t0: 0, t1: 6, dt: 6 / n, T0: WARM, method } });
  const A = await run(1e-3, 80), Z = await run(10, 80); let e = 0; A.T.forEach((v, i) => { e = Math.max(e, Math.abs(v / Z.T[i]! - 1)); }); console.log(`  ${e1(e)}, energy ${e1(Z.scalars.E_error!.value)}`);
  assert.ok(e < 1e-6 && Z.scalars.E_error!.value < 1e-10); await assert.rejects(run(1e-3, 4), /runs towards 0 K.*bdf1/); assert.ok((await run(1e-3, 4, 'bdf1')).T[0]! > COLD);
  assert.match((await run(1e-3, 8)).notes!.join(), /heat capacity: changes by up to a factor/);
  const g = rectTriMesh({ x: [0, L], y: [0, L / 50], nx: 100, ny: 1, order: 2 }); await assert.rejects(solveHeat({ ...body(g, power(a, 1), power(4, 1)), bcs: [{ type: 'temperature', select: ['bnd:rect.left'], T: WARM }], transient: { t0: 0, t1: 1e-10, dt: 5e-11, T0: COLD } }), /runs towards 0 K.*longer first step/);
});

test('a constant given as a curve equals the plain constant; a steady solve does not read cp(T)', async () => {
  const m = rectTriMesh({ x: [0.002, 0.012], y: [0, 0.02], nx: 6, ny: 8, order: 2, axisym: true }), bcs: Any = [{ type: 'temperature', select: ['bnd:rect.bottom'], T: 300 }, { type: 'convection', select: ['bnd:rect.right'], h: 500, T_ext: 280 }], tr = { t0: 0, t1: 100, dt: 5, T0: 320, method: 'bdf2' as const };
  const A = await solveHeat({ mesh: m, k: fill(m, 15), rhoCp: fill(m, 3e6), Q: fill(m, 2e6), bcs, transient: tr }), B = await solveHeat({ ...body(m, { ...constantK(3e6), constant: false }, 15), Q: fill(m, 2e6), bcs, transient: tr });
  assert.ok(A.T.every((v, i) => Math.abs(v / B.T[i]! - 1) < 1e-11));
  const S = await solveHeat({ mesh: m, k: fill(m, 15), bcs }), U = await solveHeat({ ...body(m, power(-1, 1), 15), bcs });
  assert.deepEqual(U.T, S.T);
});

test('refused: Crank-Nicolson, cp that is not positive, a start at 0 K, a flow with cp(T), a temperature outside the table', async () => {
  const m = small(), tr = { t0: 0, t1: 1, dt: 0.1, T0: COLD, method: 'bdf2' as const }, p = (cp: KOfT, o: Any = {}): HeatProblem => ({ ...body(m, cp, 1), Q: fill(m, 1e-3), bcs: [], transient: tr, ...o });
  await assert.rejects(solveHeat(p(power(a, 1), { transient: { ...tr, method: 'crank-nicolson' } })), /crank-nicolson.*heat capacity/);
  await assert.rejects(solveHeat(p(power(-1, 1))), /the heat capacity must be positive/); await assert.rejects(solveHeat(p(power(a, 1), { transient: { ...tr, T0: 0 } })), /the heat capacity must be positive.*0 K/);
  await assert.rejects(solveHeat({ ...p(power(a, 1)), rhoCp: fill(m, 1), flow: [{ mask: ones(m), u: (_x, o) => { o.fill(0); } }] }), /flow.*heat capacity|heat capacity.*flow/);
  await assert.rejects(solveHeat(p({ ...power(a, 1), range: [0.015, 0.025] }, { Q: fill(m, 1) })), /leaves the range of the heat capacity.*0\.015 to 0\.025 K/);
});

test('frequency study: cp(T) at the mean temperature of every point', async () => {
  const w = 1, C = 5, k = 1, f = 2 * k / (C * 0.06) / L ** 2 / (2 * Math.PI) * w, sine = { amplitude: 1e-4, phase: 0 };
  // uniform mean: the plain constant cp(T); mean with a slope: the plain solver with the value of each cell, on a fine mesh
  const run = (m: Any, right: number, of: (m: Any) => Any) => solveHarmonic({ mesh: m, k: fill(m, k), ...of(m), bcs: [{ type: 'temperature', select: ['bnd:rect.left'], T: 0.06, sine }, { type: 'temperature', select: ['bnd:rect.right'], T: right }] } as HeatProblem, [f]);
  const curve = (m: Any) => ({ capacity: { cell: new Int32Array(nCells(m)), laws: [{ cp: power(C, 1), rho: 1 }] } });
  const diff = (x: Any, y: Any) => { let e = 0; for (const n of ['T_re', 'T_im']) { const p = x.fields.find((q: Any) => q.name === n).data, q = y.fields.find((z: Any) => z.name === n).data; p.forEach((v: number, i: number) => { e = Math.max(e, Math.abs(v - q[i]) / 1e-4); }); } return e; };
  const m = rectTriMesh({ x: [0, L], y: [0, L / 8], nx: 16, ny: 2, order: 2 }), A = await run(m, 0.06, curve), B = await run(m, 0.06, (q) => ({ rhoCp: fill(q, C * 0.06) }));
  assert.ok(diff(A, B) < 1e-11, String(diff(A, B))); assert.match((A as Any).notes.join(), /heat capacity.*mean temperature/);
  const e: number[] = [];
  for (const nx of [32, 64]) { const g: Any = rectTriMesh({ x: [0, L], y: [0, L / 40], nx, ny: 1, order: 2 }), mid = (c: number) => (g.nodes[2 * g.cells.conn[6 * c]!]! + g.nodes[2 * g.cells.conn[6 * c + 1]!]! + g.nodes[2 * g.cells.conn[6 * c + 2]!]!) / 3; e.push(diff(await run(g, 0.02, curve), await run(g, 0.02, (q) => ({ rhoCp: Float64Array.from({ length: nCells(q) }, (_, c) => C * (0.06 - 0.04 * mid(c) / L)) })))); }
  console.log(`  mean with a slope against values per cell: ${e.map(e1)}`); assert.ok(e[1]! < 1e-3 && e[0]! / e[1]! > 3);
  await assert.rejects(solveHarmonic({ mesh: m, k: fill(m, 1), ...curve(m), bcs: [{ type: 'heat-flux', select: ['bnd:rect.left'], q: 0, sine }] }, [f]), /mean temperature/);
});

// ------------------------------------------------------------------------------------------------- model file

const spec = (settings: Any, o: Any = {}): Any => ({ schema: 'amp-spec/0', id: 'c', title: 'c', params: { T0: { value: 20, unit: 'mK' } }, geometry: { dim: 2, features: [{ id: 'p', type: 'rect', settings: { size: ['10 mm', '10 mm'], center: ['5 mm', '5 mm'] } }] },
  materials: [{ id: 'm', override: { k: '1 W/(m*K)', rho: '1000 kg/m^3' }, select: ['dom:p'], ...o.material }],
  physics: [{ id: 'h', type: 'heat', select: ['dom:p'], settings: { T0: 'T0', ...settings }, bcs: o.bcs ?? [{ id: 'q', type: 'heat-source', select: ['dom:p'], settings: { Q: o.Q ?? '1 W/m^3' } }] }],
  mesh: { size: { hmax: '4 mm' } }, studies: [{ id: 's', type: 'time', physics: ['h'], settings: { start: '0 s', stop: '10 s', dt: '1 s', method: 'bdf2', ...o.study } }] });
const go = async (s: Any, o: Any = {}): Promise<Any> => { const r = studyReadiness(s, 's'); if (!r.ready) throw new Error(r.reasons.join('; ')); return runStudy(await prepareRun({ spec: s, studyId: 's', ...o })); };

test('model entries: cp as an expression in T, per domain, without a cp of the material', async () => {
  const s = await go(spec({ heatCapacity: [{ select: ['dom:p'], cp: '2[J/(kg*K)]*(T/1[K])^3' }], balance: true }));
  const T = (0.02 ** 4 + 4 * 10 / 2000) ** 0.25; assert.ok(Math.abs(s.scalars.T_max.value / T - 1) < 1e-10 && s.scalars.E_error.value < 1e-12, `${s.scalars.T_max.value} ${T}`);
  const fixed = await go(spec({ heatCapacity: [{ select: ['dom:p'], cp: '2 J/(kg*K)' }] })), plain = await go(spec({}, { material: { override: { k: '1 W/(m*K)', rho: '1000 kg/m^3', cp: '2 J/(kg*K)' } } }));
  assert.deepEqual(fixed.fields.at(-1).data, plain.fields.at(-1).data);
  const bad = (h: Any, re: RegExp) => assert.rejects(go(spec({ heatCapacity: h })), re);
  await bad([{ select: ['dom:p'], cp: '3*T' }], /dimension|J\/\(kg\*K\)/); await bad([{ select: ['dom:p'], cp: '2[J/(kg*K)]*x/1[m]' }], /'x'/);
  await bad([{ select: ['dom:p'], cp: '0 J/(kg*K)' }], /must be positive/); await bad([{ select: ['dom:p'], cp: '1 J/(kg*K)' }, { select: ['dom:p'], cp: '2 J/(kg*K)' }], /already has a heat capacity/);
  await assert.rejects(go(spec({})), /has no cp/);
});

test('model entries: heatCapacityOfT reads the table of the library; heat from 300 to 600 K against its integral', async () => {
  const lib = defaultLibrary(), cp = libraryCurve(lib as Any, 'silicon', 'cp')!['']!, tb = (lib.get('silicon') as Any).properties.cp.table; assert.equal(tb.interp ?? 'linear', 'linear');
  const x: number[] = tb.xs, y: number[] = tb.ys, at = (T: number) => { const i = Math.max(0, x.findIndex((v) => v >= T) - 1); return y[i]! + (y[i + 1]! - y[i]!) * (T - x[i]!) / (x[i + 1]! - x[i]!); };
  const [lo, hi] = [300, Math.min(600, x.at(-1)!)]; let I = 0; const kn = [lo, ...x.filter((v) => v > lo && v < hi), hi]; for (let i = 1; i < kn.length; i++) I += (kn[i]! - kn[i - 1]!) * (at(kn[i]!) + at(kn[i - 1]!)) / 2;
  const rho = lib.getProperty('silicon', 'rho', { T: 298.15 }).value as number, mat = { ref: 'materials/silicon', override: undefined, T: '298.15 K' }; delete (mat as Any).override;
  const s = spec({ T0: `${lo} K`, heatCapacityOfT: true }, { Q: { value: I * rho / 10, unit: 'W/m^3' } }); s.materials = [{ id: 'm', ...mat, select: ['dom:p'] }];
  const r = await go(s); console.log(`  ${cp.range} K; end ${r.scalars.T_max.value} K for ${hi} K`); assert.ok(Math.abs(r.scalars.T_max.value - hi) < 1e-7, String(r.scalars.T_max.value));
  const c = structuredClone(s); delete c.physics[0].settings.heatCapacityOfT; assert.ok(Math.abs((await go(c)).scalars.T_max.value - hi) > 1);
});
