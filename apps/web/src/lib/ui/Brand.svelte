<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Mark and name of the page headers. The mark is mark.svg, the one source of the favicon and its PNG sizes too
	// (scripts/brand-icons.ts). Plain markup: works on pages without script.
	import mark from './mark.svg?raw';
	/** `compact`: only the mark below 760 px */
	let { name, compact = false }: { name: string; compact?: boolean } = $props();
</script>

<span class="bm" class:compact><span class="m" aria-hidden="true">{@html mark}</span><span class="n">{name}</span></span>

<style>
	/* odd height: centred in the headers (33 and 29 px inside their border) the mark lands on whole pixels */
	.bm { display: flex; align-items: flex-start; gap: 6px; height: 17px; line-height: 17px; white-space: nowrap; }
	.m { flex: none; line-height: 0; }
	.m :global(svg) { display: block; }
	@media (max-width: 760px) {
		.bm { gap: 4px; }
		.compact .n { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
	}
</style>
