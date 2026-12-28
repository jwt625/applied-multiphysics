<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Hides a panel or brings it back; the same button in both states, so the keyboard focus stays on it.
	import Icon from '../icons/Icon.svelte';
	let { name, at, shut, ontoggle }: { name: string; at: 'left' | 'right' | 'bottom'; shut: boolean; ontoggle: () => void } = $props();
	const text = $derived(`${shut ? 'Show' : 'Hide'} ${name}`);
</script>

<button class="hide at-{at}" data-panel={name} aria-label={text} aria-expanded={!shut} data-tip={text} onclick={ontoggle}><Icon name={at === 'bottom' ? 'panel-bottom' : 'panel-left'} /></button>

<style>
	button.hide { width: 24px; height: 23px; padding: 0; border: 0; margin-left: auto; flex: none; display: inline-flex; align-items: center; justify-content: center; background: transparent; color: var(--ink-2); }
	/* the small buttons of the head stand right beside it */
	:global(.folds) + button.hide { margin-left: 0; }
	button.hide:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
	.at-right :global(svg) { transform: scaleX(-1); }
	@media (max-width: 760px) { button.hide { display: none; } }
</style>
