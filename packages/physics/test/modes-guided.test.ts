// SPDX-License-Identifier: GPL-3.0-or-later
// settings.guided of em-modes: modes held by the guide against modes of the closed window. The asymmetric film (oxide /
// thin film / oxide / air) has a closed dispersion relation, solved here by bisection, and a cutoff thickness of the cover.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Mesh, RunContext, Spec } from '@amp/spec/types';
import { parseYaml } from '@amp/spec';
import { prepareRun } from '../src/index.ts';
import { emModes } from '../src/modes/index.ts';
import { tensorMesh, gradedLine } from '../src/modes/fixtures.ts';

type Any = any;
const um = 1e-6, LAM = 1.55, K0 = (2 * Math.PI) / LAM, NB = 1.444, NF = 1.996, TF = 0.08;
const ALL = ['bnd:rect.left', 'bnd:rect.right', 'bnd:rect.top', 'bnd:rect.bottom'];
async function run(mesh: Mesh, doms: Array<[string, number]>, settings: Any, pec: string[], nModes = 3): Promise<Any> {
  const spec = { schema: 'amp-spec/0', id: 'x', title: 'x', params: {}, geometry: { dim: 2, features: [] },
    materials: doms.map(([d, n]) => ({ id: d, override: { n: { value: n, unit: '1' } }, select: [`dom:${d}`] })),
    physics: [{ id: 'w', type: 'em-modes', select: doms.map(([d]) => `dom:${d}`), settings: { order: 2, ...settings }, bcs: pec.length ? [{ id: 'e', type: 'pec', select: pec }] : [] }],
    studies: [{ id: 'm', type: 'mode', physics: ['w'], settings: { wavelength: { value: LAM, unit: 'um' }, nModes } }] } as unknown as Spec;
  return emModes.run({ spec, physicsId: 'w', mesh, materials: Object.fromEntries(doms.map(([d, n]) => [d, { n }])), study: spec.studies![0]!, progress: () => {}, signal: new AbortController().signal } as unknown as RunContext);
}

/** TE0 index of film (NF, TF) on oxide (NB) under oxide of thickness d and air; null = no guided mode. */
function filmTE(d: number): number | null {
  // tan(kf TF) = kf (gb + gu) / (kf^2 - gb gu), gu = gb tanh(gb d + atanh(ga / gb)) seen upward (coth where ga > gb)
  const f = (n: number): number => {
    const kf = K0 * Math.sqrt(NF * NF - n * n), gb = K0 * Math.sqrt(n * n - NB * NB), ga = K0 * Math.sqrt(n * n - 1), t = Math.tanh(gb * d);
    const gu = gb * (ga + gb * t) / (gb + ga * t);
    return Math.atan(gb / kf) + Math.atan(gu / kf) - kf * TF;
  };
  let a = NB + 1e-12, b = NF - 1e-9;
  if (f(a) > 0) return null;
  for (let i = 0; i < 100; i++) { const m = (a + b) / 2; if (f(m) < 0) a = m; else b = m; }
  return (a + b) / 2;
}
/** One column of the film, 30 um of oxide below, d above, 6 um of air. */
const film = (d: number): Mesh => tensorMesh([0, 0.2 * um], gradedLine([{ a: -30 * um, b: 0, n: 50, r: 60, toward: 'b' }, { a: 0, b: TF * um, n: 3 }, { a: TF * um, b: (TF + d) * um, n: 10 }, { a: (TF + d) * um, b: (TF + d + 6) * um, n: 16, r: 20 }]),
  ['dom:below', 'dom:film', 'dom:above', 'dom:air'], (_x, y) => (y < 0 ? 0 : y < TF * um ? 1 : y < (TF + d) * um ? 2 : 3));
const FILM: Array<[string, number]> = [['below', NB], ['film', NF], ['above', NB], ['air', 1]];
const SIDES = ['bnd:rect.left', 'bnd:rect.right'];

test('film under a thin cover: guided index equals the closed form above cutoff, and the run stops below it', async () => {
  const thick = filmTE(1)!;
  assert.equal(filmTE(0.05), null);
  // the film reaches the side walls (mirror planes here), so they are named as part of the guide
  const s = await run(film(1), FILM, { guided: { keep: SIDES } }, ALL, 4);
  assert.ok(Math.abs(s.scalars.neff_0.value - thick) < 2e-6, `${s.scalars.neff_0.value} vs ${thick}`);
  assert.ok(s.scalars.neffWallError_0.value < 1e-6);
  assert.equal(s.steps.values.length, Object.keys(s.scalars).filter((k) => /^neff_\d/.test(k)).length);
  assert.ok([...s.steps.values].every((n) => n > NB));
  // without the setting the same model below cutoff answers with a mode of the window
  const box = await run(film(0.05), FILM, {}, ALL, 4);
  assert.ok(box.scalars.neff_0.value < NB && box.scalars.neffWallError_0 === undefined);
  await assert.rejects(run(film(0.05), FILM, { guided: { keep: SIDES } }, ALL, 4), /no guided mode\. The highest mode index 1\.44\d+ is not above the cutoff 1\.444 \(the index of '(below|above)'.*not held by the guide/);
});

test('strip: the film mode is no strip mode, a small window is found out, half a window with its mirror gives the same mode', async () => {
  const half = [{ a: 0, b: 0.75 * um, n: 5 }, { a: 0.75 * um, b: 10 * um, n: 14, r: 12 }], ys = gradedLine([{ a: -10 * um, b: 0, n: 14, r: 25, toward: 'b' }, { a: 0, b: TF * um, n: 2 }, { a: TF * um, b: 10 * um, n: 14, r: 25 }]);
  const right = gradedLine(half), inStrip = (x: number, y: number) => (Math.abs(x) < 0.75 * um && y > 0 && y < TF * um ? 1 : 0), D: Array<[string, number]> = [['clad', NB], ['strip', NF]];
  const full = tensorMesh([...right.slice(1).reverse().map((x) => -x), ...right], ys, ['dom:clad', 'dom:strip'], inStrip), one = tensorMesh(right, ys, ['dom:clad', 'dom:strip'], inStrip);
  const a = await run(full, D, { guided: true }, ALL, 1), b = await run(one, D, { guided: { keep: ['bnd:rect.left'] } }, ALL, 1);
  assert.ok(Math.abs(a.scalars.neff_0.value - b.scalars.neff_0.value) < 1e-6);
  assert.ok(a.scalars.neff_0.value > NB + 1e-3 && a.scalars.neff_0.value < filmTE(100)!);
  // the mirror plane not named: the strip itself reaches a wall
  await assert.rejects(run(one, D, { guided: true }, ALL, 1), /'strip' .*mirror plane.*keep/);
  // magnetic walls 0.5 um above and below a film far too thin to hold light in this window lift the first mode above the cutoff
  const thin = tensorMesh([0, 0.2 * um], gradedLine([{ a: -0.5 * um, b: 0, n: 6 }, { a: 0, b: 0.01 * um, n: 1 }, { a: 0.01 * um, b: 0.51 * um, n: 6 }]), ['dom:clad', 'dom:strip'], (_x, y) => (y > 0 && y < 0.01 * um ? 1 : 0));
  assert.ok((await run(thin, D, {}, SIDES, 1)).scalars.neff_0.value > NB);
  await assert.rejects(run(thin, D, { guided: { keep: SIDES } }, SIDES, 1), /no guided mode can be confirmed.*enlarge/);
  await assert.rejects(run(full, D, { guided: { cutoff: 1.4 } }, ALL, 1), /lies below the index 1\.444 /);
  await assert.rejects(run(full, D, { guided: true, bend: { radius: { value: 1, unit: 'mm' } } }, ALL, 1), /closed windows/);
});

// ---- square core 0.8 um in a window of 10 um; two TE / TM modes of equal index 1.729 and two weaker ones
const LINE = gradedLine([{ a: -5 * um, b: -0.4 * um, n: 9, r: 12, toward: 'b' }, { a: -0.4 * um, b: 0.4 * um, n: 4 }, { a: 0.4 * um, b: 5 * um, n: 9, r: 12 }]);
const inCore = (x: number, y: number) => Math.max(Math.abs(x), Math.abs(y)) < 0.4 * um;
const square = tensorMesh(LINE, LINE, ['dom:clad', 'dom:core'], (x, y) => (inCore(x, y) ? 1 : 0)), SQ: Array<[string, Any]> = [['clad', NB], ['core', NF]];
/** Any material properties, selection and study settings; also returns readiness. */
async function free(mesh: Mesh, doms: Array<[string, Any]>, settings: Any, nModes: number, o: { sel?: string[]; study?: Any; pec?: string[]; couplings?: Any[] } = {}): Promise<{ ready: string[]; out: () => Promise<Any> }> {
  const pec = o.pec ?? ALL, spec = { schema: 'amp-spec/0', id: 'x', title: 'x', params: {}, geometry: { dim: 2, features: [] }, ...(o.couplings ? { couplings: o.couplings } : {}),
    materials: doms.map(([d]) => ({ id: d, override: { n: { value: 1.5, unit: '1' } }, select: [`dom:${d}`] })),
    physics: [{ id: 'w', type: 'em-modes', select: o.sel ?? doms.map(([d]) => `dom:${d}`), settings: { order: 2, ...settings }, bcs: pec.length ? [{ id: 'e', type: 'pec', select: pec }] : [] }],
    studies: [{ id: 'm', type: 'mode', physics: ['w'], settings: { wavelength: { value: LAM, unit: 'um' }, nModes, ...o.study } }] } as unknown as Spec;
  const ctx = { spec, physicsId: 'w', mesh, materials: Object.fromEntries(doms.map(([d, n]) => [d, typeof n === 'number' ? { n } : n])), study: spec.studies![0]!, progress: () => {}, signal: new AbortController().signal } as unknown as RunContext;
  return { ready: emModes.readiness(spec, 'w').reasons, out: () => emModes.run(ctx) };
}

test('tensor at the walls: the cutoff is the largest principal index, also when the crystal is turned', async () => {
  const at = async (core: number) => (await free(square, [['clad', { 'n.perp': 1.5, 'n.par': 1.7 }], ['core', core]], { guided: true, crystals: [{ material: 'clad', cut: 'z', propagation: 'x', rotation: { value: 45, unit: 'deg' } }] }, 4)).out();
  // a core below the larger index of the cladding holds nothing
  await assert.rejects(at(1.65), /no guided mode\. .*cutoff 1\.7 /);
  assert.ok([...(await at(1.8)).steps.values].every((n) => n > 1.7));
});

test('equal cores: modes of equal index in any mixture are confirmed, for every number of modes asked for', async () => {
  const N = 7, p = 10, xs: number[] = [];
  for (let i = 0; i < N; i++) for (const q of [-5, -2, -1, -0.4, 0, 0.4, 1, 2]) xs.push(((i - (N - 1) / 2) * p + q) * um);
  xs.push((N / 2) * p * um);
  const half = gradedLine([{ a: 0, b: 0.4 * um, n: 3 }, { a: 0.4 * um, b: 5 * um, n: 9, r: 12 }]), ys = [...half.slice(1).reverse().map((y) => -y), ...half];
  const m = tensorMesh(xs, ys, ['dom:clad', 'dom:core'], (x, y) => (Math.abs(y) < 0.4 * um && Math.abs((((x / um + (N / 2) * p) % p) - p / 2)) < 0.4 ? 1 : 0));
  for (const k of [1, 3]) {
    const s = await (await free(m, SQ, { guided: true }, k)).out();
    assert.equal(s.steps.values.length, k);
    for (let i = 0; i < k; i++) assert.ok(s.scalars[`neffWallError_${i}`].value < 1e-6);
  }
});

test('physics on part of the mesh: edges towards cells that are not solved are walls', async () => {
  const big = [-8 * um, -6.5 * um, ...LINE, 6.5 * um, 8 * um], out = (x: number, y: number) => Math.max(Math.abs(x), Math.abs(y)) > 5 * um;
  const m = tensorMesh(big, big, ['dom:clad', 'dom:core', 'dom:rest'], (x, y) => (inCore(x, y) ? 1 : out(x, y) ? 2 : 0));
  const s = await (await free(m, [...SQ, ['rest', 1]], { guided: true }, 2, { sel: ['dom:clad', 'dom:core'], pec: [] })).out(), alone = await (await free(square, SQ, { guided: true }, 2)).out();
  assert.ok(Math.abs(s.scalars.neff_0.value - alone.scalars.neff_0.value) < 1e-9);
  // the weak third mode feels the exchange of these walls exactly as it feels named ones
  const w3 = async (mesh: Mesh, d: Any, o: Any) => (await (await free(mesh, d, { guided: true }, 3, o)).out()).scalars.neffWallError_2.value;
  const a = await w3(m, [...SQ, ['rest', 1]], { sel: ['dom:clad', 'dom:core'], pec: [] }), b = await w3(square, SQ, {});
  assert.ok(b > 1e-6 && Math.abs(a / b - 1) < 1e-3, `${a} vs ${b}`);
  // a block of index 2 at such an edge: light can leave there
  const block = tensorMesh(LINE, [-8 * um, -6 * um, ...LINE], ['dom:clad', 'dom:core', 'dom:rest', 'dom:bot'], (x, y) => (inCore(x, y) ? 1 : y < -5 * um ? 2 : y < -3 * um && Math.abs(x) < 4 * um ? 3 : 0));
  await assert.rejects((await free(block, [['clad', NB], ['core', 1.6], ['rest', 1], ['bot', 2]], { guided: true }, 3, { sel: ['dom:clad', 'dom:core', 'dom:bot'] })).out(), /cannot tell.*'bot' \(index 2\) reaches the outer wall/);
});

test('what guided cannot do is said by readiness and by the run', async () => {
  const bend = { radius: { value: 1, unit: 'mm' } }, layer = [{ select: ['dom:clad'] }];
  const cases: Array<[Any, Any, RegExp]> = [
    [{ guided: true }, { study: { neffShift: 1.5 } }, /remove neffShift/], [{ guided: true, bend }, {}, /closed windows/], [{ guided: true, pml: layer }, {}, /closed windows/],
    [{ guided: { cutoff: 'N/A' } }, {}, /cutoff is N\/A/], [{ guided: true }, { couplings: [{ id: 'c', type: 'thermo-optic', from: 'h', to: 'w' }] }, /couplings is not supported/]];
  for (const [set, o, says] of cases) {
    const r = await free(square, SQ, set, 2, o);
    assert.match(r.ready.join('; '), says);
    await assert.rejects(r.out(), says);
  }
  assert.deepEqual((await free(square, SQ, { guided: true }, 2)).ready, []);
  assert.deepEqual((await free(square, SQ, {}, 2, { study: { neffShift: 1.5 } })).ready, []);
  // absorption at the walls has no real cutoff; in the core alone it does no harm
  await assert.rejects((await free(square, [['clad', { n: NB, kappa: 0.5 }], ['core', NF]], { guided: true, loss: true }, 3)).out(), /'clad'.*absor|absorbs \('clad'\)/);
  const s = await (await free(square, [['clad', NB], ['core', { n: NF, kappa: 0.1 }]], { guided: true, loss: true }, 2)).out();
  assert.ok(s.scalars.neff_0.value > 1.7 && s.scalars.lossDbPerM_0.value > 0);
});

test('thin nitride strip models: index and leakage loss against finite differences (validation/optics/thin_strip_fd.py)', async () => {
  const at = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
  const ref = (JSON.parse(at('validation/optics/thin_strip_fd.json')) as { cases: Array<{ oxide_above_um: number; oxide_below_um: number; silicon_below: boolean; n_eff: number; loss_db_per_m?: number }> }).cases;
  const model = async (id: string, edit: (s: Any) => void): Promise<Any> => {
    const spec = parseYaml(at(`sims/${id}.yaml`)).data as Any;
    edit(spec);
    return emModes.run(await prepareRun({ spec, physicsId: 'ewg' }) as unknown as RunContext);
  };
  const a = await model('thin-nitride-strip-top-oxide', (s) => { s.params.t_top.value = 0.75; });
  assert.ok(Math.abs(a.scalars.neff_0.value - ref.find((r) => r.oxide_above_um === 0.75)!.n_eff) < 1e-5);
  const b = await model('thin-nitride-strip-substrate-leakage', (s) => { delete s.physics[0].settings.pmlCheck; }), r = ref.find((x) => x.silicon_below && x.oxide_below_um === 4)!;
  assert.ok(Math.abs(b.scalars.neff_0.value - r.n_eff) < 1e-5);
  assert.ok(Math.abs(b.scalars.lossDbPerM_0.value / r.loss_db_per_m! - 1) < 0.005, `${b.scalars.lossDbPerM_0.value} vs ${r.loss_db_per_m} dB/m`);
});
