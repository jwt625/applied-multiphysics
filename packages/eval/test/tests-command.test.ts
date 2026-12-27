// SPDX-License-Identifier: GPL-3.0-or-later
// The everyday test command leaves slow tests out on some days: none may be left out for good (DevLog-075).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { exactly, partOf, testFiles, type SlowList } from '../scripts/tests.ts';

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
test('the pattern that leaves a test out fits its whole name only', () => {
  const name = 'G-B3 (r 0.2 a, eps 12): a/b [x] $1 +2 | c.d', body = exactly(name), re = new RegExp(body.slice(1, body.lastIndexOf('/')));
  assert.ok(re.test(name)); assert.ok(!re.test(`${name} e`)); assert.ok(!re.test(`x ${name}`)); assert.ok(!re.test(name.replace('.d', 'xd')));
});
test('the everyday command refuses to run on CI, and CI calls the complete suite', () => {
  const r = spawnSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('../scripts/tests.ts', import.meta.url)), '--only', 'tests-command'], { encoding: 'utf8', env: { ...process.env, CI: 'true' } });
  assert.equal(r.status, 1); assert.match(r.stderr, /pnpm test/);
  const root = new URL('../../../', import.meta.url), ci = readFileSync(new URL('.github/workflows/ci.yml', root), 'utf8');
  assert.doesNotMatch(ci, /test:daily/);
  // the physics tests in parts 1/n to n/n with the options of their package, every other package in one job
  const jobs = (parse(ci) as { jobs: { test: { strategy: { matrix: { include: Array<{ dir: string; run: string }> } } } } }).jobs.test.strategy.matrix.include;
  const own = (JSON.parse(readFileSync(new URL('packages/physics/package.json', root), 'utf8')) as { scripts: { test: string } }).scripts.test;
  const physics = jobs.filter((j) => j.dir === 'packages/physics'), n = physics.length;
  assert.deepEqual(physics.map((j) => j.run), Array.from({ length: n }, (_, k) => own.replace('"test/', `--test-shard=${k + 1}/${n} "test/`)));
  assert.deepEqual(jobs.filter((j) => j.dir !== 'packages/physics'), [{ name: 'others', dir: '.', run: "pnpm -r --if-present --filter '!@amp/physics' test" }]);
  // test files outside the packages have a step of their own
  for (const f of readdirSync(new URL('deploy/', root)).filter((x) => /\.test\.m?[jt]s$/.test(x))) assert.ok(ci.includes(`run: node --test deploy/${f}\n`), f);
  assert.doesNotMatch((JSON.parse(readFileSync(new URL('package.json', root), 'utf8')) as { scripts: { test: string } }).scripts.test, /tests\.ts|daily/);
});
