// SPDX-License-Identifier: GPL-3.0-or-later
// Runner: loaded cases + a source -> case and target results; exit code policy.

import { FRESH } from '@amp/spec/fresh';
import type { LoadedCase, LoadIssue } from './loader.ts';
import { getPath, referenceValue, targetId } from './loader.ts';
import { evaluateTarget, pendingTarget, type TargetObservation, type TargetResult } from './evaluate.ts';
import { timeToAccuracy, type TimeToAccuracy } from './speed.ts';
import type { ObserveOptions, Source, SpeedRecord } from './source.ts';
import type { evaluateExactField } from './adapters/fields.ts';

export type CaseStatus = 'pass' | 'fail' | 'pending' | 'error' | 'timeout';

export interface CaseResult {
  case: string;
  file: string;
  class: string | null;
  physics: string[];
  status: CaseStatus;
  reason?: string;
  source: string;
  targets: TargetResult[];
  run: Record<string, unknown> | null;
  issues: LoadIssue[];
  speed?: SpeedRecord & { time_to_accuracy_cold?: Record<string, TimeToAccuracy>; time_to_accuracy_warm?: Record<string, TimeToAccuracy> };
  levelRuns?: Array<{ level: number; timing?: 'cold'; dof: number; meshHash: string; wall_ms: number; prepare_ms?: number; run_ms?: number; spec?: string; informative?: boolean }>;
  gate_wall_cold_ms?: number;
  informative_wall_cold_ms?: number;
  /** largest resident memory of the process while this case ran, MB (all threads, the runtime itself included) */
  peak_mb?: number;
}

export interface RunOptions extends ObserveOptions {
  dryRun?: boolean; exactField?: typeof evaluateExactField;
  /** case ids reported pending without running (--skip: e.g. over the run's memory budget); recorded in the reason */
  skip?: string[];
}

export function caseStatus(targets: TargetResult[], loaderErrors: number): CaseStatus {
  if (targets.some((t) => t.status === 'timeout')) return 'timeout';
  if (loaderErrors > 0 || targets.some((t) => t.status === 'error')) return 'error';
  const gated = targets.filter((t) => t.gated);
  if (gated.some((t) => t.status === 'fail')) return 'fail';
  if (gated.length && gated.every((t) => t.status === 'pass')) return 'pass';
  return 'pending';
}

function samplesFor(lc: LoadedCase, key: string | undefined): number[] | undefined {
  if (!key) return undefined;
  const s = getPath(lc.expected, key) as { values?: unknown } | undefined;
  // flat, or one array per component (concatenated component-major)
  return Array.isArray(s?.values) ? (s!.values as Array<number | number[]>).flat() : undefined;
}

export async function runCase(lc: LoadedCase, source: Source, opts: RunOptions = {}): Promise<CaseResult> {
  const errors = lc.issues.filter((i) => i.severity === 'error');
  const c = lc.data;
  const base: CaseResult = {
    case: typeof c?.id === 'string' ? c.id : lc.file, file: lc.file, class: typeof c?.class === 'string' ? c.class : null,
    physics: Array.isArray(c?.physics) ? c!.physics : [], status: 'pending', source: source.name, targets: [], run: null, issues: lc.issues,
  };
  if (!c || errors.length) return { ...base, status: 'error', reason: `${errors.length} loader error(s)` };
  const refs = c.references;
  if (c.status === 'untestable') {
    return { ...base, status: 'pending', reason: `untestable: ${c.untestable_reason}`, targets: refs.map((r) => pendingTarget(r, referenceValue(r, lc.expected), `untestable: ${c.untestable_reason}`)) };
  }
  if (opts.skip?.includes(c.id)) {
    const why = 'skipped by --skip (not run in this invocation)';
    return { ...base, status: 'pending', reason: why, targets: refs.map((r) => pendingTarget(r, referenceValue(r, lc.expected), why)) };
  }
  if (opts.dryRun) {
    const p = await source.plan(lc);
    const st = p.error ? 'error' : 'pending';
    return { ...base, status: st, reason: `dry run: ${p.reason}`, targets: refs.map((r) => pendingTarget(r, referenceValue(r, lc.expected), `dry run: ${p.reason}`, st)) };
  }
  let obs;
  try { obs = await source.observe(lc, opts); } catch (e) { obs = { kind: 'error' as const, reason: `source threw: ${(e as Error).message}` }; }
  if (obs.kind !== 'observed') {
    const st = obs.kind === 'error' ? 'error' : obs.kind === 'timeout' ? 'timeout' : 'pending';
    return { ...base, status: st, reason: obs.reason, targets: refs.map((r) => pendingTarget(r, referenceValue(r, lc.expected), obs.reason, st)) };
  }
  const conv = c.convergence ?? undefined;
  const targets: TargetResult[] = [];
  for (const r of refs) targets.push(await (async (): Promise<TargetResult> => {
    const ref = referenceValue(r, lc.expected);
    const o = obs.targets[targetId(r)];
    if (!o) return pendingTarget(r, ref, `${source.name} returned nothing for this target`);
    if ('pending' in o) return pendingTarget(r, ref, o.pending);
    if ('error' in o) return pendingTarget(r, ref, o.error, 'error');
    if ('timeout' in o) return pendingTarget(r, ref, o.timeout, 'timeout');
    let rs = samplesFor(lc, r.extract?.samples_key);
    if (!rs && r.extract?.kind === 'field' && r.extract.evaluator && r.extract.points) {
      try {
        const exact = opts.exactField ?? (await import('./adapters/fields.ts')).evaluateExactField; // Node only, loaded lazily
        // tensor / vector targets: one evaluator field per engine component, concatenated in the same order
        const ex = r.extract;
        const n = ex.fields?.length ?? ex.components?.length ?? 1;
        const names = ex.evaluator_fields ?? ex.fields ?? (n > 1 ? null : [(ex.field ?? ex.name)!]);
        if (!names) return pendingTarget(r, ref, 'vector field target needs evaluator_fields (one per component)', 'error');
        rs = [];
        for (const name of names) {
          const ef = await exact(ex.evaluator!, ex.evaluator_case ?? c.id, name, ex.points!, { ...(ex.params ? { params: ex.params } : {}) });
          if (ef.unit !== undefined && !['', '1', '-', 'dimensionless'].includes(r.unit.trim()) && ef.unit !== r.unit) return pendingTarget(r, ref, `evaluator unit '${ef.unit}' (${name}) vs reference unit '${r.unit}'`, 'error');
          // complex fields: re and im concatenated, so the L2 norm is the complex L2 norm
          rs.push(...(Array.isArray(ef.values) ? ef.values : [...ef.values.re, ...ef.values.im]));
        }
      } catch (e) { return pendingTarget(r, ref, `exact-field evaluator: ${(e as Error).message}`, 'error'); }
    }
    return evaluateTarget(r, ref, o as TargetObservation, {
      ...(obs.dim !== undefined ? { dim: obs.dim } : {}),
      ...(rs ? { refSamples: rs } : {}),
      ...((r.expected_order ?? conv?.expected_order) !== undefined ? { expectedOrder: (r.expected_order ?? conv?.expected_order)! } : {}),
      ...(conv?.safety_factor !== undefined ? { safetyFactor: conv.safety_factor } : {}),
      ...(conv?.order_band !== undefined ? { orderBand: conv.order_band } : {}),
      ...(conv?.order_check !== undefined ? { orderCheck: conv.order_check } : {}),
    });
  })());
  const res: CaseResult = { ...base, targets, run: obs.run as Record<string, unknown>, status: caseStatus(targets, 0) };
  if (obs.levelRuns) res.levelRuns = obs.levelRuns;
  if (obs.caseWallColdMs !== undefined) res.gate_wall_cold_ms = obs.caseWallColdMs;
  if (obs.informativeWallColdMs !== undefined) res.informative_wall_cold_ms = obs.informativeWallColdMs;
  if (obs.speed) {
    // M2 audit S2: cold (first call per level, meshing included) and warm (median of 5 repeats, mesh chain possibly
    // cached) are kept apart; the budget is judged on cold end-to-end time, warm is informative
    const warm = obs.speed.levels.map((l) => l.median_ms);
    const tolTime = (med: Array<number | undefined>) => {
      let tt: number | null = 0;
      const per: Record<string, TimeToAccuracy> = {};
      for (const t of targets) {
        if (!t.levels || t.limit === undefined || t.levels.some((l) => l.err === undefined)) continue;
        const x = timeToAccuracy(t.levels.map((l, i) => ({ level: i, dof: l.dof ?? NaN, wall_ms: med[i] ?? NaN, error: l.err! })), t.limit);
        per[t.target] = x;
        if (!t.gated) continue;
        const v = !x.reached ? null : t.tol.after === 'richardson' ? med.reduce<number>((a, b) => a + (b ?? NaN), 0) : x.t_cum_ms;
        tt = tt === null || v === null ? null : Math.max(tt, v);
      }
      return { ...FRESH, tt, per };
    };
    const gatedRuns = (obs.levelRuns ?? []).filter((l) => !l.informative);
    const cold = gatedRuns.filter((l) => !l.spec || l.spec === gatedRuns[0]?.spec).map((l) => l.wall_ms);
    const c0 = tolTime(cold), w0 = tolTime(warm);
    const native = c.speed?.budget_s?.native ?? undefined;
    const allPass = targets.filter((t) => t.gated).every((t) => t.status === 'pass');
    res.speed = {
      ...obs.speed, time_to_accuracy_cold: c0.per, time_to_accuracy_warm: w0.per,
      t_tol_cold_ms: allPass ? c0.tt : null, t_tol_warm_ms: allPass ? w0.tt : null,
      ...(obs.caseWallColdMs !== undefined ? { case_wall_cold_ms: obs.caseWallColdMs } : {}),
      ...(native !== undefined && native !== null ? { budget_s: native } : {}),
      meets_budget: native === undefined || native === null || !allPass || c0.tt === null ? null : c0.tt / 1000 <= native,
      ...(native === undefined || native === null ? { budget_note: 'pending: no budget_s.native (the browser budget is judged by the browser runner)' } : !allPass ? { budget_note: 'pending: a gated target does not pass' } : { budget_note: 'judged on cold end-to-end time' }),
    };
  }
  if (res.status !== 'pass') {
    const bad = targets.filter((t) => t.status === 'fail' || t.status === 'error' || t.status === 'pending');
    if (bad.length) res.reason = bad.map((t) => `${t.target}: ${t.status}${t.reason ? ` (${t.reason})` : ''}`).join('; ');
  }
  return res;
}

/** Peak memory of this process from now on. The operating system keeps one peak for the whole process, so it is exact when
 *  it rises meanwhile; else (a later, smaller case) the largest of samples 50 ms apart. Null in a browser. */
export function watchMemory(): { stop: () => number | null } {
  if (typeof process === 'undefined' || !process.resourceUsage) return { stop: () => null };
  const total = (): number => process.resourceUsage().maxRSS / 1024, before = total();
  let seen = process.memoryUsage.rss() / 2 ** 20;
  const t = setInterval(() => { seen = Math.max(seen, process.memoryUsage.rss() / 2 ** 20); }, 50);
  t.unref();
  return { stop: () => { clearInterval(t); const after = total(); return Math.round(after > before ? after : Math.max(seen, process.memoryUsage.rss() / 2 ** 20)); } };
}

export async function runCases(cases: LoadedCase[], source: Source, opts: RunOptions = {}): Promise<CaseResult[]> {
  const out: CaseResult[] = [];
  for (const lc of cases) {
    const m = watchMemory(), r = await runCase(lc, source, opts), peak = m.stop();
    out.push(r.run && peak !== null ? { ...r, peak_mb: peak } : r);
  }
  return out;
}

/** 0 = pass (pending allowed unless strict), 1 = error / timeout (or a gated pending target with strict), 2 = a
 * gated target missed. Errors take precedence. */
export function exitCode(results: CaseResult[], opts: { strict?: boolean } = {}): 0 | 1 | 2 {
  if (results.some((r) => r.status === 'error' || r.status === 'timeout')) return 1;
  if (opts.strict && results.some((r) => r.targets.some((t) => t.gated && t.status === 'pending'))) return 1;
  if (results.some((r) => r.status === 'fail')) return 2;
  return 0;
}
