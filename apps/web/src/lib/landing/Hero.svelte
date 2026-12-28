<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One model of a section shown large at the start of its cards (DevLog-090), instead of its card: picture, numbers and
	// physics; the facts of the hover card lie over the picture on request. It is as high as the rows of cards beside it.
	// Nothing of it is fetched before the section comes near; of all that are in view only one plays.
	import { onMount } from 'svelte';
	import { fmt } from '../gfx/ticks';
	import PhysicsChain from '../icons/PhysicsChain.svelte';
	import { resultTag, type CatalogEntry } from '../library/catalog';
	import LevelTags from '../library/LevelTags.svelte';
	import { cardAnchor } from '../library/groups';
	import Tool from '../ui/Tool.svelte';
	import { modelHref, type BannerItem } from './banner';
	import HeroFacts from './HeroFacts.svelte';
	import { moving } from './moving.svelte';
	import Pictures from './Pictures.svelte';

	let { item, entry, text, span, rows, shape, marked = false }: { /** columns and rows of the grid of cards that it takes */ span: number; rows: number; /** top: over the full width; flat: one row high, picture left */ shape: 'top' | 'flat' | 'tall'; /** the tree has just led here */ marked?: boolean; item: BannerItem; entry: CatalogEntry; /** description from the model file */ text: string } = $props();
	const id = $derived(item.model.id);
	let box = $state<HTMLElement>(), stage = $state<HTMLElement>();
	let near = $state(false);
	let over = $state(false), focus = $state(false), details = $state(false);
	let at = $state(0);
	/** a picture that cannot be loaded does not replace the shown one */
	let asked = 0;
	async function pick(i: number) { const me = ++asked; if (await moving.has(item.pictures[i]!.file) && me === asked) at = i; }
	const next = () => { if (item.pictures.length > 1) void pick((at + 1) % item.pictures.length); };
	const live = $derived(moving.on && near && !details && moving.lead === id);

	onMount(() => {
		// the examples scroll in their own element: its edge, not that of the window, is what a section comes near to
		const io = new IntersectionObserver((r) => { if (r.at(-1)!.isIntersecting) { near = true; io.disconnect(); } }, { root: box!.closest('.view'), rootMargin: '400px 0px' });
		io.observe(box!);
		const off = moving.see(id, stage!);
		return () => { io.disconnect(); off(); };
	});
</script>

<div class="hero card" id={cardAnchor(id)} class:marked class:top={shape === 'top'} class:flat={shape === 'flat'} style:grid-column={shape === 'top' ? '1 / -1' : `span ${span}`} style:grid-row="span {rows}" bind:this={box} role="group" aria-label={entry.title} onpointerenter={(e) => (over = e.pointerType !== 'touch')} onpointerleave={() => (over = false)} onfocusin={(e) => (focus = (e.target as Element).matches(':focus-visible'))} onfocusout={() => (focus = false)}>
	<div class="pic" bind:this={stage}>
		{#if near}<Pictures {id} title={entry.title} pictures={item.pictures} {at} onpick={(i) => void pick(i)} {live} hold={over || focus} onend={next} then={[item.pictures[(at + 1) % item.pictures.length]?.file]} />{/if}
		{#if !moving.still}<div class="ctl"><Tool icon={moving.paused ? 'run' : 'pause'} name={moving.paused ? 'Play' : 'Pause'} tip={moving.paused ? 'pictures change by themselves' : 'hold the pictures of the page'} onclick={() => (moving.paused = !moving.paused)} /></div>{/if}
		{#if details}<div class="facts" id="facts-{id}"><p>{text}</p><HeroFacts {entry} {item} /></div>{/if}
	</div>
	<div class="info">
		<div class="head"><a class="hit" href={modelHref(id, item.pictures[at]!.view)} data-sveltekit-reload>{entry.title}</a><button aria-expanded={details} aria-controls="facts-{id}" onclick={() => (details = !details)}>{details ? 'Picture' : 'Details'}</button></div>
		<dl>{#each item.values as v (v.label)}<div><dd><b>{fmt(v.value, 4)}</b> {v.unit}</dd><dt>{v.label}</dt></div>{/each}</dl>
		<div class="ph"><PhysicsChain physics={entry.physics} couplings={entry.couplings} /><span class="tags" data-model={id}><LevelTags result={resultTag(entry)} /></span><span class="dim">{entry.dimension}, {item.run.unknowns.toLocaleString('en-US')} unknowns</span></div>
	</div>
</div>

<style>
	.hero { display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--line); background: var(--surface); font-size: 12px; line-height: 1.4; transition: background-color 0.4s; }
	.hero.marked { background: var(--active); border-color: var(--active); }
	/* what the numbers leave of the height of the rows */
	.pic { position: relative; flex: 1 1 0; min-height: 200px; background: var(--bg); border-bottom: 1px solid var(--line); }
	.top .pic { flex: none; height: min(66vw, 360px); }
	.flat { flex-direction: row; }
	.flat .pic { min-height: 0; border-bottom: 0; border-right: 1px solid var(--line); }
	.flat .info { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; }
	.flat .ph { margin-top: auto; }
	.ctl { position: absolute; left: 6px; bottom: 6px; display: flex; }
	.facts { position: absolute; inset: 0; overflow: auto; padding: 8px 10px; background: var(--bg); }
	.facts > :global(dl:first-of-type) { grid-template-columns: 84px 1fr; }
	p { margin: 0; color: var(--ink-2); }
	.head { display: flex; align-items: flex-start; gap: 8px; padding: 6px 8px 0; }
	.head button { flex: none; margin-left: auto; height: 20px; padding: 0 7px; font-size: 11px; color: var(--ink-2); }
	.hit { min-width: 0; font-size: 14px; line-height: 20px; font-weight: 600; color: var(--ink); }
	.hit:hover { text-decoration: underline; }
	dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 4px 12px; margin: 4px 0 0; padding: 0 8px; }
	dl div { display: flex; flex-direction: column; min-width: 0; }
	dd { margin: 0; font: 12px var(--mono); color: var(--ink-2); }
	b { font-size: 14px; color: var(--ink); }
	dt { font-size: 11px; line-height: 14px; color: var(--ink-3); }
	.ph { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; padding: 6px 8px; color: var(--ink-2); }
	.tags { display: inline-flex; flex-wrap: wrap; gap: 3px; margin-left: auto; }
	.dim { color: var(--ink-3); }
	@media (prefers-reduced-motion: reduce) { .hero { transition: none; } }
	@media (max-width: 760px) { .head button { height: 32px; padding: 0 12px; } }
</style>
