// SPDX-License-Identifier: GPL-3.0-or-later
// Memory that a sweep of the driven 3D waves says it takes (DrivenSolver.footprint): the page starts as many workers as fit
// by this number, so it must not lie below what a worker takes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAST, LEAN, runBytes } from '../src/em3d/solver.ts';
import { SweepStore, prepareRun, runStudy } from '../src/index.ts';
import { rect, stackSpec } from './em3d-common.ts';

// Measured 2027-01-01 in the built page (Chrome 159 without a window, library meshes, frequency sweep of the model from Compute): largest
// memory of the process of the page as macOS counts it (`footprint`), MB, sampled every 3 s, one run each. The page itself has 300 MB of it
// (PAGE_OWN in the web app), the rest is that of its workers. Sizes as in SolverSize. DevLog/lanes/2026-12-31-elimination-orders.md.
const PAGE = 300, MEASURED = [
  { model: 'half-wave-dipole', way: FAST, workers: 2, page: 1213, iterative: false, unknowns: 43586, stored: 216282496, answers: 0, work: 35967680, idle: 0, matrix: 49718704, slots: 10880000, before: 0 },
  { model: 'flat-guide-round-tube', way: FAST, workers: 1, page: 1834, iterative: false, unknowns: 88202, stored: 444498944, answers: 0, work: 98749504, idle: 0, matrix: 93713648, slots: 24883200, before: 0 },
  { model: 'coax-to-wr10-launcher', way: FAST, workers: 1, page: 999, iterative: true, unknowns: 130318, stored: 73498840, answers: 297976, work: 20802324, idle: 20802324, matrix: 134938624, slots: 36777600, before: 0 },
  { model: 'slot-antenna-board', way: FAST, workers: 1, page: 1201, iterative: true, unknowns: 131530, stored: 227179088, answers: 700040, work: 58320108, idle: 58320108, matrix: 140050432, slots: 31920000, before: 0 },
  { model: 'coax-to-round-flat-guide', way: FAST, workers: 1, page: 986, iterative: true, unknowns: 136234, stored: 42512044, answers: 199288, work: 17613252, idle: 17613252, matrix: 137363456, slots: 46444800, before: 0 },
  { model: 'bow-tie-antenna', way: FAST, workers: 2, page: 2377, iterative: true, unknowns: 165386, stored: 366506212, answers: 789528, work: 164239424, idle: 164239424, matrix: 177012736, slots: 40800000, before: 0 },
  { model: 'curled-horn-on-board', way: FAST, workers: 1, page: 2072, iterative: true, unknowns: 329198, stored: 542207056, answers: 1365272, work: 122543140, idle: 122543140, matrix: 352714752, slots: 81552000, before: 0 },
  { model: 'curled-horn-on-board', way: LEAN, workers: 1, page: 1902, iterative: true, unknowns: 329198, stored: 542207056, answers: 1365272, work: 122543140, idle: 122543140, matrix: 352714752, slots: 81552000, before: 0 },
];

test('the stated memory of a sweep lies at or slightly above the measured one, and the leaner way keeps the curled horn below 2 GB', () => {
  for (const { model, way, workers, page, ...o } of MEASURED) {
    const mb = PAGE + (workers * runBytes(o, way)) / 1e6;
    // with two workers the largest moments of both seldom meet
    assert.ok(mb >= page && mb < (workers > 1 ? 1.6 : 1.3) * page, `${model}: ${mb.toFixed(0)} MB stated, ${page} MB measured`);
    if (way === LEAN) assert.ok(mb < 2000);
  }
});

const FREQS = [10e9, 11e9, 120e9];
async function sweep(store: SweepStore): Promise<{ told: number[]; S: number[][] }> {
  const told: number[] = [], S: number[][] = [];
  for (const f of FREQS) {
    const s = stackSpec({ features: [rect('p', [0, 6], [0, 2])], layers: [['g', 1, ['p']]], hmax: 1, f, settings: { solver: 'iterative' }, bcs: [{ id: 'm', type: 'pec', select: ['bnd:p.g.bottom', 'bnd:p.g.top'] },
      ...['left', 'right'].map((e, i) => ({ id: `p${i + 1}`, type: 'port', select: [`bnd:p.${e}.g`], settings: { mode: 'lumped', direction: 'z', Z0: '150 ohm' } }))] });
    s.params = { f0: { value: f, unit: 'Hz' } }; s.studies[0].settings.values = ['f0'];
    const ctx = await prepareRun({ spec: s, store });
    const sol = await runStudy({ ...ctx, progress: (_s: string, _f: number, _m?: string, more?: { bytes?: number }) => { if (more?.bytes) told.push(more.bytes); } } as never);
    S.push(Object.entries(sol.scalars).filter(([k]) => /^S.*_(re|im)$/.test(k)).map(([, v]) => (v as { value: number }).value));
  }
  return { told, S };
}

test('a sweep that knows its highest frequency makes one solver; without it a second one counts the memory of both', async () => {
  const one = new SweepStore(Math.max(...FREQS)), two = new SweepStore(), a = await sweep(one), b = await sweep(two);
  assert.equal(one.reused, 2); assert.deepEqual(a.told, [a.told[0], a.told[0], a.told[0]]);
  assert.equal(two.reused, 1); assert.equal(b.told.length, 3); assert.equal(b.told[1], b.told[0]);
  assert.ok(a.S[0]!.length > 0); a.S.forEach((r, i) => r.forEach((v, k) => assert.ok(Math.abs(v - b.S[i]![k]!) < 1e-5, `${FREQS[i]}: ${v} ${b.S[i]![k]}`)));
  const last = (two as unknown as { solver: { before: number; footprint(): number } }).solver;
  assert.ok(last.before > 0); assert.equal(b.told[2], last.footprint());
  last.before = 0; assert.ok(last.footprint() < b.told[2]!);
});
