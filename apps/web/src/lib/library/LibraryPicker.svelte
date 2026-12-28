<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Example library picker (lane W3, DevLog-021 s.3): the sims grouped by category (the rows of the categories fold), with search, the filters of the
	// landing page (FilterBar.svelte) and the hover card per row (HoverCard.svelte). Popover mode: a
	// trigger button that opens the panel under it; inline mode: the panel only. Picking calls `onpick(id)`; the host
	// loads the model (e.g. Workbench goModel). Not mounted by this lane.
	import { tick, untrack, type Snippet } from 'svelte';
	import { SIM_IDS } from '../sims';
	import { foldInPlace } from '../ui/hold';
	import PhysicsIcons from '../icons/PhysicsIcons.svelte';
	import HoverCard from './HoverCard.svelte';
	import { CATALOG, CATEGORIES, libraryFor, resultTag, type CatalogEntry } from './catalog';
	import FilterBar from './FilterBar.svelte';
	import LevelTags from './LevelTags.svelte';
	import { anyFilter, filterEntries, noFilters, type FilterState } from './filters';

	let {
		current = '',
		onpick,
		available = SIM_IDS,
		entries = CATALOG,
		inline = false,
		open = $bindable(false),
		own = null,
		top,
	}: {
		/** the open model is one of the visitor: shown on the trigger */
		own?: Pick<CatalogEntry, 'title' | 'physics' | 'couplings'> | null;
		/** rows above the list; gets the words of the search and what closes the panel */
		top?: Snippet<[string, () => void]>;
		/** id of the open model (marked in the list, shown on the trigger) */
		current?: string;
		/** called with the picked sims id unless it is the open model; the popover closes itself */
		onpick: (id: string) => void;
		/** sims ids that exist (default sims.ts SIM_IDS); entries without a file are hidden, files without an entry are listed under Other */
		available?: readonly string[];
		entries?: readonly CatalogEntry[];
		/** render the panel only, always open (no trigger) */
		inline?: boolean;
		/** popover state (bindable) */
		open?: boolean;
	} = $props();

	/** row reached with the arrow keys: its description is shown */
	let keyRow = $state.raw<HTMLElement | null>(null);
	let query = $state('');
	let filters = $state.raw<FilterState>(noFilters());
	/** id of the row the keys are on */
	let active = $state('');
	/** open categories, as the visitor left them while the page is open; under a search or filter all are open, and a
	 *  category folded then stays so until the search or filter changes */
	let opened = $state<Record<string, boolean>>({});
	let during = $state<Record<string, boolean>>({});
	let root = $state<HTMLDivElement>();
	let search = $state<HTMLInputElement>();
	let listEl = $state<HTMLDivElement>();
	// dropdown: fixed at the trigger's rect so a clipping ancestor (toolbar overflow: hidden) cannot cut it (coordinator 2026-11-06)
	let pos = $state('');
	$effect(() => {
		if (!open || inline || !root) return;
		const place = () => { const r = root!.getBoundingClientRect(); pos = `top: ${r.bottom + 2}px; left: ${Math.max(8, Math.min(r.left, innerWidth - Math.min(720, innerWidth - 16) - 8))}px`; };
		place(); addEventListener('resize', place);
		return () => removeEventListener('resize', place);
	});

	const lib = $derived(libraryFor(available, entries));
	const shown = $derived(filterEntries(lib.entries, query, filters));
	const narrowed = $derived(!!query || anyFilter(filters));
	const groups = $derived(CATEGORIES.map((c) => ({ ...c, items: shown.filter((e) => e.category === c.id) })));
	// uncatalogued files carry no metadata: hidden by any filter, matched by id against the search words
	const others = $derived(anyFilter(filters) ? [] : lib.uncatalogued.filter((id) => query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => id.toLowerCase().includes(w))));
	const catOpen = $derived((id: string) => (narrowed ? !during[id] : !!opened[id]));
	const set = (id: string, open: boolean) => { if (narrowed) during[id] = !open; else opened[id] = open; };
	/** the row of the category keeps its place, also while it stands at the top of a scrolled list */
	function fold(id: string, row: HTMLElement) { foldInPlace(listEl!, row, () => set(id, !catOpen(id))); }
	/** ids the arrow keys go through: the entries of the open categories, then the uncatalogued ones */
	const order = $derived([...groups.flatMap((g) => (catOpen(g.id) ? g.items.map((e) => e.id) : [])), ...(catOpen('other') ? others : [])]);
	const found = $derived(shown.length + others.length);
	const cur = $derived(lib.entries.find((e) => e.id === current) ?? CATALOG.find((e) => e.id === current)); // helpers are not listed, but have a title
	const isOpen = $derived(inline || open);

	$effect(() => { void query; void filters; during = {}; });
	// under a search or filter the keys start at the first match
	$effect(() => { void query; void filters; active = narrowed ? (untrack(() => order[0]) ?? '') : untrack(() => current); });
	// opened: the category of the open model is open, its row in the middle of the list
	$effect(() => {
		if (!open || inline) return;
		untrack(() => { const c = cur?.category ?? (others.includes(current) ? 'other' : ''); if (c) opened[c] = true; active = narrowed ? (order[0] ?? '') : current; });
		void tick().then(() => {
			search?.focus();
			const row = listEl?.querySelector('.it.cur')?.getBoundingClientRect(), list = listEl?.getBoundingClientRect();
			if (row && list && !untrack(() => narrowed)) listEl!.scrollTop += row.top - list.top - (list.height - row.height) / 2;
		});
	});
	$effect(() => {
		if (!open || inline) return;
		const away = (e: PointerEvent) => { if (root && !root.contains(e.target as Node)) open = false; };
		document.addEventListener('pointerdown', away, true);
		return () => document.removeEventListener('pointerdown', away, true);
	});

	/** the open model is not loaded again: that would drop the visitor's changes */
	function pick(id: string) { if (id !== current) onpick(id); if (!inline) open = false; }
	function onkey(e: KeyboardEvent) {
		if (e.key === 'Escape') { if (!inline) { open = false; e.stopPropagation(); } return; }
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!order.length) return;
			const at = order.indexOf(active), n = order.length;
			active = order[e.key === 'ArrowDown' ? (at + 1) % n : at < 0 ? n - 1 : (at + n - 1) % n]!;
			const row = listEl?.querySelector<HTMLElement>(`[data-id="${CSS.escape(active)}"]`) ?? null;
			row?.scrollIntoView({ block: 'nearest' });
			// after the scroll event, which closes the card
			requestAnimationFrame(() => requestAnimationFrame(() => (keyRow = row)));
		} else if (e.key === 'Enter') {
			// Enter on a category or on another button of the panel belongs to that button
			const b = (e.target as HTMLElement).closest<HTMLElement>('button'), id = b ? b.dataset.id : order.includes(active) ? active : undefined;
			if (!id) return;
			e.preventDefault();
			pick(id);
		}
	}
</script>

<div class="lib" class:inline bind:this={root}>
	{#if !inline}
		<button class="trig" class:on={open} onclick={() => (open = !open)} data-model={cur && !open ? cur.id : undefined} data-tip={cur ? undefined : own ? 'Your model' : `${current || 'no model'}\nClick: example library`} aria-haspopup="listbox" aria-expanded={open}>
			{#if own ?? cur}{@const c = (own ?? cur)!}<PhysicsIcons physics={c.physics} couplings={c.couplings} /><span class="tt">{c.title}</span>{:else}<span class="tt mono">{current || 'Library'}</span>{/if}
			<span class="caret"></span>
		</button>
	{/if}
	{#if isOpen}
		<div class="panel" style={inline ? undefined : pos} role="dialog" aria-label="Example library" tabindex="-1" onkeydown={onkey}>
			{@render top?.(query, () => (open = false))}
			<div class="row1">
				<input bind:this={search} bind:value={query} placeholder="Search" aria-label="Search examples" spellcheck="false" data-tip="Search: every word must match (arrows, Enter)" />
			</div>
			<div class="row2">
				<FilterBar entries={lib.entries} bind:query bind:filters shown={found} total={lib.entries.length + lib.uncatalogued.length} onclear={() => search?.focus()} />
			</div>
			<div class="list" bind:this={listEl} role="listbox" aria-label="Models">
				{#each groups as g (g.id)}
					{#if g.items.length || !narrowed}
						<div class="grp" role="group" aria-label={g.label}>
						{@render head(g.id, g.label, g.tip, g.items.length)}
						{#each catOpen(g.id) ? g.items : [] as e (e.id)}
							{@const res = resultTag(e)}
							<button class="it" class:act={e.id === active} class:cur={e.id === current} data-id={e.id} role="option" aria-selected={e.id === current} onclick={() => pick(e.id)} onpointermove={() => { active = e.id; keyRow = null; }} data-model={e.id} data-card="side">
								<span class="id">{e.id}</span>
								<span class="ti">{e.title}</span>
								<span class="ph"><PhysicsIcons physics={e.physics} couplings={e.couplings} /></span>
								<span class="dm">{e.dimension}</span>
								<span class="cs"><LevelTags result={res} /></span>
								<span class="fl">{#if e.hero}<i data-tip="Has a Play view">P</i>{/if}{#if e.analog}<i data-tip={`Analog: ${e.analog}`}>A</i>{/if}</span>
							</button>
						{/each}
						</div>
					{/if}
				{/each}
				{#if others.length}
					<div class="grp" role="group" aria-label="Other">
					{@render head('other', 'Other', 'sims files without a catalog entry yet', others.length)}
					{#each catOpen('other') ? others : [] as id (id)}
						<button class="it" class:act={id === active} class:cur={id === current} data-id={id} role="option" aria-selected={id === current} onclick={() => pick(id)} onpointermove={() => (active = id)} data-tip={`sims/${id}.yaml (no catalog entry)`}>
							<span class="id">{id}</span><span class="ti na">no catalog entry</span><span class="ph"></span><span class="dm"></span><span class="cs"></span><span class="fl"></span>
						</button>
					{/each}
					</div>
				{/if}
				{#if !found}<div class="none">No model matches.</div>{/if}
			</div>
		</div>
	{/if}
</div>

{#snippet head(id: string, label: string, tip: string, n: number)}
	<button class="gh" class:empty={!n} data-category={id} aria-expanded={catOpen(id)} onclick={(e) => fold(id, e.currentTarget)} data-tip={tip}><span class="sg" aria-hidden="true">{catOpen(id) ? '-' : '+'}</span>{label}<span class="gn">{n}</span></button>
{/snippet}

<HoverCard entries={lib.entries} anchor={isOpen ? keyRow : null} />

<style>
	/* in a full toolbar the title gives way before anything else is cut */
	.lib { position: relative; display: flex; flex: 0 1 auto; min-width: 90px; }
	.lib.inline { display: block; height: 100%; }
	.trig { display: inline-flex; align-items: center; gap: 6px; max-width: 340px; min-width: 0; padding: 0 6px; background: var(--surface-2); }
	.trig:hover, .trig.on { background: var(--surface-3); }
	.tt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	/* only the title gives way when the button is narrow */
	.trig > :global(.pi), .caret { flex: 0 0 auto; }
	.mono, .id { font-family: var(--mono); }
	.caret { width: 0; height: 0; border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 4px solid var(--ink-3); }
	.panel { position: fixed; z-index: 60; width: min(720px, calc(100vw - 16px)); max-height: min(72vh, 600px); display: flex; flex-direction: column; background: var(--surface); border: 1px solid var(--border); box-shadow: 0 6px 18px var(--shadow); outline: none; }
	.inline .panel { position: static; width: 100%; max-height: none; height: 100%; box-shadow: none; }
	.row1, .row2 { display: flex; align-items: center; gap: 4px; padding: 4px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
	.row1 input { flex: 1 1 200px; min-width: 0; padding: 0 6px; }
	.list { overflow-y: auto; flex: 1 1 auto; min-height: 0; }
	.gh { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 6px; width: 100%; height: 20px; padding: 0 6px; background: var(--surface-2); color: var(--ink-2); font-size: 11px; font-weight: 600; text-align: left; border: 0; border-bottom: 1px solid var(--line); }
	.gh:hover:not(:disabled) { color: var(--ink); }
	.sg { width: 8px; flex: none; text-align: center; font-weight: normal; }
	.gh.empty { color: var(--na); }
	.gn { color: var(--ink-3); font-family: var(--mono); }
	.it { display: grid; grid-template-columns: 168px minmax(0, 1fr) 84px 44px 204px 22px; align-items: center; gap: 6px; width: 100%; height: var(--row, 20px); padding: 0 6px; background: transparent; border: 0; text-align: left; cursor: pointer; }
	.it.act { background: var(--hover); }
	.it.cur { background: var(--sel); }
	.it > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.id { color: var(--ink); font-size: 11px; }
	.ti { color: var(--ink-2); }
	.ti.na, .none { color: var(--na); }
	.ph, .dm { color: var(--ink-3); font-size: 11px; }
	.cs { display: flex; gap: 3px; }
	.fl { display: flex; gap: 2px; }
	.fl i { font-style: normal; font-size: 10px; line-height: 12px; padding: 0 2px; border: 1px solid var(--line); color: var(--ink-3); }
	.none { padding: 8px; }
	@media (max-width: 640px) {
		/* title, physics, dimension, outcome: the id and the marks have no room */
		.it { grid-template-columns: minmax(0, 1fr) auto 42px 118px; height: auto; min-height: var(--row, 20px); }
		.it > .cs { flex-wrap: wrap; justify-content: flex-end; }
		.it[data-model] > .id, .it > .fl { display: none; }
	}
</style>
