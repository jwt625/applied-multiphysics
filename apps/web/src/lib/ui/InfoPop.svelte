<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// "i" icon with a popover that can hold links and longer text: opens under a mouse pointer and stays while the pointer
	// is on either of them; a tap, a click or Enter pins it until the next one on the icon, a tap or click elsewhere, or
	// Escape (popover.ts). Fixed position, so a scrolling pane does not cut it.
	import type { Snippet } from 'svelte';
	import { hover } from './hover.svelte.ts';
	import { follow, keepOpen } from './popover.ts';
	let { label, children }: { label: string; children: Snippet } = $props();
	let open = $state(false);
	let pinned = $state(false);
	let btn = $state<HTMLButtonElement>();
	let box = $state<HTMLDivElement>();
	let pos = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (!open || !btn || !box) return;
		const offPlace = follow(btn, box, (p) => (pos = p)), offKeep = keepOpen(() => [btn, box], close);
		return () => { offPlace(); offKeep(); };
	});
	$effect(() => { if (hover.quiet && !pinned) open = false; });
	$effect(() => () => clearTimeout(timer));

	function enter(e: PointerEvent) { if (e.pointerType === 'mouse' && (open || !hover.quiet)) { clearTimeout(timer); open = true; } }
	/** Mouse only: a finger leaves the icon at the end of every tap, just before the click that pins. The short delay lets
	 *  the pointer cross the gap to the popover. */
	function leave(e: PointerEvent) { if (e.pointerType !== 'mouse') return; clearTimeout(timer); timer = setTimeout(() => { if (!pinned) open = false; }, 200); }
	function close() {
		clearTimeout(timer);
		// the focus does not get lost with the popover
		if (box?.contains(document.activeElement)) btn?.focus({ preventScroll: true });
		open = pinned = false;
	}
	function click() { clearTimeout(timer); if (pinned) close(); else pinned = open = true; }
</script>

<button class="i" class:on={pinned} bind:this={btn} onpointerenter={enter} onpointerleave={leave} onclick={click} aria-label={label} aria-expanded={open}>i</button>
{#if open}
	<div class="pop" bind:this={box} style={pos} role="dialog" tabindex="-1" aria-label={label} onpointerenter={enter} onpointerleave={leave}>{@render children()}</div>
{/if}

<style>
	.i { width: 16px; height: 16px; padding: 0; font: italic 600 11px/14px Georgia, serif; color: var(--ink-2); flex: 0 0 auto; }
	.pop { position: fixed; z-index: 1000; width: min(440px, calc(100vw - 8px)); overflow: auto; padding: 6px 8px; background: var(--pop); color: var(--ink); border: 1px solid var(--border); font: 11px/1.4 var(--sans); box-shadow: 0 2px 8px var(--shadow); user-select: text; }
</style>
