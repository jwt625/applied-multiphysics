<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Title of a page section that folds what is under it. The whole row is the button; links and buttons placed in the
	// row keep their own click when they lie above it (z-index). The row is the nearest positioned element.
	import type { Snippet } from 'svelte';
	let { name, open, controls, onfold, unit = '', n, line = false, tip, lead, children }: { name: string; open: boolean; /** element id of what folds */ controls: string; onfold: (title: HTMLElement) => void; unit?: string; /** count */ n?: number; /** draws the line under the title */ line?: boolean; tip?: string; /** picture before the name: the row is as high as it */ lead?: Snippet; children?: Snippet } = $props();
	let title = $state<HTMLElement>();
</script>

<h2 class="sect" class:line bind:this={title}><button class="ft" class:tall={!!lead} aria-expanded={open} aria-controls={controls} data-tip={tip} onclick={() => onfold(title!)}><span class="sg" aria-hidden="true">{open ? '-' : '+'}</span>{@render lead?.()}<span class="nm">{name}</span>{#if unit}<span class="u">{unit}</span>{/if}{#if n !== undefined}<span class="n">{n}</span>{/if}</button>{@render children?.()}</h2>

<style>
	.line { position: relative; }
	.ft { display: flex; align-items: baseline; gap: 8px; min-width: 0; height: auto; padding: 0; border: 0; background: transparent; font: inherit; line-height: inherit; color: inherit; text-align: left; white-space: normal; }
	.ft.tall { align-items: center; }
	.ft:hover:not(:disabled) { background: transparent; }
	.ft::after { content: ''; position: absolute; inset: 0; }
	.ft:hover::after { background: var(--hover); }
	.sg { width: 14px; margin-right: -4px; flex: none; text-align: center; font-weight: normal; color: var(--ink-3); }
	.sect > :global(a) { position: relative; z-index: 1; }
</style>
