<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Banner of the examples page (DevLog-090): one model large, picture left and facts right, the others as small cards that
	// bring theirs to the front. The pictures change by themselves: every loop runs for whole periods, then the next picture
	// of the model, then the next model. That stops while the pointer or the focus is on the front card, in a hidden tab, out
	// of view and with the pause button; with reduced motion there are only stills, changed by hand. Loops load after the page
	// is usable, one at a time; the still, which is the first frame, holds the place. Behind it, faint, the meshes of other
	// models of the library, one after the other.
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { fmt } from '../gfx/ticks';
	import Icon from '../icons/Icon.svelte';
	import { DIMENSIONS } from '../icons/map';
	import PhysicsChain from '../icons/PhysicsChain.svelte';
	import PhysicsIcons from '../icons/PhysicsIcons.svelte';
	import type { CatalogEntry } from '../library/catalog';
	import ModelFacts from '../library/ModelFacts.svelte';
	import Tool from '../ui/Tool.svelte';
	import { BACKS, BANNER, bannerUrl, type Loop } from './banner';

	let { entries, texts }: { entries: readonly CatalogEntry[]; /** description of each model from its file */ texts: Readonly<Record<string, string>> } = $props();
	const items = $derived(BANNER.flatMap((b) => { const e = entries.find((x) => x.id === b.model.id); return e ? [{ ...b, e }] : []; }));

	/** a loop runs for whole periods, about this long; a still stands this long */
	const SHOW = 6;
	let at = $state(0);
	let pic = $state(0);
	const item = $derived(items[at]);
	const shown = $derived(item?.pictures[pic]);

	// ---- when it moves
	let paused = $state(false);
	/** the page is usable */
	let ready = $state(false);
	let still = $state(true);
	let narrow = $state(true);
	let inView = $state(true);
	let tab = $state(true);
	let over = $state(false);
	let focus = $state(false);
	/** loops play */
	const live = $derived(ready && !still && !paused && inView && tab);
	/** pictures change */
	const cycling = $derived(live && !over && !focus);
	let box = $state<HTMLElement>();
	/** mesh behind the banner */
	let bk = $state(0);

	onMount(() => {
		const calm = matchMedia('(prefers-reduced-motion: reduce)'), small = matchMedia('(max-width: 760px)');
		const saves = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
		const look = () => { still = calm.matches || saves(); narrow = small.matches; };
		look();
		calm.addEventListener('change', look); small.addEventListener('change', look);
		const vis = () => (tab = !document.hidden);
		vis();
		document.addEventListener('visibilitychange', vis);
		const io = new IntersectionObserver((r) => (inView = r.at(-1)!.isIntersecting), { rootMargin: '-40px' });
		io.observe(box!);
		let gone = false;
		const go = () => { const f = () => { if (!gone) ready = true; }; if ('requestIdleCallback' in window) requestIdleCallback(f, { timeout: 2000 }); else setTimeout(f, 300); };
		if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
		return () => { gone = true; removeEventListener('load', go); calm.removeEventListener('change', look); small.removeEventListener('change', look); document.removeEventListener('visibilitychange', vis); io.disconnect(); for (const u of Object.values(urls)) URL.revokeObjectURL(u); };
	});

	// ---- the files: each loop is fetched once and played from memory (some servers and browsers need part requests otherwise)
	let urls = $state<Record<string, string>>({});
	const asked = new Set<string>();
	async function load(l: Loop | undefined) {
		if (!l?.video || asked.has(l.video)) return;
		const file = l.video;
		asked.add(file);
		try { const r = await fetch(bannerUrl(file)); if (!r.ok) throw new Error(String(r.status)); urls[file] = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'video/mp4' })); } catch { /* the still stays */ }
	}
	const after = $derived(!item ? null : pic + 1 < item.pictures.length ? { at, pic: pic + 1 } : { at: (at + 1) % items.length, pic: 0 });
	const back = $derived(ready ? BACKS[bk] : undefined);
	$effect(() => {
		if (!live) return;
		// the shown loop first, then the background, then the next loop
		const now = shown?.file, b = narrow ? undefined : back, next = after ? items[after.at]?.pictures[after.pic]?.file : undefined;
		void load(now).then(() => load(b)).then(() => load(next));
	});

	function show(a: number, p = 0) { at = a; pic = p; }
	const next = () => { if (after) show(after.at, after.pic); };
	// a still, and a loop that has not arrived: by the clock
	$effect(() => {
		if (!cycling || !shown || (shown.file.video && urls[shown.file.video])) return;
		const t = setTimeout(next, SHOW * 1000);
		return () => clearTimeout(t);
	});
	/** plays while `live`; tells when a period is over */
	function play(v: HTMLVideoElement, get: () => { live: boolean; onperiod?: (n: number) => void }) {
		let last = 0, n = 0, id = 0, stop = false;
		const see = (t: number) => { if (t < last - 0.05) get().onperiod?.(++n); last = t; };
		const frame = (_: number, m: { mediaTime: number }) => { if (stop) return; see(m.mediaTime); id = v.requestVideoFrameCallback(frame); };
		const time = () => see(v.currentTime);
		if ('requestVideoFrameCallback' in v) id = v.requestVideoFrameCallback(frame); else (v as HTMLVideoElement).addEventListener('timeupdate', time);
		$effect(() => { if (get().live) void v.play().catch(() => {}); else v.pause(); });
		return { destroy() { stop = true; if ('cancelVideoFrameCallback' in v) v.cancelVideoFrameCallback(id); v.removeEventListener('timeupdate', time); v.pause(); } };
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
			if (m.mediaTime < last - 0.05) { stop = true; v.pause(); void nextBack(); return; }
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
	/** a loop that fades out stands: only one plays in front and one behind */
	const rest = (e: Event) => { const x = e.currentTarget as HTMLElement; x.querySelector('video')?.pause(); x.querySelector('canvas')?.dispatchEvent(new Event('rest')); };
	/** the next mesh, once its still is there; its loop comes after that */
	async function nextBack() {
		const i = (bk + 1) % BACKS.length, m = new Image();
		m.src = bannerUrl(BACKS[i]!.poster);
		await m.decode().catch(() => {});
		bk = i;
	}
	// without a loop (phone, or not arrived): by the clock
	$effect(() => {
		if (!live || !back?.video || (!narrow && urls[back.video])) return;
		const t = setTimeout(nextBack, (back.seconds ?? SHOW) * 1000);
		return () => clearTimeout(t);
	});
	const period = (n: number) => { if (cycling && shown && n * (shown.file.seconds ?? SHOW) >= SHOW - 0.01) next(); };

	const href = $derived((id: string, view: string) => `${resolve('/workbench')}?sim=${encodeURIComponent(id)}#v=${encodeURIComponent(view)}`);
	const others = $derived(items.map((x, i) => ({ x, i })).filter(({ i }) => i !== at));
	const soft = $derived(still ? 0 : 350);
	let details = $state(false);
</script>

{#if item && shown}
	<!-- svelte-ignore a11y_no_static_element_interactions (the pointer only holds the pictures) -->
	<div class="banner" bind:this={box} class:details>
		{#if back}
			<div class="back" aria-hidden="true">
				{#key back.poster}
					<div class="fill" transition:fade={{ duration: still ? 0 : 1200 }} onoutrostart={rest}><canvas width="840" height="360" use:paint={() => ({ live: live && !narrow, poster: bannerUrl(back.poster), src: back.video && urls[back.video] })}></canvas></div>
				{/key}
			</div>
		{/if}

		<div class="front" role="group" aria-label={item.e.title} onpointerenter={(e) => (over = e.pointerType !== 'touch')} onpointerleave={() => (over = false)} onfocusin={(e) => (focus = (e.target as Element).matches(':focus-visible'))} onfocusout={() => (focus = false)}>
			<div class="pic">
				<a class="shot" href={href(item.model.id, shown.view)} data-sveltekit-reload data-tip={shown.text} aria-label="{item.e.title}: {shown.label}. Open in the workbench">
					{#key shown.file.poster}
						<div class="fill" transition:fade={{ duration: soft }} onoutrostart={rest}>
							<img src={bannerUrl(shown.file.poster)} alt={shown.text} width="1120" height="840" decoding="async" />
							{#if !still && shown.file.video && urls[shown.file.video]}<video src={urls[shown.file.video]} muted loop playsinline disablepictureinpicture tabindex="-1" aria-hidden="true" use:play={() => ({ live, onperiod: period })}></video>{/if}
						</div>
					{/key}
				</a>
				<div class="which" role="group" aria-label="Pictures of this model">
					{#each item.pictures as p, i (p.key)}<button class:on={i === pic} aria-pressed={i === pic} onclick={() => (pic = i)} data-tip={p.text}>{p.label}</button>{/each}
				</div>
				{#if shown.file.scale}
					{@const c = shown.file.scale}
					<div class="scale" role="img" aria-label="{c.label}, {fmt(c.min)} to {fmt(c.max)} {c.unit}"><span>{c.label}</span><span class="mono">{fmt(c.min)}</span><i style="background: linear-gradient(to right, {c.stops})"></i><span class="mono">{fmt(c.max)} {c.unit}</span></div>
				{/if}
			</div>
			<!-- the facts of all models lie in one cell, so that the banner keeps its height -->
			<div class="info">
				{#each items as x, i (x.model.id)}
					<div class="facts" class:off={i !== at} inert={i !== at}>
						<h2><a href={href(x.model.id, x.pictures[i === at ? pic : 0]!.view)} data-sveltekit-reload>{x.e.title}</a></h2>
						<p>{texts[x.model.id]}</p>
						{#if x.values.length}<dl class="vals">{#each x.values as v (v.label)}<div><dd><b>{fmt(v.value, 4)}</b> {v.unit}</dd><dt>{v.label}</dt></div>{/each}</dl>{/if}
						<div class="chain"><PhysicsChain physics={x.e.physics} couplings={x.e.couplings} /></div>
						<div class="rest">
							<ModelFacts entry={x.e}>
								{#snippet more()}
									<dt>Model</dt><dd><span class="dim3"><Icon name={DIMENSIONS[x.e.dimension].icon} />{DIMENSIONS[x.e.dimension].full}</span>, {x.run.unknowns.toLocaleString('en-US')} unknowns, <span data-tip="Elements of the solved mesh. The cards of the library count the cells before the solve.">{x.run.cells.toLocaleString('en-US')} elements</span></dd>
									<dt>Solve time</dt><dd>{fmt(x.run.ms / 1000, 2)} s <span class="dim">in the browser, on the computer that made the pictures, {x.date}</span></dd>
								{/snippet}
							</ModelFacts>
						</div>
					</div>
				{/each}
			</div>
			<button class="morebtn" aria-expanded={details} onclick={() => (details = !details)}>{details ? 'Less' : 'Details'}</button>
		</div>

		<div class="side">
			{#each others as { x, i }, k (k)}
				<button class="small" onclick={() => show(i)} aria-label="Show {x.e.title}">
					<img src={bannerUrl(x.pictures[0]!.file.poster)} alt="" width="1120" height="840" loading="lazy" decoding="async" />
					<span class="st">{x.e.title}</span>
					<span class="si"><PhysicsIcons physics={x.e.physics} couplings={x.e.couplings} /><span class="dm">{x.e.dimension}</span></span>
				</button>
			{/each}
			<div class="ctl"><Tool icon={paused ? 'run' : 'pause'} name={paused ? 'Play' : 'Pause'} tip={still ? '' : paused ? 'pictures change by themselves' : 'hold the pictures'} no={still ? 'reduced motion is set: pictures change by hand' : ''} onclick={() => (paused = !paused)} /></div>
		</div>
	</div>
{/if}

<style>
	.banner { position: relative; margin: 8px 0 0; padding: 12px; border: 1px solid var(--line); background: var(--bg); overflow: hidden; display: grid; grid-template-columns: minmax(0, 1fr) 176px; gap: 12px; isolation: isolate; }
	.fill, .fill img, .fill video, .fill canvas, .shot { position: absolute; inset: 0; width: 100%; height: 100%; }
	.back { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
	.back canvas { object-fit: cover; object-position: 64% 50%; }

	.front { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(300px, 1fr); gap: 16px; min-width: 0; }
	.pic { position: relative; min-height: 100%; aspect-ratio: 4 / 3; width: 100%; background: var(--bg); border: 1px solid var(--line); }
	.shot img, .shot video { object-fit: contain; }
	.which { position: absolute; left: 6px; top: 6px; display: flex; }
	.which button { height: 20px; padding: 0 7px; font-size: 11px; color: var(--ink-2); }
	.which button + button { border-left: 0; }
	.which button.on { color: var(--accent-ink); }
	.scale { position: absolute; right: 8px; bottom: 7px; display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--ink-2); pointer-events: none; }
	.scale i { width: 96px; height: 8px; }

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
	.dim { color: var(--ink-3); }
	.dim3 { display: inline-flex; align-items: center; gap: 5px; vertical-align: top; }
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
	@media (max-width: 900px) { .front { grid-template-columns: minmax(0, 1fr); } .pic { min-height: 0; aspect-ratio: 16 / 9; } }
	@media (max-width: 760px) {
		.banner { padding: 6px; margin-top: 4px; gap: 8px; }
		/* the body under the text, not enlarged to the height of the banner */
		.back .fill canvas { inset: auto auto 0 calc(50% - 512px); width: 800px; height: 343px; }
		.front { gap: 8px; }
		.which button { height: 32px; padding: 0 12px; }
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
