<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The one page header: mark and name (link to the examples), the page's own tools, then the links to the other parts,
	// the open part filled. `sim`: the open model, kept when Workbench and Play lead to each other. The tools wrap under
	// the first row in narrow windows. Plain markup: works on pages without script. `edits`: the visitor's changes go along
	// when Workbench and Play lead to each other, and into the address of this page, so Back finds them too.
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { DEFAULT_SIM, HEROES, playOf } from '../sims';
	import Brand from './Brand.svelte';
	import HelpTools from '../guide/HelpTools.svelte';
	let { page, sim, line = '', edits, plain = false, children }: { /** a page without scripts: no buttons that need one */ plain?: boolean; page: 'examples' | 'workbench' | 'play' | 'materials' | 'about'; /** the model file that is open */ sim?: string; /** share code of the changes ('' = none) and the link of this page that holds them */ edits?: () => { code: string; self: string }; /** one dim line after the name */ line?: string; /** tools of the page */ children?: Snippet } = $props();
	const same = $derived(sim ? playOf(sim) : null);
	const play = $derived(same ?? { sim: HEROES[0] ?? DEFAULT_SIM, query: '' });
	const links = $derived([
		{ id: 'workbench', label: 'Workbench', href: `${resolve('/workbench')}${sim ? `?sim=${encodeURIComponent(sim)}` : ''}`, tip: page === 'play' && sim ? 'Open this model in the workbench' : 'Make, solve and edit a model' },
		{ id: 'play', label: 'Play', href: `${resolve('/play/[sim]', { sim: play.sim })}${play.query}`, tip: page === 'workbench' ? (same ? 'Open this model in Play, with sliders and handles' : `This model has no Play view: opens another one (${HEROES.length} have it)`) : 'Models with sliders and handles' },
		{ id: 'materials', label: 'Materials', href: resolve('/materials'), tip: 'Published material properties with their sources' },
		{ id: 'about', label: 'About', href: resolve('/about'), tip: 'What this is, version and source code' },
	]);
	/** the link of the open page does nothing on a plain click: a reload would drop the visitor's changes. Without an open
	 *  model (a real-time panel, a page of the materials) it leads to another page and works as a link */
	const here = (e: MouseEvent, id: string) => (!!sim || !!edits) && id === page && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
	/** the address is set when the link is used: a share code per change of a slider would cost a comparison of the model each */
	function take(e: Event, id: string, href: string) {
		if (!edits) return;
		const { code, self } = edits();
		if (code && ((page === 'workbench' && id === 'play' && same) || (page === 'play' && id === 'workbench'))) (e.currentTarget as HTMLAnchorElement).href = `${href}#d=${code}`;
		else if (id) (e.currentTarget as HTMLAnchorElement).href = href;
		if (e.type === 'click') history.replaceState(history.state, '', self);
	}
</script>

<header class="top" class:tooled={!!children}>
	<a class="brand" aria-label="applied-multiphysics" href={resolve('/')} data-sveltekit-reload={page === 'examples' ? undefined : true} aria-current={page === 'examples' ? 'page' : undefined} onclick={(e) => take(e, '', '')} data-tip="All examples"><Brand name="applied-multiphysics" /></a>
	{#if children}<div class="tools">{@render children()}</div>{:else}<span class="line dim">{line}</span>{/if}
	<nav aria-label="Site">
		{#each links as l (l.id)}<a class="btn" class:on={l.id === page} aria-current={l.id === page ? 'page' : undefined} href={l.href} onpointerdown={(e) => take(e, l.id, l.href)} onclick={(e) => (here(e, l.id) ? e.preventDefault() : take(e, l.id, l.href))} data-sveltekit-reload={l.id === 'materials' && page === 'materials' ? undefined : true} data-tip={l.id === page ? undefined : l.tip}>{l.label}</a>{/each}
		{#if !plain}<HelpTools {page} />{/if}
	</nav>
</header>

<style>
	/* 32 px inside the border: 24 px controls and the 16 px mark both land on whole pixels */
	.top { flex: none; display: flex; align-items: center; gap: 4px 10px; min-height: 33px; padding: 4px 12px; background: var(--surface); border-bottom: 1px solid var(--line); min-width: 0; }
	.brand { flex: none; font-weight: 600; color: var(--ink); }
	.line { flex: 1 1 0; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	/* text rows of whole pixels: in a second row they set the height of the header */
	.line, .tools > :global(span) { line-height: 16px; }
	/* names give way first; what still does not fit goes to a second row, never under the page links */
	.tools { flex: 1 1 0; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
	.tools > :global(.lib) { flex: 1000 1 100px; max-width: max-content; }
	nav { flex: none; display: flex; gap: 2px; }
	@media (max-width: 1100px) {
		.tooled { flex-wrap: wrap; }
		.tooled nav { margin-left: auto; }
		.tooled .tools { order: 1; flex: 1 1 100%; }
		.tools > :global(button) { padding: 0 6px; }
	}
	@media (max-width: 760px) {
		.top { padding: 4px 8px; column-gap: 4px; }
		.brand, nav { font-size: 11px; }
		.line { visibility: hidden; }
		nav { gap: 1px; }
		nav .btn { padding: 0 4px; font-size: 11px; }
	}
	/* four links and two buttons: the mark stands alone */
	@media (max-width: 420px) { .brand :global(.n) { display: none; } }
</style>
