// SPDX-License-Identifier: GPL-3.0-or-later
// Memory that a sweep of the driven 3D waves says it takes (DrivenSolver.footprint): the page starts as many workers as fit
// by this number, so it must not lie below what a worker takes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runBytes } from '../src/em3d/solver.ts';
import { SweepStore, prepareRun, runStudy } from '../src/index.ts';
import { rect, stackSpec } from './em3d-common.ts';

// Measured 2027-01-01 with the pool of the page on worker threads of Node 24, library meshes, all points of the sweep in one worker and one
// solver: largest memory of the process less that of Node with one idle worker (213 MB), in MB, the largest of one to four runs (they
// differ by up to 18 %). Two-level solver (`iterative`) with a 32 bit factor, direct sweeps in 64 bit. Sizes as in SolverSize. DevLog/lanes/2026-12-31-elimination-orders.md.
const MEASURED = [
  { model: 'half-wave-dipole', iterative: false, unknowns: 43586, stored: 216282496, work: 35967680, idle: 0, matrix: 49718704, slots: 10880000, before: 0, peak: 821 },
  { model: 'coupled-coplanar-resonator-filter', iterative: false, unknowns: 59806, stored: 297331072, work: 32031264, idle: 0, matrix: 66672592, slots: 16339200, before: 0, peak: 1002 },
  { model: 'flat-guide-round-tube', iterative: false, unknowns: 88202, stored: 444498944, work: 98749504, idle: 0, matrix: 93713648, slots: 24883200, before: 0, peak: 1456 },
  { model: 'coax-to-wr10-launcher', iterative: true, unknowns: 130318, stored: 88397640, work: 20802324, idle: 20802324, matrix: 134938624, slots: 36777600, before: 0, peak: 1208 },
  { model: 'slot-antenna-board', iterative: true, unknowns: 131530, stored: 262181088, work: 58320108, idle: 58320108, matrix: 140050432, slots: 31920000, before: 0, peak: 1252 },
  { model: 'coax-to-round-flat-guide', iterative: true, unknowns: 136234, stored: 52476444, work: 17613252, idle: 17613252, matrix: 137363456, slots: 46444800, before: 0, peak: 984 },
  { model: 'bow-tie-antenna', iterative: true, unknowns: 165386, stored: 405982612, work: 164239424, idle: 164239424, matrix: 177012736, slots: 40800000, before: 0, peak: 1468 },
  { model: 'silicon-guide-between-metal-guides', iterative: true, unknowns: 280814, stored: 153664228, work: 18472796, idle: 18472796, matrix: 297861120, slots: 69388800, before: 0, peak: 1854 },
  { model: 'curled-horn-on-board', iterative: true, unknowns: 329198, stored: 610470656, work: 122543140, idle: 122543140, matrix: 352714752, slots: 81552000, before: 0, peak: 2251 },
  // the two measured terms do not come from these
  { model: 'fan-probe-guide-to-chip-line', iterative: false, unknowns: 131462, stored: 702563072, work: 116930080, idle: 0, matrix: 145402096, slots: 34665600, before: 0, peak: 1841 },
  { model: 'tapered-slot-antenna', iterative: true, unknowns: 190358, stored: 270661908, work: 42510116, idle: 42510116, matrix: 200474624, slots: 47040000, before: 0, peak: 1404 },
];

test('the stated memory of a sweep lies at or slightly above the measured one', () => {
  for (const { model, peak, ...o } of MEASURED) { const mb = runBytes(o) / 1e6; assert.ok(mb >= peak && mb < 1.3 * peak, `${model}: ${mb.toFixed(0)} MB stated, ${peak} MB measured`); }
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
