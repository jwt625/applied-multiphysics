<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Served by the host for every unknown address under /materials (404.html of the folder). No script: the address in
	// the browser is not one of a page.
	import { resolve } from '$app/paths';
	import AtlasHeader from '../../../lib/atlas/AtlasHeader.svelte';
</script>

<svelte:head><title>Not found | Materials | applied-multiphysics</title><meta name="robots" content="noindex" /></svelte:head>
<div class="page">
	<AtlasHeader />
	<main>
		<h1>No material at this address</h1>
		<p><a href={resolve('/materials')}>All materials</a></p>
	</main>
</div>

<style>
	.page { height: 100%; display: flex; flex-direction: column; }
	main { padding: 16px 12px; }
	h1 { margin: 0 0 8px; font-size: 14px; font-weight: 600; }
	p { margin: 0; }
</style>
