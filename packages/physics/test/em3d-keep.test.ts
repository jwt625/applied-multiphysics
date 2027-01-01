// SPDX-License-Identifier: GPL-3.0-or-later
// A sweep keeps one solver for each set of equations (em3d/keep.ts): two wave physics in one study, and the same physics
// after a change of the model, give the numbers of a solve that keeps nothing, at the first point and at the later ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { RunMemory } from '@amp/spec/types';
import { SweepStore, prepareRun, runStudy } from '../src/index.ts';
import { rect, stackSpec } from './em3d-common.ts';

type Any = any;
const GHz = [14e9, 20e9, 26e9], SOLVERS = ['iterative', 'direct'];
/** Line between two plates with a shorted stub, an open side and a wall with loss; the frequency is a parameter. */
const line = (solver: string, f: number): Any => {
  const s = stackSpec({ features: [rect('p', [0, 6], [0, 1]), rect('s', [2, 3], [1, 2.5]), rect('o', [0, 6], [-1, 0])], layers: [['g', 0.4, ['p', 's', 'o']]], hmax: 0.8, f, settings: { solver },
    materials: [{ id: 'fill', select: ['dom:p', 'dom:s'], override: { eps_r: { value: 4.5, unit: '1' }, sigma: { value: 0.05, unit: 'S/m' } } }, { id: 'air', select: ['dom:o'], override: { eps_r: { value: 1, unit: '1' } } }],
    bcs: [{ id: 'm', type: 'pec', select: ['p', 's', 'o'].flatMap((n) => [`bnd:${n}.g.bottom`, `bnd:${n}.g.top`]).concat('bnd:s.top.g') }, { id: 'open', type: 'scattering', select: ['bnd:o.bottom.g'] }, { id: 'wall', type: 'impedance', select: ['bnd:s.left.g'], settings: { sigma: '1e4 S/m' } },
      ...['left', 'right'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:p.${e}.g`], settings: { mode: 'lumped', direction: 'z', Z0: '150 ohm' } }))] });
  s.params = { f0: { value: f, unit: 'Hz' } }; s.studies[0].settings.values = ['f0']; return s;
};
const bc = (p: Any, id: string): Any => p.bcs.find((b: Any) => b.id === id);
/** What can differ between two physics on one mesh, or change inside a sweep. */
const CHANGES: Record<string, (p: Any) => void> = {
  'a conductor less': (p) => { bc(p, 'm').select = bc(p, 'm').select.filter((x: string) => x !== 'bnd:s.top.g'); },
  'a body less': (p) => { p.select = ['dom:p', 'dom:s']; p.bcs = p.bcs.filter((b: Any) => b.id !== 'open'); bc(p, 'm').select = bc(p, 'm').select.filter((x: string) => !x.startsWith('bnd:o.')); },
  'first order': (p) => { p.settings.order = 1; },
  'a closed side': (p) => { p.bcs = p.bcs.filter((b: Any) => b.id !== 'open'); },
  'a matched layer': (p) => { p.bcs = p.bcs.filter((b: Any) => b.id !== 'open'); p.bcs.push({ id: 'layer', type: 'pml', select: ['dom:o'] }); },
  'a wall with more loss': (p) => { bc(p, 'wall').settings.sigma = '10 S/m'; },
  'a port less': (p) => { p.bcs = p.bcs.filter((b: Any) => b.id !== 'p2'); },
  'ports of another impedance': (p) => { for (const id of ['p1', 'p2']) bc(p, id).settings.Z0 = '50 ohm'; },
};
/** The iterative solver takes second order only. */
const changes = (solver: string): Array<[string, (p: Any) => void]> => Object.entries(CHANGES).filter(([k]) => solver === 'direct' || k !== 'first order');
const solve = async (spec: Any, o: { store?: SweepStore; physicsId?: string; memory?: RunMemory; told?: number[] } = {}): Promise<Any> => {
  const ctx = await prepareRun({ spec, ...(o.store ? { store: o.store } : {}), ...(o.physicsId ? { physicsId: o.physicsId } : {}) });
  return runStudy({ ...ctx, ...(o.memory ? { memory: o.memory } : {}), progress: (_s: string, _f: number, _m?: string, more?: Any) => { if (more?.bytes) o.told?.push(more.bytes); } } as never);
};
const faults = (a: Any, b: Any, tell: string): string[] => Object.entries(a.scalars as Record<string, { value: number }>).flatMap(([k, x]) => {
  const y = b.scalars[k]?.value; return Math.abs(x.value - y) < 1e-5 * Math.max(1, Math.abs(x.value)) ? [] : [`${tell} ${k}: ${x.value} alone, ${y} in the sweep`]; });
/** The model with a second wave physics, changed by `change`. */
const withSecond = (solver: string, f: number, change: (p: Any) => void): Any => {
  const s = line(solver, f), p = structuredClone(s.physics[0]); change(p); p.id = 'em2'; for (const b of p.bcs) b.id += 'b';
  s.physics.push(p); s.studies[0].physics = ['em', 'em2']; return s;
};

for (const solver of SOLVERS) for (const [name, change] of changes(solver)) test(`two wave physics in one study, the second with ${name}: each gives its own numbers (${solver})`, async () => {
  const store = new SweepStore(Math.max(...GHz)), bad: string[] = [];
  for (const f of GHz) { const s = withSecond(solver, f, change); bad.push(...faults(await solve(s), await solve(s, { store }), `${f / 1e9} GHz`)); }
  assert.deepEqual(bad, []); assert.equal(store.reused, 2 * (GHz.length - 1)); assert.equal(store.size, 2);
});

for (const solver of SOLVERS) test(`the same model solved for one physics and then for the other (${solver})`, async () => {
  const store = new SweepStore(Math.max(...GHz)), bad: string[] = [];
  for (const f of GHz) for (const id of ['em', 'em2']) {
    const s = withSecond(solver, f, CHANGES['a conductor less']!); s.studies[0].physics = [id];
    bad.push(...faults(await solve(s, { physicsId: id }), await solve(s, { store, physicsId: id }), `${id} ${f / 1e9} GHz`));
  }
  assert.deepEqual(bad, []);
});

for (const solver of SOLVERS) test(`a model that changes inside a sweep in more than the frequency (${solver})`, async () => {
  const store = new SweepStore(Math.max(...GHz)), bad: string[] = [], all: Record<string, (s: Any) => void> = {
    ...Object.fromEntries(changes(solver).map(([k, c]) => [k, (s: Any) => c(s.physics[0])])), 'another material': (s) => { s.materials[0].override.eps_r.value = 7; } };
  for (const [name, change] of Object.entries(all)) for (const [f, changed] of [[GHz[0]!, false], [GHz[1]!, true], [GHz[2]!, true]] as const) {
    const s = line(solver, f); if (changed) change(s);
    bad.push(...faults(await solve(s), await solve(s, { store }), `${name} ${f / 1e9} GHz`));
  }
  assert.deepEqual(bad, []); assert.equal(store.reused, Object.keys(all).length);
});

for (const solver of SOLVERS) test(`a library material that changes with the frequency is read anew at every point (${solver})`, async () => {
  // a silicon bar of 1.2 um between two ports, at 150 to 250 THz
  const model = (f: number): Any => { const um = 1e-3, s = stackSpec({ features: [rect('p', [0, 1.2 * um], [0, 0.3 * um])], layers: [['g', 0.2 * um, ['p']]], hmax: 0.1 * um, f, settings: { solver }, materials: [{ id: 'si', select: ['dom:p'], ref: 'materials/silicon', T: '300 K', override: { mu_r: { value: 1, unit: '1' } } }],
    bcs: [{ id: 'm', type: 'pec', select: ['bnd:p.g.bottom', 'bnd:p.g.top'] }, ...['left', 'right'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:p.${e}.g`], settings: { mode: 'lumped', direction: 'z', Z0: '150 ohm' } }))] });
    s.params = { f0: { value: f, unit: 'Hz' } }; s.studies[0].settings.values = ['f0']; return s; };
  const store = new SweepStore(2.5e14), bad: string[] = [], eps = new Set<string>();
  for (const f of [1.5e14, 2e14, 2.5e14]) {
    const s = model(f); eps.add(JSON.stringify((await prepareRun(s)).materials.si));
    bad.push(...faults(await solve(s), await solve(s, { store }), `${f / 1e12} THz`));
  }
  assert.equal(eps.size, 3); assert.deepEqual(bad, []); assert.equal(store.reused, 2);
});

test('the memory of all kept solvers is counted, and only those within the limit are kept', async () => {
  const run = async (memory?: RunMemory): Promise<{ store: SweepStore; told: number[]; sols: Any[] }> => {
    const store = new SweepStore(Math.max(...GHz)), told: number[] = [], sols: Any[] = [];
    for (const f of GHz) sols.push(await solve(withSecond('iterative', f, CHANGES['a conductor less']!), { store, told, ...(memory ? { memory } : {}) }));
    return { store, told, sols };
  };
  const both = await run(), s = both.store.last!, all = s.footprint(), own = all - s.beside;
  assert.equal(both.store.size, 2); assert.ok(s.beside >= s.held / 2, `${s.beside} ${s.held}`);
  assert.equal(both.told.length, 2 * GHz.length); assert.equal(both.told.at(-1), all);
  // the first physics already tells of the second one that comes
  assert.ok(both.told[0]! > own, `${both.told[0]} ${own}`);
  const used = 3e8, limit = own + s.beside / 2 + used, one = await run({ limit, used });
  assert.equal(one.store.size, 1); assert.equal(one.store.reused, 0);
  for (const b of one.told) assert.ok(b + used <= limit, `${b + used} ${limit}`);
  one.sols.forEach((x, i) => assert.deepEqual(faults(both.sols[i], x, 'one solver kept'), []));
  const roomy = await run({ limit: 2 * all + used, used });
  assert.equal(roomy.store.size, 2); assert.equal(roomy.store.reused, both.store.reused);
});
