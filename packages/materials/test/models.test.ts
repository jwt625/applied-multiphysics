// SPDX-License-Identifier: GPL-3.0-or-later
// The `models` block: laws against the sibling engine and hand-computed points, units, ranges, validator rules.
// Every coefficient comes from test/fixtures/models (test data, not material entries).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { validateDoc } from '../src/validate.ts';
import { createLibrary, MaterialNAError, MaterialRangeError } from '../src/library.ts';
import { loadMaterialsDir } from '../src/node.ts';
import { anandStress, LAWS } from '../src/laws.ts';
import { parseUnit } from '../src/units.ts';
import type { MaterialDoc } from '../src/schema.ts';

const dir = resolve(import.meta.dirname, 'fixtures/models');
const raw = (id: string): Record<string, unknown> => parseYaml(readFileSync(resolve(dir, `${id}.yaml`), 'utf8')) as Record<string, unknown>;
const IDS = ['test-semi', 'test-polymer', 'test-solder', 'test-metal'];
const docs = IDS.map((id) => { const r = validateDoc(raw(id), id); assert.deepEqual(r.issues, [], id); return r.doc as MaterialDoc; });
const lib = createLibrary(docs);
type Rows = number[][];
const golden = JSON.parse(readFileSync(resolve(dir, 'sibling-golden.json'), 'utf8')) as { ni: Rows; masetti: Record<string, Rows>; caughey: Record<string, Rows>; field: Record<string, Rows>; srh: Rows; plasma: Rows };
const close = (a: number | undefined, b: number, rel = 1e-11, what = ''): void => assert.ok(a !== undefined && Math.abs(a - b) <= rel * Math.abs(b), `${what}: ${a} against ${b}`);
const CM3 = 1e6, MOB = 1e-4; // 1/cm^3 -> 1/m^3, cm^2/(V s) -> m^2/(V s)

test('semiconductor laws equal the sibling engine at the same inputs (SI in, SI out)', () => {
  const ni = lib.getModel('test-semi', 'intrinsic_density');
  for (const [T, v] of golden.ni as Array<[number, number]>) close(ni.evaluate({ T }).values.n_i, v * CM3, 1e-11, `n_i ${T}`);
  assert.equal(ni.evaluate({ T: 300 }).units.n_i, '1/m^3');
  for (const [set, rows] of Object.entries(golden.masetti)) for (const [N, v] of rows as Array<[number, number]>) close(lib.getModel('test-semi', 'mobility_low_field', { set }).evaluate({ N: N * CM3, T: 300 }).values.mu, v * MOB, 1e-11, `${set} ${N}`);
  for (const [c, rows] of Object.entries(golden.caughey)) for (const [N, v] of rows as Array<[number, number]>) close(lib.getModel('test-semi', 'mobility_low_field', { alternative: 'caughey', carrier: c as 'electron' }).evaluate({ N: N * CM3, T: 300 }).values.mu, v * MOB, 1e-11, `${c} ${N}`);
  for (const [c, rows] of Object.entries(golden.field)) for (const [mu0, F, v] of rows as Array<[number, number, number]>) close(lib.getModel('test-semi', 'mobility_field', { carrier: c as 'electron' }).evaluate({ mu0: mu0 * MOB, F: F * 100, T: 300 }).values.mu, v * MOB, 1e-11, `${c} ${F}`);
  const srh = lib.getModel('test-semi', 'srh', { alternative: 'test-process' });
  for (const [n, p, i, T, U] of golden.srh as Array<[number, number, number, number, number]>) {
    const got = srh.evaluate({ n: n * CM3, p: p * CM3, n_i: i * CM3, T }).values.U as number;
    assert.ok(Math.abs(got - U * CM3) <= 1e-11 * Math.abs(U * CM3), `srh ${n} ${p}: ${got}`);
  }
  const pd = lib.getModel('test-semi', 'plasma_dispersion');
  for (const [l, Ne, Nh, dn, da] of golden.plasma as Array<[number, number, number, number, number]>) {
    const r = pd.evaluate({ lambda: l * 1e-6, Ne: Ne * CM3, Nh: Nh * CM3 }, { extrapolate: true }).values;
    close(r.d_n, dn); close(r.d_alpha, da * 100);
  }
});

test('units: the same set written in cm and in m gives the same mobility; eV is exact', () => {
  for (const N of [1e20, 8.5e22, 1e25]) {
    const [a, b] = ['caughey', 'caughey-si'].map((alternative) => lib.getModel('test-semi', 'mobility_low_field', { alternative, carrier: 'electron' }).evaluate({ N, T: 300 }).values.mu as number);
    close(a, b as number, 1e-13);
  }
  assert.deepEqual(parseUnit('eV'), { dim: [2, 1, -2, 0, 0], factor: 1.602176634e-19, offset: 0 });
});

test('plasma dispersion: rows only, never interpolated, even with extrapolate; density limits hold', () => {
  const pd = lib.getModel('test-semi', 'plasma_dispersion');
  assert.deepEqual(pd.vars.lambda?.rows, [1.3, 1.55, 12]);
  for (const lambda of [1.31e-6, 1.4e-6, 1.5e-6, 5e-6]) for (const extrapolate of [false, true])
    assert.throws(() => pd.evaluate({ lambda, Ne: 1e23, Nh: 1e23 }, { extrapolate }), (e: Error) => e instanceof MaterialRangeError && /not interpolated/.test(e.message));
  assert.throws(() => pd.evaluate({ lambda: 12e-6, Ne: 0, Nh: 2e25 }), MaterialRangeError);
  assert.equal(pd.evaluate({ lambda: 12e-6, Ne: 0, Nh: 2e25 }, { extrapolate: true }).extrapolated, true);
  assert.equal(pd.evaluate({ lambda: 1.55e-6, Ne: 0, Nh: 2e25 }).extrapolated, undefined);
});

test('ranges: outside throws, extrapolate is flagged, an unstated range is reported', () => {
  const ni = lib.getModel('test-semi', 'intrinsic_density');
  assert.throws(() => ni.evaluate({ T: 400 }), MaterialRangeError);
  assert.equal(ni.evaluate({ T: 400 }, { extrapolate: true }).extrapolated, true);
  assert.equal(ni.evaluate({ T: 300 }).extrapolated, undefined);
  const mu = lib.getModel('test-semi', 'mobility_low_field', { set: 'boron' });
  assert.throws(() => mu.evaluate({ N: 1e23, T: 350 }), MaterialRangeError);
  assert.deepEqual(mu.evaluate({ N: 1e23, T: 300 }).unstated, ['N']);
  assert.throws(() => mu.evaluate({ N: 1e23 }), /pass \{T\} in SI/);
  assert.throws(() => mu.evaluate({ N: 1e23, T: 300, lambda: 1 }), /unknown input/);
});

test('getModel: N/A lifetimes throw, unknown names throw, sets must be chosen, provenance is carried', () => {
  assert.throws(() => lib.getModel('test-semi', 'srh'), (e: Error) => e instanceof MaterialNAError && /wafer and process/.test(e.message));
  assert.ok(lib.listNA().some((n) => n.property === 'models.srh.tau_n'));
  assert.throws(() => lib.getModel('test-semi', 'creep'), /no model 'creep'/);
  assert.throws(() => lib.getModel('test-semi', 'srh', { alternative: 'x' }), /no alternative/);
  assert.throws(() => lib.getModel('test-semi', 'mobility_low_field', { carrier: 'electron' }), /choose one set/);
  assert.equal(lib.getModel('test-semi', 'mobility_low_field', { carrier: 'hole' }).set, 'boron');
  const m = lib.getModel('test-semi', 'intrinsic_density');
  assert.deepEqual([m.law, m.basis, m.sourceKeys, m.fittedTo, m.params?.B], ['ni-power-exp', 'derived', ['fix'], 'test data', 2]);
});

test('Prony and shift: hand-computed point; relative and absolute forms agree; window and piecewise shift', () => {
  const v = lib.getModel('test-polymer', 'viscoelastic');
  // T = 310 K: log10 a_T = -10 * 10 / 110, reduced time 10^(10/11) = 8.111308307896870913 s; modulus with bc (30 digits)
  const r = v.evaluate({ t: 1, T: 310 }).values;
  close(r.reduced_time, 8.111308307896870913, 1e-13);
  close(r.E, 0.333456650385982664e9, 1e-13);
  const a = lib.getModel('test-polymer', 'viscoelastic', { alternative: 'absolute' });
  const ref = a.evaluate({ t: 2, T: 300 }).values;
  close(ref.E, v.evaluate({ t: 2, T: 300 }).values.E as number, 1e-13);
  close(ref.K, 2e9 * (1 - 0.1 * (1 - Math.exp(-0.4))), 1e-13);
  close(a.evaluate({ t: 1, T: 295 }).values.ln_aT, 1.129943502824858757, 1e-12); // 20000 (1/295 - 1/300), bc
  close(a.evaluate({ t: 1, T: 310 }).values.ln_aT, -Math.LN10, 1e-13); // table: log10 a_T halfway between 0 and -2
  assert.throws(() => v.evaluate({ t: 1, T: 335 }), MaterialRangeError);
  assert.throws(() => v.evaluate({ t: 1e9, T: 300 }), /reduced time/);
  assert.equal(v.evaluate({ t: 1e9, T: 300 }, { extrapolate: true }).extrapolated, true);
  close(v.evaluate({ t: 0, T: 300 }, { extrapolate: true }).values.E, 1e9, 1e-15);
});

test('creep: norton and garofalo by hand; garofalo tends to a power law at low stress', () => {
  const n = lib.getModel('test-solder', 'creep', { alternative: 'norton' });
  close(n.evaluate({ stress: 10e6, T: 300 }).values.rate, 1e-3 * 1e5 * Math.exp(-20), 1e-12);
  const g = lib.getModel('test-solder', 'creep', { alternative: 'garofalo' });
  close(g.evaluate({ stress: 20e6, T: 300 }).values.rate, 1e5 * Math.sinh(1) ** 5 * Math.exp(-30), 1e-12);
  close(LAWS.garofalo!.evaluate({ stress: 1e-4, T: 300 }, { A: 1e5, alpha: 0.05, n: 5, Q_over_R: 9000 }).rate, 1e5 * (0.05 * 1e-4) ** 5 * Math.exp(-30), 1e-9);
  assert.throws(() => n.evaluate({ stress: 100e6, T: 300 }), MaterialRangeError);
  assert.throws(() => n.evaluate({ stress: -1, T: 300 }), /cannot be negative/);
  assert.throws(() => g.evaluate({ stress: 60e6, T: 398.15 }), /rate = .* outside/); // the rate has a range too
});

test('anand: flow and evolution integrated numerically equal the integrated form of the paper; steady state', () => {
  const m = lib.getModel('test-solder', 'creep'), c = m.params as Record<string, number>;
  const { s0, h0, a } = c as { s0: number; h0: number; a: number };
  for (const [T, rate] of [[298.15, 1e-3], [398.15, 1e-5]] as const) {
    // Motalab 2012 eqs. (10) and (12): closed form of s(strain) at constant rate
    const star = (c.s_hat as number) * ((rate / (c.A as number)) * Math.exp((c.Q_over_R as number) / T)) ** (c.n as number);
    const exact = (e: number): number => star - ((star - s0) ** (1 - a) + (a - 1) * h0 * star ** -a * e) ** (1 / (1 - a));
    const slope = (s: number): number => {
      const r = m.evaluate({ stress: anandStress(c, rate, T, s) * 1e6, T, s: s * 1e6 }).values;
      close(r.rate, rate, 1e-9);
      return (r.s_rate as number) / (r.rate as number) / 1e6;
    };
    let s = s0;
    const h = 1e-6, steps = 2000;
    for (let i = 0; i < steps; i++) { const k1 = slope(s), k2 = slope(s + h / 2 * k1), k3 = slope(s + h / 2 * k2), k4 = slope(s + h * k3); s += h / 6 * (k1 + 2 * k2 + 2 * k3 + k4); }
    close(s, exact(h * steps), 1e-7, `s at ${T} K`);
    assert.ok(s > s0 && s < star);
    const st = m.evaluate({ stress: anandStress(c, rate, T) * 1e6, T }).values; // without s: steady state
    close(st.rate, rate, 1e-9);
    close(st.s, star * 1e6, 1e-9);
  }
  // steady rates computed separately for the paper pool (motalab2012-sac305-anand-creep.yaml, sanity_check, 2 to 3 digits)
  for (const [C, stress, rate] of [[125, 10, 1.96e-6], [100, 10, 4.1e-7], [125, 12, 5.8e-6], [100, 15, 5.6e-6], [75, 15, 9.3e-7]] as const) close(m.evaluate({ stress: stress * 1e6, T: C + 273.15 }).values.rate, rate, 0.02, `${C} C ${stress} MPa`);
});

test('plasticity: bilinear between temperatures, voce, engineering table converted', () => {
  const b = lib.getModel('test-metal', 'plasticity');
  close(b.evaluate({ strain: 0.05, T: 300 }).values.flow_stress, 250e6, 1e-14);
  close(b.evaluate({ strain: 0.05, T: 350 }).values.flow_stress, 187.5e6, 1e-14);
  assert.throws(() => b.evaluate({ strain: 0.2, T: 300 }), MaterialRangeError);
  assert.throws(() => b.evaluate({ strain: 0.05, T: 410 }), MaterialRangeError);
  const v = lib.getModel('test-metal', 'plasticity', { alternative: 'voce' });
  close(v.evaluate({ strain: 0.1, T: 300 }).values.flow_stress, (100 + 200 * (1 - Math.exp(-1))) * 1e6, 1e-14);
  assert.deepEqual(v.evaluate({ strain: 0.1, T: 300 }).unstated, ['strain']);
  const t = lib.getModel('test-metal', 'plasticity', { alternative: 'table' });
  close(t.evaluate({ strain: 0, T: 300 }).values.flow_stress, 100.1e6, 1e-14); // 100 MPa (1 + 100 MPa / 100 GPa)
  const e = 0.01 + 150 / 1e5, stress = 150 * (1 + e), strain = Math.log(1 + e) - stress / 1e5;
  close(t.evaluate({ strain, T: 300 }).values.flow_stress, stress * 1e6, 1e-12);
});

test('the curated files load; silicon holds the carrier laws, no other file has models', () => {
  const r = loadMaterialsDir();
  assert.deepEqual([r.issues.length, r.docs.length], [0, r.files.length]);
  assert.deepEqual(r.docs.filter((d) => 'models' in d).map((d) => [d.id, Object.keys(d.models!).sort().join()]), [['silicon', 'intrinsic_density,mobility_field,mobility_low_field,plasma_dispersion,srh']]);
});

test('validator: every rule of the models block has a failing case', () => {
  // [document, path below models, new value (undefined deletes), expected issue]
  const X: Array<[string, string, unknown, RegExp]> = [
    ['test-semi', 'intrinsic_density.law', 'masetti', /law: 'masetti' is not a law of intrinsic_density/],
    ['test-semi', 'intrinsic_density.rows', { 1: { A: 1 } }, /rows: law ni-power-exp takes its coefficients in 'params'/],
    ['test-semi', 'intrinsic_density.vars.T', undefined, /vars\.T: missing/],
    ['test-semi', 'intrinsic_density.vars.T.unit', 'Pa', /vars\.T\.unit: unit 'Pa' does not convert/],
    ['test-semi', 'intrinsic_density.vars.T.unit', 'mK', /temperatures of a law are in K/],
    ['test-semi', 'intrinsic_density.vars.T.range', [375, 275], /hi >= lo/],
    ['test-semi', 'intrinsic_density.vars.N', { unit: '1/cm^3', na: 'x' }, /has no input 'N'/],
    ['test-semi', 'intrinsic_density.vars.T', { unit: 'K', rows: true }, /only the wavelength of a row table/],
    ['test-semi', 'plasma_dispersion.vars.lambda', { unit: 'um', range: [1, 2] }, /rows are not interpolated/],
    ['test-semi', 'intrinsic_density.out', {}, /out\.n_i: needs a unit/],
    ['test-semi', 'intrinsic_density.out.mu', 'm', /has no output 'mu'/],
    ['test-semi', 'mobility_field.out.mu', 'm^2/(V*s)', /mu0, mu must use the same/],
    ['test-semi', 'srh.vars.n.unit', '1/m^3', /n, p, n_i, U must use the same/],
    ['test-solder', 'creep.vars.rate.unit', '1/ms', /must equal the unit of out\.rate/],
    ['test-semi', 'intrinsic_density.params.Tb', undefined, /params\.Tb: coefficient missing/],
    ['test-semi', 'intrinsic_density.params.Tb', 'N/A', /N\/A coefficient needs `missing`/],
    ['test-semi', 'intrinsic_density.params.Tb', -1, /must be positive/],
    ['test-semi', 'intrinsic_density.params.Z', 1, /has no coefficient 'Z'/],
    ['test-semi', 'mobility_low_field.sets', {}, /at least one set/],
    ['test-semi', 'mobility_low_field.sets.boron.carrier', 'ion', /carrier/],
    ['test-semi', 'plasma_dispersion.rows', {}, /at least one row/],
    ['test-semi', 'plasma_dispersion.rows.red', { a: 1, b: 1, c: 1, d: 1, p: 1, q: 1, r: 1, s: 1 }, /row key must be the wavelength/],
    ['test-semi', 'plasma_dispersion.row_limits.0.var', 'N', /row_limits\.0/],
    ['test-semi', 'srh.missing', undefined, /N\/A coefficient needs/],
    ['test-semi', 'srh', { value: 'N/A', alternatives: [] }, /N\/A model needs `missing`/],
    ['test-semi', 'srh', { value: 'N/A', missing: 'x', law: 'srh-lifetimes', alternatives: [] }, /an N\/A model holds no law/],
    ...['basis', 'source', 'locator', 'accessed', 'uncertainty', 'conditions', 'fitted_to'].map((k): [string, string, unknown, RegExp] => ['test-semi', `intrinsic_density.${k}`, undefined, new RegExp(`${k} required for a model with values`)]),
    ['test-semi', 'intrinsic_density.source', 'nowhere', /source 'nowhere' not in sources/],
    ['test-semi', 'intrinsic_density.conditions', { T: '3 furlong' }, /conditions\.T/],
    ['test-semi', 'mobility_low_field.alternatives.1.id', 'caughey', /duplicate alternative id/],
    ['test-semi', 'mobility_low_field.alternatives.0.sets.hole.params.alpha', undefined, /alternatives\.caughey\.sets\.hole\.params\.alpha/],
    ['test-polymer', 'viscoelastic.law', undefined, /law: required: prony/],
    ['test-polymer', 'viscoelastic.modulus', undefined, /modulus: required/],
    ['test-polymer', 'viscoelastic.form', undefined, /form: required/],
    ['test-polymer', 'viscoelastic.M0', undefined, /M0: the relative/],
    ['test-polymer', 'viscoelastic.M0.unit', 'K', /M0: the relative/],
    ['test-polymer', 'viscoelastic.M_inf', { value: 1, unit: 'GPa' }, /belongs to the other form/],
    ['test-polymer', 'viscoelastic.terms', undefined, /terms: required/],
    ['test-polymer', 'viscoelastic.terms.1.tau', 0.5, /strictly increasing/],
    ['test-polymer', 'viscoelastic.terms.1.g', -0.1, /positive g/],
    ['test-polymer', 'viscoelastic.terms.1.g', 0.6, /sum of g exceeds 1/],
    ['test-polymer', 'viscoelastic.bulk', undefined, /bulk: required/],
    ['test-polymer', 'viscoelastic.alternatives.0.modulus', 'K', /already K/],
    ['test-polymer', 'viscoelastic.alternatives.0.bulk.terms.0.g', 2, /bulk\.terms: the sum of g/],
    ['test-polymer', 'viscoelastic.window', undefined, /window: required/],
    ['test-polymer', 'viscoelastic.window.time_s', [0, 1], /ranges must be positive/],
    ['test-polymer', 'viscoelastic.window.T_K', [270, 330], /outside the shift range/],
    ['test-polymer', 'viscoelastic.shift', undefined, /shift: required/],
    ['test-polymer', 'viscoelastic.shift.log_base', undefined, /log_base/],
    ['test-polymer', 'viscoelastic.shift.C1', -1, /C1 and C2 must be positive/],
    ['test-polymer', 'viscoelastic.shift.range_K', [340, 280], /range must be \[lo, hi\] in K/],
    ['test-polymer', 'viscoelastic.shift.range_K', [200, 340], /pole of the WLF law/],
    ['test-polymer', 'viscoelastic.alternatives.0.shift.below.Q_over_R', -1, /Q_over_R must be positive/],
    ['test-polymer', 'viscoelastic.alternatives.0.shift.below.T_ref', 299, /same T_ref/],
    ['test-polymer', 'viscoelastic.alternatives.0.shift.T_switch', 310, /must reach T_switch/],
    ['test-polymer', 'viscoelastic.alternatives.0.shift.above.T', [300, 300, 340], /strictly increasing and as long/],
    ['test-polymer', 'viscoelastic.alternatives.0.shift.above.log_aT', [1, -2, -3], /log_aT must be 0 at T_ref/],
    ['test-metal', 'plasticity.law', undefined, /law: required: bilinear/],
    ['test-metal', 'plasticity.hardening', undefined, /hardening: required/],
    ['test-metal', 'plasticity.measure', undefined, /measure: required/],
    ['test-metal', 'plasticity.measure', 'engineering', /only a table can be converted/],
    ['test-metal', 'plasticity.yield_definition', undefined, /yield_definition: required/],
    ['test-metal', 'plasticity.unit', 'K', /needs a stress unit/],
    ['test-metal', 'plasticity.strain', undefined, /strain: required/],
    ['test-metal', 'plasticity.strain.range', [0.1, 0], /hi > lo >= 0/],
    ['test-metal', 'plasticity.alternatives.1.strain', { range: [0, 1] }, /sets its own strain range/],
    ['test-metal', 'plasticity.alternatives.1.E', undefined, /need the modulus used/],
    ['test-metal', 'plasticity.sets', undefined, /sets: required/],
    ['test-metal', 'plasticity.sets.1.T', 300, /T must be in K and strictly increasing/],
    ['test-metal', 'plasticity.sets.0.H', undefined, /takes T, sigma_y, H/],
    ['test-metal', 'plasticity.sets.0.H', -1, /H and Q not negative/],
    ['test-metal', 'plasticity.alternatives.1.sets.0.strain', [0.001, 0.01, 0.05], /strain starts at 0/],
    ['test-metal', 'plasticity.alternatives.1.sets.0.stress', [100, 150, 120], /past necking/],
    ['test-metal', 'creep', (raw('test-solder').models as Record<string, unknown>).creep, /anand already contains hardening/],
    ['test-metal', 'magnetism', {}, /magnetism|[Uu]nrecognized/],
  ];
  for (const [id, path, value, re] of X) {
    const doc = structuredClone(raw(id));
    const keys = path.split('.'), last = keys.pop() as string;
    const at = keys.reduce((o, k) => o[k] as Record<string, unknown>, doc.models as Record<string, unknown>);
    if (value === undefined) delete at[last]; else at[last] = value;
    const got = validateDoc(doc, id).issues.map((i) => `${i.path}: ${i.message}`);
    assert.ok(got.some((s) => re.test(s)), `${id} ${path}: expected ${re}, got\n${got.join('\n') || '(no issues)'}`);
  }
});
