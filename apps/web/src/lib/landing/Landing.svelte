<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Landing page (DevLog-030, after the gdsjam example gallery in this project's style): search and filters
	// (library/FilterBar.svelte, kept in the URL query), the examples grouped by category (Multiphysics first), one card per sims file with geometry / mesh /
	// result previews. Same entry set as the workbench library picker.
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Tip from '../ui/Tip.svelte';
	import Brand from '../ui/Brand.svelte';
	import GitHubMark from '../ui/GitHubMark.svelte';
	import Card from './Card.svelte';
	import HoverCard from '../library/HoverCard.svelte';
	import { replaceState } from '$app/navigation';
	import { CATEGORIES, LISTED_ENTRIES, libraryFor, listedIds, withMeasured } from '../library/catalog';
	import FilterBar from '../library/FilterBar.svelte';
	import { anyFilter, filterEntries, fromParams, noFilters, toParams, type FilterState } from '../library/filters';
	import { DEFAULT_SIM, HEROES, SIM_IDS } from '../sims';
	import { previewOf } from './previews';
	import type { MeasuredSummary } from '../measured/record';

	let { measured, studies }: { /** outcome per model from the result records (prerendered) */ measured: Record<string, MeasuredSummary>; /** study types per model (prerendered) */ studies: Record<string, string[]> } = $props();

	// Same listing rule as the workbench picker (library/catalog.ts HIDDEN_ANALOGS)
	// svelte-ignore state_referenced_locally (prerendered data, never changes on the page)
	const lib = libraryFor(listedIds(SIM_IDS), withMeasured(LISTED_ENTRIES, measured).map((e) => ({ ...e, studies: studies[e.id] })));
	const total = lib.entries.length + lib.uncatalogued.length;

	let query = $state('');
	let filters = $state.raw<FilterState>(noFilters());
	let search = $state<HTMLInputElement>();

	const hits = $derived(filterEntries(lib.entries, query, filters));
	const groups = $derived(CATEGORIES.map((c) => ({ ...c, items: hits.filter((e) => e.category === c.id) })).filter((g) => g.items.length));
	const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean));
	const others = $derived(anyFilter(filters) ? [] : lib.uncatalogued.filter((id) => words.every((w) => id.toLowerCase().includes(w))));
	const shown = $derived(hits.length + others.length);

	function clear() { query = ''; filters = noFilters(); search?.focus(); }

	/** the page is prerendered without a query: a filtered link is read after mount, then the address follows the filters */
	let ready = $state(false);
	$effect(() => {
		const p = toParams(query, filters);
		if (!ready) return;
		const u = new URL(location.href), text = toParams(query, filters, u.searchParams).toString().replaceAll('%2C', ',');
		if (text === u.search.slice(1) || (!p.size && !u.search)) return;
		const t = setTimeout(() => replaceState(`${u.pathname}${text ? `?${text}` : ''}${u.hash}`, {}), 200);
		return () => clearTimeout(t);
	});

	onMount(() => {
		({ query, filters } = fromParams(new URLSearchParams(location.search)));
		ready = true;
		const key = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement | null;
			const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
			if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); search?.focus(); search?.select(); }
			else if (e.key === 'Escape' && t === search) { if (query) query = ''; else search?.blur(); }
		};
		window.addEventListener('keydown', key);
		return () => window.removeEventListener('keydown', key);
	});
</script>

<Tip />
<HoverCard entries={lib.entries} cells={(id) => previewOf(id)?.cells} />
<div class="land">
	<header>
		<span class="brand"><Brand name="applied-multiphysics" /></span>
		<span class="line dim">browser-native multiphysics: geometry, mesh, solve and results in the browser</span>
		<span class="gap"></span>
		<nav>
			<a href={resolve(`/workbench?sim=${DEFAULT_SIM}`)} data-sveltekit-reload data-tip="Open the workbench (model {DEFAULT_SIM})">Workbench</a>
			<a href={resolve('/play/[sim]', { sim: HEROES[0] ?? DEFAULT_SIM })} data-sveltekit-reload data-tip={`Play views: ${HEROES.join(', ')} (cards marked Play)`}>Play</a>
			<a href={resolve('/materials')} data-sveltekit-reload data-tip="Published material properties with their sources">Materials</a>
			<a href="https://github.com/jwt625/applied-multiphysics" rel="noopener" aria-label="GitHub" data-tip="GitHub: source (GPL-3.0-or-later)"><GitHubMark /></a>
		</nav>
	</header>
	<div class="bar">
		<div class="q">
			<input bind:this={search} bind:value={query} type="search" placeholder="Search" spellcheck="false" aria-label="Search examples" data-tip="Every word must match id, title, category, physics, example type or tag. / focuses, Esc clears" />
			<kbd>/</kbd>
		</div>
		<FilterBar entries={lib.entries} bind:query bind:filters {shown} {total} onclear={() => search?.focus()} />
	</div>
	<main>
		{#each groups as g, gi (g.id)}
			<section>
				<h2 data-tip={g.tip}>{g.label}<span class="n">{g.items.length}</span></h2>
				<div class="grid">
					{#each g.items as e, i (e.id)}<Card id={e.id} entry={e} preview={previewOf(e.id)} eager={gi === 0 && i < 8} />{/each}
				</div>
			</section>
		{/each}
		{#if others.length}
			<section>
				<h2 data-tip="sims files without a catalog entry yet">Other<span class="n">{others.length}</span></h2>
				<div class="grid">
					{#each others as id (id)}<Card {id} entry={null} preview={previewOf(id)} />{/each}
				</div>
			</section>
		{/if}
		{#if !shown}<div class="none dim">No example matches. <button onclick={clear}>Clear</button></div>{/if}
	</main>
</div>

<style>
	.land { height: 100%; overflow-y: auto; overflow-x: hidden; background: var(--bg); }
	header { display: flex; align-items: center; gap: 10px; height: 34px; padding: 0 12px; background: var(--surface); border-bottom: 1px solid var(--line); min-width: 0; }
	.brand { font-weight: 600; white-space: nowrap; }
	.line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
	.gap { flex: 1 1 auto; }
	nav { display: flex; gap: 2px; flex: 0 0 auto; }
	nav a { height: 22px; display: inline-flex; align-items: center; padding: 0 8px; border: 1px solid var(--border); background: var(--surface-3); color: var(--ink); }
	nav a:hover { background: #30302d; }
	.bar { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 8px; padding: 6px 12px; background: rgba(13, 13, 13, 0.94); border-bottom: 1px solid var(--line); flex-wrap: wrap; }
	.q { position: relative; flex: 0 1 280px; min-width: 160px; display: flex; }
	.q input { width: 100%; height: 24px; padding: 0 22px 0 6px; }
	.q kbd { position: absolute; right: 5px; top: 5px; pointer-events: none; }
	.n { font: 10px var(--mono); color: var(--ink-3); }
	main { padding: 4px 12px 24px; }
	section { margin-top: 10px; }
	h2 { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; height: 22px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-2); border-bottom: 1px solid var(--line); }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(208px, 1fr)); gap: 8px; }
	.none { padding: 16px 0; display: flex; gap: 8px; align-items: center; }
	@media (max-width: 640px) {
		header { padding: 0 8px; gap: 4px; }
		.brand { font-size: 11px; }
		nav { gap: 1px; }
		nav a { padding: 0 4px; font-size: 11px; }
		.line { display: none; }
		.bar { padding: 6px 8px; gap: 6px; }
		.q { flex: 1 1 100%; }
		main { padding: 4px 8px 24px; }
		.grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
	}
	/* mark, name and four links in 360 px */
	@media (max-width: 370px) { .brand { font-size: 10px; } }
</style>
