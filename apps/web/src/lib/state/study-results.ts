// SPDX-License-Identifier: GPL-3.0-or-later
// Results that belong to the solved study: which headline items the displayed run can answer (the others are named
// with the study they need), and which plot group to show after a solve of another study. A results node belongs to
// the study at the root of its dataset chain (a solution dataset's `data`); the studies a run answers for come from
// `runStudies` (results/api.ts: the computed study and no other).
import { headlineItems } from '@amp/spec';
import { notSolvedText, runStudies, type Solved } from '../results/api.ts';
export { notSolvedText };

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x: unknown): O[] => (Array.isArray(x) ? x.filter(isObj) : []);

/** Root study of a dataset chain (follows `data` through derived datasets to a solution dataset), or null. */
export function datasetStudy(data: unknown, datasetId: unknown): string | null {
	const ds = arr(isObj(data) && isObj(data.results) ? data.results.datasets : undefined);
	let id = datasetId;
	for (let k = 0; k < 32 && typeof id === 'string'; k++) {
		const d = ds.find((x) => x.id === id);
		if (!d) return null;
		if (d.type === 'solution') return typeof d.data === 'string' ? d.data : null;
		id = d.data;
	}
	return null;
}

/** Study a dataset reads when the run of `solved` does not answer for it (its values would be those of another study), else null. */
export function unsolvedStudy(data: unknown, datasetId: unknown, solved: Solved): string | null {
	const st = datasetStudy(data, datasetId);
	return st !== null && !runStudies(data, solved).includes(st) ? st : null;
}

/** The studies a plot group reads that the run of `solved` does not answer for; its enabled items only. */
export function plotUnsolved(data: unknown, plot: string | null | undefined, solved: Solved): string[] {
	const own = plotStudies(data, true).find((g) => g.id === plot)?.studies ?? [], ok = runStudies(data, solved);
	const g = arr(isObj(data) && isObj(data.results) ? data.results.plots : undefined).find((x) => x.id === plot);
	const sweeps = g?.type === 'plot1d' ? arr(g.items).filter((i) => i.enabled !== false).map((i) => sweepOfTable(data, i)).filter((x) => x !== null && x !== ok[0]) : [];
	return [...new Set([...own.filter((x) => !ok.includes(x)), ...(sweeps as string[])])];
}

/** The sweep a table graph is drawn over, else null. One solved point of it is no curve: only the solved sweep answers. */
export function sweepOfTable(data: unknown, item: { type?: unknown; table?: unknown }): string | null {
	const res = isObj(data) && isObj(data.results) ? data.results : {}, t = item.type === 'tablegraph' ? arr(res.tables).find((x) => x.id === item.table) : undefined;
	const st = t ? datasetStudy(data, arr(res.evaluations).find((x) => x.id === t.from)?.data) : null;
	return st !== null && arr(isObj(data) ? data.studies : undefined).some((x) => x.id === st && x.type === 'parametric') ? st : null;
}

/** The open plot read a study that was not solved, and the run of `now` answers for all it reads. */
export const plotWaited = (data: unknown, plot: string | null | undefined, before: Solved, now: Solved): boolean => plotUnsolved(data, plot, before).length > 0 && plotUnsolved(data, plot, now).length === 0;

/** The plot that is open when a run of `now` ends stays: it read a study that was not solved before, or it was opened
 *  before anything was solved (`before` undefined), and the run answers for all it reads. */
export const plotStays = (data: unknown, plot: string | null | undefined, before: Solved, now: Solved): boolean =>
	before === undefined ? !!plot && plotUnsolved(data, plot, now).length === 0 : plotWaited(data, plot, before, now);

/** The plot reads the study of `now` and no other. */
export function plotReads(data: unknown, plot: string | null | undefined, now: Solved): boolean {
	const own = plotStudies(data, true).find((g) => g.id === plot)?.studies ?? [], ok = runStudies(data, now);
	return own.length > 0 && own.every((x) => ok.includes(x));
}

/** The studies that the enabled items of a plot group read, or the group itself when it has no items. */
export const plotReadsOf = (data: unknown, plot: string | null | undefined): string[] => [...new Set(plotStudies(data, true).find((g) => g.id === plot)?.studies ?? [])];

/** The studies that an evaluation group, or the table of one, reads; of its enabled items only. */
export function tableStudies(data: unknown, id: string): string[] {
	const res = isObj(data) && isObj(data.results) ? data.results : {}, from = arr(res.tables).find((x) => x.id === id)?.from ?? id, g = arr(res.evaluations).find((x) => x.id === from);
	const items = arr(g?.items).filter((i) => i.enabled !== false);
	return [...new Set((items.length ? items.map((i) => i.data ?? g?.data) : [g?.data]).map((d) => datasetStudy(data, d)).filter((x) => x !== null))];
}

/** The study an item of a line plot reads, null when it names none. */
export function itemStudy(data: unknown, group: { data?: unknown }, item: { type?: unknown; table?: unknown; data?: unknown }): string | null {
	const res = isObj(data) && isObj(data.results) ? data.results : {};
	if (item.type !== 'tablegraph') return datasetStudy(data, item.data ?? group.data);
	return datasetStudy(data, arr(res.evaluations).find((x) => x.id === arr(res.tables).find((t) => t.id === item.table)?.from)?.data);
}

/** Headline item ids the run of `solved` answers for, and the left-out items with the study each needs. */
export function headlineSplit(data: unknown, solved: Solved): { show: Set<string>; other: Array<{ id: string; study: string }> } {
	const results = isObj(data) ? data.results : undefined;
	const studies = new Set(runStudies(data, solved));
	const show = new Set<string>(), other: Array<{ id: string; study: string }> = [];
	for (const h of headlineItems(results)) {
		if (!h.study || studies.has(h.study)) show.add(h.id);
		else other.push({ id: h.id, study: h.study });
	}
	return { show, other };
}

/**
 * First enabled plot group (2D, 3D or 1D, in the order of the model) that reads the solved study, or null. Models
 * checked against measured data list the plot of the measured quantity, or the closest field, first.
 */
export function firstPlotForStudy(data: unknown, solved: Solved): { id: string; type: string } | null {
	const [own] = runStudies(data, solved);
	return plotStudies(data).find((p) => own !== undefined && p.studies.includes(own)) ?? null;
}

/** The first enabled plot group of the model: the picture on its card, which the first Compute opens. */
export function firstPlot(data: unknown): { id: string; type: string } | null {
	const p = plotStudies(data)[0];
	return p ? { id: p.id, type: p.type } : null;
}

/** The plot that the first solve opens: the first of the model, or, for a study that was chosen, the first that reads it. */
export const openingPlot = (data: unknown, chosen: string | null): { id: string; type: string } | null => (chosen === null ? firstPlot(data) : firstPlotForStudy(data, chosen));

/** The study to choose when a model opens, null for the default run (`run`: the study it solves). With measured data, and
 *  for driven 3D waves, the one its first plot reads; in other models only where the default run leaves out that plot. */
export function studyAtOpen(data: unknown, run: string | null, measured: boolean): string | null {
	const p = firstPlot(data);
	return p && (measured || drivenWave3d(data) || plotUnsolved(data, p.id, run).length) ? openingStudy(data) : null;
}

/** The study that the first plot reads; null when there is only one (Compute would otherwise take a parametric study: many solves). */
export function openingStudy(data: unknown): string | null {
	const st = plotStudies(data)[0]?.studies[0], all = arr(isObj(data) ? data.studies : undefined);
	return st && all.length > 1 ? st : null;
}

/** The study a plot group reads: the one to solve for it. */
export const studyOfPlot = (data: unknown, plot: string): string | null => plotStudies(data).find((g) => g.id === plot)?.studies[0] ?? null;

/** 3D electromagnetic waves at given frequencies: every point of a sweep takes many seconds, and the plots are the result. */
export const drivenWave3d = (data: unknown): boolean => isObj(data) && isObj(data.geometry) && data.geometry.dim === 3
	&& arr(data.studies).some((s) => s.type === 'frequency') && arr(data.physics).some((p) => p.type === 'emw');

/** Enabled plot groups with the studies they read (a table plot reads the study of its evaluation). */
function plotStudies(data: unknown, enabledItems = false): Array<{ id: string; type: string; studies: string[] }> {
	const res = isObj(data) && isObj(data.results) ? data.results : {}, out: Array<{ id: string; type: string; studies: string[] }> = [];
	const ofTable = (id: unknown) => { const t = arr(res.tables).find((x) => x.id === id); return arr(res.evaluations).find((x) => x.id === t?.from)?.data; };
	for (const g of arr(res.plots)) {
		if (g.enabled === false || typeof g.id !== 'string') continue;
		const ids = [g.data, ...(g.type === 'plot1d' ? arr(g.items).filter((i) => !enabledItems || i.enabled !== false).map((i) => i.data ?? ofTable(i.table)) : [])];
		out.push({ id: g.id, type: String(g.type), studies: ids.map((x) => datasetStudy(data, x)).filter((x) => x !== null) });
	}
	return out;
}

/**
 * Plot group to show after a solve of `solved`: the current one when it reads a study the run answers for (or reads
 * no study); else the first enabled 2D / 3D group that does; else null (the quick view of the solution).
 */
export function plotGroupForStudy(data: unknown, solved: Solved, current: string | null): string | null {
	const studies = new Set(runStudies(data, solved));
	const plots = arr(isObj(data) && isObj(data.results) ? data.results.plots : undefined);
	const fits = (g: O) => { const st = datasetStudy(data, g.data); return st === null || studies.has(st); };
	const cur = current ? plots.find((g) => g.id === current) : undefined;
	if (cur && fits(cur)) return current;
	const g = plots.find((x) => x.enabled !== false && (x.type === 'plot2d' || x.type === 'plot3d') && typeof x.id === 'string' && datasetStudy(data, x.data) !== null && fits(x));
	return g ? (g.id as string) : null;
}
