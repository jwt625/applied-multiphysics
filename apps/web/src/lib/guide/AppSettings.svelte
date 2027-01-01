<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Settings of the whole app: a box below its button. One row per choice: name and control, one line of text under it.
	import { onMount, type Snippet } from 'svelte';
	import { labels } from '../play/labels.svelte';
	import { follow, keepOpen } from '../ui/popover';
	import { resetLayout } from '../ui/reset';
	import { MEMORY_CHOICES, autoLimit, gbText, memoryChoice, onMemoryLimit, setMemoryChoice, type MemoryChoice } from '../state/memory-limit';
	let { anchor, onclose }: { anchor: HTMLElement; onclose: () => void } = $props();
	let box = $state<HTMLDivElement>(), pos = $state('visibility: hidden'), done = $state(false), mem = $state(memoryChoice());
	onMount(() => onMemoryLimit(() => (mem = memoryChoice())));
	onMount(() => {
		labels.restore();
		const offPlace = follow(anchor, box!, (p) => (pos = p));
		const offKeep = keepOpen(() => [box, anchor], onclose);
		box!.focus({ preventScroll: true });
		return () => { offPlace(); offKeep(); if (document.activeElement === document.body) anchor.focus({ preventScroll: true }); };
	});
</script>

{#snippet row(name: string, text: string, control: Snippet)}
	<div class="row"><span class="nm">{name}</span>{@render control()}<p>{text}</p></div>
{/snippet}

<div class="box compact" bind:this={box} style={pos} role="dialog" tabindex="-1" aria-label="Settings of the whole app">
	{#snippet memory()}<select aria-label="Memory for solving" value={String(mem)} onchange={(e) => { const v = e.currentTarget.value; setMemoryChoice((v === 'auto' ? v : Number(v)) as MemoryChoice); }}>{#each MEMORY_CHOICES as c (c)}<option value={String(c)}>{c === 'auto' ? `Automatic (${gbText(autoLimit())})` : `${c} GB`}</option>{/each}</select>{/snippet}
	{@render row('Memory for solving', 'The most this page may take for solving. Automatic: half of the memory your browser reports, 1 to 4 GB. A change during a sweep sets at once how many frequencies are solved together, the rest counts from the next run on.', memory)}
	{#snippet play()}<input type="checkbox" aria-label="Conditions in Play" checked={labels.on} onchange={(e) => labels.set(e.currentTarget.checked)} />{/snippet}
	{@render row('Conditions in Play', 'What is held, loaded or insulated, written beside its edge.', play)}
	{#snippet panels()}<button type="button" onclick={() => { resetLayout(); done = true; }}>{done ? 'Done' : 'Reset'}</button>{/snippet}
	{@render row('Panels', 'Sizes, hidden panels and folded sections as on the first visit.', panels)}
</div>

<style>
	.box { position: fixed; z-index: 1000; width: min(300px, calc(100vw - 8px)); overflow: auto; background: var(--pop); color: var(--ink); border: 1px solid var(--border); box-shadow: 0 4px 14px var(--shadow); font-size: 12px; line-height: 16px; outline: none; }
	.row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 2px 8px; padding: 7px 10px; }
	.row + .row { border-top: 1px solid var(--line); }
	p { grid-column: 1 / -1; margin: 0; font-size: 11px; color: var(--ink-3); }
	.row :global(input) { margin: 0; }
</style>
