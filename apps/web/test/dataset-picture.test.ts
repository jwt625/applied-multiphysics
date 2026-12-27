// SPDX-License-Identifier: GPL-3.0-or-later
// Shortcuts and pictures of derived datasets on real solves (DevLog-087): one click writes ordinary nodes that validate and
// undo; the plot it shows has values; a real mode on the mirrored and revolved body swings to both sides, its magnitude
// going with |cos|; the three library lines and planes read what the solved cell says.
// Run: node --max-old-space-size=1536 --test apps/web/test/dataset-picture.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createOpLog, parseYaml, resolveParams } from '@amp/spec';
import { physicsRegistry, prepareRun, registry } from '@amp/physics';
import { evalDataset, type AdapterRun } from '../src/lib/results/adapter.ts';
import { datasetsIn, datasetShape, symmetryPlanes } from '../src/lib/results/chains.ts';
import type { PlotCtx } from '../src/lib/results/plot-ops.ts';
import { shortcutOffPatch, shortcutPatch, shortcutsOf, type ShortcutId } from '../src/lib/results/shortcuts.ts';
import { pictureAsk, pictureOf, type Picture } from '../src/lib/gfx/dataset-picture.ts';
import { drawnAs, waveValue } from '../src/lib/gfx/wave.ts';

const reg = physicsRegistry(), read = (id: string) => readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8');
async function solveSim(id: string, study?: string): Promise<{ spec: Record<string, unknown>; run: AdapterRun }> {
  const spec = parseYaml(read(id)).data as Record<string, unknown>, st = (spec.studies as Array<{ id: string; physics: string[] }>).find((s) => !study || s.id === study)!;
  const ctx = await prepareRun({ spec, physicsId: st.physics[0]!, studyId: st.id }), type = ctx.spec.physics!.find((p) => p.id === ctx.physicsId)!.type;
  return { spec, run: { key: `${id}:${st.id}`, solution: await registry[type]!.run(ctx), mesh: ctx.mesh, params: resolveParams(spec.params).scope, studies: [st.id], label: '' } };
}
type G = { id: string; data: string; items: Array<{ expr: string }> };
const plotOf = (data: unknown, id: string) => (data as { results: { plots: G[] } }).results.plots.find((p) => p.id === id)!;

async function click(id: string, kind: ShortcutId, group: string | null) {
  const { run } = await solveSim(id);
  const log = await createOpLog(read(id), { registry: reg }), before = log.text;
  const ctx = (): PlotCtx => ({ data: log.data, mesh: run.mesh, sol: run.solution, study: run.studies[0]!, params: run.params as never });
  assert.ok(shortcutsOf(ctx()).includes(kind), `${id}: ${kind} is offered`);
  const r = shortcutPatch(ctx(), kind, group, null);
  assert.ok('patch' in r, JSON.stringify(r));
  // nothing to write when the plot is on the dataset already
  if (!r.patch.length) return { run, log, ctx, r, before };
  const op = await log.apply(r.patch, { actor: 'user' });
  assert.ok(op.validation.ok, op.validation.errors.join('; '));
  assert.deepEqual(op.invalidates, ['plots']);
  return { run, log, ctx, r, before };
}
function picture(data: unknown, run: AdapterRun, ds: string, expr: string, step: number, eigen: boolean, deform: string | null = null): Picture {
  const sh = datasetShape(data, ds), ask = pictureAsk(run.solution, step, expr, sh, [], eigen, deform);
  const p = pictureOf(evalDataset(data, ds, expr, run, { step, more: ask.more }) as never, ask, { label: '', expr, eigen, axisym: sh.axisym });
  assert.ok(!('error' in p), JSON.stringify(p).slice(0, 200));
  return p;
}
const top = (a: ArrayLike<number>) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]!)); return m; };
/** drawn values and shape factor at an instant, as the renderers combine them */
function frame(p: Picture, phase: number) {
  const W = p.ask.wave!, w = p.wave!, at = drawnAs(W, { phase }), n = w.re.length / w.nc;
  return { v: Float64Array.from({ length: n }, (_, i) => waveValue(Array.from(w.re.subarray(w.nc * i, w.nc * (i + 1))), null, at.mode, at.cs)), shape: Math.cos(phase + W.phase0) };
}
function swings(p: Picture, tag: string) {
  const a = frame(p, 0), q = frame(p, Math.PI / 2), b = frame(p, Math.PI);
  assert.equal(p.normalized, true); assert.ok(p.disp && top(p.disp) > 0, tag);
  assert.ok(Math.abs(a.shape - 1) < 1e-12 && Math.abs(b.shape + 1) < 1e-12, `${tag}: the shape goes to both sides`);
  for (let i = 0; i < a.v.length; i += 7) { assert.ok(Math.abs(a.v[i]! - p.values[i]!) < 1e-5, `${tag}: 0 deg is the still picture`); assert.ok(Math.abs(a.v[i]! - b.v[i]!) < 1e-12, `${tag}: a magnitude at 180 deg is that at 0`); assert.ok(q.v[i]! < 1e-12); }
}

test('mirror: planes with their sign, a full bar from an eighth, off again, undo', async () => {
  const { run, log, ctx, r, before } = await click('steel-bar-round', 'mirror', 'u_bend');
  assert.deepEqual(symmetryPlanes(log.data, run.mesh, 'bend').map((p) => [p.axis, p.sign]), [[0, -1], [1, 1], [2, 1]], 'held along x = 0: antisymmetric');
  const d = datasetsIn(log.data).find((x) => x.id === r.dataset)!;
  assert.deepEqual(d.parity, { solid: [-1, 1, 1] });
  const g = plotOf(log.data, 'u_bend');
  assert.equal(g.data, r.dataset, 'the shown plot goes on, on the new dataset');
  const p = picture(log.data, run, r.dataset, g.items[0]!.expr, 1, true);
  swings(p, 'bar');
  // bending: ux is even in x, uz is odd in x
  const c = p.body!, uz = [0, 0], ux = [0, 0];
  for (let i = 0; i < c.pos.length / 3; i++) { const x = c.pos[3 * i]! + c.c0[0], s = x > 0 ? 0 : 1; if (Math.abs(x) < 1e-6 * c.half[0]) continue; uz[s]! += p.disp![3 * i + 2]!; ux[s]! += p.disp![3 * i]!; }
  assert.ok(Math.abs(ux[0]! - ux[1]!) < 1e-4 * Math.abs(ux[0]!), `${ux}`);
  assert.ok(Math.abs(uz[0]! + uz[1]!) < 1e-4 * (Math.abs(uz[0]!) + 1e-30), `${uz}`);
  const off = shortcutOffPatch(ctx(), 'u_bend');
  await log.apply(off.patch, { actor: 'user' });
  assert.equal(plotOf(log.data, 'u_bend').data, 'sol_bend');
  await log.undo({ actor: 'user' }); await log.undo({ actor: 'user' });
  assert.equal(log.text, before);
});

test('revolve: a 3D plot of the shown section, and a mode that swings', async () => {
  const { run, log, r } = await click('egg-in-changing-water', 'revolve', 'lag_map');
  assert.equal(r.dataset, 'whole', 'the dataset that is there is used');
  assert.ok(r.group && plotOf(log.data, r.group).data === 'whole');
  const p = picture(log.data, run, 'whole', 'ht.T_abs', 6, false);
  assert.ok(p.body && Math.abs(top(p.values) - 20) < 1e-6, `${top(p.values)} K at the surface`);
  const s = await solveSim('steel-shell-resonator', 'eig');
  (s.spec as { results: { datasets: unknown[] } }).results.datasets.push({ id: 'rev1', type: 'revolve', data: 'sol_eig', sweep: '360 deg', layers: 32 });
  swings(picture(s.spec, s.run, 'rev1', 'sqrt(solid.u.r^2 + solid.u.z^2)', 3, true), 'shell');
});

test('array: the shown plot moves to the copies; the library line through five wedges has the phase of the cells', async () => {
  const { run, log, r } = await click('anti-reflection-glass-wedges', 'array', null);
  assert.equal(r.dataset, 'cells');
  const v = (e: string) => evalDataset(log.data, 'across', e, run, {}), re = v('w.Ez_re'), im = v('w.Ez_im'), n = re.values!.length, k = (n - 1) / 5;
  assert.equal(n, 401); assert.deepEqual(re.outside, []);
  // exp(-j k0 sin(theta) a) from one cell to the next, theta 24 deg at 600 THz, a = 200 nm
  const th = (2 * Math.PI * 600e12 / 299792458) * Math.sin((24 * Math.PI) / 180) * 200e-9, m = Math.max(top(re.values!), top(im.values!));
  let worst = 0;
  for (let i = 0; i + k < n; i++) { const a = re.values![i]!, b = im.values![i]!; worst = Math.max(worst, Math.hypot(re.values![i + k]! - (a * Math.cos(th) + b * Math.sin(th)), im.values![i + k]! - (b * Math.cos(th) - a * Math.sin(th))) / m); }
  assert.ok(worst < 1e-9, `${worst}`);
});

test('the cut plane of the egg is the solved section at r = hypot(x, 6 mm)', async () => {
  const { spec, run } = await solveSim('egg-in-changing-water');
  const p = picture(spec, run, 'slice', 'ht.T_abs', 6, false), f = p.flat!, sp = spec as { results: { datasets: unknown[] } };
  const at = [0, 500, 1500, 4000, 9000].map((i) => 3 * Math.floor((i % f.d.nT))), pts = at.map((i) => [Math.hypot(f.d.pos[2 * i]! + f.d.c0[0], 6e-3), f.d.pos[2 * i + 1]! + f.d.c0[1]]);
  sp.results.datasets.push({ id: 'same', type: 'cutpoint', data: 'sol', points: pts.map((q) => q.map((x) => `${x * (1 - 1e-7)} m`)) });
  const w = evalDataset(spec, 'same', 'ht.T_abs', run, { step: 6 }).values!;
  at.forEach((i, j) => assert.ok(Math.abs(p.values[i]! - w[j]!) < 2e-3, `${p.values[i]} ${w[j]}`));
  assert.deepEqual(f.axes, ['x', 'z']);
});
