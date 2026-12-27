// SPDX-License-Identifier: GPL-3.0-or-later
// Heat carried by a flow, exchange per volume (first-order reaction) and the inlet condition (DevLog-074, tests 1 to 3,
// 10, 12). References: Danckwerts reactor in closed form (eval/expected/TR-01.json, own generator in validation/a), and
// the exact solution of the deal.II step-7 problem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boxMesh, nCells, nNodes, NPC, rectTriMesh } from '../src/common/mesh.ts';
import { defaultRule, gatherX, physGrad, shapeTable } from '../src/common/lagrange.ts';
import { solveHeat, type HeatBc, type HeatProblem } from '../src/heat/index.ts';

type Any = any;
const fill = (m: Any, v: number) => new Float64Array(nCells(m)).fill(v), ones = (m: Any) => new Uint8Array(nCells(m)).fill(1);
const ref = (id: string): number => (JSON.parse(readFileSync(new URL('../../../eval/expected/TR-01.json', import.meta.url), 'utf8')) as Any).targets.find((t: Any) => t.metric_id === id).value;

/** Reactor of length 1 m: velocity 1e-3 m/s, reaction rate 1e-3 1/s, dispersion D; rho cp = 1, so k = D. */
const reactor = (m: Any, D: number, o: Partial<HeatProblem> = {}, u: Any = (_x: Any, out: Float64Array) => { out[0] = 1e-3; }): HeatProblem => ({ mesh: m, k: fill(m, D), rhoCp: fill(m, 1), flow: [{ mask: ones(m), u }], exchange: [{ mask: ones(m), h: 1e-3, T_ext: 0 }],
  bcs: [{ type: 'inlet', select: [m.dim === 3 ? 'bnd:box.xmin' : 'bnd:rect.left'], T: 1 }], balance: true, ...o });

for (const Pe of [1, 10, 100]) test(`dispersion reactor, Pe = ${Pe}: outlet and inlet`, async () => {
  const want = [ref(`danckwerts.C_L_over_C0_Pe${Pe}`), ref(`danckwerts.C_0_over_C0_Pe${Pe}`)], e: number[][] = [];
  for (const n of [20, 40, 80]) {
    const m = rectTriMesh({ x: [0, 1], y: [0, 1 / n], nx: n, ny: 1, order: 2 }), s = await solveHeat(reactor(m, 1e-3 / Pe));
    e.push([s.T[2 * n]! / want[0]! - 1, s.T[0]! / want[1]! - 1]);
    assert.ok(s.scalars.P_error!.value < 1e-9, `balance ${s.scalars.P_error!.value}`);
    assert.equal(/cells are too coarse/.test(s.notes!.join()), Pe / n / 4 > 1 / 1, s.notes!.join());
  }
  console.log(`  outlet ${e.map((v) => v[0]!.toExponential(1))}, inlet ${e.map((v) => v[1]!.toExponential(1))}`);
  assert.ok(Math.abs(e[2]![0]!) < 1e-3 && Math.abs(e[2]![1]!) < 1e-3, e.join(' | '));
});

test('plug flow without any conduction: exp(-1), stabilised; linear and quadratic triangles, hexahedra', async () => {
  for (const [name, m] of [['tri6', rectTriMesh({ x: [0, 1], y: [0, 0.05], nx: 40, ny: 2, order: 2 })], ['tri3', rectTriMesh({ x: [0, 1], y: [0, 0.05], nx: 200, ny: 2, order: 1 })], ['hex8', boxMesh({ x: [0, 1], y: [0, 0.05], z: [0, 0.05], nx: 200, ny: 1, nz: 1, cell: 'hex8' })], ['tet10', boxMesh({ x: [0, 1], y: [0, 0.05], z: [0, 0.05], nx: 20, ny: 1, nz: 1, cell: 'tet10' })]] as Array<[string, Any]>) {
    const s = await solveHeat(reactor(m, 0)); let out = 0, k = 0;
    for (let i = 0; i < nNodes(m); i++) if (Math.abs(m.nodes[m.dim * i] - 1) < 1e-12) { out += s.T[i]!; k++; }
    const e = out / k / Math.exp(-1) - 1; console.log(`  ${name}: ${e.toExponential(1)}`);
    assert.ok(Math.abs(e) < 1e-4 && s.scalars.P_error!.value < 1e-9, `${name} ${e} ${s.scalars.P_error!.value}`);
  }
});

test('stabilisation: a coarse mesh in front of a cold wall oscillates without it and not with it', async () => {
  // 1D, Pe = 200 on 10 cells, both ends held: exact 1 except a layer 0.005 thick at the end
  const m = rectTriMesh({ x: [0, 1], y: [0, 0.1], nx: 10, ny: 1, order: 1 }), T: Record<string, number[]> = {}, top: Record<string, number> = {}, notes: Record<string, string> = {};
  for (const st of [true, false]) {
    const s = await solveHeat({ ...reactor(m, 5e-6), exchange: [], flow: [{ mask: ones(m), u: (_x, o) => { o[0] = 1e-3; }, stabilize: st }], bcs: [{ type: 'temperature', select: ['bnd:rect.left'], T: 1 }, { type: 'temperature', select: ['bnd:rect.right'], T: 0 }] });
    top[String(st)] = s.scalars.T_max!.value; notes[String(st)] = s.notes!.join('\n');
    const w = Array.from({ length: 10 }, () => 0); for (let i = 0; i < nNodes(m); i++) { const j = Math.round(10 * m.nodes[2 * i]!); if (j < 10) w[j] = Math.max(w[j]!, Math.abs(s.T[i]! - 1)); } T[String(st)] = w;
  }
  console.log(`  by column: with ${T.true!.map((v) => v.toFixed(3))}, without ${T.false!.map((v) => v.toFixed(3))}`);
  // the stabilised result may still overshoot in the last cells in front of the layer, falling by about 2.6 per cell (triangles are not monotone there)
  assert.ok(Math.max(...T.true!.slice(0, 7)) < 0.02 && Math.max(...T.false!.slice(0, 7)) > 0.1, JSON.stringify(T));
  assert.ok(top.true! < 1.2 && top.false! > 1.5, JSON.stringify(top));
  assert.match(notes.true!, /^flow: 20 of 20 cells are too coarse .* rise above the highest or fall below the lowest given temperature$/);
  assert.match(notes.false!, /^warning: flow: 20 of 20 cells are too coarse .* stabilisation is switched off/); assert.doesNotMatch(notes.false!, /resolved by the mesh/);
});

// -lap u + u = f on [-1, 1]^2, u = sum exp(-|x - c|^2 / w^2), w = 1/8; du/dn given at x = -1, y = -1, u given at x = 1, y = 1
const W = 1 / 8, CC = [[-0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]], still = (f: (x: ArrayLike<number>) => number) => Object.assign(f, { time: false });
const g3 = (x: ArrayLike<number>, h: (r2: number, dx: number, dy: number, e: number) => number): number => CC.reduce((s, c) => { const dx = x[0]! - c[0]!, dy = x[1]! - c[1]!, r2 = dx * dx + dy * dy; return s + h(r2, dx, dy, Math.exp(-r2 / W ** 2)); }, 0);
const U = (x: ArrayLike<number>) => g3(x, (_r, _a, _b, e) => e), Ux = (x: ArrayLike<number>) => g3(x, (_r, a, _b, e) => -2 * a / W ** 2 * e), Uy = (x: ArrayLike<number>) => g3(x, (_r, _a, b, e) => -2 * b / W ** 2 * e);
const F = (x: ArrayLike<number>) => g3(x, (r2, _a, _b, e) => (4 / W ** 2 - 4 * r2 / W ** 4 + 1) * e);
function norms(m: Any, T: Float64Array): [number, number] {
  const t = m.cells.type, nn = NPC[t as 'tri6'], tab = shapeTable(t, defaultRule(t, 8)), X = new Float64Array(2 * nn), G = new Float64Array(2 * nn); let l2 = 0, h1 = 0;
  for (let c = 0; c < nCells(m); c++) { gatherX(m.nodes, 2, m.cells.conn, c, nn, X); for (let q = 0; q < tab.rule.n; q++) {
    const w = physGrad(tab, q, X, 2, G) * tab.rule.wts[q]!, x = [0, 0]; let v = 0, a = 0, b = 0;
    for (let i = 0; i < nn; i++) { const N = tab.N[q * nn + i]!, Ti = T[m.cells.conn[nn * c + i]]!; v += N * Ti; x[0]! += N * X[2 * i]!; x[1]! += N * X[2 * i + 1]!; a += G[2 * i]! * Ti; b += G[2 * i + 1]! * Ti; }
    l2 += w * (v - U(x)) ** 2; h1 += w * ((a - Ux(x)) ** 2 + (b - Uy(x)) ** 2); } }
  return [Math.sqrt(l2), Math.sqrt(h1)];
}
for (const order of [1, 2] as const) test(`reaction with mixed conditions, three Gaussians: order of elements of degree ${order}`, async () => {
  const e: Array<[number, number]> = [], ns = order === 1 ? [32, 64, 128] : [16, 32, 64];
  for (const n of ns) {
    const m = rectTriMesh({ x: [-1, 1], y: [-1, 1], nx: n, ny: n, order }), bcs: HeatBc[] = [{ type: 'temperature', select: ['bnd:rect.right', 'bnd:rect.top'], T: still(U) }, { type: 'heat-flux', select: ['bnd:rect.left'], q: still((x) => -Ux(x)) }, { type: 'heat-flux', select: ['bnd:rect.bottom'], q: still((x) => -Uy(x)) }];
    const s = await solveHeat({ mesh: m, k: fill(m, 1), exchange: [{ mask: ones(m), h: 1, T_ext: 0 }], sources: [{ mask: ones(m), Q: still(F) }], bcs, balance: true }); e.push(norms(m, s.T)); assert.ok(s.scalars.P_error!.value < 1e-9);
  }
  const r = [0, 1].map((k) => Math.log2(e[1]![k as 0]! / e[2]![k as 0]!));
  console.log(`  L2 ${e.map((v) => v[0].toExponential(3))} order ${r[0]!.toFixed(2)}; H1 ${e.map((v) => v[1].toExponential(3))} order ${r[1]!.toFixed(2)}`);
  assert.ok(order === 1 ? r[0]! >= 1.9 && r[1]! >= 0.9 : r[1]! >= 1.9 && r[0]! >= 2.8, r.join());
});

test('pipe with a parabolic velocity, sources and a flow with k(T): what goes in comes out', async () => {
  const m = rectTriMesh({ x: [0, 0.01], y: [0, 0.1], nx: 8, ny: 30, order: 2, axisym: true });
  const p: HeatProblem = { mesh: m, k: fill(m, 0.6), rhoCp: fill(m, 4.2e6), balance: true, flow: [{ mask: ones(m), u: (x, o) => { o[0] = 0; o[1] = 1e-3 * (1 - (x[0]! / 0.01) ** 2); } }], bcs: [{ type: 'inlet', select: ['bnd:rect.bottom'], T: 300 }, { type: 'heat-flux', select: ['bnd:rect.right'], q: 1000 }] };
  for (const o of [{}, { conductivity: { cell: new Int32Array(nCells(m)), laws: [{ k: [{ value: (T: number) => 0.6 + 0.002 * (T - 300), slope: () => 0.002, label: 'k' }] }] } }] as Any[]) {
    const s = await solveHeat({ ...p, ...o }), q = s.scalars;
    assert.ok(q.P_error!.value < 1e-9 && Math.abs(q.P_flux!.value - 1000 * 2 * Math.PI * 0.01 * 0.1) < 1e-9 && Math.abs(q.P_flow!.value + q.P_flux!.value) < 1e-8 * q.P_flux!.value, JSON.stringify(q));
  }
});

test('flow: missing inlet, inlet at the outlet, a velocity that creates mass, and missing heat capacity stop the run', async () => {
  const m = rectTriMesh({ x: [0, 1], y: [0, 0.2], nx: 20, ny: 4, order: 2 }), p = reactor(m, 1e-4);
  await assert.rejects(solveHeat({ ...p, bcs: [] }), /flow enters dom:rect through a boundary that has neither a temperature nor an inlet/);
  await assert.rejects(solveHeat({ ...p, bcs: [...p.bcs, { type: 'inlet', select: ['bnd:rect.right'], T: 1 }] }), /flow leaves through the inlet/);
  await assert.rejects(solveHeat({ ...p, flow: [{ mask: ones(m), u: (x, o) => { o[0] = 1e-3 * (1 + x[0]!); o[1] = 0; } }] }), /does not conserve mass/);
  const { rhoCp: _r, ...q } = p; await assert.rejects(solveHeat(q), /needs density and heat capacity/);
});

for (const [name, k0, k1, dt] of [['conduction resolved', 1, 0, false], ['flow dominates, stabilised', 1e-4, 0, false], ['k(T) and flow', 0.05, 0.1, false], ['k(T) and flow, linear elements in 3D', 0.05, 0.1, true]] as const) test(`flow oblique to the mesh, made-up smooth solution: ${name}`, async () => {
  // T = 2 + sin(2 x) cos(3 y) with a source that makes it exact; u = (0.8, 0.6), k = k0 + k1 T
  const e: number[] = [], k = (T: number) => k0 + k1 * T, u = [0.8, 0.6];
  for (const n of dt ? [6, 12] : [8, 16, 32]) {
    const m: Any = dt ? boxMesh({ x: [0, 1], y: [0, 1], z: [0, 0.2], nx: n, ny: n, nz: 2, cell: 'hex8' }) : rectTriMesh({ x: [0, 1], y: [0, 1], nx: n, ny: n, order: 2 });
    const ex = still((x) => 2 + Math.sin(2 * x[0]!) * Math.cos(3 * x[1]!));
    const Q = still((x) => { const s = Math.sin(2 * x[0]!), c = Math.cos(3 * x[1]!), a = 2 * Math.cos(2 * x[0]!) * c, b = -3 * s * Math.sin(3 * x[1]!); return u[0]! * a + u[1]! * b + 13 * s * c * k(ex(x)) - k1 * (a * a + b * b); });
    const law = k1 ? { conductivity: { cell: new Int32Array(nCells(m)), laws: [{ k: [{ value: k, slope: () => k1, label: 'k' }] }] } } : {};
    const sides = dt ? ['bnd:box.xmin', 'bnd:box.xmax', 'bnd:box.ymin', 'bnd:box.ymax'] : ['bnd:rect.left', 'bnd:rect.right', 'bnd:rect.top', 'bnd:rect.bottom'];
    const s = await solveHeat({ mesh: m, k: fill(m, k0), rhoCp: fill(m, 1), ...law, sources: [{ mask: ones(m), Q }], flow: [{ mask: ones(m), u: (_x, o) => { o[0] = u[0]!; o[1] = u[1]!; if (dt) o[2] = 0; } }], bcs: [{ type: 'temperature', select: sides, T: ex }] });
    let w = 0; for (let i = 0; i < nNodes(m); i++) w += (s.T[i]! - ex(m.nodes.subarray(m.dim * i, m.dim * (i + 1)))) ** 2; e.push(Math.sqrt(w / nNodes(m)));
  }
  const o = Math.log2(e.at(-2)! / e.at(-1)!); console.log(`  rms ${e.map((v) => v.toExponential(1))}, order ${o.toFixed(2)}`);
  assert.ok(o >= (dt ? 1.7 : 2.5), `${o}`);
});
