<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Frame of the list and the material pages: header, tree, content. The tree stays in place from page to page.
	import { onMount } from 'svelte';
	import AtlasHeader from '../../lib/atlas/AtlasHeader.svelte';
	import MaterialTree from '../../lib/atlas/MaterialTree.svelte';
	import { side } from '../../lib/atlas/side.svelte';
	import Splitter from '../../lib/ui/Splitter.svelte';
	import Tip from '../../lib/ui/Tip.svelte';
	let { data, children } = $props();
	onMount(() => side.restore());
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') side.over = false; }} />
<Tip />
<div class="atlas">
	<AtlasHeader />
	<div class="main">
		{#if side.over}<button class="back" aria-label="Close the material tree" onclick={() => (side.over = false)}></button>{/if}
		<div class="side" class:shut={!side.open} class:over={side.over} style:--w="{side.width}px"><MaterialTree nodes={data.nodes} /></div>
		{#if side.open}<div class="split"><Splitter dir="col" label="Material tree width" onmove={side.resize} /></div>{/if}
		<div class="page">{@render children()}</div>
	</div>
</div>

<style>
	.atlas { height: 100%; display: flex; flex-direction: column; min-width: 0; }
	.main { position: relative; flex: 1; min-height: 0; display: flex; }
	.side { width: var(--w); flex: none; min-height: 0; display: flex; }
	.side.shut { display: none; }
	.split { display: flex; }
	.page { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
	.back { display: none; }
	@media (max-width: 760px) {
		.side, .side.shut { display: none; }
		.side.over { display: flex; position: absolute; inset: 0 auto 0 0; width: min(300px, 85vw); z-index: 80; border-right: 1px solid var(--border); box-shadow: 6px 0 18px rgba(0, 0, 0, 0.55); }
		.back { display: block; position: absolute; inset: 0; z-index: 79; width: 100%; height: auto; padding: 0; border: 0; background: rgba(0, 0, 0, 0.5); }
		.back:hover:not(:disabled) { background: rgba(0, 0, 0, 0.5); }
		.split { display: none; }
	}
</style>
