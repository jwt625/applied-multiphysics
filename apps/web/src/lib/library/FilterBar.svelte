<script lang="ts" generics="K extends string = FilterKey">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Filter row: one dropdown with checkboxes per filter, each option with its count, "n / total" and Clear. Arrow keys
	// move in an open list, Escape and a click outside close it. Without `defs` and `counts` it is the filter row of the
	// example library (filters.ts; landing page and workbench picker); the Materials pages pass their own.
	import Icon from '../icons/Icon.svelte';
	import AccuracyInfo from './AccuracyInfo.svelte';
	import type { CatalogEntry } from './catalog';
	import { FILTERS, filterCounts, type FilterKey, type FilterOption, type FilterState } from './filters';

	interface Def { key: K; label: string; tip: string; options: readonly FilterOption[] }
	type Counts = Record<K, Array<FilterOption & { n: number }>>;
	let {
		entries = [], query = $bindable(''), filters = $bindable(), shown, total, onclear,
		defs = FILTERS as unknown as readonly Def[],
		counts: given,
		countTip = 'Shown / examples',
	}: {
		/** example library entries, for the default counts */
		entries?: readonly CatalogEntry[];
		query?: string;
		/** ids of the ticked options of each filter */
		filters: Record<K, string[]>;
		/** entries shown, entries in all */
		shown: number; total: number;
		onclear?: () => void;
		defs?: readonly Def[];
		/** options to list, with the number of entries each would show */
		counts?: Counts;
		countTip?: string;
	} = $props();

	let open = $state<K | null>(null);
	let root = $state<HTMLDivElement>();
	/** px the list is moved left so that it stays on the screen */
	let shift = $state(0);
	const counts = $derived(given ?? (filterCounts(entries, query, filters as unknown as FilterState) as unknown as Counts));

	$effect(() => {
		if (!open) return;
		const away = (e: PointerEvent) => { if (!(e.target as Element | null)?.closest?.('.dd') || !root?.contains(e.target as Node)) open = null; };
		document.addEventListener('pointerdown', away, true);
		return () => document.removeEventListener('pointerdown', away, true);
	});
	const boxes = () => [...(root?.querySelectorAll<HTMLInputElement>('.menu input') ?? [])];
	function show(k: K, focus = false) {
		open = k; shift = 0;
		requestAnimationFrame(() => {
			const r = root?.querySelector('.menu')?.getBoundingClientRect();
			if (r) shift = Math.max(0, Math.min(r.right - (document.documentElement.clientWidth - 8), r.left - 8));
			if (focus) boxes()[0]?.focus();
		});
	}
	function toggle(k: K, id: string) { filters = { ...filters, [k]: filters[k].includes(id) ? filters[k].filter((x) => x !== id) : [...filters[k], id] }; }
	function clear() { query = ''; filters = Object.fromEntries(defs.map((d) => [d.key, []])) as unknown as Record<K, string[]>; open = null; onclear?.(); }
	function onkey(e: KeyboardEvent, k: K) {
		const btn = (e.currentTarget as HTMLElement).querySelector('button');
		if (e.key === 'Escape' && open) { open = null; btn?.focus(); }
		else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			if (open !== k) show(k, true);
			else { const b = boxes(), i = b.indexOf(document.activeElement as HTMLInputElement); b[(i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : b.length - 1) + b.length) % b.length]?.focus(); }
			e.preventDefault();
		} else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); e.target.click(); }
		else if (e.key !== 'Enter' || !open) return;
		e.stopPropagation();
	}
</script>

<div class="fb" bind:this={root}>
	{#each defs as d (d.key)}
		{@const n = filters[d.key].length}
		<div class="dd" role="presentation" onkeydown={(e) => onkey(e, d.key)} onfocusout={(e) => { const to = e.relatedTarget as HTMLElement | null; /* Tab leaves the list; a press on a label moves the focus to a panel around it */ if (open === d.key && to && to.tabIndex >= 0 && !e.currentTarget.contains(to)) open = null; }}>
			<button class="f" class:on={n > 0} class:open={open === d.key} aria-expanded={open === d.key} aria-haspopup="true" onclick={() => (open === d.key ? (open = null) : show(d.key))} data-tip={n ? `${d.tip}\nSelected: ${d.options.filter((o) => filters[d.key].includes(o.id)).map((o) => o.label).join(', ')}` : d.tip}>{d.label}{#if n}<span class="n">{n}</span>{/if}<span class="caret"></span></button>
			{#if open === d.key}
				<div class="menu" role="group" aria-label={d.label} style:left={`${-shift}px`}>
					{#each counts[d.key] as o (o.id)}
						<label class:none={!o.n && !filters[d.key].includes(o.id)} data-tip={o.tip}><input type="checkbox" checked={filters[d.key].includes(o.id)} onchange={() => toggle(d.key, o.id)} />{#if o.icon}<Icon name={o.icon} />{/if}<span class="l">{#if o.tag}<span class="tag {o.tag}">{o.label}</span>{:else}{o.label}{/if}</span><span class="n">{o.n}</span></label>
					{/each}
				</div>
			{/if}
		</div>
	{/each}
	{#if !given}<AccuracyInfo />{/if}
	<button class="f clr" disabled={!query && !defs.some((d) => filters[d.key].length)} onclick={clear} data-tip="Clear the search and every filter">Clear</button>
	<span class="cnt" data-tip={countTip}>{shown} / {total}</span>
</div>

<style>
	.fb { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; min-width: 0; }
	.dd { position: relative; }
	.f { padding: 0 7px; display: inline-flex; align-items: center; gap: 5px; background: var(--surface-2); border: 1px solid var(--border); color: var(--ink-2); font-size: 11px; white-space: nowrap; cursor: pointer; }
	.f:hover:not(:disabled), .f.open { background: var(--surface-3); color: var(--ink); }
	.f.on { background: var(--sel); color: var(--ink); }
	.f:disabled { opacity: 0.45; cursor: default; }
	.n { font: 10px var(--mono); color: var(--ink-3); }
	.on .n { color: var(--ink); }
	.caret { border-left: 3px solid transparent; border-right: 3px solid transparent; border-top: 4px solid var(--ink-3); }
	.menu { position: absolute; top: 26px; z-index: 70; min-width: 190px; padding: 3px 0; background: var(--surface); border: 1px solid var(--border); box-shadow: 0 6px 18px var(--shadow); }
	label { display: flex; align-items: center; gap: 7px; height: 24px; padding: 0 9px 0 7px; font-size: 12px; white-space: nowrap; cursor: pointer; }
	label:hover, label:focus-within { background: var(--hover); }
	label.none { color: var(--ink-3); }
	label :global(.ico) { color: var(--ink-2); }
	label :global(.ico svg) { width: 14px; height: 14px; }
	label .l { flex: 1 1 auto; }
	input { margin: 0; accent-color: var(--accent); }
	.cnt { font: 11px var(--mono); color: var(--ink-3); white-space: nowrap; margin-left: 4px; }
	@media (max-width: 640px) {
		.f { padding: 0 5px; height: 28px; }
		.menu { top: 30px; }
		label { height: 32px; }
	}
</style>
