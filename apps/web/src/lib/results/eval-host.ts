// SPDX-License-Identifier: GPL-3.0-or-later
// The agent's ResultsHost in the workbench (lane R3, DevLog-028): evaluate / get_table read the displayed dataset
// through the post worker (results/api.ts, the same tables as the Table tab and the headlines). Read-only.
import { refused } from '@amp/post';
import type { DatasetValuesJson, HostAnswer, ResultsHost, ResultsTableJson, AdhocEvaluation } from '@amp/agent';
import { resultNodes, resultsOf } from '@amp/spec';
import { notSolvedText, resultsClient, runOf, type PostLike, type ResultsRun, type RunSource } from './api.ts';
import { datasetStudy, tableStudies } from '../state/study-results.ts';
import { tableFromSweep } from '../workbench/sweep-evals.ts';
import { isLetGo, LET_GO, type KeptTables } from '../state/kept-runs.ts';

export interface HostSession extends RunSource {
	post: PostLike; staleSolution: boolean;
	/** evaluations that were changed are read again at the points of the sweeps (session) */
	followSweep?(): Promise<void>;
	/** results of a study, shown or kept beside the shown ones (session) */
	resultsFor?(study: string): (RunSource & { stale: boolean; why: string; point: string; sweep: (Parameters<typeof tableFromSweep>[2] & { studyId?: string }) | null; tables?: KeptTables }) | null;
}

export function agentResultsHost(s: HostSession): ResultsHost {
	const rc = resultsClient(s.post);
	/** The run that has the results of `want` (the studies that are read); none of them solved: said, with what to do.
	 *  `study`: whose values they are, in words; `r` null: of a sweep only the values kept of each point are in memory. */
	const find = async (want: string[]) => {
		await s.followSweep?.();
		const v = want.map((x) => s.resultsFor?.(x)).find((x) => x) ?? null;
		if (v?.why) throw new Error(v.why);
		if (want.length && !v && s.resultsFor) throw new Error(`${want.map(notSolvedText).join('; ')}: call run_study with study '${want[0]}' first`);
		const r = await runOf(v ?? s);
		if (want.length && !v && !want.some((x) => r?.studies.includes(x))) throw new Error(`${want.map(notSolvedText).join('; ')}: call run_study with study '${want[0]}' first`);
		if (!r && !v?.sweep) throw new Error('no solution on the shown mesh in the workbench: call run_study first');
		const own = v?.solvedStudy as string | undefined ?? r?.studies[0] ?? null;
		return { r, v, stale: v ? v.stale : s.staleSolution, study: v?.point ? `${own}, at a point of ${v.sweep?.studyId ?? ''}: ${v.activeLabel}` : own };
	};
	const run = async (want: string[]) => {
		const f = await find(want);
		if (!f.r) throw new Error(`study '${f.v!.solvedStudy}': the fields of this point of the sweep are not in memory: call select_sweep_point to solve it again`);
		return { ...f, r: f.r };
	};
	/** fields that were let go: said, with what to do */
	const need = (r: ResultsRun) => { if (isLetGo(r.solution)) throw new Error(`study '${r.studies[0]}': ${LET_GO}: call run_study with study '${r.studies[0]}' first`); };
	const of = (dataset: string): string[] => { const st = datasetStudy(s.model.data, dataset); return st === null ? [] : [st]; };
	return {
		async table(id: string): Promise<HostAnswer<ResultsTableJson>> {
			const n = resultNodes((s.model.data as { results?: unknown } | null)?.results).find((x) => x.id === id && x.section === 'evaluations');
			const gid = n?.parent ?? id, { r, v, stale, study } = await find(tableStudies(s.model.data, gid));
			if (!r) {
				const t = tableFromSweep(gid, resultsOf(s.model.data).tables.find((x) => x.id === gid)?.from ?? gid, v!.sweep!);
				if (!t) throw new Error(`study '${v!.solvedStudy}': no value of this table is kept of the sweep: call select_sweep_point first`);
				return { value: t, stale, study };
			}
			const had = v?.tables?.get(gid);
			if (!had) need(r);
			return { value: had ?? await rc.table(s.model.data, gid, [r]), stale, study };
		},
		async dataset(id: string, expr: string | null, o: { unit?: string; step?: number | 'last' | 'first' }): Promise<HostAnswer<DatasetValuesJson>> {
			const { r, stale, study } = await run(of(id));
			need(r);
			const d = await rc.datasetValues(s.model.data, id, expr, r, o);
			const n = d.points.length / d.dim;
			const points: number[][] = [];
			for (let i = 0; i < n; i++) points.push(Array.from(d.points.subarray(d.dim * i, d.dim * i + d.dim)));
			return {
				value: {
					id: d.id, type: d.type, dim: d.dim, n, points, ...(d.s ? { s: Array.from(d.s) } : {}), ...(d.length !== undefined ? { length: d.length } : {}), ...(d.covered !== undefined ? { covered: d.covered } : {}),
					// numbers that are read, not drawn: a wave has to be taken apart first
					values: d.values && !d.complex ? Array.from(d.values) : null, unit: d.unit, continuous: d.continuous, outside: d.outside, step: d.step, stepValue: d.stepValue, stepUnit: d.stepUnit, ...(d.error ? { error: d.error } : d.complex ? { error: refused(expr!) } : {}),
				},
				stale, study,
			};
		},
		async adhoc(q: AdhocEvaluation): Promise<HostAnswer<ResultsTableJson>> {
			const { r, stale, study } = await run(of(q.data));
			if (q.kind !== 'global') need(r);
			return { value: await rc.evaluate(s.model.data, q, [r]), stale, study };
		},
	};
}
