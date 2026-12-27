<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	import MaterialPage from '../../../lib/atlas/MaterialPage.svelte';
	let { data } = $props();
</script>

<svelte:head>
	<title>{data.material.name} | Materials | applied-multiphysics</title>
	<meta name="description" content="{data.material.name}: {data.material.values} published values from {data.material.sources} sources, with sample, method, conditions and citation." />
</svelte:head>
{#key data.material.id}<MaterialPage material={data.material} />{/key}
