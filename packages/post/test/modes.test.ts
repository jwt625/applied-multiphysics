// SPDX-License-Identifier: GPL-3.0-or-later
// Mode picking (modes.ts): closed-form modes of a free square and a free sphere through the elastic solver, and
// invariance of the score of a degenerate pair under rotation of the pair.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rectTriMesh, nNodes } from '@amp/physics/common/mesh';
import { prepareRun, runStudy } from '@amp/physics';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { gradedLine, tensorMesh } from '../../physics/src/modes/fixtures.ts';
import { solveModes } from '../../physics/src/modes/index.ts';
import { aheadOf, attachMesh, compileFieldExpr, evalGlobal, evaluateExpr, rankModes, signChanges, storedName, sweptVolume } from '../src/index.ts';
import { givenName } from '../src/pairs.ts';

const E = 200e9, nu = 0.3, rho = 8000, G = E / (2 * (1 + nu));
const steel = (select: string[]) => [{ id: 'steel', override: { E: { value: E, unit: 'Pa' }, nu, rho: { value: rho, unit: 'kg/m^3' } }, select }];

function solOf(m: Mesh, f: number[], us: Array<(x: number, y: number) => [number, number]>, scalars: Solution['scalars'] = {}): Solution {
  const nn = nNodes(m), fields = us.map((u, step): FieldData => {
    const data = new Float64Array(2 * nn);
    for (let i = 0; i < nn; i++) data.set(u(m.nodes[2 * i]!, m.nodes[2 * i + 1]!), 2 * i);
    return { name: 'u', unit: 'm', space: 'H1P2', components: 2, data, step };
  });
  return attachMesh({ meshHash: m.hash, fields, scalars, steps: { kind: 'eigen', values: Float64Array.from(f), unit: 'Hz' }, stats: { dof: nn, solver: 'none' }, timing: {},
    run: { engine: 'test', specHash: '0'.repeat(64), meshHash: m.hash, startedAt: '2026-12-26T00:00:00.000-08:00', platform: { runtime: 'node' }, fidelity: 'rigorous' } } as unknown as Solution, m);
}

test('pattern: the shear mode of a free square (exact frequency c_s / (sqrt 2 a)) is found among rigid and other modes', async () => {
  const a = 0.01, spec = {
    schema: 'amp-spec/0', id: 'square', title: 'free square', geometry: { dim: 2, features: [{ id: 'sq', type: 'rect', settings: { size: ['10 mm', '10 mm'], center: ['5 mm', '5 mm'] } }] },
    materials: steel(['dom:sq']), physics: [{ id: 'solid', type: 'elastic', select: ['dom:sq'], settings: { model: 'plane-strain' }, bcs: [] }],
    mesh: { size: { hmax: '1 mm' } }, studies: [{ id: 'eig', type: 'eigen', physics: ['solid'], settings: { nModes: 12 } }],
  };
  const sol = await runStudy(await prepareRun({ spec }));
  const r = rankModes(sol, { kind: 'pattern', pattern: { x: 'cos(pi*x/a)*sin(pi*y/a)', y: '-sin(pi*x/a)*cos(pi*y/a)' } }, { params: { a: { si: a, unit: 'm' } } });
  const exact = Math.sqrt(G / rho) / (Math.SQRT2 * a);
  assert.ok(Math.abs(r.best.value / exact - 1) < 2e-5, `${r.best.value} vs ${exact}`);
  assert.ok(r.best.score > 0.9999 && r.clear, JSON.stringify(r.best));
  assert.equal(r.left_out.length, 3, 'three rigid motions left out');
});

test('swept-volume: the breathing mode of a free sphere (exact root) is found; the swept volume has the right size', async () => {
  const R = 0.05, spec = {
    schema: 'amp-spec/0', id: 'sphere', title: 'free sphere, upper half section',
    geometry: { dim: 2, axisym: true, features: [
      { id: 'disc', type: 'circle', settings: { center: ['0 mm', '0 mm'], radius: '50 mm' } },
      { id: 'quad', type: 'rect', settings: { size: ['100 mm', '100 mm'], center: ['50 mm', '50 mm'] } },
      { id: 'ball', type: 'intersection', settings: { inputs: ['disc', 'quad'] } }] },
    materials: steel(['dom:ball']), physics: [{ id: 'solid', type: 'elastic', select: ['dom:ball'], settings: { model: 'axisym' }, bcs: [{ id: 'eq', type: 'roller', select: ['bnd:quad.bottom'] }] }],
    mesh: { size: { hmax: '5 mm' } }, studies: [{ id: 'eig', type: 'eigen', physics: ['solid'], settings: { nModes: 10 } }],
  };
  const sol = await runStudy(await prepareRun({ spec }));
  // Lamb: x cot x = 1 - x^2 / (4 (c_s / c_l)^2), x = omega R / c_l
  const cl2 = (E * (1 - nu)) / ((1 + nu) * (1 - 2 * nu)) / rho, s = G / rho / cl2;
  const g = (x: number) => x / Math.tan(x) - 1 + (x * x) / (4 * s);
  let lo = 2, hi = 3.1; for (let i = 0; i < 80; i++) { const c = (lo + hi) / 2; if (g(lo) * g(c) <= 0) hi = c; else lo = c; }
  const exact = (lo * Math.sqrt(cl2)) / (2 * Math.PI * R);
  const r = rankModes(sol, { kind: 'swept-volume', boundaries: ['bnd:disc.edge'] });
  assert.ok(Math.abs(r.best.value / exact - 1) < 1e-4, `${r.best.value} vs ${exact}: ${JSON.stringify(r.groups)}`);
  assert.ok(r.clear, JSON.stringify(r.groups));
});

test('swept volume of a uniform expansion, sign changes, and errors', () => {
  const m = rectTriMesh({ x: [0, 2], y: [0, 1], nx: 6, ny: 4, order: 2 });
  const sol = solOf(m, [0, 5], [(x, y) => [x, y], (x, y) => [(x - 0.5) * (x - 1.5), y]], { teFraction_0: { value: 0.9, unit: '1' }, teFraction_1: { value: 0.1, unit: '1' } });
  const all = m.entities.boundaries.map((b) => b.id);
  assert.ok(Math.abs(sweptVolume(sol, all, { step: 0 }) - 4) < 1e-12, 'div u = 2 over an area of 2');
  const line = Array.from({ length: 41 }, (_, i) => [0.05 * i, 0.5]);
  assert.equal(signChanges(sol, 'u.x', line, { step: 1 }), 2);
  assert.deepEqual(rankModes(sol, { kind: 'value', order: 'highest' }, { where: [{ scalar: 'teFraction', min: 0.5 }] }).best.steps, [0]);
  assert.throws(() => rankModes(sol, { kind: 'value', order: 'highest' }, { where: [{ scalar: 'teFraction', min: 0.95 }] }), /none of the 2 modes/);
  assert.throws(() => rankModes(sol, { kind: 'pattern', pattern: { z: '1' } }), /components are x, y/);
  assert.throws(() => rankModes(sol, { kind: 'swept-volume', boundaries: all }, { density: { 'dom:nope': 1 } }), /not in the mesh/);
});

test('degenerate pair: the score does not depend on how the solver mixes the two modes', () => {
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 6, ny: 6, order: 2 });
  const A = (x: number, _y: number): [number, number] => [x - 0.5, 0], B = (_x: number, y: number): [number, number] => [0, y - 0.5];
  const other = (x: number, y: number): [number, number] => [(y - 0.5) * 0.7, (x - 0.5) * 0.7];
  for (const th of [0, 0.4, Math.PI / 4, 1.3]) {
    const c = Math.cos(th), s = Math.sin(th);
    const mix = (p: number, q: number) => (x: number, y: number): [number, number] => { const a = A(x, y), b = B(x, y); return [p * a[0] + q * b[0], p * a[1] + q * b[1]]; };
    const sol = solOf(m, [100, 100 * (1 + 1e-9), 130], [mix(c, s), mix(-s, c), other]);
    const r = rankModes(sol, { kind: 'pattern', pattern: { x: 'x - 0.5[m]' } });
    assert.deepEqual([...r.best.steps].sort(), [0, 1]);
    assert.ok(Math.abs(r.best.score - 1) < 1e-12, `mixing angle ${th}: ${r.best.score}`);
    assert.ok(r.clear);
    // taken alone, the modes of the pair would miss it at 45 degrees
    if (th === Math.PI / 4) assert.ok(Math.max(...r.best.each) < 0.51);
  }
});

test('degenerate pair split by the mesh: both halves are reported and the choice is not called clear', () => {
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 6, ny: 6, order: 2 }), th = 0.3, c = Math.cos(th), s = Math.sin(th);
  const mix = (p: number, q: number) => (x: number, y: number): [number, number] => [p * (x - 0.5), q * (y - 0.5)];
  const shear = (x: number, y: number): [number, number] => [(y - 0.5) * 0.7, (x - 0.5) * 0.7];
  const rule = { kind: 'pattern' as const, pattern: { x: 'x - 0.5[m]' } };
  const pair = (gap: number) => solOf(m, [100, 100 * (1 + gap), 130], [mix(c, s), mix(-s, c), shear]);
  const r = rankModes(pair(1e-4), rule);
  assert.deepEqual(r.best.steps, [0]);
  assert.ok(Math.abs(r.best.score - c * c) < 1e-12);
  assert.equal(r.clear, false);
  assert.deepEqual(r.split.map((g) => g.steps), [[1]]);
  assert.ok(Math.abs(r.best.score + r.split[0]!.score - 1) < 1e-12, 'the two halves add up to the wanted shape');
  // the same pair scored together
  const j = rankModes(pair(1e-4), rule, { degenerate: 1e-3 });
  assert.ok(j.clear && j.split.length === 0 && Math.abs(j.best.score - 1) < 1e-12);
  // swept volume (its score is a square root): right side, moved by the x part only
  const right = m.entities.boundaries.map((b) => b.id).filter((id) => id.endsWith('.right'));
  const w = rankModes(pair(1e-4), { kind: 'swept-volume', boundaries: right });
  assert.equal(w.clear, false); assert.deepEqual(w.split.map((g) => g.steps), [[1]]);
  // farther apart than `near`: two separate modes, decided by their scores
  assert.ok(rankModes(pair(2e-3), rule).clear);
  // a close neighbour without the wanted shape does not make the choice unclear
  assert.ok(rankModes(solOf(m, [100, 100.01], [mix(1, 0), shear]), rule).clear);
});

// ---- waveguide modes: the fields along the guide are stored without their factor j, E_z = j (Ez + j EzIm), H_z alike
// (DevLog-102). The references are Maxwell's equations and products formed here from the stored numbers.
const um = 1e-6, lam = 1.55 * um, Z0 = 376.730313668, k0 = (2 * Math.PI) / lam, N = { clad: 1.44 ** 2, core: 3.4 ** 2 }, LOSS = 0.6;
const line = (a: number, b: number, c: number, d: number, n: number, m: number) => gradedLine([{ a, b, n }, { a: b, b: c, n: m }, { a: c, b: d, n }]).map((x) => x * um);
const mesh = tensorMesh(line(0, 1.2, 1.8, 3, 7, 8), line(0, 1, 1.3, 2.3, 6, 5), ['clad', 'core'], (x, y) => (x > 1.2 * um && x < 1.8 * um && y > um && y < 1.3 * um ? 1 : 0));
const solve = async (loss: number) => attachMesh((await solveModes({ mesh, eps: [N.clad, N.core], ...(loss ? { epsIm: [0, loss] } : {}), wavelength: lam, nModes: 2, order: 1 })).solution, mesh);
const plain = await solve(0), lossy = await solve(LOSS);

// centres and areas of the cells
const nt = mesh.cells.domain.length, npc = mesh.cells.conn.length / nt, mid: [number, number][] = [], area: number[] = [];
for (let t = 0; t < nt; t++) {
  const P = [0, 1, 2].map((a) => { const i = mesh.cells.conn[npc * t + a]!; return [mesh.nodes[2 * i]!, mesh.nodes[2 * i + 1]!] as const; }) as [readonly [number, number], readonly [number, number], readonly [number, number]];
  mid.push([(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3]); area.push(Math.abs((P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1])) / 2);
}
const at = (s: Solution, e: string, step: number, wave?: { phase: number; instant?: boolean }) => evaluateExpr(s, e, mid, { physicsId: 'ewg', step, real: true, ...(wave ? { wave } : {}) }).values;
const raw = (s: Solution, name: string, step: number) => s.fields.find((f) => f.name === name && f.step === step)?.data ?? new Float64Array(nt);
const top = (a: ArrayLike<number>) => Array.from(a).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const same = (a: ArrayLike<number>, b: ArrayLike<number>, scale: number, what: string, tol = 1e-13) => { for (let i = 0; i < b.length; i++) assert.ok(Math.abs(a[i]! - b[i]!) <= tol * scale, `${what} at ${i}: ${a[i]}, reference ${b[i]}`); };
type C = [number, number];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], sum = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]], by = (x: number, a: C): C => [x * a[0], x * a[1]];

test('Maxwell: real() and imag() of the six components obey Faraday and div(eps E) = 0 for e^(j omega t - j beta z)', () => {
  // weak form with a smooth weight g that is zero at the border: no derivative of the stored values is taken
  const cx = 1.37 * um, cy = 1.09 * um, w = 0.45 * um, wmu = k0 * Z0;
  for (const [s, loss] of [[plain, 0], [lossy, LOSS]] as const) for (const k of [0, 1]) {
    const jb: C = [k0 * (s.scalars[`kappaEff_${k}`]?.value ?? 0), k0 * s.scalars[`neff_${k}`]!.value], F = Object.fromEntries(['Ex', 'Ey', 'Ez', 'Hx', 'Hy', 'Hz'].map((n) => [n, [at(s, `real(${n})`, k), at(s, `imag(${n})`, k)]])) as Record<string, [Float64Array, Float64Array]>;
    const two: Record<string, [C, C]> = { x: [[0, 0], [0, 0]], y: [[0, 0], [0, 0]], z: [[0, 0], [0, 0]], div: [[0, 0], [0, 0]] }, add = (q: string, a: C, b: C, A: number) => { two[q] = [sum(two[q]![0], by(A, a)), sum(two[q]![1], by(A, b))]; };
    for (let t = 0; t < nt; t++) {
      const [x, y] = mid[t]!, g = Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / w ** 2), gx = (-2 * (x - cx) * g) / w ** 2, gy = (-2 * (y - cy) * g) / w ** 2, f = (n: string): C => [F[n]![0][t]!, F[n]![1][t]!], core = mesh.cells.domain[t] === 1, eps: C = [core ? N.core : N.clad, core ? -loss : 0];
      const h = (n: string): C => mul([0, -wmu * g], f(n));
      add('x', sum(by(-gy, f('Ez')), by(g, mul(jb, f('Ey')))), h('Hx'), area[t]!);
      add('y', sum(by(gx, f('Ez')), by(-g, mul(jb, f('Ex')))), h('Hy'), area[t]!);
      add('z', sum(by(-gx, f('Ey')), by(gy, f('Ex'))), h('Hz'), area[t]!);
      add('div', mul(eps, sum(by(-gx, f('Ex')), by(-gy, f('Ey')))), mul(eps, by(g, mul(jb, f('Ez')))), area[t]!);
    }
    // x, y and z are of one equation: the small one of a mode is measured by the largest
    const big = Math.max(...['x', 'y', 'z'].map((q) => Math.hypot(...two[q]![0])));
    for (const q of ['x', 'y', 'z', 'div']) { const [a, b] = two[q]!; assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02 * (q === 'div' ? Math.hypot(...a) : big), `loss ${loss}, mode ${k}, ${q}: ${a} and ${b}`); assert.ok(Math.hypot(...b) > 0); }
  }
});

test('no power flows across a straight guide without loss; with loss it is the product of the stored parts', () => {
  const S = { x: '0.5*real(Ey*conj(Hz) - Ez*conj(Hy))', y: '0.5*real(Ez*conj(Hx) - Ex*conj(Hz))' };
  for (const k of [0, 1]) {
    const along = top(at(plain, '0.5*real(Ex*conj(Hy) - Ey*conj(Hx))', k));
    assert.ok(along > 0);
    for (const e of Object.values(S)) assert.ok(top(at(plain, e, k)) === 0, `${e}: ${top(at(plain, e, k))} of ${along}`);
    // the same with the amplitudes, as it was before, is no small number
    assert.ok(top(at(plain, '0.5*(Ey*Hz - Ez*Hy)', k)) > 0.05 * along);
    // loss: E_t = a + j b, E_z = j (c + j d), H alike: Re(E_y conj(H_z)) = -Ey HzIm + EyIm Hz, Re(E_z conj(H_y)) = -EzIm Hy + Ez HyIm
    const [ex, ey, ez, hx, hy, hz] = ['Ex', 'Ey', 'Ez', 'Hx', 'Hy', 'Hz'].map((n) => [raw(lossy, n, k), raw(lossy, `${n}Im`, k)] as const) as Array<readonly [Float64Array, Float64Array]>;
    const t = Float64Array.from({ length: nt }, (_, i) => i), cross = (a: typeof ex, z: typeof ex, i: number) => -a![0][i]! * z![1][i]! + a![1][i]! * z![0][i]!;
    const want = { x: t.map((i) => 0.5 * (cross(ey, hz, i) - cross(hy, ez, i))), y: t.map((i) => 0.5 * (cross(hx, ez, i) - cross(ex, hz, i))) }, big = top(at(lossy, '0.5*real(Ex*conj(Hy) - Ey*conj(Hx))', k));
    assert.ok(top(want.x) > 1e-3 * big && top(want.y) > 1e-3 * big);
    for (const q of ['x', 'y'] as const) { same(at(lossy, S[q], k), want[q], big, `power along ${q}`); same(at(lossy, S[q].replace('real', ''), k), want[q], big, `power along ${q}, written without real()`); }
  }
});

test('the plain name shows the stored number, the functions the true phase, a picture that moves the real field', () => {
  for (const s of [plain, lossy]) for (const n of ['Ez', 'Hz']) {
    const a = raw(s, n, 0), b = raw(s, `${n}Im`, 0), m = top(a), i = Array.from({ length: nt }, (_, t) => t);
    assert.deepEqual(at(s, n, 0), a); assert.deepEqual(at(s, `ewg.${n}`, 0), a);
    assert.deepEqual(at(s, `abs(${n})`, 0), Float64Array.from(i, (t) => Math.hypot(a[t]!, b[t]!)));
    same(at(s, `real(${n})`, 0), i.map((t) => -b[t]!), m, 'real', 0); same(at(s, `imag(${n})`, 0), a, m, 'imag', 0);
    same(at(s, `arg(${n})`, 0), i.map((t) => Math.atan2(a[t]!, -b[t]!)), 1, 'arg');
    // one formula can hold both meanings
    same(at(s, `${n} - imag(${n})`, 0), i.map(() => 0), m, 'both');
    for (const phase of [0, 0.7, Math.PI / 2, 4]) {
      const c = Math.cos(phase), d = Math.sin(phase), z = (t: number) => -b[t]! * c - a[t]! * d, e = raw(s, 'Ex', 0), ei = raw(s, 'ExIm', 0), x = (t: number) => e[t]! * c - ei[t]! * d, u = n === 'Ez' ? '' : '*376[ohm]', f = n === 'Ez' ? 1 : 376;
      same(at(s, n, 0, { phase }), i.map(z), m, `${n} at ${phase}`);
      same(at(s, `Ex + ${n}${u}`, 0, { phase }), i.map((t) => x(t) + z(t) * f), 1, `sum at ${phase}`);
      same(at(s, `Ex*${n}`, 0, { phase, instant: true }), i.map((t) => x(t) * z(t)), m, `product at ${phase}`);
    }
  }
  const how = (e: string) => { const c = compileFieldExpr(plain, e, { mesh, step: 0, real: true }); return [c.motion, c.differs]; };
  assert.deepEqual([how('Ez'), how('Ex + Ez'), how('Ey*Hz'), how('Ex*Hy - Ey*Hx'), how('Ey*conj(Hz)')], [['linear', false], ['linear', false], ['formula', true], ['formula', false], ['amplitudes', false]]);
  // a table takes the plain name as a number, as before, and refuses a complex product
  assert.equal(compileFieldExpr(plain, 'Ez^2', { mesh, step: 0 }).complex, false); assert.throws(() => compileFieldExpr(plain, 'Ey*conj(Hz)', { mesh, step: 0 }), /is complex/);
  assert.deepEqual([storedName('Ez', lossy.fields, 0), storedName('imag(Ez)', lossy.fields, 0), storedName('real(Ez)', lossy.fields, 0), storedName('imag(Ex)', lossy.fields, 0), givenName(lossy.fields, 'EzIm')], ['Ez', 'imag(Ez)', 'real(Ez)', 'ExIm', { name: 'EzIm', fn: null }]);
});

test('only the mode solver is meant; the index without a number has the loss of the first mode', () => {
  const m = rectTriMesh({ x: [0, 1], y: [0, 1], nx: 2, ny: 2 }), nc = m.cells.domain.length, nn = m.nodes.length / 2;
  const f = (name: string, space: 'DG0' | 'H1P1', more: Partial<FieldData> = {}): FieldData => ({ name, unit: '1', space, components: 1, data: new Float64Array(space === 'DG0' ? nc : nn).fill(2), ...more });
  const six = ['Ex', 'Ey', 'Ez', 'Hx', 'Hy', 'Hz'], ahead = (fields: FieldData[]) => fields.filter((x) => aheadOf(fields, x)).map((x) => `${x.physics ?? ''}.${x.name}`);
  // 2D waves: the unknown at the nodes, in two parts or as a mode; also beside a guide in one model
  assert.deepEqual(ahead([f('Ez', 'H1P1'), f('normH', 'DG0')]), []); assert.deepEqual(ahead([f('Ez_re', 'H1P1'), f('Ez_im', 'H1P1')]), []);
  assert.deepEqual(ahead([...six.map((n) => f(n, 'DG0', { physics: 'wg', step: 0 })), f('Ez', 'H1P1', { physics: 'wave', step: 0 }), f('Ez', 'DG0', { physics: 'other', step: 0 })]), ['wg.Ez', 'wg.Hz']);
  const g = (e: string, s: Solution['scalars']) => evalGlobal({ ...lossy, scalars: s } as Solution, e, { physicsId: 'ewg' }).value, S = lossy.scalars;
  assert.ok(S.kappaEff_0!.value > 0.01);
  for (const e of ['imag(neff)', 'imag(ewg.neff)', 'imag(neff_0)']) assert.equal(g(e, S), -S.kappaEff_0!.value, e);
  assert.equal(g('abs(neff)', S), g('abs(neff_0)', S)); assert.equal(g('neff', S), S.neff_0!.value); assert.equal(at(lossy, 'imag(neff)', 0)[0], -S.kappaEff_0!.value);
  assert.equal(evalGlobal({ ...lossy, scalars: Object.fromEntries(Object.entries(S).map(([k, v]) => [`wg.${k}`, v])) } as Solution, 'imag(wg.neff)').value, -S.kappaEff_0!.value);
  assert.equal(g('imag(neff)', plain.scalars), 0);
});
