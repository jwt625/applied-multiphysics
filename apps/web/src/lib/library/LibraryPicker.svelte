<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Example library picker (lane W3, DevLog-021 s.3): the sims grouped by category, with search, the filters of the
	// landing page (FilterBar.svelte) and a hover tooltip per row (example type, result). Popover mode: a
	// trigger button that opens the panel under it; inline mode: the panel only. Picking calls `onpick(id)`; the host
	// loads the model (e.g. Workbench goModel). Not mounted by this lane.
	import { SIM_IDS } from '../sims';
	import { CATALOG, CATEGORIES, entryTip, libraryFor, measuredTag, typesText, type CatalogEntry, type Category, type RefStatus } from './catalog';
	import FilterBar from './FilterBar.svelte';
	import { anyFilter, filterEntries, noFilters, type FilterState } from './filters';

	let {
		current = '',
		onpick,
		available = SIM_IDS,
		entries = CATALOG,
		inline = false,
		open = $bindable(false),
	}: {
		/** id of the open model (marked in the list, shown on the trigger) */
		current?: string;
		/** called with the picked sims id; the popover closes itself */
		onpick: (id: string) => void;
		/** sims ids that exist (default sims.ts SIM_IDS); entries without a file are hidden, files without an entry are listed under Other */
		available?: readonly string[];
		entries?: readonly CatalogEntry[];
		/** render the panel only, always open (no trigger) */
		inline?: boolean;
		/** popover state (bindable) */
		open?: boolean;
	} = $props();

	const SHORT: Record<Category, string> = { multiphysics: 'Multiphysics', packaging: 'Packaging', heat: 'Heat', structural: 'Structural', 'em-static': 'EM static', rf: 'RF', optics: 'Optics', acoustics: 'Acoustics', 'fluids-rt': 'Fluids / RT' };
	const STATUS_TIP: Record<RefStatus, string> = {
		pass: 'gated targets pass', fail: 'a gated target fails', error: 'run error', pending: 'not runnable yet (see tooltip)',
		info: 'only non-gated targets ran', 'not-run': 'no harness run of this file',
	};

	let query = $state('');
	let filters = $state.raw<FilterState>(noFilters());
	let active = $state(0);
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
	/** flat pick order (keyboard): grouped entries, then the uncatalogued ids */
	const order = $derived([...groups.flatMap((g) => g.items.map((e) => e.id)), ...others]);
	const cur = $derived(lib.entries.find((e) => e.id === current));
	const isOpen = $derived(inline || open);

	$effect(() => { void order.length; active = Math.min(active, Math.max(0, order.length - 1)); });
	$effect(() => { if (open && !inline) queueMicrotask(() => search?.focus()); });
	$effect(() => {
		if (!open || inline) return;
		const away = (e: PointerEvent) => { if (root && !root.contains(e.target as Node)) open = false; };
		document.addEventListener('pointerdown', away, true);
		return () => document.removeEventListener('pointerdown', away, true);
	});

	function pick(id: string) { onpick(id); if (!inline) open = false; }
	function onkey(e: KeyboardEvent) {
		if (e.key === 'Escape') { if (!inline) { open = false; e.stopPropagation(); } return; }
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!order.length) return;
			active = (active + (e.key === 'ArrowDown' ? 1 : order.length - 1)) % order.length;
			listEl?.querySelector(`[data-id="${CSS.escape(order[active]!)}"]`)?.scrollIntoView({ block: 'nearest' });
		} else if (e.key === 'Enter' && order[active]) { e.preventDefault(); pick(order[active]!); }
	}
	const idx = (id: string) => order.indexOf(id);
</script>

<div class="lib" class:inline bind:this={root}>
	{#if !inline}
		<button class="trig" class:on={open} onclick={() => (open = !open)} data-tip={cur ? `${entryTip(cur)}\n\nClick: example library` : `${current || 'no model'}\nClick: example library`} aria-haspopup="listbox" aria-expanded={open}>
			{#if cur}<span class="tc">{SHORT[cur.category]}</span><span class="tt">{cur.title}</span>{:else}<span class="tt mono">{current || 'Library'}</span>{/if}
			<span class="caret"></span>
		</button>
	{/if}
	{#if isOpen}
		<div class="panel" style={inline ? undefined : pos} role="dialog" aria-label="Example library" tabindex="-1" onkeydown={onkey}>
			<div class="row1">
				<input bind:this={search} bind:value={query} placeholder="Search" aria-label="Search examples" spellcheck="false" data-tip="Every word must match id, title, category, physics, example type or tag. Up / Down to move, Enter to open, Esc to close" />
			</div>
			<div class="row2">
				<FilterBar entries={lib.entries} bind:query bind:filters shown={shown.length + others.length} total={lib.entries.length + lib.uncatalogued.length} onclear={() => search?.focus()} />
			</div>
			<div class="list" bind:this={listEl} role="listbox" aria-label="Models">
				{#each groups as g (g.id)}
					{#if g.items.length || !narrowed}
						<div class="grp">
						<div class="gh" class:empty={!g.items.length} data-tip={g.tip}>{g.label}<span class="gn">{g.items.length}</span></div>
						{#each g.items as e (e.id)}
							{@const mt = measuredTag(e)}
							<button class="it" class:act={idx(e.id) === active} class:cur={e.id === current} data-id={e.id} role="option" aria-selected={e.id === current} onclick={() => pick(e.id)} onpointermove={() => (active = idx(e.id))} data-tip={entryTip(e)}>
								<span class="st {e.ref.status}" title={STATUS_TIP[e.ref.status]}></span>
								<span class="id">{e.id}</span>
								<span class="ti">{e.title}</span>
								<span class="ph">{e.physics.join(', ')}</span>
								<span class="dm">{e.dimension}</span>
								<span class="cs" class:has={!!mt}>{#if mt}<span class="mt {mt.kind}">{mt.text}</span>{:else}{typesText(e).split(', ')[0]}{/if}</span>
								<span class="fl">{#if e.hero}<i data-tip="Has a Play view">P</i>{/if}{#if e.analog}<i data-tip={`Analog: ${e.analog}`}>A</i>{/if}</span>
							</button>
						{/each}
						</div>
					{/if}
				{/each}
				{#if others.length}
					<div class="grp">
					<div class="gh" data-tip="sims files without a catalog entry yet">Other<span class="gn">{others.length}</span></div>
					{#each others as id (id)}
						<button class="it" class:act={idx(id) === active} class:cur={id === current} data-id={id} role="option" aria-selected={id === current} onclick={() => pick(id)} onpointermove={() => (active = idx(id))} data-tip={`sims/${id}.yaml (no catalog entry)`}>
							<span class="st not-run"></span><span class="id">{id}</span><span class="ti na">no catalog entry</span><span class="ph"></span><span class="dm"></span><span class="cs"></span><span class="fl"></span>
						</button>
					{/each}
					</div>
				{/if}
				{#if !order.length}<div class="none">No model matches.</div>{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.lib { position: relative; display: inline-block; font-size: 12px; }
	.lib.inline { display: block; height: 100%; }
	button { font: inherit; color: inherit; border-radius: 0; }
	.trig { display: inline-flex; align-items: center; gap: 6px; height: 22px; max-width: 340px; padding: 0 6px; background: var(--surface-2); border: 1px solid var(--border); cursor: pointer; }
	.trig:hover, .trig.on { background: var(--surface-3); }
	.tc { color: var(--ink-3); font-size: 11px; white-space: nowrap; flex: 0 0 auto; }
	.tt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.mono, .id { font-family: var(--mono); }
	.caret { width: 0; height: 0; border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 4px solid var(--ink-3); }
	.panel { position: fixed; z-index: 60; width: min(720px, calc(100vw - 16px)); max-height: min(72vh, 600px); display: flex; flex-direction: column; background: var(--surface); border: 1px solid var(--border); box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55); outline: none; }
	.inline .panel { position: static; width: 100%; max-height: none; height: 100%; box-shadow: none; }
	.row1, .row2 { display: flex; align-items: center; gap: 4px; padding: 4px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
	.row1 input { flex: 1 1 200px; min-width: 0; height: 22px; padding: 0 6px; background: var(--bg); color: var(--ink); border: 1px solid var(--border); border-radius: 0; font: inherit; }
	.row1 input:focus { outline: 1px solid var(--accent); outline-offset: -1px; }
	.list { overflow-y: auto; flex: 1 1 auto; min-height: 0; }
	.gh { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 6px; height: 20px; padding: 0 6px; background: var(--surface-2); color: var(--ink-2); font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid var(--line); }
	.gh.empty { color: var(--na); }
	.gn { color: var(--ink-3); font-family: var(--mono); }
	.it { display: grid; grid-template-columns: 8px 168px minmax(0, 1fr) 92px 44px 116px 22px; align-items: center; gap: 6px; width: 100%; height: var(--row, 20px); padding: 0 6px; background: transparent; border: 0; text-align: left; cursor: pointer; }
	.it.act { background: var(--hover); }
	.it.cur { background: var(--sel); }
	.it > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.id { color: var(--ink); font-size: 11px; }
	.ti { color: var(--ink-2); }
	.ti.na, .none { color: var(--na); }
	.ph, .dm { color: var(--ink-3); font-size: 11px; }
	.cs { color: var(--ink-3); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.fl { display: flex; gap: 2px; }
	.fl i { font-style: normal; font-size: 9px; line-height: 12px; padding: 0 2px; border: 1px solid var(--line); color: var(--ink-3); }
	.st { width: 7px; height: 7px; background: var(--na); }
	.st.pass { background: var(--good); }
	.st.fail, .st.error { background: var(--crit); }
	.st.pending { background: var(--warn); }
	.st.info { background: var(--accent); }
	.st.not-run { background: transparent; border: 1px solid var(--na); }
	.none { padding: 8px; }
	.mt { font-size: 10px; line-height: 14px; padding: 0 4px; display: inline-block; }
	.mt.pass { background: rgba(47, 168, 79, 0.2); color: #6fd38a; }
	.mt.fail { background: rgba(216, 74, 74, 0.24); color: #f08a8a; }
	.mt.pending, .mt.info { background: rgba(143, 140, 134, 0.22); color: var(--ink-2); }
	@media (max-width: 640px) {
		.it { grid-template-columns: 8px minmax(0, 1fr) 44px auto 22px; }
		.it .ti, .it .ph { display: none; }
		.it .cs:not(.has) { display: none; }
	}
</style>
