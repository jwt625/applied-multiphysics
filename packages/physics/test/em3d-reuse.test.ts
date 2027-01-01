// SPDX-License-Identifier: GPL-3.0-or-later
// Sweeps of the driven 3D waves that start from solved fields and keep factors (em3d/start.ts, reuse.ts, iterate.ts, keep.ts):
// a frequency alone, in a list and in a parametric sweep gives the same numbers; the order of the list stays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { besideFrequency, onlyFrequency, topFrequency } from '@amp/spec/frequency-only';
import { FactorRule, solveOrder } from '../src/em3d/reuse.ts';
import { LEAN } from '../src/em3d/solver.ts';
import { KEPT_FIELDS } from '../src/em3d/start.ts';
import type { RunMemory } from '@amp/spec/types';
import { SweepStore, prepareRun, runStudy } from '../src/index.ts';
import { rect, runSpec, stackSpec } from './em3d-common.ts';

type Any = any;
const GHz = [10, 13, 16, 19, 22, 25, 28].map((v) => v * 1e9);
/** Line between two plates with a stub, two lumped ports, one side open, a wall with loss. */
const line = (solver: string, f: number | number[], h = 0.6): Any => stackSpec({ features: [rect('p', [0, 6], [0, 1]), rect('s', [2, 3], [1, 2.5]), rect('o', [0, 6], [-1, 0])], layers: [['g', 0.4, ['p', 's', 'o']]], hmax: h, f, settings: { solver },
  materials: [{ id: 'fill', select: ['dom:p', 'dom:s'], override: { eps_r: { value: 4.5, unit: '1' }, sigma: { value: 0.05, unit: 'S/m' } } }, { id: 'air', select: ['dom:o'], override: { eps_r: { value: 1, unit: '1' } } }],
  bcs: [{ id: 'm', type: 'pec', select: ['p', 's', 'o'].flatMap((n) => [`bnd:${n}.g.bottom`, `bnd:${n}.g.top`]).concat('bnd:s.top.g') }, { id: 'open', type: 'scattering', select: ['bnd:o.bottom.g'] }, { id: 'wall', type: 'impedance', select: ['bnd:s.left.g'], settings: { sigma: '1e4 S/m' } },
    ...['left', 'right'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:p.${e}.g`], settings: { mode: 'lumped', direction: 'z', Z0: '150 ohm' } }))] });
/** The same with the frequency as a parameter that nothing else reads. */
const withParam = (solver: string, f: number): Any => { const s = line(solver, 1); s.params = { f0: { value: f, unit: 'Hz' }, twice: '2*f0' }; s.studies[0].settings.values = ['f0']; return s; };
const same = (a: Any, b: Any, tell: string): void => {
  for (const [k, x] of Object.entries(a) as Array<[string, { value: number }]>) { const d = Math.abs(x.value - b[k].value); assert.ok(d < 1e-5 * Math.max(1, Math.abs(x.value)), `${tell} ${k}: ${x.value} ${b[k].value}`); }
};
const alone = new Map<string, Any>();
const single = async (solver: string, f: number): Promise<Any> => { const k = `${solver} ${f}`; if (!alone.has(k)) alone.set(k, (await runSpec(line(solver, f))).scalars); return alone.get(k); };

for (const solver of ['iterative', 'direct']) test(`a list of frequencies gives the numbers of each alone, in the order asked (${solver})`, async () => {
  const told: number[] = [], spec = line(solver, GHz), ctx = await prepareRun(spec);
  const sol = await runStudy({ ...ctx, progress: (_s: string, _f: number, _m?: string, more?: Any) => { if (more?.step) told.push(more.step.k); } } as never) as Any;
  assert.deepEqual([...told].sort((a, b) => a - b), GHz.map((_, i) => i));
  const names = Object.keys(sol.scalars).filter((k) => /^freq_/.test(k));
  assert.deepEqual(names.map((k) => sol.scalars[k].value), GHz);
  assert.deepEqual(sol.wave3d.perFrequency.map((r: Any) => r.f), GHz);
  const steps = sol.fields.filter((x: Any) => x.name === sol.fields[0].name && x.component === sol.fields[0].component).map((x: Any) => x.step);
  assert.deepEqual(steps, [...steps].sort((a, b) => a - b));
  for (const [i, f] of GHz.entries()) same(await single(solver, f), Object.fromEntries(Object.entries(sol.scalars).filter(([k]) => k.endsWith(`_${i}`)).map(([k, v]) => [k.slice(0, -`_${i}`.length), v])), `${f}`);
});

for (const solver of ['iterative', 'direct']) test(`points of a parametric sweep that hand on mesh and solver give the numbers, notes and size of each alone (${solver})`, async () => {
  const store = new SweepStore();
  // prepareRun states how a mesh was made only when it makes it, and keeps the last meshes of the process
  const notes = (c: Any): string[] => c.notes.filter((n: string) => !n.startsWith('mesh: layer stack'));
  for (const f of GHz.slice(0, 4)) {
    const ctx = await prepareRun({ spec: withParam(solver, f), store }), b = await runStudy(ctx as never) as Any;
    const own = await prepareRun(withParam(solver, f)), a = await runStudy(own as never) as Any;
    same(a.scalars, b.scalars, `${f}`); assert.deepEqual(Object.keys(b.scalars), Object.keys(a.scalars));
    assert.deepEqual(notes(ctx), notes(own)); assert.deepEqual(notes(b), notes(a)); assert.equal(b.stats.dof, a.stats.dof); assert.equal(ctx.mesh.hash, own.mesh.hash);
    // a worker sends the fields away with their memory: the next point must not need it
    structuredClone(0, { transfer: [...new Set(b.fields.map((x: Any) => x.data.buffer as ArrayBuffer))] as ArrayBuffer[] });
    assert.ok(b.stats.residual <= (solver === 'direct' ? 1e-11 : 1.05e-6));
  }
  assert.equal(store.reused, 3);
  // another model in between: nothing of the first is used
  const other = withParam(solver, GHz[0]!); other.mesh.size.hmax = '0.9 mm';
  const ctx = await prepareRun({ spec: other, store }), b = await runStudy(ctx as never) as Any, a = await runStudy(await prepareRun(other) as never) as Any;
  assert.equal(store.reused, 3); assert.equal(b.stats.dof, a.stats.dof); same(a.scalars, b.scalars, 'other model');
});

test('with little memory for fields the sweep lets some go, says so and gives the same numbers', async () => {
  const most = KEPT_FIELDS.bytes;
  const full = await runSpec(line('iterative', GHz));
  KEPT_FIELDS.bytes = 24 * full.stats.dof * 3.5;
  try {
    const few = await runSpec(line('iterative', GHz));
    same(full.scalars, few.scalars, 'little memory'); assert.match((few.notes ?? []).join(' '), /fields of earlier frequencies/); assert.doesNotMatch((full.notes ?? []).join(' '), /fields of earlier frequencies/);
  } finally { KEPT_FIELDS.bytes = most; }
});

test('a run above the memory limit takes the leaner way, says so and gives the same numbers; where that is not enough it asks first', async () => {
  type Solver = { way: { fields: number }; iterative: boolean; footprint(way?: unknown): number };
  const at = (store: SweepStore): Solver => (store as unknown as { solver: Solver }).solver;
  const sweep = async (solver: string, memory?: RunMemory): Promise<{ sols: Any[]; s: Solver }> => {
    const store = new SweepStore(GHz[3]), sols: Any[] = [];
    for (const f of GHz.slice(0, 4)) sols.push(await runStudy({ ...(await prepareRun({ spec: withParam(solver, f), store })), ...(memory ? { memory } : {}) } as never));
    assert.equal(store.reused, 3); return { sols, s: at(store) };
  };
  const notes = (x: Any): string => (x.notes ?? []).join(' ');
  const fast = await sweep('iterative'), much = fast.s.footprint(), little = fast.s.footprint(LEAN), used = 3e8;
  assert.ok(little < much);
  const roomy = await sweep('iterative', { limit: much + used + 1, used });
  assert.equal(roomy.s.way, fast.s.way); assert.doesNotMatch(notes(roomy.sols[0]), /limit/);
  const lean = await sweep('iterative', { limit: (much + little) / 2 + used, used });
  assert.equal(lean.s.way, LEAN);
  lean.sols.forEach((x, i) => { same(fast.sols[i].scalars, x.scalars, 'leaner way'); assert.match(notes(x), /^(?=.*fastest way needs about [\d.]+ GB, more than the limit of [\d.]+ GB in Settings)/); });
  const none = { limit: little / 2, used };
  await assert.rejects(sweep('iterative', none), (e: Any) => e.memory === true && /^this run needs about [\d.]+ GB of memory, more than the limit of [\d.]+ GB in Settings$/.test(e.message));
  const anyway = await sweep('iterative', { ...none, anyway: true });
  anyway.sols.forEach((x, i) => same(fast.sols[i].scalars, x.scalars, 'allowed'));
  // the direct solver passes the limit: the iterative one is taken where nothing else was asked for
  assert.equal((await sweep('auto', { limit: 1e12, used })).s.iterative, false);
  const other = await sweep('auto', { ...none, anyway: true });
  assert.equal(other.s.iterative, true); other.sols.forEach((x, i) => same(fast.sols[i].scalars, x.scalars, 'other solver'));
});

test('order of a sweep: ends, middle, halves, every index once', () => {
  assert.deepEqual(solveOrder(1), [0]); assert.deepEqual(solveOrder(2), [0, 1]); assert.deepEqual(solveOrder(3), [0, 2, 1]);
  assert.deepEqual(solveOrder(9).slice(0, 3), [0, 8, 4]);
  for (const n of [4, 7, 12, 33]) assert.deepEqual([...solveOrder(n)].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i));
});

test('a factor is kept near its frequency and made anew far from it', () => {
  const r = new FactorRule(1e10, 2e7, 4e6, 1);
  assert.ok(r.fresh && r.renew(1, 1)); r.made(1); r.learn(1, 6, 48);
  assert.equal(r.renew(1.001, 6), false); assert.equal(r.renew(1.5, 6), true);
  // 50 steps for 3 of 6 digits: go on; for a tenth of a digit: a new one
  assert.equal(r.worse(3, 50, 3), false); assert.equal(r.worse(0.1, 50, 5.9), true); assert.equal(r.worse(0, 50, 6), true);
});

test('a parameter that only sets the frequency is told from one that the mesh or a condition reads', () => {
  const s = withParam('auto', 1e10), on = (p: string[], d = s): boolean => onlyFrequency(d, 'fd', p);
  assert.equal(on(['f0']), true); assert.equal(on(['f0', 'twice']), true); assert.equal(onlyFrequency(s, 'none', ['f0']), false); assert.equal(on([]), false);
  const wide = structuredClone(s); wide.params.lam = '3e8/f0'; wide.mesh.size.hmax = 'lam/10'; assert.equal(on(['f0'], wide), false); assert.equal(on(['twice'], wide), true);
  const port = structuredClone(s); port.physics[0].bcs.at(-1).settings.Z0 = { value: 'twice', unit: 'ohm' }; assert.equal(on(['f0'], port), false);
  const label = structuredClone(s); label.title = 'sweep of f0'; label.materials[0].note = 'at f0'; assert.equal(on(['f0'], label), true);
  const next = structuredClone(s); next.params.f0.value = 2e10; assert.equal(besideFrequency(s, 'fd'), besideFrequency(next, 'fd')); assert.notEqual(besideFrequency(s, 'fd'), besideFrequency(wide, 'fd'));
});

test('the highest frequency of a sweep: values, wavelengths, what does not resolve is left out', () => {
  const m = (f: unknown): Any => { const s = withParam('auto', 1e10); s.params.f0 = f; return s; };
  assert.equal(topFrequency(['3 GHz', '12 GHz', 'nothing * 2', '7 GHz'].map(m), 'fd'), 12e9);
  const w = m('3 GHz'); w.studies[0].settings = { wavelengths: ['1.5 um', '1.3 um'] };
  assert.ok(Math.abs(topFrequency([w], 'fd') / (299792458 / 1.3e-6) - 1) < 1e-12);
  assert.equal(topFrequency([w, null, {}], 'other'), 0);
});
