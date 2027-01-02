<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Workbench route: an inert shell with the workbench's grid tracks paints at once; the workbench code loads after
	// mount (modulepreload started it during HTML parse). Query: ?sim=<id>, ?own=<id>; hash: #d=<share code>,
	// #m=<whole model>. Without a model the start page opens, where one is made in four steps (?setup=<step>).
	import { onMount, type Component } from 'svelte';
	import { resolve } from '$app/paths';
	import { loadStart, loadWorkbench } from '../../lib/shell/lazy';
	import { loadAgain } from '../../lib/shell/code-gone';
	import { appScope } from '../../lib/shell/scope';
	import Preload from '../../lib/shell/Preload.svelte';
	import TopBar from '../../lib/ui/TopBar.svelte';
	import { SIM_IDS } from '../../lib/sims';
	import type { MeasuredSummary } from '../../lib/measured/record';

	let { data }: { data: { preload: string[]; measured: Record<string, MeasuredSummary>; studies: Record<string, string[]> } } = $props();
	let Page = $state.raw<Component<{ simId: string; ownId?: string; carried?: string; share?: string; measured?: Record<string, MeasuredSummary>; studies?: Record<string, string[]> }> | null>(null);
	let failed = $state('');
	let simId = $state('');
	/** no model in the address: the page where one is made */
	let start = $state(false);
	let share = $state('');
	/** a model of the visitor: kept in this browser, or carried by the link */
	let ownId = $state(''), carried = $state('');
	/** model id of the address that no model has */
	let unknown = $state('');

	onMount(() => {
		const at = new URLSearchParams(location.search), q = at.get('sim');
		ownId = at.get('own') ?? '';
		carried = ownId ? '' : (/(?:^#|&)m=([^&]+)/.exec(location.hash)?.[1] ?? '');
		if (ownId || carried) simId = '';
		else if (q && !SIM_IDS.includes(q)) { unknown = q; return; }
		else if (q) simId = q;
		else start = true;
		share = /(?:^#|&)d=([^&]+)/.exec(location.hash)?.[1] ?? '';
		(start ? loadStart() : loadWorkbench()).then((p) => (Page = p as never), (e) => (failed = e instanceof Error ? e.message : String(e)));
	});
</script>

<svelte:head><title>{unknown ? 'Model not found' : start ? 'New model' : 'Workbench'} | applied-multiphysics</title></svelte:head>
<Preload modules={data.preload} />
{#if unknown}
	<div class="none">
		<TopBar page="workbench" />
		<main>
			<h1 class="title">No model named "{unknown}"</h1>
			<p>The link may be old or mistyped. <a href={resolve('/')} data-sveltekit-reload>All examples</a></p>
		</main>
	</div>
{:else if Page}
	<Page {simId} {ownId} {carried} {share} measured={data.measured} studies={data.studies} />
{:else if failed}
	<div class="msg">Failed to load the workbench: {failed} <button onclick={() => void loadAgain(appScope())}>Reload</button></div>
{:else if start}
	<div class="none"><TopBar page="workbench" /></div>
{:else}
	<div class="shell">
		<TopBar page="workbench" sim={simId || undefined}><span class="tb"></span></TopBar>
		<div class="main" aria-hidden="true"><div class="p strip"></div><div class="p"><div class="ph">Model Builder</div></div><div class="sp"></div><div class="p"><div class="ph">Settings</div></div><div class="sp"></div><div class="g"><span class="spin"></span></div></div>
		<div class="sp h"></div>
		<div class="p bot"></div>
	</div>
{/if}

<style>
	.msg { padding: 20px; color: var(--ink-3); }
	.none { height: 100%; display: flex; flex-direction: column; }
	main { padding: 16px 12px; }
	p { margin: 8px 0 0; }
	.shell { height: 100%; display: grid; grid-template-rows: auto minmax(0, 1fr) 3px 170px; background: var(--bg); }
	/* room of the toolbar, so the page does not shift when it arrives */
	.tb { height: var(--ctl); }
	.main { display: grid; grid-template-columns: 24px 220px 3px 340px 3px minmax(0, 1fr); min-height: 0; }
	.p { background: var(--surface); min-height: 0; }
	.ph { height: 24px; display: flex; align-items: center; padding: 0 8px; border-bottom: 1px solid var(--line); color: var(--ink-2); }
	.strip { border-right: 1px solid var(--line); }
	.sp { background: var(--line); }
	.g { background: var(--bg); display: flex; align-items: center; justify-content: center; }
	.spin { width: 18px; height: 18px; border: 2px solid var(--line); border-top-color: var(--accent); border-radius: 50%; animation: r 0.8s linear infinite; }
	/* Settings start hidden (Workbench.svelte SETTINGS_FROM) */
	@media (max-width: 999px) { .main { grid-template-columns: 24px 220px 3px minmax(0, 1fr); } .main > :nth-child(4), .main > :nth-child(5) { display: none; } }
	@keyframes r { to { transform: rotate(360deg); } }
	@media (max-width: 760px) {
		.shell { grid-template-rows: auto minmax(0, 1fr) 0 0; }
		.tb { height: 84px; }
		.main { grid-template-columns: minmax(0, 1fr); }
		.main > .p, .main > .sp { display: none; }
	}
</style>
