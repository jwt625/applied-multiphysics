// SPDX-License-Identifier: GPL-3.0-or-later
// Shortcuts for setups that go together (DevLog-087): periodic faces and an array, an axisymmetric section and a
// revolution, symmetry planes and a mirror. Each is one patch that writes ordinary dataset nodes and points a plot at
// them; what it made is opened, changed, chained and deleted like any other node. A dataset that is there already is used.
import type { JsonPatchOp } from '@amp/spec/types';
import { datasetsIn, datasetShape, symmetryPlanes } from './chains.ts';
import { allIds, appendPatch, cascadeRemovePatch, datasetOn, freshId, quickViewPatch, withSolution, type PlotCtx, type QuickView } from './plot-ops.ts';

type O = Record<string, unknown>;
export type ShortcutId = 'array' | 'revolve' | 'mirror';
export const SHORTCUTS: Record<ShortcutId, { label: string; tip: string; prefix: string }> = {
	array: { label: 'Repeat cells', tip: 'Array dataset: copies of the periodic cell, each with its phase', prefix: 'arr' },
	revolve: { label: 'Revolve', tip: 'Revolution dataset: the (r, z) section turned about the axis, and a 3D plot of it', prefix: 'rev' },
	mirror: { label: 'Mirror to the full body', tip: 'Mirror dataset: the other halves across the symmetry planes of the model', prefix: 'mir' }
};

const plotsIn = (data: unknown): O[] => (((data as { results?: { plots?: O[] } } | null)?.results?.plots ?? []) as O[]);
const itemsOf = (g: O | undefined): O[] => (Array.isArray(g?.items) ? (g.items as O[]) : []);
const withNode = (data: unknown, sec: 'datasets' | 'plots', n: O): unknown => { const d = (data ?? {}) as O, r = (d.results ?? {}) as O; return { ...d, results: { ...r, [sec]: [...((r[sec] as O[] | undefined) ?? []), n] } }; };

/** The dataset a shortcut would work on: that of the shown plot, else a solution of the solved study (null: none yet). */
function sourceOf(ctx: PlotCtx, kind: ShortcutId, group: string | null): string | null {
	const g = plotsIn(ctx.data).find((p) => p.id === group), s = datasetShape(ctx.data, g?.data as string | undefined);
	const fits = g && s.kind === 'domain' && (kind === 'array' ? !s.arrayed : kind === 'revolve' ? s.axisym : !datasetsIn(ctx.data).some((d) => d.id === g.data && d.type === 'mirror'));
	return fits ? String(g.data) : null;
}

/** Why the model has no setup for this shortcut, in a few words ('' = it has). */
export function shortcutNo(ctx: PlotCtx, kind: ShortcutId): string {
	const m = ctx.data as { geometry?: { axisym?: unknown }; physics?: Array<{ bcs?: Array<{ type?: unknown }> }> } | null;
	if (!m) return 'no model';
	if (kind === 'revolve') return m.geometry?.axisym ? '' : 'axisymmetric only';
	const cells = (m.physics ?? []).some((p) => p?.bcs?.some?.((b) => b?.type === 'periodic'));
	if (kind === 'array') return cells ? '' : 'no periodic sides';
	return cells ? 'periodic, repeat the cells' : symmetryPlanes(m, ctx.mesh, ctx.study).length ? '' : 'no symmetry planes';
}
/** Shortcuts the model has the setup for. */
export const shortcutsOf = (ctx: PlotCtx): ShortcutId[] => (['array', 'revolve', 'mirror'] as const).filter((k) => !shortcutNo(ctx, k));

/** The dataset of this kind that the shown plot reads, when there is one (the shortcut is "on"). */
export function shortcutOn(ctx: PlotCtx, kind: ShortcutId, group: string | null): O | null {
	const g = plotsIn(ctx.data).find((p) => p.id === group);
	return datasetsIn(ctx.data).find((d) => d.id === g?.data && d.type === kind) ?? null;
}

export interface ShortcutResult {
	patch: JsonPatchOp[];
	/** the dataset node, selected afterwards */
	dataset: string; pointer: string;
	/** plot to show */
	group: string | null;
}

/** One click: the dataset (made, or the one that is there) and the shown plot on it. `quick`: the view when no plot group is shown. */
export function shortcutPatch(ctx: PlotCtx, kind: ShortcutId, group: string | null, quick: QuickView | null): ShortcutResult | { error: string } {
	const patch: JsonPatchOp[] = [];
	let data = ctx.data, src = sourceOf(ctx, kind, group);
	const shown = src ? plotsIn(data).find((p) => p.id === group) : undefined;
	if (!src) { const w = withSolution(ctx); if (!w.id) return { error: 'the model has no solution dataset' }; src = w.id; data = w.data; patch.push(...w.patch); }
	let ds = datasetsIn(data).find((d) => d.type === kind && d.data === src && d.enabled !== false);
	if (!ds) {
		const b = datasetOn({ ...ctx, data }, kind, freshId(allIds(data), SHORTCUTS[kind].prefix), src);
		if ('disabled' in b) return { error: b.disabled };
		ds = b.node;
		patch.push(...appendPatch(data, 'datasets', ds));
		data = withNode(data, 'datasets', ds);
	}
	const id = String(ds.id), done = (g: string | null): ShortcutResult => ({ patch, dataset: id, pointer: `/results/datasets/${datasetsIn(data).findIndex((d) => d.id === id)}`, group: g });
	if (kind !== 'revolve' && shown) {
		// the shown plot goes on, on the new dataset
		const i = plotsIn(data).indexOf(shown);
		patch.push({ op: 'replace', path: `/results/plots/${i}/data`, value: id });
		itemsOf(shown).forEach((it, j) => { if (it.data === src) patch.push({ op: 'replace', path: `/results/plots/${i}/items/${j}/data`, value: id }); });
		return done(group);
	}
	const base = itemsOf(shown).find((it) => it.type === 'surface' || it.type === 'contour');
	const have = plotsIn(data).find((p) => p.data === id && p.enabled !== false && (!base || itemsOf(p).some((it) => it.expr === base.expr)) && (base || !quick));
	if (have) return done(String(have.id));
	if (base && shown) {
		// a section drawn on its bent shape stays bent as a body
		const bent = itemsOf(shown).filter((it) => it.type === 'deformation' && it.enabled !== false).slice(0, 1), used = allIds(data), gid = freshId(used, 'pg3d'), { data: _d, levels: _l, color: _c, ...rest } = base;
		patch.push(...appendPatch(data, 'plots', { id: gid, type: 'plot3d', data: id, ...(shown.steps !== undefined ? { steps: shown.steps } : {}), items: [{ ...rest, id: freshId(used, 'surf'), type: 'surface' }, ...bent.map((it) => { const { data: _s, ...own } = it; return { ...own, id: freshId(used, 'dfm') }; })] }));
		return done(gid);
	}
	if (!quick) return done(null);
	const q = quickViewPatch({ ...ctx, data }, quick, id);
	if (!q) return { error: 'the shown values have no expression' };
	// the same plot is there already, for example after Undo
	const bare = (p: O) => { const { id: _i, ...own } = p; return JSON.stringify({ ...own, items: itemsOf(p).map(({ id: _j, ...it }) => it) }); }, node = q.patch.map((o) => (o as { value?: O }).value).find((v) => v?.id === q.id), twin = node && plotsIn(data).find((p) => p.enabled !== false && bare(p) === bare(node));
	if (twin) return done(String(twin.id));
	patch.push(...q.patch);
	return done(q.id);
}

/** What a click on a shortcut wrote: its datasets and plots as they were then, and the plot shown before (null: the quick view). */
export interface Made { id: string; was: string; from: string | null }
export function madeBy(before: unknown, after: unknown, from: string | null): Made[] {
	const had = allIds((before as { results?: unknown } | null)?.results);
	return [...datasetsIn(after), ...plotsIn(after)].filter((n) => !had.has(String(n.id))).map((n) => ({ id: String(n.id), was: JSON.stringify(n), from }));
}

/**
 * Back: the shown plot reads what the dataset reads, and what the shortcut wrote (`made`) goes with it, except what was
 * changed since or is read by something else. A revolution has no 2D counterpart in the same plot: the plot to go back to.
 */
export function shortcutOffPatch(ctx: PlotCtx, group: string, made: readonly Made[] = []): { patch: JsonPatchOp[]; group: string | null; removed: string[] } {
	const all = plotsIn(ctx.data), i = all.findIndex((p) => p.id === group), g = all[i], d = datasetsIn(ctx.data).find((x) => x.id === g?.data);
	if (!g || !d) return { patch: [], group, removed: [] };
	const patch: JsonPatchOp[] = [], removed: string[] = [];
	let data = structuredClone(ctx.data) as { results: { datasets: O[]; plots: O[] } };
	const own = (n: O | undefined) => made.find((m) => n && m.id === n.id && m.was === JSON.stringify(n));
	/** removes a node of the shortcut that nothing else reads */
	const drop = (sec: 'datasets' | 'plots', id: unknown): boolean => {
		const k = data.results[sec].findIndex((n) => n.id === id);
		if (k < 0 || !own(data.results[sec][k])) return false;
		const r = cascadeRemovePatch(data, `/results/${sec}/${k}`);
		if (r.patch.length !== 1) return false;
		patch.push(...r.patch); removed.push(String(id));
		data = { ...data, results: { ...data.results, [sec]: data.results[sec].filter((_, j) => j !== k) } };
		return true;
	};
	const plot = own(g), exists = (id: string | null) => (id !== null && all.some((p) => p.id === id) ? id : null);
	let to: string | null = group;
	if (plot) { drop('plots', group); to = exists(plot.from); }
	else if (d.type === 'revolve') to = (all.find((p) => p.data === d.data && p.type === 'plot2d' && p.enabled !== false)?.id as string | undefined) ?? null;
	else {
		patch.push({ op: 'replace', path: `/results/plots/${i}/data`, value: d.data });
		itemsOf(g).forEach((it, j) => { if (it.data === d.id) patch.push({ op: 'replace', path: `/results/plots/${i}/items/${j}/data`, value: d.data }); });
		data.results.plots[i] = { ...g, data: d.data, items: itemsOf(g).map((it) => (it.data === d.id ? { ...it, data: d.data } : it)) };
	}
	if (drop('datasets', d.id)) drop('datasets', d.data);
	return { patch, group: to, removed };
}
