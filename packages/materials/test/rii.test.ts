// SPDX-License-Identifier: GPL-3.0-or-later
// Import of refractiveindex.info entries. The fixture entries and their numbers are synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { checkObservations } from '../src/observations.ts';
import { readObservationFiles } from '../src/observations-node.ts';
import { formulaGrid, observationsCsv, parseRii, riiFormula, riiTables, sourcesCsv, type RiiEntry, type RiiList } from '../src/rii.ts';

const read = (e: string): string => readFileSync(resolve(import.meta.dirname, 'fixtures/rii', `${e}.yml`), 'utf8');
const list = { commit: 'abc', read_date: '2026-12-26', window_um: [0.2, 12] as [number, number] };
const film: RiiEntry = { entry: 'film', source_id: 'rii_film', form: 'film', process: 'evaporated', duplicate_of: 'x--n--001' };
const run = (...entries: RiiEntry[]): ReturnType<typeof riiTables> => riiTables({ id: 'optical-test', entries }, list, read);

test('rii: tables pass the checker, window and conditions are kept', () => {
  const t = run(film, { entry: 'crystal-o', source_id: 'rii_o', form: 'bulk' });
  const files = new Map([['optical-test.csv', observationsCsv(t.observations)], ['optical-test.sources.csv', sourcesCsv(t.sources)], ...t.curves]);
  assert.deepEqual(checkObservations({ files, curatedIds: new Set(['optical-test']) }), []);
  assert.deepEqual(t.observations.map((r) => r.obs_id), ['optical-test--n--001', 'optical-test--kappa--001', 'optical-test--n--002', 'optical-test--kappa--002']);
  const [n, k, o] = t.observations as [Record<string, string>, Record<string, string>, Record<string, string>];
  assert.equal(t.curves.get(n.curve as string), 'wavelength_um,n\n3.00E-1,1.50\n1.00E+0,1.450\n'); // numbers as printed, 0.1 and 13 um cut
  assert.equal(n.wavelength_um, '0.3..1');
  assert.equal(n.thickness_um, '0.1');
  assert.equal(n.T_K, 'N/A'); // 300 C is the deposition temperature
  assert.match(n.conditions as string, /5 x 10\^-3 doping; temperature not stated; air or vacuum index not stated/);
  assert.match(n.note as string, /DUPLICATE: x--n--001; entry spans 0\.1 to 13 um, kept 0\.2 to 12 um/);
  assert.doesNotMatch(k.conditions as string, /air or vacuum/);
  assert.equal(o.T_K, '293');
  assert.equal(o.component, 'o');
  assert.match(o.conditions as string, /formula 1: .*C1\.\. = 0 1 0\.1 0\.5 10; stated range 0\.5 to 2 um/);
  assert.equal(t.sources[0]?.doi_or_url, '10.0000/test.1');
  assert.equal(t.sources[0]?.year, '2001');
  assert.match(t.sources[0]?.note ?? '', new RegExp(`primary not read, taken from refractiveindex.info: database/data/film.yml at commit abc, sha256 ${createHash('sha256').update(read('film')).digest('hex')}`));
});

test('rii: formulas, inside the stated range only', () => {
  const L = 1.5, L2 = L * L, near = (a: number, b: number): void => assert.ok(Math.abs(a - b) < 1e-12, `${a} ${b}`);
  near(riiFormula(1, [0.1, 2, 0.3], L), Math.sqrt(1.1 + 2 * L2 / (L2 - 0.09)));
  near(riiFormula(2, [0.1, 2, 0.3], L), Math.sqrt(1.1 + 2 * L2 / (L2 - 0.3)));
  near(riiFormula(4, [3, 1, 2, 0.5, 2, 0.4, 0, 0.3, 1, 0.01, 2], L), Math.sqrt(3 + L2 / (L2 - 0.25) + 0.4 / (L2 - 0.3) + 0.01 * L2));
  near(riiFormula(5, [1.4, 0.01, -2], L), 1.4 + 0.01 / L2);
  near(riiFormula(7, [3, 0.1, 0.2, 0.01, 0.001, 0.0001], L), 3 + 0.1 / (L2 - 0.028) + 0.2 / (L2 - 0.028) ** 2 + 0.01 * L2 + 0.001 * L2 ** 2 + 0.0001 * L2 ** 3);
  assert.throws(() => riiFormula(3, [1], L), /formula 3 is not implemented/);
  assert.throws(() => riiFormula(1, [-5], L), /n\^2/);
  // published check: Malitson 1965 fused silica, n_d = 1.45846 at 0.5876 um
  assert.equal(riiFormula(1, [0, 0.6961663, 0.0684043, 0.4079426, 0.1162414, 0.8974794, 9.896161], 0.5876).toFixed(4), '1.4585');
  const g = formulaGrid(0.5, 2);
  assert.ok(g[0] === 0.5 && g.at(-1) === 2 && g.includes(1.55) && g.every((x, i) => i === 0 || x > (g[i - 1] as number)));
});

test('rii: damaged entries are refused unless the list says what to do', () => {
  assert.throws(() => parseRii(read('crystal-o').replace('temperature: 293', 'temperature: 20')), /temperature 20 in CONDITIONS, 293\.15 K in the comment/);
  assert.throws(() => parseRii(read('crystal-o').replace('0.7 2e-6', '0.6 2e-6')), /does not increase/);
  assert.equal(parseRii(read('crystal-o').replace('0.7 2e-6', '0.7 2e-6\n        0.7 9e-6'), ['0.7 9e-6']).blocks[1]?.quantities[0]?.points.length, 2);
  assert.throws(() => run({ ...film, T_K: 300 }), /T_K is replaced without a reason/);
  assert.throws(() => run({ entry: 'film', source_id: 'a', drop: ['x'] }), /data line is replaced without a reason/);
});

test('rii: the entry list and the stored tables agree', () => {
  const l = parse(readFileSync(resolve(import.meta.dirname, '../scripts/rii-entries.yaml'), 'utf8')) as RiiList;
  const files = readObservationFiles();
  for (const m of l.materials) {
    assert.ok(m.id.startsWith('optical-') && files.has(`${m.id}.csv`), m.id);
    const s = files.get(`${m.id}.sources.csv`) as string;
    assert.equal(new Set(m.entries.map((e) => e.source_id)).size, m.entries.length);
    for (const e of m.entries) assert.ok(s.includes(`database/data/${e.entry}.yml at commit ${l.commit}`), e.entry);
  }
});
