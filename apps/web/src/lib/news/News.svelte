<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// "What is new": one page for each version, with its films, opened at the newest. Buttons below it, a finger that goes sideways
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
	import { asset, resolve } from '$app/paths';
	import { page } from '$app/state';
	import Card from '../guide/Card.svelte';
	import Films from '../guide/Films.svelte';
	import { guideAgain } from '../guide/again';
	import { bench } from '../guide/bench.svelte';
	import Tool from '../ui/Tool.svelte';
	import { hover } from '../ui/hover.svelte';
	import type { Entry, Item } from './entries';
	import { NEWS_KEY, later, parseSeen } from './seen';
	import { keyStep, level, moves, ownSides, passSwipe, passWheel, sideways } from './pass-on';
	import { markSeen, notRead, readSeen } from './store';
	let { entries, onclose }: { /** newest first */ entries: readonly Entry[]; onclose: () => void } = $props();
	const top = $derived(entries[0]!), many = $derived(entries.length > 1);
	/** the version shown, 0 = the newest */
	let at = $state(0);
	function turn(to: number) {
		if (to < 0 || to >= entries.length || to === at) return;
		at = to;
		inner()?.scrollTo({ top: 0, behavior: 'instant' });
	}
	const inner = () => layer?.querySelector('.in');
	/** the stills of the pages beside this one are there when they are opened */
	$effect(() => { for (const e of [entries[at + 1], entries[at - 1]]) for (const x of e?.items ?? []) if (x.film) new Image().src = asset(`previews/new/${x.film}.webp` as Parameters<typeof asset>[0]); });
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
		const touch = (e: TouchEvent) => { if (young() || outside(e)) return; if (many) sideways(e, (way) => turn(at + way)); passSwipe(e, layer, (dx, dy) => { if (closed || (many && level(dx, dy)) || moves(inner(), 0, dy)) return false; close(); return true; }); };
		// keys held since before, or that have just scrolled the box
		const held = new Set<string>(), scrolled = new Set<string>();
		const key = (e: KeyboardEvent) => {
			// this one is for the box alone: the welcome of the guide behind it takes Escape too
			if (e.key === 'Escape') { if (!closed) e.stopImmediatePropagation(); close(); return; }
			if (young()) { held.add(e.code); return; }
			if (e.repeat && held.has(e.code)) return;
			if (!e.repeat) scrolled.delete(e.code);
			const side = many && /^Arrow(Left|Right)$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !ownSides(e.target);
			if (side) { e.preventDefault(); e.stopImmediatePropagation(); turn(at + (e.key === 'ArrowRight' ? 1 : -1)); return; }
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

<div class="news" bind:this={layer} data-news={entries[at]?.version} role="region" aria-label="What is new" out:fade|global={{ duration: still ? 0 : 200 }}>
	<Card name="whatsnew">
		{#snippet head()}<div class="stack">{#each entries as e, k (e.version)}<div class:off={k !== at}><b>{e.title}</b><span class="dim">New in version {e.version}, {e.date}</span></div>{/each}</div>{/snippet}
		{#snippet corner()}<Tool icon="close" name="Close" kind="bare" onclick={() => close()} />{/snippet}
		<div class="stack">{#each entries as e, k (e.version)}<div class:off={k !== at}><Films dir="new" rows shown={k === at} files={e.items.map((x) => x.film ?? '')}>
			{#snippet text(i)}{@const x = e.items[i]!}<h3>{x.title}</h3><p>{x.text}</p>{#if x.to}{#if 'page' in x.to}<a href={resolve(x.to.page as '/')} data-sveltekit-reload onclick={() => close()}>{x.to.name}</a>{:else}<button type="button" class="link" onclick={() => go(x.to!)}>{x.to.name}</button>{/if}{/if}{/snippet}
		</Films></div>{/each}</div>
		<div class="foot">{#if many}<div class="turn" role="group" aria-label="Versions">
			<button type="button" aria-label="Newer version" aria-disabled={at === 0} onclick={() => turn(at - 1)}>‹</button><span>{at + 1} of {entries.length}</span><button type="button" aria-label="Older version" aria-disabled={at === entries.length - 1} onclick={() => turn(at + 1)}>›</button>
			<button type="button" class="link" class:off={at === 0} onclick={() => turn(0)}>Newest</button>
		</div>{/if}<a href="https://github.com/jwt625/applied-multiphysics/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer" onclick={() => close()}>All changes</a></div>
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
	/* all pages lie in one place, so the box has the size of the largest and the buttons stay under the pointer */
	.stack { display: grid; }
	.stack > div { grid-area: 1 / 1; min-width: 0; }
	.off { visibility: hidden; }
	.foot { display: flex; align-items: center; justify-content: flex-end; min-height: 24px; line-height: 20px; }
	.turn { display: flex; align-items: center; gap: 8px; margin-right: auto; font-size: 12px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
	.turn > button:not(.link) { width: 32px; height: 24px; padding: 0; font-size: 14px; line-height: 20px; }
	.turn > [aria-disabled='true'] { opacity: 0.4; cursor: default; }
	@media (max-width: 760px) { .turn > button:not(.link) { width: 40px; height: 32px; } }
</style>
