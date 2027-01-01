// SPDX-License-Identifier: GPL-3.0-or-later
// Folded sections of a page, kept between visits (one localStorage entry per page kind: the list of folded ones).
// While a search or filter is set every section shows its matches: a fold made then lasts until the filter changes.
import { onReset } from './reset.ts';
export class Folds {
	private readonly key: string;
	private shut = $state<Record<string, boolean>>({});
	private during = $state<Record<string, boolean>>({});
	constructor(key: string) { this.key = key; }
	/** after mount: the built pages have no storage */
	restore(): void {
		onReset(this, () => { this.shut = {}; this.during = {}; });
		try {
			const v = JSON.parse(localStorage.getItem(this.key) ?? '[]') as unknown;
			if (Array.isArray(v)) this.shut = Object.fromEntries(v.filter((x) => typeof x === 'string').map((x) => [x, true]));
		} catch { /* storage unavailable */ }
	}
	is(id: string, narrowed = false): boolean { return (narrowed ? this.during : this.shut)[id] ?? false; }
	set(id: string, shut: boolean, narrowed = false): void {
		if (narrowed) { this.during[id] = shut; return; }
		this.shut[id] = shut;
		try { localStorage.setItem(this.key, JSON.stringify(Object.keys(this.shut).filter((k) => this.shut[k]))); } catch { /* storage unavailable */ }
	}
	/** the search or a filter changed */
	calm(): void { this.during = {}; }
}
