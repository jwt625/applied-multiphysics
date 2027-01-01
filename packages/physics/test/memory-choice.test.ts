// SPDX-License-Identifier: GPL-3.0-or-later
// The memory limit in the choice of a solver (common/memory.ts withinLimit): the analysis that only chooses is not held
// against it, the solver that is used is, and a solver is chosen that fits where there is one. Test numbers throughout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onSymbolic } from '@amp/core/la/sparse';
import type { RunMemory } from '@amp/spec/types';
import { MemoryNeeded, withinLimit, withMemoryEstimate } from '../src/common/memory.ts';
import { boxMesh, nCells } from '../src/common/mesh.ts';
import { solveCavity } from '../src/em3d/index.ts';
import { TwoLevel } from '../src/em3d/twolevel.ts';
import { prepareRun, runStudy } from '../src/index.ts';
import { rect, runSpec, stackSpec } from './em3d-common.ts';

type Any = any;
/** Needs of the run, bytes, read from its refusal at a limit of nothing. */
async function needs(run: (m: RunMemory) => Promise<unknown>): Promise<number> {
  let bytes = 0;
  await assert.rejects(run({ limit: 1, used: 0 }), (e: Any) => { bytes = e.bytes; return e instanceof MemoryNeeded && bytes > 0; });
  return bytes;
}
const text = (x: Any): string => JSON.stringify([x.notes, x.stats]);

/** Conducting cube of 10 mm between two contacts. */
const block = (solver: string, hmax: number): Any => ({ schema: 'amp-spec/0', id: 'b', title: 'b',
  geometry: { dim: 3, features: [{ id: 'b', type: 'box', settings: { size: ['10 mm', '10 mm', '10 mm'], center: ['5 mm', '5 mm', '5 mm'] } }] }, mesh: { size: { hmax: `${hmax} mm` } },
  materials: [{ id: 'm', override: { sigma: '1e6 S/m' }, select: ['dom:b'] }],
  physics: [{ id: 'cur', type: 'currents', select: ['dom:b'], bcs: [{ id: 't', type: 'terminal', select: ['bnd:b.xmax'], settings: { I: '2 A' } }, { id: 'g', type: 'ground', select: ['bnd:b.xmin'] }] }],
  studies: [{ id: 's', type: 'stationary', physics: ['cur'], settings: { solver, precision: 'double' } }] });

test('auto takes the iterative solver where only that fits the limit, says so, and asks only for what it uses', async () => {
  const run = async (solver: string, memory?: RunMemory): Promise<Any> => runStudy({ ...(await prepareRun(block(solver, 0.6))), ...(memory ? { memory } : {}) } as never);
  const direct = await needs((m) => run('direct', m)), iterative = await needs((m) => run('amg-pcg', m));
  const free = await run('auto'), small = await needs((m) => run('auto', m));
  assert.doesNotMatch(text(free), /limit/);
  // in 64 bit the direct factor is the larger one; where neither fits, the smaller is asked for
  assert.ok(direct > 1.1 * iterative, `${direct} ${iterative}`); assert.equal(small, iterative);
  const used = 1e7, one = await run('auto', { limit: iterative + used + 1, used });
  assert.match(one.stats.solver, /amg-pcg/);
  const a = free.scalars, b = one.scalars;
  for (const k of Object.keys(a)) assert.ok(Math.abs(a[k].value - b[k].value) <= 1e-7 * Math.abs(a[k].value), k);
  // the iterative solver chosen by hand is held against the limit too
  await assert.rejects(run('amg-pcg', { limit: iterative + used - 1, used }), MemoryNeeded);
  assert.match((await run('amg-pcg', { limit: 1, used, anyway: true })).stats.solver, /amg-pcg/);
});

/** What the run says and does up to the choice of its solver: `said` ends it. */
async function until(run: (progress: (stage: string, frac: number, msg?: string) => void) => Promise<unknown>, said: RegExp): Promise<string> {
  let heard = '';
  await run((_s, _f, msg) => { if (msg && said.test(msg)) { heard = msg; throw new Error('far enough'); } }).catch((e: Error) => { if (e.message !== 'far enough') throw e; });
  return heard;
}
test('modes of a cavity: auto does not tell of the direct factor that it leaves, and the solver it takes is held against the limit', async () => {
  const sides = ['xmin', 'xmax', 'ymin', 'ymax', 'zmin', 'zmax'].map((x) => `bnd:box.${x}`), mesh = boxMesh({ x: [0, 1], y: [0, 0.8], z: [0, 0.6], nx: 14, ny: 14, nz: 14, cell: 'tet4' }), ones = new Float64Array(nCells(mesh)).fill(1);
  const sizes: number[] = [];
  const go = (solver: 'ams' | 'auto', memory: RunMemory): Promise<string> => until((progress) => withMemoryEstimate({ hint: null, memory }, () => solveCavity({ mesh, order: 2, epsR: ones, muR: ones, pec: sides, nModes: 1, solver, progress }) as never), /AMS-preconditioned/);
  const own = await needs((m) => go('ams', { ...m, limit: 5e8 })), before = onSymbolic((s) => sizes.push(s.n));
  let said = '';
  try { said = await go('auto', { limit: own + 1, used: 0 }); } finally { onSymbolic(before); }
  assert.match(said, /auto: direct factor/); const unknowns = Number(/(\d+) free/.exec(said)![1]);
  // nobody hears of the large factor that was only looked at
  assert.ok(sizes.length > 0 && sizes.every((n) => n < unknowns / 2), `${sizes} ${unknowns}`);
  await assert.rejects(go('auto', { limit: 5e8, used: 0 }), MemoryNeeded);
});

test('the limit moves the choice to the solver that fits, and says why', async () => {
  // only the size of the factor is read
  const sym = { n: 0, nnzA: 0, nnzL: 1e7, nnzLStored: 1e7, maxFront: 0, flops: 1 } as Any;
  const pick = (limit: number, iterative: number, direct: boolean): Promise<Any> => withMemoryEstimate({ hint: null, memory: { limit, used: 1e7 } }, async () => ({ ...withinLimit(sym, iterative, direct) }) as never);
  // the factor needs 1.28e8
  assert.deepEqual(await pick(2e8, 5e7, true), { direct: true, why: '' });
  const other = await pick(1e8, 5e7, true); assert.equal(other.direct, false); assert.match(other.why, /^the direct solver needs about 0\.1 GB, more than the limit of 0\.1 GB in Settings$/);
  assert.equal((await pick(1.5e8, 3e8, false)).direct, true);
  // neither fits: the smaller one
  assert.equal((await pick(1e7, 3e8, true)).direct, true); assert.equal((await pick(1e7, 5e7, true)).direct, false);
  assert.deepEqual(withinLimit(sym, 1, true), { direct: true, why: '' });
});

test('precision: double keeps the factor and the basis of iterative 3D waves in 64 bit, and the record says what was used', async () => {
  const model = (precision: string): Any => { const s = stackSpec({ features: [rect('p', [0, 6], [0, 2])], layers: [['g', 1, ['p']]], hmax: 0.7, f: [10e9, 12e9, 14e9], settings: { solver: 'iterative' }, bcs: [{ id: 'm', type: 'pec', select: ['bnd:p.g.bottom', 'bnd:p.g.top'] },
    ...['left', 'right'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:p.${e}.g`], settings: { mode: 'lumped', direction: 'z', Z0: '150 ohm' } }))] }); s.studies[0].settings.precision = precision; return s; };
  const seen = new Set<string>(), proto = TwoLevel.prototype as Any, { spare, renew } = proto;
  proto.renew = function (): void { renew.call(this); seen.add(`factor ${this.fac.Lr?.constructor.name}`); };
  proto.spare = function (n: number): Any { const r = spare.call(this, n); for (const v of [...r.Vr, ...r.Vi]) seen.add(`basis ${v.constructor.name}`); return r; };
  let auto: Any, double: Any;
  try {
    auto = await runSpec(model('auto')); assert.ok(seen.has('basis Float32Array')); seen.clear();
    double = await runSpec(model('double')); assert.deepEqual([...seen].sort(), ['basis Float64Array', 'factor Float64Array']);
  } finally { Object.assign(proto, { spare, renew }); }
  const r = double.run.precision, a = auto.run.precision;
  assert.deepEqual([r.bits, r.steps, r.start, r.single], [64, 64, 32, 0]);
  assert.equal(a.steps, 32); assert.notEqual(a.bits, 64);
  for (const k of Object.keys(auto.scalars)) assert.ok(Math.abs(auto.scalars[k].value - double.scalars[k].value) < 1e-5 * Math.max(1, Math.abs(auto.scalars[k].value)), k);
});
