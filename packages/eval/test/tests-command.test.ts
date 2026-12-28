// SPDX-License-Identifier: GPL-3.0-or-later
// The everyday test command leaves slow tests out on some days: none may be left out for good (DevLog-075).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { changedFirst, exactly, partOf, slowness, takeFitting, testFiles, UNKNOWN_S, type SlowList } from '../scripts/tests.ts';

const list = JSON.parse(readFileSync(new URL('../scripts/slow-tests.json', import.meta.url), 'utf8')) as SlowList;
const key = (t: { file: string; name: string }): string => `${t.file}\n${t.name}`;

test('slow tests: each runs on exactly one day of the cycle, on any start day, and the days take about equal time', () => {
  for (const start of [0, 20814, -3]) {
    const parts = Array.from({ length: list.days }, (_, d) => partOf(list.tests, list.days, start + d));
    assert.deepEqual(parts.flat().map(key).sort(), list.tests.map(key).sort());
    const s = parts.map((p) => p.reduce((a, t) => a + t.seconds, 0)), longest = Math.max(...list.tests.map((t) => t.seconds));
    assert.ok(Math.max(...s) - Math.min(...s) <= longest, s.join(' '));
  }
});
test('slow tests: the list names existing files, no test twice, and only tests over its limit', () => {
  const files = new Set(testFiles());
  for (const t of list.tests) { assert.ok(files.has(t.file), t.file); assert.ok(t.seconds >= list.limit_s, t.name); }
  assert.equal(new Set(list.tests.map(key)).size, list.tests.length);
});
const cost = (f: string): number => list.files[f] ?? UNKNOWN_S;
test('with a time budget changed test files start first, then those of changed packages, then the cheapest', () => {
  const s: Record<string, number> = { 'packages/a/test/dear.test.ts': 9, 'packages/a/test/cheap.test.ts': 0.2, 'packages/ab/test/x.test.ts': 0.1, 'apps/web/test/y.test.ts': 3, 'apps/web/test/z.test.ts': 1 };
  assert.deepEqual(changedFirst(Object.keys(s), (f) => s[f]!, ['README.md', 'packages/a/src/k.ts', 'apps/web/test/y.test.ts']),
    ['apps/web/test/y.test.ts', 'packages/a/test/cheap.test.ts', 'apps/web/test/z.test.ts', 'packages/a/test/dear.test.ts', 'packages/ab/test/x.test.ts']);
});
test('a file starts only if it is expected to end in time; one that does not fit is passed over, not dropped', () => {
  const s: Record<string, number> = { a: 9, b: 2, c: 1 }, open = ['a', 'b', 'c'];
  assert.equal(takeFitting(open, (f) => s[f]!, 7, 3), 'b'); assert.deepEqual(open, ['a', 'c']);
  assert.equal(takeFitting(open, (f) => s[f]!, 2.9, 3), undefined); assert.deepEqual(open, ['a', 'c']);
  assert.equal(slowness(0, 0), 3); assert.ok(Math.abs(slowness(100, 350) - 3.5) < 0.02);
});
test('the budget holds on machines 1 to 8 times slower than recorded, and all files run on a fast one', () => {
  for (const slower of [0.5, 1, 2.4, 3.5, 5.3, 8]) {
    const open = changedFirst(testFiles(), cost, []), free = [0, 0, 0, 0], ends: Array<{ t: number; rec: number }> = [], left = 60;
    for (;;) {
      const i = free.indexOf(Math.min(...free)), t = free[i]!, done = ends.filter((e) => e.t <= t);
      const rec = done.reduce((a, e) => a + e.rec, 0), f = t === Infinity ? undefined : takeFitting(open, cost, left - t, slowness(rec, rec * slower));
      if (t === Infinity) break;
      if (!f) { free[i] = Infinity; continue; }
      free[i] = t + cost(f) * slower; ends.push({ t: free[i]!, rec: cost(f) });
    }
    const end = Math.max(...ends.map((e) => e.t));
    assert.ok(end <= left * 1.1, `${slower}: ${end} s`); assert.ok(ends.length > 20, `${slower}: ${ends.length} files`);
    if (slower === 0.5) assert.equal(open.length, 0);
  }
});
test('the pattern that leaves a test out fits its whole name only', () => {
  const name = 'G-B3 (r 0.2 a, eps 12): a/b [x] $1 +2 | c.d', body = exactly(name), re = new RegExp(body.slice(1, body.lastIndexOf('/')));
  assert.ok(re.test(name)); assert.ok(!re.test(`${name} e`)); assert.ok(!re.test(`x ${name}`)); assert.ok(!re.test(name.replace('.d', 'xd')));
});
test('the everyday command refuses to run on CI; CI runs the quick one, within 5 minutes for all jobs together', () => {
  const r = spawnSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('../scripts/tests.ts', import.meta.url)), '--only', 'tests-command'], { encoding: 'utf8', env: { ...process.env, CI: 'true' } });
  assert.equal(r.status, 1); assert.match(r.stderr, /--quick/);
  const root = new URL('../../../', import.meta.url), ci = readFileSync(new URL('.github/workflows/ci.yml', root), 'utf8');
  type Job = { 'timeout-minutes'?: number; strategy?: unknown; steps: Array<{ run?: string }> };
  const jobs = Object.values((parse(ci) as { jobs: Record<string, Job> }).jobs);
  // the owner's limit; a matrix would multiply a job
  assert.ok(jobs.every((j) => !j.strategy) && jobs.reduce((a, j) => a + (j['timeout-minutes'] ?? 360), 0) <= 5);
  const runs = jobs.flatMap((j) => j.steps.map((s) => s.run ?? ''));
  assert.ok(runs.includes('node --no-warnings packages/eval/scripts/tests.ts --quick --budget 125 --since "$JOB_START"'));
  // test files outside the packages have a step of their own
  for (const f of readdirSync(new URL('deploy/', root)).filter((x) => /\.test\.m?[jt]s$/.test(x))) assert.ok(runs.includes(`node --test deploy/${f}`), f);
  assert.doesNotMatch((JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as { scripts: { test: string } }).scripts.test, /tests\.ts|daily/);
});
