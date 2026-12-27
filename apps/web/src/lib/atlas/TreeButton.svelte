<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Opens the tree beside the page on a phone; wider windows have the strip of the panel.
	import { side as materials } from './side.svelte';
	let { side = materials, id = 'materials-list-button', label = 'Materials list' }: { side?: { over: boolean }; id?: string; label?: string } = $props();
</script>

<button {id} class="t" class:on={side.over} aria-expanded={side.over} onclick={() => (side.over = !side.over)}>{label}</button>

<style>
	.t { display: none; flex: none; }
	@media (max-width: 599px) { .t { display: block; } }
</style>
