<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One group of the Settings tree: a row that opens and closes it as a whole, and its content behind a thin guide.
	// Click, Enter or Space toggle; Right opens, Left closes or goes to the group around it; Up and Down go through the
	// rows; with Alt the groups inside follow.
	import { untrack, type Snippet } from 'svelte';
	let { title, open, sum = '', tip = '', issues = 0, soft = false, ontoggle, ondraw, children }: {
		title: string; open: boolean; /** at the right while closed */ sum?: string; tip?: string; issues?: number; /** they only say what is not filled in yet */ soft?: boolean; ontoggle: (open: boolean, deep: boolean) => void; /** its state while it is on the screen, null when it leaves */ ondraw: (open: boolean | null) => void; children: Snippet;
	} = $props();
	$effect(() => { const o = open; untrack(() => ondraw(o)); });
	$effect(() => { const gone = untrack(() => ondraw); return () => gone(null); });
	function key(e: KeyboardEvent) {
		const me = e.currentTarget as HTMLElement, rows = [...(me.closest('.set')?.querySelectorAll<HTMLElement>('.gh') ?? [])], i = rows.indexOf(me);
		if (e.key === 'ArrowRight') { if (!open) ontoggle(true, e.altKey); }
		else if (e.key === 'ArrowLeft') { if (open) ontoggle(false, e.altKey); else me.parentElement?.parentElement?.closest('.g')?.querySelector<HTMLElement>('.gh')?.focus(); }
		else if (e.key === 'ArrowDown') rows[i + 1]?.focus();
		else if (e.key === 'ArrowUp') rows[i - 1]?.focus();
		else return;
		e.preventDefault();
	}
</script>

<div class="g">
	<button class="gh" aria-expanded={open} data-side-keys data-tip={tip} onclick={(e) => ontoggle(!open, e.altKey)} onkeydown={key}>
		<svg class:open viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.5 7 5 3 8.5" /></svg>
		<span class="gt">{title}</span>
		{#if !open && sum}<span class="gs dim">{sum}</span>{/if}
		{#if issues}<span class="gi" class:crit={!soft} class:soft>{issues}</span>{/if}
	</button>
	{#if open}<div class="gb">{@render children()}</div>{/if}
</div>

<style>
	.g { min-width: 0; }
	.gh { display: flex; align-items: center; gap: 4px; width: 100%; height: var(--row); padding: 0 4px 0 0; border: 0; background: transparent; color: var(--ink); text-align: left; white-space: nowrap; }
	.gh:hover:not(:disabled) { background: var(--hover); }
	svg { flex: none; width: 10px; height: 10px; margin: 0 1px; fill: none; stroke: var(--ink-3); stroke-width: 1.5; }
	svg.open { transform: rotate(90deg); }
	.gt { flex: none; }
	.gs { margin-left: auto; padding-left: 12px; min-width: 0; font-size: 11px; overflow: hidden; text-overflow: ellipsis; }
	.gi { flex: none; margin-left: 6px; font-size: 10px; border: 1px solid var(--crit); padding: 0 3px; }
	.gi.soft { color: var(--warn); border-color: var(--warn); }
	.gt + .gi { margin-left: auto; }
	.gb { display: flex; flex-direction: column; gap: 2px; margin-left: 5px; border-left: 1px solid var(--line); padding: 1px 0 3px 9px; }
</style>
