<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The library material of an entry: a text box that shows its name. Typing opens at most eight matches under it; the
	// arrow keys, Enter, a click or a tap take one, Escape or leaving the box takes none. The cross clears it, and so does an
	// emptied box that is left or entered.
	import { findMaterials, type Named } from '../state/material-search';
	import { follow, keepOpen } from './popover.ts';
	import Tool from './Tool.svelte';
	let { list, id, label, empty, disabled = false, lack, onset }: {
		list: readonly Named[]; /** the chosen one, '' = none */ id: string; label: string; /** shown when none is chosen */ empty: string; disabled?: boolean;
		/** what this model reads and the material does not have, '' = nothing known */ lack?: (id: string) => string; onset: (id: string) => void;
	} = $props();
	const SHOWN = 8, uid = $props.id();
	const name = $derived(id ? (list.find((x) => x.id === id)?.name ?? (list.length ? `${id} (not in the library)` : id)) : '');
	/** what is typed; null = nothing, the box shows the chosen one */
	let typed = $state<string | null>(null), at = $state(0), pos = $state('');
	let input = $state<HTMLInputElement>(), box = $state<HTMLDivElement>();
	const hits = $derived(typed?.trim() ? findMaterials(list, typed).slice(0, SHOWN).map((x) => ({ ...x, no: lack?.(x.id) ?? '' })) : []), open = $derived(!!typed?.trim());
	const close = () => { typed = null; at = 0; };
	$effect(() => { if (!open || !input || !box) return; const a = follow(input, box, (p) => (pos = p), input.offsetWidth), b = keepOpen(() => [input, box], close); return () => { a(); b(); }; });
	/** emptied: no material of the library */
	const emptied = () => typed !== null && !typed.trim();
	function none() { close(); if (id) onset(''); }
	function take(x: string) { close(); if (input) { input.value = list.find((m) => m.id === x)?.name ?? ''; input.select(); } if (x !== id) onset(x); }
	function key(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!hits.length) return; e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; }
		else if (e.key === 'Enter') { e.preventDefault(); if (emptied()) none(); else if (hits[at]) take(hits[at]!.id); }
		else if (e.key === 'Escape' && typed !== null) { e.preventDefault(); close(); }
	}
</script>

<span class="mb">
	<input type="text" bind:this={input} value={typed ?? name} {disabled} placeholder={empty} aria-label={label} data-tip={open ? undefined : name || undefined} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={`${uid}-list`} aria-activedescendant={open && hits[at] ? `${uid}-${at}` : undefined} autocomplete="off" autocapitalize="off" spellcheck="false"
		onfocus={(e) => e.currentTarget.select()} oninput={(e) => { typed = e.currentTarget.value; at = 0; }} onkeydown={key} onblur={(e) => { if (emptied()) none(); else if (!box?.contains(e.relatedTarget as Node | null)) close(); }} />
	{#if id}<Tool icon="close" name="No library material" kind="bare" onclick={() => { close(); onset(''); input?.focus(); }} />{/if}
</span>
{#if open}
	<div class="popbox list" bind:this={box} style={pos} id={`${uid}-list`} role="listbox" aria-label="Materials" tabindex="-1">
		{#each hits as x, i (x.id)}<button type="button" tabindex="-1" id={`${uid}-${i}`} role="option" aria-selected={i === at} class:at={i === at} onpointerdown={(e) => { if (e.pointerType === 'mouse') e.preventDefault(); }} onpointerenter={() => (at = i)} onclick={() => take(x.id)}><span class="t">{x.name}</span>{#if x.no}<span class="no">no {x.no}</span>{/if}</button>
		{:else}<span class="dim">No material found</span>{/each}
	</div>
{/if}

<style>
	.mb { display: flex; gap: 3px; min-width: 0; }
	input { flex: 1; min-width: 0; text-overflow: ellipsis; }
	.list { gap: 1px; padding: 2px; max-width: min(520px, calc(100vw - 8px)); }
	.list > span { padding: 5px 6px; }
	button { display: flex; align-items: center; gap: 10px; min-height: 26px; padding: 3px 6px; border: 0; background: transparent; text-align: left; }
	button.at { background: var(--active); color: var(--accent-ink); }
	.t { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.no { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--warn); }
	.at .no { color: inherit; }
	@media (pointer: coarse) { button { min-height: 38px; } input { height: 34px; } }
</style>
