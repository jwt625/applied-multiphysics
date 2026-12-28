// SPDX-License-Identifier: GPL-3.0-or-later
// Regression set of finished paper reproductions: comparison rules, scheduling, altered inputs. Nothing is solved here.

import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { accept } from '../src/regress/accept.ts';
import { columnNotes, diffFlat, flatten, isVerdict, leaveOut, readResult, relDiff, shaFile, SNAPSHOT, type Manifest } from '../src/regress/common.ts';
import { compareSetup, dailyChoice, loadManifest, missingFile, regress, schedule, type Report } from '../src/regress/run.ts';
import { SCRIPTS } from '../src/regress/scripts.ts';
import { altered } from '../src/regress/snapshot.ts';

test('relative difference: scale of small values, missing and infinite values', () => {
  assert.equal(relDiff(2, 2), 0);
  assert.ok(Math.abs(relDiff(1.001, 1) - 1e-3) < 1e-12);
  assert.ok(Math.abs(relDiff(2e-9, 1e-9, 1e-3) - 1e-6) < 1e-15, 'a value near zero counts on the scale of its limit');
  assert.equal(relDiff(NaN, 1), Infinity);
});

test('shares between 0 and 1: rounding around zero is the same, a changed share moves; no other quantity has a floor', () => {
  const max = (name: string, before: number, now: number, kind = 'scalar'): number => {
    const r = { max_rel: null, where: null, compared: 0, graded: 0, verdicts: [], modes: [], notes: [] } as unknown as Report, of = (value: number) => ({ q: { value } });
    compareSetup(r, { values: of(now), converge: [], vary: [] } as unknown as Parameters<typeof compareSetup>[1], { values: of(before), converge: [], vary: [] }, [], { targets: [{ id: 'q', extract: { kind, name } }] } as unknown as Parameters<typeof compareSetup>[4], new Map(), false);
    return r.max_rel!;
  };
  for (const n of ['ezFraction_1', 'teFraction_0', 'pmlFraction_0']) assert.equal(max(n, 5e-21, 2e-29), 0, n);
  assert.equal(max('teFraction', 5e-21, 2e-29, 'mode'), 0);
  assert.ok(Math.abs(max('ezFraction_1', 0.605, 0.606) - 1 / 605) < 1e-12);
  assert.ok(max('ezFraction_1', 0.605, 0.605 + 1e-13) > 0, 'a share away from zero is still compared to the last digit');
  assert.ok(max('ezFraction_1', 5e-21, 1e-9) > 1 && max('ezFraction_1', 1e-9, 5e-21) > 0.99, 'one value above the floor is enough');
  for (const n of ['kappa_im_0', 'f_1', 'myezFraction']) assert.ok(max(n, 5e-21, 2e-29) > 0.99, n);
});

test('result files: changed, missing and text entries are found; run facts are not compared', () => {
  const old = flatten({ run_at: 'a', engine_notes: ['x'], rows: [{ id: 'a', f_GHz: 2, status: 'pass' }, { id: 'b', f_GHz: 3 }] });
  const d = diffFlat(flatten({ run_at: 'b', engine_notes: [], rows: [{ id: 'a', f_GHz: 2.002, status: 'miss' }, { id: 'b' }] }), old);
  assert.ok(Math.abs(d.max - 1e-3) < 1e-12); assert.equal(d.where, 'rows[0].f_GHz');
  assert.deepEqual(d.absent, ['rows[1].f_GHz']); assert.deepEqual(d.texts, [{ at: 'rows[0].status', before: 'pass', now: 'miss' }]);
});

test('modes of equal frequency: the rule of a paper leaves out exactly the entries that depend on their order, in its stored files', (t) => {
  if (!existsSync(join(SNAPSHOT, 'manifest.json'))) { t.skip('no snapshot'); return; }
  const with_ = Object.entries(SCRIPTS).filter(([, s]) => s.unordered); assert.deepEqual(with_.map(([p]) => p), ['steel-bars']);
  const x = flatten(readResult(join(SNAPSHOT, 'papers/steel-bars/script/frozen/results.json'))), all = [...x.numbers.keys()], { at } = SCRIPTS['steel-bars']!.unordered!;
  assert.equal(leaveOut(x, at), 4);
  assert.deepEqual(all.filter((k) => !x.numbers.has(k)), [0, 1, 2, 3].map((i) => `cases.twist A11.convergence[${i}].info[0].twist`));
  // the frequencies of the pair and the shares of the other modes and bars are still compared
  for (const k of ['cases.twist A11.f_Hz[0]', 'cases.twist A11.convergence[1].f[0]', 'cases.twist A11.convergence[1].info[1].twist', 'cases.twist A1.convergence[1].info[0].twist']) assert.ok(x.numbers.has(k), k);
});

test('graded values of a paper with its own script: only verdicts of simulated values count', (t) => {
  if (!existsSync(join(SNAPSHOT, 'manifest.json'))) { t.skip('no snapshot'); return; }
  const n = Object.fromEntries(Object.entries(SCRIPTS).filter(([, s]) => s.grade).map(([p, s]) => [p, [...flatten(readResult(join(SNAPSHOT, `papers/${p}/script/frozen/${s.grade!.out}`))).texts].filter(([k, w]) => isVerdict(k, w)).length]));
  assert.deepEqual(n, { cai2019: 4, didier2026: 55, goppl2008: 8, guo1990: 55, huang2019: 0, laer2015: 6, moldover1988: 10, soltani2007: 5, 'steel-bars': 43, tian2020: 32, xu2020: 24 });
});

test('scheduling: limits of memory and number hold, an oversized task runs alone, a failure stops nothing', async () => {
  let mem = 0, n = 0, maxMem = 0, maxN = 0;
  const task = (id: string, mb: number, seconds: number, bad = false) => ({ id, mb, seconds, go: async (): Promise<Report> => {
    if (mb > 1000) assert.equal(n, 0);
    mem += mb; n++; maxMem = Math.max(maxMem, mb > 1000 ? 0 : mem); maxN = Math.max(maxN, n);
    await new Promise((r) => { setTimeout(r, 5); }); mem -= mb; n--;
    if (bad) throw new Error('broken');
    return { id, status: 'same' } as Report;
  } });
  const r = await schedule([task('a', 600, 3), task('b', 600, 2), task('c', 300, 1, true), task('d', 100, 1), task('e', 5000, 9)], 3, 1000, () => {});
  assert.equal(r.length, 5); assert.equal(r.find((x) => x.id === 'c')!.status, 'failed');
  assert.ok(maxMem <= 1000 && maxN >= 2 && maxN <= 3);
});

test('snapshot: complete; an altered input is refused; a run never writes into an existing folder', async (t) => {
  if (!existsSync(join(SNAPSHOT, 'manifest.json'))) { t.skip('no snapshot'); return; }
  const m = loadManifest();
  assert.deepEqual(altered(SNAPSHOT, m), []);
  const e = m.entries.filter((x) => x.kind === 'setup' && x.state === 'compared').sort((a, b) => a.files.length - b.files.length)[0]!;
  // a small snapshot of one paper without engines and materials, one input changed by one line
  const dir = mkdtempSync(join(tmpdir(), 'amp-regress-')), small: Manifest = { ...m, engines: {}, materials: {}, accepted: {}, entries: [e] };
  t.after(() => { rmSync(dir, { recursive: true, force: true }); });
  cpSync(join(SNAPSHOT, e.folder), join(dir, e.folder), { recursive: true }); writeFileSync(join(dir, 'manifest.json'), JSON.stringify(small));
  assert.deepEqual(altered(dir, small), []);
  const f = join(dir, e.folder, 'files', e.files[0]!.path); writeFileSync(f, readFileSync(f, 'utf8') + '\n');
  assert.equal(altered(dir, small).length, 1);
  const { reports } = await regress({ level: 'stage', snapshot: dir, out: join(dir, 'out') });
  assert.equal(reports[0]!.status, 'input altered'); assert.equal(reports[0]!.compared, 0);
  await assert.rejects(regress({ level: 'stage', snapshot: dir, out: join(dir, 'out') }), /exists/);
});

test('csv results: a new column changes nothing, an empty last column stays', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'amp-regress-')); t.after(() => { rmSync(dir, { recursive: true, force: true }); });
  const f = (n: string, t: string): string => { writeFileSync(join(dir, n), t); return join(dir, n); };
  const old = flatten(readResult(f('a.csv', 'case,neff,ms\nx,2.4,10\n'))), now = flatten(readResult(f('b.csv', 'case,neff,te,ms\nx,2.4,0.98,12\n')));
  assert.deepEqual([diffFlat(now, old).absent, diffFlat(now, old).max], [[], 0]);
  // columns are paired by name, wherever they stand; words for new and missing ones, only a missing one counts
  const table = (n: string, t: string) => { const x = readResult(f(n, t)); return { x, flat: flatten(x) }; }, a = table('d.csv', 'case,neff,Q,ms\nx,2.4,5,10\n'), b = table('e.csv', 'case,te,Q,neff,ms\nx,0.98,5,2.4,12\n'), c = table('g.csv', 'case,neff\nx,2.4\n');
  assert.deepEqual([diffFlat(b.flat, a.flat).absent, diffFlat(b.flat, a.flat).max, columnNotes(b.x, a.x)], [[], 0, ['new, not compared: column te']]);
  assert.deepEqual([diffFlat(c.flat, a.flat).absent, columnNotes(c.x, a.x)], [['[0].Q'], ['missing column Q']]);
  assert.deepEqual(readResult(f('c.csv', 'a,note\n1,\n')), [{ a: '1', note: '' }]);
});

test('daily choice: quick, every physics type it names, never over the time', (t) => {
  if (!existsSync(join(SNAPSHOT, 'manifest.json'))) { t.skip('no snapshot'); return; }
  const list = loadManifest().entries.filter((e) => e.state === 'compared'), c = dailyChoice(SNAPSHOT, list, 120);
  assert.ok(c.list.length >= 5 && c.list.length < 20, String(c.list.length));
  for (const x of ['heat', 'elastic', 'em-modes', 'electrostatics', 'magnetostatics']) assert.ok(c.covered.includes(x), `${x} in ${c.covered.join(', ')}`);
  assert.ok(dailyChoice(SNAPSHOT, list, 10).list.length < c.list.length);
});

test('a moved number is reported; accepted with a reason it becomes the reference, and the distance from the frozen one stays visible', async (t) => {
  if (!existsSync(join(SNAPSHOT, 'manifest.json'))) { t.skip('no snapshot'); return; }
  const m = loadManifest(), e = structuredClone(m.entries.find((x) => x.id === 'thibodeau1938/attempt-1')!), dir = mkdtempSync(join(tmpdir(), 'amp-regress-'));
  t.after(() => { rmSync(dir, { recursive: true, force: true }); });
  cpSync(join(SNAPSHOT, e.folder), join(dir, e.folder), { recursive: true }); cpSync(join(SNAPSHOT, 'materials'), join(dir, 'materials'), { recursive: true });
  // the stored run with one value 1e-4 away from what the engine gives
  const f = join(dir, e.folder, 'frozen/run.json'), run = JSON.parse(readFileSync(f, 'utf8')) as { values: Record<string, { value: number }> }, id = Object.keys(run.values)[0]!;
  run.values[id]!.value *= 1 + 1e-4; writeFileSync(f, JSON.stringify(run)); e.results['run.json'] = shaFile(f)!;
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ ...m, engines: {}, entries: [e], accepted: {} }));
  const go = async (out: string, o: object = {}): Promise<Report> => (await regress({ level: 'stage', snapshot: dir, out: join(dir, out), ...o })).reports[0]!;
  const one = await go('one');
  assert.equal(one.status, 'moved'); assert.equal(one.where, id); assert.ok(Math.abs(one.max_rel! - 1e-4) < 2e-6, String(one.max_rel)); assert.equal(one.reference!.kind, 'frozen');
  const from = join(dir, 'one/report.json');
  assert.throws(() => accept({ from, ids: [e.id], reason: 'ok', snapshot: dir }), /reason in words/);
  assert.throws(() => accept({ from, ids: ['nope'], reason: 'a long enough reason', snapshot: dir }), /not in that report/);
  accept({ from, ids: [e.id], reason: 'test: the stored number was changed on purpose', snapshot: dir });
  const now = loadManifest(dir);
  assert.deepEqual(altered(dir, now).filter((x) => /accepted|papers/.test(x)), []); assert.equal(shaFile(f), e.results['run.json'], 'the frozen file stays');
  const two = await go('two');
  assert.equal(two.status, 'same'); assert.equal(two.max_rel, 0); assert.equal(two.reference!.kind, 'accepted'); assert.equal(two.from_frozen!.where, id); assert.ok(two.from_frozen!.max_rel! > 9e-5);
  // a second acceptance keeps the first one: reason, engine, numbers
  const kept = join(dir, 'accepted', e.id), first = readFileSync(join(kept, 'result.json'), 'utf8'), before = loadManifest(dir).accepted![e.id]!, result = join(dir, 'two', e.id.replaceAll('/', '--'), 'result.json'), changed = JSON.parse(readFileSync(result, 'utf8')) as { values: Record<string, { value: number }> };
  changed.values[id]!.value *= 1.01; writeFileSync(result, JSON.stringify(changed));
  for (const [n, reason] of [[1, 'test: second reason, other numbers'], [2, 'test: third reason, same numbers']] as const) {
    accept({ from: join(dir, 'two/report.json'), ids: [e.id], reason, snapshot: dir });
    const a = loadManifest(dir).accepted![e.id]!;
    assert.equal(a.reason, reason); assert.equal(a.earlier!.length, n); assert.deepEqual(a.earlier![0], before); assert.ok(a.earlier!.every((x) => x.engine && x.on && x.reason && !('earlier' in x)));
  }
  assert.equal(readFileSync(join(kept, 'earlier-1/result.json'), 'utf8'), first); assert.equal(readFileSync(join(kept, 'earlier-2/result.json'), 'utf8'), readFileSync(join(kept, 'result.json'), 'utf8')); assert.notEqual(readFileSync(join(kept, 'result.json'), 'utf8'), first);
  assert.equal(shaFile(f), e.results['run.json'], 'the frozen file stays'); assert.deepEqual(altered(dir, loadManifest(dir)).filter((x) => /accepted|papers/.test(x)), []);
  writeFileSync(join(kept, 'earlier-1/result.json'), first + ' '); assert.deepEqual(altered(dir, loadManifest(dir)).filter((x) => /accepted/.test(x)), [`accepted/${e.id}/earlier-1/result.json`], 'verify also covers the earlier numbers');
  // a finished run is not solved again when it is continued
  const again = await regress({ level: 'stage', snapshot: dir, out: join(dir, 'two'), resume: true });
  assert.ok(again.seconds < 1 && again.reports.length === 1 && again.reports[0]!.status === 'same');
  await assert.rejects(regress({ level: 'moved', snapshot: dir, out: join(dir, 'two'), resume: true }), /cannot continue/);
});

test('a grading script that fails makes the run fail, whatever the numbers and stored verdicts say, and it cannot be accepted', async (t) => {
  if (!existsSync(join(SNAPSHOT, 'manifest.json'))) { t.skip('no snapshot'); return; }
  const m = loadManifest(), stored = m.entries.find((x) => x.id === 'xu2020/script')!, runs = 'DevLog/research/paper-pool/runs/xu2020';
  const go = async (o: { broken?: boolean; flipped?: boolean; wordless?: boolean }): Promise<{ r: Report; dir: string; frozen: string }> => {
    const dir = mkdtempSync(join(tmpdir(), 'amp-regress-')), e = structuredClone(stored);
    t.after(() => { rmSync(dir, { recursive: true, force: true }); });
    cpSync(join(SNAPSHOT, e.folder), join(dir, e.folder), { recursive: true }); cpSync(join(SNAPSHOT, 'materials'), join(dir, 'materials'), { recursive: true });
    const set = (path: string, text: string): void => { const f = join(dir, e.folder, 'files', path); writeFileSync(f, text); e.files.find((x) => x.path === path)!.hash_copy = shaFile(f); };
    // instead of the solve and of the grading (10 s): scripts that write the stored numbers and verdicts
    set(`${runs}/run.ts`, `import { copyFileSync } from 'node:fs';\ncopyFileSync(${JSON.stringify(join(dir, e.folder, 'frozen/results-base.json'))}, new URL('./results-base.json', import.meta.url));\n`);
    const f = join(dir, e.folder, 'frozen/comparison.json'), verdicts = join(dir, 'verdicts.json');
    if (o.wordless) { writeFileSync(f, readFileSync(f, 'utf8').replace(/"(pass|miss|fail|yes|no|true|false|reported)"/g, '"-"').replace(/: (true|false)\b/g, ': "-"')); e.results['comparison.json'] = shaFile(f)!; }
    cpSync(f, verdicts);
    set(`${runs}/compare.ts`, `import { copyFileSync } from 'node:fs';\ncopyFileSync(${JSON.stringify(verdicts)}, new URL('./comparison.json', import.meta.url));\n`);
    if (o.broken) set(`${runs}/compare.ts`, "throw new Error('broken on purpose');\n");
    if (o.flipped) { const text = readFileSync(f, 'utf8'); assert.match(text, /"result": "miss"/); writeFileSync(f, text.replace('"result": "miss"', '"result": "pass"')); e.results['comparison.json'] = shaFile(f)!; }
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ ...m, engines: {}, entries: [e], accepted: {} }));
    return { r: (await regress({ level: 'stage', snapshot: dir, out: join(dir, 'out') })).reports[0]!, dir, frozen: f };
  };
  const good = await go({}); assert.equal(good.r.status, 'same', good.r.notes.join('; ')); assert.ok(good.r.graded > 0);
  assert.equal((await go({ flipped: true })).r.status, 'verdict changed');
  const plain = (await go({ wordless: true })).r; assert.equal(plain.status, 'same'); assert.equal(plain.graded, 0); assert.match(plain.notes.join(), /no verdicts to compare/); assert.ok(!/no verdicts to compare/.test(good.r.notes.join()));
  for (const flipped of [false, true]) {
    const { r, dir, frozen } = await go({ broken: true, flipped }), was = shaFile(frozen);
    assert.equal(r.status, 'failed'); assert.match(r.notes.join(), /grading script compare\.ts failed/);
    assert.throws(() => accept({ from: join(dir, 'out/report.json'), ids: [stored.id], reason: 'a long enough reason', snapshot: dir, verdict: true }), /cannot be accepted: failed/);
    assert.ok(!existsSync(join(dir, 'accepted'))); assert.equal(shaFile(frozen), was);
  }
});

test('a file that is not found is named by its place in the folder of the run', () => {
  const cwd = `/a/${'long/'.repeat(80)}tree`;
  assert.equal(missingFile(`Error: ENOENT: no such file or directory, open '${cwd}/runs/x/../blind/x.key.yaml'\n`, cwd), 'file not found: runs/blind/x.key.yaml (the answer key is not in this copy of the repository)');
  assert.equal(missingFile("FileNotFoundError: [Errno 2] No such file or directory: 'runs/y.csv'", cwd), 'file not found: runs/y.csv');
  assert.equal(missingFile('Error: something else', cwd), null);
});
