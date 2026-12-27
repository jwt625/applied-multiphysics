#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The unit tests of all packages and the web app, several files at once.
//   node packages/eval/scripts/tests.ts              everyday, local work only: all tests but the slow ones, of which a part runs each day
//   node packages/eval/scripts/tests.ts --quick      CI: all tests but the slow ones, the same on every day
//        --quick --budget 80    starts no further file after 80 s: new files first, then the cheapest; what is left out is printed
//   node packages/eval/scripts/tests.ts --all        every test (`pnpm test` runs the same tests one file at a time per package)
//   node packages/eval/scripts/tests.ts --write-slow <results.jsonl>   make the list of slow tests again from an --all run
// options: --jobs <n> (4)  --only <package or part of a file name> (may be repeated)  --day <n> which part of the slow tests

import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { logsDir, REPO_ROOT, timestampStamp } from '../src/node-io.ts';

const LIST = fileURLToPath(new URL('./slow-tests.json', import.meta.url)), REPORTER = fileURLToPath(new URL('./test-reporter.mjs', import.meta.url));
export interface Slow { file: string; name: string; seconds: number }
export interface SlowList { about: string; measured: string; days: number; limit_s: number; tests: Slow[]; /** seconds per file without its slow tests, for the order of starting */ files: Record<string, number> }
interface Line { file: string; kind: 'test' | 'process'; name?: string; under?: string[]; ok?: boolean; skipped?: boolean; suite?: boolean; ms?: number; error?: string; cpu_s?: number; peak_mb?: number; wall_s?: number; code?: number | null }

/** The part of the slow tests that runs on a day: every test comes up once in `days` days, and the parts take about equal time. */
export function partOf(tests: readonly Slow[], days: number, day: number): Slow[] {
  const parts = Array.from({ length: days }, () => ({ s: 0, t: [] as Slow[] }));
  for (const t of [...tests].sort((a, b) => b.seconds - a.seconds || (a.file + a.name < b.file + b.name ? -1 : 1))) { const p = parts.reduce((a, b) => (b.s < a.s ? b : a)); p.s += t.seconds; p.t.push(t); }
  return parts[((day % days) + days) % days]!.t;
}
export function testFiles(root = REPO_ROOT): string[] {
  const dirs = [...readdirSync(join(root, 'packages')).map((p) => `packages/${p}`), 'apps/web'];
  return dirs.flatMap((d) => (existsSync(join(root, d, 'test')) ? readdirSync(join(root, d, 'test')).filter((f) => /\.test\.(ts|mjs)$/.test(f)).sort().map((f) => `${d}/test/${f}`) : []));
}
/** Files without a measured time are new and come first, then the cheapest. */
export const cheapestFirst = (files: readonly string[], seconds: Readonly<Record<string, number>>): string[] => [...files].sort((a, b) => (seconds[a] ?? 0) - (seconds[b] ?? 0));
/** Pattern of `--test-skip-pattern` for exactly this name. */
export const exactly = (name: string): string => `/^${name.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')}$/`;

function run(file: string, leave: readonly string[]): Promise<Line[]> {
  const [cwd, name] = file.split('/test/') as [string, string], t0 = performance.now();
  return new Promise((done) => {
    const c = spawn('nice', ['-n', '10', process.execPath, '--no-warnings', '--max-old-space-size=1536', `--test-reporter=${REPORTER}`, '--test-reporter-destination=stdout', ...leave.map((n) => `--test-skip-pattern=${exactly(n)}`), `test/${name}`], { cwd: join(REPO_ROOT, cwd), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    c.stdout.on('data', (b: Buffer) => { out += b.toString(); }); c.stderr.on('data', (b: Buffer) => { err = (err + b.toString()).slice(-3000); });
    c.on('close', (code) => {
      const lines: Line[] = [];
      for (const l of out.split('\n')) if (l.startsWith('{"kind":')) try { lines.push({ file, ...(JSON.parse(l) as object) } as Line); } catch { /* text of a test */ }
      const p = lines.find((l) => l.kind === 'process'), wall_s = +((performance.now() - t0) / 1000).toFixed(2);
      if (p) Object.assign(p, { wall_s, code }); else lines.push({ file, kind: 'process', wall_s, code, error: err || 'ended without a report' });
      done(lines);
    });
  });
}

async function main(argv: string[]): Promise<number> {
  const { values: v } = parseArgs({ args: argv, options: { all: { type: 'boolean' }, quick: { type: 'boolean' }, budget: { type: 'string' }, jobs: { type: 'string' }, only: { type: 'string', multiple: true }, day: { type: 'string' }, 'write-slow': { type: 'string' }, limit: { type: 'string' }, days: { type: 'string' } } });
  if (v['write-slow']) { writeSlow(v['write-slow'], Number(v.limit ?? 1), Number(v.days ?? 7)); return 0; }
  const list = existsSync(LIST) ? (JSON.parse(readFileSync(LIST, 'utf8')) as SlowList) : null, jobs = Number(v.jobs ?? 4), day = Number(v.day ?? Math.floor(Date.now() / 86400000));
  const budget = v.budget === undefined ? Infinity : Number(v.budget);
  if (!(budget > 0) || (v.budget !== undefined && !v.quick)) throw new Error('--budget: seconds, only with --quick');
  if (!Number.isInteger(jobs) || jobs < 1 || !Number.isInteger(day)) throw new Error('--jobs and --day: whole numbers');
  if (process.env.CI && !v.all && !v.quick) throw new Error('the everyday command runs other slow tests each day and is for local work only. On CI: --quick');
  const files = testFiles().filter((f) => !v.only?.length || v.only.some((o) => f.startsWith(`packages/${o}/`) || f.startsWith(`apps/${o}/`) || f.split('/test/')[1]!.includes(o)));
  if (!files.length) throw new Error(`no test file for ${v.only?.join(', ')}`);
  const slow = v.all || !list ? [] : list.tests, today = new Set(slow.length && !v.quick ? partOf(slow, list!.days, day).map((t) => `${t.file}\n${t.name}`) : []);
  const left = slow.filter((t) => files.includes(t.file) && !today.has(`${t.file}\n${t.name}`));
  const cost = (f: string): number => (list ? (list.files[f] ?? 5) + slow.concat(v.all ? list.tests : []).filter((t) => t.file === f && !left.includes(t)).reduce((a, t) => a + t.seconds, 0) : 0);
  const log = join(logsDir(), `tests-${v.all ? 'all' : v.quick ? 'quick' : 'everyday'}-${timestampStamp()}.jsonl`), open = v.budget === undefined ? [...files].sort((a, b) => cost(b) - cost(a)) : cheapestFirst(files, list?.files ?? {}), t0 = performance.now(), bad: string[] = [];
  let tests = 0, skipped = 0, cpu = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    for (let f = open.shift(); f; f = performance.now() - t0 < budget * 1000 ? open.shift() : undefined) {
      const lines = await run(f, left.filter((t) => t.file === f).map((t) => t.name));
      appendFileSync(log, lines.map((l) => JSON.stringify(l) + '\n').join(''));
      for (const l of lines) {
        if (l.kind === 'process') { cpu += l.cpu_s ?? 0; if (l.code !== 0 && !lines.some((x) => x.kind === 'test' && !x.ok)) bad.push(`${f}: ended with code ${l.code}: ${l.error ?? ''}`); continue; }
        if (l.suite) continue;
        if (l.skipped) skipped++; else tests++;
        if (!l.ok) bad.push(`${f}: ${[...(l.under ?? []), l.name].join(' > ')}\n${l.error ?? ''}`);
      }
    }
  }));
  if (left.length) process.stdout.write(`left out${v.quick ? '' : ' today'}, ${left.length} slow tests (${v.quick ? '' : `each runs once in ${list!.days} days; `}all of them: --all or pnpm test):\n${left.map((t) => `  ${t.file}: ${t.name}`).join('\n')}\n`);
  if (open.length) process.stdout.write(`NOT STARTED within ${budget} s, ${open.length} files:\n${open.map((f) => `  ${f}`).join('\n')}\n`);
  if (bad.length) process.stdout.write(`\nFAILED\n${bad.join('\n\n')}\n`);
  process.stdout.write(`\n${files.length - open.length} of ${files.length} files, ${tests} tests run, ${skipped} skipped by the test itself, ${left.length} slow ones left out, ${bad.length} failed; ${((performance.now() - t0) / 1000).toFixed(0)} s with ${jobs} at once, ${cpu.toFixed(0)} s of processor time\nlog: logs/${log.split('/').at(-1)}\n`);
  if (left.length || open.length || files.length < testFiles().length) process.stdout.write(`NOT THE COMPLETE SUITE: ${left.length} slow tests${files.length < testFiles().length ? ` and ${testFiles().length - files.length} files` : ''} were left out. Complete suite, needed before a merge or a release: pnpm test\n`);
  return bad.length ? 1 : 0;
}

function writeSlow(from: string, limit: number, days: number): void {
  const lines = readFileSync(from, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Line), files: Record<string, number> = {};
  const tests = lines.filter((l) => l.kind === 'test' && !l.under?.length && !l.skipped && l.ms! >= limit * 1000).map((l) => ({ file: l.file, name: l.name!, seconds: +(l.ms! / 1000).toFixed(1) })).sort((a, b) => b.seconds - a.seconds);
  for (const l of lines) if (l.kind === 'process') files[l.file] = Math.max(0.1, +(l.wall_s! - tests.filter((t) => t.file === l.file).reduce((a, t) => a + t.seconds, 0)).toFixed(1));
  const twice = tests.filter((t, i) => tests.findIndex((x) => x.file === t.file && x.name === t.name) !== i); if (twice.length) throw new Error(`two tests with one name: ${twice.map((t) => t.name).join(', ')}`);
  const out: SlowList = { about: 'Tests that take longer than limit_s, measured. The everyday command runs a part of them each day, all within `days` days. Written by packages/eval/scripts/tests.ts --write-slow; no test is removed by this list.', measured: new Date().toISOString().slice(0, 10), days, limit_s: limit, tests, files };
  writeFileSync(LIST, JSON.stringify(out, null, 1) + '\n');
  process.stdout.write(`${tests.length} slow tests, ${tests.reduce((a, t) => a + t.seconds, 0).toFixed(0)} s of ${lines.filter((l) => l.kind === 'process').reduce((a, l) => a + l.wall_s!, 0).toFixed(0)} s\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e: Error) => { process.stderr.write(`${e.message}\n`); process.exitCode = 1; });
