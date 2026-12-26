// SPDX-License-Identifier: GPL-3.0-or-later
// --private: locally held cases on throw-away repo roots (synthetic cases only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { main } from '../src/cli.ts';
import { loadCases } from '../src/node-io.ts';
import { caseYaml, makeRoot, type Fixture } from './helpers.ts';

async function run(fx: Fixture, args: string[]): Promise<{ code: number; out: string; err: string }> {
  let out = '', err = '';
  const code = await main(['--root', fx.root, ...args], { out: (s) => { out += s; }, err: (s) => { err += s; } });
  return { code, out, err };
}

const META = { generator: 'synthetic', versions: {}, generated_at: '2026-12-26T00:00:00-08:00' };

/** Public case XX-01, private case XX-09 whose reference value exists only in the private expected file. */
function makeBoth(): Fixture {
  const fx = makeRoot();
  fx.write('eval/cases/a/XX-01.yaml', caseYaml());
  fx.write('eval-private/eval/cases/a/XX-09.yaml', caseYaml({ id: 'XX-09', refExtra: '\n    expected: {file: eval/expected/XX-09.json, metric_id: q}' }).replace('    value: 1\n', ''));
  fx.write('eval-private/eval/expected/XX-09.json', JSON.stringify({ case: 'XX-09', ...META, targets: [{ metric_id: 'q', value: 1 }] }));
  return fx;
}

test('--private runs the private case with its expected value; files go to the private logs only', async () => {
  const fx = makeBoth();
  try {
    const { code, out, err } = await run(fx, ['--private', '--json']);
    assert.equal(code, 0, err);
    const j = JSON.parse(out) as { results: Array<{ case: string; status: string }> };
    assert.deepEqual(j.results.map((r) => [r.case, r.status]), [['XX-09', 'pass']]);
    const files = readdirSync(join(fx.root, 'eval-private/logs')).sort();
    assert.equal(files.length, 2);
    assert.match(files[0]!, /^eval-\d{8}T\d{6}-summary\.md$/);
    assert.match(files[1]!, /^eval-\d{8}T\d{6}\.jsonl$/);
    assert.equal(existsSync(join(fx.root, 'logs')), false);
    const sub = join(fx.root, 'eval-private/runs/one');
    assert.equal((await run(fx, ['--private', '--out', sub])).code, 0);
    assert.equal(readdirSync(sub).length, 2);
  } finally { fx.cleanup(); }
});

test('private cases resolve a sims path from the repo root', () => {
  const fx = makeRoot();
  try {
    fx.write('eval-private/eval/cases/a/XX-09.yaml', caseYaml({ id: 'XX-09', spec: 'sims/x.yaml' }));
    const errors = () => loadCases({}, fx.root, join(fx.root, 'eval-private')).flatMap((c) => c.issues.filter((i) => i.severity === 'error'));
    fx.write('eval-private/sims/x.yaml', 'schema: amp-spec/0\n');
    assert.equal(errors().length, 1);   // no sims file in the repo
    fx.write('sims/x.yaml', 'schema: amp-spec/0\n');
    assert.equal(errors().length, 0);
  } finally { fx.cleanup(); }
});

test('--private refuses an --out outside the private folder, also through .. or a link', async () => {
  const fx = makeBoth();
  try {
    symlinkSync(fx.out, join(fx.root, 'eval-private/link'));
    mkdirSync(join(fx.root, 'eval-private-2'));
    for (const o of [fx.out, join(fx.root, 'eval-private') + '/../logs', join(fx.root, 'eval-private/link/new'), join(fx.root, 'eval-private-2')]) {
      const r = await run(fx, ['--private', '--out', o]);
      assert.equal(r.code, 1, o);
      assert.match(r.err, /output must stay inside eval-private\//);
      assert.equal(r.out, '');
    }
    assert.deepEqual(readdirSync(fx.out), []);
    symlinkSync(fx.out, join(fx.root, 'eval-private/logs'));
    assert.match((await run(fx, ['--private'])).err, /links outside/);
    assert.deepEqual(readdirSync(fx.out), []);
  } finally { fx.cleanup(); }
});

test('without --private an existing private folder is not read, named or counted', async () => {
  const fx = makeBoth();
  try {
    fx.write('eval-private/eval/cases/a/XX-10.yaml', 'not: a case\n');   // would be a loader error if read
    const { code, out, err } = await run(fx, []);
    assert.equal(code, 0);
    assert.match(out, /cases: 1 pass, 0 fail, 0 pending, 0 error/);
    assert.doesNotMatch(out + err, /private|XX-09|XX-10/);
    assert.equal(existsSync(join(fx.root, 'eval-private/logs')), false);
    const one = await run(fx, ['--case', 'XX-09', '--no-log']);
    assert.equal(one.code, 1);
    assert.doesNotMatch(one.err, /private/);
  } finally { fx.cleanup(); }
});

test('--private with an absent or empty folder: clear message, nothing created', async () => {
  const fx = makeRoot();
  try {
    const absent = await run(fx, ['--private']);
    assert.equal(absent.code, 1);
    assert.match(absent.err, /no eval-private\/ folder/);
    assert.equal(existsSync(join(fx.root, 'eval-private')), false);
    mkdirSync(join(fx.root, 'eval-private'));
    const empty = await run(fx, ['--private']);
    assert.equal(empty.code, 1);
    assert.match(empty.err, /no case files in eval-private\/eval\/cases/);
    assert.deepEqual(readdirSync(join(fx.root, 'eval-private')), []);
  } finally { fx.cleanup(); }
});
