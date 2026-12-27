// SPDX-License-Identifier: GPL-3.0-or-later
// One solve in its own process, started by jobs.ts. A watcher thread stops the process above the memory limit (the
// solver blocks the main thread, so a timer there would never fire).

import { setPriority } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import type { Mesh, Solution, Spec } from '@amp/spec/types';
import type { Reference } from '../loader.ts';
import { REPO_ROOT } from '../node-io.ts';
import { callPrepare, extractFromSolution, setExpressionCompiler } from '../registry.ts';
import { importWorkspace } from '../workspace.ts';
import { buildModel, evalNumber, loadEngine, loadHook, numericPoints, scopeOf, toUnit, type BuildArgs, type HookContext, type Scope } from './model.ts';
import type { Extraction, ModeChoice } from './setup.ts';

export interface Item { id: string; unit: string; extract: Extraction; mode?: ModeChoice }
export interface Job extends BuildArgs { change: string | null; level: number; items: Item[]; hook?: string }
export interface ModePick { value: number; unit: string; numbers: number[]; score: number; next: { value: number; score: number } | null; clear: boolean }
export interface Solved {
  values: Record<string, number>; modes: Record<string, ModePick>;
  unknowns: number | null; residual: number | null; seconds: number; peak_mb: number; notes: string[]; hook_used: string[]; started: string;
}

type Ranking = { best: { steps: number[]; value: number; score: number }; groups: Array<{ value: number; score: number }>; clear: boolean; split: Array<{ steps: number[]; value: number }> };
type RankModes = (sol: Solution, rule: unknown, o: Record<string, unknown>) => Ranking;

const WATCH = `const {workerData:w}=require('node:worker_threads'),fs=require('node:fs');
setInterval(()=>{const m=process.memoryUsage.rss()/1048576;if(m>w){fs.writeSync(2,'MEMORY '+Math.round(m)+'\\n');process.kill(process.pid,'SIGKILL')}},100)`;

/** Mass density per mesh domain from the solved materials, for rules that weigh by mass. Undefined when not all have one. */
async function densities(spec: Spec, mesh: Mesh, materials: Record<string, Record<string, number>>): Promise<Record<string, number> | undefined> {
  const { selectEntities } = (await import(pathToFileURL(join(REPO_ROOT, 'packages/physics/src/common/mesh.ts')).href)) as { selectEntities(t: unknown, k: 'domains', ids: readonly string[]): number[] };
  const out: Record<string, number> = {};
  for (const m of (spec as { materials?: Array<{ id: string; select: string[] }> }).materials ?? []) {
    const rho = materials[m.id]?.rho;
    if (rho === undefined) continue;
    let doms: number[] = [];
    try { doms = selectEntities(mesh.entities, 'domains', m.select); } catch { /* a domain that is not meshed */ }
    for (const d of doms) out[mesh.entities.domains[d]!.id] = rho;
  }
  return mesh.entities.domains.every((d) => out[d.id] !== undefined) ? out : undefined;
}

async function chooseMode(sol: Solution, mesh: Mesh, spec: Spec, materials: Record<string, Record<string, number>>, c: ModeChoice, scope: Scope, say: (s: string) => void): Promise<ModePick> {
  const post = await importWorkspace<{ rankModes: RankModes }>('@amp/post', REPO_ROOT);
  if (!post.mod?.rankModes) throw new Error(`rankModes is not available: ${post.reason}`);
  const n = (v: string | number): number => evalNumber(v, scope, null);
  const byMass = c.rule.kind === 'pattern' || c.rule.kind === 'swept-volume';
  const rho = c.density ?? (byMass ? await densities(spec, mesh, materials) : undefined);
  const range = c.range && { ...(c.range.min !== undefined ? { min: n(c.range.min) } : {}), ...(c.range.max !== undefined ? { max: n(c.range.max) } : {}) };
  const r = post.mod.rankModes(sol, c.rule.kind === 'value' && c.rule.target !== undefined ? { ...c.rule, target: n(c.rule.target) } : c.rule, {
    mesh, params: scope, ...(c.where ? { where: c.where } : {}), ...(range ? { range } : {}), ...(rho ? { density: rho } : {}),
    ...(c.field ? { field: c.field } : {}), ...(c.degenerate !== undefined ? { degenerate: c.degenerate } : {}), ...(c.near !== undefined ? { near: c.near } : {}),
  });
  if (r.split.length) say(`mode ${r.best.steps.join('/')} shares the wanted shape with mode ${r.split.flatMap((g) => g.steps).join(', ')} close to it: probably one degenerate pair split by the mesh. Set 'degenerate' above their distance to score them together`);
  const next = r.groups[1];
  return { value: r.best.value, unit: sol.steps!.unit, numbers: r.best.steps, score: r.best.score, next: next ? { value: next.value, score: next.score } : null, clear: r.clear };
}

const LINE = 600;
/** Distance in m from `from` to the highest (lowest) of 601 points on a straight line, refined with a parabola through its
 * neighbours. `end`: it is the first or the last point, so the true peak may lie outside. */
export function peak(values: ArrayLike<number>, length: number, op: 'max' | 'min' = 'max'): { at: number; end: boolean } {
  const n = values.length - 1, s = op === 'min' ? -1 : 1, v = (i: number): number => s * values[i]!;
  let m = 0;
  for (let i = 0; i <= n; i++) { if (!Number.isFinite(values[i]!)) throw new Error('part of the line lies outside the model'); if (v(i) > v(m)) m = i; }
  if (m === 0 || m === n) return { at: (m * length) / n, end: true };
  const a = v(m - 1), b = v(m), c = v(m + 1), d = a - 2 * b + c;
  return { at: ((m + (d < 0 ? (0.5 * (a - c)) / d : 0)) * length) / n, end: false };
}

export async function solveJob(job: Job): Promise<Solved> {
  const t0 = performance.now(), started = new Date().toISOString();
  const engine = await loadEngine(), hook = await loadHook(job.dir, job.hook);
  if (job.items.some((i) => i.extract.kind === 'expr')) setExpressionCompiler((await importWorkspace<{ compileExpression: Parameters<typeof setExpressionCompiler>[0] }>('@amp/core/expr', REPO_ROOT)).mod?.compileExpression ?? null);
  const hc: HookContext = { ids: job.items.map((i) => i.id), params: job.params ?? {}, change: job.change, level: job.level };
  const { spec, study, physicsId, hookSlices, params } = buildModel(engine, job, hook, hc);
  const ctx = await callPrepare(engine.registry.prepare!, { case: undefined as never, spec, physicsId, studyId: study, level: 0, hFactor: job.level, dtFactor: 1, signal: new AbortController().signal,
    ...(job.version ? {} : { pockelsOutsideRange: 'note' }),   // setups of version 0 were solved before the engine checked this
    ...(hookSlices ? { scaleSlices: false } : {}) });   // the paper's hook already set the slices for this level: do not scale them twice
  const extra: string[] = [];
  // the memory estimate goes out before the solve, so that a stopped run can name it
  if (process.send) (ctx as { progress?: unknown }).progress = (stage: string, _f: number, text?: string) => { if (stage === 'memory' && text) process.send!({ estimate: text }); };
  const sol = await engine.registry.runStudy!(ctx) as Solution & { notes?: string[] };
  const scope = scopeOf(spec), values: Record<string, number> = {}, modes: Record<string, ModePick> = {}, hook_used = hook?.edit ? ['edit'] : [];
  for (const it of job.items) {
    let v: number;
    const x = it.extract;
    if (x.kind === 'hook') {
      if (!hook?.extract) throw new Error(`'${it.id}': the hook module exports no function 'extract'`);
      v = await hook.extract(sol, { ...hc, params, id: it.id, unit: it.unit, mesh: ctx.mesh, materials: ctx.materials });
      hook_used.push(`extract ${it.id}`);
    } else if (x.kind === 'position') {
      const sample = engine.registry.sample as ((s: Solution, f: string, p: number[][], o: { mesh: Mesh; component?: number | 'norm' }) => ArrayLike<number>) | undefined;
      if (!sample) throw new Error(`'${it.id}': the engine cannot read a field along a line`);
      const [a, b] = [x.from, x.to].map((q) => q.map((c) => evalNumber(c, scope, 'm'))) as [number[], number[]];
      try {
        const r = peak(sample(sol, x.field, Array.from({ length: LINE + 1 }, (_, i) => a.map((c, k) => c + ((b[k]! - c) * i) / LINE)), { mesh: ctx.mesh, ...(x.component !== undefined ? { component: x.component } : {}) }), Math.hypot(...a.map((c, k) => b[k]! - c)), x.op);
        if (r.end) extra.push(`${it.id}: the ${x.op ?? 'max'}imum is at an end of the line`);
        v = toUnit(r.at, 'm', it.unit);
      } catch (e) { throw new Error(`'${it.id}': ${(e as Error).message}`); }
    } else if (x.kind === 'mode') {
      const m = modes[it.id] = await chooseMode(sol, ctx.mesh, spec, ctx.materials, it.mode!, scope, (s) => extra.push(`${it.id}: ${s}`));
      if (x.name === undefined) v = toUnit(m.value, m.unit, it.unit);
      else {
        const s = m.numbers.map((k) => sol.scalars[`${x.name}_${k}`] ?? sol.scalars[`${physicsId}.${x.name}_${k}`]);
        if (s.some((q) => !q)) throw new Error(`'${it.id}': the solution has no '${x.name}_${m.numbers.join('/')}' (it has: ${Object.keys(sol.scalars).slice(0, 20).join(', ')})`);
        v = toUnit(s.reduce((a, q) => a + q!.value, 0) / s.length, s[0]!.unit, it.unit);
      }
    } else {
      const r = extractFromSolution(sol, { quantity: it.id, metric_id: it.id, unit: it.unit, extract: numericPoints(x, scope) } as unknown as Reference, { mesh: ctx.mesh, ...(engine.registry.sample ? { sample: engine.registry.sample } : {}) });
      if (!('value' in r)) throw new Error(`'${it.id}': ${'pending' in r ? r.pending : r.error}`);
      if (typeof r.value !== 'number') throw new Error(`'${it.id}': the result is a list, not one number`);
      v = r.value;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`'${it.id}': the result is not a number`);
    values[it.id] = v;
  }
  const st = sol.stats as { dof?: number; residual?: number };
  return { values, modes, unknowns: st.dof ?? null, residual: st.residual ?? null, seconds: (performance.now() - t0) / 1000, peak_mb: Math.round(process.resourceUsage().maxRSS / 1024),
    notes: [...new Set([...((ctx as { notes?: string[] }).notes ?? []), ...(sol.notes ?? []), ...extra])], hook_used, started };
}

if (process.send && process.env.AMP_REPRO_SOLVE) {
  try { setPriority(10); } catch { /* not allowed here */ }
  process.once('message', (m: { job: Job; memory_mb: number }) => {
    new Worker(WATCH, { eval: true, workerData: m.memory_mb });
    solveJob(m.job).then((r) => ({ ok: true, r }), (e: Error) => ({ ok: false, error: e.message })).then((r) => process.send!(r, () => process.exit(0)));
  });
}
