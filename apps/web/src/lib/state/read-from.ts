// SPDX-License-Identifier: GPL-3.0-or-later
// What a value of an evaluation is read from: its item and group, the datasets they stand on, and the params they name.
// A value that was read from anything else is not shown. All readers of kept values ask this file, no one else decides.
import { resultsOf } from '@amp/spec';
import type { ParamMap } from '../results/api.ts';

type Node = Record<string, unknown>;
/** Values that were read at a point, of one item, with what they were read from. `why`: the whole group gave none. */
export interface Reading<V> { group: string; item: string; text: string; params: string; out: Record<string, V>; why?: string }
/** An enabled item of an enabled evaluation group. `text`: what it is read from; `all`: the same of its whole group. */
export interface ItemSource { group: string; item: string; label?: string; groupLabel: string; text: string; all: string; /** needs no field */ single: boolean }

/** `x` and the datasets it names, one through the other, as text; what only names things for the reader is left out. */
function withDatasets(spec: unknown, x: unknown, labels = false): string {
	const all = resultsOf(spec).datasets, seen = new Set<string>(), out: unknown[] = [x];
	const text = (v: unknown) => JSON.stringify(v, (k, y: unknown) => (k === 'label' && !labels ? undefined : y)) ?? '';
	for (const v of out) for (const m of text(v).matchAll(/"data":"([^"]+)"/g)) if (!seen.has(m[1]!)) { seen.add(m[1]!); const d = all.find((y) => y?.id === m[1]); if (d) out.push(d); }
	return text(out);
}
const known = new WeakMap<object, ItemSource[]>();
export function itemSources(spec: unknown): ItemSource[] {
	const key = (spec as { results?: object } | null)?.results;
	if (!key || typeof key !== 'object') return [];
	let list = known.get(key);
	if (!list) {
		list = [];
		for (const g of resultsOf(spec).evaluations) {
			if (typeof g?.id !== 'string' || g.enabled === false || !Array.isArray(g.items)) continue;
			const all = withDatasets(spec, g), groupLabel = typeof g.label === 'string' && g.label ? g.label : g.id;
			for (const it of g.items as unknown as Node[]) {
				if (typeof it?.id !== 'string' || it.enabled === false) continue;
				list.push({ group: g.id, item: it.id, groupLabel, ...(typeof it.label === 'string' ? { label: it.label } : {}), text: withDatasets(spec, { ...g, items: [it] }), all, single: it.type === 'global' });
			}
		}
		known.set(key, list);
	}
	return list;
}

const values = new WeakMap<ParamMap, Map<string, string>>();
/** The params that a text names, with their values. */
export function paramsIn(text: string, params: ParamMap | null | undefined): string {
	if (!params) return '';
	let of = values.get(params);
	if (!of) values.set(params, (of = new Map()));
	let v = of.get(text);
	if (v === undefined) {
		const names = new Set(text.match(/[A-Za-z_]\w*/g));
		of.set(text, (v = [...params].filter(([k]) => names.has(k)).map(([k, p]) => `${k}=${p.si}`).join()));
	}
	return v;
}
const source = (x: ItemSource, failed: boolean) => (failed ? x.all : x.text);

/** The values of an item that were read from what the model says now, null: none were. */
export const readingOf = <V>(x: ItemSource, had: ReadonlyArray<Reading<V>>, params: ParamMap | null | undefined): Reading<V> | null =>
	had.findLast((r) => r.group === x.group && r.item === x.item && r.text === source(x, r.why !== undefined) && r.params === paramsIn(r.text, params)) ?? null;

/** versions of an item whose values stay for Undo */
const VERSIONS = 12;
/** `had` with new values of an item. */
export function withReading<V>(had: ReadonlyArray<Reading<V>>, x: ItemSource, params: ParamMap, out: Record<string, V>, why?: string): Array<Reading<V>> {
	const text = source(x, why !== undefined), r: Reading<V> = { group: x.group, item: x.item, text, params: paramsIn(text, params), out, ...(why !== undefined ? { why } : {}) };
	const same = had.filter((y) => y.group === r.group && y.item === r.item), drop = new Set(same.filter((y) => y.text === r.text && y.params === r.params));
	for (const y of same.slice(0, Math.max(0, same.length - drop.size + 1 - VERSIONS))) drop.add(y);
	return [...had.filter((y) => !drop.has(y)), r];
}

/** What the table `id` (of the tables, or an evaluation group) is read from, its names included: it is kept as it was written. */
export function tableSource(spec: unknown, id: string, params: ParamMap | null | undefined): string {
	const r = resultsOf(spec), t = r.tables.find((x) => x.id === id), text = withDatasets(spec, [t ?? null, r.evaluations.find((g) => g.id === (t?.from ?? id)) ?? null], true);
	return `${text}|${paramsIn(text, params)}`;
}
