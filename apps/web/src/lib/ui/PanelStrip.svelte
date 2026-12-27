<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One 24 px strip at the left edge for all hidden side panels of a page: below each other, each with its icon and its
	// upright name. In a low window the names give way and the icons stay; the tooltip has the full name.
	import Icon from '../icons/Icon.svelte';
	let { items }: { items: ReadonlyArray<{ name: string; show: () => void }> } = $props();
</script>

{#if items.length}
	<div class="folded" role="group" aria-label="Hidden panels">
		{#each items as x (x.name)}<button data-panel={x.name} aria-label="Show {x.name}" aria-expanded="false" data-tip="Show {x.name}" onclick={x.show}><span class="ic"><Icon name="panel-left" /></span><span class="nm">{x.name}</span></button>{/each}
	</div>
{/if}

<style>
	.folded { flex: 0 0 24px; display: flex; flex-direction: column; min-height: 0; overflow: hidden; background: var(--surface); border-right: 1px solid var(--line); }
	button { flex: 0 1 auto; min-height: 24px; height: auto; width: 100%; display: flex; flex-direction: column; align-items: center; padding: 0; border: 0; border-bottom: 1px solid var(--line); background: transparent; color: var(--ink-2); overflow: hidden; }
	button:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
	.ic { flex: none; height: 23px; display: inline-flex; align-items: center; }
	.nm { flex: 0 1 auto; min-height: 0; margin: 6px 0 8px; writing-mode: vertical-rl; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
