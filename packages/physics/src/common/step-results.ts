// SPDX-License-Identifier: GPL-3.0-or-later
// What a study with steps tells while it runs (DevLog-092 s.12): the single values of each finished step, for plots that
// grow with the run, and what a direct solve leaves of the load. Fields are not sent. No result depends on it.
import type { RunContext, Solution, StepResult } from '@amp/spec/types';
import { recorder } from './convergence.ts';

export type Steps = Pick<StepResult, 'kind' | 'unit'> & { name?: string; values: ArrayLike<number> };
export const freqSteps = (values: readonly number[]): { kind: 'freq'; unit: string; values: Float64Array } => ({ kind: 'freq', unit: 'Hz', values: Float64Array.from(values) });

/** Step `k` of the study is solved: its values are those of `scalars` named `<name>_<k>`. Nothing for a single step. */
export function tellStep(progress: RunContext['progress'] | undefined, steps: Steps, k: number, scalars: Solution['scalars']): void {
  const n = steps.values.length;
  if (!progress || n < 2) return;
  const end = `_${k}`, own: Solution['scalars'] = {};
  for (const [name, v] of Object.entries(scalars)) if (name.endsWith(end)) own[name] = v;
  progress('step', (k + 1) / n, undefined, { step: { kind: steps.kind, unit: steps.unit, ...(steps.name !== undefined ? { name: steps.name } : {}), values: Array.from(steps.values), k, scalars: own } });
}

/** The direct solve of step `k` is done: the residual that is left, relative to the load, and the limit it is held to. */
export function tellDirect(steps: Steps, k: number, residual: number, limit?: number): void {
  const rec = recorder();
  if (!rec || !Number.isFinite(residual)) return;
  let from = Infinity, to = -Infinity;
  for (let i = 0; i < steps.values.length; i++) { from = Math.min(from, steps.values[i]!); to = Math.max(to, steps.values[i]!); }
  const t = rec.track({ kind: 'direct', name: 'Direct solve', quantity: 'relative residual after the direct solve', unit: '1', along: { name: steps.name ?? 'frequency', unit: steps.unit, from, to } });
  if (t.curve.solves.at(-1)?.ok !== null) t.begin(limit, '');
  // a load that is met exactly has no place on a logarithmic axis: half the spacing of numbers at 1 stands for it
  t.push(Math.max(residual, Number.EPSILON / 2), steps.values[k]!);
}
/** All direct solves of the study are done, each within its limit. */
export const endDirect = (): void => { recorder()?.tracks.find((t) => t.curve.kind === 'direct')?.end(true); };
