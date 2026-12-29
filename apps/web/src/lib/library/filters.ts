// SPDX-License-Identifier: GPL-3.0-or-later
// Filters of the example library, one definition for the landing page and the workbench picker (FilterBar.svelte):
// OR inside a filter, AND between filters and the search words. Pure; the landing keeps the state in the URL query.
import { CATEGORIES, matches, resultTag, type CatalogEntry } from './catalog';
import { FILTER_ICONS, type IconName } from '../icons/map';
import { EXAMPLE_TYPE_INFO } from './example-types';

export interface FilterOption { id: string; label: string; tip: string; /** drawn before the label */ icon?: IconName; /** the label as a tag of this kind (app.css) */ tag?: string }
export interface FilterDef { key: FilterKey; label: string; tip: string; options: readonly FilterOption[]; of(e: CatalogEntry): readonly string[] }
export type FilterKey = 'physics' | 'dim' | 'type' | 'result';
export type FilterState = Record<FilterKey, string[]>;

const DEFS: readonly FilterDef[] = [
	{ key: 'physics', label: 'Physics', tip: 'Field of physics', options: CATEGORIES, of: (e) => [e.category] },
	{ key: 'dim', label: 'Dimension', tip: 'Dimension of the model as solved', of: (e) => [e.dimension.toLowerCase()], options: [
		{ id: '2d', label: '2D', tip: 'Cross-section or plane model (a 1D problem solved on a strip counts as 2D)' },
		{ id: 'axisym', label: 'Axisymmetric (axisym)', tip: 'Radius and height, revolved around an axis' },
		{ id: '3d', label: '3D', tip: 'Solid model' },
	] },
	{ key: 'type', label: 'Example type', tip: 'What the result is compared with. A model can have several', options: EXAMPLE_TYPE_INFO, of: (e) => e.types ?? [] },
	{ key: 'result', label: 'Accuracy', tip: 'Accuracy of the worst value of a model against its reference', of: (e) => [resultTag(e).kind], options: [
		{ id: 'l3', label: 'within 0.1 %', tag: 'l3', tip: 'Every value within 0.1 % of its reference' },
		{ id: 'l2', label: 'within 1 %', tag: 'l2', tip: 'The worst value is between 0.1 % and 1 % off' },
		{ id: 'l1', label: 'within 10 %', tag: 'l1', tip: 'The worst value is between 1 % and 10 % off' },
		{ id: 'off', label: 'off by more than 10 %', tag: 'off', tip: 'At least one value is more than 10 % off' },
		{ id: 'none', label: 'not graded', tag: 'none', tip: 'No published value, no formula and no usable result of another solver to compare with, or the comparison is not finished' },
	] },
];
export const FILTERS: readonly FilterDef[] = DEFS.map((d) => ({ ...d, options: d.options.map((o) => ({ ...o, ...(d.key === 'result' ? {} : { icon: FILTER_ICONS[d.key][o.id] }) })) }));

export const noFilters = (): FilterState => ({ physics: [], dim: [], type: [], result: [] });
export const anyFilter = (f: FilterState): boolean => FILTERS.some((d) => f[d.key].length > 0);

/** Every filter passes (one of its selected options, or nothing selected); `skip` leaves one filter out (option counts). */
export function passes(e: CatalogEntry, f: FilterState, skip?: FilterKey): boolean {
	return FILTERS.every((d) => d.key === skip || !f[d.key].length || d.of(e).some((v) => f[d.key].includes(v)));
}
export const filterEntries = (entries: readonly CatalogEntry[], query: string, f: FilterState): CatalogEntry[] => entries.filter((e) => passes(e, f) && matches(e, query));

/** Options of each filter that some entry has, with the number of models each would show given the search and the other filters. */
export function filterCounts(entries: readonly CatalogEntry[], query: string, f: FilterState): Record<FilterKey, Array<FilterOption & { n: number }>> {
	const found = entries.filter((e) => matches(e, query)), out = {} as Record<FilterKey, Array<FilterOption & { n: number }>>;
	for (const d of FILTERS) {
		const rest = found.filter((e) => passes(e, f, d.key));
		out[d.key] = d.options.filter((o) => entries.some((e) => d.of(e).includes(o.id))).map((o) => ({ ...o, n: rest.filter((e) => d.of(e).includes(o.id)).length }));
	}
	return out;
}

/** URL query of a filtered view: `q` and one comma-separated list per filter; other parameters are kept. */
export function toParams(query: string, f: FilterState, base: URLSearchParams = new URLSearchParams()): URLSearchParams {
	const p = new URLSearchParams(base);
	if (query.trim()) p.set('q', query.trim()); else p.delete('q');
	for (const d of FILTERS) if (f[d.key].length) p.set(d.key, d.options.filter((o) => f[d.key].includes(o.id)).map((o) => o.id).join(',')); else p.delete(d.key);
	return p;
}
/** Unknown values are dropped. */
export function fromParams(p: URLSearchParams): { query: string; filters: FilterState } {
	const filters = noFilters();
	for (const d of FILTERS) { const v = (p.get(d.key) ?? '').toLowerCase().split(','); filters[d.key] = d.options.filter((o) => v.includes(o.id)).map((o) => o.id); }
	return { query: p.get('q') ?? '', filters };
}
