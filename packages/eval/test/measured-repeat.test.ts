// SPDX-License-Identifier: GPL-3.0-or-later
// Three quick measured cases solved again: value and verdict must still be those of the stored record. They use library
// values of fused silica, lithium niobate and silicon, so a changed default shows here first. All cases:
// node packages/eval/src/regress/cli.ts merge (release-site skill, step 3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { main } from '../src/cli.ts';
import { buildRecord, type CliRun, type MeasuredCase, type MeasuredRecord } from '../scripts/measured-record.ts';

const ROOT = resolve(fileURLToPath(new URL('../../../', import.meta.url)));

for (const id of ['MEAS-002', 'MEAS-009', 'MEAS-045']) test(`${id}: the stored record still holds`, async () => {
  let buf = '';
  await main(['--case', id, '--json', '--no-log'], { out: (s) => { buf += s; }, err: () => {} });
  const now = buildRecord(parse(readFileSync(join(ROOT, `eval/cases/b/${id}.yaml`), 'utf8')) as MeasuredCase, JSON.parse(buf) as CliRun);
  const old = JSON.parse(readFileSync(join(ROOT, `eval/measured/${id}.json`), 'utf8')) as MeasuredRecord;
  assert.deepEqual(now.targets.map((t) => t.id), old.targets.map((t) => t.id));
  now.targets.forEach((t, i) => {
    const o = old.targets[i]!, same = t.simulated === o.simulated || Math.abs(t.simulated! - o.simulated!) <= 1e-6 * Math.abs(o.simulated!);
    assert.ok(same && t.status === o.status, `${id} ${t.id}: now ${t.simulated} ${t.status}, stored ${o.simulated} ${o.status}. If the change is wanted, make the record again: node packages/eval/scripts/measured-record.ts --case ${id}`);
  });
});
