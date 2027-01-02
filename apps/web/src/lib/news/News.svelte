<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// "What is new": the newest entry with its films, older missed ones by their titles. Nobody has to aim at a button to
	// get rid of it: going on does. A press outside, a key, typed text, another page: all only watched, so each does its own
	// work at the first try. The wheel and a swipe close it from everywhere and go on to the page (pass-on.ts), unless the
	// box itself has more to show that way; so do the keys that scroll, while nothing on the page has the focus. A run that starts and a question of the page
	// (data-asks) close it too. What was under way when the box came is not meant for it. The pointer alone,
	// a click and Tab inside leave it open.
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Card from '../guide/Card.svelte';
	import Films from '../guide/Films.svelte';
	import { guideAgain } from '../guide/again';
	import { bench } from '../guide/bench.svelte';
	import Tool from '../ui/Tool.svelte';
	import { hover } from '../ui/hover.svelte';
	import type { Entry, Item } from './entries';
	import { NEWS_KEY, later, parseSeen } from './seen';
	import { keyStep, moves, passSwipe, passWheel } from './pass-on';
	import { markSeen, notRead, readSeen } from './store';
	let { entries, onclose }: { /** newest first */ entries: readonly Entry[]; onclose: () => void } = $props();
	const top = $derived(entries[0]!);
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
	function go(to: NonNullable<Item['to']>) {
		close();
		if (!('open' in to)) return;
		if (to.open === 'guide') guideAgain(page.route.id === '/');
		else document.querySelector<HTMLButtonElement>('header [aria-label="Settings"]')?.click();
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
		const inner = () => layer?.querySelector('.in');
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
		const touch = (e: TouchEvent) => { if (!young() && !outside(e)) passSwipe(e, layer, (_, dy) => { if (closed || moves(inner(), 0, dy)) return false; close(); return true; }); };
		// keys held since before, or that have just scrolled the box
		const held = new Set<string>(), scrolled = new Set<string>();
		const key = (e: KeyboardEvent) => {
			// this one is for the box alone: the welcome of the guide behind it takes Escape too
			if (e.key === 'Escape') { if (!closed) e.stopImmediatePropagation(); close(); return; }
			if (young()) { held.add(e.code); return; }
			if (e.repeat && held.has(e.code)) return;
			if (!e.repeat) scrolled.delete(e.code);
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

<div class="news" bind:this={layer} data-news={top.version} role="region" aria-label="What is new" out:fade|global={{ duration: still ? 0 : 200 }}>
	<Card name="whatsnew">
		{#snippet head()}<b>{top.title}</b><span class="dim">New in version {top.version}, {top.date}</span>{/snippet}
		{#snippet corner()}<Tool icon="close" name="Close" kind="bare" onclick={() => close()} />{/snippet}
		<Films dir="new" rows files={top.items.map((x) => x.film ?? '')}>
			{#snippet text(i)}{@const x = top.items[i]!}<h3>{x.title}</h3><p>{x.text}</p>{#if x.to}{#if 'page' in x.to}<a href={resolve(x.to.page as '/')} data-sveltekit-reload onclick={() => close()}>{x.to.name}</a>{:else}<button type="button" class="link" onclick={() => go(x.to!)}>{x.to.name}</button>{/if}{/if}{/snippet}
		</Films>
		{#if entries.length > 1}<ul aria-label="Before that">{#each entries.slice(1, 6) as e (e.version)}<li><span class="dim">{e.version}</span> {e.title}</li>{/each}</ul>{/if}
		<div class="foot"><a href="https://github.com/jwt625/applied-multiphysics/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer" onclick={() => close()}>All changes</a></div>
	</Card>
</div>

<style>
	/* over the bar of the examples page, below opened boxes; while it fades it takes no click (Svelte makes it inert) */
	.news { position: fixed; left: 0; top: 0; width: 0; height: 0; z-index: 50; }
	.dim { color: var(--note-dim); font-size: 12px; }
	h3 { margin: 0; font-size: 14px; line-height: 20px; font-weight: 600; }
	p { margin: 0 0 2px; font-size: 12px; line-height: 16px; color: var(--ink-2); }
	a, .link { font-size: 12px; line-height: 20px; color: var(--accent-tag); }
	.link { height: auto; padding: 0; border: 0; background: none; text-align: left; }
	a:hover, .link:hover { text-decoration: underline; }
	ul { margin: 0 0 8px; padding: 0; list-style: none; font-size: 12px; line-height: 18px; }
	.foot { text-align: right; line-height: 20px; }
</style>
