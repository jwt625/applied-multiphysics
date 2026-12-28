<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One model of a section shown large between its title and its cards (DevLog-090), as in the banner: picture, numbers,
	// physics and facts. Nothing of it is fetched before the section comes near; of all that are in view only one plays.
	import { onMount } from 'svelte';
	import { fmt } from '../gfx/ticks';
	import PhysicsChain from '../icons/PhysicsChain.svelte';
	import type { CatalogEntry } from '../library/catalog';
	import Tool from '../ui/Tool.svelte';
	import { modelHref, type BannerItem } from './banner';
	import HeroFacts from './HeroFacts.svelte';
	import { moving } from './moving.svelte';
	import Pictures from './Pictures.svelte';

	let { item, entry, text }: { item: BannerItem; entry: CatalogEntry; /** description from the model file */ text: string } = $props();
	const id = $derived(item.model.id);
	let box = $state<HTMLElement>(), stage = $state<HTMLElement>();
	let near = $state(false);
	let over = $state(false), focus = $state(false), details = $state(false);
	let at = $state(0);
	/** a picture that cannot be loaded does not replace the shown one */
	let asked = 0;
	async function pick(i: number) { const me = ++asked; if (await moving.has(item.pictures[i]!.file) && me === asked) at = i; }
	const next = () => { if (item.pictures.length > 1) void pick((at + 1) % item.pictures.length); };
	const live = $derived(moving.on && near && moving.lead === id);

	onMount(() => {
		// the examples scroll in their own element: its edge, not that of the window, is what a section comes near to
		const io = new IntersectionObserver((r) => { if (r.at(-1)!.isIntersecting) { near = true; io.disconnect(); } }, { root: box!.closest('.view'), rootMargin: '400px 0px' });
		io.observe(box!);
		const off = moving.see(id, stage!);
		return () => { io.disconnect(); off(); };
	});
</script>

<div class="hero" class:details bind:this={box} role="group" aria-label={entry.title} onpointerenter={(e) => (over = e.pointerType !== 'touch')} onpointerleave={() => (over = false)} onfocusin={(e) => (focus = (e.target as Element).matches(':focus-visible'))} onfocusout={() => (focus = false)}>
	<div class="pic" bind:this={stage}>
		{#if near}<Pictures {id} title={entry.title} pictures={item.pictures} {at} onpick={(i) => void pick(i)} {live} hold={over || focus} onend={next} then={[item.pictures[(at + 1) % item.pictures.length]?.file]} />{/if}
		{#if !moving.still}<div class="ctl"><Tool icon={moving.paused ? 'run' : 'pause'} name={moving.paused ? 'Play' : 'Pause'} tip={moving.paused ? 'pictures change by themselves' : 'hold the pictures of the page'} onclick={() => (moving.paused = !moving.paused)} /></div>{/if}
	</div>
	<div class="info">
		<h3><a href={modelHref(id, item.pictures[at]!.view)} data-sveltekit-reload>{entry.title}</a></h3>
		<p>{text}</p>
		<dl class="vals">{#each item.values as v (v.label)}<div><dd><b>{fmt(v.value, 4)}</b> {v.unit}</dd><dt>{v.label}</dt></div>{/each}</dl>
		<PhysicsChain physics={entry.physics} couplings={entry.couplings} />
	</div>
	<div class="rest"><HeroFacts {entry} {item} /></div>
	<button class="morebtn" aria-expanded={details} onclick={() => (details = !details)}>{details ? 'Less' : 'Details'}</button>
</div>

<style>
	.hero { display: grid; grid-template-columns: minmax(0, 468px) minmax(0, 1.1fr) minmax(0, 1fr); gap: 16px; margin: 8px 0; padding: 12px; border: 1px solid var(--line); background: var(--bg); font-size: 12px; line-height: 1.4; }
	.pic { position: relative; align-self: start; aspect-ratio: 3 / 2; width: 100%; background: var(--bg); border: 1px solid var(--line); }
	.ctl { position: absolute; left: 6px; bottom: 6px; display: flex; }
	.info, .rest { min-width: 0; }
	h3 { margin: 0; font-size: 14px; line-height: 20px; font-weight: 600; }
	h3 a { color: var(--ink); }
	h3 a:hover { text-decoration: underline; }
	p { margin: 4px 0 0; color: var(--ink-2); }
	.vals { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; margin: 10px 0; padding: 8px 0; border-top: 1px solid var(--line-2); border-bottom: 1px solid var(--line-2); }
	.vals div { display: flex; flex-direction: column; min-width: 0; }
	.vals dd { margin: 0; font: 12px var(--mono); color: var(--ink-2); }
	.vals b { font-size: 14px; color: var(--ink); }
	.vals dt { font-size: 11px; color: var(--ink-3); }
	.rest > :global(dl:first-child) { grid-template-columns: 84px 1fr; margin-top: 0; }
	.morebtn { display: none; }
	@media (max-width: 1240px) {
		.hero { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); }
		.rest { grid-column: 1 / -1; }
	}
	@media (max-width: 760px) {
		.hero { grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 6px; margin: 6px 0; }
		.morebtn { display: block; width: 100%; height: 32px; color: var(--ink-2); }
		.hero:not(.details) .rest { display: none; }
		.info > :global(.ph) { display: flex; flex-wrap: wrap; column-gap: 6px; }
		.info :global(.k) { transform: none; }
	}
</style>
