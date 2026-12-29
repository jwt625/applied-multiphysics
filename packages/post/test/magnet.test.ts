// SPDX-License-Identifier: GPL-3.0-or-later
// Permanent magnets (condition magnet of magnetostatics): field against closed forms and against a current sheet with the
// same effect, force between two magnets against a sum over rings and against the change of energy. Example dimensions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../../physics/src/index.ts';
import { bc, circle, dev, diff, model, rect, S, solve } from '../../physics/test/eddy-common.ts';
import { evalPoint } from '../src/index.ts';

type Any = any;
const MU0 = 1.25663706212e-6, Br = 1.3, a = 0.01, h = 0.008;
const at = async (spec: Any, expr: string, pts: number[][]): Promise<number[]> => { const p = await prepareRun({ spec, library: null } as Any), sol: Any = await runStudy(p); return Array.from(evalPoint(sol, expr, pts, { mesh: p.mesh }).values); };
const T = { remanence: `${Br} T` };
const half = [rect('hh', 0, 1, -1, 1), circle('far', 1), { id: 'half', type: 'intersection', settings: { inputs: ['hh', 'far'] } }], wall = bc('o', 'magnetic-insulation', ['bnd:far.edge']);

/** One disc magnet about z = 0; `sheet`: a coil on its side in place of the magnet. */
const disc = (mu: number, sheet?: number): Any => model({ axisym: true, features: [...half, rect('mag', 0, a, -h / 2, h / 2), ...(sheet ? [rect('sheet', a, a + sheet, -h / 2, h / 2)] : []), rect('box', 0, 1.5 * a, -2 * a, 2 * a), diff('near', 'box', ['mag', ...(sheet ? ['sheet'] : [])]), diff('air', 'half', ['near', 'mag', ...(sheet ? ['sheet'] : [])])],
  air: ['dom:air', 'dom:near', ...(sheet ? ['dom:sheet'] : [])], metal: ['dom:mag'], mat: { mu_r: mu }, hmax: 0.15, grading: 0.2, refine: [[['dom:mag', 'dom:near'], 0.0008], ...(sheet ? [[['dom:sheet'], sheet] as [string[], number]] : [])],
  bcs: [wall, sheet ? bc('i', 'coil-current', ['dom:sheet'], { turns: 1, current: `${Br * h / (MU0 * mu)} A` }) : bc('m', 'magnet', ['dom:mag'], T)] });

test('disc magnet: field on the axis in closed form; with recoil permeability the same as a current sheet', async () => {
  const pts = [[0, 0], [0, h / 2], [0, 0.01], [0, 0.015]], B = await at(disc(1), 'mf.Bz', pts);
  const f = (z: number): number => Br / 2 * ((z + h / 2) / Math.hypot(z + h / 2, a) - (z - h / 2) / Math.hypot(z - h / 2, a));
  pts.forEach((p, i) => assert.ok(dev(B[i]!, f(p[1]!)) < 1e-3, `z = ${p[1]}: ${B[i]} against ${f(p[1]!)}`));
  const [m, s] = [await at(disc(1.3), 'mf.Bz', pts), await at(disc(1.3, 2e-5), 'mf.Bz', pts)];
  pts.forEach((p, i) => assert.ok(dev(m[i]!, s[i]!) < 4e-3, `z = ${p[1]}: ${m[i]} against the sheet ${s[i]}`));
  assert.ok(dev(m[0]!, B[0]!) > 0.05, 'the recoil permeability matters');
});

test('long cylinder magnetised across, planar: uniform field Br / (1 + mu_r) inside, in both components', async () => {
  const mu = 1.4, spec = model({ features: [circle('far', 1), circle('mag', a), diff('air', 'far', ['mag'])], air: ['dom:air'], metal: ['dom:mag'], mat: { mu_r: mu }, hmax: 0.15, grading: 0.2, refine: [[['dom:mag'], 0.002]],
    bcs: [wall, bc('m', 'magnet', ['dom:mag'], { ...T, direction: [3, 4] })] });
  const pts = [[0, 0], [0.005, -0.003]], x = await at(spec, 'mf.Bx', pts), y = await at(spec, 'mf.By', pts);
  for (const v of x) assert.ok(dev(v, 0.6 * Br / (1 + mu)) < 1e-3, `Bx ${v}`);
  for (const v of y) assert.ok(dev(v, 0.8 * Br / (1 + mu)) < 1e-3, `By ${v}`);
});

/** Mutual inductance of two coaxial circles of radius a. */
function mutual(z: number): number {
  const m = 4 * a * a / (4 * a * a + z * z), k = Math.sqrt(m);
  let x = 1, b = Math.sqrt(1 - m), c = k, s = c * c / 2, p = 1;
  while (Math.abs(c) > 1e-15) { const q = (x + b) / 2; c = (x - b) / 2; b = Math.sqrt(x * b); x = q; s += p * c * c; p *= 2; }
  const K = Math.PI / 2 / x; return MU0 * a * ((2 / k - k) * K - 2 / k * K * (1 - s));
}
const pair = (d: number, more: Any[] = []): Any => model({ axisym: true, features: [...half, rect('up', 0, a, d / 2, d / 2 + h), rect('low', 0, a, -d / 2 - h, -d / 2), diff('air', 'half', ['up', 'low'])], air: ['dom:air'], metal: ['dom:up', 'dom:low'], mat: {}, hmax: 0.15, grading: 0.2,
  refine: [[['dom:up', 'dom:low'], 0.0006]], bcs: [wall, bc('m1', 'magnet', ['dom:up'], T), bc('m2', 'magnet', ['dom:low'], { ...T, direction: [0, 2] }), ...more] });

test('two disc magnets: force against a sum over rings and against the change of energy', async () => {
  const d = 0.006, sol = await solve(pair(d, [bc('f', 'force-calculation', ['dom:up']), bc('g', 'force-calculation', ['dom:low'])]));
  // current sheets Br / mu0 on both sides: F = (Br / mu0)^2 int int dM/dz; the inner integral is a difference of M
  const n = 2000; let sum = 0; for (let i = 0; i < n; i++) { const z = d / 2 + h * (i + 0.5) / n; sum += (mutual(z + d / 2 + h) - mutual(z + d / 2)) * h / n; }
  const ref = -((Br / MU0) ** 2) * -sum;
  assert.ok(ref < 0, 'magnets that point the same way attract');
  assert.ok(dev(S(sol, 'F_f_z'), ref) < 3e-3, `${S(sol, 'F_f_z')} against ${ref}`);
  assert.ok(dev(-S(sol, 'F_g_z'), ref) < 3e-3, `other magnet ${S(sol, 'F_g_z')}`);
  const e = 3e-4, W = async (x: number): Promise<number> => S(await solve(pair(x)), 'W_m'), F = -(await W(d + e) - await W(d - e)) / (2 * e);
  assert.ok(dev(F, ref) < 1e-2, `energy ${F} against ${ref}`);
});

test('refused in plain words; a coil without current has an inductance', async () => {
  const f = disc(1); f.studies = [{ id: 's', type: 'frequency', physics: ['mf'], settings: { values: ['50 Hz'] } }];
  await assert.rejects(solve(f), /takes no part in a frequency study/);
  const r = disc(1); r.physics[0].bcs[1].settings = { ...T, direction: [1, 0] };
  await assert.rejects(solve(r), /cannot reach the axis/);
  const q = disc(1); q.physics[0].bcs[1].settings = {};
  await assert.rejects(solve(q), /remanence is not known/);
  const g = disc(1, 1e-4); g.physics[0].settings = { inductance: true }; g.physics[0].bcs[1].settings.current = '0 A';
  const z = S(await solve(g), 'L_i_i'); g.physics[0].bcs[1].settings.current = '3 A';
  assert.ok(z > 0 && dev(z, S(await solve(g), 'L_i_i')) < 1e-12, `L ${z}`);
});
