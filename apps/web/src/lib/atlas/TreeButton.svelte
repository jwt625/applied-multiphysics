<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	import { side } from './side.svelte';
</script>

<button class="t" class:on={side.open} class:over={side.over} aria-label="Material tree" onclick={side.toggle} data-tip="Show or hide the material tree">Tree</button>

<style>
	.t { flex: none; }
	@media (max-width: 760px) { .t.on:not(.over) { background: var(--surface-3); border-color: var(--border); color: var(--ink); } }
</style>
