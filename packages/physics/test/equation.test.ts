// SPDX-License-Identifier: GPL-3.0-or-later
// Free equation with complex coefficients, on a strip so narrow that u does not change across it: levels of the oscillator,
// of H = p^2 + i x^3 against an independent matrix in oscillator functions, along bent paths in the complex plane, and refusals.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CMat, cmatEig } from '@amp/core/la/dense';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';

/** H = p^2 - (i z)^N along z = |x| exp(-i t), x > 0, and its mirror image; `exact` multiplies both sides by dz/dx, which makes du/dz the flux at x = 0. */
const strip = (N: number, L: number, t: number, exact: boolean, n = 6, h = 0.05): any => {
  const side = (s: 1 | -1) => {
    const f = exact ? 1 : 0, th = -s * t, ang = Math.PI * N / 2 + N * (s === 1 ? -t : t - Math.PI);   // slope exp(i th); -(i z)^N = -exp(i ang) |x|^N
    const c = (f - 2) * th, a = ang + f * th;
    return { select: [s === 1 ? 'dom:right' : 'dom:left'], c: { re: Math.cos(c), im: Math.sin(c) }, a: { re: `${-Math.cos(a)}[1/m^2]*(abs(x)/1[m])^${N}`, im: `${-Math.sin(a)}[1/m^2]*(abs(x)/1[m])^${N}` }, d: { re: Math.cos(f * th), im: Math.sin(f * th) } };
  };
  const box = (id: string, x: number) => ({ id, type: 'rect', settings: { size: [`${L} m`, `${h} m`], center: [`${x} m`, `${h / 2} m`] } });
  return { schema: 'amp-spec/0', id: 'strip', title: 'strip', params: {}, geometry: { dim: 2, features: [box('left', -L / 2), box('right', L / 2)] }, materials: [],
    physics: [{ id: 'eq', type: 'equation', select: ['dom:left', 'dom:right'], bcs: [{ id: 'ends', type: 'zero', select: ['bnd:left.left', 'bnd:right.right'] }], settings: { parts: [side(-1), side(1)] } }],
    mesh: { size: { hmax: `${h} m` } }, studies: [{ id: 's', type: 'eigen', physics: ['eq'], settings: { nModes: n } }] };
};
const levels = async (spec: any, n = 6): Promise<Array<[number, number]>> => { const s = await runStudy(await prepareRun(spec)) as any; return Array.from({ length: n }, (_, i) => [s.scalars[`E_re_${i}`].value, s.scalars[`E_im_${i}`].value]); };
const close = (a: Array<[number, number]>, b: number[], tol: number, what: string) => b.forEach((e, i) => assert.ok(Math.hypot(a[i]![0] - e, a[i]![1]) < tol * e, `${what}: level ${i} is ${a[i]}, expected ${e}`));

test('oscillator: levels 1, 3, 5, ...; the same on a path turned by 0.2 rad', async () => {
  close(await levels(strip(2, 9, 0, true)), [1, 3, 5, 7, 9, 11], 1e-5, 'straight');
  close(await levels(strip(2, 9, 0.2, true)), [1, 3, 5, 7, 9, 11], 1e-5, 'turned');
});

test('p^2 + i x^3: real levels, as in a matrix of oscillator functions, on two different paths', async () => {
  // <m| p^2 + i x^3 |n> with x = (a + a^T) / sqrt 2, p^2 = 2 (n + 1/2) - x^2; x is truncated last, so its powers are exact in the part used
  const n = 90, big = n + 4, X = Array.from({ length: big }, (_, i) => Array.from({ length: big }, (_, j) => (Math.abs(i - j) === 1 ? Math.sqrt(Math.max(i, j) / 2) : 0)));
  const mul = (A: number[][], B: number[][]) => A.map((r) => B[0]!.map((_, j) => r.reduce((s, v, k) => s + v * B[k]![j]!, 0))), X2 = mul(X, X), X3 = mul(X2, X);
  const H = new CMat(n, n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) H.set(i, j, { re: (i === j ? 2 * i + 1 : 0) - X2[i]![j]!, im: X3[i]![j]! });
  const v = cmatEig(H).values, ref = Array.from(v.re, (re: number, i: number) => [re, v.im[i]!]).filter(([re, im]) => re! > 0 && Math.abs(im!) < 1e-6 * re!).map(([re]) => re!).sort((a, b) => a - b).slice(0, 4);
  close(await levels(strip(3, 7, 0, true)), ref, 1e-5, 'along the real axis');
  close(await levels(strip(3, 7, Math.PI / 10, true)), ref, 1e-5, 'along the bent path');
});

test('the condition at the bend counts: without du/dz equal on both sides the levels are others', async () => {
  const a = await levels(strip(3, 7, Math.PI / 10, true), 1), b = await levels(strip(3, 7, Math.PI / 10, false), 1);
  assert.ok(Math.hypot(a[0]![0] - b[0]![0], a[0]![1] - b[0]![1]) > 0.01, `${a} ${b}`);
});

test('refusals in words', async () => {
  const two = strip(2, 5, 0, true); two.physics[0].settings.parts[1].select = ['dom:left'];
  await assert.rejects(async () => runStudy(await prepareRun(two)), /stands in two parts/);
  const bare = strip(2, 5, 0, true); bare.physics[0].settings.parts.pop();
  await assert.rejects(async () => runStudy(await prepareRun(bare)), /no part gives the coefficients of dom:right/);
  const f = strip(2, 5, 0, true); f.studies[0].settings.shift = '1 Hz';
  assert.match(studyReadiness(f, 's').reasons.join(' '), /give near in its settings/);
});

test('oscillator: the lowest u is exp(-x^2 / 2), real, with largest value 1, and 0 at the ends', async () => {
  const s = await runStudy(await prepareRun(strip(2, 9, 0, true, 1))) as any, of = (n: string) => s.fields.find((f: any) => f.name === n && (f.step ?? 0) === 0).data, re = of('u_re'), im = of('u_im'), X = s.mesh.nodes;
  for (let n = 0; n < re.length; n++) assert.ok(Math.abs(re[n] - Math.exp(-(X[2 * n] ** 2) / 2)) < 2e-5 && Math.abs(im[n]) < 1e-9, `x = ${X[2 * n]}: ${re[n]} ${im[n]}`);
});
