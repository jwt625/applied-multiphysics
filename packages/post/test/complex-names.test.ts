// SPDX-License-Identifier: GPL-3.0-or-later
// One name for a complex result (DevLog-102): f is stored as f_re and f_im. All fields are polynomials that the elements hold
// exactly, so every number has a closed form.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rectTriMesh, nNodes } from '@amp/physics/common/mesh';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { attachMesh, compileFieldExpr, evalGlobal, evalMax, evaluateExpr, oneName, storedName } from '../src/index.ts';
import { givenName, givenScalar } from '../src/pairs.ts';

const m = rectTriMesh({ x: [0, 2], y: [0, 1], nx: 6, ny: 4, order: 2 }), nn = nNodes(m);
const nodal = (name: string, unit: string, f: (x: number, y: number) => number[], step?: number, more: Partial<FieldData> = {}): FieldData => {
  const nc = f(0, 0).length, data = new Float64Array(nn * nc);
  for (let i = 0; i < nn; i++) f(m.nodes[2 * i]!, m.nodes[2 * i + 1]!).forEach((v, j) => { data[nc * i + j] = v; });
  return { name, unit, space: 'H1P2', components: nc as 1 | 2, data, ...(step !== undefined ? { step } : {}), ...more };
};
const sol = (fields: FieldData[], scalars: Solution['scalars'] = {}, steps?: Solution['steps']): Solution => attachMesh({
  meshHash: m.hash, fields, scalars, ...(steps ? { steps } : {}), stats: { dof: nn, solver: 'none' }, timing: {},
  run: { engine: 'test', specHash: '0'.repeat(64), meshHash: m.hash, startedAt: '2027-01-01T00:00:00.000-08:00', platform: { runtime: 'node' }, fidelity: 'rigorous' },
} as Solution, m as Mesh);

const P = { re: (x: number, y: number) => 1 + x * y, im: (x: number, y: number) => x * x - y }, U = { re: (x: number, y: number) => [x, y * y], im: (x: number, y: number) => [-y, x * y] };
const S = sol([
  nodal('p_re', 'Pa', (x, y) => [P.re(x, y)]), nodal('p_im', 'Pa', (x, y) => [P.im(x, y)]), nodal('p_abs', 'Pa', (x, y) => [Math.hypot(P.re(x, y), P.im(x, y))]),
  nodal('u_re', 'm', U.re), nodal('u_im', 'm', U.im), nodal('T', 'K', (x) => [300 + x]), nodal('eps_r', '1', (x) => [2 + x]), nodal('eps_r_im', '1', (_, y) => [y]),
  nodal('Ex', 'V/m', (x) => [1 + x]), nodal('ExIm', 'V/m', (_, y) => [2 * y]),
], { f_0: { value: 3, unit: 'Hz' }, fIm_0: { value: 4, unit: 'Hz' }, neff_0: { value: 1.5, unit: '1' }, kappaEff_0: { value: 0.2, unit: '1' }, S11_re: { value: 0.3, unit: '1' }, S11_im: { value: -0.4, unit: '1' }, sigma_abs: { value: 7, unit: 'm^2' } }, { kind: 'freq', values: Float64Array.of(5), unit: 'Hz' } as never);
const pts = [[0.3, 0.7], [1.9, 0.05], [1.234, 0.5]], at = (e: string, o: object = {}) => Array.from(evaluateExpr(S, e, pts, { physicsId: 'ac', real: true, ...o }).values);
const near = (a: number[], f: (x: number, y: number) => number, what: string) => a.forEach((v, i) => { const w = f(pts[i]![0]!, pts[i]![1]!); assert.ok(Math.abs(v - w) <= 1e-12 * Math.max(1, Math.abs(w)), `${what}: ${v}, closed form ${w}`); });

test('one name has both parts: a plot takes the real one, functions take the others, old names give the same bits', () => {
  assert.deepEqual(at('ac.p'), at('ac.p_re')); assert.deepEqual(at('real(ac.p)'), at('ac.p_re')); assert.deepEqual(at('imag(p)'), at('p_im')); assert.deepEqual(at('abs(ac.p)'), at('ac.p_abs'));
  assert.deepEqual(at('imag(ac.u.y)'), at('ac.u_im.y')); assert.deepEqual(at('-(ac.p + ac.p + ac.p)/3'), at('-(ac.p_re + ac.p_re + ac.p_re)/3'));
  assert.deepEqual(at('real(d(ac.p, x))'), at('d(ac.p_re, x)'));
  near(at('arg(ac.p)'), (x, y) => Math.atan2(P.im(x, y), P.re(x, y)), 'phase');
  near(at('real(ac.p*conj(ac.u.x))'), (x, y) => P.re(x, y) * x - P.im(x, y) * y, 'product');
  near(at('ac.p*ac.p'), (x, y) => P.re(x, y) ** 2 - P.im(x, y) ** 2, 'square');
  near(at('ac.u.norm'), (x, y) => Math.hypot(x, y * y, y, x * y), 'length of both parts');
});

test('a value asked for as a number names the two functions; names that only look like parts stay what they are', () => {
  const say = /is complex, it has a real and an imaginary part: write abs\(ac\.p\) for its size or real\(ac\.p\) for its real part/;
  assert.throws(() => compileFieldExpr(S, 'ac.p', { physicsId: 'ac' }), say);
  assert.throws(() => compileFieldExpr(S, 'q', { physicsId: 'ac' }), (e: Error) => /fields: [^;]*\bp\b/.test(e.message) && !/_re|_abs/.test(e.message));
  assert.throws(() => evalMax(S, 'ac.p', { kind: 'domain' }, { physicsId: 'ac' }), say);
  assert.throws(() => evalGlobal(S, 'S11', {}), /is complex.*abs\(S11\).*real\(S11\)/s);
  assert.ok(Math.abs(evalGlobal(S, 'abs(S11)', {}).value - 0.5) < 1e-15); assert.equal(evalGlobal(S, 'real(S11)', {}).value, 0.3);
  assert.equal(evalGlobal(S, 'sigma_abs', {}).value, 7);
  // the real permittivity keeps its name beside the imaginary part
  assert.equal(compileFieldExpr(S, 'eps_r').complex, false);
  near(at('eps_r'), (x) => 2 + x, 'permittivity');
  // a parameter wins over a pair of its name, and is an error beside a plain field, as before
  assert.equal(compileFieldExpr(S, 'p', { params: { p: 4 } }).constant, 4);
  assert.throws(() => compileFieldExpr(S, 'T', { params: { T: 1 } }), /both a param and a field/);
});

test('the movement: linear formulas from two pictures, others from the real values of each instant', () => {
  const how = (e: string) => { const c = compileFieldExpr(S, e, { physicsId: 'ac', real: true }); return [c.motion, c.still.join()]; };
  assert.deepEqual(['ac.p', '-(ac.p + 2*ac.p)/3', 'd(ac.p, x)*T', 'ac.p_re'].map((e) => how(e)[0]), Array(4).fill('linear'));
  assert.deepEqual(['T', 'x', 'eps_r', 'abs(eps_r)'].map((e) => how(e)[0]), Array(4).fill('none'));
  assert.deepEqual(['ac.p^2', 'ac.p*ac.u.x', 'ac.u.norm', 'ac.p/ac.u.x', 'ac.p + 1[Pa]', 'ac.p_re + 1[Pa]', 'imag(eps_r)*ac.p^2'].map((e) => how(e)[0]), Array(7).fill('formula'));
  for (const phase of [0, 0.4, Math.PI / 2, 2.9, 5]) {
    const c = Math.cos(phase), s = Math.sin(phase), p = (x: number, y: number) => c * P.re(x, y) - s * P.im(x, y), ux = (x: number, y: number) => c * x + s * y, w = (instant = false) => ({ wave: { phase, instant } });
    near(at('-(ac.p + 2*ac.p)/3', w()), (x, y) => -p(x, y), `linear at ${phase}`);
    near(at('ac.p*ac.u.x', w(true)), (x, y) => p(x, y) * ux(x, y), `product at ${phase}`);
  }
});

test('a name is looked up at its step: plain at 0 Hz, a wave at the others', () => {
  const s = sol([nodal('J', 'A/m^2', (x) => [x], 0), nodal('J_re', 'A/m^2', (_, y) => [y], 1), nodal('J_im', 'A/m^2', (x, y) => [x * y], 1), nodal('H_im', 'A/m', (x) => [x], 1)], {}, { kind: 'freq', values: Float64Array.of(0, 50), unit: 'Hz' } as never);
  const v = (e: string, step: number) => evaluateExpr(s, e, [[0.5, 0.25]], { step, real: true }).values[0]!;
  assert.ok(Math.abs(v('J', 0) - 0.5) < 1e-14); assert.ok(Math.abs(v('J', 1) - 0.25) < 1e-14); assert.ok(Math.abs(v('imag(J)', 1) - 0.125) < 1e-14);
  assert.ok(Math.abs(v('imag(H)', 1) - 0.5) < 1e-14); assert.equal(v('H', 1), 0);
});

test('spellings: what is stored behind a name, and the name for what is stored', () => {
  const f = S.fields;
  for (const [said, stored] of [['ac.p', 'ac.p_re'], ['ac.u.x', 'ac.u_re.x'], ['imag(ac.u)', 'ac.u_im'], ['imag( ac.u.y )', 'ac.u_im.y'], ['abs(p)', 'p_abs'], ['abs(ac.u.x)', 'abs(ac.u.x)'], ['ac.T', 'ac.T'], ['eps_r', 'eps_r'], ['2*ac.p', '2*ac.p'], ['ac.p_im', 'ac.p_im'], ['sqrt(real(ac.u.x)^2 + real(ac.u.y)^2)', 'sqrt(ac.u_re.x^2 + ac.u_re.y^2)']]) assert.equal(storedName(said!, f, 0), stored);
  assert.deepEqual([givenName(f, 'p_re'), givenName(f, 'u_im'), givenName(f, 'eps_r_im'), givenName(f, 'T')], [{ name: 'p', fn: null }, { name: 'u', fn: 'imag' }, { name: 'eps_r', fn: 'imag' }, { name: 'T', fn: null }]);
  assert.deepEqual([givenScalar({ S11_re_0: { value: 1, unit: '1' }, S11_im_0: { value: 1, unit: '1' }, S11_abs_0: { value: 1, unit: '1' } }, 'S11_abs'), givenScalar(S.scalars, 'sigma_abs')], ['abs(S11)', 'sigma_abs']);
  assert.deepEqual([...oneName(['p_re', 'p_im', 'p_abs', 'S11_re_2', 'S11_im_2', 'sigma_abs', 'eps_r', 'eps_r_im'])], [['p_re', 'p'], ['p_im', 'p'], ['p_abs', 'p'], ['S11_re_2', 'S11_2'], ['S11_im_2', 'S11_2']]);
});

test('a formula that counts with amplitudes stands still, however it is written', () => {
  const how = (e: string) => compileFieldExpr(S, e, { physicsId: 'ac', real: true }).motion, mean = ['ac.p*conj(ac.u.x)/2', 'real(ac.p*conj(ac.u.x))/2', '(ac.p_re*ac.u_re.x + ac.p_im*ac.u_im.x)/2'];
  near(at(mean[0]!), (x, y) => (P.re(x, y) * x - P.im(x, y) * y) / 2, 'mean'); near(at(mean[2]!), (x, y) => (P.re(x, y) * x - P.im(x, y) * y) / 2, 'mean, old names');
  assert.deepEqual([...mean, 'real(ac.p)*2', 'abs(ac.p)^2', 'ac.p_abs^2', 'ac.p + abs(ac.p)', 'arg(ac.p)', 'max(ac.p_re, 0[Pa])'].map(how), Array(9).fill('amplitudes'));
  // the old names move where the formula is linear in them, as they always did
  assert.deepEqual(['ac.p_re*2', 'ac.p_im - ac.p_re', 'ac.p_re'].map(how), Array(3).fill('linear'));
});

test('an imaginary part under another name: the plain name is the real part, the functions see both', () => {
  const E = { re: (x: number) => 1 + x, im: (_: number, y: number) => 2 * y };
  near(at('Ex'), E.re, 'Ex'); near(at('imag(Ex)'), E.im, 'imag(Ex)'); near(at('abs(Ex)'), (x, y) => Math.hypot(1 + x, 2 * y), 'abs(Ex)'); near(at('arg(Ex)'), (x, y) => Math.atan2(2 * y, 1 + x), 'arg(Ex)');
  near(at('Ex*conj(Ex)'), (x, y) => (1 + x) ** 2 + 4 * y * y, 'Ex conj(Ex)'); near(at('conj(Ex)*Ex^2'), (x, y) => ((1 + x) ** 2 + 4 * y * y) * (1 + x), 'conj(Ex) Ex^2');
  near(at('imag(eps_r)'), (_, y) => y, 'imag(eps_r)'); near(at('abs(eps_r)'), (x, y) => Math.hypot(2 + x, y), 'abs(eps_r)'); near(at('abs(eps_r) - eps_r'), (x, y) => Math.hypot(2 + x, y) - 2 - x, 'both in one formula');
  // tables go on reading the plain name as a number
  assert.equal(compileFieldExpr(S, 'Ex^2*eps_r').complex, false);
  assert.deepEqual(['f_0', 'imag(f_0)', 'abs(f_0)', 'real(f_0*conj(f_0))/1[Hz]', 'imag(neff_0)', 'imag(S11)'].map((e) => Math.round(1e9 * evalGlobal(S, e, {}).value) / 1e9), [3, 4, 5, 25, -0.2, -0.4]);
  assert.equal(at('imag(f_0)')[0], 4);
  // it moves with both parts; the permittivity does not turn
  for (const phase of [0.4, 2.9]) near(at('eps_r*Ex', { wave: { phase } }), (x, y) => (2 + x) * (Math.cos(phase) * (1 + x) - Math.sin(phase) * 2 * y), `Ex at ${phase}`);
  assert.deepEqual([storedName('imag(w.Ex)', S.fields), storedName('imag(eps_r)', S.fields), storedName('real(w.Ex)', S.fields), givenName(S.fields, 'ExIm'), givenName(S.fields, 'Ex')], ['w.ExIm', 'eps_r_im', 'w.Ex', { name: 'Ex', fn: 'imag' }, { name: 'Ex', fn: null }]);
});

test('a steady field beside the steps of its own physics holds at every step', () => {
  const s = sol([nodal('T_mean', 'K', (x) => [300 + x]), ...[0, 1, 2].flatMap((k) => [nodal('T_re', 'K', () => [k + 1], k), nodal('T_im', 'K', () => [0.5], k)]), nodal('J', 'A/m^2', () => [1]), nodal('J_im', 'A/m^2', () => [1], 1), nodal('J_re', 'A/m^2', () => [2], 1)], {}, { kind: 'freq', values: Float64Array.of(1, 2, 3), unit: 'Hz' } as never);
  const v = (e: string, step: number, wave?: object) => evaluateExpr(s, e, [[0.5, 0.25]], { step, real: true, ...(wave ? { wave } : {}) } as never).values[0]!;
  for (const k of [0, 1, 2]) { assert.ok(Math.abs(v('T + T_mean', k) - (301.5 + k)) < 1e-10); assert.ok(Math.abs(v('T_re + T_mean', k) - (301.5 + k)) < 1e-10); assert.ok(Math.abs(v('T + T_mean', k, { phase: Math.PI, instant: true }) - (299.5 - k)) < 1e-10); }
  assert.equal(v('J', 1), 2);
});
