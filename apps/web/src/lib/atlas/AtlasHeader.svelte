<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Header of the Materials pages, the same bar as on the examples page.
	import { resolve } from '$app/paths';
	import Brand from '../ui/Brand.svelte';
	import GitHubMark from '../ui/GitHubMark.svelte';
	import { DEFAULT_SIM, HEROES } from '../sims';
</script>

<header>
	<a class="brand" href={resolve('/')} data-tip="Examples"><Brand name="applied-multiphysics" /></a>
	<span class="gap"></span>
	<nav>
		<a href={resolve(`/workbench?sim=${DEFAULT_SIM}`)} data-sveltekit-reload>Workbench</a>
		<a href={resolve('/play/[sim]', { sim: HEROES[0] ?? DEFAULT_SIM })} data-sveltekit-reload>Play</a>
		<a class="on" href={resolve('/materials')}>Materials</a>
		<a href="https://github.com/jwt625/applied-multiphysics" rel="noopener" aria-label="GitHub" data-tip="GitHub: source (GPL-3.0-or-later)"><GitHubMark /></a>
	</nav>
</header>

<style>
	header { display: flex; align-items: center; gap: 10px; height: 34px; padding: 0 12px; background: var(--surface); border-bottom: 1px solid var(--line); flex: none; }
	.brand { font-weight: 600; white-space: nowrap; color: var(--ink); }
	.gap { flex: 1 1 auto; }
	nav { display: flex; gap: 2px; flex: 0 0 auto; }
	nav a { height: 22px; display: inline-flex; align-items: center; padding: 0 8px; border: 1px solid var(--border); background: var(--surface-3); color: var(--ink); }
	nav a:hover { background: #30302d; }
	nav a.on { background: #2462b5; border-color: #2462b5; color: #ffffff; }
	@media (max-width: 640px) { header { padding: 0 8px; gap: 4px; } .brand { font-size: 11px; } nav { gap: 1px; } nav a { padding: 0 4px; font-size: 11px; } }
</style>
