// SPDX-License-Identifier: GPL-3.0-or-later
// Runs solves one after the other, each in its own process, and keeps every finished solve on disk: a step that was
// stopped goes on where it was. Targets that need the same solve share it.

import { fork } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { importWorkspace } from '../workspace.ts';
import { combineTarget } from '../registry.ts';
import type { Reference } from '../loader.ts';
import { REPO_ROOT, repoCommit } from '../node-io.ts';
import { evalNames, loadEngine } from './model.ts';
import { findFile, hookFiles, versionOf, type Arm, type Loaded, type SolveSpec, type Target } from './setup.ts';
import type { Item, Job, ModePick, Solved } from './solve.ts';

export const sha256 = (x: string | Buffer): string => createHash('sha256').update(x).digest('hex');
export interface EngineVersion { physics: string; commit: string; source: string; node: string }
let version: EngineVersion | null = null;
/** Version, last commit, and a hash of the engine source (the source may differ from the commit). */
export function engineVersion(): EngineVersion {
  if (version) return version;
  const h = createHash('sha256');
  const walk = (d: string): void => { for (const f of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(m?[jt]s|wasm)$/.test(f.name)) h.update(f.name).update(readFileSync(p)); } };
  for (const p of ['core', 'geom', 'materials', 'mesh', 'physics', 'post', 'spec']) walk(join(REPO_ROOT, 'packages', p, 'src'));
  const v = (JSON.parse(readFileSync(join(REPO_ROOT, 'packages/physics/package.json'), 'utf8')) as { version: string }).version;
  return (version = { physics: v, commit: repoCommit(), source: h.digest('hex').slice(0, 12), node: process.version });
}

export interface SolveFile extends Solved { engine: EngineVersion; job: { params: Job['params']; set?: Job['set']; study: string | null; level: number; change: string | null } }
export interface Runner { loaded: Loaded; folder: string; memory_mb: number; minutes: number; log: (s: string) => void }

/** Start one solve process. Failures come back as one plain sentence. */
export function startSolve(job: Job, memory_mb: number, minutes: number): Promise<Solved> {
  return new Promise((done, fail) => {
    const c = fork(fileURLToPath(new URL('./solve.ts', import.meta.url)), [], { execArgv: ['--no-warnings', '--max-old-space-size=1536'], env: { ...process.env, AMP_REPRO_SOLVE: '1' }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    let err = '', estimate = '', late = false, got = false;
    const timer = setTimeout(() => { late = true; c.kill('SIGKILL'); }, minutes * 60000);
    c.stderr!.on('data', (b: Buffer) => { err = (err + b.toString()).slice(-4000); });
    c.on('message', (m: { estimate: string } | { ok: true; r: Solved } | { ok: false; error: string }) => { if ('estimate' in m) { estimate = m.estimate; return; } got = true; if (m.ok) done(m.r); else fail(new Error(m.error)); });
    c.on('error', fail);
    c.on('close', () => {
      clearTimeout(timer);
      if (got) return;
      const mem = /MEMORY (\d+)/.exec(err);
      fail(new Error(mem ? `stopped: it used ${mem[1]} MB, above the limit of ${memory_mb} MB${estimate ? ` (${estimate})` : ''}. Use a coarser level or a smaller model, or allow more with --memory <MB>`
        : late ? `stopped: not finished after ${minutes} minutes. Allow more with --minutes <n>`
          : /heap out of memory|heap limit/i.test(err) ? 'stopped: out of memory (JavaScript heap of 1536 MB). Use a coarser level or a smaller model'
            : `the solve process ended without a result: ${err.trim().split('\n').slice(-3).join(' ') || 'no message'}`));
    });
    c.send({ job, memory_mb });
  });
}

export interface Request extends SolveSpec { items: Item[]; level: number; change?: string | null }
export async function solve(r: Runner, q: Request): Promise<SolveFile> {
  const { setup, dir } = r.loaded;
  const model = q.model ?? setup.model;
  const study = q.study ?? setup.study;
  const job: Job = {
    dir, model, params: { ...setup.params, ...q.params }, set: { ...setup.set, ...q.set }, change: q.change ?? null, level: q.level,
    items: q.items, ...(study ? { study } : {}), ...(setup.hook ? { hook: setup.hook.file } : {}), ...versionOf(setup),
  };
  const read = (f: string): string => sha256(readFileSync(findFile(dir, f)));
  // a hook may act on the name of the change; without a hook it does not matter, so equal solves are shared
  const { dir: _d, change, ...rest } = job;
  const name = sha256(JSON.stringify([rest, typeof model === 'string' ? read(model) : null, setup.hook ? [hookFiles(dir, setup.hook.file).map(read), change] : null])).slice(0, 16);
  const file = join(r.folder, `${name}.json`), label = `${q.change ? `${q.change}: ` : ''}${q.items.map((i) => i.id).join(', ')} level ${q.level}`;
  if (existsSync(file)) { r.log(`${label}: already solved`); return JSON.parse(readFileSync(file, 'utf8')) as SolveFile; }
  let s: Solved;
  try { s = await startSolve(job, r.memory_mb, r.minutes); } catch (e) { throw new Error(`${label}: ${(e as Error).message}`); }
  const out: SolveFile = { ...s, engine: engineVersion(), job: { params: job.params, set: job.set, study: study ?? null, level: q.level, change: job.change } };
  mkdirSync(r.folder, { recursive: true });
  writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
  r.log(`${label}: ${Object.entries(s.values).map(([k, v]) => `${k} = ${v.toPrecision(7)}`).join(', ')}; ${s.unknowns ?? '?'} unknowns, ${s.seconds.toFixed(1)} s, ${s.peak_mb} MB${Object.values(s.modes).some((m) => !m.clear) ? '; MODE CHOICE NOT CLEAR' : ''}`);
  return out;
}

/** `arms`: values of the single solves of a joined target; its `mode` is that of the first arm, or of an arm whose choice is not clear */
export interface TargetValue { value: number; mode?: ModePick; arms?: Record<string, TargetValue> }
export interface Batch { values: Record<string, TargetValue>; solves: SolveFile[] }
/** Name of one point of a swept curve in the result files. */
export const pointId = (id: string, x: number): string => `${id}@${x}`;
/** The arms of a joined target; any other target has one, without a name. */
export const armsOf = (t: Target): Array<[string | null, Arm]> => (t.extract.kind === 'join' ? Object.entries(t.extract.arms) : [[null, {}]]);
/** Joined value from the values of the arms, in the unit of the target. */
export function joinArms(t: Target, arms: Record<string, TargetValue>): TargetValue {
  if (t.extract.kind !== 'join') throw new Error(`${t.id}: not a joined target`);
  const unit = t.extract.unit ?? t.unit;
  let value: number;
  try { value = evalNames(t.extract.expr, Object.fromEntries(Object.entries(arms).map(([n, v]) => [n, [v.value, unit] as const])), t.unit); } catch (e) { throw new Error(`${t.id}: ${(e as Error).message}`); }
  if (!Number.isFinite(value)) throw new Error(`${t.id}: '${t.extract.expr}' is not a number for ${Object.entries(arms).map(([n, v]) => `${n} = ${v.value}`).join(', ')}`);
  const picks = Object.values(arms).flatMap((v) => v.mode ?? []), mode = picks.find((m) => !m.clear) ?? picks[0];
  return { value, ...(mode ? { mode } : {}), arms };
}

/** Solve the listed targets at one level, optionally with a change applied on top. Combinations come last. */
export async function solveTargets(r: Runner, ids: readonly string[], level: number, change?: SolveSpec & { id: string }): Promise<Batch> {
  const all = r.loaded.setup.targets, by = (id: string): Target => all.find((t) => t.id === id)!;
  const direct = new Set<string>(), combos: Target[] = [];
  for (const id of ids) { const t = by(id); if (t.extract.kind === 'combine') { combos.push(t); for (const d of Object.values(t.extract.targets)) direct.add(d); } else direct.add(id); }
  const groups = new Map<string, Request>();
  // every target that shares a solve is read from it, so that later steps find the same finished solve
  for (const t of all.filter((x) => x.extract.kind !== 'combine' && (!change || direct.has(x.id)))) for (const x of t.curve?.values ?? [null]) for (const [arm, own] of armsOf(t)) {
    const params = { ...t.params, ...(x === null ? {} : { [t.curve!.param]: x }), ...change?.params, ...own.params }, set = { ...t.set, ...change?.set, ...own.set }, model = change?.model ?? t.model;
    const key = JSON.stringify([model, t.study, params, set]);
    const g = groups.get(key) ?? { items: [], level, params, set, change: change?.id ?? null, ...(model ? { model } : {}), ...(t.study ? { study: t.study } : {}) };
    const mode = t.mode ?? r.loaded.setup.mode, read = t.extract.kind === 'join' ? t.extract.of : t.extract;
    g.items.push({ id: `${x === null ? t.id : pointId(t.id, x)}${arm === null ? '' : `#${arm}`}`, unit: t.extract.kind === 'join' ? t.extract.unit ?? t.unit : t.unit, extract: read, ...(read.kind === 'mode' && mode ? { mode } : {}) });
    groups.set(key, g);
  }
  const out: Batch = { values: {}, solves: [] };
  for (const g of groups.values()) {
    if (!g.items.some((i) => direct.has(i.id.split(/[@#]/)[0]!))) continue;
    const s = await solve(r, g);
    out.solves.push(s);
    for (const i of g.items) out.values[i.id] = { value: s.values[i.id]!, ...(s.modes[i.id] ? { mode: s.modes[i.id]! } : {}) };
  }
  for (const t of all) if (t.extract.kind === 'join') for (const x of t.curve?.values ?? [null]) {
    const id = x === null ? t.id : pointId(t.id, x), arms: Record<string, TargetValue> = {};
    for (const [n] of armsOf(t)) { const v = out.values[`${id}#${n}`]; if (v) arms[n!] = v; delete out.values[`${id}#${n}`]; }
    if (Object.keys(arms).length === armsOf(t).length) out.values[id] = joinArms(t, arms);   // fewer: only solved because another target shares the solve
  }
  for (const t of combos) out.values[t.id] = { value: await combine(t, all, out.values) };
  return out;
}

/** Value of a target that is computed from other targets. */
export async function combine(t: Target, all: Target[], values: Batch['values']): Promise<number> {
  await loadEngine();   // sets the unit converter
  const { compileExpression } = (await importWorkspace<{ compileExpression: Parameters<typeof combineTarget>[3] }>('@amp/core/expr', REPO_ROOT)).mod!;
  const ref = (x: Target): Reference => ({ id: x.id, metric_id: x.id, quantity: x.id, unit: x.unit, extract: x.extract }) as unknown as Reference;
  const o = combineTarget(ref(t), all.map(ref), Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { levels: [{ value: v.value, h: 1 }] }])), compileExpression);
  if (!('levels' in o)) throw new Error(`${t.id}: ${'pending' in o ? o.pending : 'error' in o ? o.error : o.timeout}`);
  return o.levels[0]!.value as number;
}
