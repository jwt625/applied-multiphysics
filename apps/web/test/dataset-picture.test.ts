// SPDX-License-Identifier: GPL-3.0-or-later
// Shortcuts and pictures of derived datasets on real solves (DevLog-087): one click writes ordinary nodes that validate and
// undo; the plot it shows has values; a real mode on the mirrored and revolved body swings to both sides, its magnitude
// going with |cos|; the three library lines and planes read what the solved cell says.
// Run: node --max-old-space-size=1536 --test apps/web/test/dataset-picture.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createOpLog, parseYaml, resolveParams } from '@amp/spec';
import { physicsRegistry, prepareRun, registry, runStudy } from '@amp/physics';
import { datasetProblems, evalDataset, evalNodal, type AdapterRun } from '../src/lib/results/adapter.ts';
import { datasetsIn, datasetShape, symmetryPlanes } from '../src/lib/results/chains.ts';
import { cascadeRemovePatch, drawnOn, type PlotCtx, type QuickView } from '../src/lib/results/plot-ops.ts';
import { changedFields, getAt } from '../src/lib/state/diff.ts';
import { madeBy, shortcutOffPatch, shortcutPatch, shortcutsOf, type ShortcutId } from '../src/lib/results/shortcuts.ts';
import { bentScale, linesWithout, pictureAsk, pictureOf, regionShare, sliceOf, waveOfLength, withSlices, type Picture } from '../src/lib/gfx/dataset-picture.ts';
import { motionScale } from '../src/lib/gfx/motion.ts';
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

test('only the bodies that a view shows: the disk without the air around it', async () => {
  const spec = parseYaml(read('gaas-microdisk-om')).data as Record<string, unknown>, prep = await prepareRun({ spec, physicsId: 'opt', studyId: 'eig', hFactor: 2 });
  const run: AdapterRun = { key: 'disk', solution: await runStudy({ ...prep, physicsId: 'opt' }, {}), mesh: prep.mesh, params: resolveParams(spec.params).scope, studies: ['eig'], label: '' }, all = evalDataset(spec, 'disk_turned', 'opt.E_rphiz.r', run, { step: 0 });
  const dom = run.mesh.entities.domains.map((d) => (d.id === 'dom:disk' ? 1 : 0)), one = evalDataset(spec, 'disk_turned', 'opt.E_rphiz.r', run, { step: 0, bodies: Uint8Array.from(dom) });
  const far = (v: typeof one) => { const P = v.points; let r = 0; for (let i = 0; i < P.length; i += 3) r = Math.max(r, Math.hypot(P[i]!, P[i + 1]!)); return r; };
  const inDisk = run.mesh.cells.domain.map((d) => dom[d]!), npc = run.mesh.cells.conn.length / inDisk.length;
  let r = 0; inDisk.forEach((on, c) => { if (on) for (let k = 0; k < npc; k++) r = Math.max(r, run.mesh.nodes[2 * run.mesh.cells.conn[npc * c + k]!]!); });
  assert.ok(Math.abs(far(one) / r - 1) < 1e-6, `${far(one)} m, the disk ends at ${r} m`);
  assert.ok(far(all) > 1.2 * r);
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
  // the answer says how fast the phase turns from copy to copy: it limits the automatic bend
  assert.ok(Math.abs(re.turn! / (th / 200e-9) - 1) < 1e-9, `${re.turn}`);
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

const quickOf = (run: AdapterRun, f: AdapterRun['solution']['fields'][number], own: string): QuickView => ({ physics: f.physics ?? own, field: f.name, comp: -1, components: f.components, axisym: !!run.mesh.axisym, step: f.step ?? 0, nSteps: run.solution.steps?.values.length ?? 1, unit: '', rule: 'full', log: false, colormap: 'auto', contours: false, levels: 14, wire: false });

test('bend of a body made of copies: 10 % of the solved body, less where a wave turns between the copies', async () => {
  const { spec, run } = await solveSim('steel-bar-round'), u = run.solution.fields.find((f) => f.components === 3 && f.unit === 'm' && (f.step ?? 0) === 0)!, one = motionScale(run.mesh, null, u.data, null, 3), sets = (spec.results as { datasets: unknown[] }).datasets;
  sets.push({ id: 'row', type: 'array', data: 'sol_bend', copies: [5], offsets: [['1 m', '0 m', '0 m']] });
  const row = picture(spec, run, 'row', 'solid.u.x', 0, true), wave = { ...row, turn: 1e6 };
  assert.equal(row.turn, 0); assert.ok(one > 0 && bentScale(row, run.mesh, null) === one);
  assert.ok(bentScale(wave, run.mesh, null) < one);
});

test('colours of a revolved body framed at its region: by area, so many small cells beside a wire do not decide', () => {
  const T = (x: number, h: number) => [x, 0, 0, x + h, 0, 0, x, 0, h], tris = [T(0, 1), T(0.2, 1), T(5, 1), ...Array.from({ length: 50 }, () => T(0.1, 0.01))];
  const V = tris.flatMap((_, i) => { const v = i < 2 ? i + 1 : i === 2 ? 900 : 100; return [v, v, v]; });
  assert.deepEqual(regionShare({ pos: Float32Array.from(tris.flat()), nrm: new Float32Array(0), edges: new Int32Array(0), c0: [0, 0, 0], half: [1, 1, 1] }, V, [0, -1, 2, 1]), { lo: 1, hi: 2 });
  assert.equal(regionShare({ pos: Float32Array.from(tris.flat()), nrm: new Float32Array(0), edges: new Int32Array(0), c0: [0, 0, 0], half: [1, 1, 1] }, V, [0, 8, 2, 9]), null);
});

test('several physics: a shortcut plots the shown field under its own physics, and going back leaves nothing behind', async () => {
  for (const [id, kind] of [['tsv-stress-axisym', 'revolve'], ['die-warpage-3d', 'mirror']] as const) {
    const spec = parseYaml(read(id)).data as Record<string, any>, prep = await prepareRun({ spec, physicsId: 'ht', studyId: 'std1', hFactor: 2 }), run: AdapterRun = { key: id, solution: await runStudy({ ...prep, physicsId: 'ht' }, {}), mesh: prep.mesh, params: resolveParams(spec.params).scope, studies: ['std1'], label: '' };
    const seen = new Set<string>(), log = await createOpLog(read(id), { registry: reg }), ctx = (): PlotCtx => ({ data: log.data, mesh: run.mesh, sol: run.solution, study: 'std1', params: run.params as never });
    for (const f of run.solution.fields) {
      if (!['H1P1', 'H1P2', 'DG0'].includes(f.space) || seen.has(`${f.physics}.${f.name}`)) continue;
      seen.add(`${f.physics}.${f.name}`);
      const was = log.data, r = shortcutPatch(ctx(), kind, null, quickOf(run, f, 'ht')); assert.ok('patch' in r);
      const op = await log.apply(r.patch, { actor: 'user' }); assert.ok(op.validation.ok, op.validation.errors.join());
      const g = plotOf(log.data, r.group!); assert.ok(g.items[0]!.expr.includes(`${f.physics}.${f.name}`), g.items[0]!.expr);
      const p = picture(log.data, run, r.dataset, g.items[0]!.expr, 0, false); assert.ok(p.values.some(Number.isFinite), `${id} ${g.items[0]!.expr}: empty`);
      const off = shortcutOffPatch(ctx(), r.group!, madeBy(was, log.data, null)); assert.equal(off.group, null);
      await log.apply(off.patch, { actor: 'user' }); assert.deepEqual(log.data, was);
      if (seen.size > 1) continue;
      // off, Undo and on again: the plot that came back is used
      await log.undo({ actor: 'user' });
      const again = shortcutPatch(ctx(), kind, null, quickOf(run, f, 'ht')); assert.ok('patch' in again);
      assert.deepEqual([again.patch, again.group], [[], r.group]);
      await log.redo({ actor: 'user' }); assert.deepEqual(log.data, was);
    }
    assert.ok(seen.size > 5 && new Set([...seen].map((x) => x.split('.')[0])).size === 2);
    // what the button wrote stays when it was changed, or when something else reads it
    const r = shortcutPatch(ctx(), kind, null, quickOf(run, run.solution.fields[0]!, 'ht')); assert.ok('patch' in r);
    const was = log.data; await log.apply(r.patch, { actor: 'user' }); const made = madeBy(was, log.data, null), i = datasetsIn(log.data).findIndex((d) => d.id === r.dataset);
    const cut = { op: 'add' as const, path: '/results/datasets/-', value: { id: 'extra', type: 'cutplane', data: r.dataset, point: ['0 m', '0 m', '0 m'], normal: [0, 0, 1] } };
    for (const patch of [[cut], [{ op: 'add' as const, path: `/results/datasets/${i}/label`, value: 'mine' }]]) {
      await log.apply(patch, { actor: 'user' });
      const off = shortcutOffPatch(ctx(), r.group!, made); assert.deepEqual(off.removed, [r.group]);
      await log.apply(off.patch, { actor: 'user' }); assert.ok(datasetsIn(log.data).some((d) => d.id === r.dataset));
      await log.undo({ actor: 'user' }); await log.undo({ actor: 'user' });
    }
    assert.deepEqual(shortcutOffPatch(ctx(), r.group!, []).removed, [], 'after a reload nothing is known, nothing goes');
    await log.undo({ actor: 'user' }); assert.deepEqual(log.data, was);
  }
});

test('deleting any kind of result item, Undo and Redo: the model comes back, and the open node can name what changed', async () => {
  const log = await createOpLog(read('egg-in-changing-water'), { registry: reg }), kinds = new Set<string>();
  const all = (d: unknown) => ['datasets', 'evaluations', 'tables', 'plots'].flatMap((sec) => ((getAt(d, `/results/${sec}`) ?? []) as Array<{ items?: unknown[] }>).flatMap((n, i) => [`/results/${sec}/${i}`, ...(n.items ?? []).map((_, j) => `/results/${sec}/${i}/items/${j}`)]));
  for (const ptr of all(log.data)) {
    const was = log.data, n = getAt(was, ptr) as { type?: string }, up = [ptr, ptr.replace(/\/\d+$/, ''), ptr.replace(/\/items\/\d+$/, ''), '/results', '/results/datasets', '/results/evaluations', '/results/tables', '/results/plots'];
    const looks = (a: unknown, b: unknown) => up.forEach((p) => { const x = getAt(a, p), y = getAt(b, p); if (x !== undefined && y !== undefined) changedFields(p, x, y); });
    const op = await log.apply(cascadeRemovePatch(was, ptr).patch, { actor: 'user' }), gone = log.data; assert.ok(op.validation.ok, op.validation.errors.join()); looks(was, gone);
    await log.undo({ actor: 'user' }); assert.deepEqual(log.data, was); looks(gone, log.data);
    await log.redo({ actor: 'user' }); assert.deepEqual(log.data, gone); looks(was, gone);
    await log.undo({ actor: 'user' }); kinds.add(`${ptr.split('/')[2]}:${n.type ?? ''}:${ptr.includes('/items/')}`);
  }
  assert.ok(kinds.size >= 8, [...kinds].join());
});

test('copies that overlap are named once there is a mesh; a cut along a border says whose values it shows', async () => {
  const { spec, run } = await solveSim('kirsch-plate'), W = (spec.params as { W: { value: number } }).W.value, ds = (spec.results as { datasets: unknown[] }).datasets;
  const n = ds.length; ds.push({ id: 'ok', type: 'array', data: 'sol_std1', copies: [3], offsets: [['W/2', '0 m']], phase: 'off' }, { id: 'bad', type: 'array', data: 'sol_std1', copies: [3], offsets: [['0.49*W', '0 m']], phase: 'off' }, { id: 'later', type: 'mirror', data: 'sol_std1', planes: [{ normal: [1, 0] }] });
  const p = datasetProblems(spec, run.mesh, run.params); assert.deepEqual(p.map((x) => [x.index, x.id]), [[n + 1, 'bad']]); assert.match(p[0]!.message, /overlap/); assert.ok(W > 0);
  const e = await solveSim('egg-in-changing-water');
  assert.deepEqual(datasetProblems(e.spec, e.run.mesh, e.run.params), []);
});

test('a mirrored body of a driven solid: shape and stress belong to one moment, also when it moves', () => {
  const vec = (name: string, k: number) => ({ name, physics: 's', space: 'H1P1', unit: 'm', components: 3, data: Float64Array.of(k, 0, 0) }), sig = (name: string) => ({ name, physics: 's', space: 'DG0', unit: 'Pa', components: 1, data: Float64Array.of(1) });
  const sol = { fields: [vec('u_re', 1), vec('u_im', 5), sig('sxx_re'), sig('sxx_im')] } as unknown as Parameters<typeof pictureAsk>[0], shape = { kind: 'domain', dim: 3, embed: 3, axisym: false, arrayed: false, revolved: false } as unknown as Parameters<typeof pictureAsk>[3];
  for (const [part, phase] of [['re', 0], ['im', -Math.PI / 2]] as const) for (const deform of [`s.u_${part}`, null]) {
    const a = pictureAsk(sol, 0, `s.sxx_${part}`, shape, ['s'], false, deform);
    assert.equal(a.move!.re.name, 'u_re'); assert.equal(a.move!.im!.name, 'u_im'); assert.equal(a.move!.phase, phase);
    // the animation starts at the phase 0 of the drawn part
    assert.ok(Math.abs(Math.sin((a.move!.phase - a.wave!.phase0) / 2)) < 1e-12, `${a.wave!.phase0}`);
  }
});

test('a vector length written out moves over one period: the length of the real vector at the instant, zero at the neutral position', async () => {
  const { spec, run } = await solveSim('silicon-cantilever-vibration'), F = run.solution.fields, n = run.solution.steps!.values.length, expr = 'sqrt(solid.u.x^2 + solid.u.y^2 + solid.u.z^2)';
  assert.ok(n > 1);
  for (const step of [0, n - 1]) {
    const w = waveOfLength(expr, F, step, true, n)!, still = evalNodal(spec, expr, run, { step }).values!, peak = top(still);
    assert.equal(w.parts.length, 3); assert.equal(w.parts[0]!.re.step, step);
    for (const deg of [0, 60, 90, 180, 240]) {
      const at = drawnAs(w, { phase: (deg * Math.PI) / 180 });
      assert.equal(at.mode, 'norm');
      for (let i = 0; i < still.length; i += 5) assert.ok(Math.abs(waveValue(w.parts.map((p) => p.re.data[p.re.components * i + p.k]!), null, at.mode, at.cs) - Math.abs(Math.cos((deg * Math.PI) / 180)) * still[i]!) < 1e-12 * peak, `step ${step}, ${deg} deg`);
    }
  }
  // not a plain length of a whole vector, or no mode: as before
  for (const e of ['solid.u.x', 'sqrt(solid.u.x^2 + solid.u.y^2)', '2*sqrt(solid.u.x^2 + solid.u.y^2 + solid.u.z^2)', 'sqrt(solid.u.x^2 + solid.u.y^2 + solid.v.z^2)', 'sqrt(solid.u.x^2 + solid.u.x^2 + solid.u.z^2)']) assert.equal(waveOfLength(e, F, 0, true, n), null, e);
  assert.equal(waveOfLength(expr, F, 0, false, n), null);
  // complex vector: both parts go along
  const re = { ...F.find((f) => f.name === 'u' && f.step === 0)!, name: 'u_re' }, im = { ...re, name: 'u_im', data: re.data.map((x) => 2 * x) }, c = waveOfLength('sqrt(solid.u_re.x^2 + solid.u_re.y^2 + solid.u_re.z^2)', [re, im], 0, false, n)!;
  assert.ok(c.parts.every((p) => p.im === im));
});

test('slices through a mirrored body: on their planes, in both halves, hidden bodies left out', async () => {
  const big = 'flat-guide-round-tube';
  const spec = parseYaml(read(big)).data as Record<string, any>;
  // coarse cells: the check is on the drawing, not on the field
  const ctx = await prepareRun({ spec, physicsId: 'em', studyId: 's', hFactor: 2.5 } as Parameters<typeof prepareRun>[0]), sol = await runStudy(ctx, { studyId: 's' }) as AdapterRun['solution'];
  const run: AdapterRun = { key: 'cut', solution: sol, mesh: ctx.mesh, params: resolveParams(spec.params).scope, studies: ['s'], label: '' };
  const g = spec.results.plots.find((p: G) => p.data === 'whole'), expr = 'em.E_re.z', p0 = picture(spec, run, 'whole', expr, 0, false), sh = datasetShape(spec, 'whole');
  assert.ok(drawnOn(spec, g.data, 'slice') && !drawnOn(spec, g.data, 'arrow'));
  const c = p0.body!.c0, h = p0.body!.half, mirror = spec.results.datasets.find((d: { id: string }) => d.id === 'whole').planes[0].normal.findIndex((x: unknown) => Math.abs(Number(x)) > 0.5), k = (mirror + 1) % 3, n = [0, 0, 0].map((_, i) => (i === k ? 2 : 0));
  const at = [c[k]! + 0.13 * h[k]!, c[k]! - 0.21 * h[k]!], m = withSlices(spec, 'whole', n, at), ask = pictureAsk(sol, 0, expr, sh, [], false, null);
  const v = evalDataset(m.data, m.id, expr, run, { step: 0, more: ask.more }) as never as Parameters<typeof sliceOf>[0], cut = sliceOf(v, p0, ask, null)!;
  assert.ok(cut.pos.length > 900);
  let near = 0, far = 0;
  for (let i = 0; i < cut.val.length; i++) {
    const x = cut.pos[3 * i + k]! + c[k]!;
    assert.ok(Math.min(...at.map((d) => Math.abs(x - d))) < 1e-5 * h[k]!, 'on a plane that was asked for');
    if (cut.pos[3 * i + mirror]! > 0.05 * h[mirror]!) near++; else if (cut.pos[3 * i + mirror]! < -0.05 * h[mirror]!) far++;
    assert.ok(Math.abs(cut.val[i]! - cut.wave!.re[cut.wave!.nc * i]!) <= 1e-5 * top(cut.val), 'the still picture is the real part of the wave');
  }
  assert.ok(near > 100 && far > 100 && Math.abs(near - far) < 0.2 * near, 'both halves');
  assert.equal(sliceOf(v, p0, ask, new Uint8Array(ctx.mesh.entities.domains.length))!.pos.length, 0);
  const other = sliceOf(v, p0, null, null)!; assert.equal(other.disp, null); assert.equal(other.wave, undefined);
});

test('the line on a mirror plane can be hidden: both copies of that boundary go, every other line stays', async () => {
  const { spec, run } = await solveSim('sound-source-in-graded-air', 's');
  const v = evalDataset(spec, 'whole', 'ac.p_abs', run), P = v.picture!, off = new Set(run.mesh.entities.boundaries.flatMap((b, i) => (b.id === 'bnd:half.left' || b.id.startsWith('bnd:half.left') ? [i] : [])));
  assert.equal(off.size > 0, true);
  const onPlane = (L: Float64Array) => { let n = 0; for (let i = 0; i < L.length; i += 4) if (Math.abs(L[i]!) < 1e-9 && Math.abs(L[i + 2]!) < 1e-9) n++; return n; };
  const kept = linesWithout(P.lines, 4, P.boundary, off);
  assert.ok(onPlane(P.lines) > 0);
  assert.equal(onPlane(kept), 0);
  assert.equal((P.lines.length - kept.length) / 4, onPlane(P.lines));
  assert.equal(linesWithout(P.lines, 4, P.boundary, null), P.lines);
});

test('a mode on a mirrored body has the colour scale of the solved part; with a stated range it keeps the values of the solver', () => {
  const ask = { wave: null, move: null, more: [], waveIm: false, moveIm: false, comps: 3 };
  // drawn surface of the body: the largest value, 4, lies inside the solved part and is not on it
  const v = { id: 'whole', type: 'mirror', dim: 3, points: new Float64Array(9), values: Float64Array.of(1, 2, 3), unit: 'V/m', siUnit: 'V/m', continuous: true, step: 0, body: { normal: new Float32Array(9), edges: new Int32Array(0) } };
  const of = (o: object): Picture => { const p = pictureOf(v as never, ask as never, { label: '', expr: '', eigen: true, axisym: false, ...o }); assert.ok(!('error' in p)); return p; };
  const near = (p: Picture, want: number[]) => want.forEach((w, i) => assert.ok(Math.abs(p.values[i]! - w) < 1e-6, `${p.values[i]} for ${w}`));
  const solved = of({ top: 4 }); near(solved, [0.25, 0.5, 0.75]); assert.ok(solved.whole && solved.unit === '');
  const alone = of({ peak: 5 }); near(alone, [0.2, 0.4, 0.6]); assert.ok(!alone.whole);
  const stated = of({ eigen: false }); near(stated, [1, 2, 3]); assert.equal(stated.unit, 'V/m');
});
