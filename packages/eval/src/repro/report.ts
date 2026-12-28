// SPDX-License-Identifier: GPL-3.0-or-later
// RESULT.md with all tables, and the record `amp-measured/0` through the script that writes it for evaluation cases.

import { basename, join } from 'node:path';
import { buildRecord, limitText, type CliRun, type MeasuredCase, type MeasuredRecord } from '../../scripts/measured-record.ts';
import type { Attempt, KeyOpening } from './attempt.ts';
import type { Row } from './compare.ts';
import type { EngineVersion, SolveFile, TargetValue } from './jobs.ts';
import { showPath, type KeyRef, type Limit, type Loaded } from './setup.ts';

export interface StageFile { finished_at: string; after_key: boolean; engine: EngineVersion; solves: number; solve_seconds: number; peak_mb: number; hook_used: string[]; notes: string[] }
export interface RunFile extends StageFile { level: number; values: Record<string, TargetValue>; residual_max: number | null }
export interface ConvergeFile extends StageFile { limit_pct: number; targets: Array<{ id: string; unit: string; levels: number[]; unknowns: Array<number | null>; values: number[]; last_change_pct: number; last_change?: number; limit_abs?: number | null; order: number | null; /** why there is no order */ order_none?: string; extrapolated: number | null; pass: boolean }> }
export interface VaryFile extends StageFile { level: number; base: Record<string, number>; rows: Array<{ change: string; target: string; unit: string; value: number; change_pct: number; clear: boolean }> }
export interface ComparisonFile { compared_at: string; key: KeyOpening; key_map: Record<string, KeyRef>; rows: Row[] }

/** Facts common to the solving steps. */
export function stageFacts(solves: SolveFile[], engine: EngineVersion, after_key: boolean, now: string): StageFile {
  return { finished_at: now, after_key, engine: solves.at(-1)?.engine ?? engine, solves: solves.length, solve_seconds: +solves.reduce((a, s) => a + s.seconds, 0).toFixed(1), peak_mb: Math.max(0, ...solves.map((s) => s.peak_mb)),
    hook_used: [...new Set(solves.flatMap((s) => s.hook_used))], notes: [...new Set(solves.flatMap((s) => s.notes))] };
}

const command = (l: Loaded, step: string): string => `node packages/eval/src/repro/cli.ts ${showPath(l.file)} ${step}`;
/** The limit as the record writes it; a factor becomes its range around the reference. */
const tolerance = (l: Limit | null, ref: number | null): { rel?: number; abs?: number; rule?: { type: string; range: [number, number] } } =>
  (l?.side !== undefined && ref !== null ? { rule: { type: 'range', range: l.side === 'below' ? [-Number.MAX_VALUE, ref] : [ref, Number.MAX_VALUE] } } : l?.factor !== undefined && ref !== null ? { rule: { type: 'range', range: [ref / l.factor, ref * l.factor].sort((a, b) => a - b) as [number, number] } } : { ...(l?.rel !== undefined ? { rel: l.rel } : {}), ...(l?.abs !== undefined ? { abs: l.abs } : {}) });

/** `0.2 %` could mean of the value or of the unit: an absolute limit on a percentage is written in percentage points. */
const limitOf = (l: Limit, unit: string): string => (l.side ? `not ${l.side === 'below' ? 'above' : 'below'} the reference${l.rel !== undefined || l.abs !== undefined ? ` by more than ${limitOf({ ...(l.rel !== undefined ? { rel: l.rel } : {}), ...(l.abs !== undefined ? { abs: l.abs } : {}) }, unit)}` : ''}` : l.factor ? `factor ${l.factor}` : l.abs !== undefined && unit === '%' ? [...(l.rel !== undefined ? [limitText({ rel: l.rel }, unit)] : []), `${l.abs} percentage points`].join(' or ') : limitText(l, unit));

export function toRecord(l: Loaded, run: RunFile, rows: Row[], harness: string): MeasuredRecord {
  const s = l.setup, id = s.case ?? s.id, kept = rows.filter((r) => r.reference !== null);
  const c: MeasuredCase = {
    id, title: s.title, source: { citation: s.citation, doi: s.doi ?? null }, spec: null,
    references: kept.map((r) => ({
      id: r.id, quantity: r.label, value: r.reference, unit: r.unit, gate: r.gated, tolerance: tolerance(r.limit, r.reference), ...(r.note ? { note: r.note } : {}),
      form: r.reference_kind === 'measured' ? 'paper_measured' : r.reference_kind === 'simulated_by_authors' ? 'paper_sim' : 'closed_form',
      spec: { sim: r.model ?? `${s.id}.yaml`, params: r.params, ...(r.study ? { study: r.study } : {}) },
    })),
    'x-measured': { simple_formula: s.simple_formula ?? null, known_issue: null, unc: Object.fromEntries(kept.filter((r) => r.uncertainty !== null).map((r) => [r.id, r.uncertainty!])) },
  };
  const status = rows.some((r) => r.status === 'fail') ? 'fail' : 'pass';
  const cli: CliRun = { meta: { started_at: run.finished_at, harness }, results: [{ case: id, status, targets: kept.map((r) => ({ target: r.id, status: r.status, value: r.simulated })) }] };
  const rec = buildRecord(c, cli);
  for (const t of rec.targets) { const r = kept.find((x) => x.id === t.id); if (r?.limit && (r.limit.side !== undefined || (r.unit === '%' && r.limit.abs !== undefined))) t.limit = limitOf(r.limit, r.unit); }
  rec.run.command = command(l, 'run');
  return rec;
}

const f = (x: number | null, n = 5): string => (x === null || !Number.isFinite(x) ? '' : String(Number(x.toPrecision(n))));
const pc = (x: number | null, n = 2): string => (x === null || !Number.isFinite(x) ? '' : `${x >= 0 ? '+' : ''}${Math.abs(x) >= 0.005 || x === 0 ? x.toFixed(n) : x.toExponential(1)}`);
const table = (head: string[], rows: string[][]): string => [`| ${head.join(' | ')} |`, `|${head.map(() => '---|').join('')}`, ...rows.map((r) => `| ${r.map((c) => c.replaceAll('|', '/')).join(' | ')} |`)].join('\n');

export function toMarkdown(l: Loaded, a: Attempt, d: { run: RunFile; converge: ConvergeFile | null; vary: VaryFile | null; comparison: ComparisonFile }): string {
  const { run, converge, vary, comparison } = d, s = l.setup, rows = comparison.rows, gated = rows.filter((r) => r.gated);
  const pass = gated.filter((r) => r.status === 'pass').length, simple = gated.filter((r) => r.simple_pass !== null), fz = a.freeze;
  const lastChange = (t: ConvergeFile['targets'][number]): string => (t.limit_abs ? `${f(t.last_change ?? null, 2)} ${t.unit}` : `${pc(t.last_change_pct, 4)} %`);
  const accepted = (t: ConvergeFile['targets'][number]): string => (t.limit_abs ? `${t.limit_abs} ${t.unit}` : `${converge!.limit_pct} %`);
  const kind = { measured: 'measured', simulated_by_authors: "paper's simulation", computed: 'derived' };
  const stages: Array<[string, StageFile | null]> = [['run', run], ['converge', converge], ['vary', vary]];
  const flags = [
    ...(fz.key_opened_before ? [`Not blind: the key was first opened ${fz.key_opened_before}, before this attempt was frozen.`] : []),
    ...(a.n > 1 ? [`This is attempt ${a.n}. Reason given: ${fz.reason}. The earlier attempts are kept beside it.`] : []),
    ...(Object.keys(comparison.key_map).length ? [`Places in the key given after the freeze (values unchanged): ${Object.keys(comparison.key_map).join(', ')}.`] : []),
    ...stages.flatMap(([n, x]) => (x === null ? [`Step '${n}' was not run.`] : x.after_key ? [`Step '${n}' was run after the key was opened.`] : [])),
    ...(new Set([fz.engine.source, ...stages.flatMap(([, x]) => (x ? [x.engine.source] : []))]).size > 1 ? ['The engine source changed between freeze and the last solve.'] : []),
    ...Object.entries(run.values).filter(([, v]) => v.mode && !v.mode.clear).map(([k, v]) => `Mode choice not clear for ${k}: score ${f(v.mode!.score, 3)}, next ${f(v.mode!.next?.score ?? null, 3)}.`),
    ...(converge?.targets.filter((t) => !t.pass).map((t) => `Mesh: ${t.id} still changes by ${lastChange(t)} in the last refinement (accepted: ${accepted(t)}).`) ?? []),
    ...(simple.length && simple.every((r) => r.simple_pass) ? ['The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.'] : []),
    ...rows.filter((r) => r.status === 'pending').map((r) => `${r.label}: ${r.note ?? 'no value'}`),
  ];
  const unc = [...new Map(rows.filter((r) => r.reference_uncertainty).map((r) => [r.reference_uncertainty!, r.label.replace(/, \w+ = [^,]*$/, '')]))].map(([u, t]) => `${t}: ${u}`);
  const hooks = [...new Set(stages.flatMap(([, x]) => x?.hook_used ?? []))];
  const modes = Object.entries(run.values).filter(([, v]) => v.mode);
  return `# ${s.title}

${s.citation}${s.doi ? `, doi ${s.doi}` : ''}

**${pass} of ${gated.length} graded targets are within the limit.**${simple.length ? ` The simple formula is within it for ${simple.filter((r) => r.simple_pass).length} of ${simple.length}.` : ''} Frozen ${fz.frozen_at}; key opened ${comparison.key.opened_at}.

TODO: one or two sentences on what this shows, and what it does not.

## Measured against simulated
${table(['Target', 'Unit', 'Reference', 'Kind', 'Simulated', 'Error, %', 'Limit', 'Result', 'Simple formula', 'Its error, %'], rows.map((r) => [r.label, r.unit, f(r.reference), r.reference === null ? '' : kind[r.reference_kind], f(r.simulated) + (r.interpolated ? ' (interpolated)' : ''), pc(r.error_pct), r.limit ? limitOf(r.limit, r.unit) : '', r.status === 'fail' ? 'miss' : r.status === 'info' ? 'reported' : r.status === 'pending' ? 'not compared' : 'pass', f(r.simple), pc(r.simple_error_pct)]))}
${s.simple_formula ? `\nSimple formula: ${s.simple_formula}\n` : ''}
${unc.length ? `\nUncertainty of the reference: ${unc.join('; ')}.\n` : ''}
## Known answers
${fz.known.length ? table(['Test', 'Unit', 'Exact', 'Simulated', 'Error, %', 'Limit'], fz.known.map((k) => [k.id, k.unit, f(k.exact, 7), f(k.simulated, 7), pc(k.error_pct, 4), limitText(k.limit, k.unit)])) : `None: ${fz.no_known_reason}`}

## Mesh
${converge ? table(['Target', 'Unit', `Values at element size ${converge.targets[0]?.levels.join(', ') ?? ''}`, 'Last change', 'Accepted', 'Order', 'Extrapolated'], converge.targets.map((t) => [t.id, t.unit, t.values.map((v) => f(v, 7)).join(', '), lastChange(t), accepted(t), t.order === null && t.order_none ? `none: ${t.order_none}` : f(t.order, 2), f(t.extrapolated, 7)])) : 'Not run.'}

## What the result depends on
${vary ? table(['Change', ...Object.keys(vary.base).map((t) => `${t}, %`)], [...new Set(vary.rows.map((r) => r.change))].map((c) => [c, ...Object.keys(vary.base).map((t) => { const r = vary.rows.find((x) => x.change === c && x.target === t); return r ? pc(r.change_pct) + (r.clear ? '' : ' (mode choice not clear)') : ''; })])) : 'Not run.'}
${modes.length ? `\n## Mode choice\nRule: \`${JSON.stringify(s.mode?.rule ?? 'per target, see the setup')}\`. ${s.mode?.rule.kind === 'value' ? '' : `Best score ${f(Math.min(...modes.map(([, v]) => v.mode!.score)), 3)} to ${f(Math.max(...modes.map(([, v]) => v.mode!.score)), 3)}; `}${modes.filter(([, v]) => v.mode!.clear).length} of ${modes.length} choices are clear.\n` : ''}
## Assumed
${s.assumptions?.map((x) => `- ${x}`).join('\n') ?? 'TODO: none is listed in the setup.'}

## To note
${flags.map((x) => `- ${x}`).join('\n') || '- Nothing was flagged.'}
- TODO: misses and their likely cause; anything not attempted.

## Gaps
${s.hook ? `- Paper-specific code \`${s.hook.file}\` (${hooks.join(', ') || 'not called in these steps'}): ${s.hook.gap}` : '- No paper-specific code.'}
- TODO: add each gap to ENGINE-FEEDBACK.md.
${[...new Set(stages.flatMap(([, x]) => x?.notes ?? []))].map((n) => `- Engine note: ${n}`).join('\n')}

## Run
${table(['Step', 'Solves', 'Solve time, s', 'Peak memory, MB', 'Finished'], stages.flatMap(([n, x]) => (x ? [[n, String(x.solves), String(x.solve_seconds), String(x.peak_mb), x.finished_at]] : [])))}

Engine @amp/physics ${run.engine.physics}, commit ${run.engine.commit}, source ${run.engine.source}, Node ${run.engine.node}. Repeat: \`${command(l, 'run')}\` with the inputs in \`${basename(a.folder)}/inputs\`.
`;
}
export const resultPath = (a: Attempt): string => join(a.folder, 'RESULT.md');
