// SPDX-License-Identifier: GPL-3.0-or-later
// Runs the regression set: which papers, in parallel within a memory limit, and the verdict per paper.

import { spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parse } from 'yaml';
import { isoWithOffset, REPO_ROOT } from '../node-io.ts';
import { interpolate, within, type Row } from '../repro/compare.ts';
import { pointId, type Batch } from '../repro/jobs.ts';
import { loadSetup, type Limit } from '../repro/setup.ts';
import type { ConvergeFile, RunFile, VaryFile } from '../repro/report.ts';
import type { MeasuredRecord } from '../../scripts/measured-record.ts';
import { bandOf, columnNotes, diffFlat, engineHash, flatten, floorOf, isVerdict, leaveOut, readResult, relDiff, SNAPSHOT, type Accepted, type Entry, type Flat, type Manifest } from './common.ts';
import { SCRIPTS } from './scripts.ts';
import { altered } from './snapshot.ts';
import { makeTree } from './tree.ts';
import type { WorkerJob, WorkerResult } from './worker.ts';

export type Level = 'merge' | 'daily' | 'stage' | 'moved';
export interface Options {
  level: Level; snapshot?: string; out: string; engine?: string; only?: string[]; jobs?: number; memory_mb?: number; allow?: number; minutes?: number;
  /** solve although an input of the snapshot was altered (the report still says so) */
  allowAltered?: boolean; say?: (s: string) => void;
  /** `out` is the folder of a stopped run: keep what it finished on the same engine */
  resume?: boolean;
  /** daily: largest sum of the stored solve times, s */
  budget_s?: number;
}
export interface Report {
  id: string; papers: string[]; engine: string | null; engine_frozen: string | null;
  status: 'same' | 'within' | 'moved' | 'verdict changed' | 'failed' | 'input altered' | 'not repeated';
  max_rel: number | null; where: string | null; compared: number; graded: number;
  verdicts: Array<{ target: string; before: string; now: string }>; modes: string[]; notes: string[];
  /** what the numbers above were compared with, and how far the new ones are from the frozen ones */
  reference?: { kind: 'frozen' } | { kind: 'accepted'; engine: string; reason: string };
  from_frozen?: Accepted['from_frozen'];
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
/** "file not found" with its path inside the folder of the run: the plain message is mostly the long name of that folder. */
export function missingFile(text: string, cwd: string): string | null {
  const p = /ENOENT: no such file or directory, open '([^']+)'/.exec(text)?.[1] ?? /FileNotFoundError: .*?'([^']+)'/.exec(text)?.[1];
  return p ? `file not found: ${relative(cwd, resolve(cwd, p))}${/\.key\.yaml$/.test(p) ? ' (the answer key is not in this copy of the repository)' : ''}` : null;
}
/** One child process, lowest priority, stopped above the memory limit. Returns its peak memory. */
export function child(cmd: string, args: string[], cwd: string, log: string, mb: number, minutes: number, env: Record<string, string> = {}): Promise<number> {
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
    c.on('close', (code) => { active.delete(c.pid!); clearTimeout(late); clearInterval(watch); writeFileSync(log, text); if (code === 0) ok(Math.round(peak)); else fail(new Error(why || missingFile(text, cwd) || text.split('\n').find((x) => /^\s*(\w*Error\b|refused)/.test(x))?.trim().slice(0, 300) || text.trim().split('\n').slice(-3).join(' ') || `ended with code ${code}`)); });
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
  const cs: Stored['converge'] = [], vs: Stored['vary'] = [];
  if (existsSync(files.c)) for (const t of json<ConvergeFile>(files.c).targets) t.levels.forEach((h, i) => cs.push({ level: h, id: t.id, value: t.values[i]! }));
  if (existsSync(files.v)) for (const x of json<VaryFile>(files.v).rows) vs.push({ change: x.change, id: x.target, value: x.value });
  const old: Stored = { values: run.values, converge: cs, vary: vs }, acc = acceptedOf(m, e, o);
  if (acc) {
    const w = json<WorkerResult>(join(snap, 'accepted', e.id, 'result.json')), at = (l: typeof w.converge, h: number, id: string): number | undefined => l.find((q) => q.level === h)?.values[id]?.value;
    compareSetup(r, now, old, rows, s, limits, full);
    r.from_frozen = { max_rel: r.max_rel, where: r.where, verdicts: r.verdicts, notes: r.modes };
    Object.assign(r, { max_rel: null, where: null, compared: 0, graded: 0, verdicts: [], modes: [] });
    compareSetup(r, now, { values: w.values, converge: cs.map((q) => ({ ...q, value: at(w.converge, q.level, q.id) ?? q.value })), vary: vs.map((q) => ({ ...q, value: w.vary.find((y) => y.change === q.change)?.values[q.id]?.value ?? q.value })) }, rows, s, limits, full);
    r.notes = [...new Set(r.notes)];
  } else compareSetup(r, now, old, rows, s, limits, full);
  r.reference = acc ? { kind: 'accepted', engine: acc.engine, reason: acc.reason } : { kind: 'frozen' };
  r.seconds = +((performance.now() - t0) / 1000).toFixed(1);
  return settle(r, o.allow ?? 1e-6);
}
interface Stored { values: Batch['values']; converge: Array<{ level: number; id: string; value: number }>; vary: Array<{ change: string; id: string; value: number }> }
/** Numbers accepted for this run; not when an older engine of the snapshot is asked for by name. */
const acceptedOf = (m: Manifest, e: Entry, o: Options): Accepted | null => { const a = m.accepted?.[e.id]; return a && (!o.engine || o.engine === 'repo' || o.engine === a.engine) ? a : null; };

/** New numbers of a setup against stored ones, and the verdicts that follow from both. */
export function compareSetup(r: Report, now: WorkerResult, old: Stored, rows: Row[], s: ReturnType<typeof loadSetup>['setup'], limits: Map<string, number>, full: boolean): void {
  r.max_rel = 0;
  const see = (what: string, a: number | undefined, b: number, band = 0, floor = 0): void => { if (a === undefined) { r.notes.push(`no new value for ${what}`); r.max_rel = Infinity; return; } const d = relDiff(a, b, band, floor); r.compared++; if (d > r.max_rel!) { r.max_rel = d; r.where = what; } };
  const floor = (id: string): number => { const t = s.targets.find((x) => x.id === id || (x.curve && id.startsWith(`${x.id}@`))), e = t?.extract; return e && 'name' in e ? floorOf(String(e.name)) : 0; };
  const mode = (id: string, a: Batch['values'][string] | undefined, b: Batch['values'][string]): void => { if (b.mode && a?.mode && (a.mode.clear !== b.mode.clear || a.mode.numbers.join() !== b.mode.numbers.join())) r.modes.push(`${id}: mode ${b.mode.numbers.join('/')}${b.mode.clear ? '' : ' (not clear)'} -> ${a.mode.numbers.join('/')}${a.mode.clear ? '' : ' (not clear)'}`); };
  for (const [id, b] of Object.entries(old.values)) { see(id, now.values[id]?.value, b.value, limits.get(id), floor(id)); mode(id, now.values[id], b); }
  for (const x of rows) {
    const before = simulated(x, old.values, s.targets), after = simulated(x, now.values, s.targets), limit: Limit | null = x.limit, frozen = !r.from_frozen;
    if (frozen && relDiff(before ?? NaN, x.simulated ?? NaN) > 1e-12 && !(before === null && x.simulated === null)) r.notes.push(`${x.id}: the stored comparison does not match the stored run`);
    if (x.reference === null || !limit || after === null) continue;
    if (x.gated) r.graded++;
    const verdict = word(within(after, x.reference, limit)), was = frozen ? x.simulated : before, seen = was === null ? 'pending' : word(within(was, x.reference, limit));
    if (frozen && x.gated && seen !== x.status) r.notes.push(`${x.id}: stored as ${x.status}, its own numbers give ${seen}`);
    if (verdict !== seen) r.verdicts.push({ target: x.gated ? x.id : `${x.id} (not graded)`, before: seen, now: verdict });
  }
  if (full) {
    for (const t of old.converge) see(`${t.id} at mesh level ${t.level}`, now.converge.find((x) => x.level === t.level)?.values[t.id]?.value, t.value, limits.get(t.id), floor(t.id));
    for (const x of old.vary) see(`${x.id} with ${x.change}`, now.vary.find((y) => y.change === x.change)?.values[x.id]?.value, x.value, limits.get(x.id), floor(x.id));
  }
}

/** Adds the differences of one result file to a report. */
function tally(r: Pick<Report, 'max_rel' | 'where' | 'verdicts' | 'modes' | 'notes' | 'compared'>, f: string, d: ReturnType<typeof diffFlat>): void {
  r.compared += d.compared;
  if (d.max > r.max_rel!) { r.max_rel = d.max; r.where = `${f}: ${d.where}`; }
  if (d.absent.length) r.notes.push(`${f}: ${d.absent.length} stored entries are missing, first ${d.absent[0]}`);
  for (const t of d.texts) { if (/^(pass|miss|fail|yes|no|true|false|above|within)$/i.test(t.before)) r.verdicts.push({ target: `${f}: ${t.at}`, before: t.before, now: t.now }); else r.modes.push(`${f}: ${t.at}: ${t.before} -> ${t.now}`); }
  if (d.absent.length) r.max_rel = Infinity;
}

async function scriptEntry(snap: string, m: Manifest, e: Entry, o: Options, folder: string, bad: string[]): Promise<Report> {
  const r: Report = { ...blank(e.id), papers: e.papers, engine_frozen: e.engine.source, notes: bad.map((f) => `altered in the snapshot: ${f}`), max_rel: 0, peak_mb: 0 }, t0 = performance.now(), s = SCRIPTS[e.paper]!, tree = join(folder, 'tree'), frozen = join(snap, e.folder, 'frozen');
  const rel = `DevLog/research/paper-pool/runs/${e.paper}`, at = join(tree, rel);
  r.engine = makeTree(snap, m, e, tree, o.engine);
  if (s.edit && !s.edit.not.includes(r.engine)) {
    const f = join(at, s.script), text = readFileSync(f, 'utf8');
    if (text.split(s.edit.from).length !== 2) throw new Error('the line to leave out is not in the stored script');
    writeFileSync(f, text.replace(s.edit.from, s.edit.to)); r.notes.push(`one line of the script changed for this repeat: ${s.edit.why}`);
  }
  const acc = acceptedOf(m, e, o), kept = join(snap, 'accepted', e.id), first: Accepted['from_frozen'] = { max_rel: 0, where: null, verdicts: [], notes: [] };
  const made: Array<[string, string[]]> = [];
  let left = 0;
  const stored = (f: string): Flat => { const x = flatten(readResult(f)); if (s.unordered) leaveOut(x, s.unordered.at); return x; };
  for (const [i, c] of [...s.base, ...(o.level === 'moved' ? s.more : [])].entries()) {
    r.peak_mb = Math.max(r.peak_mb!, await child(process.execPath, ['--no-warnings', '--max-old-space-size=1536', `${rel}/${s.script}`, ...c.args], tree, join(folder, `solve-${i}.log`), Math.ceil(1.5 * s.mb) + 200, o.minutes ?? 90));
    for (const [f, old] of Object.entries(c.out)) {
      const as = [old].flat(), now = flatten(readResult(join(at, f))), own = acc?.files[f] ? join(kept, f) : null;
      made.push([f, as]);
      if (s.unordered) left += leaveOut(now, s.unordered.at);
      if (acc) { const t = { max_rel: first.max_rel, where: first.where, verdicts: first.verdicts, modes: first.notes, notes: first.notes, compared: 0 }; tally(t, f, diffFlat(now, stored(join(frozen, as[0]!)))); first.max_rel = t.max_rel; first.where = t.where; }
      tally(r, f, diffFlat(now, stored(own ?? join(frozen, as[0]!))));
      if (f.endsWith('.csv')) for (const x of columnNotes(readResult(join(at, f)), readResult(own ?? join(frozen, as[0]!)))) r.notes.push(`${f}: ${x}`);
      const warned = (p: string): string => { const x = readResult(p) as { engine_notes?: string[] }; return [...(x.engine_notes ?? [])].sort().join('\n'); };
      if (warned(join(at, f)) !== warned(join(frozen, as[0]!))) r.notes.push(`${f}: the engine's warning texts differ (not counted as a change of the result)`);
    }
  }
  if (s.unordered) { if (!left) throw new Error('the rule for modes of equal frequency fits no entry of the result files'); r.notes.push(`${left} entries not compared: ${s.unordered.why}`); }
  r.solve_seconds = +((performance.now() - t0) / 1000).toFixed(1); r.solve_seconds_frozen = s.seconds;
  let ungraded = '';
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
      const now = flatten(readResult(join(here, s.grade.out))), own = acc?.files[`grade-${s.grade.out}`] ? join(kept, `grade-${s.grade.out}`) : null;
      const judge = (file: string, to: Report['verdicts']): number => { let n = 0; for (const [k, b] of flatten(readResult(file)).texts) { const x = now.texts.get(k); if (/^(pass|miss|fail|yes|no|true|false|reported)$/i.test(b)) { if (isVerdict(k, b)) n++; if (x !== b) to.push({ target: k, before: b, now: x ?? 'missing' }); } } return n; };
      if (acc) judge(join(frozen, s.grade.out), first.verdicts);
      r.graded += judge(own ?? join(frozen, s.grade.out), r.verdicts);
      if (!r.graded) r.notes.push(`${s.grade.out} gives errors without the words pass or miss: no verdicts to compare, only the numbers of the result files`);
    } catch (x) { ungraded = (x as Error).message.slice(0, 300); r.notes.push(`the grading script ${s.grade.file} failed, so the verdicts are not known (grade.log): ${ungraded}`); }
  } else r.notes.push('no grading script: verdict judged from the change of the numbers only');
  r.reference = acc ? { kind: 'accepted', engine: acc.engine, reason: acc.reason } : { kind: 'frozen' };
  if (acc) r.from_frozen = first;
  r.seconds = +((performance.now() - t0) / 1000).toFixed(1);
  settle(r, o.allow ?? 1e-6);
  // equal numbers do not make up for verdicts that nobody could read
  return ungraded ? { ...r, status: 'failed' } : r;
}

/** Measured cases of the evaluation set, with the inputs of the working tree, against their stored records. */
function caseTasks(o: Options): Task[] {
  const dir = join(REPO_ROOT, 'eval/measured');
  return loadCasesWithRecord(dir).filter((c) => !o.only?.length || o.only.includes(c)).map((c) => ({
    id: c, mb: 2000, seconds: 10, go: async () => {
      const r: Report = { ...blank(c), papers: [c], max_rel: 0 }, folder = freeName(join(o.out, c)), t0 = performance.now(); mkdirSync(folder, { recursive: true });
      const rec = json<MeasuredRecord>(join(dir, `${c}.json`)), fromPaper = /repro\/cli\.ts (\S+)\//.exec(rec.run.command)?.[1];
      let elsewhere = 0;
      try { r.peak_mb = await child(process.execPath, ['--no-warnings', '--max-old-space-size=1536', 'packages/eval/src/cli.ts', '--case', c, '--out', folder], REPO_ROOT, join(folder, 'solve.log'), 3000, o.minutes ?? 30); } catch (e) { if (!/code 2/.test((e as Error).message) && !newest(folder)) throw e; }
      const f = newest(folder); if (!f) throw new Error('the evaluation wrote no result');
      const rows = new Map(readFileSync(f, 'utf8').trim().split('\n').map((x) => JSON.parse(x) as { kind: string; target?: string; value?: number | null; status?: string; reason?: string }).filter((x) => x.kind === 'target').map((x) => [x.target!, x]));
      for (const t of rec.targets) {
        const n = rows.get(t.id); if (t.simulated === null || typeof t.simulated !== 'number') continue;
        if (n?.status === 'error' || n?.status === 'timeout') throw new Error(`${t.id}: ${(n.reason ?? n.status).slice(0, 300)}`);
        if (n?.status === 'pending' && fromPaper) { elsewhere++; continue; }
        if (typeof n?.value !== 'number') { r.notes.push(`no new value for ${t.id}`); r.max_rel = Infinity; continue; }
        const d = relDiff(n.value, t.simulated); r.compared++; if (d > r.max_rel!) { r.max_rel = d; r.where = t.id; }
        if (t.gated) { r.graded++; if (n.status !== t.status) r.verdicts.push({ target: t.id, before: String(t.status), now: String(n.status) }); }
      }
      r.seconds = r.solve_seconds = +((performance.now() - t0) / 1000).toFixed(1);
      if (elsewhere) r.notes.push(`${elsewhere} values come from the run of the paper: repeat them with 'stage ${fromPaper!.split('/').at(-1)}'`);
      return elsewhere && !r.compared ? { ...r, status: 'not repeated', max_rel: null } : settle(r, o.allow ?? 1e-6);
    },
  }));
}
const newest = (d: string): string | null => { const f = readdirSync(d).filter((x) => x.endsWith('.jsonl')).sort().at(-1); return f ? join(d, f) : null; };
const loadCasesWithRecord = (dir: string): string[] => readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', ''));

const plain = (_: string, x: unknown): unknown => (x === Infinity ? 'infinite' : x), text = (r: Report): string => JSON.stringify(r, plain);
/** The folder itself, or with a number when an earlier try left one. */
function freeName(p: string): string { let q = p; for (let n = 2; existsSync(q); n++) q = `${p}-${n}`; return q; }

/** Physics, couplings and study types in the models of a stored run. */
export function physicsOf(snap: string, e: Entry): string[] {
  const out = new Set<string>();
  const look = (x: unknown): void => {
    if (!x || typeof x !== 'object') return;
    const o = x as { physics?: unknown; couplings?: unknown; geometry?: { dim?: unknown } };
    if (Array.isArray(o.physics)) for (const [k, l] of [['', o.physics], ['coupling ', o.couplings]] as const) if (Array.isArray(l)) for (const p of l) if (p && typeof p === 'object' && typeof (p as { type?: unknown }).type === 'string') out.add(k ? `${k}${(p as { type: string }).type}` : `${(p as { type: string }).type}${o.geometry?.dim === 3 ? ' 3D' : ''}`);
    for (const v of Object.values(x)) if (v && typeof v === 'object') look(v);
  };
  for (const f of e.files) if (f.hash_copy && /\.ya?ml$/.test(f.path) && !f.path.startsWith('materials/') && !f.path.startsWith('earlier/')) try { look(parse(readFileSync(join(snap, e.folder, 'files', f.path), 'utf8'))); } catch { /* not a model */ }
  return [...out].sort();
}
/** Quick runs that together use every physics type of the set: always the run with the lowest time per new type, as long as the sum of the stored times allows. */
export function dailyChoice(snap: string, entries: Entry[], budget_s: number): { list: Entry[]; covered: string[]; left: string[] } {
  const all = entries.map((e) => ({ e, types: physicsOf(snap, e), s: e.kind === 'script' ? SCRIPTS[e.paper]!.seconds ?? Infinity : json<RunFile>(join(snap, e.folder, 'frozen/run.json')).solve_seconds })), covered = new Set<string>(), list: Entry[] = [];
  let used = 0;
  for (;;) {
    const best = all.filter((x) => !list.includes(x.e) && used + x.s <= budget_s).map((x) => ({ ...x, fresh: x.types.filter((t) => !covered.has(t)).length })).filter((x) => x.fresh).sort((a, b) => a.s / a.fresh - b.s / b.fresh || (a.e.id < b.e.id ? -1 : 1))[0];
    if (!best) break;
    list.push(best.e); used += best.s; best.types.forEach((t) => covered.add(t));
  }
  return { list, covered: [...covered].sort(), left: [...new Set(all.flatMap((x) => x.types))].filter((t) => !covered.has(t)).sort() };
}

export async function regress(o: Options): Promise<{ reports: Report[]; seconds: number }> {
  const say = o.say ?? (() => {}), t0 = performance.now();
  const lines = join(o.out, 'reports.jsonl'), engine = !o.engine || o.engine === 'repo' ? engineHash(REPO_ROOT) : o.engine, head = { level: o.level, engine };
  const kept: Report[] = [];
  if (o.resume) {
    if (!existsSync(lines)) throw new Error(`nothing to continue in ${o.out}`);
    const [h, ...rest] = readFileSync(lines, 'utf8').trim().split('\n').map((x) => JSON.parse(x) as Report) as unknown as [typeof head, ...Report[]];
    if (h.level !== o.level || h.engine !== engine) throw new Error(`cannot continue: that run was '${h.level}' on engine ${h.engine}, this one is '${o.level}' on ${engine}`);
    for (const r of rest) if (r.status !== 'failed' && r.status !== 'input altered') kept.push({ ...r, max_rel: (r.max_rel as unknown) === 'infinite' ? Infinity : r.max_rel });
  } else {
    if (existsSync(o.out)) throw new Error(`refused: ${o.out} exists. Every run gets a new folder`);
    mkdirSync(o.out, { recursive: true });
    writeFileSync(lines, JSON.stringify(head) + '\n');
  }
  let tasks: Task[];
  if (o.level === 'merge') tasks = caseTasks(o);
  else {
    const snap = o.snapshot ?? SNAPSHOT, m = loadManifest(snap), shared = altered(snap, m).filter((f) => !/^(papers|accepted)\//.test(f));
    if (shared.length && !o.allowAltered) throw new Error(`refused: files of the snapshot were altered: ${shared.join(', ')}`);
    let list = m.entries.filter((e) => (o.only?.length ? o.only.some((x) => x === e.id || x === e.paper) && (e.state === 'compared' || o.only.includes(e.id)) : e.state === 'compared') && (e.kind === 'script' || e.results['run.json']));
    const unknown = (o.only ?? []).filter((x) => !list.some((e) => e.id === x || e.paper === x)); if (unknown.length) throw new Error(`nothing to repeat for: ${unknown.join(', ')}`);
    if (o.level === 'daily' && !o.only?.length) { const c = dailyChoice(snap, list, o.budget_s ?? 200); list = c.list; say(`physics covered: ${c.covered.join(', ')}${c.left.length ? `; NOT covered within the time: ${c.left.join(', ')}` : ''}`); }
    tasks = list.map((e): Task => {
      const f = (n: string): RunFile | null => (e.results[n] ? json<RunFile>(join(snap, e.folder, 'frozen', n)) : null), s = SCRIPTS[e.paper], parts = [f('run.json'), ...(o.level === 'moved' ? [f('converge.json'), f('vary.json')] : [])].filter((x) => x !== null);
      return { id: e.id, mb: e.kind === 'script' ? s!.mb : Math.max(400, ...parts.map((x) => x.peak_mb)), seconds: e.kind === 'script' ? s!.seconds ?? 120 : parts.reduce((a, x) => a + x.solve_seconds, 0),
        go: async () => {
          const bad = altered(snap, m, e), folder = freeName(join(o.out, e.id.replaceAll('/', '--'))); mkdirSync(folder, { recursive: true });
          if (bad.length && !o.allowAltered) return { ...blank(e.id), papers: e.papers, status: 'input altered', notes: [`not solved: ${bad.join(', ')}`] };
          const r = await (e.kind === 'script' ? scriptEntry : setupEntry)(snap, m, e, o, folder, bad);
          return r;
        } };
    });
  }
  tasks = tasks.filter((t) => !kept.some((k) => k.id === t.id));
  if (kept.length) say(`${kept.length} finished before, kept`);
  say(`${tasks.length} to repeat, at most ${o.jobs ?? 4} at once and ${o.memory_mb ?? 8000} MB together; stored solve time ${Math.round(tasks.reduce((a, t) => a + t.seconds, 0))} s`);
  const reports = await schedule(tasks, o.jobs ?? 4, o.memory_mb ?? 8000, (r) => { appendFileSync(lines, text(r) + '\n'); say(`${r.id}: ${r.status}${r.max_rel !== null ? `, largest relative difference ${r.max_rel.toExponential(1)}${r.where ? ` (${r.where})` : ''}, ${r.compared} values` : ''}${r.verdicts.length ? `, VERDICT CHANGED: ${r.verdicts.map((v) => `${v.target} ${v.before} -> ${v.now}`).join('; ')}` : ''}${r.reference?.kind === 'accepted' ? ' (against the accepted numbers)' : ''}${r.notes.length ? ` [${r.notes.join('; ')}]` : ''}, ${r.seconds} s`); });
  reports.push(...kept);
  reports.sort((a, b) => (a.id < b.id ? -1 : 1));
  const seconds = +((performance.now() - t0) / 1000).toFixed(1);
  writeFileSync(join(o.out, 'report.json'), JSON.stringify({ schema: 'amp-regress/0', finished_at: isoWithOffset(), level: o.level, engine: o.engine ?? 'repo', engine_source: engine, allowed_rel: o.allow ?? 1e-6, seconds, reports }, plain, 1) + '\n');
  return { reports, seconds };
}
