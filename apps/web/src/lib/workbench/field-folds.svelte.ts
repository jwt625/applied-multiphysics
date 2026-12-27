// SPDX-License-Identifier: GPL-3.0-or-later
// State of the folded fields of the Settings panel (rule: schema/fold.ts). Folds opened by hand and fields once in view
// last while the same node is selected; "all" is kept between visits.
import { SvelteSet } from 'svelte/reactivity';

const KEY = 'amp-web-fields';
export class FieldFolds {
	/** every field in view, on every node */
	all = $state(false);
	private node: string | null = null;
	/** groups whose fold is open */
	readonly open = new SvelteSet<string>();
	/** fields that stay in view */
	readonly kept = new SvelteSet<string>();
	/** after mount: the built pages have no storage */
	restore(): void { try { this.all = localStorage.getItem(KEY) === 'all'; } catch { /* storage unavailable */ } }
	setAll(v: boolean): void {
		this.all = v;
		try { if (v) localStorage.setItem(KEY, 'all'); else localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
	}
	/** the selected node; another one starts with its own folds closed */
	enter(node: string): void {
		if (node === this.node) return;
		this.node = node;
		this.open.clear();
		this.kept.clear();
	}
	toggle(group: string): void { if (!this.open.delete(group)) this.open.add(group); }
	keep(pointers: readonly string[]): void { for (const p of pointers) this.kept.add(p); }
}
