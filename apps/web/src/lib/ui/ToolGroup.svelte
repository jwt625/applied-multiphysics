<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Buttons that belong together, joined. `fold`: in a narrow view the group is one button that opens them.
	import type { Snippet } from 'svelte';
	import type { IconName } from '../icons/map';
	import PopTool from './PopTool.svelte';
	let { name, icon, fold = false, on = false, children }: { name: string; icon: IconName; fold?: boolean; /** one of them is on */ on?: boolean; children: Snippet } = $props();
</script>

<div class="seg icons" role="group" aria-label={name}>
	{#if fold}<PopTool {icon} {name} {on}><div class="seg icons">{@render children()}</div></PopTool>{:else}{@render children()}{/if}
</div>
