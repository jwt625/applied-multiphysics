<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// "What is new" as a part of the About page: the same pages as in the box (Pages.svelte), but it takes nothing from the page
	// and never closes. The arrow keys turn only while the focus is in it, a finger only on it. Reading it marks nothing as
	// seen. Its films are fetched when it comes near the window. The help leads here while this page is open (NewsHost.svelte).
	import { onMount } from 'svelte';
	import { ENTRIES } from './entries';
	import Pages from './Pages.svelte';
	import { sideKey, sideways } from './pass-on';
	import { PANEL_ID } from './seen';
	let box = $state<HTMLElement>(), near = $state(false), pages = $state<Pages>(), at = $state(0);
	onMount(() => {
		const look = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) { near = true; look.disconnect(); } }, { rootMargin: '200px' });
		look.observe(box!);
		const key = (e: KeyboardEvent) => { const way = ENTRIES.length > 1 ? sideKey(e) : 0; if (way) { e.preventDefault(); pages?.step(way); } };
		const touch = (e: TouchEvent) => sideways(e, (way) => pages?.step(way));
		box!.addEventListener('keydown', key);
		box!.addEventListener('touchstart', touch, { passive: true });
		return () => { look.disconnect(); box?.removeEventListener('keydown', key); box?.removeEventListener('touchstart', touch); };
	});
</script>

<h2 class="sect" id={PANEL_ID}>What is new</h2>
<div class="panel" bind:this={box}>
	<Pages entries={ENTRIES} live={near} bind:this={pages} bind:at>
		{#snippet wrap(head, rest)}<div class="head" aria-live="polite">{@render head()}</div>{@render rest()}{/snippet}
	</Pages>
</div>

<style>
	.sect { margin: 24px 0 4px; }
	.panel { --note-dim: var(--ink-3); --note: var(--surface-3); margin-top: 6px; padding: 12px 14px 10px; background: var(--surface); border: 1px solid var(--line); }
	/* films of one size on every page, so that none stands in an empty place */
	@media (min-width: 561px) { .panel :global(.films) { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
	.head :global(b) { display: block; font-size: 14px; line-height: 20px; }
</style>
