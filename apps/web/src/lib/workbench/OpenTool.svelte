<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Beside Compute: how much the chosen study still needs. The list opens below it; a line leads to its field.
	import Icon from '../icons/Icon.svelte';
	import { follow, keepOpen } from '../ui/popover.ts';
	import type { OpenItem } from '../state/open-items';
	import type { OpenList } from './open-list.svelte';
	let { list, study, onlead, onadd }: { list: OpenList; study: string; onlead: (i: OpenItem) => void; onadd: (i: OpenItem) => void } = $props();
	let frame = $state<HTMLSpanElement>(), box = $state<HTMLDivElement>(), pos = $state('');
	const n = $derived(list.stops.length), notes = $derived(list.notes);
	const close = () => { if (box?.contains(document.activeElement)) frame?.querySelector('button')?.focus({ preventScroll: true }); list.open = false; };
	$effect(() => {
		if (!list.open || !frame || !box) return;
		const a = follow(frame, box, (p) => (pos = p)), b = keepOpen(() => [frame, box], close);
		return () => { a(); b(); };
	});
	const go = (i: OpenItem) => { list.open = false; onlead(i); };
	const say = $derived(list.items === null ? 'Checking the model' : n ? `${n} still missing${study ? ` for study ${study}` : ''}` : `Nothing is missing${study ? ` for study ${study}` : ''}${notes.length ? `; ${notes.length} note${notes.length > 1 ? 's' : ''}` : ''}`);
</script>

<span class="ot" bind:this={frame} data-tip={list.open ? undefined : say}><button type="button" class:some={n > 0} class:on={list.open} disabled={list.items === null} tabindex={n || notes.length ? undefined : -1} aria-label={say} aria-expanded={list.open} onclick={() => (list.open = !list.open)}>{#if n}{n}{:else if notes.length}<Icon name="attention" />{:else}<Icon name="passed" />{/if}</button></span>
{#if list.open && list.items}
	<div class="popbox ol" bind:this={box} style={pos} role="dialog" aria-label="What is missing" tabindex="-1">
		<div class="ph"><span>{n ? `Missing${study ? ` for ${study}` : ''}` : 'Nothing is missing'}</span></div>
		<div class="rows">
			{#each list.stops as i (`${i.pointer} ${i.key ?? ''}`)}<button type="button" class="r" onclick={() => go(i)}>{i.text}</button>{/each}
			{#each notes as i (i.text)}
				<div class="note"><button type="button" class="r dim" onclick={() => go(i)}>{i.text}</button>{#if i.add}<button type="button" class="add" onclick={() => onadd(i)}>{i.add.name}</button>{/if}<button type="button" class="x" aria-label="Hide this note" data-tip="Hide this note" onclick={() => list.hide(i)}><Icon name="close" /></button></div>
			{/each}
		</div>
	</div>
{/if}

<style>
	.ot { display: inline-flex; }
	.ot button { min-width: 26px; padding: 0 5px; display: inline-flex; align-items: center; justify-content: center; font-variant-numeric: tabular-nums; }
	.ot button:not(.some) { color: var(--good-ink); }
	.ot button.some { color: var(--warn); }
	.ol { width: min(380px, calc(100vw - 16px)); }
	.rows { display: flex; flex-direction: column; max-height: min(420px, 60vh); overflow: auto; }
	.r { text-align: left; border: 0; background: none; padding: 5px 6px; height: auto; min-height: 24px; white-space: normal; font-size: 12px; line-height: 1.35; flex: 1; }
	.r:hover, .r:focus-visible { background: var(--hover); }
	.note { display: flex; align-items: center; gap: 3px; border-top: 1px solid var(--line); }
	.add { flex: none; font-size: 11px; padding: 0 6px; }
	.x { flex: none; border: 0; background: none; padding: 0 5px; }
	@media (pointer: coarse) { .r { min-height: 36px; } }
</style>
