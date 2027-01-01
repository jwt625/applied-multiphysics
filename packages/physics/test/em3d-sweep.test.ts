// SPDX-License-Identifier: GPL-3.0-or-later
// Sweep of the driven 3D waves from a few full solutions (em3d/reduced.ts) against a full solution at every frequency;
// what a sheet pattern does where two cells touch only at a corner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ReducedSweep, type SweepFrame } from '../src/em3d/reduced.ts';
import type { CVec } from '../src/em3d/solver.ts';
import { c, rect, runSpec, stackSpec } from './em3d-common.ts';

// line between two plates with a stub that is short at its end, a filling with loss, one side open; ports of 150 ohm
const f = Array.from({ length: 21 }, (_, i) => (10 + 2 * i) * 1e9);
const line = (settings: object, port: object = { mode: 'lumped', direction: 'z', Z0: '150 ohm' }) => stackSpec({ features: [rect('p', [0, 6], [0, 1]), rect('s', [2, 3], [1, 2.5]), rect('o', [0, 6], [-1, 0])], layers: [['g', 0.4, ['p', 's', 'o']]], hmax: 1, f, settings,
  materials: [{ id: 'fill', select: ['dom:p', 'dom:s'], override: { eps_r: { value: 4.5, unit: '1' }, sigma: { value: 0.05, unit: 'S/m' } } }, { id: 'air', select: ['dom:o'], override: { eps_r: { value: 1, unit: '1' } } }],
  bcs: [{ id: 'm', type: 'pec', select: ['p', 's', 'o'].flatMap((n) => [`bnd:${n}.g.bottom`, `bnd:${n}.g.top`]).concat('bnd:s.top.g') }, { id: 'open', type: 'scattering', select: ['bnd:o.bottom.g'] },
    { id: 'wall', type: 'impedance', select: ['bnd:s.left.g'], settings: { sigma: '1e4 S/m' } }, { id: 'p1', type: 'port', select: ['bnd:p.left.g'], settings: port }, { id: 'p2', type: 'port', select: ['bnd:p.right.g'], settings: port }] });

test('a sweep from a few full solutions gives S, powers and fields of the full one', async () => {
  const all = await runSpec(line({})), few = await runSpec(line({ sweep: 'reduced' }));
  const n = few.stats.solvedFrequencies!, swing = f.map((_, i) => all.v(`S21_abs_${i}`));
  assert.ok(n < f.length - 4, `${n} full solutions`); assert.ok(Math.max(...swing) - Math.min(...swing) > 0.3);
  assert.match((few.notes ?? []).join(' '), new RegExp(`sweep: ${n} of 21 frequencies solved in full`));
  let worst = 0;
  f.forEach((_, i) => {
    for (const s of ['S11', 'S21', 'S12', 'S22']) worst = Math.max(worst, c.abs(c.sub([all.v(`${s}_re_${i}`), all.v(`${s}_im_${i}`)], [few.v(`${s}_re_${i}`), few.v(`${s}_im_${i}`)])));
    for (const p of ['P_loss', 'P_wall', 'P_open', 'P_rest_1']) assert.ok(Math.abs(all.v(`${p}_${i}`) - few.v(`${p}_${i}`)) < 1e-3, `${p} at ${f[i]}`);
    assert.ok(Math.abs(few.v(`P_balance_${i}`)) < 1e-3);
  });
  assert.ok(worst < 1e-6, `largest difference of S ${worst}`);
  // without the fields: the same numbers
  const bare = await runSpec(line({ sweep: 'reduced', sweepFields: false }));
  assert.ok(few.fields.length > 0); assert.equal(bare.fields.length, 0);
  assert.deepEqual(bare.scalars, few.scalars);
});

test('a combined field meets the equations of its own frequency: the powers agree with a full solution, not S alone', async () => {
  // a loose search of S: what is left to find is the field
  const at = { sweepTolerance: 0.05, sweepFields: false }, all = await runSpec(line({ sweepFields: false })), few = await runSpec(line({ sweep: 'reduced', ...at }));
  const n = few.stats.solvedFrequencies!; assert.ok(n < f.length, `${n} full solutions`);
  let worst = 0, where = '';
  f.forEach((_, i) => { for (const p of ['P_loss', 'P_wall', 'P_open', 'P_rest_1', 'P_balance']) { const d = Math.abs(all.v(`${p}_${i}`) - few.v(`${p}_${i}`)); if (d > worst) { worst = d; where = `${p}_${i}`; } } });
  assert.ok(worst < 1e-5, `${where} is off by ${worst} W of 1 W sent in`);
  assert.match((few.notes ?? []).join(' '), /meet the equations of their own frequency to a relative residual of \d/);
});

test('a frequency solved in full keeps its solved field, not a combination of all solved fields', async () => {
  // what the run takes into the basis, by frequency, and what the basis gives for that frequency at the end
  const P = ReducedSweep.prototype, { add, hold } = P, solved = new Map<SweepFrame, CVec[]>(); let sweep: ReducedSweep | undefined, last: CVec[] | null = null;
  P.add = function (this: ReducedSweep, xs, V) { sweep = this; last = xs.map((x) => ({ re: x.re.slice(), im: x.im.slice() })); add.call(this, xs, V); };
  P.hold = function (this: ReducedSweep, fr, xs) { if (last) solved.set(fr, last); last = null; hold.call(this, fr, xs); };
  let n = 0;
  try { n = (await runSpec(line({ sweep: 'reduced', sweepFields: false, solver: 'iterative' }))).stats.solvedFrequencies!; } finally { P.add = add; P.hold = hold; }
  assert.equal(solved.size, n); assert.ok(n > sweep!.errors.length, 'some are solved after the search');
  let worst = 0;
  for (const [fr, xs] of solved) xs.forEach((x, j) => {
    const y = sweep!.column(fr, j).x; let d = 0, s = 0;
    for (let k = 0; k < x.re.length; k++) { d += (x.re[k]! - y.re[k]!) ** 2 + (x.im[k]! - y.im[k]!) ** 2; s += x.re[k]! ** 2 + x.im[k]! ** 2; }
    worst = Math.max(worst, Math.sqrt(d / s));
  });
  assert.ok(worst < 1e-8, `a kept field is off by ${worst} of the solved one`);
});

test('a sweep from a few full solutions is refused for ports with modes', async () => {
  await assert.rejects(runSpec(line({ sweep: 'reduced' }, { mode: 'numeric' })), /sweep: reduced works with lumped ports.*'p1' is a port with modes/);
});

test('metal cells that touch only at a corner are joined through that point; a gap there is another device', async () => {
  // two pads of 0.5 mm over a floor, a port at the outer side of each
  const port = { mode: 'lumped', direction: 'z', Z0: '50 ohm' };
  const s21 = async (corner: number, h: number) => (await runSpec(stackSpec({ features: [rect('all', [-0.6, 0.6], [-0.8, 0.8]), rect('l', [-0.6, -0.5], [-0.5, 0]), rect('r', [0.5, 0.6], [0, 0.5]), { id: 'm', type: 'pixels', settings: { rows: ['01', '10'], pixel: { value: [0.5, 0.5], unit: 'mm' }, center: { value: [0, 0], unit: 'mm' }, corner: `${corner} mm` } },
    { id: 'metal', type: 'union', settings: { inputs: ['l', 'r', 'm'] } }, { id: 'bare', type: 'difference', settings: { base: 'all', tools: ['metal'], keepTools: true } }], layers: [['g', 0.2, ['bare', 'metal']], ['a', 0.3, ['bare', 'metal']]], hmax: 0.4, f: 10e9, refine: [[['dom:metal'], h]],
    bcs: [{ id: 'floor', type: 'pec', select: ['bnd:metal.g.bottom', 'bnd:bare.g.bottom'] }, { id: 'pads', type: 'pec', select: ['bnd:metal.g.top'] }, { id: 'p1', type: 'port', select: ['bnd:l.left.g'], settings: port }, { id: 'p2', type: 'port', select: ['bnd:r.right.g'], settings: port }] }))).v('S21_abs');
  const point = await s21(0, 0.25), finer = await s21(0, 0.12), bridge = await s21(0.05, 0.25), gap = await s21(-0.05, 0.25);
  assert.ok(point > 0.95 && Math.abs(point - finer) < 0.003 && Math.abs(point - bridge) < 0.003, `${point} ${finer} ${bridge}`);
  assert.ok(gap < 0.05, String(gap));
});
