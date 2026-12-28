// SPDX-License-Identifier: GPL-3.0-or-later
// The result records in eval/measured/, one lazy chunk each (like the eval cases, cases.ts). Read as raw text so a
// malformed file shows its problem instead of breaking the build. `loadSummaries` runs at prerender only
// (routes/+page.server.ts, routes/workbench/+page.server.ts): the pages carry the counts, not the records.
import { parseRecord, summarize, type MeasuredRecord, type MeasuredSummary } from './record';
import { gradeRecords } from '../library/grades';

const files = import.meta.glob<string>('../../../../../eval/measured/*.json', { query: '?raw', import: 'default' });
const byCase = new Map(Object.entries(files).map(([p, load]) => [p.replace(/^.*\//, '').replace(/\.json$/, ''), load] as const));

/** Cases whose references are measured values: ids MEAS-NNN (DevLog-082 s.1). */
export const isMeasuredCase = (id: string): boolean => /^MEAS-/.test(id);

export interface Loaded { case: string; record: MeasuredRecord | null; problems: string[] }

export async function loadRecord(id: string): Promise<Loaded> {
	const load = byCase.get(id);
	if (!load) return { case: id, record: null, problems: [] };
	try { return { case: id, ...parseRecord(await load()) }; } catch (e) { return { case: id, record: null, problems: [`not loaded: ${(e as Error).message}`] }; }
}

export async function loadSummaries(): Promise<Record<string, MeasuredSummary>> {
	const all = await Promise.all([...byCase.keys()].map(loadRecord));
	for (const r of all) if (!r.record) console.warn(`eval/measured/${r.case}.json is not shown: ${r.problems.join('; ')}`);
	const records = all.flatMap((r) => (r.record ? [r.record] : [])), grades = gradeRecords(records);
	return Object.fromEntries(Object.entries(summarize(records)).map(([sim, s]) => [sim, { ...s, ...(grades[sim] ? { grades: grades[sim] } : {}) }]));
}
