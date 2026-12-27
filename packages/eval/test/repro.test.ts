// SPDX-License-Identifier: GPL-3.0-or-later
// Reproduction helpers (src/repro): setup messages, freeze and key guards, and a whole run on a heated slab whose
// "measured" values are synthetic. Slab with source Q, T = 0 on two sides: T_max = Q L^2 / (8 k).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { step, type RunOptions } from '../src/repro/cli.ts';
import { interpolate, keyRows, keyValue, within } from '../src/repro/compare.ts';
import { applySet, evalNumber, loadEngine, toUnit } from '../src/repro/model.ts';
import { keyRefProblems, setupProblems } from '../src/repro/setup.ts';
import { peak } from '../src/repro/solve.ts';

const MODEL = `schema: amp-spec/0
id: slab
title: Heated slab
params: {L: {value: 1, unit: m}, k: {value: 1, unit: W/(m*K)}, Q: {value: 8, unit: W/m^3}}
geometry: {dim: 2, features: [{id: s, type: rect, settings: {size: [L, L], center: [L/2, L/2]}}]}
materials: [{id: m, override: {k: k}, select: ['dom:s']}]
physics:
  - {id: ht, type: heat, select: ['dom:s'], bcs: [{id: c, type: temperature, select: ['bnd:s.left', 'bnd:s.right'], settings: {T: 0 K}}, {id: q, type: heat-source, select: ['dom:s'], settings: {Q: Q}}]}
mesh: {size: {hmax: L/4}}
studies: [{id: std, type: stationary, physics: [ht]}]
`;
const SETUP = `schema: amp-repro/0
id: slab-test
title: Heated slab
citation: Synthetic, no paper
blind: blind.yaml
model: model.yaml
mesh: {levels: [1, 0.5], limit_pct: 1}
targets:
  - {id: T1, label: Hottest temperature, unit: K, extract: {kind: scalar, name: T_max}, key: {target: 0, at: 1}, limit: {rel: 0.01}, simple: Q*L^2/(8*k)}
  - {id: T2, label: Hottest temperature at twice the source, unit: K, params: {Q: 16}, extract: {kind: scalar, name: T_max}, key: {target: 0, at: 2}, limit: {abs: 0.05}}
  - {id: ratio, label: Ratio, unit: '1', extract: {kind: combine, expr: b/a, targets: {a: T1, b: T2}}}
  - {id: curve, label: Temperature against size, unit: K, extract: {kind: scalar, name: T_max}, curve: {param: L, values: [1, 2], scale: log}, key: {target: 1}, limit: {factor: 1.5}, gated: false}
known:
  - {id: conductivity 2, unit: K, params: {k: 2}, extract: {kind: scalar, name: T_max}, exact: Q*L^2/(8*k), limit: {rel: 0.001}}
vary: {targets: [T1], changes: [{param: k, values: [0.5]}, {id: stronger source, set: {params.Q.value: 10}}]}
`;
const BLIND = `targets: [{quantity: temperature, unit: K, compute_at: [1, 2]}, {quantity: curve, unit: '[m, K]', compute_at: withheld}]\n`;
const KEY = `targets: [{quantity: temperature, unit: K, basis: measured, uncertainty: 0.01 K, points: [[1, 1.005], [2, 2.5]]}, {quantity: curve, basis: paper_sim, points: [[1.5, 2.25], [3, 9]]}]\n`;

function folder(setup = SETUP): { dir: string; run: (name?: string, o?: RunOptions) => Promise<{ code: number; out: string }>; write: (f: string, t: string) => void; read: (f: string) => any; done: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'amp-repro-'));
  const write = (f: string, t: string): void => writeFileSync(join(dir, f), t);
  write('setup.yaml', setup); write('model.yaml', MODEL); write('blind.yaml', BLIND); write('blind.key.yaml', KEY);
  return {
    dir, write, read: (f) => JSON.parse(readFileSync(join(dir, f), 'utf8')), done: () => rmSync(dir, { recursive: true, force: true }),
    run: async (name, o = {}) => { let out = ''; const code = await step(join(dir, 'setup.yaml'), name, { log: false, out: (s) => { out += s; }, ...o }); return { code, out }; },
  };
}

test('setup problems are named in plain words, all at once', async () => {
  const { parse } = await import('yaml');
  assert.deepEqual(setupProblems(parse(SETUP)), []);
  const bad = parse(SETUP) as any;
  bad.modle = 1; delete bad.targets[0].limit; bad.targets[1].extract = { kind: 'mode' }; bad.targets[2].extract.targets.a = 'nope'; bad.mesh.levels = [0.5, 1]; bad.known = []; bad.hook = { file: 'h.ts' }; bad.blind = 'x.key.yaml';
  const p = setupProblems(bad).join('\n');
  for (const re of [/unknown entry 'modle'/, /'T1'\.limit: a limit is missing/, /'T2'\.extract: kind 'mode' needs a mode rule/, /'nope' is not a target that is solved directly/, /coarse to fine/, /known: at least one test/, /'gap' is missing/, /this is the key file/]) assert.match(p, re);
  assert.match(setupProblems(null)[0]!, /not a list/);
});

test('mode choice: near and degenerate are accepted and checked', async () => {
  const { parse } = await import('yaml');
  const s = parse(SETUP) as any, rule = { kind: 'pattern', pattern: { x: 'x' } };
  s.mode = { rule, near: 0.01, degenerate: 1e-4 };
  assert.deepEqual(setupProblems(s), []);
  s.mode = { rule, near: -1 };
  assert.match(setupProblems(s).join(), /mode\.near: a relative difference/);
});

test('set edits a model by path, members of lists by id', () => {
  const m: any = { materials: [{ id: 'Si', override: { C: { c11: 1 } } }], provenance: { values: { 'materials.Si.override.C': {}, other: {} } } };
  applySet(m, { 'materials.Si.override.C.c11': 2 });
  assert.equal(m.materials[0].override.C.c11, 2);
  applySet(m, { 'materials.Si.override.C': null });
  assert.deepEqual([m.materials[0].override, Object.keys(m.provenance.values)], [{}, ['other']]);
  assert.throws(() => applySet(m, { 'materials.Ge.override.n': 4 }), /no 'Ge' here \(there is: Si\)/);
});

test('key lookup, interpolation and limits', () => {
  const key = { targets: [{ points: [[364, 11.6], [412, 10.3]] }, { value: 3 }, { value: { width_1um: 0.5 } }, { value: [['A', 7.8, 100], ['B', 7.9, 200]] }, { points: [19.2, 2.3] }, { value: '2 to 3' }] };
  assert.equal(keyValue(key, { target: 0, at: 412 }), 10.3);
  assert.equal(keyValue(key, { target: 1 }), 3);
  assert.equal(keyValue(key, { target: 2, at: 'width_1um' }), 0.5);
  assert.throws(() => keyValue(key, { target: 3, at: 'B' }), /more than one cell can be the value.*0 row name, 1 number, 2 number/);
  assert.equal(keyValue(key, { target: 3, at: 'B', column: 1 }), 7.9);
  assert.equal(keyValue(key, { target: 4, column: 1 }), 2.3);
  assert.throws(() => keyValue(key, { target: 5 }), /not one number/);
  assert.throws(() => keyValue(key, { target: 0, at: 1 }), /no row '1'/);
  assert.throws(() => keyValue(key, { target: 9 }), /has no target 9/);
  const nested = { targets: [{ value: { A: { 60: [1, 2], 80: [3, 4] }, B: { 60: [5, 6] } } }] };
  assert.equal(keyValue(nested, { target: 0, at: 'A,80', column: 0 }), 3);
  assert.equal(keyValue(nested, { target: 0, at: 'B,60', column: 0 }), 5);
  assert.throws(() => keyValue(nested, { target: 0, at: 'B,60' }), /0 number, 1 number/);
  assert.throws(() => keyValue(nested, { target: 0, at: 'B,80' }), /no row 'B,80'/);
  assert.throws(() => keyValue(nested, { target: 0, at: 'A,60,1' }), /no row/);
  const grid = { targets: [{ points: [[0, 0, 5], [0, 1.5, 6], [2, 1.5, 7]] }] };
  assert.equal(keyValue(grid, { target: 0, at: '0,1.5' }), 6);
  assert.equal(keyValue(grid, { target: 0, at: 2, column: 2 }), 7);
  assert.throws(() => keyValue(grid, { target: 0, at: 2 }), /Name it with 'column'/);
  assert.throws(() => keyValue(grid, { target: 0, at: '0,1.5', column: 1 }), /part of the row name/);
  assert.throws(() => keyValue(grid, { target: 0, at: 0 }), /2 rows match '0'/);
  assert.deepEqual(keyRows(key, { target: 0 }), [[364, 11.6], [412, 10.3]]);
  assert.equal(interpolate([1, 2, 4], [1, 4, 16], 3), 10);
  assert.ok(Math.abs(interpolate([1, 2, 4], [-1, -4, -16], 3, 'log')! + 9) < 1e-12);
  assert.equal(interpolate([1, 2], [1, 2], 3), null);
  assert.deepEqual([within(2, 1, { factor: 2 }), within(0.4, 1, { factor: 2 }), within(-1, 1, { factor: 2 }), within(1.02, 1, { rel: 0.03 }), within(1.2, 1, { abs: 0.1 })], [true, false, false, true, false]);
});

test('key: uncertainty cells, ranges, means, plain lists; messages hold no value of the key', () => {
  const key = { targets: [
    { points: [[1.2, 71.31, 7.77], [2.9, 73.31, 7.77]] }, { points: [71.31, 73.31, 78.31] }, { points: [['a', 71.31, 'read twice'], ['b', '71.31 to 73.31', 7.77]] },
    { value: { S: { spot: [71.31, 7.77] } } }, { value: '71.31 to 73.31' }, { points: [[71.31, 7.77], [71.31, 7.78]] },
  ] };
  const blind = { compute_at: [5, 10, 20] };
  assert.equal(keyValue(key, { target: 0, mean: [1.2, 2.9], column: 1 }), 72.31);
  assert.equal(keyValue(key, { target: 1, column: [0, 1] }), 72.31);
  assert.equal(keyValue(key, { target: 1, at: 10 }, blind), 73.31);
  assert.equal(keyValue(key, { target: 1, mean: [5, 10] }, blind), 72.31);
  assert.equal(keyValue(key, { target: 2, at: 'a' }), 71.31);   // a remark is not a candidate
  assert.equal(keyValue(key, { target: 1, at: 9 }, { compute_at: '4.6, 9.0, 19.6 GHz' }), 73.31);
  assert.throws(() => keyValue(key, { target: 1, at: 9 }, { compute_at: 'x = 4.6, 9.0, 19.6 mm' }), /does not name each/);
  assert.deepEqual([0, 1].map((nth) => keyValue(key, { target: 5, at: 71.31, nth })), [7.77, 7.78]);   // rows with one name
  const wrong: Array<[Parameters<typeof keyValue>[1], RegExp]> = [
    [{ target: 0, at: 1.2 }, /one may be the uncertainty/], [{ target: 0, mean: [1.2, 2.9] }, /one may be the uncertainty/], [{ target: 0 }, /name the row with 'at'/], [{ target: 0, at: 9 }, /no row '9' \(a list of 2 rows\)/],
    [{ target: 0, at: 1.2, column: 5 }, /column 5 is not there/], [{ target: 1 }, /more than one cell/], [{ target: 1, at: 7 }, /no such place/], [{ target: 2, at: 'b' }, /1 text, 2 number/], [{ target: 2, at: 'b', column: 1 }, /not one number \(text\)/],
    [{ target: 3, at: 'S,spot' }, /more than one cell/], [{ target: 3, at: 'S' }, /not one number \(table\)/], [{ target: 4 }, /not one number \(text\)/], [{ target: 5, at: 71.31 }, /2 rows match/], [{ target: 4, at: 'x' }, /single value/], [{ target: 5, at: 71.31, nth: 2 }, /nth 2 is not there/], [{ target: 1, at: 10, nth: 0 }, /share a name/],
  ];
  for (const [r, re] of wrong) assert.throws(() => keyValue(key, r, blind), (e: Error) => { assert.match(e.message, re); assert.doesNotMatch(e.message.replace(/'71.31'/, ''), /7[138]\.31|7\.7/); return true; });
  assert.throws(() => keyValue(key, { target: 1, at: 10 }), /does not name each of them/);
  assert.throws(() => keyRows(key, { target: 0 }), /row 0 from 0: more than one cell/);
  assert.deepEqual(keyRows(key, { target: 0, column: 1 }), [[1.2, 71.31], [2.9, 73.31]]);
  assert.deepEqual(keyRefProblems({ target: 0, mean: [1, 2], column: [0, 1], unit: 'K' }, 'k'), []);
  assert.equal(keyRefProblems({ target: 0, at: [1], mean: [1], column: -1, row: 1 }, 'k').length, 5);
});

test('percent as a unit, and the place of a maximum', async () => {
  await loadEngine();
  assert.equal(toUnit(0.25, '1', '%'), 25);
  assert.equal(toUnit(25, '%', '1'), 0.25);
  assert.equal(evalNumber('1/4', new Map(), '%'), 25);
  assert.throws(() => toUnit(1, '%', 'K'), /different dimensions/);
  const y = [0, 1, 2, 3, 4].map((x) => 9 - (x - 1.3) ** 2);
  assert.ok(Math.abs(peak(y, 8).at - 2.6) < 1e-12 && Math.abs(peak(y.map((v) => -v), 8, 'min').at - 2.6) < 1e-12);
  assert.deepEqual([peak([3, 2, 1], 2), peak([1, 2, 2, 1], 3).at], [{ at: 0, end: true }, 1.5]);
  assert.throws(() => peak([1, NaN], 1), /outside the model/);
});

test('points of probe and reduce follow the model parameters', async () => {
  const f = folder(`schema: amp-repro/0
id: points
title: Heated slab
citation: Synthetic, no paper
blind: blind.yaml
model: model.yaml
params: {L: 2}
mesh: {levels: [1, 0.5], limit_pct: 1}
targets:
  - {id: mid, label: Middle, unit: K, extract: {kind: probe, field: T, point: [L/2, 0.5*L]}, simple: Q*L^2/(8*k)}
  - {id: top, label: Highest of two, unit: K, extract: {kind: reduce, field: T, op: max, points: [[L/4, L/2], [L/2, L/2]]}}
  - {id: rise, label: Rise to the middle, unit: K, extract: {kind: expr, expr: a - b, terms: {a: {kind: probe, field: T, point: [L/2, 1]}, b: {kind: probe, field: T, point: [0, L/2]}}}}
known: none, a test
`);
  try {
    for (const x of ['check', 'freeze', 'run']) { const r = await f.run(x); assert.equal(r.code, 0, r.out); }
    const v = f.read('attempt-1/run.json').values;
    for (const id of ['mid', 'top', 'rise']) assert.ok(Math.abs(v[id].value - 4) < 1e-6, `${id} ${v[id].value}`);
    f.write('setup.yaml', readFileSync(join(f.dir, 'setup.yaml'), 'utf8').replace('point: [L/2, 0.5*L]', 'point: [Q, 0.5*L]'));
    const bad = await f.run('check');
    assert.equal(bad.code, 1); assert.match(bad.out, /target 'mid'.*'Q' does not have the unit m/);
  } finally { f.done(); }
});

test('a place in the key that is not clear is reported by check, without values, and never opens the key', async () => {
  const f = folder(), three = KEY.replace('[1, 1.005], [2, 2.5]', '[1, 1.005, 0.0123], [2, 2.5, 0.0123]').replace('basis: measured', 'basis: measured (read from a plot)');
  try {
    f.write('blind.key.yaml', three);
    const c = await f.run('check');
    assert.equal(c.code, 1);
    assert.match(c.out, /'T1': key target 0, row '1': more than one cell can be the value/); assert.match(c.out, /'T2'/);
    assert.doesNotMatch(c.out, /1\.005|2\.5|0\.0123/);
    assert.ok(!existsSync(join(f.dir, 'key-opened.json')) && !existsSync(join(f.dir, 'check.json')));
    // frozen before the key had this form: compare stops with the key still closed
    f.write('blind.key.yaml', KEY);
    for (const s of ['check', 'freeze', 'run']) assert.equal((await f.run(s)).code, 0, s);
    f.write('blind.key.yaml', three);
    await assert.rejects(f.run('compare'), (e: Error) => { assert.match(e.message, /the key stays closed: 2 place\(s\)[\s\S]*--key-map/); assert.doesNotMatch(e.message, /1\.005|2\.5|0\.0123/); return true; });
    assert.ok(!existsSync(join(f.dir, 'key-opened.json')));
    f.write('map.yaml', 'T1: {target: 0, at: 1, column: 1}\nT2: {target: 0, at: 2, colum: 1}\n');
    await assert.rejects(f.run('compare', { keyMap: join(f.dir, 'map.yaml') }), /key map 'T2': unknown entry 'colum'/);
    f.write('map.yaml', 'T1: {target: 0, at: 1, column: 1}\nT2: {target: 0, at: 2, column: 1}\n');
    await f.run('compare', { keyMap: join(f.dir, 'map.yaml') });
    const rows = f.read('attempt-1/comparison.json').rows;
    assert.deepEqual(rows.slice(0, 2).map((r: any) => [r.reference, r.reference_kind]), [[1.005, 'measured'], [2.5, 'measured']]);
  } finally { f.done(); }
});

test('absolute mesh limit, place of a maximum, percent limit and mesh level in a hook, through all steps', async () => {
  const f = folder(SETUP.replace(/targets:\n[\s\S]*known:/, `targets:
  - {id: T1, label: Hottest temperature, unit: K, extract: {kind: scalar, name: T_max}}
  - {id: T2, label: Same slab again, unit: K, params: {Q: 8}, extract: {kind: scalar, name: T_max}}
  - {id: zero, label: Zero by symmetry, unit: K, extract: {kind: combine, expr: a - b, targets: {a: T1, b: T2}}}
  - {id: where, label: Place of the maximum, unit: mm, extract: {kind: position, field: T, from: [0.2*L, L/2], to: [L, L/2]}}
  - {id: h, label: Mesh level, unit: '1', extract: {kind: hook}}
  - {id: share, label: Share, unit: '%', extract: {kind: combine, expr: a/b/4, targets: {a: T1, b: T2}}, key: {target: 0, mean: [1, 2]}, limit: {abs: 0.2}}
known:`).replace('limit_pct: 1}', 'limit_pct: 1, limit_abs: {zero: 1.0e-9}, converge: [zero, T1]}') + 'hook: {file: hook.ts, gap: none}\n');
  try {
    f.write('hook.ts', 'export const extract = (_s: any, c: any) => c.level;\n');
    f.write('blind.key.yaml', 'targets: [{unit: "%", basis: measured, points: [[1, 24.9], [2, 25.3]]}]\n');
    for (const s of ['check', 'freeze', 'run', 'converge', 'compare', 'report']) { const r = await f.run(s); assert.equal(r.code, 0, r.out); }
    const v = f.read('attempt-1/run.json').values;
    assert.ok(Math.abs(v.where.value - 300) < 0.5, String(v.where.value));
    assert.deepEqual([v.h.value, v.zero.value], [0.5, 0]);
    assert.ok(Math.abs(v.share.value - 25) < 1e-9);
    const c = f.read('attempt-1/converge.json').targets;
    assert.deepEqual([c[0].pass, c[0].last_change, c[0].limit_abs, c[1].pass, c[1].limit_abs], [true, 0, 1e-9, true, null]);
    const row = f.read('attempt-1/comparison.json').rows.find((r: any) => r.id === 'share');
    assert.ok(Math.abs(row.reference - 25.1) < 1e-9 && row.status === 'pass');
    assert.match(readFileSync(join(f.dir, 'attempt-1/RESULT.md'), 'utf8'), /0\.2 percentage points/);
    assert.equal(f.read('attempt-1/record.json').targets.find((t: any) => t.id === 'share').limit, '0.2 percentage points');
  } finally { f.done(); }
});

test('whole run: guards, results, resume, second attempt', async () => {
  const f = folder();
  try {
    for (const s of ['run', 'converge', 'vary', 'compare', 'report']) await assert.rejects(f.run(s), /not frozen yet/);
    await assert.rejects(f.run('freeze'), /was not checked/);
    const c = await f.run('check');
    assert.equal(c.code, 0, c.out);
    assert.ok(Math.abs(f.read('check.json').known[0].simulated - 0.5) < 1e-6);
    await f.run('freeze');
    await assert.rejects(f.run('freeze'), /already frozen/);
    const first = readFileSync(join(f.dir, 'attempt-1/freeze.json'), 'utf8');
    // the key stays closed until the run is finished
    await assert.rejects(f.run('compare'), /no finished run/);
    assert.ok(!existsSync(join(f.dir, 'key-opened.json')));

    await f.run('run');
    const run = f.read('attempt-1/run.json');
    assert.ok(Math.abs(run.values.T1.value - 1) < 1e-6 && Math.abs(run.values.ratio.value - 2) < 1e-6);
    assert.ok(run.peak_mb > 20 && run.solve_seconds > 0 && run.engine.source.length === 12 && run.after_key === false);
    const n = run.solves;
    // resume: finished solves are read back
    unlinkSync(join(f.dir, 'attempt-1/run.json'));
    assert.equal((await f.run('run')).out.match(/already solved/g)?.length, n);
    assert.match((await f.run('run')).out, /nothing to do/);

    await f.run('converge'); await f.run('vary');
    const vary = f.read('attempt-1/vary.json').rows;
    assert.ok(Math.abs(vary[0].change_pct - 100) < 1e-3 && Math.abs(vary[1].change_pct - 25) < 1e-3);
    await f.run('compare');
    const rows = f.read('attempt-1/comparison.json').rows;
    assert.deepEqual(rows.map((r: any) => [r.id, r.status]), [['T1', 'pass'], ['T2', 'fail'], ['ratio', 'info'], ['curve_1.5', 'info'], ['curve_3', 'pending']]);
    assert.ok(Math.abs(rows[0].simple - 1) < 1e-12 && Math.abs(rows[3].simulated - 2.25) < 1e-3 && rows[3].interpolated);
    assert.equal(f.read('key-opened.json')[0].attempt, 1);
    await f.run('report');
    const md = readFileSync(join(f.dir, 'attempt-1/RESULT.md'), 'utf8'), rec = f.read('attempt-1/record.json');
    assert.match(md, /1 of 2 graded targets/); assert.match(md, /outside the simulated range/); assert.match(md, /Uncertainty of the reference: .*0\.01 K/); assert.ok(!md.includes(f.dir));
    assert.equal(rec.schema, 'amp-measured/0');
    assert.deepEqual(rec.targets.map((t: any) => [t.id, t.status, t.limit]), [['T1', 'pass', '1 %'], ['T2', 'fail', '0.05 K'], ['curve_1.5', 'info', '1.5 to 3.375 K'], ['curve_3', 'pending', '6 to 13.5 K']]);
    f.write('attempt-1/RESULT.md', 'my text');
    await f.run('report');
    assert.equal(readFileSync(join(f.dir, 'attempt-1/RESULT.md'), 'utf8'), 'my text');

    // a changed limit is refused; it takes a new attempt with a reason, marked as not blind, and the first one is kept
    f.write('setup.yaml', SETUP.replace('{abs: 0.05}', '{abs: 5}'));
    for (const s of ['run', 'compare', 'report']) await assert.rejects(f.run(s), /changed after attempt 1 was frozen: setup\.yaml/);
    await f.run('check');
    await assert.rejects(f.run('freeze'), /Say why/);
    await f.run('freeze', { reason: 'wider limit' });
    const second = f.read('attempt-2/freeze.json');
    assert.deepEqual([second.attempt, second.reason, typeof second.key_opened_before], [2, 'wider limit', 'string']);
    assert.equal(readFileSync(join(f.dir, 'attempt-1/freeze.json'), 'utf8'), first);
    assert.match(readFileSync(join(f.dir, 'attempt-1/inputs/setup.yaml'), 'utf8'), /abs: 0\.05/);
    f.write('model.yaml', MODEL.replace('value: 8', 'value: 9'));
    await assert.rejects(f.run('run'), /changed after attempt 2 was frozen: model\.yaml/);
  } finally { f.done(); }
});

test('every hashed file is copied into the attempt, also models of single targets and material files', async () => {
  const f = folder(SETUP.replace('- {id: T1, label', '- {id: T0, model: other.yaml, label: Second model, unit: K, extract: {kind: scalar, name: T_max}}\n  - {id: T1, label'));
  try {
    f.write('other.yaml', MODEL.replace("override: {k: k}", 'ref: materials/silicon'));
    for (const x of ['check', 'freeze']) { const r = await f.run(x); assert.equal(r.code, 0, r.out); }
    const files = Object.entries(f.read('attempt-1/freeze.json').files as Record<string, string>), dir = join(f.dir, 'attempt-1/inputs');
    assert.deepEqual(files.map(([x]) => x.split('/').at(-1)).sort(), ['blind.yaml', 'model.yaml', 'other.yaml', 'setup.yaml', 'silicon.yaml']);
    for (const [x, h] of files) assert.equal(createHash('sha256').update(readFileSync(join(dir, x.split('/').at(-1)!))).digest('hex'), h);
  } finally { f.done(); }
});

test('a wrong place in the key is corrected beside the frozen setup', async () => {
  const f = folder(SETUP.replace('key: {target: 0, at: 2}', 'key: {target: 0, at: 7}'));
  try {
    const c = await f.run('check');
    assert.equal(c.code, 1); assert.match(c.out, /'T2': key target 0: no row '7'/);
    f.write('blind.key.yaml', KEY.replace('[2, 2.5]', '[7, 2.5]'));   // the key changes its form after the check
    for (const s of ['check', 'freeze', 'run']) assert.equal((await f.run(s)).code, 0, s);
    f.write('blind.key.yaml', KEY);
    await assert.rejects(f.run('compare'), /no row '7'[\s\S]*--key-map/);
    f.write('map.yaml', 'T2: {target: 0, at: 2}\n');
    await f.run('compare', { keyMap: join(f.dir, 'map.yaml') });
    await f.run('report');
    assert.match(readFileSync(join(f.dir, 'attempt-1/RESULT.md'), 'utf8'), /given after the freeze \(values unchanged\): T2/);
  } finally { f.done(); }
});

test('hook: used, hashed, reported as a gap, and kept away from the key', async () => {
  const f = folder(SETUP.replace('{kind: scalar, name: T_max}, key: {target: 0, at: 2}', '{kind: hook}, key: {target: 0, at: 2}') + 'hook: {file: hook.ts, gap: No average over the hot half}\n');
  try {
    f.write('hook.ts', "import { K } from './part.ts';\nexport const extract = (sol: any) => K * sol.scalars.T_max.value;\n");
    f.write('part.ts', 'export const K = 1.25; // blind.key.yaml\n');
    const c = await f.run('check');
    assert.equal(c.code, 1); assert.match(c.out, /'part\.ts' names a key file/);
    f.write('part.ts', 'export const K = 1.25;\n');
    for (const s of ['check', 'freeze', 'run', 'compare', 'report']) assert.equal((await f.run(s)).code, 0, s);
    assert.ok(Math.abs(f.read('attempt-1/run.json').values.T2.value - 2.5) < 1e-6);
    assert.match(readFileSync(join(f.dir, 'attempt-1/RESULT.md'), 'utf8'), /Paper-specific code `hook\.ts` \(extract T2\): No average over the hot half/);
    f.write('part.ts', 'export const K = 1.3;\n');
    await assert.rejects(f.run('converge'), /changed after attempt 1 was frozen: part\.ts/);
  } finally { f.done(); }
});

test('hook parameters: SI numbers of all model parameters in version 1, as written in version 0', async () => {
  const model = MODEL.replace('L: {value: 1, unit: m}', 'L: {value: 1000, unit: mm}, half: L/2');
  const hook = `let seen; export function edit(m, c) { seen = c.params; }
export function extract(sol, c) { return c.params.L === seen.L && c.params.half === seen.half ? c.params.L + 10 * (c.params.half ?? 0) : -1; }`;
  for (const [v, want] of [[1, 12], [0, 2000]] as const) {   // 2 m and half = 1 m; then the number as written
    const f = folder(`schema: amp-repro/${v}
id: hook-units
title: Heated slab
citation: Synthetic, no paper
blind: blind.yaml
model: model.yaml
params: {L: 2000}
hook: {file: hook.mjs, gap: a test}
mesh: {levels: [1, 0.5], limit_pct: 1}
targets: [{id: L, label: Side as the hook sees it, unit: '1', extract: {kind: hook}}]
known: none, a test
`);
    try {
      f.write('model.yaml', model); f.write('hook.mjs', hook);
      for (const x of ['check', 'freeze', 'run']) { const r = await f.run(x); assert.equal(r.code, 0, r.out); }
      assert.equal(f.read('attempt-1/run.json').values.L.value, want);
    } finally { f.done(); }
  }
});

test('a solve above the memory limit is stopped with a plain message and leaves no result', async () => {
  const f = folder();
  try {
    await f.run('check'); await f.run('freeze');
    await assert.rejects(f.run('run', { memory: 40 }), /above the limit of 40 MB/);
    assert.ok(!existsSync(join(f.dir, 'attempt-1/run.json')) && !readdirSync(join(f.dir, 'attempt-1')).includes('solves'));
  } finally { f.done(); }
});

test('check: a known answer outside its limit blocks the freeze; model errors are listed', async () => {
  const f = folder(SETUP.replace('exact: Q*L^2/(8*k)', 'exact: Q*L^2/(9*k)'));
  try {
    assert.equal((await f.run('check')).code, 1);
    await assert.rejects(f.run('freeze'), /known answer is outside/);
    f.write('setup.yaml', SETUP.replace('params: {Q: 16}', 'params: {QQ: 16}').replace('expr: b/a', 'expr: a*b'));
    const c = await f.run('check');
    assert.equal(c.code, 1);
    assert.match(c.out, /'QQ': no such param/); assert.match(c.out, /ratio: combine expr has dimension/);
  } finally { f.done(); }
});

test('a derived value: difference and ratio of key rows, one-sided limits, estimate of a combination', async () => {
  await loadEngine();
  const key = { targets: [{ points: [[1, 5], [2, 8]] }, { value: 4 }] };
  assert.equal(keyValue(key, { target: 0, expr: 'b - a', of: { a: { at: 1 }, b: { at: 2 } } }), 3);
  assert.equal(keyValue(key, { target: 0, expr: '100*(b/a - 1)', of: { a: { target: 1 }, b: { at: 2 } } }), 100);
  assert.throws(() => keyValue(key, { target: 0, expr: 'b - c', of: { b: { at: 2 } } }), (e: Error) => /key expression 'b - c'/.test(e.message) && !/8/.test(e.message));
  assert.match(keyRefProblems({ target: 0, expr: 'a' }, 'k').join(), /go together/);
  assert.match(keyRefProblems({ target: 0, expr: 'a', of: { a: { at: 1, unit: 'K' } } }, 'k').join(), /without expr, of or unit/);
  assert.deepEqual([within(0.1, 1, { side: 'below' }), within(1.02, 1, { side: 'below' }), within(1.02, 1, { side: 'below', rel: 0.05 }), within(0.5, 1, { side: 'above' }), within(9, 1, { side: 'above' }), within(-3, -2, { side: 'below' })], [true, false, true, false, true, true]);
  const f = folder(SETUP.replace('amp-repro/0', 'amp-repro/1').replace("targets: {a: T1, b: T2}}}", `targets: {a: T1, b: T2}}, key: {target: 0, expr: b/a, of: {a: {at: 1}, b: {at: 2}}}, limit: {side: below}}`)
    .replace('limit: {abs: 0.05}}', 'limit: {abs: 0.05}, simple: Q*L^2/(8*k)}'));
  try {
    assert.equal((await f.run('check')).code, 0);
    for (const s of ['freeze', 'run', 'converge', 'vary', 'compare', 'report']) await f.run(s);
    const q = f.read('attempt-1/comparison.json').rows.find((x: { id: string }) => x.id === 'ratio');
    assert.ok(Math.abs(q.reference - 2.5 / 1.005) < 1e-12 && q.status === 'pass' && Math.abs(q.simple - 2) < 1e-12, JSON.stringify(q));
    assert.match(readFileSync(join(f.dir, 'attempt-1/RESULT.md'), 'utf8'), /not above the reference/);
  } finally { f.done(); }
});

test('an error in an estimate of the hook shows in check, before the key is open', async () => {
  const f = folder(SETUP.replace('known:', 'hook: {file: hook.ts, gap: test}\nknown:'));
  try {
    f.write('hook.ts', "export function simple(id) { if (id === 'curve') throw new Error('no table entry'); return id === 'T2' ? NaN : null; }\n");
    const c = await f.run('check');
    assert.equal(c.code, 1);
    assert.match(c.out, /simple estimate of target 'curve': no table entry/); assert.match(c.out, /simple estimate of target 'T2': not a finite number/);
  } finally { f.done(); }
});

test('one result from two solves: arms joined by an expression, also in a curve, with changes, and as part of a combination', async () => {
  const arm = "{kind: join, of: {kind: scalar, name: T_max}, arms: {a: {params: {Q: 8}}, b: {params: {Q: 24}}}, expr: '2/(1/a + 1/b)'}";   // 1 K and 3 K: 1.5 K
  const setup = SETUP.replace("  - {id: curve,", `  - {id: both, label: Joined, unit: K, extract: ${arm}}
  - {id: equal, label: Two equal arms, unit: K, extract: {kind: join, of: {kind: scalar, name: T_max}, arms: {a: {}, b: {}}, expr: '2/(1/a + 1/b)'}}
  - {id: milli, label: Own unit of the arms, unit: K, extract: {kind: join, unit: mK, of: {kind: scalar, name: T_max}, arms: {a: {set: {params.Q.value: 8}}, b: {params: {Q: 24}}}, expr: 'a + b'}}
  - {id: both_curve, label: Joined against size, unit: K, extract: ${arm}, curve: {param: L, values: [1, 2]}}
  - {id: part, label: Joined over single, unit: '1', extract: {kind: combine, expr: b/a, targets: {a: T1, b: both}}}
  - {id: curve,`).replace('targets: [T1], changes', 'targets: [T1, both], changes').replace(', {id: stronger source, set: {params.Q.value: 10}}', '');
  const f = folder(setup);
  try {
    for (const s of ['check', 'freeze', 'run', 'converge', 'vary']) { const r = await f.run(s); assert.equal(r.code, 0, `${s}: ${r.out}`); }
    const v = f.read('attempt-1/run.json').values, near = (a: number, b: number): void => assert.ok(Math.abs(a / b - 1) < 1e-6, `${a} against ${b}`);
    near(v.both.value, 1.5); near(v.milli.value, 4); near(v['both_curve@2'].value, 6); near(v.part.value, 1.5);
    assert.ok(Math.abs(v.equal.value / v.T1.value - 1) < 1e-12, 'two equal arms give the single solve');
    near(v.both.arms.a.value, 1); near(v.both.arms.b.value, 3);
    assert.ok(!Object.keys(v).some((k) => k.includes('#')), 'no internal names in the result');
    near(f.read('attempt-1/vary.json').rows.find((r: any) => r.target === 'both').value, 3);   // half the conductivity
    near(f.read('attempt-1/converge.json').targets.find((t: any) => t.id === 'both').values[1], 1.5);
  } finally { f.done(); }
  const { parse } = await import('yaml'), bad = parse(setup) as any, of = (id: string): any => bad.targets.find((t: any) => t.id === id);
  of('both').extract.expr = '2*a'; of('equal').extract.arms = { a: {} }; of('milli').extract.of = { kind: 'combine', expr: 'x', targets: {} }; of('both_curve').curve.param = 'Q'; bad.vary.changes.push({ param: 'Q', values: [9] });
  const text = setupProblems(bad).join('\n');
  for (const x of [/'both'.*the arm 'b' does not occur/, /'equal'.*at least two arms/, /'milli'.*a value read from one solve/, /'both_curve'.*both set 'Q'/, /change 'Q'.*no effect/]) assert.match(text, x);
});
