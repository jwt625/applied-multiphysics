// SPDX-License-Identifier: GPL-3.0-or-later
// What the banner and the section pictures of the examples page share (DevLog-090): when loops may play, one pause for all
// of them, and the files. Each loop is fetched once and played from memory (some servers and browsers need part requests
// otherwise).
import { bannerUrl, type Loop } from './banner';

class Moving {
	/** the page is usable */
	ready = $state(false);
	/** reduced motion or data saver: stills only, changed by hand */
	still = $state(true);
	narrow = $state(true);
	tab = $state(true);
	paused = $state(false);
	urls = $state<Record<string, string>>({});
	readonly on = $derived(this.ready && !this.still && !this.paused && this.tab);
	#asked = new Set<string>();
	/** how much of each large picture is in view */
	#seen = $state<Record<string, number>>({});
	/** the one that may play: most in view, the upper one of equals */
	readonly lead = $derived(Object.entries(this.#seen).reduce<[string, number]>((a, b) => (b[1] > a[1] + 0.01 ? b : a), ['', 0])[0]);

	/** watches a large picture; to be ended by the returned function */
	see(id: string, el: Element): () => void {
		this.#seen[id] = 0;
		const io = new IntersectionObserver((r) => (this.#seen[id] = r.at(-1)!.intersectionRatio), { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] });
		io.observe(el);
		return () => { io.disconnect(); delete this.#seen[id]; };
	}

	/** starts watching; to be ended by the returned function */
	watch(): () => void {
		const calm = matchMedia('(prefers-reduced-motion: reduce)'), small = matchMedia('(max-width: 760px)');
		const saves = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
		const look = () => { this.still = calm.matches || saves(); this.narrow = small.matches; };
		const vis = () => (this.tab = !document.hidden);
		look(); vis();
		calm.addEventListener('change', look); small.addEventListener('change', look); document.addEventListener('visibilitychange', vis);
		let gone = false;
		const go = () => { const f = () => { if (!gone) this.ready = true; }; if ('requestIdleCallback' in window) requestIdleCallback(f, { timeout: 2000 }); else setTimeout(f, 300); };
		if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
		return () => {
			gone = true;
			removeEventListener('load', go); calm.removeEventListener('change', look); small.removeEventListener('change', look); document.removeEventListener('visibilitychange', vis);
			for (const u of Object.values(this.urls)) URL.revokeObjectURL(u);
			this.urls = {}; this.#asked.clear(); this.ready = false;
		};
	}
	/** whether a still can be shown; loads it. A page open since before a release may name files that are gone */
	async has(l: { poster: string }): Promise<boolean> {
		const i = new Image();
		i.src = bannerUrl(l.poster);
		return i.decode().then(() => true, () => false);
	}
	async load(l: Loop | undefined): Promise<void> {
		if (!l?.video || this.#asked.has(l.video)) return;
		const file = l.video;
		this.#asked.add(file);
		try { const r = await fetch(bannerUrl(file)); if (!r.ok) throw new Error(String(r.status)); this.urls[file] = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'video/mp4' })); } catch { /* the still stays */ }
	}
}
export const moving = new Moving();
