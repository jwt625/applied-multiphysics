<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// "What is new": one page for each version, with its films, from old to new, opened at the oldest. Buttons below it, a finger that goes sideways
	// over it and the left and right arrow keys turn the pages. With more than one page these two keys never close it, not even
	// at the first or last page; only what uses them itself (ownSides in pass-on.ts) keeps them. Nobody has to aim at a button to
	// get rid of it: going on does. A press outside, a key, typed text, another page: all only watched, so each does its own
	// work at the first try. The wheel and a swipe close it from everywhere and go on to the page (pass-on.ts), unless the
	// box itself has more to show that way; so do the keys that scroll, while nothing on the page has the focus. A run that starts and a question of the page
	// (data-asks) close it too. What was under way when the box came is not meant for it. The pointer alone,
	// a click and Tab inside leave it open.
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { beforeNavigate } from '$app/navigation';
	import Card from '../guide/Card.svelte';
	import { bench } from '../guide/bench.svelte';
	import Tool from '../ui/Tool.svelte';
	import { hover } from '../ui/hover.svelte';
	import type { Entry } from './entries';
	import Pages from './Pages.svelte';
	import { NEWS_KEY, later, pagesOf, parseSeen } from './seen';
	import { keyStep, level, moves, passSwipe, passWheel, sideKey, sideways } from './pass-on';
	import { markSeen, notRead, readSeen } from './store';
	let { entries, onclose }: { /** newest first */ entries: readonly Entry[]; onclose: () => void } = $props();
	const top = $derived(entries[0]!), many = $derived(entries.length > 1);
	let at = $state(0), pages = $state<Pages>();
	const inner = () => layer?.querySelector('.in');
	let layer = $state<HTMLDivElement>(), closed = false;
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** ms: a click, a turn of the wheel or a key that came this soon was meant for the page */
	const GUARD = 400;

	/** `unread`: it went before anybody could read it, and comes on another page */
	function close(unread = false) {
		if (closed) return;
		closed = true;
		if (unread) notRead(); else markSeen();
		hover.quiet = false;
		onclose();
	}

	const t0 = performance.now(), young = () => performance.now() - t0 < GUARD;
	// not what was so when the help or the address opened it
	let ran = bench.busy;
	$effect(() => { const now = bench.busy; if (now && !ran) close(performance.now() - t0 < 1000); ran = now; });
	beforeNavigate((n) => { if (!n.willUnload && !young()) close(); });
	onMount(() => {
		hover.quiet = true;
		const outside = (e: Event) => !layer?.contains(e.target as Node | null);
		const press = (e: Event) => { if (!young() && outside(e)) close(); };
		const asks = () => !!document.querySelector('[data-asks]');
		let asked = asks();
		const look = setInterval(() => { const now = asks(); if (now && !asked) close(performance.now() - t0 < 1000); asked = now; }, 100);
		// a wheel that runs on from before, for a second and a half at most, or that scrolls the box
		let turned = -Infinity, kind: '' | 'before' | 'inside' = '';
		const wheel = (e: WheelEvent) => {
			if (!e.isTrusted) return;
			const now = performance.now(), fresh = now - turned > 300 || (kind === 'before' && now - t0 > 1500);
			if (young()) kind = 'before'; else if (fresh) kind = !outside(e) && !e.ctrlKey && moves(inner(), 0, e.deltaY) ? 'inside' : '';
			turned = now;
			if (kind) return;
			if (!outside(e) && !e.ctrlKey) passWheel(e, layer);
			close();
		};
		const touch = (e: TouchEvent) => { if (young() || outside(e)) return; if (many) sideways(e, (way) => pages?.step(way)); passSwipe(e, layer, (dx, dy) => { if (closed || (many && level(dx, dy)) || moves(inner(), 0, dy)) return false; close(); return true; }); };
		// keys held since before, or that have just scrolled the box
		const held = new Set<string>(), scrolled = new Set<string>();
		const key = (e: KeyboardEvent) => {
			// this one is for the box alone: the welcome of the guide behind it takes Escape too
			if (e.key === 'Escape') { if (!closed) e.stopImmediatePropagation(); close(); return; }
			if (young()) { held.add(e.code); return; }
			if (e.repeat && held.has(e.code)) return;
			if (!e.repeat) scrolled.delete(e.code);
			const side = many ? sideKey(e) : 0;
			if (side) { e.preventDefault(); e.stopImmediatePropagation(); pages?.step(side); return; }
			const box = inner(), by = box && (e.target === document.body || e.target === document.documentElement) ? keyStep(e, box.clientHeight) : 0;
			if (by && (scrolled.has(e.code) || moves(box, 0, by))) { scrolled.add(e.code); e.preventDefault(); e.stopImmediatePropagation(); box!.scrollBy({ top: by, behavior: 'instant' }); return; }
			// copies what is marked in the box
			const mark = getSelection();
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && mark && !mark.isCollapsed && layer?.contains(mark.anchorNode)) return;
			if (!/^(Tab|Shift|Control|Alt|AltGraph|Meta|CapsLock|Fn|NumLock)$/.test(e.key) && outside(e)) close();
		};
		// closed, or something newer seen, in another tab
		const stored = (e: StorageEvent) => { const v = e.key === NEWS_KEY ? parseSeen(e.newValue) : null; if (v && !later(top.version, v)) close(); };
		const leave = () => { if (!closed) { if (young()) notRead(); else markSeen(); } };
		// back to this page as the browser kept it
		const back = (e: PageTransitionEvent) => { const v = e.persisted ? readSeen() : null; if (v && !later(top.version, v)) close(); };
		const on = { capture: true, passive: true };
		addEventListener('pointerdown', press, on);
		addEventListener('beforeinput', press, on);
		addEventListener('wheel', wheel, { capture: true, passive: false });
		addEventListener('touchstart', touch, on);
		addEventListener('keydown', key, true);
		addEventListener('storage', stored);
		addEventListener('pagehide', leave);
		addEventListener('pageshow', back);
		return () => { clearInterval(look); removeEventListener('pointerdown', press, true); removeEventListener('beforeinput', press, true); removeEventListener('wheel', wheel, true); removeEventListener('touchstart', touch, true); removeEventListener('keydown', key, true); removeEventListener('storage', stored); removeEventListener('pagehide', leave); removeEventListener('pageshow', back); if (!closed) hover.quiet = false; };
	});
</script>

<div class="news" bind:this={layer} data-news={pagesOf(entries)[at]?.version} role="region" aria-label="What is new" out:fade|global={{ duration: still ? 0 : 200 }}>
	<Pages {entries} bind:this={pages} bind:at onturn={() => inner()?.scrollTo({ top: 0, behavior: 'instant' })} onleave={() => close()}>
		{#snippet wrap(head, rest)}<Card name="whatsnew" {head}>
			{#snippet corner()}<Tool icon="close" name="Close" kind="bare" onclick={() => close()} />{/snippet}
			{@render rest()}
		</Card>{/snippet}
	</Pages>
</div>

<style>
	/* over the bar of the examples page, below opened boxes; while it fades it takes no click (Svelte makes it inert) */
	.news { position: fixed; left: 0; top: 0; width: 0; height: 0; z-index: 50; }
</style>
