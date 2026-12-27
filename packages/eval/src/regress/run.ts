// SPDX-License-Identifier: GPL-3.0-or-later
// Runs the regression set: which papers, in parallel within a memory limit, and the verdict per paper.

import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isoWithOffset, REPO_ROOT } from '../node-io.ts';
import { interpolate, within, type Row } from '../repro/compare.ts';
import { pointId, type Batch } from '../repro/jobs.ts';
import { loadSetup, type Limit } from '../repro/setup.ts';
import type { ConvergeFile, RunFile, VaryFile } from '../repro/report.ts';
import type { MeasuredRecord } from '../../scripts/measured-record.ts';
import { bandOf, diffFlat, flatten, readResult, relDiff, SNAPSHOT, type Entry, type Manifest } from './common.ts';
import { SCRIPTS } from './scripts.ts';
import { altered } from './snapshot.ts';
import { makeTree } from './tree.ts';
import type { WorkerJob, WorkerResult } from './worker.ts';

export type Level = 'merge' | 'stage' | 'moved';
export interface Options {
  level: Level; snapshot?: string; out: string; engine?: string; only?: string[]; jobs?: number; memory_mb?: number; allow?: number; minutes?: number;
  /** solve although an input of the snapshot was altered (the report still says so) */
  allowAltered?: boolean; say?: (s: string) => void;
}
export interface Report {
  id: string; papers: string[]; engine: string | null; engine_frozen: string | null;
  status: 'same' | 'within' | 'moved' | 'verdict changed' | 'failed' | 'input altered';
  max_rel: number | null; where: string | null; compared: number; graded: number;
  verdicts: Array<{ target: string; before: string; now: string }>; modes: string[]; notes: string[];
  seconds: number; solve_seconds: number | null; solve_seconds_frozen: number | null; peak_mb: number | null;
}
interface Task { id: string; mb: number; seconds: number; go: () => Promise<Report> }
const json = <T>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T;
export const loadManifest = (dir = SNAPSHOT): Manifest => { const f = join(dir, 'manifest.json'); if (!existsSync(f)) throw new Error("no snapshot yet: run the step 'snapshot' first"); return json<Manifest>(f); };

/** Start the next task that fits: longest first, never more than the memory limit in sum. */
export async function schedule(tasks: Task[], jobs: number, memory_mb: number, done: (r: Report) => void): Promise<Report[]> {
  const open = [...tasks].sort((a, b) => b.seconds - a.seconds), out: Report[] = [];
  let used = 0, running = 0;
  await new Promise<void>((finish) => {
    const next = (): void => {
      if (!open.length && !running) { finish(); return; }
      for (let i = 0; i < open.length && running < jobs;) {
        const t = open[i]!;
        if (running && used + t.mb > memory_mb) { i++; continue; }
        open.splice(i, 1); used += t.mb; running++;
        void t.go().catch((e: Error): Report => ({ ...blank(t.id), status: 'failed', notes: [e.message] })).then((r) => { out.push(r); done(r); used -= t.mb; running--; next(); });
      }
    };
    next();
  });
  return out;
}
const blank = (id: string): Report => ({ id, papers: [], engine: null, engine_frozen: null, status: 'same', max_rel: null, where: null, compared: 0, graded: 0, verdicts: [], modes: [], notes: [], seconds: 0, solve_seconds: null, solve_seconds_frozen: null, peak_mb: null });

const active = new Set<number>();
const stopAll = (): void => { for (const p of active) try { process.kill(-p, 'SIGKILL'); } catch { /* ended */ } };
process.on('exit', stopAll);
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { process.exit(1); });
/** One child process, lowest priority, stopped above the memory limit. Returns its peak memory. */
function child(cmd: string, args: string[], cwd: string, log: string, mb: number, minutes: number, env: Record<string, string> = {}): Promise<number> {
  return new Promise((ok, fail) => {
    const c = spawn('nice', ['-n', '10', cmd, ...args], { cwd, env: { ...process.env, OMP_NUM_THREADS: '2', ...env }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    if (c.pid) active.add(c.pid);
    let text = '', peak = 0, why = '';
    const kill = (reason: string): void => { why = reason; try { process.kill(-c.pid!, 'SIGKILL'); } catch { /* ended meanwhile */ } };
    const late = setTimeout(() => { kill(`not finished after ${minutes} minutes`); }, minutes * 60000);
    const watch = setInterval(() => {
      const p = spawn('ps', ['-axo', 'pgid=,rss='], { stdio: ['ignore', 'pipe', 'ignore'] }); let s = '';
      p.stdout.on('data', (b: Buffer) => { s += b.toString(); });
      p.on('close', () => { const now = s.trim().split('\n').map((x) => x.trim().split(/\s+/).map(Number)).reduce((a, [g, m]) => a + (g === c.pid ? m! : 0), 0) / 1024; peak = Math.max(peak, now); if (now > mb) kill(`used ${Math.round(now)} MB, above its limit of ${mb} MB`); });
    }, 1000);
    for (const s of [c.stdout, c.stderr]) s.on('data', (b: Buffer) => { text += b.toString(); });
    c.on('error', fail);
    c.on('close', (code) => { active.delete(c.pid!); clearTimeout(late); clearInterval(watch); writeFileSync(log, text); if (code === 0) ok(Math.round(peak)); else fail(new Error(why || text.split('\n').find((x) => /^\s*(\w*Error\b|refused)/.test(x))?.trim().slice(0, 300) || text.trim().split('\n').slice(-3).join(' ') || `ended with code ${code}`)); });
  });
}

function settle(r: Report, allow: number): Report {
  r.status = r.verdicts.length ? 'verdict changed' : r.max_rel === null || r.max_rel > allow || r.modes.length ? 'moved' : r.max_rel > 0 ? 'within' : 'same';
  return r;
}
const word = (ok: boolean): string => (ok ? 'pass' : 'fail');

/** Simulated value of one row of the stored comparison, read from a list of solved values. */
function simulated(row: Row, values: Batch['values'], targets: ReturnType<typeof loadSetup>['setup']['targets']): number | null {
  if (values[row.id]) return values[row.id]!.value;
  const t = targets.find((x) => x.curve && row.id.startsWith(`${x.id}_`)); if (!t) return null;
  const x = Number(row.params[t.curve!.param]), xs = t.curve!.values, hit = values[pointId(t.id, x)];
  return hit ? hit.value : interpolate(xs, xs.map((q) => values[pointId(t.id, q)]!.value), x, t.curve!.scale);
}

async function setupEntry(snap: string, m: Manifest, e: Entry, o: Options, folder: string, bad: string[]): Promise<Report> {
  const r: Report = { ...blank(e.id), papers: e.papers, engine_frozen: e.engine.source, notes: bad.map((f) => `altered in the snapshot: ${f}`) }, t0 = performance.now(), frozen = join(snap, e.folder, 'frozen');
  const run = json<RunFile>(join(frozen, 'run.json')), setup = json<{ setup: string }>(join(frozen, 'freeze.json')).setup, full = o.level === 'moved', tree = join(folder, 'tree');
  r.engine = makeTree(snap, m, e, tree, o.engine);
  const files = { c: join(frozen, 'converge.json'), v: join(frozen, 'vary.json') };
  const mb = Math.max(2048, Math.ceil(1.3 * Math.max(run.peak_mb, ...(full ? [files.c, files.v].filter(existsSync).map((f) => json<RunFile>(f).peak_mb) : [0])))), minutes = o.minutes ?? 90;
  const job: WorkerJob = { setup, full, level: run.level, out: join(folder, 'result.json'), memory_mb: mb, minutes };
  await child(process.execPath, ['--no-warnings', '--max-old-space-size=1536', 'packages/eval/src/regress/worker.ts'], tree, join(folder, 'solve.log'), mb + 400, minutes * 4, { AMP_REGRESS_JOB: JSON.stringify(job) });
  const now = json<WorkerResult>(job.out), rows = existsSync(join(frozen, 'comparison.json')) ? json<{ rows: Row[] }>(join(frozen, 'comparison.json')).rows : [];
  if (now.engine !== r.engine) throw new Error(`the worker used engine ${now.engine}, not ${r.engine}`);
  r.solve_seconds = now.solve_seconds; r.solve_seconds_frozen = run.solve_seconds; r.peak_mb = now.peak_mb;
  const s = loadSetup(join(tree, setup)).setup, limits = new Map<string, number>();
  for (const x of rows) limits.set(x.id, bandOf(x.limit, x.reference));
  r.max_rel = 0;
  const see = (what: string, a: number | undefined, b: number, band = 0): void => { if (a === undefined) { r.notes.push(`no new value for ${what}`); r.max_rel = Infinity; return; } const d = relDiff(a, b, band); r.compared++; if (d > r.max_rel!) { r.max_rel = d; r.where = what; } };
  const mode = (id: string, a: Batch['values'][string] | undefined, b: Batch['values'][string]): void => { if (b.mode && a?.mode && (a.mode.clear !== b.mode.clear || a.mode.numbers.join() !== b.mode.numbers.join())) r.modes.push(`${id}: mode ${b.mode.numbers.join('/')}${b.mode.clear ? '' : ' (not clear)'} -> ${a.mode.numbers.join('/')}${a.mode.clear ? '' : ' (not clear)'}`); };
  for (const [id, b] of Object.entries(run.values)) { see(id, now.values[id]?.value, b.value, limits.get(id)); mode(id, now.values[id], b); }
  for (const x of rows) {
    const before = simulated(x, run.values, s.targets), after = simulated(x, now.values, s.targets), limit: Limit | null = x.limit;
    if (relDiff(before ?? NaN, x.simulated ?? NaN) > 1e-12 && !(before === null && x.simulated === null)) r.notes.push(`${x.id}: the stored comparison does not match the stored run`);
    if (x.reference === null || !limit || after === null) continue;
    if (x.gated) r.graded++;
    const verdict = word(within(after, x.reference, limit)), old = x.simulated === null ? 'pending' : word(within(x.simulated, x.reference, limit));
    if (x.gated && old !== x.status) r.notes.push(`${x.id}: stored as ${x.status}, its own numbers give ${old}`);
    if (verdict !== old) r.verdicts.push({ target: x.gated ? x.id : `${x.id} (not graded)`, before: old, now: verdict });
  }
  if (full) {
    if (existsSync(files.c)) for (const t of json<ConvergeFile>(files.c).targets) t.levels.forEach((h, i) => { see(`${t.id} at mesh level ${h}`, now.converge.find((x) => x.level === h)?.values[t.id]?.value, t.values[i]!, limits.get(t.id)); });
    if (existsSync(files.v)) for (const x of json<VaryFile>(files.v).rows) see(`${x.target} with ${x.change}`, now.vary.find((y) => y.change === x.change)?.values[x.target]?.value, x.value, limits.get(x.target));
  }
  r.seconds = +((performance.now() - t0) / 1000).toFixed(1);
  return settle(r, o.allow ?? 1e-6);
}

async function scriptEntry(snap: string, m: Manifest, e: Entry, o: Options, folder: string, bad: string[]): Promise<Report> {
  const r: Report = { ...blank(e.id), papers: e.papers, engine_frozen: e.engine.source, notes: bad.map((f) => `altered in the snapshot: ${f}`), max_rel: 0, peak_mb: 0 }, t0 = performance.now(), s = SCRIPTS[e.paper]!, tree = join(folder, 'tree'), frozen = join(snap, e.folder, 'frozen');
  const rel = `DevLog/research/paper-pool/runs/${e.paper}`, at = join(tree, rel);
  r.engine = makeTree(snap, m, e, tree, o.engine);
  const made: Array<[string, string[]]> = [];
  for (const [i, c] of [...s.base, ...(o.level === 'moved' ? s.more : [])].entries()) {
    r.peak_mb = Math.max(r.peak_mb!, await child(process.execPath, ['--no-warnings', '--max-old-space-size=1536', `${rel}/${s.script}`, ...c.args], tree, join(folder, `solve-${i}.log`), Math.ceil(1.5 * s.mb) + 200, o.minutes ?? 90));
    for (const [f, stored] of Object.entries(c.out)) {
      const as = [stored].flat(), d = diffFlat(flatten(readResult(join(at, f))), flatten(readResult(join(frozen, as[0]!))));
      made.push([f, as]); r.compared += d.compared;
      if (d.max > r.max_rel!) { r.max_rel = d.max; r.where = `${f}: ${d.where}`; }
      if (d.absent.length) r.notes.push(`${f}: ${d.absent.length} stored entries are missing, first ${d.absent[0]}`);
      for (const t of d.texts) { if (/^(pass|miss|fail|yes|no|true|false|above|within)$/i.test(t.before)) r.verdicts.push({ target: `${f}: ${t.at}`, before: t.before, now: t.now }); else r.modes.push(`${f}: ${t.at}: ${t.before} -> ${t.now}`); }
      if (d.absent.length) r.max_rel = Infinity;
      const warned = (p: string): string => { const x = readResult(p) as { engine_notes?: string[] }; return [...(x.engine_notes ?? [])].sort().join('\n'); };
      if (warned(join(at, f)) !== warned(join(frozen, as[0]!))) r.notes.push(`${f}: the engine's warning texts differ (not counted as a change of the result)`);
    }
  }
  r.solve_seconds = +((performance.now() - t0) / 1000).toFixed(1); r.solve_seconds_frozen = s.seconds;
  if (s.grade) {
    // the paper's own grading, on the new numbers; other stored results it reads are put beside them
    const g = join(folder, 'grade'), here = join(g, rel);
    makeTree(snap, m, e, g, o.engine);
    for (const f of Object.keys(e.results)) if (!/^frozen/.test(f) && f !== s.grade.out) { const own = made.find(([x, as]) => x === f || as.includes(f)); copyFileSync(own ? join(at, own[0]) : join(frozen, f), join(here, f)); }
    const text = readFileSync(join(here, s.grade.file), 'utf8'), blind = 'DevLog/research/paper-pool/runs/blind';
    mkdirSync(join(g, blind), { recursive: true });
    // key files stay in the repository; the test of this paper is over, so its grading script may read them
    for (const k of new Set([...text.matchAll(/([\w-]+)(?:\.key\.yaml|(?='\)))/g)].map((x) => `${x[1]}.key.yaml`))) if (existsSync(join(REPO_ROOT, blind, k))) copyFileSync(join(REPO_ROOT, blind, k), join(g, blind, k));
    try {
      await child(s.grade.cmd === 'node' ? process.execPath : 'uv', s.grade.cmd === 'node' ? ['--no-warnings', `${rel}/${s.grade.file}`] : ['run', '--offline', '--no-project', 'python', `${rel}/${s.grade.file}`], g, join(folder, 'grade.log'), 2000, 5);
      const before = flatten(readResult(join(frozen, s.grade.out))), now = flatten(readResult(join(here, s.grade.out)));
      for (const [k, b] of before.texts) { const n = now.texts.get(k); if (/^(pass|miss|fail|yes|no|true|false|reported)$/i.test(b)) { r.graded++; if (n !== b) r.verdicts.push({ target: k, before: b, now: n ?? 'missing' }); } }
    } catch (x) { r.notes.push(`verdict not repeated: ${(x as Error).message.slice(0, 200)}`); }
  } else r.notes.push('no grading script: verdict judged from the change of the numbers only');
  r.seconds = +((performance.now() - t0) / 1000).toFixed(1);
  return settle(r, o.allow ?? 1e-6);
}

/** Measured cases of the evaluation set, with the inputs of the working tree, against their stored records. */
function caseTasks(o: Options): Task[] {
  const dir = join(REPO_ROOT, 'eval/measured');
  return loadCasesWithRecord(dir).filter((c) => !o.only?.length || o.only.includes(c)).map((c) => ({
    id: c, mb: 2000, seconds: 10, go: async () => {
      const r: Report = { ...blank(c), papers: [c], max_rel: 0 }, folder = join(o.out, c), t0 = performance.now(); mkdirSync(folder, { recursive: true });
      const rec = json<MeasuredRecord>(join(dir, `${c}.json`));
      try { r.peak_mb = await child(process.execPath, ['--no-warnings', '--max-old-space-size=1536', 'packages/eval/src/cli.ts', '--case', c, '--out', folder], REPO_ROOT, join(folder, 'solve.log'), 3000, o.minutes ?? 30); } catch (e) { if (!/code 2/.test((e as Error).message) && !newest(folder)) throw e; }
      const f = newest(folder); if (!f) throw new Error('the evaluation wrote no result');
      const rows = new Map(readFileSync(f, 'utf8').trim().split('\n').map((x) => JSON.parse(x) as { kind: string; target?: string; value?: number | null; status?: string }).filter((x) => x.kind === 'target').map((x) => [x.target!, x]));
      for (const t of rec.targets) {
        const n = rows.get(t.id); if (t.simulated === null || typeof t.simulated !== 'number') continue;
        if (typeof n?.value !== 'number') { r.notes.push(`no new value for ${t.id}`); r.max_rel = Infinity; continue; }
        const d = relDiff(n.value, t.simulated); r.compared++; if (d > r.max_rel!) { r.max_rel = d; r.where = t.id; }
        if (t.gated) { r.graded++; if (n.status !== t.status) r.verdicts.push({ target: t.id, before: String(t.status), now: String(n.status) }); }
      }
      r.seconds = r.solve_seconds = +((performance.now() - t0) / 1000).toFixed(1);
      return settle(r, o.allow ?? 1e-6);
    },
  }));
}
const newest = (d: string): string | null => { const f = readdirSync(d).filter((x) => x.endsWith('.jsonl')).sort().at(-1); return f ? join(d, f) : null; };
const loadCasesWithRecord = (dir: string): string[] => readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', ''));

export async function regress(o: Options): Promise<{ reports: Report[]; seconds: number }> {
  const say = o.say ?? (() => {}), t0 = performance.now();
  if (existsSync(o.out)) throw new Error(`refused: ${o.out} exists. Every run gets a new folder`);
  mkdirSync(o.out, { recursive: true });
  let tasks: Task[];
  if (o.level === 'merge') tasks = caseTasks(o);
  else {
    const snap = o.snapshot ?? SNAPSHOT, m = loadManifest(snap), shared = altered(snap, m).filter((f) => !f.startsWith('papers/'));
    if (shared.length && !o.allowAltered) throw new Error(`refused: files of the snapshot were altered: ${shared.join(', ')}`);
    const list = m.entries.filter((e) => (o.only?.length ? o.only.some((x) => x === e.id || x === e.paper) && (e.state === 'compared' || o.only.includes(e.id)) : e.state === 'compared') && (e.kind === 'script' || e.results['run.json']));
    const unknown = (o.only ?? []).filter((x) => !list.some((e) => e.id === x || e.paper === x)); if (unknown.length) throw new Error(`nothing to repeat for: ${unknown.join(', ')}`);
    tasks = list.map((e): Task => {
      const f = (n: string): RunFile | null => (e.results[n] ? json<RunFile>(join(snap, e.folder, 'frozen', n)) : null), s = SCRIPTS[e.paper], parts = [f('run.json'), ...(o.level === 'moved' ? [f('converge.json'), f('vary.json')] : [])].filter((x) => x !== null);
      return { id: e.id, mb: e.kind === 'script' ? s!.mb : Math.max(400, ...parts.map((x) => x.peak_mb)), seconds: e.kind === 'script' ? s!.seconds ?? 120 : parts.reduce((a, x) => a + x.solve_seconds, 0),
        go: async () => {
          const bad = altered(snap, m, e), folder = join(o.out, e.id.replaceAll('/', '--')); mkdirSync(folder, { recursive: true });
          if (bad.length && !o.allowAltered) return { ...blank(e.id), papers: e.papers, status: 'input altered', notes: [`not solved: ${bad.join(', ')}`] };
          const r = await (e.kind === 'script' ? scriptEntry : setupEntry)(snap, m, e, o, folder, bad);
          return r;
        } };
    });
  }
  say(`${tasks.length} to repeat, at most ${o.jobs ?? 4} at once and ${o.memory_mb ?? 8000} MB together; stored solve time ${Math.round(tasks.reduce((a, t) => a + t.seconds, 0))} s`);
  const reports = await schedule(tasks, o.jobs ?? 4, o.memory_mb ?? 8000, (r) => { say(`${r.id}: ${r.status}${r.max_rel !== null ? `, largest relative difference ${r.max_rel.toExponential(1)}${r.where ? ` (${r.where})` : ''}, ${r.compared} values` : ''}${r.verdicts.length ? `, VERDICT CHANGED: ${r.verdicts.map((v) => `${v.target} ${v.before} -> ${v.now}`).join('; ')}` : ''}${r.notes.length ? ` [${r.notes.join('; ')}]` : ''}, ${r.seconds} s`); });
  reports.sort((a, b) => (a.id < b.id ? -1 : 1));
  const seconds = +((performance.now() - t0) / 1000).toFixed(1);
  writeFileSync(join(o.out, 'report.json'), JSON.stringify({ schema: 'amp-regress/0', finished_at: isoWithOffset(), level: o.level, engine: o.engine ?? 'repo', allowed_rel: o.allow ?? 1e-6, seconds, reports }, (_, x: unknown) => (x === Infinity ? 'infinite' : x), 1) + '\n');
  return { reports, seconds };
}
