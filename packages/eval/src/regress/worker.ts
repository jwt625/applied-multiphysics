// SPDX-License-Identifier: GPL-3.0-or-later
// Solves one reproduction again. Started by run.ts from the copy of this file inside the solve folder, so that the
// repository root of every module is that folder. Knows neither the stored numbers nor the measured values.

import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from '../node-io.ts';
import { engineVersion, solveTargets, type Batch, type Runner } from '../repro/jobs.ts';
import { changes, levelInUse, loadSetup } from '../repro/setup.ts';

export interface WorkerJob { setup: string; full: boolean; /** element-size factor of the stored run */ level: number | null; out: string; memory_mb: number; minutes: number }
export interface WorkerResult { engine: string; level: number; values: Batch['values']; converge: Array<{ level: number; values: Batch['values'] }>; vary: Array<{ change: string; values: Batch['values'] }>; solves: number; solve_seconds: number; peak_mb: number }

async function work(j: WorkerJob): Promise<void> {
  const l = loadSetup(join(REPO_ROOT, j.setup)), s = l.setup, folder = join(REPO_ROOT, 'solves');
  if (existsSync(folder)) throw new Error('refused: the solve folder holds earlier solves');
  const r: Runner = { loaded: l, folder, memory_mb: j.memory_mb, minutes: j.minutes, log: (m) => { process.stdout.write(`${m}\n`); } }, level = levelInUse(s);
  if (j.level !== null && j.level !== level) throw new Error(`the setup gives level ${level}, the stored run used ${j.level}`);
  const base = await solveTargets(r, s.targets.map((t) => t.id), level), all = [...base.solves], out: WorkerResult = { engine: engineVersion().source, level, values: base.values, converge: [], vary: [], solves: 0, solve_seconds: 0, peak_mb: 0 };
  if (j.full) {
    const ids = s.mesh.converge ?? s.targets.filter((t) => !t.curve).map((t) => t.id);
    if (ids.length) for (const h of s.mesh.levels) { const b = await solveTargets(r, ids, h); all.push(...b.solves); out.converge.push({ level: h, values: b.values }); }
    if (s.vary) for (const c of changes(s.vary)) { const b = await solveTargets(r, s.vary.targets, s.vary.level ?? level, c); all.push(...b.solves); out.vary.push({ change: c.id, values: b.values }); }
  }
  const own = [...new Map(all.map((x) => [`${x.started} ${x.seconds}`, x])).values()];
  out.solves = own.length; out.solve_seconds = +own.reduce((a, x) => a + x.seconds, 0).toFixed(1); out.peak_mb = Math.max(...own.map((x) => x.peak_mb));
  writeFileSync(j.out, JSON.stringify(out, null, 1) + '\n', { flag: 'wx' });
}
if (process.env.AMP_REGRESS_JOB) work(JSON.parse(process.env.AMP_REGRESS_JOB) as WorkerJob).catch((e: Error) => { process.stderr.write(`${e.message}\n`); process.exitCode = 1; });
