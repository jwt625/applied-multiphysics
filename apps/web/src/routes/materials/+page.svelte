<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	import MaterialList from '../../lib/atlas/MaterialList.svelte';
	let { data } = $props();
</script>

<svelte:head>
	<title>Materials | applied-multiphysics</title>
	<meta name="description" content="Published material properties with source, sample, method and conditions of every value: optical, thermal, mechanical, electrical. Open data, CSV and YAML." />
</svelte:head>
<MaterialList materials={data.materials} />
