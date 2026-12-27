<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The materials, one line each. The group comes from the tree; search and dropdowns are in the bar; all of it is in
	// the URL query, so a view can be linked and the back button returns to the last one.
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import FilterBar from '../library/FilterBar.svelte';
	import TreeButton from './TreeButton.svelte';
	import { facetCounts, facetsOf, fromQuery, matches, noFacets, sorted, toQuery, type Facets, type Filters, type SortKey } from './filter';
	import type { MaterialSummary } from './types';

	let { materials }: { materials: MaterialSummary[] } = $props();
	const defs = $derived(facetsOf(materials));
	let f = $state.raw<Filters>({ query: '', group: '', facets: noFacets() });
	let key = $state<SortKey>('name');
	let down = $state(false);
	let search = $state<HTMLInputElement>();

	const inGroup = $derived(materials.filter((m) => matches(m, { query: '', group: f.group, facets: noFacets() })));
	const shown = $derived(sorted(inGroup.filter((m) => matches(m, f)), key, down));
	const counts = $derived(facetCounts(materials, defs, f));
	const COLS: Array<{ k: SortKey; label: string; tip: string }> = [
		{ k: 'props', label: 'Properties', tip: 'Different properties' },
		{ k: 'values', label: 'Values', tip: 'Published values; a curve counts once' },
		{ k: 'points', label: 'Curve points', tip: 'Points of the collected curves' },
		{ k: 'sources', label: 'Sources', tip: 'Publications and data sheets' },
		{ k: 'models', label: 'Models', tip: 'Simulation models that use the material' },
	];

	/** text typed before the page started; null = started */
	let early: string | null = '';
	afterNavigate(() => {
		const u = fromQuery(new URLSearchParams(location.search), materials, defs);
		// a space at the end of the search is not in the URL and must not vanish while typing
		f = { ...u, query: u.query === f.query.trim() ? f.query : u.query };
		const typed = early;
		early = null;
		if (typed) set({ ...f, query: typed }, true);
	});
	/** a new choice is a step for the back button, typing is not */
	function set(next: Filters, replace = false) {
		f = next;
		void goto(resolve('/materials') + toQuery(next), { replace, reset: false });
	}
	function sort(k: SortKey) { if (key === k) down = !down; else { key = k; down = k !== 'name' && k !== 'group'; } }
	function clear() { set({ ...f, query: '', facets: noFacets() }); }
	const sum = (k: 'values' | 'points') => shown.reduce((n, m) => n + m[k], 0).toLocaleString('en');

	onMount(() => {
		const onkey = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement | null, typing = !!t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
			if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); search?.focus(); search?.select(); }
			else if (e.key === 'Escape' && t === search) { if (f.query) set({ ...f, query: '' }, true); else search?.blur(); }
		};
		addEventListener('keydown', onkey);
		return () => removeEventListener('keydown', onkey);
	});
</script>

<div class="bar">
	<TreeButton />
	<input bind:this={search} bind:value={() => f.query, (q) => { if (early === null) set({ ...f, query: q }, true); else early = q; }} type="search" placeholder="Search" spellcheck="false" aria-label="Search materials" data-tip="Every word must match name, group, property, process or model. / focuses, Esc clears" />
	<FilterBar {defs} {counts} query={f.query} bind:filters={() => f.facets, (v: Facets) => set({ ...f, facets: v })} shown={shown.length} total={inGroup.length} countTip={`Materials shown / in this selection\n${sum('values')} values, ${sum('points')} curve points shown`} onclear={clear} />
	<span class="gap"></span>
	<a class="src" href={resolve('/materials/sources')} data-sveltekit-reload>Sources and licences</a>
</div>
<div class="list">
	<table>
		<thead><tr>
			<th aria-sort={key === 'name' ? (down ? 'descending' : 'ascending') : 'none'}><button class:sel={key === 'name'} onclick={() => sort('name')}>Material</button></th>
			<th class="g" aria-sort={key === 'group' ? (down ? 'descending' : 'ascending') : 'none'}><button class:sel={key === 'group'} onclick={() => sort('group')}>Group</button></th>
			<th class="k">Form or process</th>
			{#each COLS as c (c.k)}<th class="num {c.k}" aria-sort={key === c.k ? (down ? 'descending' : 'ascending') : 'none'}><button class:sel={key === c.k} onclick={() => sort(c.k)} data-tip={c.tip}>{c.label}</button></th>{/each}
		</tr></thead>
		<tbody>
			{#each shown as m (m.id)}
				{@const href = resolve('/materials/[id]', { id: m.id })}
				<tr data-acts onclick={(e) => { if (!(e.target as Element).closest('a') && !e.metaKey && !e.ctrlKey) void goto(href); }}>
					<td class="name"><a {href} data-tip={m.about}>{m.name}</a></td>
					<td class="g dim">{m.group}</td>
					<td class="k">{#each m.kinds as k (k)}<span class="tag">{k}</span>{/each}</td>
					<td class="num props" data-tip={m.props.map((p) => `${p.name}: ${p.n}`).join('\n')}>{m.props.length}</td>
					<td class="num values">{m.values}</td>
					<td class="num points" class:zero={!m.points}>{m.points.toLocaleString('en')}</td>
					<td class="num sources">{m.sources}</td>
					<td class="num models" class:zero={!m.models.length} data-tip={m.models.map((x) => x.title).join('\n')}>{m.models.length}</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#if !shown.length}<div class="none dim">No material matches. <button onclick={clear}>Clear</button></div>{/if}
</div>

<style>
	.bar { display: flex; align-items: center; gap: 6px; padding: 6px 8px; background: var(--surface); border-bottom: 1px solid var(--line); flex: none; }
	.bar input { flex: 0 1 280px; min-width: 60px; }
	.gap { flex: 1; }
	/* the property list is long */
	.bar :global(.fb .menu) { max-height: min(480px, 70vh); overflow-y: auto; }
	.src { white-space: nowrap; }
	.list { flex: 1; min-width: 0; overflow: auto; }
	table { border-collapse: collapse; width: 100%; }
	th { position: sticky; top: 0; z-index: 1; background: var(--surface-3); padding: 0 8px; text-align: left; font-weight: normal; color: var(--ink-2); white-space: nowrap; font-size: 11px; }
	th button { background: transparent; border: 0; padding: 0; color: var(--ink-2); font-size: 11px; }
	th button:hover:not(:disabled) { background: transparent; color: var(--ink); }
	th button.sel { color: var(--ink); font-weight: 600; }
	td { padding: 2px 8px; border-bottom: 1px solid var(--line); height: 20px; }
	tbody tr { cursor: pointer; }
	tbody tr:hover td { background: var(--hover); }
	.name { min-width: 200px; }
	.name a { color: var(--ink); }
	.g { white-space: nowrap; }
	.num { text-align: right; font-family: var(--mono); white-space: nowrap; }
	th.num { font-family: var(--sans); }
	.zero { color: var(--ink-3); }
	td .tag { margin: 1px 3px 1px 0; }
	.none { padding: 16px; }
	@media (max-width: 1000px) { .points, .g { display: none; } }
	@media (max-width: 760px) {
		.bar { flex-wrap: wrap; }
		.bar input { flex: 1 1 120px; }
		.k, .models { display: none; }
		td { height: 30px; }
		td, th { padding: 2px 6px; }
		.name { min-width: 0; }
	}
</style>
