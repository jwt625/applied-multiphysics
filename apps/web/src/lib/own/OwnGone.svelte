<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A model of the visitor that cannot be opened: why, its text as a file, and the way on.
	import { resolve } from '$app/paths';
	import TopBar from '../ui/TopBar.svelte';
	import { saveFile } from './files';
	let { reason, raw = '' }: { reason: string; raw?: string } = $props();
</script>

<div class="none">
	<TopBar page="workbench" />
	<main>
		<h1 class="title">This model cannot be opened</h1>
		<p>{reason}</p>
		<p>{#if raw}<button onclick={() => saveFile('model.yaml', raw)}>Download its text</button>{/if} <a class="btn" href={resolve('/workbench')} data-sveltekit-reload>Workbench</a> <a class="btn" href={resolve('/')} data-sveltekit-reload>All examples</a></p>
	</main>
</div>

<style>
	.none { height: 100%; display: flex; flex-direction: column; }
	main { padding: 16px 12px; }
	p { margin: 8px 0 0; }
</style>
