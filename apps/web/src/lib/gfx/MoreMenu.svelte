<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Menu of the less used 3D view switches: grid, projection, section, camera saved with the picture. Stays open while
	// switches are set; closes like every opened box of the page (popover.ts). The button is lit while one of them is on.
	import { follow, keepOpen } from '../ui/popover.ts';

	export interface MoreItem { label: string; tip: string; on?: boolean; run: () => void }
	let { items }: { items: MoreItem[] } = $props();
	let open = $state(false);
	let btn = $state<HTMLButtonElement>();
	let box = $state<HTMLDivElement>();
	let pos = $state('');
	const lit = $derived(items.filter((x) => x.on).map((x) => x.label));

	function close() {
		if (box?.contains(document.activeElement)) btn?.focus({ preventScroll: true });
		open = false;
	}
	$effect(() => {
		if (!open || !btn || !box) return;
		const offPlace = follow(btn, box, (p) => (pos = p)), offKeep = keepOpen(() => [btn, box], close);
		return () => { offPlace(); offKeep(); };
	});
</script>

<button bind:this={btn} class:on={open || lit.length > 0} aria-expanded={open} data-tip={open ? undefined : `${items.map((x) => x.label).join(', ')}${lit.length ? `. On: ${lit.join(', ')}` : ''}`} onclick={() => (open ? close() : (open = true))}>More</button>
{#if open}
	<div class="menu" bind:this={box} style={pos} role="group" aria-label="More view tools">
		{#each items as x (x.label)}
			<button class:on={x.on} aria-pressed={x.on === undefined ? undefined : x.on} data-tip={x.tip} onclick={() => { x.run(); if (x.on === undefined) close(); }}>{x.label}</button>
		{/each}
	</div>
{/if}

<style>
	.menu { position: fixed; z-index: 1000; display: flex; flex-direction: column; min-width: 120px; overflow: auto; background: var(--pop); border: 1px solid var(--border); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5); }
	.menu button { text-align: left; border: 0; }
</style>
