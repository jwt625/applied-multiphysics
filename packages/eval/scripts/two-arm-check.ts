#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Joined two-arm results of two finished papers against the values that were put together by hand after two runs
// (DevLog-075). Inputs from the regression snapshot. Known answers, no evidence for the model.
//   nice -n 10 node packages/eval/scripts/two-arm-check.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { logsDir, timestampStamp } from '../src/node-io.ts';
import { SNAPSHOT, type Entry } from '../src/regress/common.ts';
import { child, loadManifest } from '../src/regress/run.ts';
import { makeTree } from '../src/regress/tree.ts';
import type { WorkerJob, WorkerResult } from '../src/regress/worker.ts';

const m = loadManifest(), out = join(logsDir(), 'regression', `two-arms-${timestampStamp()}`), RUNS = 'DevLog/research/paper-pool/runs';
const read = (e: Entry, f: string): any => JSON.parse(readFileSync(join(SNAPSHOT, e.folder, 'frozen', f), 'utf8'));
const entry = (id: string): Entry => m.entries.find((e) => e.id === id)!;
const pair = (d: number): object => ({ a: { params: { off: d } }, b: { params: { off: -d } } });

async function solve(e: Entry, setup: object): Promise<WorkerResult> {
  const folder = join(out, e.paper), tree = join(folder, 'tree'), file = `${RUNS}/${e.paper}/two-arms.yaml`;
  mkdirSync(folder, { recursive: true });
  makeTree(SNAPSHOT, m, e, tree);
  mkdirSync(join(tree, RUNS, e.paper), { recursive: true });
  writeFileSync(join(tree, file), stringify(setup)); writeFileSync(join(tree, RUNS, e.paper, 'none.yaml'), 'targets: []\n');
  const job: WorkerJob = { setup: file, full: false, level: 1, out: join(folder, 'result.json'), memory_mb: 2500, minutes: 20 };
  await child(process.execPath, ['--no-warnings', '--max-old-space-size=1536', 'packages/eval/src/regress/worker.ts'], tree, join(folder, 'solve.log'), 3000, 40, { AMP_REGRESS_JOB: JSON.stringify(job) });
  return JSON.parse(readFileSync(job.out, 'utf8')) as WorkerResult;
}
const common = { schema: 'amp-repro/0', citation: 'known answer', blind: 'none.yaml', mesh: { levels: [2, 1], limit_pct: 1 }, known: 'compared with stored values' };
const rows: Array<{ value: string; stored: number; joined: number }> = [];

const x = entry('xu2020/script'), hand = (read(x, 'results-sensitivity.json').rows as Array<{ name: string; VpiL_Vcm: number }>).find((r) => r.name.startsWith('both ribs shifted'))!;
const rx = await solve(x, { ...common, id: 'xu2020-two-arms', title: 'both ribs moved 0.3 um', model: 'setup.yaml', mode: { rule: { kind: 'value', order: 'highest' }, where: [{ scalar: 'teFraction', min: 0.5 }] },
  targets: [{ id: 'VpiL', label: 'Half-wave voltage times length', unit: 'V*cm', extract: { kind: 'join', of: { kind: 'mode', name: 'dneffdV' }, unit: '1/V', arms: pair(0.3), expr: '1.55[um]/(2*(abs(a) + abs(b)))' } }] });
rows.push({ value: 'xu2020', stored: hand.VpiL_Vcm, joined: rx.values.VpiL!.value });

const n = entry('renaud2023/attempt-1'), own = parse(readFileSync(join(SNAPSHOT, n.folder, 'files', RUNS, 'renaud2023/setup.yaml'), 'utf8')) as { model: string; study: string; mode: object; targets: Array<{ id: string; params: object; set?: object }> };
const ids = ['VpiL_3um_738nm_clamped', 'VpiL_3um_738nm_unclamped'], vary = read(n, 'vary.json').rows as Array<{ change: string; target: string; value: number }>;
const rn = await solve(n, { ...common, id: 'renaud2023-two-arms', title: 'both ribs moved 0.3 um', model: own.model, study: own.study, mode: own.mode, targets: ids.map((id) => {
  const t = own.targets.find((q) => q.id === id)!;
  return { id, label: id, unit: 'V*cm', params: t.params, ...(t.set ? { set: t.set } : {}), extract: { kind: 'join', of: { kind: 'mode', name: 'VpiL' }, arms: pair(0.3), expr: '2/(1/a + 1/b)' } };
}) });
for (const id of ids) {
  const v = (d: string): number => vary.find((r) => r.change === `off = ${d}` && r.target === id)!.value;
  rows.push({ value: `renaud2023 ${id}`, stored: 2 / (1 / v('0.3') + 1 / v('-0.3')), joined: rn.values[id]!.value });
}
let bad = 0;
for (const r of rows) { const d = r.joined / r.stored - 1, ok = Math.abs(d) <= 1e-6; if (!ok) bad++; process.stdout.write(`${ok ? 'pass' : 'MISS'}  ${r.value}: joined ${r.joined} V cm, by hand ${r.stored} V cm, difference ${d.toExponential(1)} (limit 1e-6)\n`); }
writeFileSync(join(out, 'rows.json'), JSON.stringify(rows, null, 1) + '\n');
process.exitCode = bad ? 1 : 0;
