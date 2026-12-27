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
  await assert.rejects(run(film(0.05), FILM, { guided: { keep: SIDES } }, ALL, 4), /no guided mode\. The highest n_eff 1\.44\d+ is not above the cutoff 1\.444 .*mode of the window/);
});

test('strip: the film mode is no strip mode, a small window is found out, half a window with its mirror gives the same mode', async () => {
  const half = [{ a: 0, b: 0.75 * um, n: 5 }, { a: 0.75 * um, b: 10 * um, n: 14, r: 12 }], ys = gradedLine([{ a: -10 * um, b: 0, n: 14, r: 25, toward: 'b' }, { a: 0, b: TF * um, n: 2 }, { a: TF * um, b: 10 * um, n: 14, r: 25 }]);
  const right = gradedLine(half), inStrip = (x: number, y: number) => (Math.abs(x) < 0.75 * um && y > 0 && y < TF * um ? 1 : 0), D: Array<[string, number]> = [['clad', NB], ['strip', NF]];
  const full = tensorMesh([...right.slice(1).reverse().map((x) => -x), ...right], ys, ['dom:clad', 'dom:strip'], inStrip), one = tensorMesh(right, ys, ['dom:clad', 'dom:strip'], inStrip);
  const a = await run(full, D, { guided: true }, ALL, 1), b = await run(one, D, { guided: { keep: ['bnd:rect.left'] } }, ALL, 1);
  assert.ok(Math.abs(a.scalars.neff_0.value - b.scalars.neff_0.value) < 1e-6);
  assert.ok(a.scalars.neff_0.value > NB + 1e-3 && a.scalars.neff_0.value < filmTE(100)!);
  // the mirror plane not named: the strip itself reaches a wall
  await assert.rejects(run(one, D, { guided: true }, ALL, 1), /dom:strip .*mirror plane.*keep/);
  // magnetic walls 0.5 um above and below a film far too thin to hold light in this window lift the first mode above the cutoff
  const thin = tensorMesh([0, 0.2 * um], gradedLine([{ a: -0.5 * um, b: 0, n: 6 }, { a: 0, b: 0.01 * um, n: 1 }, { a: 0.01 * um, b: 0.51 * um, n: 6 }]), ['dom:clad', 'dom:strip'], (_x, y) => (y > 0 && y < 0.01 * um ? 1 : 0));
  assert.ok((await run(thin, D, {}, SIDES, 1)).scalars.neff_0.value > NB);
  await assert.rejects(run(thin, D, { guided: { keep: SIDES } }, SIDES, 1), /no guided mode can be confirmed.*enlarge/);
  await assert.rejects(run(full, D, { guided: { cutoff: 1.4 } }, ALL, 1), /lies below the index 1\.444 /);
  await assert.rejects(run(full, D, { guided: true, bend: { radius: { value: 1, unit: 'mm' } } }, ALL, 1), /closed windows/);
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
