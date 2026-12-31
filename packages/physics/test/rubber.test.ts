// SPDX-License-Identifier: GPL-3.0-or-later
// Rubber at large deformation with contact (type hyperelastic) against closed forms. DevLog/lanes/2026-12-29-rubber-ring.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rectTriMesh, facetNodes, facetsOn, makeMesh } from '../src/common/mesh.ts';
import { FULL, isoEnergy, rubberStress } from '../src/rubber/law.ts';
import { polylineWall } from '../src/rubber/wall.ts';
import { Recorder, recording } from '../src/common/convergence.ts';
import { RubberSolver, type RubberLoad, type RubberProblem, type RubberStep } from '../src/rubber/solver.ts';

const C10 = 0.7e6, C01 = 0.2e6, G = 2 * (C10 + C01);
const close = (a: number, b: number, tol: number, what: string): void => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${what}: ${a} against ${b}, off by ${(Math.abs(a / b - 1)).toExponential(2)} (limit ${tol})`);
const all = (n: number): Int32Array => Int32Array.from({ length: n }, (_, i) => i);
const law = (n: number, K: number) => ({ c10: new Float64Array(n).fill(C10), c01: new Float64Array(n).fill(C01), K: new Float64Array(n).fill(K) });
const solve = (p: RubberProblem): RubberStep[] => [...new RubberSolver(p).run()];
/** Incompressible stress of a homogeneous state with principal stretches l; the one named `free` carries no stress. */
function principal(l: number[], free: number): number[] {
  const P = new Float64Array(9), H = new Float64Array(9), F = Float64Array.of(l[0]!, 0, 0, 0, l[1]!, 0, 0, 0, l[2]!);
  rubberStress(F, C10, C01, 0, P, H);
  const s = [0, 1, 2].map((i) => P[4 * i]! * l[i]!);
  return s.map((x) => x - s[free]!);
}

test('rubber law: uniaxial, equibiaxial, plane strain tension and simple shear against the closed forms', () => {
  for (const l of [0.6, 0.9, 1.3, 2.5]) {
    const q = 1 / Math.sqrt(l);
    close(principal([l, q, q], 1)[0]!, 2 * (l * l - 1 / l) * (C10 + C01 / l), 1e-12, `uniaxial ${l}`);
    close(principal([l, l, 1 / (l * l)], 2)[0]!, 2 * (l * l - l ** -4) * (C10 + C01 * l * l), 1e-12, `equibiaxial ${l}`);
    close(principal([l, 1 / l, 1], 1)[0]!, G * (l * l - 1 / (l * l)), 1e-12, `plane strain ${l}`);
  }
  for (const g of [0.1, 0.8, 2]) {
    const P = new Float64Array(9), F = Float64Array.of(1, g, 0, 0, 1, 0, 0, 0, 1);
    rubberStress(F, C10, C01, 0, P, new Float64Array(9));
    const s = (i: number, j: number): number => P[3 * i]! * F[3 * j]! + P[3 * i + 1]! * F[3 * j + 1]! + P[3 * i + 2]! * F[3 * j + 2]!;
    close(s(0, 1), G * g, 1e-12, `shear ${g}`);
    close(s(0, 0) - s(2, 2), 2 * C10 * g * g, 1e-12, `first normal stress ${g}`);
    close(s(1, 1) - s(2, 2), -2 * C01 * g * g, 1e-12, `second normal stress ${g}`);
  }
});

test('rubber law: stress is the derivative of the energy, tangent that of the stress', () => {
  const F = Float64Array.of(1.2, 0.3, -0.1, 0.15, 0.8, 0.2, 0.05, -0.12, 1.1), P = new Float64Array(9), H = new Float64Array(9), A = new Float64Array(81), p = 3e5;
  rubberStress(F, C10, C01, p, P, H, A, FULL);
  for (let k = 0; k < 9; k++) {
    const h = 1e-6, a = F.slice(), b = F.slice(), Pa = new Float64Array(9), Pb = new Float64Array(9), Ha = new Float64Array(9);
    a[k]! += h; b[k]! -= h;
    const Ja = rubberStress(a, C10, C01, p, Pa, Ha), Jb = rubberStress(b, C10, C01, p, Pb, Ha);
    const d = (isoEnergy(a, C10, C01) - isoEnergy(b, C10, C01) + p * (Ja - Jb)) / (2 * h);
    assert.ok(Math.abs(d - P[k]!) < 1e-7 * G, `P ${k}`);
    for (let m = 0; m < 9; m++) assert.ok(Math.abs((Pa[m]! - Pb[m]!) / (2 * h) - A[9 * m + k]!) < 1e-7 * G, `A ${m} ${k}`);
  }
});

const unit = (n: number, K: number, more: Partial<RubberProblem>): RubberProblem => { const mesh = rectTriMesh({ x: [0, 1], y: [0, 1], nx: n, ny: n, order: 2 }), nc = mesh.cells.conn.length / 6; return { mesh, cells: all(nc), law: law(nc, K), contacts: [], holds: [], loads: [], ...more }; };
const side = (m: RubberProblem['mesh'], s: string): Int32Array => facetNodes(m, facetsOn(m, [`bnd:rect.${s}`]));
const load = (moves: RubberLoad['moves'], holds: RubberLoad['holds']): RubberLoad => ({ moves, holds });

test('stretched sheet in plane strain: exact force, quadratic Newton', async () => {
  const p = unit(3, 1000 * G, {}), rec = new Recorder();
  p.holds = [{ id: 'l', nodes: side(p.mesh, 'left'), component: 0 }, { id: 'b', nodes: side(p.mesh, 'bottom'), component: 1 }, { id: 'r', nodes: side(p.mesh, 'right'), component: 0 }];
  p.loads = [load([], [0, 0, 0.5])];
  let s: RubberStep | undefined;
  await recording(rec, async () => { s = solve(p)[0]; return {}; }, () => false);
  const y = rec.curves()[0]!.y.filter((v) => v > 0);
  // near the solution the error is squared: some step gains more than three digits at once, and few are needed
  assert.ok(y.length < 20 && y.some((v, i) => i > 0 && v < 1e-3 * y[i - 1]!), `Newton: ${y.map((v) => v.toExponential(1)).join(' ')}`);
  // K finite: sideways stretch q from sigma_yy = 0 with the same law
  const l = 1.5; let q = 1 / l;
  const at = (y: number): number[] => { const P = new Float64Array(9), F = Float64Array.of(l, 0, 0, 0, y, 0, 0, 0, 1); rubberStress(F, C10, C01, 1000 * G * (l * y - 1), P, new Float64Array(9)); return [P[0]!, P[4]!]; };
  for (let k = 0; k < 50; k++) { const f = at(q)[1]!, d = (at(q + 1e-7)[1]! - f) / 1e-7; q -= f / d; }
  close(s!.reactions[2]!, at(q)[0]!, 1e-6, 'force');
  close(s!.reactions[0]!, -at(q)[0]!, 1e-6, 'force at the held side');
});

test('tangent: the change of the residual follows it, contact and friction included', () => {
  const p = unit(2, 100 * G, {});
  p.contacts = [{ id: 'floor', select: ['bnd:rect.bottom'], wall: polylineWall([[-1, 0.02], [2, -0.01]]), friction: 0.3 }];
  p.loads = [load([[0.01, 0]], [])];
  const s = new RubberSolver(p), n = p.mesh.nodes.length, u = Float64Array.from({ length: n }, (_, i) => 0.03 * Math.sin(3 * i)), inner = new Float64Array(5 * p.cells.length), zero = new Float64Array(n);
  // inner unknowns at their own balance, so that their elimination has no remainder
  const settle = (v: Float64Array): void => { const R = new Float64Array(n), d = new Float64Array(inner.length), no = new Float64Array(n); for (let k = 0; k < 12; k++) { assert.ok(s.cells.assemble(v, inner, R.fill(0), null)); s.cells.innerStep(no, d); for (let i = 0; i < d.length; i++) inner[i]! += d[i]!; } };
  const R = new Float64Array(n), K = new Float64Array(s.pat.nnz), dir = Float64Array.from({ length: n }, (_, i) => Math.cos(5 * i)), y = new Float64Array(n);
  settle(u); assert.ok(s.evaluate(u, inner, zero, p.loads[0]!, R, null, K));
  for (let i = 0; i < n; i++) for (let z = s.pat.rowptr[i]!; z < s.pat.rowptr[i + 1]!; z++) y[i]! += K[z]! * dir[s.pat.colidx[z]!]!;
  s.addSkew(dir, y);
  const h = 1e-7, Ra = new Float64Array(n), Rb = new Float64Array(n), ua = u.map((v, i) => v + h * dir[i]!), ub = u.map((v, i) => v - h * dir[i]!);
  settle(ua); s.evaluate(ua, inner, zero, p.loads[0]!, Ra, null); settle(ub); s.evaluate(ub, inner, zero, p.loads[0]!, Rb, null);
  let e = 0, m = 0;
  for (let i = 0; i < n; i++) { e = Math.max(e, Math.abs((Ra[i]! - Rb[i]!) / (2 * h) - y[i]!)); m = Math.max(m, Math.abs(y[i]!)); }
  assert.ok(e < 1e-6 * m, `tangent off by ${(e / m).toExponential(2)}`);
});

/** Quarter ring a < r < b, sides on the axes. */
function quarterRing(a: number, b: number, nr: number, nt: number): RubberProblem['mesh'] {
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: nr, ny: nt, order: 2 }), nodes = m.nodes.slice();
  for (let i = 0; i < nodes.length; i += 2) { const r = a + (b - a) * m.nodes[i]!, t = (Math.PI / 2) * m.nodes[i + 1]!; nodes[i] = r * Math.cos(t); nodes[i + 1] = r * Math.sin(t); }
  const { hash: _, ...rest } = m;
  return makeMesh({ ...rest, nodes });
}
test('thick-walled cylinder blown up: pressure against the closed form, no locking', () => {
  // plane strain, incompressible: r^2 = R^2 + c, p = G int_a^b (l^2 - l^-2) dr / r with l = r / R
  const a = 1, b = 2, ai = 1.5, c = ai * ai - a * a;
  let exact = 0; const N = 4000, ro = Math.sqrt(b * b + c);
  for (let k = 0; k < N; k++) { const r = ai + ((ro - ai) * (k + 0.5)) / N, R2 = r * r - c, l2 = (r * r) / R2; exact += (G * (l2 - 1 / l2) * (ro - ai)) / (N * r); }
  for (const K of [1e3, 1e5]) {
    const mesh = quarterRing(a, b, 4, 6), nc = mesh.cells.conn.length / 6, inside = side(mesh, 'left'), X = mesh.nodes;
    const p: RubberProblem = { mesh, cells: all(nc), law: law(nc, K * G), contacts: [], holds: [{ id: 'x', nodes: inside, component: 0 }, { id: 'y', nodes: inside, component: 1 }, { id: 'sy', nodes: side(mesh, 'bottom'), component: 1 }, { id: 'sx', nodes: side(mesh, 'top'), component: 0 }],
      loads: [1.25, 1.5].map((f) => load([], [Float64Array.from(inside, (v) => (f - 1) * X[2 * v]!), Float64Array.from(inside, (v) => (f - 1) * X[2 * v + 1]!), 0, 0])) };
    const solver = new RubberSolver(p), s = [...solver.run()].at(-1)!, R = new Float64Array(X.length);
    solver.cells.assemble(s.u, s.inner, R, null);
    // work of the nodal forces in the radial direction: pressure times the length of the quarter circle
    let w = 0;
    for (const v of inside) w += (R[2 * v]! * X[2 * v]! + R[2 * v + 1]! * X[2 * v + 1]!) / a;
    close(w / (ai * Math.PI / 2), exact, 4e-3, `pressure at K/G ${K}`);
  }
});

test('block between flat plates: constant contact pressure without friction', () => {
  for (const K of [100, 1e4]) {
    const p = unit(3, K * G, {});
    p.contacts = [{ id: 'low', select: ['bnd:rect.bottom'], wall: polylineWall([[-1, 0], [3, 0]]), friction: 0 }, { id: 'top', select: ['bnd:rect.top'], wall: polylineWall([[3, 1], [-1, 1]]), friction: 0 }];
    p.holds = [{ id: 'l', nodes: side(p.mesh, 'left'), component: 0 }];
    p.loads = [load([[0, 0], [0, -0.2]], [0])];
    const s = solve(p)[0]!, ps = s.contacts[1]!.pressure, lo = Math.min(...ps), hi = Math.max(...ps);
    assert.ok(hi / lo - 1 < 3e-5, `pressure varies by ${(hi / lo - 1).toExponential(1)}`);
    let x = 1.25; const y = 0.8;
    const at = (v: number): number[] => { const P = new Float64Array(9); rubberStress(Float64Array.of(v, 0, 0, 0, y, 0, 0, 0, 1), C10, C01, K * G * (v * y - 1), P, new Float64Array(9)); return [P[0]!, P[4]!]; };
    for (let k = 0; k < 50; k++) { const f = at(x)[0]!; x -= f / ((at(x + 1e-7)[0]! - f) / 1e-7); }
    close(hi, -at(x)[1]! / x, 2e-5, 'pressure'); close(s.contacts[1]!.force[1], -at(x)[1]!, 2e-5, 'force on the plate');
    close(s.contacts[1]!.width, x, 2e-5, 'width');
  }
});

test('pressed block pushed sideways: sticks below the limit of friction, slides at it', () => {
  const mu = 0.3, p = unit(4, 100 * G, {});
  p.contacts = [{ id: 'low', select: ['bnd:rect.bottom'], wall: polylineWall([[-3, 0], [5, 0]]), friction: mu }];
  const top = side(p.mesh, 'top');
  p.holds = [{ id: 'x', nodes: top, component: 0 }, { id: 'y', nodes: top, component: 1 }];
  p.loads = [[0, -0.05], [0.005, -0.05], [0.3, -0.05], [0.6, -0.05]].map(([x, y]) => load([[0, 0]], [x!, y!]));
  const s = solve(p), f = s.map((q) => q.contacts[0]!.force);
  assert.ok(Math.abs(f[1]![0]) < 0.9 * mu * Math.abs(f[1]![1]) && f[1]![0] > 0, 'sticks');
  assert.ok(s[3]!.contacts[0]!.state.every((q) => q !== 1), 'all slide');
  close(f[3]![0], mu * Math.abs(f[3]![1]), 1e-6, 'friction force when sliding');
  close(s[3]!.reactions[0]!, f[3]![0], 1e-6, 'balance along x');
});

test('a cell that is folded at a corner alone gives no stress', () => {
  const p = unit(1, 100 * G, {}), s = new RubberSolver(p), u = new Float64Array(p.mesh.nodes.length), inner = new Float64Array(5 * p.cells.length), X = p.mesh.nodes;
  // x -> x - 0.51 x^2: det F = 1 - 1.02 x is below 0 at x = 1 and above 0 at all inner points
  for (let v = 0; v < X.length / 2; v++) u[2 * v] = -0.51 * X[2 * v]! ** 2;
  assert.ok(s.cells.assemble(u, inner, new Float64Array(X.length), null), 'inner points are sound');
  assert.throws(() => s.cells.nodalStress(u, inner), /turned inside out/);
});
