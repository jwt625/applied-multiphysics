<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// "i" icon with a popover that can hold links and longer text (Tip.svelte shows plain text and cannot be entered):
	// opens on hover or focus, stays while the pointer is on it, a click pins it until Escape, a click outside or a
	// second click. Fixed position, so a scrolling pane does not cut it.
	import type { Snippet } from 'svelte';
	let { label, children }: { label: string; children: Snippet } = $props();
	let open = $state(false);
	let pinned = $state(false);
	let btn = $state<HTMLButtonElement>();
	let box = $state<HTMLDivElement>();
	let pos = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (!open || !btn || !box) return;
		const place = () => {
			const r = btn!.getBoundingClientRect(), w = box!.offsetWidth, h = box!.offsetHeight;
			const below = r.bottom + 4 + h <= innerHeight || r.top < innerHeight - r.bottom;
			const top = below ? r.bottom + 4 : Math.max(4, r.top - 4 - h);
			pos = `left: ${Math.max(4, Math.min(r.left, innerWidth - w - 4))}px; top: ${top}px; max-height: ${below ? innerHeight - top - 4 : r.top - 8}px`;
		};
		place();
		const away = (e: PointerEvent) => { if (!btn!.contains(e.target as Node) && !box!.contains(e.target as Node)) close(); };
		const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
		addEventListener('resize', place);
		document.addEventListener('pointerdown', away, true);
		document.addEventListener('keydown', key);
		return () => { removeEventListener('resize', place); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key); };
	});
	$effect(() => () => clearTimeout(timer));

	function enter(e: PointerEvent) { if (e.pointerType === 'mouse') { clearTimeout(timer); open = true; } }
	/** a short delay lets the pointer cross the gap to the popover */
	function leave() { clearTimeout(timer); if (!pinned) timer = setTimeout(() => (open = false), 200); }
	function close() { open = false; pinned = false; }
	function click() { if (pinned) close(); else { pinned = true; open = true; } }
</script>

<button class="i" class:on={pinned} bind:this={btn} onpointerenter={enter} onpointerleave={leave} onclick={click} aria-label={label} aria-expanded={open}>i</button>
{#if open}
	<div class="pop" bind:this={box} style={pos} role="dialog" tabindex="-1" aria-label={label} onpointerenter={enter} onpointerleave={leave}>{@render children()}</div>
{/if}

<style>
	.i { width: 16px; height: 16px; padding: 0; font: italic 600 11px/14px Georgia, serif; color: var(--ink-2); flex: 0 0 auto; }
	.pop { position: fixed; z-index: 1000; width: min(440px, calc(100vw - 8px)); overflow: auto; padding: 6px 8px; background: var(--pop); color: var(--ink); border: 1px solid var(--border); font: 11px/1.4 var(--sans); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5); user-select: text; }
</style>
