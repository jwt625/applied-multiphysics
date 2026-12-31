// SPDX-License-Identifier: GPL-3.0-or-later
// Chained datasets, second round (DevLog-087): the sign of every named quantity in a mirrored copy by its class, overlap of
// any two copies, cuts through curved cells and along borders of materials, one axis per revolved copy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meshCylinder } from '@amp/mesh';
import { boxMesh, nNodes, rectTriMesh } from '@amp/physics/common/mesh';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { attachMesh, buildSpace, cutLine, cutPoints, evalIntegral, evalMeasure, evalPoint, lineIn, locateIn, planeIn, sideNotes, type SpaceOp } from '../src/index.ts';

type P = ArrayLike<number>;
const sol = (m: Mesh, fields: FieldData[]): Solution => attachMesh({ meshHash: m.hash, fields, scalars: {}, run: { engine: 'test', specHash: '0'.repeat(64), meshHash: m.hash, startedAt: '2026-12-27T00:00:00.000-08:00', platform: { runtime: 'node' }, fidelity: 'rigorous' } } as unknown as Solution, m);
const field = (m: Mesh, name: string, f: (p: P) => number | number[]): FieldData => {
  const n = nNodes(m), d = m.dim, v = Array.from({ length: n }, (_, i) => [f(m.nodes.subarray(d * i, d * i + d))].flat());
  return { name, unit: '1', space: /6$|10$/.test(m.cells.type) ? 'H1P2' : 'H1P1', components: v[0]!.length, data: Float64Array.from(v.flat()) } as FieldData;
};
const near = (a: number, b: number, tol: number, what = '') => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${what}: ${a} against ${b}`);
const TURN: SpaceOp = { type: 'revolve', sweep: 2 * Math.PI, layers: 48 };
const area = (m: Mesh, ...ops: SpaceOp[]) => evalMeasure(m, { kind: 'space', space: buildSpace(m, ops) }).value;
const arr = (offsets: number[][], copies: number[]): SpaceOp => ({ type: 'array', offsets, copies, phase: 'off' });

test('every named quantity keeps the sign of its class in a mirrored copy, planar and axisymmetric', () => {
  // sign for a mirror across the first (planar: x) or last (axisymmetric: z) direction: polar vectors turn the normal part,
  // axial ones the other two, stresses count their normal indices, magnitudes and scalars stay
  const parts = (n: string) => [n, `${n}_re`, `${n}_im`], polar = { n: -1, t: 1 }, axial = { n: 1, t: -1 };
  const planar: Array<[string[], number]> = [
    [['A_z', 'J', 'Ez', 'Ez_sc'].flatMap(parts), polar.t], [['Ex', 'ExIm'], polar.n], [['Ey', 'EyIm', 'EzIm'], polar.t],
    [['Bx', 'Hx'].flatMap(parts), axial.n], [['By', 'Hy', 'Hz', 'Hz_sc'].flatMap(parts), axial.t], [['HxIm'], axial.n], [['HyIm', 'HzIm'], axial.t],
    [['sxx', 'syy', 'szz', 'syz'], 1], [['sxy', 'sxz'], -1], [['s1', 's2', 's3', 'mises', 'normU', 'normu', 'normE', 'normH', 'normB', 'normJ', 'normV', 'Q', 'Ez_abs', 'Hz_abs', 'Hz_sc_abs', 'V_abs', 'p_abs', 'p_sc_abs', 'T_abs'], 1],
    [['T', 'T_mean', 'V', 'V_applied', 'p', 'p_sc', 'w', 'C', 'psi', 'phi_n', 'phi_p', 'n', 'N_net', 'rho'].flatMap(parts), 1]];
  const section: Array<[string[], number]> = [
    [['A_phi', 'J'].flatMap(parts), polar.t], [['Br'].flatMap(parts), axial.t], [['Bz'].flatMap(parts), axial.n], [['srr', 'sphi', 'szz'], 1], [['srz'], -1], [['s1', 'mises', 'normB', 'normJ', 'Q', 'T_abs'], 1], [['T', 'V', 'p', 'psi', 'phi_n'], 1]];
  for (const [axisym, table, normal] of [[false, planar, [1, 0]], [true, section, [0, 1]]] as const) {
    const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 2, ny: 2, order: 2, axisym }), at = axisym ? [0.4, -0.7] : [-0.4, 0.7], names = table.flatMap(([ns]) => ns), s = sol(m, names.map((n) => field(m, n, () => 3)));
    for (const par of [1, -1]) {
      const sp = buildSpace(m, [{ type: 'mirror', planes: [{ normal: [...normal] }], parity: Object.fromEntries(names.map((n) => [`a.${n}`, [par]])) }]), ps = locateIn(sp, at);
      for (const [ns, sign] of table) for (const n of ns) near(evalPoint(s, n, ps).values[0]!, 3 * sign * par, 1e-12, `${axisym ? '(r, z)' : '(x, y)'} ${n}, parity ${par}`);
    }
    // and the vectors, component by component
    const V = axisym ? ['E', 'J', 'u'] : ['E', 'E_re', 'J', 'u', 'u_im', 'v_re'], X = axisym ? [] : ['H_re', 'H_im', 'H'], c = axisym ? ['r', 'phi', 'z'] : ['x', 'y', 'z'], N = axisym ? 2 : 0;
    const v = sol(m, [...V, ...X].map((n) => field(m, n, () => [1, 2, 3]))), sp = buildSpace(m, [{ type: 'mirror', planes: [{ normal: [...normal] }] }]), ps = locateIn(sp, at);
    for (const n of [...V, ...X]) c.forEach((k, i) => near(evalPoint(v, `${n}.${k}`, ps).values[0]!, (i + 1) * ((i === N) === X.includes(n) ? 1 : -1), 1e-12, `${n}.${k}`));
  }
  // a coil above its plane of symmetry: twice the current with the turned half, on the section and on the whole body
  const m = rectTriMesh({ x: [1, 2], y: [0, 1], nx: 2, ny: 2, order: 2, axisym: true }), s = sol(m, [field(m, 'J_re', () => 5), field(m, 'J_im', () => 1)]);
  const up: SpaceOp = { type: 'mirror', planes: [{ normal: [0, 1] }] }, one = evalIntegral(s, 'J_re', { kind: 'domain' }).value;
  for (const ops of [[up], [up, TURN]]) near(evalIntegral(s, 'J_re', { kind: 'space', space: buildSpace(m, ops) }).value, 2 * one, 1e-12);
});

test('copies that overlap are refused whichever two they are, and however little', () => {
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 5, ny: 5, order: 2 }), box = boxMesh({ x: [0, 1], y: [0, 1], z: [0, 1], nx: 3, ny: 3, nz: 3, cell: 'tet10' }), hex = boxMesh({ x: [0, 1], y: [0, 1], z: [0, 1], nx: 2, ny: 2, nz: 2, cell: 'hex8' });
  const disc = rectTriMesh({ x: [0, 1], y: [0, 2], nx: 4, ny: 4, order: 2, axisym: true }), ring = rectTriMesh({ x: [1, 1.2], y: [0, 2], nx: 2, ny: 4, order: 2, axisym: true }), M: SpaceOp = { type: 'mirror', planes: [{ normal: [1, 0] }] };
  const no = (f: () => unknown, re: RegExp, what: string) => assert.throws(f, re, what);
  no(() => area(m, arr([[1, 0], [1, 0]], [2, 2])), /same place/, 'two equal offsets'); no(() => area(m, arr([[1, 0], [2, 0]], [3, 2])), /same place/, 'one offset twice the other');
  for (const x of [0.95, 0.999, 0.99999, 1e-3]) { no(() => area(m, arr([[x, 0]], [5])), /overlap/, `shift ${x}`); no(() => area(box, arr([[x, 0, 0]], [3])), /overlap/, `box ${x}`); }
  no(() => area(m, arr([[0.999, 0.999]], [5])), /overlap/, 'corners only'); no(() => area(box, arr([[0.999, 0.999, 0.999]], [2])), /overlap/, 'corners of boxes'); no(() => area(hex, arr([[0, 0.999, 0]], [2])), /overlap/, 'hexahedra');
  no(() => area(m, arr([[1.5, 0], [-1, 0.5]], [2, 2])), /overlap/, 'only the diagonal copies'); no(() => area(m, M, arr([[1.999, 0]], [2])), /overlap/, 'mirrored cell');
  near(area(m, arr([[1, 0], [0.5, 1]], [4, 4])), 16, 1e-12); near(area(m, arr([[1, 0.5]], [5])), 5, 1e-12); near(area(m, M, arr([[2, 0]], [3])), 6, 1e-12); near(area(box, arr([[1, 0, 0], [0, 1, 0]], [3, 3])), 9, 1e-12);
  // revolved bodies: beside each other, on top, one ring through another, a ring around a smaller disc is allowed
  no(() => area(disc, TURN, arr([[1.999, 0, 0]], [2])), /overlap/, 'cylinders side by side'); no(() => area(disc, TURN, arr([[0, 0, 1.999]], [2])), /overlap/, 'stack'); no(() => area(ring, TURN, arr([[0.3, 0, 0]], [2])), /overlap/, 'rings through each other'); no(() => area(disc, { ...TURN, sweep: Math.PI }, arr([[0.5, 0.5, 0]], [2])), /part of a turn/, 'half turns');
  near(area(disc, TURN, arr([[2, 0, 0]], [3])), 6 * Math.PI, 1e-12); near(area(ring, TURN, arr([[0.3, 0, 2]], [3])), 3 * 2 * Math.PI * 0.44, 1e-12);
  // many copies stay quick
  const t = performance.now(); buildSpace(m, [arr([[1, 0], [0, 1]], [100, 100])]); buildSpace(hex, [arr([[1, 0, 0], [0, 1, 0], [0, 0, 1]], [20, 20, 20])]); assert.ok(performance.now() - t < 2000);
});

/** Shell of radii 0.8 and 1 as a section with `n` curved elements from pole to pole. */
const shell = (n: number): Mesh => { const m = rectTriMesh({ x: [0.8, 1], y: [0, Math.PI], nx: 1, ny: n, order: 2, axisym: true }), X = Float64Array.from(m.nodes); for (let i = 0; i < X.length; i += 2) { const r = m.nodes[i]!, a = m.nodes[i + 1]!; X[i] = Math.abs(r * Math.sin(a)) < 1e-15 ? 0 : r * Math.sin(a); X[i + 1] = -r * Math.cos(a); } return { ...m, hash: `shell${n}`, nodes: X }; };

/** Half a ring of radii 0.3 and 1, x > 0, with `n` curved elements along it. */
const halfRing = (n: number): Mesh => { const m = rectTriMesh({ x: [0.3, 1], y: [0, 1], nx: 3, ny: n, order: 2 }), X = Float64Array.from(m.nodes); for (let i = 0; i < X.length; i += 2) { const r = m.nodes[i]!, a = Math.PI * (m.nodes[i + 1]! - 0.5); X[i] = Math.abs(Math.abs(a) - Math.PI / 2) < 1e-12 ? 0 : r * Math.cos(a); X[i + 1] = r * Math.sin(a); } return { ...m, hash: `halfRing${n}`, nodes: X }; };
test('curved bodies may touch, and overlap no more than straight ones, however coarse the mesh', () => {
  const M: SpaceOp = { type: 'mirror', planes: [{ normal: [1, 0] }] };
  for (const n of [4, 24]) {
    const h = halfRing(n), one = area(h, M);
    near(area(h, M, arr([[2, 0], [1, Math.sqrt(3) + 1e-9]], [3, 3])), 9 * one, 1e-12, `${n}: rings that touch`);
    for (const d of [1.9, 1.99, 1.9999]) assert.throws(() => area(h, M, arr([[d, 0]], [2])), /overlap/, `${n}: rings at the distance ${d}`);
    const s = shell(n), ball = area(s, TURN);
    near(area(s, TURN, arr([[2, 0, 0], [0, 0, 2]], [2, 2])), 4 * ball, 1e-9, `${n}: spheres that touch`);
    for (const D of [[1.99, 0, 0], [0, 0, 1.99], [1.4, 0, 1.4]]) assert.throws(() => area(s, TURN, arr([D], [2])), /overlap/, `${n}: spheres at ${D}`);
  }
  // sides that fit into each other along a wave
  const w = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 3, ny: 4, order: 2 }), X = Float64Array.from(w.nodes, (x, i) => (i % 2 ? x : x + 0.15 * Math.sin(2 * Math.PI * w.nodes[i + 1]!))), wave = { ...w, hash: 'wave', nodes: X };
  near(area(wave, arr([[1, 0]], [4])), 4 * area(wave), 1e-12); assert.throws(() => area(wave, arr([[0.999, 0]], [4])), /overlap/);
});

test('cuts follow curved cells: shell of a sphere, a tube of curved tetrahedra', () => {
  const m = shell(6), sp = buildSpace(m, [TURN]), exact = Math.PI * (1 - 0.64), s = sol(m, [field(m, 'T', () => 1)]);
  // the body itself, whose sides are parabolas, is off by less than 1e-3
  for (const n of [[1, 0, 1], [1, 2, 0.5]]) { const p = planeIn(sp, [0, 0, 0], n), a = evalMeasure(m, p).value; near(a, exact, 2.5e-3, `slanted plane ${n}`); near(evalIntegral(s, 'T', p).value, a, 1e-12); assert.match(evalIntegral(s, 'T', p).method, /curved_cells_divided/); }
  near(evalMeasure(m, planeIn(sp, [0.5, 0, 0], [1, 0, 0])).value, exact, 2.5e-3, 'beside the axis');
  const b = boxMesh({ x: [1, 2], y: [0, 1], z: [0, 1], nx: 1, ny: 3, nz: 1, cell: 'tet10' }), X = Float64Array.from(b.nodes); for (let i = 0; i < X.length; i += 3) { const r = b.nodes[i]!, a = (b.nodes[i + 1]! * Math.PI) / 2; X[i] = r * Math.cos(a); X[i + 1] = r * Math.sin(a); }
  const tube = { ...b, hash: 'tube', nodes: X } as Mesh; near(evalMeasure(tube, planeIn(buildSpace(tube, []), [0, 0, 0.37], [0, 0, 1])).value, (Math.PI * 3) / 4, 2.5e-3, 'quarter of a ring');
});

test('a plane on a border of two domains takes the side its normal points away from, and says so', () => {
  // two layers, the upper one only over half of the width: on the open half the lower or upper cell is the only one
  const cut = (m: Mesh, z: number, on: (x: number, h: number) => boolean): Mesh => { const k = m.cells.conn.length / m.cells.domain.length, d = m.dim, keep: number[] = [], dom: number[] = []; for (let c = 0; c < m.cells.domain.length; c++) { let x = 0, h = 0; for (let a = 0; a < k; a++) { const v = m.cells.conn[k * c + a]!; x += m.nodes[d * v]! / k; h += m.nodes[d * v + d - 1]! / k; } if (on(x, h)) { keep.push(...m.cells.conn.subarray(k * c, k * c + k)); dom.push(h > z ? 1 : 0); } } return { ...m, hash: `${m.hash}cut`, cells: { ...m.cells, conn: Int32Array.from(keep), domain: Int32Array.from(dom) }, entities: { ...m.entities, domains: [{ id: 'dom:low' }, { id: 'dom:high' }] } } as unknown as Mesh; };
  const box = boxMesh({ x: [0, 2], y: [0, 1], z: [0, 2], nx: 2, ny: 2, nz: 2, cell: 'tet4' }), sec = rectTriMesh({ x: [0, 2], y: [0, 2], nx: 4, ny: 4, order: 2, axisym: true });
  for (const [m, ops, full, inner] of [[box, [], 2, 1], [sec, [TURN], 4 * Math.PI, Math.PI]] as Array<[Mesh, SpaceOp[], number, number]>) for (const up of [1, -1]) for (const open of ['low', 'high']) {
    const c = cut(m, 1, (x, h) => x < 1 || (open === 'low' ? h < 1 : h > 1)), s = sol(c, [{ name: 'k', unit: '1', space: 'DG0', components: 1, data: Float64Array.from(c.cells.domain, (d) => 1 + d) } as unknown as FieldData]), p = planeIn(buildSpace(c, ops), [0, 0, 1], [0, 0, up]);
    near(evalMeasure(c, p).value, full, 1e-9, `${open}, normal ${up}`);
    near(evalIntegral(s, 'k', p).value, inner * (up > 0 ? 1 : 2) + (full - inner) * (open === 'low' ? 1 : 2), 1e-9, `${open}, normal ${up}: value`);
    assert.equal(p.notes.length, 1); assert.match(p.notes[0]!, up > 0 ? /values are those of dom:low/ : /values are those of dom:high/);
    const v = evalPoint(s, 'k', p.points).values; assert.ok([...v].every((x) => x === 1 || x === 2)); let a = 0, w = 0; for (let j = 0; j < v.length; j += 3) { const q = p.tri.uv.subarray(2 * j, 2 * j + 6), t = Math.abs((q[2]! - q[0]!) * (q[5]! - q[1]!) - (q[4]! - q[0]!) * (q[3]! - q[1]!)) / 2; a += t; w += t * v[j]!; } near(a, full, 2e-3); near(w, evalIntegral(s, 'k', p).value, 2e-3, 'the picture shows the same side');
  }
  assert.equal(planeIn(buildSpace(box, []), [0, 0, 1], [0, 0, 1]).notes.length, 0, 'one domain on both sides'); assert.equal(planeIn(buildSpace(cut(box, 1, () => true), []), [0, 0, 0.9], [0, 0, 1]).notes.length, 0);
});

test('r and phi belong to the axis of the copy, for coordinates, vectors and stored components alike', () => {
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 3, ny: 3, order: 2, axisym: true }), s = sol(m, [field(m, 'u', (p) => [p[0]!, 0]), field(m, 'Br', (p) => p[0]!), field(m, 'A_phi', (p) => p[0]!), field(m, 'E', (p) => [0, p[0]!, 0])]);
  const sp = buildSpace(m, [TURN, arr([[3, 0, 0]], [3])]), ps = locateIn(sp, [3.3, 0.4, 0.5, -3, -0.7, 0.2, 0.1, 0, 0.9]), r = [0.5, 0.7, 0.1];
  for (const e of ['r', 'u.r', 'Br', 'A_phi', 'E.phi']) evalPoint(s, e, ps).values.forEach((v, i) => near(v, r[i]!, 1e-12, e));
  near(evalPoint(s, 'u.x', ps).values[0]!, 0.3, 1e-12); near(evalPoint(s, 'x', ps).values[0]!, 3.3, 1e-12); near(evalPoint(s, 'd(u.x, r)', ps).values[0]!, 0.6, 1e-9);
});

test('a line along a border and a point on it name the domain they read; elsewhere nothing is said', () => {
  const m = rectTriMesh({ x: [0, 2], y: [0, 2], nx: 4, ny: 4, order: 2 }), dom = m.cells.domain.map((_, c) => { let y = 0; for (let a = 0; a < 3; a++) y += m.nodes[2 * m.cells.conn[6 * c + a]! + 1]! / 3; return y > 1 ? 1 : 0; }), t = { ...m, hash: 'two', cells: { ...m.cells, domain: dom }, entities: { ...m.entities, domains: [{ id: 'dom:low' }, { id: 'dom:high' }] } } as unknown as Mesh;
  const s = sol(t, [{ name: 'k', unit: '1', space: 'DG0', components: 1, data: Float64Array.from(dom, (d) => 1 + d) } as unknown as FieldData]), M = buildSpace(t, [{ type: 'mirror', planes: [{ normal: [1, 0] }] }]);
  for (const l of [cutLine(t, [0.1, 1], [1.9, 1]), cutLine(t, [0.1, 1], [1.9, 1], { mode: 'crossing' }), lineIn(M, [-1.9, 1], [1.9, 1])]) {
    const n = sideNotes(l), v = [...evalPoint(s, 'k', l.quad.points).values]; assert.equal(n.length, 1);
    if (/in part/.test(n[0]!)) assert.ok(v.includes(1) && v.includes(2)); else assert.ok(v.every((x) => x === (/those of dom:low/.test(n[0]!) ? 1 : 2)), n[0]);
  }
  assert.deepEqual(sideNotes(cutLine(t, [0.3, 0.1], [0.4, 1.9])), [], 'a line across the border'); assert.deepEqual(sideNotes(cutLine(t, [0.1, 1.01], [1.9, 1.01])), []);
  const p = cutPoints(t, [[0.3, 1], [0.3, 0.7]]), n = sideNotes(p); assert.equal(n.length, 1); assert.match(n[0]!, evalPoint(s, 'k', p).values[0] === 1 ? /^point 1 on .*those of dom:low$/ : /^point 1 on .*those of dom:high$/);
});

test('a picture of a cut through curved and straight cells has no holes between them', () => {
  // a cylinder: the outer cells are curved, the inner ones are not
  const c = meshCylinder({ id: 'c', radius: 0.5, height: 1, base: [0, 0, 0], axis: 'z' }, { mesh2d: { hmax: 0.17 }, dz: 0.2, cell: 'tet4', order: 2 } as never);
  for (const [normal, at] of [[[1, 0, 0], [0.21, 0, 0.5]], [[0, 0, 1], [0, 0, 0.47]], [[1, 2, 2], [0.05, 0, 0.5]]] as const) {
    const { points, tri } = planeIn(buildSpace(c, []), at, normal), X = points.map.X, key = (i: number) => [0, 1, 2].map((d) => Math.round(X[3 * i + d]! * 1e9)).join(), E = new Map<string, [number, number, number]>();
    for (let t = 0; t < tri.domain.length; t++) for (let k = 0; k < 3; k++) { const a = 3 * t + k, b = 3 * t + ((k + 1) % 3), e = [key(a), key(b)].sort().join('|'), h = E.get(e); if (h) h[2]++; else E.set(e, [a, b, 1]); }
    // the sides of one triangle only: all of them on the outside
    const open = [...E.values()].filter((h) => h[2] % 2), out = open.filter(([a, b]) => { const m = [0, 1, 2].map((d) => (X[3 * a + d]! + X[3 * b + d]!) / 2) as [number, number, number]; return Math.hypot(m[0], m[1]) > 0.49 || m[2] < 1e-9 || m[2] > 1 - 1e-9; });
    assert.ok(open.length > 0); assert.equal(open.length - out.length, 0, `plane ${normal}: ${open.length - out.length} open sides inside the body`);
  }
});
