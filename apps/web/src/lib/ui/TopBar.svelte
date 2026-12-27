<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The one page header: mark and name (link to the examples), the page's own tools, then the links to the other parts,
	// the open part filled. `sim`: the open model, kept when Workbench and Play lead to each other. The tools wrap under
	// the first row in narrow windows. Plain markup: works on pages without script.
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { DEFAULT_SIM, HEROES } from '../sims';
	import Brand from './Brand.svelte';
	import GitHubMark from './GitHubMark.svelte';
	let { page, sim, line = '', children }: { page: 'examples' | 'workbench' | 'play' | 'materials'; sim?: string; /** one dim line after the name */ line?: string; /** tools of the page */ children?: Snippet } = $props();
	const playSim = $derived(sim && HEROES.includes(sim) ? sim : (HEROES[0] ?? DEFAULT_SIM));
	const links = $derived([
		{ id: 'workbench', label: 'Workbench', href: `${resolve('/workbench')}?sim=${encodeURIComponent(sim ?? DEFAULT_SIM)}`, tip: page === 'play' && sim ? 'Open this model in the workbench' : 'Build, solve and edit a model' },
		{ id: 'play', label: 'Play', href: resolve('/play/[sim]', { sim: playSim }), tip: page === 'workbench' ? (playSim === sim ? 'Open this model in Play, with sliders and handles' : `This model has no Play view: opens another one (${HEROES.length} have it)`) : 'Models with sliders and handles' },
		{ id: 'materials', label: 'Materials', href: resolve('/materials'), tip: 'Published material properties with their sources' },
	]);
</script>

<header class="top" class:tooled={!!children}>
	<a class="brand" href={resolve('/')} data-sveltekit-reload={page === 'examples' ? undefined : true} aria-current={page === 'examples' ? 'page' : undefined} data-tip="All examples"><Brand name="applied-multiphysics" /></a>
	{#if children}<div class="tools">{@render children()}</div>{:else}<span class="line dim">{line}</span>{/if}
	<nav aria-label="Site">
		{#each links as l (l.id)}<a class="btn" class:on={l.id === page} aria-current={l.id === page ? 'page' : undefined} href={l.href} data-sveltekit-reload={l.id === 'materials' && page === 'materials' ? undefined : true} data-tip={l.id === page ? undefined : l.tip}>{l.label}</a>{/each}
		<a class="btn" href="https://github.com/jwt625/applied-multiphysics" rel="noopener" aria-label="GitHub" data-tip="GitHub: source (GPL-3.0-or-later)"><GitHubMark /></a>
	</nav>
</header>

<style>
	/* 32 px inside the border: 24 px controls and the 16 px mark both land on whole pixels */
	.top { flex: none; display: flex; align-items: center; gap: 4px 10px; min-height: 33px; padding: 4px 12px; background: var(--surface); border-bottom: 1px solid var(--line); min-width: 0; }
	.brand { flex: none; font-weight: 600; color: var(--ink); }
	.line { flex: 1 1 0; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.tools { flex: 1 1 0; min-width: 0; display: flex; align-items: center; gap: 4px; }
	nav { flex: none; display: flex; gap: 2px; }
	@media (max-width: 1100px) {
		.tooled { flex-wrap: wrap; }
		.tooled nav { margin-left: auto; }
		.tooled .tools { order: 1; flex: 1 1 100%; flex-wrap: wrap; }
		.tools > :global(.lib) { max-width: 70%; }
	}
	@media (max-width: 760px) {
		.top { padding: 4px 8px; column-gap: 4px; }
		.brand, nav { font-size: 11px; }
		.line { visibility: hidden; }
		.tools > :global(button) { padding: 0 6px; }
		nav { gap: 1px; }
		nav .btn { padding: 0 4px; font-size: 11px; }
	}
	/* mark, name and four links in 360 px */
	@media (max-width: 370px) { .brand { font-size: 10px; } }
</style>
