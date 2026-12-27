// SPDX-License-Identifier: GPL-3.0-or-later
// Check of the absorbing layers of em-modes (settings.pmlCheck, DevLog-071): a lossless guide, a leaky slab against an
// independent exact solution, a bent slab against the Bessel and Hankel roots of validation/modes2.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Mesh, RunContext, Spec } from '@amp/spec/types';
import { emModes } from '../src/modes/index.ts';
import { tensorMesh, gradedLine } from '../src/modes/fixtures.ts';

type Any = any;
const um = 1e-6, LAM = 1.55;
async function run(mesh: Mesh, doms: Array<[string, number]>, settings: Any, pec: string[], shift: number, nModes = 1): Promise<Any> {
  const materials = Object.fromEntries(doms.map(([d, n]) => [d, { n }]));
  const spec = { schema: 'amp-spec/0', id: 'x', title: 'x', params: {}, geometry: { dim: 2, features: [] },
    materials: doms.map(([d, n]) => ({ id: d, override: { n: { value: n, unit: '1' } }, select: [`dom:${d}`] })),
    physics: [{ id: 'w', type: 'em-modes', select: doms.map(([d]) => `dom:${d}`), settings: { order: 2, ...settings }, bcs: [{ id: 'e', type: 'pec', select: pec }] }],
    studies: [{ id: 'm', type: 'mode', physics: ['w'], settings: { wavelength: { value: LAM, unit: 'um' }, nModes, neffShift: shift } }] } as unknown as Spec;
  return emModes.run({ spec, physicsId: 'w', mesh, materials, study: spec.studies![0]!, progress: () => {}, signal: new AbortController().signal } as unknown as RunContext);
}
const loss = (s: Any, k = 0) => s.scalars[`lossDbPerM_${k}`].value / 100;   // dB/cm
const note = (s: Any) => s.notes.filter((n: string) => n.startsWith('em-modes layer check')).join(' ');

/** Exact leaky TE index n - j kappa of substrate (s, half space) / buffer (b, tb) / film (f, tf) / cover (c), by the reflection at the buffer. */
function leakyTE(ns: number, nb: number, tb: number, nf: number, tf: number, nc: number): { n: number; kappa: number } {
  type C = [number, number];
  const k0 = (2 * Math.PI) / LAM, mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div = (a: C, b: C): C => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const root = (z: C): C => { const r = Math.hypot(...z), t = Math.atan2(z[1], z[0]) / 2; return [Math.sqrt(r) * Math.cos(t), Math.sqrt(r) * Math.sin(t)]; }, exp = (z: C): C => [Math.exp(z[0]) * Math.cos(z[1]), Math.exp(z[0]) * Math.sin(z[1])];
  const add = (a: C, b: C, s = 1): C => [a[0] + s * b[0], a[1] + s * b[1]];
  // 1 = r_top r_bottom exp(-2 j kf tf) with r = (kf - p) / (kf + p), p = -j g for a decaying side
  const F = (n: C): C => {
    const n2 = mul(n, n), kf = root(add([nf * nf, 0], n2, -1)), gb = root(add(n2, [nb * nb, 0], -1)), gc = root(add(n2, [nc * nc, 0], -1)), ks = root(add([ns * ns, 0], n2, -1));
    const p = (g: C): C => mul([0, -1], g), r = (a: C, b: C): C => div(add(a, b, -1), add(a, b));
    const rbs = r(p(gb), ks), e = exp([-2 * k0 * tb * gb[0], -2 * k0 * tb * gb[1]]), rfb = r(kf, p(gb)), t = mul(rbs, e), rb = div(add(rfb, t), add([1, 0], mul(rfb, t)));
    return add(mul(mul(r(kf, p(gc)), rb), exp(mul([0, -2 * k0 * tf], kf))), [1, 0], -1);
  };
  let best: C = [0, 0], bv = Infinity;
  for (let i = 1; i < 4000; i++) { const n = nb + ((nf - nb) * i) / 4000, v = Math.hypot(...F([n, 0])); if (v < bv && n > best[0]) { bv = v; best = [n, 0]; } }
  let a = best, b: C = [best[0], -1e-7], fa = F(a), fb = F(b);
  for (let i = 0; i < 60 && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-15; i++) { const d = add(fb, fa, -1); if (Math.hypot(...d) === 0) break; const c = add(b, div(mul(fb, add(b, a, -1)), d), -1); a = b; fa = fb; b = c; fb = F(b); }
  return { n: b[0], kappa: -b[1] };
}
const dBcm = (kappa: number) => (kappa * 2 * Math.PI * 1e4 / LAM) * 20 / Math.LN10;

/** Film 0.5 um on a buffer over a substrate; the top layer starts `top` um above the film and is `lt` thick. */
function slab(tb: number, top: number, lt: number): Mesh {
  const ys = gradedLine([{ a: (-tb - 2.3) * um, b: (-tb - 0.8) * um, n: 24 }, { a: (-tb - 0.8) * um, b: -tb * um, n: 12 }, { a: -tb * um, b: 0, n: Math.round(20 * tb) }, { a: 0, b: 0.5 * um, n: 16 }, { a: 0.5 * um, b: (0.5 + top) * um, n: Math.round(24 * top) }, { a: (0.5 + top) * um, b: (0.5 + top + lt) * um, n: Math.round(20 * lt) }]);
  return tensorMesh([0, 0.1 * um], ys, ['dom:pb', 'dom:sub', 'dom:buf', 'dom:film', 'dom:air', 'dom:pt'], (_x, y) => (y < (-tb - 0.8) * um ? 0 : y < -tb * um ? 1 : y < 0 ? 2 : y < 0.5 * um ? 3 : y < (0.5 + top) * um ? 4 : 5));
}
const N = { s: 2.21, b: 1.444, f: 2.21, c: 1 };
const SLAB: Array<[string, number]> = [['pb', N.s], ['sub', N.s], ['buf', N.b], ['film', N.f], ['air', N.c], ['pt', N.c]];
const ALL = ['bnd:rect.left', 'bnd:rect.right', 'bnd:rect.top', 'bnd:rect.bottom'];
const pml = [{ select: ['dom:pb', 'dom:pt'], strength: 3, power: 2 }];

test('leaky slab with a thin top layer close to the film: false loss about 2e-3 dB/cm as given, exact loss with pmlCheck', async () => {
  for (const tb of [1, 2]) {
    const ex = leakyTE(N.s, N.b, tb, N.f, 0.5, N.c), want = dBcm(ex.kappa), mesh = slab(tb, 0.7, 0.5);
    const off = await run(mesh, SLAB, { pml }, ALL, ex.n + 2e-3), on = await run(mesh, SLAB, { pml, pmlCheck: true }, ALL, ex.n + 2e-3);
    assert.ok(loss(off) - want > 1e-3, `as given ${loss(off)} vs exact ${want} dB/cm`);
    assert.equal(off.scalars.lossErrorDbPerM_0, undefined);
    assert.ok(Math.abs(loss(on) / want - 1) < 1e-2, `buffer ${tb} um: ${loss(on)} vs exact ${want} dB/cm`);
    assert.ok(on.scalars.lossErrorDbPerM_0.value / 100 < 0.01 * want);
    assert.match(note(on), /no wave can leave on the sides top/);
  }
});

test('lossless guide: the loss falls to the floor of the solver, also with the same bad top layer', async () => {
  // buffer material below as well: a bound mode, true loss 0
  const G: Array<[string, number]> = SLAB.map(([d, n]) => [d, d === 'pb' || d === 'sub' ? N.b : n]), n0 = leakyTE(N.s, N.b, 4, N.f, 0.5, N.c).n;
  const off = await run(slab(1, 0.7, 0.5), G, { pml }, ALL, n0 + 2e-3), on = await run(slab(1, 0.7, 0.5), G, { pml, pmlCheck: true }, ALL, n0 + 2e-3);
  assert.ok(loss(off) > 1e-3, `as given ${loss(off)} dB/cm`);
  assert.ok(Math.abs(loss(on)) < 1e-6, `checked ${loss(on)} dB/cm`);
  assert.match(note(on), /No side can carry light away/);
  // field output belongs to the reported solve
  assert.ok(on.fields.some((f: Any) => f.name === 'normE'));
});

const REF = readFileSync(new URL('../../../validation/modes2/bent_slab_ref.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { R_um: number; pol: string; beta_over_k: number; alpha_over_k: number });
test('bent slab with pmlCheck: index within 1e-4 and loss within 0.3 % (1 % at 50 um) of the exact roots; the outer side stays absorbing', async () => {
  for (const [R, pol] of [[10, 'TE'], [20, 'TM'], [50, 'TE']] as const) {
    const ls = Math.min(4, R - 2.5), xs = gradedLine([{ a: (-2 - ls - 1) * um, b: (-2 - ls) * um, n: 8 }, { a: (-2 - ls) * um, b: -2 * um, n: 32, r: 4, toward: 'b' }, { a: -2 * um, b: 0, n: 32, r: 2, toward: 'both' }, { a: 0, b: 3 * um, n: 48, r: 3, toward: 'a' }, { a: 3 * um, b: 5 * um, n: 32 }]);
    const mesh = tensorMesh(xs, [0, 0.05 * um], ['dom:pin', 'dom:sub', 'dom:core', 'dom:clad', 'dom:pout'], (x) => (x < (-2 - ls) * um ? 0 : x < -2 * um ? 1 : x < 0 ? 2 : x < 3 * um ? 3 : 4));
    const r = REF.find((v) => v.R_um === R && v.pol === pol)!;
    const s = await run(mesh, [['pin', 1.6], ['sub', 1.6], ['core', 1.7], ['clad', 1.55], ['pout', 1.55]], { pml: [{ select: ['dom:pin', 'dom:pout'] }], bend: { radius: { value: R, unit: 'um' } }, pmlCheck: true }, pol === 'TE' ? ALL : ['bnd:rect.left', 'bnd:rect.right'], r.beta_over_k + 0.01);
    assert.ok(Math.abs(s.scalars.neff_0.value - r.beta_over_k) < 1e-4, `R ${R}: ${s.scalars.neff_0.value} vs ${r.beta_over_k}`);
    assert.ok(Math.abs(s.scalars.kappaEff_0.value / r.alpha_over_k - 1) < (R === 50 ? 1e-2 : 3e-3), `R ${R}: ${s.scalars.kappaEff_0.value} vs ${r.alpha_over_k}`);
    assert.match(note(s), /sides left/); assert.match(note(s), /Absorbing sides: right/);
    assert.ok(s.scalars.lossErrorDbPerM_0.value < 0.05 * s.scalars.lossDbPerM_0.value);

  }
});

test('pmlCheck without layers stops', async () => {
  await assert.rejects(run(slab(1, 0.7, 0.5), SLAB, { pmlCheck: true }, ALL, 2), /pmlCheck needs absorbing layers/);
});

test('pmlCheck gives no loss for modes that are not guided', async () => {
  const G: Array<[string, number]> = SLAB.map(([d, n]) => [d, d === 'pb' || d === 'sub' ? N.b : n]), n0 = leakyTE(N.s, N.b, 4, N.f, 0.5, N.c).n;
  const s = await run(slab(1, 0.7, 0.5), G, { pmlCheck: true, pml }, ALL, n0 + 2e-3, 5);
  assert.ok(Math.abs(loss(s)) < 1e-6);
  const out = [0, 1, 2, 3, 4].filter((k) => s.scalars[`pmlFraction_${k}`]?.value > 0.5);
  assert.ok(out.length > 0);
  for (const k of out) for (const n of ['lossDbPerM', 'kappaEff', 'Lprop', 'lossErrorDbPerM']) assert.equal(s.scalars[`${n}_${k}`], undefined, `${n}_${k}`);
  assert.match(note(s), /no loss is given for mode/);
});

test('pmlCheck without any guided mode gives no loss at all', async () => {
  // TM, search near the index of the cladding: only radiation modes are found
  const G: Array<[string, number]> = SLAB.map(([d, n]) => [d, d === 'pb' || d === 'sub' ? N.b : n]);
  const s = await run(slab(1, 0.7, 0.5), G, { pmlCheck: true, pml }, ['bnd:rect.top', 'bnd:rect.bottom'], 1.42, 2);
  assert.ok([0, 1].every((k) => s.scalars[`pmlFraction_${k}`].value > 0.5), `only radiation modes: ${[0, 1].map((k) => s.scalars[`pmlFraction_${k}`].value)}`);
  assert.deepEqual(Object.keys(s.scalars).filter((k) => /^(loss|kappaEff|Lprop|bendLoss)/.test(k)), []);
  assert.match(note(s), /no loss is given for mode 0, 1/);
});
