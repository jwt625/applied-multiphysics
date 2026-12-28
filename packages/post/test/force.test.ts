// SPDX-License-Identifier: GPL-3.0-or-later
// Total force of a static field on a body (physics/src/common/force.ts), magnetic and electric, against closed forms, the
// integral of the stress over a drawn closed surface (another formula, from this package), and the change of the energy
// with a small shift. All dimensions are example values.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../../physics/src/index.ts';
import { bc, circle, diff, dev, model, rect, S, solve } from '../../physics/test/eddy-common.ts';
import { evalIntegral } from '../src/index.ts';

type Any = any;
const MU0 = 1.25663706212e-6, EPS0 = 8.8541878128e-12;
const solved = async (spec: Any, o: Any = {}): Promise<{ sol: Any; mesh: Any }> => { const p = await prepareRun({ spec, library: null, ...o } as Any); return { sol: await runStudy(p), mesh: p.mesh }; };

/** K and E of the parameter m = k^2 by the arithmetic-geometric mean. */
function KE(m: number): [number, number] {
  let a = 1, b = Math.sqrt(1 - m), c = Math.sqrt(m), s = c * c / 2, p = 1;
  while (Math.abs(c) > 1e-15) { const x = (a + b) / 2; c = (a - b) / 2; b = Math.sqrt(a * b); a = x; s += p * c * c; p *= 2; }
  return [Math.PI / 2 / a, Math.PI / 2 / a * (1 - s)];
}
const mutual = (a: number, b: number, z: number): number => { const m = 4 * a * b / ((a + b) ** 2 + z * z), k = Math.sqrt(m), [K, E] = KE(m); return MU0 * Math.sqrt(a * b) * ((2 / k - k) * K - 2 / k * E); };

/** Two coaxial rings; around the upper one a shell of air whose rim is a second closed surface. */
const rings = (d: number, force = ['dom:up']): Any => model({ axisym: true,
  features: [rect('h', 0, 2, -2, 2), circle('b', 2), { id: 'half', type: 'intersection', settings: { inputs: ['h', 'b'] } }, circle('sh', 0.006, 0.05, d / 2), circle('up', 0.001, 0.05, d / 2), circle('low', 0.001, 0.04, -d / 2),
    diff('shell', 'sh', ['up']), diff('air', 'half', ['shell', 'up', 'low'])],
  air: ['dom:air', 'dom:shell', 'dom:up', 'dom:low'], metal: [], mat: {}, hmax: 0.3, grading: 0.2, refine: [[['dom:up', 'dom:low'], 0.0004], [['dom:shell'], 0.001]],
  bcs: [bc('i1', 'coil-current', ['dom:up'], { turns: 1, current: '100 A' }), bc('i2', 'coil-current', ['dom:low'], { turns: 1, current: '200 A' }), bc('o', 'magnetic-insulation', ['bnd:b.edge']),
    bc('f', 'force-calculation', force), bc('g', 'force-calculation', ['dom:up', 'dom:shell']), bc('other', 'force-calculation', ['dom:low'])] });

test('two rings with current: closed form, two surfaces, action and reaction, change of energy', async () => {
  const d = 0.03, h = 1e-5, { sol, mesh } = await solved(rings(d));
  // closed form: F = I1 I2 dM/dz of two filaments; the sections change it by about (1 mm / 30 mm)^2 / 8
  const ref = 100 * 200 * (mutual(0.05, 0.04, d + h) - mutual(0.05, 0.04, d - h)) / (2 * h);
  assert.ok(ref < 0, 'like currents attract: the upper ring is pulled down');
  assert.ok(dev(S(sol, 'F_f_z'), ref) < 1e-3, `F ${S(sol, 'F_f_z')} against ${ref}`);
  assert.ok(dev(S(sol, 'F_g_z'), S(sol, 'F_f_z')) < 2e-4, `second surface ${S(sol, 'F_g_z')}`);
  assert.ok(dev(-S(sol, 'F_other_z'), S(sol, 'F_f_z')) < 1e-3, `action and reaction ${S(sol, 'F_other_z')} ${S(sol, 'F_f_z')} ${S(sol, 'F_g_z')} ${ref}`);
  // stress integrated over the drawn circle, with derivatives of the potential from the cells
  const Br = '(-d(mf.A_phi, z))', Bz = '(d(mf.A_phi, r) + mf.A_phi/r)', out = `((r - 0.05[m])*nr + (z - ${d / 2}[m])*nz)/0.006[m]`;
  let F: number;
  try { F = evalIntegral(sol, `(${Bz}*(${Br}*nr + ${Bz}*nz) - (${Br}^2 + ${Bz}^2)*nz/2)*(${out})/${MU0}[H/m]`, { kind: 'boundary', ids: ['bnd:sh.edge'] }, { mesh }).value; } catch (e) { throw new Error(`stress integral: ${(e as Error).message}`); }
  assert.ok(dev(F, S(sol, 'F_f_z')) < 5e-3, `stress on the drawn surface ${F}`);
  // energy at constant currents: F = + dW/dz
  const W = async (x: number): Promise<number> => S(await solve(rings(x)), 'W_m'), dz = 1e-3;
  const FW = (await W(d + dz) - await W(d - dz)) / (2 * dz);
  assert.ok(dev(FW, S(sol, 'F_f_z')) < 5e-3, `energy ${FW}`);
});

test('wire next to an iron cylinder: image currents, in the plane', async () => {
  const a = 0.01, x = 0.02, I = 100, mu = 50, spec = model({
    features: [circle('b', 2), circle('iron', a), circle('w', 0.0005, x), diff('air', 'b', ['iron', 'w'])], air: ['dom:air', 'dom:w'], metal: ['dom:iron'], mat: { mu_r: mu }, hmax: 0.3, grading: 0.2, refine: [[['dom:iron'], 0.001], [['dom:w'], 0.0002]],
    bcs: [bc('i', 'coil-current', ['dom:w'], { turns: 1, current: `${I} A` }), bc('o', 'magnetic-insulation', ['bnd:b.edge']), bc('fe', 'force-calculation', ['dom:iron']), bc('wi', 'force-calculation', ['dom:w'])] });
  const sol = await solve(spec), ref = MU0 * I * I / (2 * Math.PI) * (mu - 1) / (mu + 1) * (1 / (x - a * a / x) - 1 / x);
  assert.ok(dev(S(sol, 'F_fe_x'), ref) < 2e-3, `iron ${S(sol, 'F_fe_x')} against ${ref}`);
  assert.ok(dev(S(sol, 'F_wi_x'), -ref) < 2e-3, `wire ${S(sol, 'F_wi_x')}`);
  assert.ok(Math.abs(S(sol, 'F_fe_y')) < 1e-3 * ref);
});

const es = (dim: 2 | 3, features: Any[], select: string[], eps: Any, bcs: Any[], mesh: Any): Any => ({
  schema: 'amp-spec/0', id: 'es', title: 'es', params: {}, geometry: { dim, features }, materials: Object.entries(eps).map(([id, [e, s]]: Any) => ({ id, override: { eps_r: e }, select: s })),
  physics: [{ id: 'es', type: 'electrostatics', select, settings: {}, bcs }], mesh, studies: [{ id: 'std', type: 'stationary', physics: ['es'] }] });

test('rod off the axis of a tube: electric force against the closed form, metal left out or as a boundary', async () => {
  const a = 0.01, b = 0.03, e = 0.008, eps = 2.5, V = 100;
  const spec = es(2, [circle('tube', b), circle('rod', a, e), diff('gap', 'tube', ['rod'])], ['dom:gap'], { oil: [eps, ['dom:gap']] },
    [bc('hot', 'potential', ['bnd:rod.edge'], { V: `${V} V` }), bc('zero', 'ground', ['bnd:tube.edge']), bc('m', 'force-calculation', ['bnd:rod.edge'])], { size: { hmax: '2 mm' } });
  const sol = await solve(spec);
  // C' = 2 pi eps / acosh((a^2 + b^2 - e^2) / (2 a b)), F' = V^2 / 2 dC'/de
  const q = (a * a + b * b - e * e) / (2 * a * b), ref = V * V / 2 * 2 * Math.PI * EPS0 * eps * (e / (a * b)) / (Math.sqrt(q * q - 1) * Math.acosh(q) ** 2);
  assert.ok(dev(S(sol, 'F_m_x'), ref) < 1e-3, `${S(sol, 'F_m_x')} against ${ref}`);
  assert.ok(Math.abs(S(sol, 'F_m_y')) < 1e-3 * ref);
  assert.match(sol.notes.join(' '), /touches dom:gap/);
  // the same with terminals: force at 1 V, square of the voltage
  const t = structuredClone(spec); t.physics[0].bcs[0] = bc('hot', 'terminal', ['bnd:rod.edge']);
  assert.ok(dev(S(await solve(t), 'F_m_x_hot') * V * V, S(sol, 'F_m_x')) < 1e-9);
});

test('plate across a box in 3D: exact force along the field, none given along the cut sides', async () => {
  const sq = { id: 'p', type: 'rect', settings: { size: ['2 mm', '1 mm'], center: ['0 mm', '0 mm'] } };
  const spec = es(3, [sq, { id: 's', type: 'extrude', settings: { layers: [{ id: 'low', thickness: '1 mm', sketch: ['p'], nz: 2 }, { id: 'plate', thickness: '0.5 mm', sketch: ['p'], nz: 1 }, { id: 'high', thickness: '2 mm', sketch: ['p'], nz: 2 }] } }], ['dom:s'],
    { air: [1, ['dom:p.low', 'dom:p.high']], block: [4, ['dom:p.plate']] }, [bc('hot', 'potential', ['bnd:s.top'], { V: '10 V' }), bc('zero', 'ground', ['bnd:s.bottom']), bc('m', 'force-calculation', ['bnd:s.top'])], { size: { hmax: '0.5 mm' } });
  // the upper electrode is pulled down by the field in the air under it
  const sol = await solve(spec), D = 10 * EPS0 / (1e-3 + 0.5e-3 / 4 + 2e-3), ref = -(D * D) / (2 * EPS0) * 2e-6;
  assert.ok(dev(S(sol, 'F_m_z'), ref) < 1e-9, `${S(sol, 'F_m_z')} against ${ref}`);
  assert.ok(!('F_m_x' in sol.scalars) && !('F_m_y' in sol.scalars));
  assert.match(sol.notes.join(' '), /cuts the body.*along x and y is left out/);
  spec.physics[0].bcs[2].select = ['dom:p.high'];
  await assert.rejects(solve(spec), /reaches the outer boundary of the solved region/);
});

test('refused in plain words: contact with a current, a body on the outer wall, a frequency study', async () => {
  await assert.rejects(solve(rings(0.03, ['dom:shell'])), /touches dom:up, which carries current/);
  const wall = rings(0.03, ['dom:air']);
  await assert.rejects(solve(wall), /reaches the outer boundary|touches/);
  const f = rings(0.03); f.studies = [{ id: 's', type: 'frequency', physics: ['mf'], settings: { values: ['50 Hz'] } }];
  await assert.rejects(solve(f), /a force is available in a stationary study only/);
});
