// SPDX-License-Identifier: GPL-3.0-or-later
// Eddy currents, solid turns and superconductors (DevLog-070) against series and Bessel functions, never against another
// run of the engine. Tolerances were written into the DevLog before the first run. One mesh level here; both levels and
// all rows: node test/eddy-all.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { physicsRegistry, prepareRun, runStudy, studyReadiness } from '../src/index.ts';
import { validateSpec } from '@amp/spec';
import { REF, S, I1, bc, circle, dev, diff, foilCoil, londonCoax, model, rect, roundWire, solve, sphere, twoWires } from './eddy-common.ts';

type Any = any;
const near = (what: string, x: number, ref: number, tol: number) => assert.ok(dev(x, ref) <= tol, `${what}: ${x} against ${ref}, off by ${dev(x, ref).toExponential(2)}, limit ${tol}`);

test('round wire: resistance and inductance from a skin depth of 5 radii to 0.1 radius', async () => {
  for (const r of REF.round_wire.rows) {
    const s = await solve(roundWire(r, 1.5)), at = `depth ${r.depth_over_radius} radii`;
    near(`R, ${at}`, S(s, 'R_per_m'), r.R, 1e-3); near(`L, ${at}`, S(s, 'L_per_m'), r.L, 1e-3); near('direct-current R', S(s, 'Rdc_w'), REF.round_wire.Rdc, 1e-4);
    near(`loss, ${at}`, S(s, 'P_loss'), S(s, 'R_per_m') / 2, 1e-6);
  }
});

test('round wire of a magnetic metal', async () => {
  for (const r of REF.magnetic_wire.rows) { const s = await solve(roundWire(r, 1.5, REF.magnetic_wire)); near('R', S(s, 'R_per_m'), r.R, 1e-3); near('L', S(s, 'L_per_m'), r.L, 1e-3); assert.ok(s.fields.find((f: Any) => f.name === 'normB').elementNodal); }
});

test('strands in a frequency study give the inductances of the stationary solver', async () => {
  const at = (f?: number[]) => model({ axisym: true, features: [rect('box', 0, 0.1, -0.1, 0.1), rect('a', 9e-3, 1e-2, 0, 1e-3), rect('b', 9e-3, 1e-2, 3e-3, 4e-3), diff('air', 'box', ['a', 'b'])], air: ['dom:air', 'dom:a', 'dom:b'], metal: [], mat: {}, settings: { inductance: true },
    bcs: [bc('p', 'coil-current', ['dom:a'], { turns: 3, current: '2 A' }), bc('q', 'coil-current', ['dom:b'], { turns: 5, current: '1 A' }), bc('o', 'magnetic-insulation', ['bnd:box.right', 'bnd:box.top', 'bnd:box.bottom'])], hmax: 0.02, refine: [[['dom:a', 'dom:b'], 0.5e-3]], ...(f ? { f } : {}) });
  const a = await solve(at()), b = await solve(at([1000]));
  for (const n of ['L_p_p', 'L_p_q', 'L_q_q']) near(n, S(b, n), S(a, n), 1e-10);
  near('energy', 2 * S(b, 'W_m'), S(a, 'W_m'), 1e-10);   // mean over a period of peak currents
});

test('two parallel wires: proximity effect against the series of cylinder harmonics', async () => {
  for (const r of REF.two_wires.rows) { const s = await solve(twoWires(r, 1.5)); near('R', S(s, 'R_per_m'), r.R, 2e-3); near('L', S(s, 'L_per_m'), r.L, 2e-3); }
});

test('superconducting coax with walls of finite thickness', async () => {
  for (const r of REF.london_coax.rows) {
    const s = await solve(londonCoax(r)); near('L', S(s, 'L_per_m'), r.L, 1e-3); near('return current', S(s, 'I_r_re'), -1, 1e-9);
    near('energy', 2 * S(s, 'W_m') + S(s, 'Lkin_per_m'), S(s, 'L_per_m'), 1e-6);
  }
});

test('conducting sphere in a uniform field (axisymmetric): loss and field at the centre', async () => {
  for (const r of REF.sphere.rows) {
    const s = await solve(sphere(r, 3)); near('loss', S(s, 'P_loss'), r.P, 3e-3);
    // dipole moment from the potential outside: A_phi = B0 / 2 (r + D / r^2) sin(theta)
    const x = s.mesh.nodes, F = (n: string) => s.fields.find((f: Any) => f.name === n).data; let i = 0, c = 0, bi = Infinity, bc = Infinity;
    for (let v = 0; v < x.length / 2; v++) { const d = Math.hypot(x[2 * v] - 1.5 * REF.sphere.a, x[2 * v + 1]), e = Math.hypot(x[2 * v], x[2 * v + 1]); if (d < bi) { bi = d; i = v; } if (e < bc) { bc = e; c = v; } }
    const R = Math.hypot(x[2 * i], x[2 * i + 1]), st = x[2 * i] / R, D = (A: number, lead: number) => (2 * A / st - lead) * R * R / REF.sphere.a ** 3;
    assert.ok(Math.hypot(D(F('A_phi_re')[i], R) - r.D_re, D(F('A_phi_im')[i], 0) - r.D_im) <= 3e-3 * Math.hypot(r.D_re, r.D_im), `dipole ${D(F('A_phi_re')[i], R)} ${D(F('A_phi_im')[i], 0)} against ${r.D_re} ${r.D_im}`);
    // field at the centre: nodal value of a derivative, less accurate; against the applied 1 T
    assert.ok(Math.hypot(F('Bz_re')[c] - r.Bz_re, F('Bz_im')[c] - r.Bz_im) < 0.01, `centre ${F('Bz_re')[c]} ${F('Bz_im')[c]} against ${r.Bz_re} ${r.Bz_im}`);
  }
});

test('three foil turns in series on a long coil (axisymmetric)', async () => {
  for (const r of REF.foil_coil.rows) { const s = await solve(foilCoil(r, 2)); near('R', S(s, 'R_w'), r.R, 1e-3); near('L', S(s, 'L_w'), r.L, 1e-3); near('direct-current R', S(s, 'Rdc_w'), REF.foil_coil.Rdc, 1e-6); }
});

test('direct current: resistance of solid turns, and the low-frequency limit agrees with it', async () => {
  const r = REF.round_wire.rows[0], stat = roundWire(r, 2); stat.studies = [{ id: 'st', type: 'stationary', physics: ['mf'] }];
  const a = await solve(stat), b = await solve(roundWire({ ...r, f_Hz: 0.01 }, 2));
  near('R', S(a, 'R_per_m'), REF.round_wire.Rdc, 1e-4); near('L', S(b, 'L_per_m'), S(a, 'L_per_m'), 1e-9); near('R', S(b, 'R_per_m'), S(a, 'R_per_m'), 1e-9);
  // closed form of a wire with uniform current in a tube at A = 0
  near('L', S(a, 'L_per_m'), 2e-7 * (Math.log(5) + 0.25), 1e-4); near('loss', S(a, 'P_loss'), S(a, 'R_per_m'), 1e-9);
  // several frequencies in one study: the same numbers, with the step in the name
  const s = await solve({ ...stat, studies: roundWire({ ...r, f_Hz: 1 }, 2).studies.map((x: Any) => ({ ...x, settings: { values: ['0.01 Hz', '5 kHz'] } })) });
  assert.equal(S(s, 'R_per_m_0'), S(b, 'R_per_m')); assert.equal(s.steps.kind, 'freq'); assert.equal(s.fields.filter((f: Any) => f.name === 'normJ').length, 2);
});

test('impedance matrix: symmetric, and series connection gives the loop value', async () => {
  const spec = twoWires(REF.two_wires.rows[2], 1.5); spec.physics[0].settings = { inductance: true };
  const s = await solve(spec), v = (n: string) => S(s, n);
  near('R', v('R_go_back'), v('R_back_go'), 1e-9); near('L', v('L_go_back'), v('L_back_go'), 1e-9);
  near('loop R', v('R_go_go') + v('R_back_back') - 2 * v('R_go_back'), v('R_per_m'), 1e-9); near('loop L', v('L_go_go') + v('L_back_back') - 2 * v('L_go_back'), v('L_per_m'), 1e-9);
});

test('strands next to a solid conductor: the coil sees the induced loss', async () => {
  // foil coil as strands (no conductivity needed) around a copper rod in a long coil: loss of the rod = R I^2 / 2
  const spec = model({ axisym: true, features: [rect('box', 0, 6e-3, 0, 1e-3), rect('rod', 0, 2e-3, 0, 1e-3), rect('coil', 5e-3, 6e-3, 0, 1e-3), diff('air', 'box', ['rod', 'coil'])], air: ['dom:air', 'dom:coil'], metal: ['dom:rod'], mat: { sigma: '5.8e7 S/m' },
    bcs: [bc('w', 'coil-current', ['dom:coil'], { turns: 7, current: '2 A' })], hmax: 0.3e-3, f: [5000] });
  const s = await solve(spec);
  assert.ok(!('R_w' in s.scalars) && s.notes.some((n: string) => /resistance of the strands is not part/.test(n)));
  spec.physics[0].settings = { inductance: true };
  near('reflected loss', S(await solve(spec), 'R_w_w') * 4 / 2, S(s, 'P_loss'), 1e-9);
});

test('a mesh too coarse for the skin depth gives a warning with the place', async () => {
  const r = REF.round_wire.rows[5], bad = await solve(roundWire(r, 0.25)), good = await solve(roundWire(r, 1.5));
  assert.ok(bad.notes.some((n: string) => /does not resolve the current/.test(n) && /dom:wire/.test(n)), JSON.stringify(bad.notes));
  assert.ok(!(good.notes ?? []).some((n: string) => /does not resolve/.test(n)));
  assert.ok(dev(S(bad, 'R_per_m'), r.R) > 0.02);
});

test('input that the solver cannot treat stops with a sentence that says what to do', async () => {
  const wire = () => roundWire(REF.round_wire.rows[0], 1), stop = (f: (s: Any) => void, re: RegExp) => { const s = wire(); f(s); return assert.rejects(solve(s), re); };
  await stop((s) => { delete s.physics[0].bcs[0].settings.netCurrent; }, /State netCurrent: true for solid turns/);
  await stop((s) => { s.physics[0].bcs[0].settings.turns = 2; }, /2 turns stated, but the selected domains form 1 separate body/);
  await stop((s) => { delete s.materials[1].override.sigma; }, /no conductivity/);
  await stop((s) => { s.physics[0].bcs.pop(); }, /nothing fixes the vector potential/);
  await stop((s) => { s.physics[0].bcs.push(bc('f', 'external-field', ['bnd:box.edge'], { Bz: '1 T' })); }, /only Bx and By/);
  await stop((s) => { s.physics[0].bcs.push(bc('r', 'return-conductor', ['dom:wire'])); }, /in both 'w' and 'r'/);
  const net = await solve(wire()); assert.ok(net.notes.some((n: string) => /returns on the outer boundary/.test(n)));
  // two bodies in contact
  const two = model({ features: [rect('box', -5e-3, 5e-3, -5e-3, 5e-3), rect('a', -1e-3, 0, 0, 1e-3), rect('b', 0, 1e-3, 0, 1e-3), diff('air', 'box', ['a', 'b'])], air: ['dom:air'], metal: ['dom:a', 'dom:b'], mat: { sigma: '5.8e7 S/m' },
    bcs: [bc('p', 'coil-current', ['dom:a'], I1), bc('q', 'coil-current', ['dom:b'], I1), bc('o', 'magnetic-insulation', ['bnd:box.left', 'bnd:box.right', 'bnd:box.top', 'bnd:box.bottom'])], hmax: 2e-3, f: [50] });
  await assert.rejects(solve(two), /touch each other/);
  // a film with field on both sides
  const film = model({ features: [circle('box', 5e-6), circle('in', 1e-6), diff('air', 'box', ['in'])], air: ['dom:air', 'dom:in'], metal: [], mat: {}, bcs: [bc('f', 'superconducting-film', ['bnd:in.edge'], { london_depth: '0.1 um', thickness: '0.1 um', current: '1 A' }), bc('o', 'magnetic-insulation', ['bnd:box.edge'])], hmax: 1e-6 });
  await assert.rejects(solve(film), /field on one side only/);
});

test('library copper: the conductivity needs a temperature, and a coil of the library runs with it', async () => {
  const spec = roundWire(REF.round_wire.rows[1], 1); spec.materials[1] = { id: 'metal', ref: 'materials/copper', override: { mu_r: 1 }, select: ['dom:wire'] };
  await assert.rejects(prepareRun({ spec } as Any), /State a temperature T of the material or override sigma/);
  spec.materials[1].T = '293.15 K';
  const p: Any = await prepareRun({ spec } as Any); assert.ok(p.materials.metal.sigma > 5e7);
  assert.ok(S(await runStudy(p), 'R_per_m') > 0);
  assert.equal(validateSpec(spec, physicsRegistry()).ok, true); assert.deepEqual(studyReadiness(spec, 'st').reasons, []);
});
