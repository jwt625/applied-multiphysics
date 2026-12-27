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

const cu = { sigma: '5.8e7 S/m' };
/** Coax: wire of 2 mm radius, shell from 8 to 9 mm, air to 30 mm. */
const coaxIn = (f: number, outer: Any[]): Any => model({ features: [circle('box', 30e-3), circle('o', 9e-3), circle('oi', 8e-3), circle('w', 2e-3), diff('ext', 'box', ['o']), diff('shell', 'o', ['oi']), diff('gap', 'oi', ['w'])],
  air: ['dom:ext', 'dom:gap'], metal: ['dom:w', 'dom:shell'], mat: cu, bcs: [bc('i', 'coil-current', ['dom:w'], { ...I1 }), bc('u', 'return-conductor', ['dom:shell']), ...outer], hmax: 5e-3, refine: [[['dom:w', 'dom:shell'], 0.7e-3]], f: [f] });

test('return conductor inside an insulated outer boundary takes the whole return current', async () => {
  // direct-current resistances of wire and shell in series, and the closed-form inductance of a coax with uniform currents
  const a = 2e-3, b = 8e-3, c = 9e-3, Rs = 1 / (5.8e7 * Math.PI * a * a) + 1 / (5.8e7 * Math.PI * (c * c - b * b));
  const L = 2e-7 * (Math.log(b / a) + 0.25 + (c ** 4 * Math.log(c / b) / (c * c - b * b) ** 2 - (3 * c * c - b * b) / (4 * (c * c - b * b))));
  for (const outer of [[], [bc('z', 'magnetic-insulation', ['bnd:box.edge'])]]) {
    const s = await solve(coaxIn(1, outer)); near('return current', S(s, 'I_u_re'), -1, 1e-9); assert.ok(Math.abs(S(s, 'I_u_im')) < 1e-9);
    near('R', S(s, 'R_per_m'), Rs, 1e-4); near('L', S(s, 'L_per_m'), L, 1e-4); near('direct-current R', S(s, 'Rdc_per_m'), Rs, 1e-4); near('direct-current R of the coil', S(s, 'Rdc_i'), Rs, 1e-4); near('loss', S(s, 'P_loss'), S(s, 'R_per_m') / 2, 1e-6);
  }
  const x = await solve(coaxIn(1000, [])), y = await solve(coaxIn(1000, [bc('z', 'magnetic-insulation', ['bnd:box.edge'])]));
  near('R, 1 kHz', S(y, 'R_per_m'), S(x, 'R_per_m'), 1e-7); near('L, 1 kHz', S(y, 'L_per_m'), S(x, 'L_per_m'), 1e-7);
  // insulation on the shell itself takes part of the current: stops
  await assert.rejects(solve(coaxIn(1, [bc('z', 'magnetic-insulation', ['bnd:o.edge'])])), /takes .* A of the current of the coils without resistance. Leave a gap/);
});

test('two return conductors share the current as two resistors at one voltage', async () => {
  const q = (id: string, x: number, w: number) => rect(id, x, x + w, -1e-3, 1e-3), ids = ['g', 'r1', 'r2'];
  const s = await solve(model({ features: [circle('box', 0.1), q('g', -1e-3, 2e-3), q('r1', -6e-3, 1e-3), q('r2', 5e-3, 3e-3), diff('air', 'box', ids)], air: ['dom:air'], metal: ids.map((x) => `dom:${x}`), mat: cu,
    bcs: [bc('c', 'coil-current', ['dom:g'], { ...I1 }), bc('b1', 'return-conductor', ['dom:r1']), bc('b2', 'return-conductor', ['dom:r2']), bc('z', 'magnetic-insulation', ['bnd:box.edge'])], hmax: 0.02, refine: [[ids.map((x) => `dom:${x}`), 0.5e-3]], f: [0.1] }));
  near('narrow', S(s, 'I_b1_re'), -0.25, 1e-4); near('wide', S(s, 'I_b2_re'), -0.75, 1e-4); near('R', S(s, 'R_per_m'), S(s, 'Rdc_per_m'), 1e-4);
});

const plate = (half: boolean, cond: Any[] = []): Any => model({ features: [rect('box', half ? 0 : -0.3, 0.3, -0.3, 0.3), rect('pl', half ? 0 : -0.02, 0.02, -1e-3, 1e-3), diff('ext', 'box', ['pl'])], air: ['dom:ext'], metal: ['dom:pl'], mat: cu,
  bcs: [bc('z', 'external-field', ['bnd:box.right', 'bnd:box.top', 'bnd:box.bottom', ...(half ? [] : ['bnd:box.left'])], { By: '0.01 T' }), ...(half ? [bc('sy', 'magnetic-insulation', ['bnd:box.left', 'bnd:pl.left'])] : []), ...cond], hmax: 0.05, refine: [[['dom:pl'], 1e-3]], f: [200] });

test('a conductor cut by a symmetry plane stops without a condition; as a return conductor the half has half the loss', async () => {
  await assert.rejects(solve(plate(true)), /dom:pl has no condition and touches a boundary where the vector potential is given.*give the conductor return-conductor/);
  near('loss', 2 * S(await solve(plate(true, [bc('r', 'return-conductor', ['dom:pl'])])), 'P_loss'), S(await solve(plate(false)), 'P_loss'), 1e-3);
  const edge = plate(false); edge.physics[0].bcs[0].select.push('bnd:pl.left'); edge.geometry.features[1] = rect('pl', -0.3, -0.28, -1e-3, 1e-3);
  await assert.rejects(solve(edge), /Move the external-field boundary away from it/);
});

test('results in an external field do not depend on the origin of the coordinates, or the run stops', async () => {
  const rod = (x: number, cond: Any[]): Any => model({ features: [circle('box', 0.2, x), circle('w', 5e-3, x), diff('ext', 'box', ['w'])], air: ['dom:ext'], metal: ['dom:w'], mat: cu, bcs: [bc('z', 'external-field', ['bnd:box.edge'], { By: '0.01 T' }), ...cond], hmax: 0.05, refine: [[['dom:w'], 1e-3]], f: [500] });
  for (const x of [0, 0.1]) await assert.rejects(solve(rod(x, [bc('r', 'return-conductor', ['dom:w'])])), /its current would depend on the origin/);
  const P: number[] = [];
  for (const x of [0, 0.1]) {
    const s = await solve(rod(x, [bc('c', 'coil-current', ['dom:w'], { ...I1 })])); P.push(S(s, 'P_loss'));
    assert.deepEqual(Object.keys(s.scalars).filter((n) => /^(R|L)_/.test(n)), []); assert.ok(s.scalars.Rdc_c); assert.ok(s.notes.some((n: string) => /inductance and resistance of the coils are left out/.test(n)));
  }
  near('loss', P[1]!, P[0]!, 1e-4);
  const shifted = plate(true, [bc('r', 'return-conductor', ['dom:pl'])]); shifted.geometry.features = [rect('box', 0.1, 0.4, -0.3, 0.3), rect('pl', 0.1, 0.12, -1e-3, 1e-3), diff('ext', 'box', ['pl'])];
  await assert.rejects(solve(shifted), /through the origin of the coordinates/);
  const none = plate(false); none.physics[0].bcs[0].settings = {}; await assert.rejects(solve(none), /external-field has no component; state Bx or By/);
});

test('kinetic inductance means the moving carriers in films and in volumes; films also give their whole share', async () => {
  // flat-film limit: films of a wide coax against the same films drawn as domains; lambda / radius = 0.03
  const lam = 0.2e-6, a = 6e-6, b = 7e-6, m = (x: number) => `${x} m`, mu0 = 4e-7 * Math.PI, w = (1 / a + 1 / b) / (2 * Math.PI);
  for (const t of [0.1e-6, 0.4e-6]) {
    const film = await solve(model({ features: [circle('o', b), circle('i', a), diff('g', 'o', ['i'])], air: ['dom:g'], metal: [], mat: {}, bcs: [bc('c', 'superconducting-film', ['bnd:i.edge'], { london_depth: m(lam), thickness: m(t), current: '1 A' }), bc('s', 'superconducting-film', ['bnd:o.edge'], { london_depth: m(lam), thickness: m(t) })], hmax: 0.5e-6 }));
    const vol = await solve(model({ features: [circle('oo', b + t), circle('o', b), circle('i', a), circle('ii', a - t), diff('sh', 'oo', ['o']), diff('g', 'o', ['i']), diff('co', 'i', ['ii'])], air: ['dom:g', 'dom:ii'], metal: ['dom:co', 'dom:sh'], mat: { london_depth: m(lam) }, bcs: [bc('c', 'coil-current', ['dom:co'], { ...I1 }), bc('s', 'return-conductor', ['dom:sh'])], hmax: 1e-6, refine: [[['dom:co', 'dom:sh'], 0.1e-6]] }));
    const u = t / lam, share = (u / 2 + Math.sinh(2 * u) / 4) / Math.sinh(u) ** 2;
    near('carriers of the film', S(film, 'Lkin_per_m'), mu0 * lam * share * w, 1e-5); near('whole film', S(film, 'Lfilm_per_m'), mu0 * lam / Math.tanh(u) * w, 1e-5);
    near('film against volume', S(film, 'Lkin_per_m'), S(vol, 'Lkin_per_m'), 0.04); assert.ok(!('Lfilm_per_m' in vol.scalars));
  }
});

test('materials without conductivity are named, metals before air', async () => {
  const s = plate(false); s.materials[0].ref = 'materials/air'; delete s.materials[1].override.sigma;
  assert.ok((await solve(s)).notes.some((n: string) => /^no conductivity, taken as insulating: metal; also air_mat\. State sigma/.test(n)));
});

/** Two strips with opposite currents over a conducting plate; half: the plane between them at A = 0. */
const pair = (half: boolean, cond: Any[], cut = ['bnd:g.left']): Any => { const ids = ['a', 'g', ...(half ? [] : ['b'])]; return model({
  features: [rect('box', half ? 0 : -0.1, 0.1, -0.1, 0.1), rect('a', 2e-3, 4e-3, 1e-3, 1.5e-3), rect('g', half ? 0 : -0.02, 0.02, -1e-3, 0), ...(half ? [] : [rect('b', -4e-3, -2e-3, 1e-3, 1.5e-3)]), diff('ext', 'box', ids)], air: ['dom:ext'], metal: ids.map((x) => `dom:${x}`), mat: cu,
  bcs: [bc('p', 'coil-current', ['dom:a'], { ...I1 }), ...(half ? [] : [bc('q', 'coil-current', ['dom:b'], { ...I1, current: '-1 A' })]), ...cond, bc('z', 'magnetic-insulation', ['left', 'right', 'top', 'bottom'].map((x) => `bnd:box.${x}`).concat(half ? cut : []))],
  hmax: 0.02, refine: [[ids.map((x) => `dom:${x}`), 3e-4]], f: [1e5] }); };

test('half model of a pair over a plate: the plate is cut by the symmetry plane and gives the full model', async () => {
  const full = await solve(pair(false, [])), half = await solve(pair(true, [bc('r', 'return-conductor', ['dom:g'])]));
  near('L', S(half, 'L_p'), S(full, 'L_p'), 1e-3); near('R', S(half, 'R_p'), S(full, 'R_p'), 1e-3); near('loss', 2 * S(half, 'P_loss'), S(full, 'P_loss'), 1e-3);
  near('direct-current R', S(half, 'Rdc_p'), S(full, 'Rdc_p'), 1e-6);
  assert.ok(half.notes.some((n: string) => /^warning: the return conductor r is cut by .* up to 0\.28\d* A for 1 A in the coils/.test(n)), JSON.stringify(half.notes));
  await assert.rejects(solve(pair(true, [])), /give the conductor return-conductor/);
});

test('a return conductor on the wall of a box still stops when the wall takes current', async () => {
  const strip = (g: [number, number, number, number], walls: string[], f = 1e4): Any => model({ features: [rect('box', -0.05, 0.05, -0.02, 0.05), rect('a', -1e-3, 1e-3, 1e-3, 1.3e-3), rect('g', ...g), diff('ext', 'box', ['a', 'g'])], air: ['dom:ext'], metal: ['dom:a', 'dom:g'], mat: cu,
    bcs: [bc('p', 'coil-current', ['dom:a'], { ...I1 }), bc('r', 'return-conductor', ['dom:g']), bc('z', 'magnetic-insulation', ['left', 'right', 'top', 'bottom'].map((x) => `bnd:box.${x}`).concat(walls))], hmax: 0.01, refine: [[['dom:a'], 1e-4], [['dom:g'], 5e-4]], f: [f] });
  const leak = /takes .* A of the current of the coils without resistance/;
  await assert.rejects(solve(strip([-0.05, 0.05, -5e-4, 0], ['bnd:g.left', 'bnd:g.right'])), leak);     // both side walls
  await assert.rejects(solve(strip([-0.04, 0.04, -0.02, -0.0195], ['bnd:g.bottom'], 50)), leak);          // flat on the bottom wall
  await assert.rejects(solve(pair(true, [bc('r', 'return-conductor', ['dom:g'])], ['bnd:g.left', 'bnd:g.bottom'])), leak);   // two faces
});

test('return conductor in an external field: only conductors cut by the insulated symmetry plane', async () => {
  const ret = (...s: string[]) => [bc('r', 'return-conductor', s)], no = /has no defined voltage/;
  const face = plate(true, ret('dom:pl')); face.physics[0].bcs[1].select = ['bnd:pl.left']; await assert.rejects(solve(face), no);
  const two = (c: Any[]): Any => { const s = plate(true, c); s.geometry.features.splice(2, 1, rect('p2', 0.03, 0.05, -1e-3, 1e-3), diff('ext', 'box', ['pl', 'p2'])); for (const x of [s.materials[1].select, s.physics[0].select, s.mesh.refine[0].select]) if (!x.includes('dom:p2')) x.push('dom:p2'); return s; };
  await assert.rejects(solve(two(ret('dom:pl', 'dom:p2'))), no);
  await assert.rejects(solve(two([bc('r', 'return-conductor', ['dom:pl']), bc('s', 'return-conductor', ['dom:p2'])])), no);
  // the second plate without a condition: half of the model with three plates
  const full = plate(false); full.geometry.features.splice(2, 1, rect('p2', 0.03, 0.05, -1e-3, 1e-3), rect('p3', -0.05, -0.03, -1e-3, 1e-3), diff('ext', 'box', ['pl', 'p2', 'p3']));
  for (const x of [full.materials[1].select, full.physics[0].select, full.mesh.refine[0].select]) for (const d of ['dom:p2', 'dom:p3']) if (!x.includes(d)) x.push(d);
  near('loss', 2 * S(await solve(two(ret('dom:pl'))), 'P_loss'), S(await solve(full), 'P_loss'), 1e-3);
});

test('good setups run without a stop', async () => {
  const air = ['dom:ext', 'dom:gap'], shield = (cond: Any[]): Any => model({ features: [circle('box', 0.05), circle('o', 0.02), circle('i', 0.018), circle('a', 1e-3, -3e-3), circle('b', 1e-3, 3e-3), diff('ext', 'box', ['o']), diff('sh', 'o', ['i']), diff('gap', 'i', ['a', 'b'])], air, metal: ['dom:a', 'dom:b', 'dom:sh'], mat: cu,
    bcs: [bc('p', 'coil-current', ['dom:a'], { ...I1 }), bc('q', 'coil-current', ['dom:b'], { ...I1, current: '-1 A' }), ...cond, bc('z', 'magnetic-insulation', ['bnd:box.edge'])], hmax: 0.01, refine: [[['dom:a', 'dom:b'], 4e-4], [['dom:sh'], 1e-3]], f: [5000] });
  const quarter = (half: boolean): Any => model({ features: [rect('box', half ? 0 : -0.2, 0.2, half ? 0 : -0.2, 0.2), rect('pl', half ? 0 : -5e-3, 5e-3, half ? 0 : -5e-3, 5e-3), diff('ext', 'box', ['pl'])], air: ['dom:ext'], metal: ['dom:pl'], mat: cu,
    bcs: [bc('z', 'external-field', ['bnd:box.right', 'bnd:box.top', ...(half ? [] : ['bnd:box.left', 'bnd:box.bottom'])], { By: '0.01 T' }), ...(half ? [bc('s', 'magnetic-insulation', ['bnd:box.left', 'bnd:pl.left']), bc('r', 'return-conductor', ['dom:pl'])] : [])], hmax: 0.03, refine: [[['dom:pl'], 1e-3]], f: [500] });
  const film = (walls: string[]): Any => { const s = model({ features: [rect('box', -20e-6, 20e-6, 0, 20e-6), rect('a', -1e-6, 1e-6, 1e-6, 1.3e-6), diff('ext', 'box', ['a'])], air: ['dom:ext'], metal: ['dom:a'], mat: { london_depth: '0.1 um' },
    bcs: [bc('p', 'coil-current', ['dom:a'], { ...I1 }), bc('g', 'superconducting-film', ['bnd:box.bottom'], { london_depth: '0.1 um', thickness: '0.2 um' }), ...(walls.length ? [bc('z', 'magnetic-insulation', walls)] : [])], hmax: 4e-6, refine: [[['dom:a'], 0.1e-6], [['bnd:box.bottom'], 1e-6]] }); return s; };
  // a floating shield, and the same shield as a return conductor: no net current in both, by symmetry the same result
  const u = await solve(shield([])), v = await solve(shield([bc('r', 'return-conductor', ['dom:sh'])])); near('R', S(v, 'R_per_m'), S(u, 'R_per_m'), 1e-6); near('L', S(v, 'L_per_m'), S(u, 'L_per_m'), 1e-6);
  near('quarter of a bar', 4 * S(await solve(quarter(true)), 'P_loss'), S(await solve(quarter(false)), 'P_loss'), 1e-3);
  for (const w of [[], ['bnd:box.top']]) near('film', S(await solve(film(w)), 'I_g_re'), -1, 1e-9);
});
