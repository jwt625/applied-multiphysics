// SPDX-License-Identifier: GPL-3.0-or-later
// Drift-diffusion against closed forms and DEVSIM (validation/semi/references.json). Plan and limits: DevLog-069.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getModel } from '@amp/materials/node';
import { solveSemiconductor } from '../src/index.ts';
import { rel, richardson, solve, strip, type Any } from './semi-common.ts';
import { FixedLU } from '../src/semi/lu.ts';
import { REF, acDiode, junction, longDiode, mos, pin, rib } from './semi-devices.ts';

const q = 1.602176634e-19, kB = 1.380649e-23, Vt = kB * 300 / q;
const mu = { kind: 'constant', mu_n: '0.04 m^2/(V*s)', mu_p: '0.02 m^2/(V*s)' }, ni = '1e10 1/cm^3';
const srh = (t: string): Any => [{ kind: 'srh', tau_n: t, tau_p: t }];
const near = (a: number, b: number, tol: number, what = ''): void => assert.ok(rel(a, b) < tol, `${what} ${a} against ${b}: ${rel(a, b).toExponential(2)}, limit ${tol}`);
const s = (r: Any, k: string): number => r.scalars[k].value;

test('equilibrium: built-in voltage of the closed form, currents zero', async () => {
  const r = await solve(strip({ parts: [[0.5, 0, 1e18], [0.5, 1e18, 0]], h: 0.02, height: 0.01, settings: { ni, mobility: mu }, refine: [{ select: ['bnd:r0.right'], h: '2 nm' }] }));
  near(s(r, 'psi_c') - s(r, 'psi_a'), 2 * Vt * Math.asinh(1e18 / 2e10), 1e-9, 'V_bi');
  const drift = q * 1e24 * 0.04 * 0.95 / 1e-6 * 1e-8; // drift current alone, A/m
  assert.ok(Math.abs(s(r, 'I_a')) < 1e-12 * drift, String(s(r, 'I_a')));
  assert.ok(structuredClone(r).scalars.I_a, 'the solution can be sent from a worker');
});

test('uniform bars: sign and value of the current of electrons and of holes, resistance of a ring', async () => {
  for (const [d, a, m] of [[1e17, 0, 0.04], [0, 1e17, 0.02]] as const) for (const V of [0.1, -0.1]) {
    const r = await solve(strip({ parts: [[1, d, a]], h: 0.05, V, settings: { ni, mobility: mu } }));
    // positive: current into the device at the terminal
    near(s(r, 'I_a'), q * 1e23 * m * V / 1e-6 * 0.1e-6, 1e-6, `bar ${d ? 'n' : 'p'} ${V} V`);
    near(s(r, 'I_c'), -s(r, 'I_a'), 1e-9, 'sum');
  }
  const ring = strip({ parts: [[1, 1e17, 0]], h: 0.05, height: 0.2, V: 0.05, settings: { ni, mobility: mu } });
  ring.geometry.features[0].settings.center.value[0] = 1.5; ring.geometry.axisym = true;
  const r = await solve(ring);
  near(s(r, 'I_a'), 2 * Math.PI * 0.2e-6 * q * 1e23 * 0.04 * 0.05 / Math.log(2), 1e-3, 'ring');
  assert.equal(r.scalars.I_a.unit, 'A');
});

test('laws of the material file: doping mobility and velocity saturation in a uniform bar, intrinsic density', async () => {
  const m = (k: any, o: Any, v: Any): Any => getModel('silicon', k, o).evaluate(v).values;
  for (const [parts, sets] of [[[[1, 1e17, 0]], { set: 'phosphorus' }], [[[1, 0, 1e17]], { set: 'boron' }]] as Any) {
    const low = m('mobility_low_field', sets, { N: 1e23, T: 300 }).mu, V = 2;
    const bar = (kind: string) => solve(strip({ parts, h: 0.05, V, ref: 'materials/silicon', settings: { mobility: { kind, donor: 'phosphorus' } } }));
    near(s(await bar('low-field'), 'I_a'), q * 1e23 * low * V / 1e-6 * 0.1e-6, 1e-6, 'low field');
    const high = m('mobility_field', { carrier: sets.set === 'boron' ? 'hole' : 'electron' }, { mu0: low, F: 2e6, T: 300 }).mu, f = await bar('field');
    assert.ok(high < 0.8 * low);
    near(s(f, 'I_a'), q * 1e23 * high * V / 1e-6 * 0.1e-6, 1e-5, 'high field');
    near(s(f, 'n_i'), m('intrinsic_density', {}, { T: 300 }).n_i, 1e-12, 'n_i');
  }
  // reverse bias: almost no carriers in the junction, whose charge does not depend on the mobility
  const d = structuredClone(junction(-2)), low = s(await solve(d), 'C_a'); d.physics[0].settings.mobility.kind = 'field';
  near(s(await solve(d, { hFactor: 0.5 }), 'C_a'), low, 2e-3, 'reverse bias');
});

test('diode of the DEVSIM example at 0.1 V; the two evaluations of the current agree', async () => {
  const d = strip({ parts: [[0.05, 0, 1e18], [0.05, 1e18, 0]], h: 0.001, height: 0.002, V: 0.1, override: { eps_r: 11.1 },
    settings: { ni, mobility: mu, recombination: srh('1e-8 s'), constants: { q: '1.6e-19 C', kB: '1.3806503e-23 J/K', eps0: '8.85e-12 F/m' } } });
  const v: number[] = [];
  for (const f of [1, 0.5, 0.25]) { const r = await solve(d, { hFactor: f }); v.push(s(r, 'I_a') / 2e-9 * 1e-4); near(r.terminals[0].Icheck, r.terminals[0].I, 1e-6, 'conservation'); near(-s(r, 'I_c'), s(r, 'I_a'), 1e-9, 'sum'); }
  near(richardson(v), 1.2058397864588948e-7, 1e-3, 'J');
});

test('capacitance and current of two DEVSIM diodes, 2D rib with oxide', async () => {
  const at = (rows: number[][], V: number) => rows.find((r) => r[0] === V)!, D = REF.devsim;
  for (const V of [0, -4]) {
    const v: number[] = []; for (const f of [1, 0.5, 0.25]) v.push(s(await solve(junction(V), { hFactor: f }), 'C_a') / 0.02e-6 * 1e-4);
    near(richardson(v), at(D.junction.rows, V)[1]!, 1.9e-4, `junction ${V} V`);
  }
  for (const V of [0.5, 0.7, 0.9]) near(s(await solve(pin(V)), 'I_a') / 0.01e-6 * 1e-4, at(D.pin.rows, V)[1]!, 1e-3, `p-i-n ${V} V`);
  near(s(await solve(rib(-1, false)), 'C_a') * 1e-2, at(D.rib.rows, -1)[1]!, 3.9e-3, 'rib, silicon');
  near(s(await solve(rib(-1, true)), 'C_a') * 1e-2, at(D.rib.rows, -1)[2]!, 3.1e-3, 'rib, oxide');
});

test('metal-oxide-silicon capacitor from accumulation to inversion against the closed form', async () => {
  for (const r of REF.mos.rows) { const x = await solve(mos(r.V), { hFactor: 0.25 }); near(s(x, 'C_g') / 0.01e-6, r.C_F_m2, 2e-3, `C at ${r.V} V`); }
});

test('forward capacitance against the small-signal solve of DEVSIM: carriers that leave through the other contact do not count', async () => {
  for (const V of [0.6, 0.75]) {
    const ref = REF.ac.rows.find((r: Any) => r.V === V).C_F_cm2, v: number[] = [];
    let r: Any;
    for (const f of [1, 0.5, 0.25]) { r = await solve(acDiode(V), { hFactor: f }); v.push(s(r, 'C_a') / 0.01e-6 * 1e-4); near(s(r, 'C_c'), s(r, 'C_a'), 1e-6, 'both contacts'); }
    near(richardson(v), ref, 1e-3, `C at ${V} V`);
    // the slope of the stored charge is another quantity, and a note says so
    if (V === 0.75) assert.ok(r.device.capacitance(0).stored / s(r, 'C_a') > 1.3 && r.notes.some((n: string) => /leaves through the other contact/.test(n)), r.notes.join());
  }
});

test('capacitance on a fine mesh in reverse bias is given, for both contacts', async () => {
  const r = await solve(rib(-1, true), { hFactor: 0.5 });
  near(s(r, 'C_a') * 1e-2, REF.devsim.rib.rows.find((x: number[]) => x[0] === -1)[2], 3.1e-3, 'rib, oxide'); near(s(r, 'C_c'), s(r, 'C_a'), 1e-6, 'both contacts');
});

test('stored charge: its slope is the linear response, and the charges of both contacts cancel', async () => {
  for (const [f, V, h] of [[junction, -1, 2e-3], [pin, 0.6, 1e-4]] as const) {
    const [a, b, m] = [await solve(f(V - h)), await solve(f(V + h)), await solve(f(V))];
    near(m.device.capacitance(0).stored, (s(b, 'Q_a') - s(a, 'Q_a')) / (2 * h), 1e-5, `slope at ${V} V`);
    near(s(m, 'Q_c'), -s(m, 'Q_a'), 1e-8, 'charge');
  }
});

test('what the physics leaves out or takes over unchecked is said in the run', async () => {
  const diode = (N: number, o: Any = {}): Any => strip({ parts: [[0.5, 0, N], [0.5, N, 0]], h: 0.05, V: 0.1, settings: { ni, mobility: mu }, ...o });
  const said = async (x: Any, re: RegExp): Promise<boolean> => (await solve(x)).notes.some((n: string) => re.test(n));
  assert.ok(await said(diode(1e20, { h: 0.02 }), /Boltzmann statistics and an unchanged band gap/)); assert.ok(!await said(diode(1e18), /Boltzmann/));
  assert.ok(await said(diode(1e17, { T: 350 }), /used as it is at 350 K/)); assert.ok(!await said(diode(1e17), /intrinsic density/));
  assert.ok(await said(diode(1e17, { T: 350, ref: 'materials/silicon' }), /the law of materials\/silicon gives/));
  assert.ok(await said(diode(1e17, { V: -20, h: 0.02 }), /Avalanche and tunnelling are not part/)); assert.ok(!await said(diode(1e17), /Avalanche/));
  const poly = mos(0.5); assert.ok(await said(poly, /'oxide' is not named in settings\.doping and is treated as an insulator/));
  // contact cells with a field-dependent mobility: named on the usual mesh, silent on a mesh that resolves them
  const f = structuredClone(junction(0.9)); f.physics[0].settings.mobility.kind = 'field';
  assert.ok(await said(f, /depends on the cells at the contacts/));
  const coarse = s(await solve(f), 'I_a'); f.mesh.refine.push({ select: ['bnd:r0.left', 'bnd:r1.right'], h: '1.25 nm' });
  const r = await solve(f); assert.ok(!r.notes.some((n: string) => /cells at the contacts/.test(n)), r.notes.join());
  assert.ok(rel(coarse, s(r, 'I_a')) > 0.02, 'the note is needed');
});

test('flat obtuse triangles stop the run; a bias that only creeps up stops too, -200 V on the same mesh runs', async () => {
  const x = strip({ parts: [[1, 1e17, 0]], h: 0.06, height: 0.6, V: 0.1, settings: { ni, mobility: mu } }), m = (await solve(x)).mesh, nc = m.cells.domain.length;
  const bar = (f: number): Any => ({ mesh: { ...m, nodes: Float64Array.from(m.nodes as Float64Array, (v, i) => (i % 2 ? v * f : v)) }, mask: new Uint8Array(nc).fill(1), semi: new Uint8Array(nc).fill(1), epsR: new Float64Array(nc).fill(11.7), doping: () => [1e23, 0], T: 300, ni: 1e16,
    constants: { q, kB, eps0: 8.8541878128e-12 }, mobility: { low: () => [0.04, 0.02] }, contacts: [{ id: 'a', select: ['bnd:r0.left'], V: 0.1 }, { id: 'c', select: ['bnd:r0.right'], V: 0 }] });
  assert.ok((await solveSemiconductor(bar(1))).scalars.I_a);
  await assert.rejects(solveSemiconductor(bar(0.3)), /flat triangles with obtuse angles/);
  const r = await solve(strip({ parts: [[0.5, 0, 1e17], [0.5, 1e17, 0]], h: 0.02, V: -200, settings: { ni, mobility: mu, recombination: srh('1e-7 s') } })), dd = r.device;
  near(s(r, 'V_a'), -200, 1e-12, 'bias reached'); assert.ok(dd.stats.steps <= 210, `${dd.stats.steps} steps`);
  // steps above 0.05 V refused by hand: the ramp must not go on for thousands of them
  const shift = dd.shift.bind(dd); dd.shift = (a: Any, b: Any) => { if (Math.abs(b[0] - a[0]) > 0.05) throw new Error('no'); shift(a, b); };
  assert.throws(() => dd.rampTo([-300, 0]), /rises by only .* V per step.*lower voltage/s);
});

test('strong reverse bias: both sides of the 26 V where the carrier blocks change their factorisation', async () => {
  // capacitance against the depletion formula with the majority-carrier tails, 10 um diode of 1e15 1/cm^3
  const { q: e, eps0 } = { q: 1.6e-19, eps0: 8.85e-12 }, V_t = 1.3806503e-23 * 300 / e, Na = 1e23, Nd = 1e21;
  for (const V of [-20, -24, -25, -26, -27, -30, -40]) {
    const r = await solve(longDiode(V, 10)), Vb = V_t * Math.log(Na * Nd / 1e32) - 2 * V_t - V;
    near(s(r, 'C_a') / 0.04e-6, Math.sqrt(e * 11.1 * eps0 * Na * Nd / (Na + Nd) / 2 / Vb), 1e-3, `C at ${V} V`);
    assert.ok(r.device.stats.steps <= 2 * Math.abs(V), `${r.device.stats.steps} steps to ${V} V`);
  }
  for (const V of [-40, -100]) {
    const ref = REF.reverse.rows.find((x: Any) => x.V === V), r = await solve(longDiode(V), { hFactor: 0.5 });
    near(s(r, 'C_a') / 0.04e-6 * 1e-4, ref.C_F_cm2, 1e-3, `DEVSIM C ${V} V`); near(s(r, 'I_a') / 0.04e-6 * 1e-4, ref.J_A_cm2, 5e-3, `DEVSIM J ${V} V`);
  }
});

test('LU on a fixed pattern solves an unsymmetric system whose columns differ by 1e200', () => {
  const n = 5, rowptr = [0], colidx: number[] = [], v: number[] = [], x = Float64Array.from({ length: n }, (_, i) => i + 1), b = new Float64Array(n);
  for (let i = 0; i < n; i++) { for (const j of [(i + n - 1) % n, i, (i + 1) % n].sort((p, q) => p - q)) { const a = (i === j ? 3 : j > i ? -1.7 : -0.4) * (j === 2 ? 1e-200 : 1); colidx.push(j); v.push(a); x[2] = 3e200; b[i]! += a * x[j]!; } rowptr.push(colidx.length); }
  const lu = new FixedLU({ n, nnz: v.length, rowptr: Int32Array.from(rowptr), colidx: Int32Array.from(colidx) } as Any, Int32Array.from([3, 0, 4, 1, 2])), out = new Float64Array(n);
  assert.ok(lu.factor(Float64Array.from(v))); lu.solve(b, out);
  for (let i = 0; i < n; i++) near(out[i]!, x[i]!, 1e-12, `x${i}`);
  assert.ok(!lu.factor(new Float64Array(v.length)));
});

test('unsupported or missing input stops with a sentence', async () => {
  const base = (o: Any = {}): Any => strip({ parts: [[0.5, 0, 1e17], [0.5, 1e17, 0]], h: 0.1, V: 0.1, settings: { ni, mobility: mu }, ...o });
  const edit = (f: (x: Any) => void, o?: Any): Any => { const x = base(o); f(x); return x; };
  const cases: Array<[Any, RegExp]> = [
    [edit((x) => { delete x.materials[0].T; }), /temperature|\bT\b/],
    [base({ settings: { ni } }), /mobility/],
    [base({ settings: { mobility: mu } }), /ni|intrinsic/],
    [base({ settings: { ni, mobility: { kind: 'low-field' } } }), /no library file with a mobility law/],
    [base({ ref: 'materials/silicon', settings: { ni, mobility: { kind: 'low-field' } } }), /mobility\.donor/],
    [base({ ref: 'materials/silicon', T: 350, settings: { ni, mobility: { kind: 'low-field', donor: 'phosphorus' } } }), /300 to 300 K/],
    [base({ settings: { ni, mobility: mu, recombination: [{ kind: 'srh' }] } }), /tau_n/],
    [edit((x) => { x.physics[0].settings.doping = []; }), /doping/],
    [edit((x) => { x.physics[0].bcs[1].type = 'gate'; }), /gate/],
    [edit((x) => { x.physics[0].bcs = []; }), /contact/],
    [edit((x) => { x.physics[0].settings.doping.pop(); }), /not named in settings\.doping/],
    [edit((x) => { x.materials = [{ ...x.materials[0], select: ['dom:r0'] }, { ...x.materials[0], id: 'other', select: ['dom:r1'] }]; }), /one material|material/],
  ];
  for (const [x, re] of cases) await assert.rejects(solve(x), (e: Error) => { assert.match(e.message, re); return true; });
});
