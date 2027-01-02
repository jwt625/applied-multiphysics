<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// On every page: shows "What is new" once to a visitor who has missed it, and when the help or the address (#whats-new)
	// asks for it. By itself it comes only in a calm moment: page drawn, nothing solved, nothing asked or open, nobody typing or
	// scrolling. After the last step of the guide it waits for that moment; on another page it gives up after a while and comes on the next.
	import { onMount, untrack, type Component } from 'svelte';
	import { asset } from '$app/paths';
	import { navigating, page } from '$app/state';
	import { bench, news } from '../guide/bench.svelte';
	import { pageOf } from '../guide/steps';
	import { guideFor, readGuide } from '../guide/store';
	import { ENTRIES, type Entry } from './entries';
	import { PANEL_ID, calmPage, pagesOf } from './seen';
	import { missedHere, readSeen } from './store';

	let News = $state.raw<Component<{ entries: readonly Entry[]; onclose: () => void }> | null>(null), entries = $state.raw<readonly Entry[]>([]);
	let acted = 0, timer: ReturnType<typeof setInterval> | undefined;
	const due = (ended: boolean) => (!calmPage(page.route.id) || guideFor(pageOf(page.route.id, location.search, location.hash)) ? [] : missedHere(ended));
	const calm = (ms: number) => performance.now() - acted > ms && document.visibilityState === 'visible' && !bench.busy && !navigating.to
		&& !document.querySelector('dialog[open], [role="dialog"], [role="menu"], .menu:not(button), button.back, [data-asks], [data-new-version]') && !document.activeElement?.matches('input, textarea, select, [contenteditable]');
	/** the stills are there before the box is, so it opens whole; on a very slow connection it does not wait for ever */
	const stills = (e: Entry | undefined) => Promise.race([new Promise((r) => setTimeout(r, 5000)), Promise.all((e?.items ?? []).map((x) => { if (!x.film) return null; const i = new Image(); i.src = asset(`previews/new/${x.film}.webp` as Parameters<typeof asset>[0]); return i.decode().catch(() => null); }))]);
	async function open(list: readonly Entry[], still = () => true) {
		try { News ??= (await import('./News.svelte')).default; } catch { return; /* no connection */ }
		if (!list.length) return;
		await stills(pagesOf(list)[0]);
		if (still()) { entries = list; news.open = true; }
	}
	/** asked for: the box, or on the About page the place where the same pages stand */
	function ask() {
		const here = document.getElementById(PANEL_ID);
		if (here) here.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); else void open(ENTRIES);
	}
	function wait(ended: boolean) {
		clearInterval(timer);
		if (news.open || !due(ended).length) return;
		// the guide was just ended, here or by opening this page: a longer pause
		const ms = ended || (readSeen() === null && readGuide()?.at === 'done') ? 2000 : 600;
		let left = ended ? Infinity : 15000;
		timer = setInterval(() => {
			if (document.visibilityState === 'visible') left -= 200;
			if (left < 0 || news.open) { clearInterval(timer); return; }
			if (!calm(ms)) return;
			clearInterval(timer);
			// looked at again: another tab may have shown it meanwhile
			void open(due(ended), () => calm(ms));
		}, 200);
	}
	onMount(() => {
		const act = () => { acted = performance.now(); }, on = { capture: true, passive: true }, kinds = ['pointerdown', 'wheel', 'keydown', 'touchmove'] as const;
		for (const k of kinds) addEventListener(k, act, on);
		const asked = () => location.hash === `#${PANEL_ID}`;
		const hash = () => { if (asked()) ask(); };
		addEventListener('hashchange', hash);
		if (asked()) hash(); else wait(false);
		return () => { clearInterval(timer); for (const k of kinds) removeEventListener(k, act, true); removeEventListener('hashchange', hash); };
	});
	$effect(() => { if (news.ask) untrack(() => { clearInterval(timer); ask(); }); });
	$effect(() => { if (news.ended) untrack(() => wait(true)); });
</script>

{#if news.open && News}<News {entries} onclose={() => (news.open = false)} />{/if}
