// SPDX-License-Identifier: GPL-3.0-or-later
// Sizes and hidden state of the panels around a view, kept between visits (one localStorage entry per page kind:
// {<panel>: px, shut: [<panel>]}). The stored size is the wanted one; the owner clamps what it draws to the window.
export class Panes<K extends string> {
	readonly key: string;
	readonly defaults: Readonly<Record<K, number>>;
	readonly min: Readonly<Record<K, number>>;
	size = $state() as Record<K, number>;
	shut = $state() as Record<K, boolean>;
	constructor(key: string, defaults: Record<K, number>, min: Record<K, number>) {
		this.key = key;
		this.defaults = defaults;
		this.min = min;
		this.size = { ...defaults };
		this.shut = Object.fromEntries(this.names.map((k) => [k, false])) as Record<K, boolean>;
	}
	get names(): K[] { return Object.keys(this.defaults) as K[]; }
	/** after mount: the built pages have no storage */
	restore(): void {
		try {
			const v = JSON.parse(localStorage.getItem(this.key) ?? 'null') as Record<string, unknown> | null;
			if (!v || typeof v !== 'object') return;
			for (const k of this.names) {
				const x = v[k];
				if (typeof x === 'number' && Number.isFinite(x)) this.size[k] = Math.max(this.min[k], x);
				this.shut[k] = Array.isArray(v.shut) && v.shut.includes(k);
			}
		} catch { /* storage unavailable */ }
	}
	save = (): void => {
		try { localStorage.setItem(this.key, JSON.stringify({ ...this.size, shut: this.names.filter((k) => this.shut[k]) })); } catch { /* storage unavailable */ }
	};
	set(k: K, px: number, max = Infinity): void { this.size[k] = Math.round(Math.max(this.min[k], Math.min(max, px))); }
	reset(k: K): void { this.size[k] = this.defaults[k]; this.save(); }
	toggle(k: K, shut = !this.shut[k]): void { this.shut[k] = shut; this.save(); }
}
/** width of a hidden side panel, height of the hidden bottom panel (its tab row), px */
export const STRIP = 24;
