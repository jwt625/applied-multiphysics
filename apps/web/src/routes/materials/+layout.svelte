<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Frame of the list and the material pages: header, tree, content. The tree stays in place from page to page.
	import { onMount } from 'svelte';
	import MaterialTree from '../../lib/atlas/MaterialTree.svelte';
	import { side } from '../../lib/atlas/side.svelte';
	import PaneHead from '../../lib/ui/PaneHead.svelte';
	import PaneSplitter from '../../lib/ui/PaneSplitter.svelte';
	import Tip from '../../lib/ui/Tip.svelte';
	import TopBar from '../../lib/ui/TopBar.svelte';
	let { data, children } = $props();
	const panes = side.panes;
	onMount(() => panes.restore());
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') side.over = false; }} />
<Tip />
<div class="atlas">
	<TopBar page="materials" />
	<div class="main">
		{#if side.over}<button class="back" aria-label="Close the material tree" onclick={() => (side.over = false)}></button>{/if}
		<section class="pane side" class:shut={panes.shut.tree} class:over={side.over} style:--w="{Math.min(side.max, panes.size.tree)}px" aria-label="Materials list">
			<PaneHead name="Materials" shut={panes.shut.tree} ontoggle={() => panes.toggle('tree')} />
			<MaterialTree nodes={data.nodes} />
		</section>
		{#if !panes.shut.tree}<PaneSplitter dir="col" label="Resize Materials" size={Math.min(side.max, panes.size.tree)} min={panes.min.tree} max={side.max} onsize={(px) => panes.set('tree', px, side.max)} onreset={() => panes.reset('tree')} onend={panes.save} />{/if}
		<div class="page">{@render children()}</div>
	</div>
</div>

<style>
	.atlas { height: 100%; display: flex; flex-direction: column; min-width: 0; }
	.main { position: relative; flex: 1; min-height: 0; display: flex; }
	.side { flex: 0 0 var(--w); }
	.side.shut { border-right: 1px solid var(--line); }
	.page { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
	.back { display: none; }
	@media (max-width: 760px) {
		.side, .side.shut { display: none; }
		.side.over { display: flex; position: absolute; inset: 0 auto 0 0; width: min(300px, 85vw); z-index: 80; border-right: 1px solid var(--border); box-shadow: 6px 0 18px rgba(0, 0, 0, 0.55); }
		.back { display: block; position: absolute; inset: 0; z-index: 79; width: 100%; height: auto; padding: 0; border: 0; background: rgba(0, 0, 0, 0.5); }
		.back:hover:not(:disabled) { background: rgba(0, 0, 0, 0.5); }
		.main > :global(.sp) { display: none; }
	}
</style>
