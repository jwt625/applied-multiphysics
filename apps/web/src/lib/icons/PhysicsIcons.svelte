<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Physics of a model at a glance: icons in coupling order with arrows between coupled ones.
	import Icon from './Icon.svelte';
	import { physicsSteps } from './map';
	let { physics, couplings }: { physics: readonly string[]; couplings?: ReadonlyArray<{ type: string; from: string; to: string }> } = $props();
	const steps = $derived(physicsSteps(physics, couplings));
</script>

<span class="pi">
	{#each steps as p (p.type)}
		{#if p.link}<span class="ar"><Icon name={p.link.icon} /></span>{/if}<Icon name={p.icon} label={p.full} />
	{/each}
</span>

<style>
	.pi { display: inline-flex; align-items: center; gap: 3px; min-width: 0; color: var(--ink); }
	.ar { display: inline-flex; color: var(--ink-3); }
</style>
