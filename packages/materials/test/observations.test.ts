// SPDX-License-Identifier: GPL-3.0-or-later
// Observation and interface tables: checker and spread report. All fixture values are synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { checkObservations, parseCsv, parseCondition } from '../src/observations.ts';
import { readObservationFiles } from '../src/observations-node.ts';
import { spreadReport, spreadCsv, OTHER_FORM, type SpreadRow } from '../src/spread.ts';
import { parseMaterialText } from '../src/validate.ts';
import { createLibrary } from '../src/library.ts';
import { defaultLibrary } from '../src/node.ts';

const fixture = readObservationFiles(resolve(import.meta.dirname, 'fixtures/observations'));
const curatedIds = new Set(['test-solid', 'test-film']);
const T = 'test-solid.csv', S = 'test-solid.sources.csv', C = 'curves/test-solid--k--004.csv', I = 'interfaces/test-film--test-solid.csv';

/** Check the fixture after replacing text in one file; returns "severity column message" lines. */
function checkWith(file: string, from: string, to: string): string[] {
  const files = new Map(fixture), old = files.get(file) as string;
  assert.ok(old.includes(from), `fixture ${file} holds '${from}'`);
  files.set(file, old.replace(from, to));
  return checkObservations({ files, curatedIds }).map((i) => `${i.severity} ${i.column ?? '-'} ${i.message}`);
}
const has = (out: string[], re: RegExp): void => assert.ok(out.some((s) => re.test(s)), `${re} in:\n${out.join('\n') || '(no issues)'}`);

test('fixture tables are clean', () => {
  assert.equal(fixture.size, 5);
  assert.deepEqual(checkObservations({ files: fixture, curatedIds }), []);
});

test('csv: quoted commas, doubled quotes, CRLF, unclosed quote', () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, y","say ""z"""\r\n'), { header: ['a', 'b'], rows: [{ line: 2, cells: ['x, y', 'say "z"'] }] });
  assert.match(parseCsv('a,b\n"x,y\n').error ?? '', /never closed/);
  assert.deepEqual(parseCondition('200..400'), [200, 400]);
  assert.equal(parseCondition('400..200'), null);
});

test('checker: each broken table gives its error', () => {
  const cases: Array<[string, string, string, RegExp]> = [
    [T, 'thickness_um,', 'thickness,', /error - missing columns: thickness_um/],
    [T, 'test-solid--k--002', 'test-solid--k--001', /error obs_id duplicate id/],
    [T, 'test-solid--k--002', 'test-solid--rho--002', /error obs_id .* should be test-solid--k--NNN/],
    [T, '110,W/(m*K)', 'about 110,W/(m*K)', /error value 'about 110' is not a number/],
    [T, '110,W/(m*K)', 'N/A,W/(m*K)', /error value/],
    [T, '110,W/(m*K)', '110,Pa', /error unit .*another dimension/],
    [T, '110,W/(m*K)', '1.1,W/(cm*K)', /warning unit .*not the SI unit/],
    [T, '110,W/(m*K)', '110,W/furlong', /error unit .*does not parse/],
    [T, ',300,N/A,N/A,N/A,steady', ',room,N/A,N/A,N/A,steady', /error T_K 'room'/],
    [T, ',300,N/A,N/A,N/A,steady', ',,N/A,N/A,N/A,steady', /error T_K empty; write N\/A/],
    [T, 'synth-b,p.2', 'synth-z,p.2', /error source_id source 'synth-z' not in/],
    [T, 'measured,N/A,5%', 'guessed,N/A,5%', /error basis/],
    [T, 'measured,N/A,5%', 'fitted,N/A,5%', /error fitted_to/],
    [T, '5%,stated', '5%,N/A', /error uncertainty_origin uncertainty given without/],
    [T, '"flash, laser"', 'flash, laser', /error - 24 cells, header has 23/],
    [T, 'curves/test-solid--k--004.csv', 'curves/missing.csv', /error curve .*not found/],
    [T, 'curves/test-solid--k--004.csv', '/Users/someone/k.csv', /error - absolute local path/],
    [T, 'p.4,primary_read,synthetic', 'p.4,primary_read,\u{1F600}', /error - emoji/],
    [C, '400,80', '400,eighty', /error - curve cells must be numbers/],
    [S, '2026-12-26', '2026-13-26', /error read_date/],
    [S, 'synth-b,Synth', 'synth-a,Synth', /error source_id duplicate source/],
    [I, 'pressure_Pa,', 'pressure,', /error - missing columns: pressure_Pa/],
    [I, '1e-8,m^2*K/W', '1e8,W/(m^2*K)', /error unit .*another dimension than R_th_boundary/],
    [I, ',test-film,test-solid,', ',test-solid,test-film,', /error material_a/],
  ];
  for (const [file, from, to, re] of cases) has(checkWith(file, from, to), re);
});

test('checker: a new property name or an extra last column warns and does not fail', () => {
  const prop = checkWith(T, 'test-solid--k--005,test-solid,film,sputtered,0.5,k', 'test-solid--sigma_y--005,test-solid,film,sputtered,0.5,sigma_y');
  assert.deepEqual(prop, ["warning property new property name 'sigma_y'"]);
  const files = new Map(fixture);
  files.set(S, (fixture.get(S) as string).trimEnd().split('\n').map((l, i) => l + (i ? ',N/A' : ',extra')).join('\n'));
  assert.deepEqual(checkObservations({ files, curatedIds }).map((i) => i.severity), ['warning']);
});

test('checker: URLs, (c) and Greek letters are not paths or emoji', () => {
  assert.deepEqual(checkWith(S, 'N/A,N/A,N/A,N/A,primary_read', 'https://example.org/home/x,N/A,open,\u00A9 publisher \u03BC \u2192,primary_read'), []);
});

const doc = parseMaterialText(`
schema: amp-material/0
id: test-solid
name: synthetic
class: crystal
description: synthetic test material
verified_on: 2026-12-26
sources: {s: {citation: synthetic, access: open, read: synthetic}}
properties:
  k: {value: 1.05, unit: W/(cm*K), basis: measured, source: s, locator: x, accessed: 2026-12-26, uncertainty: {na: x}, conditions: {}, valid: {T: {unit: degC, range: [25, 25]}}, alternatives: []}
  n: {value: 2.05, unit: "1", n_medium: vacuum, basis: measured, source: s, locator: x, accessed: 2026-12-26, uncertainty: {na: x}, conditions: {}, valid: {lambda: {unit: um, range: [1.5, 1.6]}}, alternatives: []}
`, 'test-solid');
assert.deepEqual(doc.issues, []);
const lib = createLibrary([doc.doc!]);

test('spread: groups by condition, reads curves, puts the default beside, says when it cannot compare', () => {
  const { rows, notCompared, skippedSets } = spreadReport(fixture, lib);
  assert.deepEqual(skippedSets, { rows: 0, sets: 0 });
  assert.deepEqual(notCompared, []);
  const get = (p: string, form: string, k: keyof SpreadRow, v: string): SpreadRow => {
    const r = rows.filter((x) => x.property === p && x.form === form && x[k] === v);
    assert.equal(r.length, 1, `${p} ${form} ${k}=${v}`);
    return r[0] as SpreadRow;
  };
  // 298 K and 300 K together, plus the curve 140 -> 80 over 200..400 K read at 299 K: 110.3
  const k = get('k', 'bulk', 'T_K', '299');
  assert.deepEqual([k.n, k.n_sources, k.min, k.median], [3, 2, 100, 110]);
  assert.ok(Math.abs((k.max as number) - 110.3) < 1e-9);
  assert.ok(Math.abs((k.default as number) - 105) < 1e-9); // stated at 25 C, unit converted
  const hot = get('k', 'bulk', 'T_K', '500');
  assert.deepEqual([hot.n, hot.default], [1, null]);
  assert.match(hot.note, /one observation; default is stated for T_K 298\.15\.\.298\.15 only/);
  assert.equal(get('k', 'film', 'T_K', '300').thickness_um, '0.5');
  // wavelengths are never mixed
  const n = get('n', 'bulk', 'wavelength_um', '1.55');
  assert.deepEqual([n.n, n.default], [1, 2.05]);
  assert.match(n.note, /default states no T_K/);
  assert.equal(get('n', 'bulk', 'wavelength_um', '0.633').default, null);
  const e = get('eps_r', 'bulk', 'T_K', '300');
  assert.deepEqual([e.n, e.min, e.max], [2, null, null]);
  assert.match(e.note, /cannot compare: frequency_Hz not stated; no curated value/);
  assert.equal(spreadCsv({ rows, notCompared, skippedSets }).split('\n').length, rows.length + 1);
});

test('spread: a curve alone is read at 300 K; unreadable rows are listed, not dropped silently', () => {
  const files = new Map(fixture);
  const keep = (fixture.get(T) as string).split('\n').filter((l) => /^obs_id|k--004|k--005/.test(l)).join('\n');
  files.set(T, keep.replace(',20,W/(m*K)', ',twenty,W/(m*K)'));
  const { rows, notCompared } = spreadReport(files, lib);
  assert.deepEqual(rows.map((r) => [r.T_K, r.n, r.median]), [['300', 1, 110]]);
  assert.deepEqual(notCompared, [{ obs_id: 'test-solid--k--005', reason: 'value is not a number or a range' }]);
});

test('set_id: tables pass with and without the optional last column; a set of one row warns', () => {
  const files = new Map(fixture);
  const withSets = (ids: string[]): string[] => {
    files.set(T, (fixture.get(T) as string).trimEnd().split('\n').map((l, i) => `${l},${i === 0 ? 'set_id' : ids[i - 1] ?? ''}`).join('\n'));
    return checkObservations({ files, curatedIds }).map((i) => `${i.severity} ${i.column ?? '-'} ${i.message}`);
  };
  assert.deepEqual(withSets(['fit-a', 'fit-a', 'N/A']), []);
  // the report leaves out the rows of a set and counts them
  const all = spreadReport(fixture, lib), r = spreadReport(files, lib), count = (x: typeof r): number => x.rows.reduce((s, q) => s + q.n, 0);
  assert.deepEqual(r.skippedSets, { rows: 2, sets: 1 });
  assert.ok(count(r) < count(all));
  assert.deepEqual(withSets(['fit-a']), ["warning set_id set 'fit-a' has only this row"]);
});

test('value range: accepted by the checker; sets min and max, not the median, and is counted apart', () => {
  assert.deepEqual(checkWith(T, '110,W/(m*K)', '90..130,W/(m*K)'), []);
  has(checkWith(T, '110,W/(m*K)', '130..90,W/(m*K)'), /error value/);
  const files = new Map(fixture);
  files.set(T, (fixture.get(T) as string).split('\n').filter((l) => !/k--004/.test(l)).join('\n').replace('110,W/(m*K)', '90..130,W/(m*K)'));
  const r = spreadReport(files, lib).rows.find((x) => x.property === 'k' && x.form === 'bulk' && x.T_K === '299') as SpreadRow;
  assert.deepEqual([r.n, r.n_ranges, r.min, r.median, r.max], [1, 1, 90, 100, 130]);
});

test('other form: the base material is shown in its own column, never as the default', () => {
  assert.equal(OTHER_FORM.get('copper-plated'), 'copper');
  const files = new Map([['copper-plated.csv', (fixture.get(T) as string).replaceAll('test-solid', 'copper-plated')], ['curves/copper-plated--k--004.csv', fixture.get(C) as string]]);
  const r = spreadReport(files, defaultLibrary()).rows.find((x) => x.property === 'k' && x.form === 'bulk' && x.T_K === '299') as SpreadRow;
  assert.equal(r.default, null);
  assert.equal(r.other_form, 'copper');
  assert.equal(r.other_form_default, defaultLibrary().getProperty('copper', 'k', { T: 299 }).value);
  assert.equal(spreadReport(fixture, lib).rows[0]?.other_form, 'N/A');
});
