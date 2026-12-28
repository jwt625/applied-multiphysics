<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Chooses what Play shows: the button of the model library of the workbench, with the few Play views in a menu.
	// Another view is another page; `self` puts the link that holds the visitor's changes into the address first, so the
	// browser's Back finds them.
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Icon from '../icons/Icon.svelte';
	import Menu, { type MenuAt } from '../ui/Menu.svelte';
	import { PLAY_VIEWS } from './views';
	let { current, self }: { current: string; self?: () => string } = $props();
	/** why the real-time panels do not run here ('' = they do) */
	let noGpu = $state('');
	let open = $state.raw<{ at: MenuAt; keys: boolean } | null>(null);
	let el = $state<HTMLButtonElement>();
	let shut = 0;
	const cur = $derived(PLAY_VIEWS.find((v) => v.id === current));
	const items = $derived(PLAY_VIEWS.map((v, i) => ({ id: v.id, label: v.title, icon: v.icon, tip: v.tip, on: v.id === current, no: v.live ? noGpu : '', head: i === 0 ? 'Models' : v.live && !PLAY_VIEWS[i - 1]!.live ? `Real-time panels${noGpu ? ' (need WebGPU)' : ''}` : undefined })));
	onMount(() => {
		const gpu = (navigator as Navigator & { gpu?: GPU }).gpu, no = 'needs WebGPU, which this browser lacks';
		if (!gpu) noGpu = no;
		else gpu.requestAdapter().then((a) => { if (!a) noGpu = no; }, () => (noGpu = no));
	});
	function flip(e: MouseEvent) {
		if (open || e.timeStamp - shut < 250) { open = null; return; }
		const r = el!.getBoundingClientRect();
		open = { at: { x: r.left, y: r.bottom + 2 }, keys: e.detail === 0 };
	}
	function go(id: string) {
		open = null;
		if (id === current) return;
		if (self) history.replaceState(history.state, '', self());
		location.href = PLAY_VIEWS.find((v) => v.id === id)!.live ? resolve('/play/rt/[kernel]', { kernel: id }) : resolve('/play/[sim]', { sim: id });
	}
</script>

<div class="lib">
	<button class="trig" class:on={!!open} bind:this={el} onclick={flip} aria-haspopup="menu" aria-expanded={!!open} aria-label={`Play view: ${cur?.title ?? current}`} data-tip={open ? undefined : 'Choose a Play view'}>
		{#if cur}<Icon name={cur.icon} />{/if}<span class="tt">{cur?.title ?? current}</span><span class="caret"></span>
	</button>
</div>
{#if open}<Menu {items} at={open.at} first={open.keys} name="Play views" onpick={(i) => go(i.id)} onclose={() => { shut = performance.now(); open = null; }} />{/if}

<style>
	/* the button of library/LibraryPicker.svelte */
	.lib { display: flex; flex: 0 1 auto; min-width: 90px; }
	.trig { display: inline-flex; align-items: center; gap: 6px; max-width: 340px; min-width: 0; padding: 0 6px; background: var(--surface-2); }
	.trig:hover:not(:disabled), .trig.on, .trig.on:hover:not(:disabled) { background: var(--surface-3); color: var(--ink); border-color: var(--border); }
	.trig :global(svg) { flex: none; height: 14px; width: auto; color: var(--ink-2); }
	.tt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.caret { flex: none; border: 4px solid transparent; border-top-color: var(--ink-3); border-bottom: 0; }
</style>
