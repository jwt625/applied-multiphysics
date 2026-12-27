<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Opens the material tree on a phone; wider windows have the hide button of the panel.
	import { side } from './side.svelte';
</script>

<button class="t" class:on={side.over} aria-expanded={side.over} onclick={() => (side.over = !side.over)}>Materials list</button>

<style>
	.t { display: none; flex: none; }
	@media (max-width: 760px) { .t { display: block; } }
</style>
