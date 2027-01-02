// SPDX-License-Identifier: GPL-3.0-or-later
// Solves a study of a file of the fixed set (packages/spec/test/old-files/) and reads the evaluations that the file
// itself asks for, as the workbench does; the file is brought to the newest format first. Used by old-files-solve.test.ts and old-files-store.ts.
import { readFileSync } from 'node:fs';
import { convertData, NEWEST, parseYaml, resolveParams } from '@amp/spec';
import type { Mesh, Solution } from '@amp/spec/types';
import { prepareRun, runStudy } from '@amp/physics';
import { evalDataset, evalItemValue, evalNodal, type AdapterRun } from '../src/lib/results/adapter.ts';

export const SET = new URL('../../../packages/spec/test/old-files/', import.meta.url), AT = new URL('numbers.json', SET);
/** value and unit, or the reason why there is none */
export type Value = [number, string] | string;
export interface Solve { file: string; study: string; /** elements this many times as large as in the file (absent: 1): keeps large models cheap */ hFactor?: number; seconds: number; values: Record<string, Value>; /** values that no relative limit fits: how far they may move, in their unit, and why */ apart?: Record<string, { within: number; why: string }> }
export interface Numbers { about: string; made: { version: string; commit: string; node: string; date: string; computer: string }; limit: number; limit_why: string; zero: number; zero_why: string; /** on a computer of another kind than `made.computer` */ elsewhere: { limit: number; zero: number; why: string }; changes: Array<{ date: string; file: string; why: string }>; not_solved: string; solves: Solve[] }
export const NUMBERS = JSON.parse(readFileSync(AT, 'utf8')) as Numbers;

interface Data { params?: unknown; studies: Array<{ id: string; physics: string[] }>; results?: { datasets?: Array<{ id: string; type: string; data?: string }>; evaluations?: Array<{ data: string; items?: Array<{ id: string; data?: string }> }>; plots?: Array<{ id: string; data?: string; items?: Array<{ id: string; type: string; data?: string; expr?: unknown }> }> } }
export async function solveOld({ file, study, hFactor }: Pick<Solve, 'file' | 'study' | 'hFactor'>): Promise<{ /** the evaluations of the file, or the first numbers of the solver where the file has none for this study */ values: Record<string, Value>; /** plot entries whose formula gives nothing */ empty: string[] }> {
  const spec = convertData(parseYaml(readFileSync(new URL(file, SET), 'utf8')).data, NEWEST).data as Data, st = spec.studies.find((s) => s.id === study);
  if (!st) throw new Error(`${file} has no study ${study}`);
  const ctx = await prepareRun({ spec, physicsId: st.physics[0]!, studyId: study, ...(hFactor ? { hFactor, level: 0 } : {}) } as unknown as Record<string, unknown>), solution = await runStudy(ctx as Parameters<typeof runStudy>[0]) as Solution;
  const run: AdapterRun = { key: file, solution, mesh: ctx.mesh as Mesh, params: resolveParams(spec.params).scope, studies: [study], label: '' };
  const sets = new Map((spec.results?.datasets ?? []).map((d) => [d.id, d])), studyOf = (id: string | undefined): string | undefined => { const d = sets.get(id ?? ''); return d?.type === 'solution' ? d.data : d ? studyOf(d.data) : undefined; };
  const values: Record<string, Value> = {}, empty: string[] = [];
  for (const g of spec.results?.evaluations ?? []) for (const it of g.items ?? []) if (studyOf(it.data ?? g.data) === study) { const v = evalItemValue(spec, it.id, run); values[it.id] = 'value' in v ? [v.value, v.unit] : v.error; }
  if (!Object.keys(values).length) for (const [k, v] of Object.entries(solution.scalars).slice(0, 12)) values[`solver ${k}`] = [v.value, v.unit];
  for (const g of spec.results?.plots ?? []) for (const it of g.items ?? []) {
    const data = it.data ?? g.data;
    if (typeof it.expr !== 'string' || !data || studyOf(data) !== study) continue;
    if (it.type === 'global') {
      const asked = { ...spec, results: { ...spec.results, evaluations: [{ id: 'of_plot', data, items: [{ id: 'one', type: 'global', expr: it.expr }] }] } }, v = evalItemValue(asked, 'one', run);
      if (!('value' in v)) empty.push(`${file} plot ${g.id}, ${it.id}: ${v.error}`);
      continue;
    }
    const expr = it.type === 'deformation' ? `${it.expr}.norm` : it.expr, at = (step: 'first' | 'last') => (sets.get(data)!.type === 'solution' ? evalNodal(spec, expr, run, { dataset: data, step }) : evalDataset(spec, data, expr, run, { step }));
    // fields of a second physics may belong to some of the steps only
    let r = at('first'); if (!r.values?.length) r = at('last');
    if (!r.values?.length) empty.push(`${file} plot ${g.id}, ${it.id}: ${r.error ?? 'no value'}`);
  }
  return { values, empty };
}

/** The kind of this computer; numbers are held to the narrow limits only on the kind that made them. */
export const COMPUTER = `${process.platform} ${process.arch}`;
/** What is no longer as stored, one line each. */
export function differences(s: Solve, got: Record<string, Value>, n: Pick<Numbers, 'limit' | 'zero'> = NUMBERS.made.computer === COMPUTER ? NUMBERS : NUMBERS.elsewhere): string[] {
  const bad: string[] = [], largest = new Map<string, number>();
  for (const v of Object.values(s.values)) if (Array.isArray(v)) largest.set(v[1], Math.max(largest.get(v[1]) ?? 0, Math.abs(v[0])));
  for (const k of new Set([...Object.keys(s.values), ...Object.keys(got)])) {
    const a = s.values[k], b = got[k], name = `${s.file} ${k}`;
    if (!Array.isArray(a) || !Array.isArray(b)) { if (a !== b) bad.push(`${name}: ${JSON.stringify(b)}, stored ${JSON.stringify(a)}`); continue; }
    if (a[1] !== b[1]) { bad.push(`${name}: unit ${b[1]}, stored ${a[1]}`); continue; }
    const off = Math.abs(b[0] - a[0]), apart = s.apart?.[k], may = Math.max(apart?.within ?? 0, n.limit * Math.abs(a[0]), n.zero * largest.get(a[1])!);
    if (!(off <= may)) bad.push(`${name}: ${b[0]} ${b[1]}, stored ${a[0]} (moved by ${(off / Math.abs(a[0])).toExponential(1)} of itself; limit ${may.toPrecision(2)} ${a[1]})`);
  }
  return bad;
}
