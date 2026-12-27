// SPDX-License-Identifier: GPL-3.0-or-later
// Examples by section, in the order of the examples page: one source for its cards and for the tree beside them.
import { CATEGORIES, type CatalogEntry } from './catalog';
import { anyFilter, filterEntries, noFilters, type FilterState } from './filters';

export interface ExampleItem { id: string; title: string; entry: CatalogEntry | null }
export interface ExampleGroup { id: string; label: string; tip: string; items: ExampleItem[] }

/** sections with at least one match of the search words and filters; models without a catalog entry come last */
export function exampleGroups(lib: { entries: readonly CatalogEntry[]; uncatalogued: readonly string[] }, query = '', filters: FilterState = noFilters()): ExampleGroup[] {
	const hits = filterEntries(lib.entries, query, filters);
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const others = anyFilter(filters) ? [] : lib.uncatalogued.filter((id) => words.every((w) => id.toLowerCase().includes(w)));
	return [
		...CATEGORIES.map((c) => ({ id: c.id as string, label: c.label, tip: c.tip, items: hits.filter((e) => e.category === c.id).map((e) => ({ id: e.id, title: e.title, entry: e as CatalogEntry | null })) })),
		{ id: 'other', label: 'Other', tip: 'sims files without a catalog entry yet', items: others.map((id) => ({ id, title: id, entry: null })) },
	].filter((g) => g.items.length);
}
/** element ids of a section and of a card on the examples page, also the hash that leads to them */
export const sectionAnchor = (id: string): string => `section-${id}`;
export const cardAnchor = (id: string): string => `example-${id}`;
