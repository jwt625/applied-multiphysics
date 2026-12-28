<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Banner of the examples page (DevLog-090): one model large, picture left and facts right, the others as small cards that
	// bring theirs to the front. The pictures change by themselves: every loop runs for whole periods, then the next picture
	// of the model, then the next model. That stops while the pointer or the focus is on the front card, in a hidden tab, out
	// of view and with the pause button; with reduced motion there are only stills, changed by hand. Loops load after the page
	// is usable, one at a time; the still, which is the first frame, holds the place. Behind it, faint, the meshes of other
	// models of the library, one after the other.
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { fmt } from '../gfx/ticks';
	import PhysicsChain from '../icons/PhysicsChain.svelte';
	import PhysicsIcons from '../icons/PhysicsIcons.svelte';
	import type { CatalogEntry } from '../library/catalog';
	import Tool from '../ui/Tool.svelte';
	import { BACKS, BANNER, bannerUrl, modelHref } from './banner';
	import HeroFacts from './HeroFacts.svelte';
	import { moving } from './moving.svelte';
	import Pictures from './Pictures.svelte';

	let { entries, texts }: { entries: readonly CatalogEntry[]; /** description of each model from its file */ texts: Readonly<Record<string, string>> } = $props();
	const items = $derived(BANNER.flatMap((b) => { const e = entries.find((x) => x.id === b.model.id); return e ? [{ ...b, e }] : []; }));

	let at = $state(0);
	let pic = $state(0);
	const item = $derived(items[at]);

	// ---- when it moves
	const { still, narrow, ready } = $derived(moving);
	const urls = $derived(moving.urls);
	let over = $state(false);
	let focus = $state(false);
	/** loops play */
	const live = $derived(moving.on && moving.lead === 'banner');
	let box = $state<HTMLElement>();
	/** mesh behind the banner */
	let bk = $state(0);

	onMount(() => moving.see('banner', box!));
	const after = $derived(!item ? null : pic + 1 < item.pictures.length ? { at, pic: pic + 1 } : { at: (at + 1) % items.length, pic: 0 });
	const back = $derived(ready ? BACKS[bk] : undefined);
	/** brings a picture to the front once it is there; one that cannot be loaded does not replace the shown one */
	let asked = 0;
	async function show(a: number, p = 0): Promise<boolean> {
		const me = ++asked, ok = await moving.has(items[a]!.pictures[p]!.file);
		if (ok && me === asked) { at = a; pic = p; }
		return ok || me !== asked;
	}
	async function next() {
		const all = items.flatMap((x, a) => x.pictures.map((_, p) => [a, p] as const)), now = all.findIndex(([a, p]) => a === at && p === pic);
		for (let k = 1; k < all.length; k++) if (await show(...all[(now + k) % all.length]!)) return;
	}
	/** the mesh behind, painted: with two video elements on a page the browser slows the whole page down to their frame rate.
	 *  No line gets brighter than --mesh-line, so that the text in front keeps its contrast at every moment */
	function paint(c: HTMLCanvasElement, get: () => { live: boolean; poster: string; src?: string }) {
		const g = c.getContext('2d', { alpha: false })!, css = getComputedStyle(c), bg = css.getPropertyValue('--bg'), top = css.getPropertyValue('--mesh-line');
		const v = document.createElement('video'), still = new Image();
		let id = 0, stop = false, last = 0, moved = false;
		const put = (x: CanvasImageSource) => {
			g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
			g.globalAlpha = 0.5; g.drawImage(x, 0, 0, c.width, c.height);
			g.globalAlpha = 1; g.globalCompositeOperation = 'darken'; g.fillStyle = top; g.fillRect(0, 0, c.width, c.height);
		};
		const draw = (_: number, m: { mediaTime: number }) => {
			if (stop) return;
			if (m.mediaTime < last - 0.05) void nextBack();
			// the loop of the next mesh is there when this swing ends
			if (m.mediaTime > v.duration - 5) void moving.load(BACKS[(bk + 1) % BACKS.length]);
			last = m.mediaTime; moved = true; put(v); id = v.requestVideoFrameCallback(draw);
		};
		g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
		still.onload = () => { if (!moved) put(still); };
		still.src = get().poster;
		v.muted = true; v.loop = true; v.playsInline = true;
		// without the callback the still stays
		if ('requestVideoFrameCallback' in v) $effect(() => {
			const { live, src } = get();
			if (src && v.src !== src) v.src = src;
			if (!live || !src) return;
			id = v.requestVideoFrameCallback(draw);
			void v.play().catch(() => {});
			return () => { v.pause(); v.cancelVideoFrameCallback(id); };
		});
		c.addEventListener('rest', () => { stop = true; v.pause(); });
		return { destroy() { stop = true; v.pause(); v.removeAttribute('src'); v.load(); } };
	}
	/** a mesh that fades out stands: only one is played */
	const rest = (e: Event) => { (e.currentTarget as HTMLElement).querySelector('canvas')?.dispatchEvent(new Event('rest')); };
	/** the next mesh whose still can be loaded, its loop comes after that; the present one stays until then, also when there is none */
	let looking = false;
	async function nextBack() {
		if (looking) return;
		looking = true;
		for (let k = 1; k < BACKS.length; k++) { const i = (bk + k) % BACKS.length; if (await moving.has(BACKS[i]!)) { bk = i; break; } }
		looking = false;
	}
	// without a loop (phone, or not arrived): by the clock
	$effect(() => {
		if (!live || !back?.video || (!narrow && urls[back.video])) return;
		const t = setInterval(nextBack, (back.seconds ?? 16) * 1000);
		return () => clearInterval(t);
	});

	const others = $derived(items.map((x, i) => ({ x, i })).filter(({ i }) => i !== at));
	let details = $state(false);
</script>

{#if item}
	<!-- svelte-ignore a11y_no_static_element_interactions (the pointer only holds the pictures) -->
	<div class="banner" class:details>
		{#if back}
			<div class="back" aria-hidden="true">
				{#key back.poster}
					<div class="fill" transition:fade={{ duration: still ? 0 : 1200 }} onoutrostart={rest}><canvas width="840" height="360" use:paint={() => ({ live: live && !narrow, poster: bannerUrl(back.poster), src: back.video && urls[back.video] })}></canvas></div>
				{/key}
			</div>
		{/if}

		<div class="front" role="group" aria-label={item.e.title} onpointerenter={(e) => (over = e.pointerType !== 'touch')} onpointerleave={() => (over = false)} onfocusin={(e) => (focus = (e.target as Element).matches(':focus-visible'))} onfocusout={() => (focus = false)}>
			<!-- the facts of all models lie in one cell, so that the banner keeps its height -->
			<div class="info">
				{#each items as x, i (x.model.id)}
					<div class="facts" class:off={i !== at} inert={i !== at}>
						<h2><a href={modelHref(x.model.id, x.pictures[i === at ? pic : 0]!.view)} data-sveltekit-reload>{x.e.title}</a></h2>
						<p>{texts[x.model.id]}</p>
						{#if x.values.length}<dl class="vals">{#each x.values as v (v.label)}<div><dd><b>{fmt(v.value, 4)}</b> {v.unit}</dd><dt>{v.label}</dt></div>{/each}</dl>{/if}
						<div class="chain"><PhysicsChain physics={x.e.physics} couplings={x.e.couplings} /></div>
						<div class="rest">
							<HeroFacts entry={x.e} item={x} />
						</div>
					</div>
				{/each}
			</div>
			<button class="morebtn" aria-expanded={details} onclick={() => (details = !details)}>{details ? 'Less' : 'Details'}</button>
			<div class="pic" bind:this={box}><Pictures entry={item.e} pictures={item.pictures} at={pic} onpick={(p) => void show(at, p)} {live} hold={over || focus} onend={next} then={[narrow ? undefined : back, after ? items[after.at]?.pictures[after.pic]?.file : undefined]} /></div>
		</div>

		<div class="side">
			{#each others as { x, i }, k (k)}
				<button class="small" onclick={() => void show(i)} aria-label="Show {x.e.title}">
					<img src={bannerUrl(x.pictures[0]!.file.poster)} alt="" width="1120" height="840" loading="lazy" decoding="async" />
					<span class="st">{x.e.title}</span>
					<span class="si"><PhysicsIcons physics={x.e.physics} couplings={x.e.couplings} /><span class="dm">{x.e.dimension}</span></span>
				</button>
			{/each}
			<div class="ctl"><Tool icon={moving.paused ? 'run' : 'pause'} name={moving.paused ? 'Play' : 'Pause'} tip={still ? '' : moving.paused ? 'pictures change by themselves' : 'hold the pictures of the page'} no={still ? 'reduced motion is set: pictures change by hand' : ''} onclick={() => (moving.paused = !moving.paused)} /></div>
		</div>
	</div>
{/if}

<style>
	.banner { position: relative; margin: 8px 0 0; padding: 12px; border: 1px solid var(--line); background: var(--bg); overflow: hidden; display: grid; grid-template-columns: minmax(0, 1fr) 176px; gap: 12px; isolation: isolate; }
	.fill, .fill canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
	.back { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
	.back canvas { object-fit: cover; object-position: 64% 50%; }

	.front { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(300px, 1fr); gap: 16px; min-width: 0; }
	/* wide: at the left; where the two are stacked the text comes first */
	.pic { order: -1; position: relative; min-height: 100%; aspect-ratio: 4 / 3; width: 100%; background: var(--bg); border: 1px solid var(--line); }

	.info { display: grid; align-items: start; min-width: 0; }
	.facts { grid-area: 1 / 1; min-width: 0; font-size: 12px; line-height: 1.4; }
	.facts.off { visibility: hidden; }
	h2 { margin: 0; font-size: var(--section-title); line-height: 24px; font-weight: 600; }
	h2 a { color: var(--ink); }
	h2 a:hover { text-decoration: underline; }
	p { margin: 4px 0 0; color: var(--ink-2); }
	.vals { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; margin: 10px 0 0; padding: 8px 0; border-top: 1px solid var(--line-2); border-bottom: 1px solid var(--line-2); }
	.vals div { display: flex; flex-direction: column; min-width: 0; }
	.vals dd { margin: 0; font: 12px var(--mono); color: var(--ink-2); }
	.vals b { font-size: 14px; color: var(--ink); }
	.vals dt { font-size: 11px; color: var(--ink-3); }
	.chain { margin-top: 10px; }
	.rest { margin-top: 8px; }
	.rest > :global(dl:first-child) { grid-template-columns: 84px 1fr; }
	.morebtn { display: none; }

	.side { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
	.small { display: flex; flex-direction: column; flex: 0 0 auto; height: auto; padding: 0 0 5px; text-align: left; white-space: normal; background: var(--surface); border: 1px solid var(--line); }
	.small:hover:not(:disabled) { background: var(--surface-3); border-color: var(--line-2); }
	.small img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; border-bottom: 1px solid var(--line); }
	.st { padding: 4px 6px 2px; font-weight: 600; line-height: 16px; }
	.si { padding: 0 6px; display: flex; align-items: center; }
	.dm { margin-left: auto; font: 10px var(--mono); color: var(--ink-3); }
	.ctl { margin-top: auto; align-self: flex-end; display: flex; }

	@media (max-width: 1240px) {
		.banner { grid-template-columns: minmax(0, 1fr); }
		.side { flex-direction: row; }
		.small { flex: 1 1 0; display: grid; grid-template-columns: 84px minmax(0, 1fr); padding: 0; align-content: start; }
		.small img { grid-row: 1 / 3; height: 100%; border-bottom: 0; border-right: 1px solid var(--line); }
		.si { padding-bottom: 5px; }
		.ctl { margin: 0; }
	}
	@media (max-width: 900px) { .front { grid-template-columns: minmax(0, 1fr); } .pic { order: 0; min-height: 0; aspect-ratio: 16 / 9; } }
	@media (max-width: 760px) {
		.banner { padding: 6px; margin-top: 4px; gap: 8px; }
		/* the body under the text, not enlarged to the height of the banner */
		.back .fill canvas { inset: auto auto 0 calc(50% - 512px); width: 800px; height: 343px; }
		.front { gap: 8px; }
		.morebtn { display: block; width: 100%; height: 32px; color: var(--ink-2); }
		.banner:not(.details) .rest { display: none; }
		/* the facts of the models differ less in height, and what is left lies between their parts */
		.info { align-items: stretch; }
		.facts { display: flex; flex-direction: column; justify-content: space-between; }
		.chain > :global(.ph) { display: flex; flex-wrap: wrap; column-gap: 6px; }
		.chain :global(.k) { transform: none; }
		.small { grid-template-columns: minmax(0, 1fr); }
		.small img { display: none; }
		.side { flex-wrap: wrap; }
	}
	@media (max-width: 560px) { .pic { aspect-ratio: 4 / 3; } .st { min-height: 54px; } }
</style>
