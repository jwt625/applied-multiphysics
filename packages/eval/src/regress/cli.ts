#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Repeats the finished paper reproductions on the present engine and compares with the frozen numbers.
//   node packages/eval/src/regress/cli.ts daily | merge | stage | moved | accept | snapshot | verify

import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isoWithOffset, logsDir, REPO_ROOT, timestampStamp } from '../node-io.ts';
import { SNAPSHOT } from './common.ts';
import { loadManifest, regress, type Level, type Report } from './run.ts';
import { accept } from './accept.ts';
import { altered, snapshot } from './snapshot.ts';

const USAGE = `usage: node packages/eval/src/regress/cli.ts <step> [paper or paper/attempt ...]
  snapshot   copy new frozen runs into validation/paper-regression (copies only; repeat when more blind runs are finished)
             --search <dir> earlier working copies, --engine-tree <dir> an earlier engine (both may be repeated)
  verify     check every file of the snapshot against its hash
  daily      a few quick papers that together use every physics type of the set (--seconds <stored solve time> (200))
  merge      measured cases of the evaluation set against their stored records (every merge)
  stage      graded values of every finished paper, from the snapshot (end of each stage)
  moved      the same with all mesh levels and variations; without names: the papers that moved in --from <report.json>
  accept     take the numbers of a run as the new reference: --from <report.json> --reason "..." <paper/attempt ...>; the frozen numbers stay
             (--verdict: also where a verdict changed)
options: --jobs <n> (4)  --memory <MB together> (8000)  --allow <relative difference> (1e-6)  --minutes <per solve> (90)
         --engine <version of the snapshot> (default: this working tree)  --snapshot <dir>  --allow-altered  --busy-ok
         --continue <folder of a stopped run>
exit: 0 nothing moved, 2 a value moved or a verdict changed, 1 failed or an input was altered`;

/** `*`: compared with accepted numbers, not with the frozen ones. */
const table = (r: Report[]): string => r.map((x) => `${(x.status + (x.reference?.kind === 'accepted' ? ' *' : '')).padEnd(17)} ${x.id.padEnd(34)} ${(x.max_rel === null ? '-' : x.max_rel === 0 ? '0' : x.max_rel.toExponential(1)).padStart(9)}  ${String(x.compared).padStart(5)} values ${(x.graded ? `${x.graded} graded` : 'no verdicts').padStart(11)}  ${x.verdicts.length ? `${x.verdicts.length} verdict(s) changed` : ''}${x.modes.length ? ` ${x.modes.length} other mode(s) or text(s)` : ''}${x.from_frozen ? ` ${x.from_frozen.max_rel === null || !Number.isFinite(x.from_frozen.max_rel) ? 'more or fewer entries than' : `${x.from_frozen.max_rel.toExponential(1)} from`} frozen` : ''}`).join('\n') + (r.some((x) => x.reference?.kind === 'accepted') ? '\n* against accepted numbers; the reason of each is in the manifest' : '');

export async function main(argv: string[]): Promise<number> {
  try {
    const { values: v, positionals: [step, ...names] } = parseArgs({ args: argv, allowPositionals: true, options: { search: { type: 'string', multiple: true }, 'engine-tree': { type: 'string', multiple: true }, jobs: { type: 'string' }, memory: { type: 'string' }, allow: { type: 'string' }, minutes: { type: 'string' }, engine: { type: 'string' }, snapshot: { type: 'string' }, from: { type: 'string' }, reason: { type: 'string' }, verdict: { type: 'boolean' }, continue: { type: 'string' }, seconds: { type: 'string' }, 'allow-altered': { type: 'boolean' }, 'busy-ok': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
    if (v.help || !step) { process.stdout.write(`${USAGE}\n`); return v.help ? 0 : 1; }
    const stamp = timestampStamp(), log = join(logsDir(), `regress-${step}-${stamp}.log`), say = (s: string): void => { process.stdout.write(`${s}\n`); appendFileSync(log, `${isoWithOffset()} ${s}\n`); };
    const num = (k: 'jobs' | 'memory' | 'allow' | 'minutes' | 'seconds'): number | undefined => { if (v[k] === undefined) return undefined; const x = Number(v[k]); if (!(x > 0)) throw new Error(`--${k}: a positive number`); return x; };
    const dir = v.snapshot ? resolve(v.snapshot) : SNAPSHOT;
    if (step === 'snapshot') {
      const m = snapshot({ to: dir, search: (v.search ?? []).map((x) => resolve(x)), engines: (v['engine-tree'] ?? []).map((x) => resolve(x)), say });
      say(Object.entries(m.totals).map(([k, n]) => `${k}: ${n}`).join('\n')); for (const x of m.missing) say(`missing: ${x.entry} ${x.path} (${x.consequence})`);
      return 0;
    }
    if (step === 'verify') { const bad = altered(dir, loadManifest(dir)); say(bad.length ? `${bad.length} file(s) altered:\n${bad.join('\n')}` : 'every file is as recorded'); return bad.length ? 1 : 0; }
    if (step === 'accept') {
      if (!v.from || !v.reason) throw new Error('accept: --from <report.json> and --reason "..." are needed');
      accept({ from: resolve(v.from), ids: names, reason: v.reason, snapshot: dir, verdict: !!v.verdict, say }); return 0;
    }
    if (step !== 'merge' && step !== 'daily' && step !== 'stage' && step !== 'moved') throw new Error(`unknown step '${step}'\n${USAGE}`);
    let only = names;
    if (step === 'moved' && !names.length) {
      if (!v.from) throw new Error("name the papers, or give the report of a 'stage' run with --from <report.json>");
      only = (JSON.parse(readFileSync(v.from, 'utf8')) as { reports: Report[] }).reports.filter((r) => r.status === 'moved' || r.status === 'verdict changed').map((r) => r.id);
      if (!only.length) { say('nothing moved in that report'); return 0; }
    }
    if (!v['busy-ok']) {
      const busy = spawnSync('ps', ['-axo', 'command='], { encoding: 'utf8' }).stdout.split('\n').filter((x) => /repro\/(solve|cli)\.ts/.test(x) && !/regression/.test(x)).length;
      if (busy) throw new Error(`refused: ${busy} process(es) of paper runs are active. Wait for them, or add --busy-ok for a small test`);
    }
    const out = v.continue ? resolve(v.continue) : join(logsDir(), 'regression', `${step}-${stamp}`), budget = num('seconds'), jobs = num('jobs'), memory = num('memory'), allow = num('allow'), minutes = num('minutes');
    const { reports, seconds } = await regress({ level: step as Level, snapshot: dir, out, only, say, ...(v.engine ? { engine: v.engine } : {}), ...(jobs ? { jobs } : {}), ...(memory ? { memory_mb: memory } : {}), ...(allow ? { allow } : {}), ...(minutes ? { minutes } : {}), allowAltered: !!v['allow-altered'], ...(v.continue ? { resume: true } : {}), ...(budget ? { budget_s: budget } : {}) });
    const n = (s: Report['status']): number => reports.filter((r) => r.status === s).length;
    say(`\n${table(reports)}\n\n${reports.length} repeated in ${seconds} s: ${n('same')} the same, ${n('within')} within the allowed difference, ${n('moved')} moved, ${n('verdict changed')} with a changed verdict, ${n('failed')} failed, ${n('input altered')} with an altered input${n('not repeated') ? `, ${n('not repeated')} not repeated here` : ''}\nreport: ${relative(REPO_ROOT, join(out, 'report.json'))}`);
    return n('failed') || n('input altered') ? 1 : n('moved') || n('verdict changed') ? 2 : 0;
  } catch (e) { process.stderr.write(`${(e as Error).message}\n`); return 1; }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { process.exitCode = 1; main(process.argv.slice(2)).then((c) => { process.exitCode = c; }); }
