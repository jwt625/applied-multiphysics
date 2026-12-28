<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Physics of a model in full words, one per line in coupling order, with the name of each coupling between them.
	import Icon from './Icon.svelte';
	import { physicsSteps } from './map';
	let { physics, couplings, names = false }: { /** on one line without the icons of the physics, beside a picture that shows them */ names?: boolean; physics: readonly string[]; couplings?: ReadonlyArray<{ type: string; from: string; to: string }> } = $props();
	const steps = $derived(physicsSteps(physics, couplings));
</script>

<div class="ph" class:names>
	{#each steps as p (p.type)}
		{#if p.link}<span class="k" class:both={p.link.icon === 'couple-both'}><Icon name={p.link.icon} /></span><span class="cp">{p.link.label}</span>{/if}
		{#if !names}<Icon name={p.icon} />{/if}<span>{p.full}</span>
	{/each}
</div>

<style>
	.ph { display: grid; grid-template-columns: 16px 1fr; column-gap: 7px; row-gap: 2px; align-items: center; }
	.names { display: flex; flex-wrap: wrap; column-gap: 6px; }
	.k { display: flex; justify-content: center; height: 12px; align-items: center; color: var(--ink-3); transform: rotate(90deg); }
	.names .k { transform: none; }
	.cp { color: var(--ink-3); }
</style>
