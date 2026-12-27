// SPDX-License-Identifier: GPL-3.0-or-later
// Growing time steps, time to reach a level and the energy balance (DevLog-074, tests 8 to 11). References: eigenfunction
// series of the slab, exact polynomials and a smooth exact solution for the time formula.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nCells, nNodes, rectTriMesh } from '../src/common/mesh.ts';
import { heatProblemFromContext, solveHeat, type HeatProblem } from '../src/heat/index.ts';
import { prepareRun, runStudy } from '../src/index.ts';
import { bdf2, growingSteps, timeAtLevel } from '../src/heat/steps.ts';

type Any = any;
const fill = (m: Any, v: number) => new Float64Array(nCells(m)).fill(v), ones = (m: Any) => new Uint8Array(nCells(m)).fill(1);
const close = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} against ${b}`);

test('growing steps: ratio and largest step are kept, every output time is hit exactly', () => {
  const t = growingSteps(0, 10, 0.01, 1.3, 0.9, [0.5, 0.503, 4, 10]), d = t.slice(1).map((v, i) => v - t[i]!);
  for (const s of [0, 0.5, 0.503, 4, 10]) assert.ok(t.includes(s), String(s));
  d.forEach((v, i) => { assert.ok(v > 0 && v <= 0.9 * (1 + 1e-12)); if (i) assert.ok(v <= 1.3 * d[i - 1]! * (1 + 1e-9), `${i}`); });
  assert.ok(d[0]! <= 0.01 && Math.max(...d) > 0.7 && t.length < 60, String(t.length));
  assert.throws(() => growingSteps(0, 1, 0.1, 2.5, 1, []), /between 1 and 2/); assert.throws(() => growingSteps(0, 1, 0.1, 1.5, 0.05, []), /dtMax/); assert.throws(() => growingSteps(0, 1, 0.1, 1.5, 1, [3]), /outside the time study/);
});

test('time formula for unequal steps is exact for quadratic polynomials; level crossing on a parabola', () => {
  for (const w of [0.3, 1, 1.7, 2]) { const h = 0.4, [a, b, c] = bdf2(w), y = (t: number) => 3 - 2 * t + 5 * t * t, t = 1.1; close((a * y(t) - b * y(t - h) + c * y(t - h - h / w)) / h, -2 + 10 * t, 1e-12, `w ${w}`); }
  const ts = [0, 0.5, 1.2, 2, 3.5], q = ts.map((t) => 1 + t * t);
  close(timeAtLevel(ts, q, 1 + 1.5 ** 2)!, 1.5, 1e-12, 'rising'); close(timeAtLevel(ts, q.map((v) => -v), -5)!, 2, 1e-12, 'falling'); close(timeAtLevel(ts, q, 1 + 3 ** 2)!, 3, 1e-12, 'last interval');
  assert.equal(timeAtLevel(ts, q, 100), undefined);
});

// slab of thickness L, uniform source, insulated at x = 0, held at x = L
const L = 0.01, k = 20, C = 4e6, Q = 1e7, TA = 300, tau = L * L * C / k;
const slab = (n: number, o: Partial<HeatProblem> = {}): HeatProblem => { const m = rectTriMesh({ x: [0, L], y: [0, L / 10], nx: n, ny: 1, order: 2 }); return { mesh: m, k: fill(m, k), rhoCp: fill(m, C), Q: fill(m, Q), bcs: [{ type: 'temperature', select: ['bnd:rect.right'], T: TA }], ...o }; };
const series = (F: number, p: 3 | 4): number => { let s = 1; for (let i = 0; i < 400; i++) { const l = 2 * i + 1; s -= (p === 4 ? 96 / (l * Math.PI) ** 4 : (i % 2 ? -32 : 32) / (l * Math.PI) ** 3) * Math.exp(-((l * Math.PI / 2) ** 2) * F); } return s; };
const when = (f: number, p: 3 | 4): number => { let a = 0, b = 10; for (let i = 0; i < 200; i++) { const c = (a + b) / 2; if (series(c, p) < f) a = c; else b = c; } return a * tau; };

test('step response of a slab: 10, 50 and 90 % of the mean and of the warm side against the series, growing steps', async () => {
  const s = await solveHeat(slab(20, { balance: true, transient: { t0: 0, t1: 6 * tau, dt: tau / 4000, growth: 1.05, dtMax: tau / 100, T0: TA, save: [6 * tau], method: 'bdf2' },
    response: [{ id: 'mean', domains: ['dom:rect'], take: 'mean', fractions: [0.1, 0.5, 0.9], final: 'steady', levels: [TA + 0.5 * Q * L * L / 3 / k, 1000] }, { id: 'warm', boundaries: ['bnd:rect.left'], take: 'max', fractions: [0.1, 0.5, 0.9], final: 'steady' }] })), q = s.scalars;
  for (const [id, p, end] of [['mean', 4, 3], ['warm', 3, 2]] as const) {
    close(q[`final_${id}`]!.value, TA + Q * L * L / end / k, 1e-9, id);
    const e = [10, 50, 90].map((f) => q[`time_${id}_${f}`]!.value / when(f / 100, p) - 1); console.log(`  ${id}: ${e.map((v) => v.toExponential(1))}`);
    assert.ok(e.every((v) => Math.abs(v) < 1e-3), e.join());
    close(q[`rise_${id}`]!.value, q[`time_${id}_90`]!.value - q[`time_${id}_10`]!.value, 1e-12, 'rise');
  }
  close(q.time_mean_T1!.value, q.time_mean_50!.value, 1e-9, 'level in K'); assert.equal(q.time_mean_T2, undefined); assert.match(s.notes!.join(), /1000 K is not reached/);
  assert.ok(q.E_error!.value < 1e-9 && q.P_error!.value < 1e-9); console.log(`  ${s.detail.newton.length} steps, energy error ${q.E_error!.value.toExponential(1)}`);
});

test('response with final: last measures against the last value; loads in time refuse final: steady', async () => {
  const tr = { t0: 0, t1: tau / 2, dt: tau / 200, T0: TA, save: [tau / 2], method: 'bdf2' as const }, r = { id: 'm', domains: ['dom:rect'], take: 'mean' as const, fractions: [0.5] };
  const s = await solveHeat(slab(10, { transient: tr, response: [{ ...r, final: 'last' }] })), end = series(0.5, 4);
  close((s.scalars.final_m!.value - TA) / (Q * L * L / 3 / k), end, 1e-4, 'end'); assert.ok(Math.abs(s.scalars.time_m_50!.value / when(end / 2, 4) - 1) < 1e-3);
  const p = slab(4); await assert.rejects(solveHeat({ ...p, bcs: [{ type: 'temperature', select: ['bnd:rect.right'], T: (_x: Any, t: number) => TA + t }], transient: tr, response: [{ ...r, final: 'steady' }] }), /do not change in time/);
});

test('BDF2 with growing steps: order of the error in time', async () => {
  // T = TA + g(t) with g = sin(w t): uniform in space, driven by the source rho cp g'
  const w = 2, e: number[] = [], m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 1, ny: 1, order: 1 });
  for (const n of [1, 2, 4, 8]) {
    const f = (_x: Any, t: number) => w * Math.cos(w * t) + 5 * Math.sin(w * t);
    const s = await solveHeat({ mesh: m, k: fill(m, 1), rhoCp: fill(m, 1), exchange: [{ mask: ones(m), h: 5, T_ext: TA }], sources: [{ mask: ones(m), Q: f }], bcs: [], transient: { t0: 0, t1: 2, dt: 0.02 / n, growth: 1.5 ** (1 / n), dtMax: 0.1 / n, T0: TA, save: [2], method: 'bdf2' } });
    e.push(Math.abs(s.T[0]! - TA - Math.sin(4)));
  }
  const o = e.slice(1).map((v, i) => Math.log2(e[i]! / v)); console.log(`  errors ${e.map((v) => v.toExponential(1))}, order ${o.map((v) => v.toFixed(2))}`);
  assert.ok(o.at(-1)! >= 1.8, o.join());
});

test('energy balance over a run: bdf1, bdf2, Crank-Nicolson, growing steps; convection, flux, radiation, exchange, k(T), flow, pipe', async () => {
  const tr = { t0: 0, t1: 100, dt: 5, T0: 320, save: [100] };
  for (const axisym of [false, true]) {
    const m = rectTriMesh({ x: [0.002, 0.012], y: [0, 0.02], nx: 6, ny: 8, order: 2, axisym }), base: HeatProblem = { mesh: m, k: fill(m, 15), rhoCp: fill(m, 3e6), Q: fill(m, 2e6), balance: true, bcs: [{ type: 'temperature', select: ['bnd:rect.bottom'], T: 300 }, { type: 'heat-flux', select: ['bnd:rect.left'], q: (_x: Any, t: number) => 1e4 * (1 + t / 50) }, { type: 'convection', select: ['bnd:rect.top'], h: 500, T_ext: 290 }] };
    const rad = { bcs: [...base.bcs, { type: 'radiation' as const, select: ['bnd:rect.right'], emissivity: 0.8, T_amb: 280 }] }, ex = { exchange: [{ mask: ones(m), h: 3e4, T_ext: 295 }] };
    const kT = { conductivity: { cell: new Int32Array(nCells(m)), laws: [{ k: [{ value: (T: number) => 15 * (300 / T), slope: (T: number) => -15 * 300 / T ** 2, label: 'k' }] }] } };
    const flow = { flow: [{ mask: ones(m), u: (_x: Any, o: Float64Array) => { o[0] = 0; o[1] = 2e-4; } }], bcs: [{ type: 'inlet' as const, select: ['bnd:rect.bottom'], T: 300 }, ...rad.bcs.slice(1)] };
    const runs: Array<[string, Partial<HeatProblem>]> = [['steady', {}], ['steady all', { ...rad, ...ex, ...kT }], ['bdf1', { transient: { ...tr, method: 'bdf1' }, ...ex }], ['bdf2', { transient: { ...tr, method: 'bdf2' }, ...rad }], ['Crank-Nicolson', { transient: { ...tr, method: 'crank-nicolson' }, ...ex }],
      ['growing', { transient: { ...tr, dt: 0.5, growth: 1.4, dtMax: 5, method: 'bdf2' }, ...ex }], ['k(T)', { transient: { ...tr, method: 'bdf2' }, ...rad, ...kT }], ['flow', { transient: { ...tr, dt: 2, growth: 1.3, dtMax: 5, method: 'bdf2' }, ...flow, ...ex, ...kT }]];
    const worst: string[] = [];
    for (const [name, o] of runs) { const q = (await solveHeat({ ...base, ...o })).scalars; worst.push(`${name} ${Math.max(q.P_error!.value, q.E_error?.value ?? 0).toExponential(0)}`); assert.ok(q.P_error!.value < 1e-9 && (q.E_error?.value ?? 0) < 1e-9, `${name}: ${JSON.stringify(q)}`); }
    console.log(`  ${axisym ? 'axisymmetric' : 'plane'}: ${worst.join(', ')}`);
  }
});

test('power through a fixed temperature: slab with a source in closed form, and stored energy', async () => {
  const s = await solveHeat(slab(8, { balance: true }));
  close(s.scalars.P_fixed!.value, -Q * L * L / 10, 1e-9 , 'P_fixed'); assert.ok(Math.abs(s.scalars.P_fixed!.value / (Q * L * L / 10) + 1) < 1e-9);
  const free = await solveHeat(slab(4, { balance: true, bcs: [], transient: { t0: 0, t1: 10, dt: 1, T0: TA, method: 'bdf2' } }));   // insulated: T = TA + Q t / C
  assert.ok(Math.abs(free.scalars.E_stored!.value / (Q * L * L / 10 * 10) - 1) < 1e-9); close(free.scalars.T_max!.value, TA + Q * 10 / C, 1e-9, 'T');
});

test('Crank-Nicolson refuses k(T); dtMax without growth is refused', async () => {
  const p = slab(4), n = nNodes(p.mesh); assert.ok(n > 0);
  await assert.rejects(solveHeat({ ...p, conductivity: { cell: new Int32Array(nCells(p.mesh)), laws: [{ k: [{ value: () => 1, slope: () => 0, label: 'k' }] }] }, transient: { t0: 0, t1: 1, dt: 0.1, T0: TA, method: 'crank-nicolson' } }), /crank-nicolson is implemented for/);
  await assert.rejects(solveHeat({ ...p, transient: { t0: 0, t1: 1, dt: 0.1, dtMax: 1, T0: TA } }), /state growth as well/);
});

test('model entries: growing steps, response and scaling of the steps with the mesh level', async () => {
  const q = (value: number | number[], unit: string) => ({ value, unit });
  const spec: Any = { schema: 'amp-spec/0', id: 's', title: 't', geometry: { dim: 2, features: [{ id: 'a', type: 'rect', settings: { size: q([L, L / 4], 'm'), center: q([L / 2, L / 8], 'm') } }] },
    materials: [{ id: 'm', override: { k: q(k, 'W/(m*K)'), rho: q(4000, 'kg/m^3'), cp: q(1000, 'J/(kg*K)') }, select: ['dom:a'] }],
    physics: [{ id: 'ht', type: 'heat', select: ['dom:a'], settings: { T0: q(TA, 'K'), balance: true, response: [{ id: 'm', select: ['dom:a'], fractions: [0.5], final: 'steady', T: ['310 K'] }] }, bcs: [{ id: 's', type: 'heat-source', select: ['dom:a'], settings: { Q: q(Q, 'W/m^3') } }, { id: 'c', type: 'temperature', select: ['bnd:a.right'], settings: { T: q(TA, 'K') } }] }],
    mesh: { size: { hmax: q(L / 8, 'm') } }, studies: [{ id: 'tr', type: 'time', physics: ['ht'], settings: { start: '0 s', stop: '100 s', dt: '5 ms', growth: 1.2, dtMax: '0.4 s', method: 'bdf2', output: ['3 s', '100 s'] } }] };
  const run = async (o: Any = {}) => runStudy(await prepareRun({ spec, studyId: 'tr', physicsId: 'ht', ...o }), { studyId: 'tr' }) as Any;
  const a = await run(); assert.deepEqual(Array.from(a.steps.values), [3, 100]);
  assert.ok(Math.abs(a.scalars.time_m_50.value / when(0.5, 4) - 1) < 1e-3 && a.scalars.time_m_T1.value > 0 && a.scalars.E_error.value < 1e-9, JSON.stringify(a.scalars));
  for (const [f, why] of [[{ growth: 3 }, /growth/], [{ growth: 1.2, dtMax: '1 ms' }, /dtMax/]] as Array<[Any, RegExp]>) await assert.rejects(run({ spec: { ...spec, studies: [{ ...spec.studies[0], settings: { ...spec.studies[0].settings, ...f } }] } }), why);
  const p = heatProblemFromContext(await prepareRun({ spec, studyId: 'tr', physicsId: 'ht', dtFactor: 0.5 }) as Any).transient!;
  close(p.dt, 0.0025, 1e-12, 'dt'); close(p.growth!, Math.sqrt(1.2), 1e-12, 'growth'); close(p.dtMax!, 0.2, 1e-12, 'dtMax');
});

// a load that switches: heat capacity 1, so the rise is the integral of the load
const lump = (g: (t: number) => number, tr: Any, o: Any = {}): HeatProblem => { const m = rectTriMesh({ x: [0, 1], y: [0, 0.1], nx: 4, ny: 1, order: 2 }); return { mesh: m, k: fill(m, 1), rhoCp: fill(m, 1), sources: [{ mask: ones(m), Q: (_x: Any, t: number) => g(t) }], bcs: [], balance: true, transient: { t0: 0, t1: 1, dt: 1e-3, growth: 1.5, T0: 300, save: [1], method: 'bdf2', ...tr }, ...o }; };
const pulse = (t: number) => (t > 0.4 && t < 0.45 ? 1000 : 0), on = (t: number) => (t > 0.5 ? 100 : 0), warned = (s: Any) => (s.notes ?? []).some((n: string) => /^warning: growing time steps do not follow/.test(n));

test('growing steps and a load that switches: stop without dtMax, warning when dtMax is too large', async () => {
  for (const g of [pulse, on]) await assert.rejects(solveHeat(lump(g, {})), /depends on time\. Set dtMax, the longest step; it has to be shorter than the shortest change of the load/);
  for (const [what, o] of [['the given value', { sources: [], bcs: [{ type: 'temperature', select: ['bnd:rect.left'], T: (_x: Any, t: number) => 300 + on(t) }] }], ['the flux', { sources: [], bcs: [{ type: 'heat-flux', select: ['bnd:rect.left'], q: (_x: Any, t: number) => on(t) }] }], ['the outer value', { sources: [], bcs: [{ type: 'convection', select: ['bnd:rect.left'], h: 5, T_ext: (_x: Any, t: number) => 300 + on(t) }] }]] as Array<[string, Any]>) {
    await assert.rejects(solveHeat(lump(on, {}, o)), new RegExp(`${what} on bnd:rect\\.left, which depends on time`));
    assert.ok(warned(await solveHeat(lump(on, { dtMax: 0.3 }, o))), what); assert.ok(!warned(await solveHeat(lump(on, { dtMax: 0.005 }, o))), what);
  }
  const far = await solveHeat(lump(pulse, { dtMax: 0.3 })), near = await solveHeat(lump(on, { dtMax: 0.005 }));
  console.log(`  pulse, dtMax 0.3: ${(far.T[0]! - 300).toFixed(1)} K instead of 50; switch, dtMax 0.005: ${(near.T[0]! - 300).toFixed(2)} K`);
  assert.ok(warned(far) && Math.abs(far.T[0]! - 350) > 5); assert.ok(!warned(near) && Math.abs(near.T[0]! - 350) < 0.5);
  // output times are no way out: not elsewhere, not at the ends of the pulse
  for (const save of [[0.9, 1], [0.4, 0.45, 1]]) await assert.rejects(solveHeat(lump(pulse, { save })), /Set dtMax/);
  // the same load at a constant step, and a constant load with growing steps, are left alone
  assert.ok(!(await solveHeat(lump(on, { growth: undefined, dt: 0.01 }))).notes); assert.ok(!(await solveHeat({ ...lump(on, {}), sources: [], Q: new Float64Array(8).fill(1) })).notes);
});

test('growing steps: a small pulsed spot needs dtMax, opposite pulses inside one step warn, a small change of a large load does not', async () => {
  const m = rectTriMesh({ x: [0, 1], y: [0, 0.02], nx: 50, ny: 1, order: 2 }), base = (Q: Any, tr: Any): HeatProblem => ({ mesh: m, k: fill(m, 1), rhoCp: fill(m, 1), bcs: [], sources: [{ mask: ones(m), Q }], exchange: [{ mask: ones(m), h: 5, T_ext: 300 }], transient: { t0: 0, t1: 1, dt: 1e-3, T0: 300, save: [0.4, 0.5, 1], method: 'bdf2', growth: 1.5, ...tr } });
  const spot = (x: Any, t: number) => (Math.abs(x[0] - 0.53) < 0.012 && t > 0.4 && t < 0.45 ? 40000 : 0);
  await assert.rejects(solveHeat(base(spot, {})), /a volume source, which depends on time\. Set dtMax/);
  const two = (_x: Any, t: number) => (t > 0.8 && t < 0.82 ? 3000 : t > 0.9 && t < 0.92 ? -3000 : 0), lost = await solveHeat(base(two, { dtMax: 0.3, save: [1] }));
  assert.ok(Math.abs(lost.T[0]! - 300) < 1e-6 && warned(lost), `${lost.T[0]} ${lost.notes}`);
  const blips = await solveHeat({ ...base(0, { dtMax: 0.4, save: [1] }), exchange: [], bcs: [{ type: 'temperature', select: ['bnd:rect.left'], T: (x: Any, t: number) => 300 + two(x, t) }] }); assert.ok(warned(blips));
  assert.ok(!warned(await solveHeat(base((_x: Any, t: number) => (t > 0.5 ? 100.1 : 100), { dtMax: 0.1 }))));
  assert.ok(warned(await solveHeat(base((_x: Any, t: number) => 100 * (1 - Math.exp(-5 * t)), { dtMax: 0.2, save: [1] }))), 'first steps that grow too fast for a smooth load');
});

test('growing steps without dtMax and a response: note on the times', async () => {
  const r = { response: [{ id: 'm', domains: ['dom:rect'], take: 'mean', levels: [300.5] }], sources: [], Q: new Float64Array(8).fill(1) };
  assert.match((await solveHeat(lump(on, {}, r))).notes!.join(), /without dtMax: the longest step is .* late or early/); assert.equal((await solveHeat(lump(on, { dtMax: 0.01 }, r))).notes, undefined);
});

test('balance of a body without any power: the error is 0 with a note, not 1', async () => {
  const p = lump(on, { growth: undefined, dt: 0.1 }, { sources: [], bcs: [{ type: 'temperature', select: ['bnd:rect.left'], T: 300 }, { type: 'convection', select: ['bnd:rect.right'], h: 7, T_ext: 300 }] }), { transient: _t, ...steady } = p, k = (T: number) => T / 300;
  const kT = { conductivity: { cell: new Int32Array(8), laws: [{ k: [{ value: k, slope: () => 1 / 300, label: 'k' }] }] } };
  for (const q of [p, steady, { ...steady, ...kT }]) { const s = await solveHeat(q); assert.ok(s.scalars.P_error!.value === 0 && (s.scalars.E_error?.value ?? 0) === 0 && /round-off/.test(s.notes!.join()), JSON.stringify(s.scalars)); }
  const small = await solveHeat({ ...steady, bcs: [steady.bcs[0]!, { type: 'convection', select: ['bnd:rect.right'], h: 7, T_ext: 300 + 1e-6 }] });
  assert.ok(Math.abs(small.scalars.P_convection!.value / 8.75e-8 - 1) < 1e-4 && small.scalars.P_error!.value > 0 && small.scalars.P_error!.value < 1e-4 && !small.notes, JSON.stringify(small.scalars));
});
