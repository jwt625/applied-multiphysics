// SPDX-License-Identifier: GPL-3.0-or-later
// Which groups of the Settings panel are open (their start state: schema/groups.ts). What the visitor folds or unfolds
// is kept per type of node and between visits. A group that opened by itself stays open while the node is selected,
// so clearing its last value does not close it, and a jump to a field opens the groups around it.
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { onReset } from '../ui/reset.ts';

const KEY = 'amp-web-settings-groups';
export class SettingFolds {
	/** `<node type>|<group>`: open or not, as the visitor left it */
	private chosen = $state<Record<string, boolean>>({});
	private node: string | null = null;
	private type = $state('');
	private readonly stay = new SvelteSet<string>();
	private readonly led = new SvelteSet<string>();
	/** a field to lead to, by pointer or by key; taken up by the panel */
	target = $state<{ node: string; pointer?: string; key?: string; /** make the field stand out for a moment */ mark?: boolean } | null>(null);
	/** groups of the panel as drawn */
	groups: string[] = [];
	/** the groups on the screen: open or not. A closed one hides those inside it, so all open here means all open */
	private readonly drawn = new SvelteMap<string, boolean>();
	draw(group: string, open: boolean | null): void { if (open === null) this.drawn.delete(group); else this.drawn.set(group, open); }
	get any(): boolean { return this.drawn.size > 0; }
	get allOpen(): boolean { return this.any && [...this.drawn.values()].every((x) => x); }
	/** after mount: the built pages have no storage */
	restore(): void {
		onReset(this, () => { this.chosen = {}; this.stay.clear(); this.led.clear(); });
		try {
			const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
			if (v && typeof v === 'object') this.chosen = Object.fromEntries(Object.entries(v).filter((x): x is [string, boolean] => typeof x[1] === 'boolean'));
		} catch { /* storage unavailable */ }
	}
	/** the selected node and its type */
	enter(node: string, type: string): void {
		this.type = type;
		if (node === this.node) return;
		this.node = node;
		this.stay.clear();
		this.led.clear();
	}
	isOpen(group: string, start: boolean): boolean { return this.led.has(group) || (this.chosen[`${this.type}|${group}`] ?? (start || this.stay.has(group))); }
	set(groups: readonly string[], open: boolean): void {
		for (const g of groups) { this.led.delete(g); this.chosen[`${this.type}|${g}`] = open; }
		try { localStorage.setItem(KEY, JSON.stringify(this.chosen)); } catch { /* storage unavailable */ }
	}
	setAll(open: boolean): void { this.set(this.groups, open); }
	/** groups that opened by themselves */
	keep(groups: readonly string[]): void { for (const g of groups) this.stay.add(g); }
	/** groups around a field someone was led to */
	lead(groups: readonly string[]): void { for (const g of groups) this.led.add(g); }
}
