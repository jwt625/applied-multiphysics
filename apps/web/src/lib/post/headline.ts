// SPDX-License-Identifier: GPL-3.0-or-later
// Headline numbers of a model (audit top-10 #2): the spec's own evaluation items of type `max`, `min` and `point`
// (results model C10; `headlineItems` of @amp/spec), evaluated on the current solution and shown in their spec unit.
// Since lane R3 (DevLog-028) every value comes from the evaluation group's table, computed in the post worker by
// results/adapter.ts with the @amp/post kernels: every method and dataset the kernels support (max / min nodal, quad,
// points, lattice over boundaries, domains, cut lines, edges; points on cut points in 2D and 3D), the same numbers as
// the Table tab and the agent `evaluate` tool. Unsupported forms carry the adapter's reason (never a guessed value).
// The item's root study is honoured when the full spec is given (`o.spec`): an item of a study the session did not
// solve is "not evaluated". Without a single step in the item or its group, the last stored step is shown.
import { headlineItems, resultNodes, type ParamInfo } from '@amp/spec';
import type { Mesh, Solution } from '@amp/spec/types';
import type { PostClient } from './client';
import { NOT_SELECTED, paramsOf, ResultsClient, resultsClient, runKey, runStudies, type ResultTable, type ResultsRun } from '../results/api.ts';

export interface Headline { id: string; label: string; value: number | null; unit: string; tip: string; /** probe location (m), 2D */ at?: [number, number]; /** one of several points of the item, counted from 1 */ nth?: number; /** shown in place of a value that is not missing but elsewhere */ note?: string }

/** Points of one item listed one by one; more than this are read in the table. */
export const MAX_POINTS = 6;

/**
 * `results`: the spec's results block (C10); anything else (absent, legacy list) yields no headlines. `o.spec`: the
 * whole spec data (root studies and physics prefixes); `o.label`: dataset label of the run (sweep point); `o.study`:
 * the solved study when it is not the first (workbench study picker).
 */
export async function headlines(results: unknown, sol: Solution, mesh: Mesh, params: Map<string, ParamInfo>, post: PostClient | ResultsClient, o: { spec?: unknown; label?: string; study?: string | null } = {}): Promise<Headline[]> {
	const items = headlineItems(results);
	if (!items.length) return [];
	const spec = o.spec ?? { results };
	const parent = new Map(resultNodes(results).filter((n) => n.parent).map((n) => [n.id, n.parent!]));
	// without the full spec the root study cannot be checked: accept the items' own studies (behaviour before R3)
	const studies = o.spec ? runStudies(o.spec, o.study) : [...new Set(items.map((h) => h.study).filter((x): x is string => !!x))];
	const run: ResultsRun = { key: await runKey(sol), solution: sol, mesh, params: paramsOf(sol, params), studies, label: o.label ?? '' };
	const rc = post instanceof ResultsClient ? post : resultsClient(post);
	const tables = new Map<string, Promise<ResultTable | Error>>();
	const out: Headline[] = [];
	for (const h of items) {
		const unit = h.unit && h.unit !== '1' ? h.unit : '';
		const g = parent.get(h.id);
		const na = (tip: string): Headline => ({ id: h.id, label: h.id, value: null, unit, tip });
		if (!g) { out.push(na(`${h.expr}: no evaluation group`)); continue; }
		let tp = tables.get(g);
		if (!tp) { tp = rc.table(spec, g, [run]).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e)))); tables.set(g, tp); }
		const t = await tp;
		if (t instanceof Error) { out.push(na(`${h.expr}: ${t.message}`)); continue; }
		if (t.errors.length && !t.rows.length) { out.push(na(`${h.expr}: ${t.errors.join('; ')}`)); continue; }
		const cols = t.columns.map((c, i) => [c, i] as const).filter(([c]) => c.item === h.id);
		if (!cols.length) { out.push(na(`${h.expr}: not in the table`)); continue; }
		if (cols.length > MAX_POINTS) { out.push({ ...na(`${h.expr} at ${cols.length} points: open the table of evaluation group ${g}`), note: `${cols.length} points, see the table` }); continue; }
		cols.forEach(([col, ci], n) => {
			// several points: one value each, numbered in the order of the dataset
			const many = cols.length > 1, own = many ? { label: `${h.id} (${n + 1})`, nth: n + 1 } : {};
			const place = col.point ? ` at (${col.point.map((x) => x.toPrecision(4)).join(', ')}) m` : '';
			const none = (why: string) => out.push({ ...na(`${h.expr}${many ? place : ''}: ${why}`), ...own });
			// a single step of the item / group, else the last row in the item's own effective selection (C10 precedence)
			const mine = t.rows.filter((r) => r.errors[ci] !== NOT_SELECTED);
			const row = h.step === undefined || h.step === 'last' ? mine.at(-1) : mine.find((r) => r.step === h.step);
			if (!row) return none(`step ${String(h.step)} not in the solution`);
			const v = row.cells[ci], err = row.errors[ci], meta = row.meta[ci];
			if (typeof v !== 'number' || err) return none(err ?? 'not evaluated');
			const where = h.type === 'point'
				? (place ? `${place}, exact FE evaluation` : '')
				: ` over ${h.over?.join(' ') ?? 'the dataset'} (${meta?.method ?? h.method ?? ''}${meta?.n !== undefined ? `, ${meta.n} points` : ''})`;
			const stepNote = sol.steps && row.step !== undefined ? `; step ${row.step} (${sol.steps.kind} ${sol.steps.values[row.step] ?? 'N/A'} ${sol.steps.unit})` : '';
			const hl: Headline = { id: h.id, label: h.id, value: v, unit: col.unit, tip: `${h.type === 'point' ? '' : `${h.type} of `}${h.expr}${where}${stepNote}; evaluation group ${g}`, ...own };
			if (h.type === 'point' && col.point?.length === 2) hl.at = [col.point[0]!, col.point[1]!];
			out.push(hl);
		});
	}
	return out;
}
