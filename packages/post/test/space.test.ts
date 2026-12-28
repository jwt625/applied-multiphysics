// SPDX-License-Identifier: GPL-3.0-or-later
// Chained datasets (src/space.ts, mapped.ts, plane.ts; DevLog-087) against closed forms: copies with a phase, revolved
// bodies, mirrored halves, and lines, planes and integrals on them. Fields are polynomials of the element's order, so the
// expected values are exact, except where a wave or a slanted ellipse is approximated (stated at the test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, nNodes, rectTriMesh } from '@amp/physics/common/mesh';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { attachMesh, bodySurface, MAX_BODY, buildSpace, evalAverage, evalIntegral, evalMax, evalMeasure, evalPoint, flatBody, lineIn, locateIn, planeIn, type Space, type SpaceOp } from '../src/index.ts';

type P = ArrayLike<number>;
const sol = (m: Mesh, fields: FieldData[], scalars: Record<string, { value: number; unit: string }> = {}): Solution => attachMesh({ meshHash: m.hash, fields, scalars, run: { engine: 'test', specHash: '0'.repeat(64), meshHash: m.hash, startedAt: '2026-12-27T00:00:00.000-08:00', platform: { runtime: 'node' }, fidelity: 'rigorous' } } as unknown as Solution, m);
const field = (m: Mesh, name: string, f: (p: P) => number | number[], unit = 'K'): FieldData => {
  const n = nNodes(m), d = m.dim, v = Array.from({ length: n }, (_, i) => [f(m.nodes.subarray(d * i, d * i + d))].flat());
  return { name, unit, space: /6$|10$/.test(m.cells.type) ? 'H1P2' : 'H1P1', components: v[0]!.length, data: Float64Array.from(v.flat()) } as FieldData;
};
const near = (a: number, b: number, tol: number, what = '') => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} against ${b}`);
/** Expression at points of a body against a function of the place. */
function same(s: Solution, sp: Space, pts: number[][], expr: string, f: (p: number[]) => number, tol = 1e-11): void {
  const ps = locateIn(sp, pts.flat()), r = evalPoint(s, expr, ps);
  pts.forEach((p, i) => { assert.ok(ps.cell[i]! >= 0, `point ${p} lies outside`); near(r.values[i]!, f(p), tol, `${expr} at ${p.map((x) => x.toFixed(3))}`); });
}
const all = { kind: 'space' as const };
const rz = (nx = 5, ny = 7): Mesh => ({ ...rectTriMesh({ x: [0, 1], y: [0, 2], nx, ny, order: 2 }), axisym: true }) as Mesh;
const TURN: SpaceOp = { type: 'revolve', sweep: 2 * Math.PI, layers: 48 };

test('a plane wave through 5 cells along a cut line: continuous, right phase, the sum over the copies keeps the phases', () => {
  const kx = 2.1, ky = 0.8, m = rectTriMesh({ x: [-0.5, 0.5], y: [0, 1], nx: 24, ny: 24, order: 2 }), w = (p: P) => kx * p[0]! + ky * p[1]!;
  // u = exp(-j k.x): the convention of the solvers
  const s = sol(m, [field(m, 'Ez_re', (p) => Math.cos(w(p)), 'V/m'), field(m, 'Ez_im', (p) => -Math.sin(w(p)), 'V/m')]);
  const sp = buildSpace(m, [{ type: 'array', copies: [5], offsets: [[1, 0]], phase: [kx, 0] }]);
  const l = lineIn(sp, [-2.5, 0.31], [2.5, 0.31], { mode: 'crossing' }), re = evalPoint(s, 'Ez_re', l).values, im = evalPoint(s, 'Ez_im', l).values, X = l.points.map!.X;
  near(l.covered, 5, 1e-12);
  let worst = 0, jump = 0;
  for (let i = 0; i < re.length; i++) { const q = kx * X[2 * i]! + ky * 0.31; worst = Math.max(worst, Math.hypot(re[i]! - Math.cos(q), im[i]! + Math.sin(q))); }
  for (let i = 3; i < re.length; i += 3) jump = Math.max(jump, Math.hypot(re[i]! - re[i - 1]!, im[i]! - im[i - 1]!));
  // the elements interpolate the wave: the copies add nothing to the error of the solved cell
  let own = 0;
  for (let i = 0; i < re.length; i++) if (Math.abs(X[2 * i]!) <= 0.5) { const q = kx * X[2 * i]! + ky * 0.31; own = Math.max(own, Math.hypot(re[i]! - Math.cos(q), im[i]! + Math.sin(q))); }
  assert.ok(own < 2e-5 && worst < own * (1 + 1e-9), `largest error ${worst}, in the solved cell ${own}`); assert.ok(jump < 1e-12, `largest jump ${jump}`);
  // the opposite sign of the phase is not continuous
  const bad = buildSpace(m, [{ type: 'array', copies: [5], offsets: [[1, 0]], phase: [-kx, 0] }]), v = evalPoint(s, 'Ez_re', lineIn(bad, [-2.5, 0.31], [2.5, 0.31], { mode: 'crossing' })).values;
  assert.ok(Array.from({ length: v.length / 3 - 1 }, (_, i) => Math.abs(v[3 * i + 3]! - v[3 * i + 2]!)).some((x) => x > 0.5));
  // integral over the five cells: closed form of the wave; magnitude squared: 5 times one cell; a coordinate counts the place of each copy
  const reg = { ...all, space: sp }, I = (a: number, b: number, k: number) => [(Math.sin(k * b) - Math.sin(k * a)) / k, (Math.cos(k * b) - Math.cos(k * a)) / k], [cx, sx] = I(-2.5, 2.5, kx) as [number, number], [cy, sy] = I(0, 1, ky) as [number, number];
  near(evalIntegral(s, 'Ez_re', reg).value, cx * cy - sx * sy, 1e-6); near(evalIntegral(s, 'Ez_im', reg).value, sx * cy + cx * sy, 1e-6);
  near(evalIntegral(s, 'Ez_re^2 + Ez_im^2', reg).value, 5 * evalIntegral(s, 'Ez_re^2 + Ez_im^2', { kind: 'domain' }).value, 1e-12);
  near(evalIntegral(s, 'x^2', reg).value, (2 * 2.5 ** 3) / 3, 1e-12); near(evalMeasure(m, reg).value, 5, 1e-12);
  near(evalMax(s, 'sqrt(Ez_re^2 + Ez_im^2)', reg).value, 1, 1e-12);
  // half-way between: one number for a point on a border, none outside
  const e = locateIn(sp, [0.5, 0.5, 2.51, 0.5]); assert.ok(e.cell[0]! >= 0 && e.cell[1]! < 0); near(evalPoint(s, 'Ez_re', e).values[0]!, Math.cos(kx * 0.5 + ky * 0.5), 1e-5);
  // a real field that belongs to a complex one is not repeated as if it were real
  const alone = sol(m, [field(m, 'u', (p) => Math.cos(w(p)))]);
  assert.throws(() => evalIntegral(alone, 'u', reg), /no stored imaginary part/);
});

test('revolved body: values, vectors and derivatives in x, y, z; the order m = 1 of a uniform field', () => {
  const m = rz(), s = sol(m, [field(m, 'T', (p) => 1 + p[0]! ** 2 + p[1]!), field(m, 'u', (p) => [2 * p[0]!, 3 * p[1]!], 'm'), field(m, 'E_rphiz', () => [1, -1, 0], 'V/m')], { m_0: { value: 0, unit: '1' } });
  const sp = buildSpace(m, [TURN]), pts = [[0.3, 0.4, 0.7], [-0.6, 0.1, 1.9], [0.05, -0.9, 0.2], [0, 0, 1.1], [-0.2, -0.7, 2]];
  same(s, sp, pts, 'T', ([x, y, z]) => 1 + x! * x! + y! * y! + z!);
  same(s, sp, pts, 'u.x', (p) => 2 * p[0]!); same(s, sp, pts, 'u.y', (p) => 2 * p[1]!); same(s, sp, pts, 'u.z', (p) => 3 * p[2]!); same(s, sp, pts, 'u.r', (p) => 2 * Math.hypot(p[0]!, p[1]!));
  same(s, sp, pts, 'd(T, x)', (p) => 2 * p[0]!, 1e-9); same(s, sp, pts, 'd(T, z)', () => 1, 1e-9);
  same(s, sp, pts, 'd(u.x, x) + d(u.y, y) + d(u.z, z)', () => 7, 1e-9); same(s, sp, pts, 'd(u.x, y) - d(u.y, x)', () => 0, 1e-9);
  // E = x-direction, 1 V/m everywhere: E_r = cos(phi), E_phi = -sin(phi)
  const one = sol(m, [field(m, 'E_rphiz', () => [1, -1, 0], 'V/m'), field(m, 'T', () => 1)], { m_0: { value: 1, unit: '1' } });
  same(one, sp, pts, 'E_rphiz.x', () => 1); same(one, sp, pts, 'E_rphiz.y', () => 0); same(one, sp, pts, 'd(E_rphiz.x, x) + d(E_rphiz.x, y) + d(E_rphiz.y, x)', () => 0, 1e-9);
  assert.throws(() => same(one, sp, pts, 'T', () => 1), /azimuthal order 1/);
});

test('integrals of a revolved body: equal to the axisymmetric ones, 2 pi r counted once; part of a turn', () => {
  const m = rz(), s = sol(m, [field(m, 'T', (p) => 1 + p[0]! ** 2 + p[1]!)]), sp = buildSpace(m, [TURN]), body = { ...all, space: sp };
  const flat = evalIntegral(s, 'T', { kind: 'domain' }), full = evalIntegral(s, 'T', body);
  near(full.value, flat.value, 1e-13); assert.equal(full.unit, flat.unit); near(full.value, Math.PI * (2 + 1 + 2), 1e-12);
  near(evalMeasure(m, body).value, 2 * Math.PI, 1e-12);
  // fields that change around the axis: x^2 over a cylinder of radius 1 and height 2 is pi / 2
  near(evalIntegral(s, 'x^2', body).value, Math.PI / 2, 1e-12); near(evalIntegral(s, 'x*T', body).value, 0, 1e-12);
  const part = { ...all, space: buildSpace(m, [{ type: 'revolve', start: 0, sweep: Math.PI / 2, layers: 12 }]) };
  near(evalIntegral(s, 'T', part).value, flat.value / 4, 1e-13); near(evalIntegral(s, 'x', part).value, 2 / 3, 1e-12); near(evalAverage(s, 'T', part).value, 2.5, 1e-12);
  near(evalMax(s, 'x', body).value, 1, 1e-12);
});

test('cut planes through a revolved body: along the axis, across it, beside it and slanted', () => {
  const m = rz(), s = sol(m, [field(m, 'T', (p) => 1 + p[0]! ** 2 + p[1]!)]), sp = buildSpace(m, [TURN]), f = (x: number, y: number, z: number) => 1 + x * x + y * y + z;
  const check = (n: number[], c: number[], tol = 1e-10) => { const p = planeIn(sp, c, n), v = evalPoint(s, 'T', p.points), X = p.points.map.X; assert.ok(p.points.n > 100); for (let i = 0; i < p.points.n; i++) near(v.values[i]!, f(X[3 * i]!, X[3 * i + 1]!, X[3 * i + 2]!), tol, `plane ${n}`); return p; };
  const I = (p: ReturnType<typeof planeIn>, e = 'T') => evalIntegral(s, e, p).value;
  // y = 0: a rectangle of 2 x 2; coordinates of the picture are x and z
  const mid = check([0, 1, 0], [0, 0, 0]); near(I(mid), 4 * (1 + 1 / 3 + 1), 1e-12); assert.deepEqual([mid.u, mid.v], [[1, 0, 0], [0, 0, 1]]);
  // z = 0.7: a disc, exact over the angle
  const disc = check([0, 0, 1], [0, 0, 0.7]); near(I(disc), Math.PI * 1.7 + Math.PI / 2, 1e-12); near(I(disc, 'x^2'), Math.PI / 4, 1e-12);
  // the flat end of the body
  near(I(planeIn(sp, [0, 0, 2], [0, 0, 1])), Math.PI * 3 + Math.PI / 2, 1e-12); near(I(planeIn(sp, [0, 0, 0], [0, 0, 1])), Math.PI + Math.PI / 2, 1e-12);
  // x = 0.6: half width 0.8
  near(I(check([1, 0, 0], [0.6, 0, 0])), 2 * (1.6 * (1 + 0.36 + 1) + (2 * 0.8 ** 3) / 3), 1e-5);
  // slanted by 30 degrees: an ellipse of area pi / cos(30 deg); flat triangles, so 1e-5 only
  const t = Math.PI / 6, sl = check([Math.sin(t), 0, Math.cos(t)], [0, 0, 1]); near(evalMeasure(m, sl).value, Math.PI / Math.cos(t), 2e-5); near(I(sl), (Math.PI * 2 + Math.PI / 2) / Math.cos(t), 3e-5);
});

test('a line through a revolved body: length inside and integral exact, also past the axis', () => {
  const m = rz(), s = sol(m, [field(m, 'T', (p) => 1 + p[0]! ** 2 + p[1]!)]), sp = buildSpace(m, [TURN]);
  // beside the axis at distance 0.6, rising: chord half length 0.8 in x
  const l = lineIn(sp, [-2, 0.6, 0.5], [2, 0.6, 1.5], { mode: 'crossing' }), k = Math.hypot(1, 0.25);
  near(l.covered, 1.6 * k, 1e-10); near(evalIntegral(s, 'T', l).value, k * (1.6 * (1 + 0.36 + 1) + (2 * 0.8 ** 3) / 3), 1e-10);
  const v = evalPoint(s, 'T', l).values, X = l.points.map!.X; for (let i = 0; i < v.length; i++) near(v[i]!, 1 + X[3 * i]! ** 2 + X[3 * i + 1]! ** 2 + X[3 * i + 2]!, 1e-9);
  const ax = lineIn(sp, [-1, 0, 1], [1, 0, 1], { mode: 'crossing' }); near(ax.covered, 2, 1e-12); near(evalIntegral(s, 'T', ax).value, 4 + 2 / 3, 1e-12);
  const up = lineIn(sp, [0, 0, 0], [0, 0, 2], { mode: 'crossing' }); near(up.covered, 2, 1e-12); near(evalIntegral(s, 'T', up).value, 4, 1e-12);
});

test('mirrored half equal to the full model: scalars, displacement, stresses, odd fields, E and H at a conductor', () => {
  const half = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 4, ny: 5, order: 2 }), full = rectTriMesh({ x: [-1, 1], y: [0, 1], nx: 7, ny: 4, order: 2 });
  const F = (m: Mesh) => sol(m, [field(m, 'T', (p) => 2 + p[0]! ** 2 - p[1]!), field(m, 'u', (p) => [p[0]! * p[1]!, p[0]! ** 2], 'm'), field(m, 'sxx', (p) => p[0]! ** 2, 'Pa'), field(m, 'syy', (p) => p[1]!, 'Pa'), field(m, 'sxy', (p) => 3 * p[0]!, 'Pa'),
    // at a conductor in x = 0: E_z = x y, and from its curl H = (-x, y)
    field(m, 'Ez_re', (p) => p[0]! * p[1]!, 'V/m'), field(m, 'H_re', (p) => [-p[0]!, p[1]!], 'A/m')].map((f) => ({ ...f, physics: /^E|^H/.test(f.name) ? 'w' : 'a' })));
  const a = F(half), b = F(full), sp = buildSpace(half, [{ type: 'mirror', planes: [{ normal: [1, 0] }], parity: { w: [-1] } }]), none = buildSpace(full, []);
  const pts = [[-0.7, 0.2], [-0.05, 0.9], [0.4, 0.4], [-0.33, 0.66]];
  for (const e of ['T', 'u.x', 'u.y', 'u.norm', 'sxx', 'syy', 'sxy', 'Ez_re', 'H_re.x', 'H_re.y', 'd(T, x)', 'd(u.x, x)', 'd(u.y, x)', 'd(Ez_re, y)', 'd(sxy, x)']) {
    const want = evalPoint(b, e, locateIn(none, pts.flat())).values; same(a, sp, pts, e, (p) => want[pts.indexOf(p)]!, 1e-10);
  }
  for (const e of ['T', 'Ez_re', 'u.x*u.x', 'x']) near(evalIntegral(a, e, { ...all, space: sp }).value, evalIntegral(b, e, { kind: 'domain' }).value, 1e-12, e);
  // the sign of one component as stated in the model
  const c = buildSpace(half, [{ type: 'mirror', planes: [{ normal: [1, 0] }], parity: { 'a.u.x': [1] } }]);
  near(evalPoint(a, 'u.x', locateIn(c, [-0.5, 0.5])).values[0]!, 0.25, 1e-12); near(evalPoint(a, 'u.y', locateIn(c, [-0.5, 0.5])).values[0]!, 0.25, 1e-12);
  const pic = flatBody(sp); near(pic.uv.reduce((x, y) => Math.min(x, y), 0), -1, 1e-12); assert.equal(pic.domain.length, 2 * 4 * half.cells.domain.length);
});

test('mirror in slanted planes of a 3D body: vectors and stresses turn as a whole', () => {
  const m = boxMesh({ x: [0, 1], y: [0, 1], z: [0, 1], nx: 2, ny: 2, nz: 2, cell: 'tet4' }), n = [-0.6, 0, -0.8], G = [[1, 2, -1], [0, 3, 1], [2, -2, 1]];
  const S = [['xx', 0, 0], ['yy', 1, 1], ['zz', 2, 2], ['xy', 0, 1], ['yz', 1, 2], ['xz', 0, 2]] as const, lin = (p: P, i: number) => 1 + i + G[i]![0]! * p[0]! + G[i]![1]! * p[1]! + G[i]![2]! * p[2]!, sg = (p: P, i: number, j: number) => (i + 1) * (j + 1) + p[0]! * (i + j) + p[2]!;
  const s = sol(m, [field(m, 'u', (p) => [0, 1, 2].map((i) => lin(p, i)), 'm'), field(m, 'H', (p) => [0, 1, 2].map((i) => lin(p, i)), 'A/m'), ...S.map(([c, i, j]) => field(m, `s${c}`, (p) => sg(p, i, j), 'Pa'))]);
  const sp = buildSpace(m, [{ type: 'mirror', planes: [{ normal: n }] }]), R = (i: number, j: number) => (i === j ? 1 : 0) - 2 * n[i]! * n[j]!, ref = (p: number[]) => [0, 1, 2].map((i) => R(i, 0) * p[0]! + R(i, 1) * p[1]! + R(i, 2) * p[2]!);
  const pts = [[0.2, 0.3, 0.4], [0.9, 0.5, 0.6]].map(ref);
  (['x', 'y', 'z'] as const).forEach((c, i) => { const v = (p: number[]) => [0, 1, 2].reduce((q, j) => q + R(i, j) * lin(ref(p), j), 0); same(s, sp, pts, `u.${c}`, v); same(s, sp, pts, `H.${c}`, (p) => -v(p)); });
  for (const [c, i, j] of S) same(s, sp, pts, `s${c}`, (p) => { let q = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) q += R(i, a) * R(j, b) * sg(ref(p), Math.min(a, b), Math.max(a, b)); return q; });
  assert.throws(() => buildSpace(m, [{ type: 'mirror', planes: [{ point: [0.5, 0, 0], normal: [1, 0, 0] }] }]), /cuts through the body/);
});

test('chains: a cut plane and a line through copies of a 3D cell; copies of a revolved body; a revolved stack', () => {
  const m = boxMesh({ x: [0, 1], y: [0, 1], z: [0, 1], nx: 3, ny: 2, nz: 2, cell: 'tet10' }), s = sol(m, [field(m, 'T', (p) => 1 + p[0]! * (1 - p[0]!) + p[1]! ** 2)]);
  const sp = buildSpace(m, [{ type: 'array', copies: [4], offsets: [[1, 0, 0]], phase: 'off' }]), p = planeIn(sp, [0, 0, 0.35], [0, 0, 1]);
  near(evalIntegral(s, 'T', p).value, 4 * (1 + 1 / 6 + 1 / 3), 1e-12); near(evalMeasure(m, p).value, 4, 1e-12);
  const v = evalPoint(s, 'T', p.points).values, X = p.points.map.X; for (let i = 0; i < v.length; i++) { const x = X[3 * i]! - Math.floor(X[3 * i]! + 1e-12); near(v[i]!, 1 + x * (1 - x) + X[3 * i + 1]! ** 2, 1e-12); }
  // a plane on the border of two copies, and on the outer side, is there once
  for (const x of [1, 3, -1]) near(evalMeasure(m, planeIn(sp, [x, 0, 0], [1, 0, 0])).value, 1, 1e-12, `x = ${x}`);
  // a line along the border of two copies counts once
  near(lineIn(sp, [1, 0.2, 0], [1, 0.2, 1], { mode: 'crossing' }).covered, 1, 1e-12);
  const q = rz(3, 4), t = sol(q, [field(q, 'T', (a) => 1 + a[0]! ** 2)]), row = buildSpace(q, [TURN, { type: 'array', copies: [3], offsets: [[2.5, 0, 0]], phase: 'off' }]), stack = buildSpace(q, [{ type: 'array', copies: [2], offsets: [[0, 2]], phase: 'off' }, TURN]);
  near(evalIntegral(t, 'T', { ...all, space: row }).value, 3 * 3 * Math.PI, 1e-12); near(evalIntegral(t, 'T', { ...all, space: stack }).value, 2 * 3 * Math.PI, 1e-12);
  near(evalMeasure(q, planeIn(row, [0, 0, 1], [0, 0, 1])).value, 3 * Math.PI, 1e-12); near(lineIn(row, [-4, 0, 1], [4, 0, 1], { mode: 'crossing' }).covered, 6, 1e-12); near(lineIn(stack, [0.5, 0, -1], [0.5, 0, 9], { mode: 'crossing' }).covered, 4, 1e-12);
  // a half turn mirrored is the full body
  near(evalIntegral(t, 'x^2', { ...all, space: buildSpace(q, [{ type: 'revolve', start: 0, sweep: Math.PI, layers: 24 }, { type: 'mirror', planes: [{ normal: [0, 1, 0] }] }]) }).value, Math.PI / 2, 1e-12);
});

test('surface of a body: closed, turned outward, encloses the volume; the faces between two halves are left out', () => {
  // divergence theorem: a third of the sum of x . n dA is the volume; the sum of n dA is zero for a closed surface
  const flux = (sp: Space, o: Parameters<typeof bodySurface>[1] = {}) => {
    const b = bodySurface(sp, o), X = b.points.map.X, sum = [0, 0, 0]; let v = 0, area = 0;
    for (let j = 0; j < X.length; j += 9) {
      const [a, p, q] = [0, 3, 6].map((k) => [X[j + k]!, X[j + k + 1]!, X[j + k + 2]!]) as [number[], number[], number[]], e = p.map((x, i) => x - a[i]!), f = q.map((x, i) => x - a[i]!);
      const n = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!].map((x) => x / 2);
      n.forEach((x, i) => { v += (x * a[i]!) / 3; sum[i]! += x; }); area += Math.hypot(...n);
      assert.ok(n[0]! * b.normal[j]! + n[1]! * b.normal[j + 1]! + n[2]! * b.normal[j + 2]! > 0);
    }
    assert.ok(Math.hypot(...sum) < 1e-12 * area);
    return { v, area, b };
  };
  const box = boxMesh({ x: [0, 1], y: [0, 2], z: [0, 3], nx: 2, ny: 2, nz: 2, cell: 'tet10' }), half = flux(buildSpace(box, [{ type: 'mirror', planes: [{ normal: [1, 0, 0] }] }]));
  near(half.v, 12, 1e-12); near(half.area, 2 * (4 + 6 + 6), 1e-12);
  // the 12 edges of the box only: nothing is drawn where the halves meet
  const X = half.b.points.map.X, len = (e: Int32Array) => { let l = 0; for (let i = 0; i < e.length; i += 2) l += Math.hypot(...[0, 1, 2].map((q) => X[3 * e[i]! + q]! - X[3 * e[i + 1]! + q]!)); return l; };
  near(len(half.b.edges), 4 * (2 + 2 + 3), 1e-12);
  // the revolved cylinder is a prism with 96 sides
  const pris = (TWO: number) => 0.5 * 96 * Math.sin((2 * Math.PI) / 96) * TWO, cyl = buildSpace(rz(), [TURN]);
  near(flux(cyl).v, pris(2), 1e-12); near(flux(cyl, { open: true }).v, 0.75 * pris(2), 1e-12);
  near(flux(buildSpace(rz(), [TURN, { type: 'array', copies: [2], offsets: [[3, 0, 0]] }])).v, 2 * pris(2), 1e-12);
  // many copies are turned in fewer steps, down to 24 a turn; what is still too much is refused
  const many = bodySurface(buildSpace(rz(), [TURN, { type: 'array', copies: [90], offsets: [[3, 0, 0]] }])), nT = many.domain.length;
  assert.ok(nT > 100_000 && nT <= MAX_BODY, `${nT}`);
  // a very fine section: one triangle per cell where the sweep starts and ends, and the body is still closed
  const fine = flux(buildSpace(rz(40, 40), [TURN, { type: 'array', copies: [8], offsets: [[3, 0, 0]] }]), { open: true });
  near(fine.v, 8 * 0.75 * 0.5 * 96 * Math.sin((2 * Math.PI) / 96) * 2, 1e-12); assert.ok(fine.b.domain.length <= MAX_BODY);
  assert.throws(() => bodySurface(buildSpace(rz(), [TURN, { type: 'array', copies: [30, 30], offsets: [[3, 0, 0], [0, 3, 0]] }])), /triangles/);
});

test('refused, with a sentence', () => {
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 2, ny: 2 }), arr: SpaceOp = { type: 'array', copies: [3], offsets: [[1, 0]], phase: [1, 0] };
  const no = (f: () => unknown, re: RegExp) => assert.throws(f, re);
  no(() => buildSpace(m, [arr, arr]), /array of an array/); no(() => buildSpace(m, [{ ...arr, offsets: [[0.6, 0]] } as SpaceOp]), /copies overlap/);
  no(() => buildSpace(m, [{ type: 'array', copies: [3] }]), /no periodic pair/); no(() => buildSpace(m, [TURN]), /needs an axisymmetric section/);
  no(() => buildSpace(rz(), [{ type: 'mirror', planes: [{ normal: [1, 0] }] }]), /across the axis/); no(() => buildSpace(rz(), [{ type: 'array', copies: [2], offsets: [[1, 0]] }]), /along the axis/);
  no(() => buildSpace(m, [{ type: 'mirror', planes: [{ normal: [1, 0] }, { normal: [1, 1] }] }]), /right angles/);
  const s = sol(m, [field(m, 'Ez_re', () => 1, 'V/m'), field(m, 'Ez_im', () => 0, 'V/m')]);
  no(() => evalPoint(s, 'Ez_re', locateIn(buildSpace(m, [arr, { type: 'mirror', planes: [{ point: [-1, 0], normal: [1, 0] }] }]), [0.5, 0.5])), /across the mirror plane/);
  no(() => planeIn(buildSpace(m, []), [0, 0, 0], [0, 0, 1]), /needs a 3D dataset/);
});

test('cut plane through tet10 cells: a quadratic is exact at every drawn point, nine triangles to each one', () => {
  const m = boxMesh({ x: [0, 1], y: [0, 1], z: [0, 1], nx: 2, ny: 2, nz: 2, cell: 'tet10' }), f = (x: number, y: number, z: number) => 1 + x * x - 2 * y * z + 0.5 * z * z + x, T = Float64Array.from({ length: m.nodes.length / 3 }, (_, i) => f(m.nodes[3 * i]!, m.nodes[3 * i + 1]!, m.nodes[3 * i + 2]!));
  const s = attachMesh({ meshHash: m.hash, fields: [{ name: 'T', unit: '1', space: 'H1P2', components: 1, data: T }], scalars: {}, run: {} } as never, m), sp = buildSpace(m, []);
  for (const [at, n] of [[[0, 0, 0.5], [0, 0, 1]], [[0.3, 0, 0], [1, 0, 0]], [[0.5, 0.5, 0.5], [1, 2, 0.5]]] as const) {
    const p = planeIn(sp, at, n), v = evalPoint(s, 'T', p.points).values, X = p.points.map.X;
    assert.equal(p.tri.domain.length % 9, 0);
    for (let i = 0; i < v.length; i++) assert.ok(Math.abs(v[i]! - f(X[3 * i]!, X[3 * i + 1]!, X[3 * i + 2]!)) < 1e-12);
  }
});
