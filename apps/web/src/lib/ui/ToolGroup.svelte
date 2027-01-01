<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Buttons that belong together, joined. `fold`: in a narrow view the group is one button that opens them.
	import type { Snippet } from 'svelte';
	import type { IconName } from '../icons/map';
	import PopTool from './PopTool.svelte';
	let { name, icon, fold = false, word = '', on = false, children }: { name: string; icon: IconName; fold?: boolean; /** also written beside the buttons */ word?: string; /** one of them is on */ on?: boolean; children: Snippet } = $props();
</script>

<div class="seg icons" role="group" aria-label={name}>
	{#if fold}<PopTool {icon} {name} {word} {on}><div class="seg icons">{@render children()}</div></PopTool>{:else}{#if word}<span class="word" aria-hidden="true">{word}</span>{/if}{@render children()}{/if}
</div>

<style>
	.word { display: inline-flex; align-items: center; height: var(--ctl); padding: 0 6px; border: 1px solid var(--border); color: var(--ink-2); font-size: 12px; }
</style>
