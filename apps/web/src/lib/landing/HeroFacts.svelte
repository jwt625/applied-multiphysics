<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Facts of a model shown large on the examples page: what the hover card of its card says, with the size of the solved
	// model and the solve time.
	import { fmt } from '../gfx/ticks';
	import Icon from '../icons/Icon.svelte';
	import { DIMENSIONS } from '../icons/map';
	import type { CatalogEntry } from '../library/catalog';
	import ModelFacts from '../library/ModelFacts.svelte';
	import type { BannerItem } from './banner';
	let { entry, item }: { entry: CatalogEntry; item: BannerItem } = $props();
</script>

<ModelFacts {entry}>
	{#snippet more()}
		<dt>Model</dt><dd><span class="dim3"><Icon name={DIMENSIONS[entry.dimension].icon} />{DIMENSIONS[entry.dimension].full}</span>, {item.run.unknowns.toLocaleString('en-US')} unknowns, <span data-tip="Elements of the solved mesh. The cards of the library count the cells before the solve.">{item.run.cells.toLocaleString('en-US')} elements</span></dd>
		<dt>Solve time</dt><dd>{fmt(item.run.ms / 1000, 2)} s <span class="dim">in the browser, on the computer that made the pictures, {item.date}</span></dd>
	{/snippet}
</ModelFacts>

<style>
	.dim { color: var(--ink-3); }
	.dim3 { display: inline-flex; align-items: center; gap: 5px; vertical-align: top; }
</style>
