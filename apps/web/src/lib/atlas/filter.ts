// SPDX-License-Identifier: GPL-3.0-or-later
// Search and filters of the materials list. The group comes from the tree, process and property from the dropdowns of
// the bar; all of it is kept in the URL query.
import { slug } from './licences.ts';
import type { MaterialSummary } from './types.ts';

export type FacetKey = 'process' | 'property';
export type Facets = Record<FacetKey, string[]>;
export interface Filters { query: string; group: string; facets: Facets }
export interface Option { id: string; label: string; tip: string }
export interface Facet { key: FacetKey; label: string; tip: string; options: Option[] }
export const noFacets = (): Facets => ({ process: [], property: [] });

const KEYS: readonly FacetKey[] = ['process', 'property'];
const LABELS: Record<FacetKey, (m: MaterialSummary) => string[]> = { process: (m) => m.kinds, property: (m) => m.props.map((p) => p.name) };
const has = (m: MaterialSummary, k: FacetKey, ids: readonly string[]) => LABELS[k](m).some((l) => ids.includes(slug(l)));

/** The two dropdowns with the options some material has, the most frequent first. */
export function facetsOf(list: readonly MaterialSummary[]): Facet[] {
	const options = (k: FacetKey): Option[] => {
		const n = new Map<string, number>();
		for (const m of list) for (const l of new Set(LABELS[k](m))) n.set(l, (n.get(l) ?? 0) + 1);
		return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en')).map(([label]) => ({ id: slug(label), label, tip: '' }));
	};
	return [
		{ key: 'process', label: 'Form or process', tip: 'Form of the sample and how it was made', options: options('process') },
		{ key: 'property', label: 'Property', tip: 'Materials with a published value of the property', options: options('property') },
	];
}

/** Every word must appear; within one filter any choice matches, across filters all must. `skip` leaves one filter out. */
export function matches(m: MaterialSummary, f: Filters, skip?: FacetKey): boolean {
	if (f.group && slug(m.group) !== f.group) return false;
	for (const k of KEYS) if (k !== skip && f.facets[k].length && !has(m, k, f.facets[k])) return false;
	const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
	if (!words.length) return true;
	const hay = [m.name, m.about, m.group, ...m.kinds, ...m.props.map((p) => p.name), ...m.models.map((x) => x.title)].join(' ').toLowerCase();
	return words.every((w) => hay.includes(w));
}

/** Options with the number of materials each would show given the group, the search and the other filter. */
export function facetCounts(list: readonly MaterialSummary[], defs: readonly Facet[], f: Filters): Record<FacetKey, Array<Option & { n: number }>> {
	const out = { process: [], property: [] } as Record<FacetKey, Array<Option & { n: number }>>;
	for (const d of defs) {
		const rest = list.filter((m) => matches(m, f, d.key));
		out[d.key] = d.options.map((o) => ({ ...o, n: rest.filter((m) => has(m, d.key, [o.id])).length }));
	}
	return out;
}

/** Unknown values are dropped. */
export function fromQuery(p: URLSearchParams, list: readonly MaterialSummary[], defs: readonly Facet[]): Filters {
	const facets = noFacets(), g = p.get('group') ?? '';
	for (const d of defs) { const v = (p.get(d.key) ?? '').split(','); facets[d.key] = d.options.filter((o) => v.includes(o.id)).map((o) => o.id); }
	return { query: p.get('q') ?? '', group: list.some((m) => slug(m.group) === g) ? g : '', facets };
}
export function toQuery(f: Filters): string {
	const p = new URLSearchParams();
	if (f.query.trim()) p.set('q', f.query.trim());
	if (f.group) p.set('group', f.group);
	for (const k of KEYS) if (f.facets[k].length) p.set(k, f.facets[k].join(','));
	return p.size ? `?${p.toString().replace(/%2C/g, ',')}` : '';
}

export type SortKey = 'name' | 'group' | 'props' | 'values' | 'points' | 'sources' | 'models';
const size = (m: MaterialSummary, k: SortKey): number => (k === 'props' ? m.props.length : k === 'models' ? m.models.length : m[k as 'values' | 'points' | 'sources']);
export function sorted(list: readonly MaterialSummary[], key: SortKey, down: boolean): MaterialSummary[] {
	const s = down ? -1 : 1, name = (a: MaterialSummary, b: MaterialSummary) => a.name.localeCompare(b.name, 'en');
	return [...list].sort((a, b) => (key === 'name' ? s * name(a, b) : key === 'group' ? s * a.group.localeCompare(b.group, 'en') || name(a, b) : s * (size(a, key) - size(b, key)) || name(a, b)));
}
