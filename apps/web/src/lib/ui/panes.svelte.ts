// SPDX-License-Identifier: GPL-3.0-or-later
import { tick } from 'svelte';
import { onReset } from './reset.ts';

// Sizes and hidden state of the panels around a view, kept between visits (one localStorage entry per page kind:
// {<panel>: px, shut: [<panel>], open: [<panel>]}; only panels someone hid or opened are listed). The stored size is the wanted one; the owner clamps what it draws to the window.
export class Panes<K extends string> {
	readonly key: string;
	readonly defaults: Readonly<Record<K, number>>;
	readonly min: Readonly<Record<K, number>>;
	size = $state() as Record<K, number>;
	shut = $state() as Record<K, boolean>;
	/** panels the visitor hid or opened: that choice wins over the start state of a narrow window */
	private chosen = new Set<K>();
	private older: (() => unknown) | undefined;
	/** `older`: the entry of an earlier version in today's form, read while there is none of today's */
	constructor(key: string, defaults: Record<K, number>, min: Record<K, number>, older?: () => unknown) {
		this.older = older;
		this.key = key;
		this.defaults = defaults;
		this.min = min;
		this.size = { ...defaults };
		this.shut = Object.fromEntries(this.names.map((k) => [k, false])) as Record<K, boolean>;
	}
	get names(): K[] { return Object.keys(this.defaults) as K[]; }
	/** after mount: the built pages have no storage. `startShut`: panels hidden at the start unless the visitor chose otherwise */
	restore(startShut: readonly K[] = []): void {
		this.read();
		this.hideAtStart(startShut);
		onReset(this, () => { this.size = { ...this.defaults }; this.chosen.clear(); for (const k of this.names) this.shut[k] = false; this.hideAtStart(startShut); });
	}
	private hideAtStart(names: readonly K[]): void { for (const k of names) if (!this.chosen.has(k)) this.shut[k] = true; }
	private read(): void {
		try {
			const v = (JSON.parse(localStorage.getItem(this.key) ?? 'null') ?? this.older?.()) as Record<string, unknown> | null | undefined;
			if (!v || typeof v !== 'object') return;
			for (const k of this.names) {
				const x = v[k];
				if (typeof x === 'number' && Number.isFinite(x)) this.size[k] = Math.max(this.min[k], x);
				this.shut[k] = Array.isArray(v.shut) && v.shut.includes(k);
				if (this.shut[k] || (Array.isArray(v.open) && v.open.includes(k))) this.chosen.add(k);
			}
		} catch { /* storage unavailable */ }
	}
	save = (): void => {
		try { localStorage.setItem(this.key, JSON.stringify({ ...this.size, shut: this.names.filter((k) => this.shut[k] && this.chosen.has(k)), open: this.names.filter((k) => !this.shut[k] && this.chosen.has(k)) })); } catch { /* storage unavailable */ }
	};
	set(k: K, px: number, max = Infinity): void { this.size[k] = Math.round(Math.max(this.min[k], Math.min(max, px))); }
	reset(k: K): void { this.size[k] = this.defaults[k]; this.save(); }
	toggle(k: K, shut = !this.shut[k]): void { this.shut[k] = shut; this.chosen.add(k); this.save(); }
}
/** the panel at the left edge of a page (SidePanel.svelte): `over`, its state where it is not kept; `max`, px */
export interface SideState { over: boolean; panes: Panes<'tree'>; max: number }
/** px as drawn: the wanted width inside the room there is */
export const panelWidth = (side: SideState, room: number): number => Math.max(side.panes.min.tree, Math.min(side.max, side.panes.size.tree, room));
/** moves the focus to the button that undoes the last change of a panel: hide button or entry of the strip (PanelStrip.svelte) */
export function refocus(name: string): void {
	void tick().then(() => [...document.querySelectorAll<HTMLElement>(`[data-panel="${name}"]`)].find((e) => e.offsetParent)?.focus({ preventScroll: true }));
}
/** width of a hidden side panel, height of the hidden bottom panel (its tab row), px */
export const STRIP = 24;
