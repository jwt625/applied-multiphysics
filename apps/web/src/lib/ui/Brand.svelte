<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Mark and name of the page header. The mark is mark.svg, the one source of the favicon and its PNG sizes too
	// (scripts/brand-icons.ts). Plain markup: works on pages without script.
	import mark from './mark.svg?raw';
	let { name }: { name: string } = $props();
</script>

<span class="bm"><span class="m" aria-hidden="true">{@html mark}</span><span class="n">{name}</span></span>

<style>
	.bm { display: flex; align-items: flex-start; gap: 6px; height: 16px; line-height: 16px; white-space: nowrap; }
	.m { flex: none; line-height: 0; }
	.m :global(svg) { display: block; }
	@media (max-width: 760px) { .bm { gap: 4px; } }
</style>
