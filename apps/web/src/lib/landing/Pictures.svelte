<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The pictures of one model, large, for the banner and the sections of the examples page (DevLog-090): a click opens the
	// shown one in the workbench. While `live`, its loop runs for whole periods and then `onend` is called; a still, and a
	// loop that has not arrived, by the clock. The still is the first frame of the loop and holds its place. At its foot from
	// the left: pause, colour scale, and in the corner the physics as on the cards.
	import { fade } from 'svelte/transition';
	import { fmt } from '../gfx/ticks';
	import PhysicsIcons from '../icons/PhysicsIcons.svelte';
	import type { CatalogEntry } from '../library/catalog';
	import Tool from '../ui/Tool.svelte';
	import { bannerUrl, modelHref, type BannerPicture, type Loop } from './banner';
	import { moving } from './moving.svelte';

	let { entry, pause = false, pictures, at, live, hold = false, onend, onpick, then = [] }: { entry: CatalogEntry; /** with the pause button in the corner */ pause?: boolean; pictures: readonly BannerPicture[]; /** picture shown */ at: number; /** loops play */ live: boolean; /** the picture stays */ hold?: boolean; onend: () => void; /** a picture was chosen by hand */ onpick: (i: number) => void; /** loops to fetch after the shown one, in this order */ then?: ReadonlyArray<Loop | undefined> } = $props();
	/** a loop runs for whole periods, about this long; a still stands this long */
	const SHOW = 6;
	const shown = $derived(pictures[at]!);
	const { still, urls } = $derived(moving);
	// the colour scale stands between the pause button and the icons: its bar gets shorter, then it takes the line above
	let wide = $state(0), icons = $state(0), t1 = $state(0), t2 = $state(0), t3 = $state(0), ctl = $state(0), high = $state(0);
	/** gaps, padding and border of the scale with its texts */
	const words = $derived(t1 + t2 + t3 + 28);
	const lead = $derived(pause && ctl ? ctl + 7 : 3);
	const room = $derived(wide - lead - icons - 7 - words);
	const above = $derived(room < 32);
	const bar = $derived(Math.max(32, Math.min(96, above ? wide - 6 - words : room)));
	const soft = $derived(still ? 0 : 350);
	/** part of the loop that is shown, for loops with a name for each part */
	let part = $state(0);

	$effect(() => {
		if (!live) return;
		const all = [shown.file, ...then];
		void (async () => { for (const l of all) await moving.load(l); })();
	});
	$effect(() => {
		if (!live || hold || (shown.file.video && urls[shown.file.video])) return;
		const t = setInterval(onend, SHOW * 1000);
		return () => clearInterval(t);
	});
	const period = (n: number) => { if (live && !hold && n * (shown.file.seconds ?? SHOW) >= SHOW - 0.01) onend(); };
	const mark = (t: number) => { const m = shown.file.marks; if (m) part = Math.min(m.length - 1, Math.floor((t / shown.file.seconds!) * m.length + 0.01)); };
	/** plays while `live`; tells when a period is over */
	function play(v: HTMLVideoElement, get: () => { live: boolean; onperiod: (n: number) => void }) {
		let last = 0, n = 0, id = 0, stop = false;
		const see = (t: number) => { if (stop) return; if (t < last - 0.05) get().onperiod(++n); last = t; mark(t); };
		const frame = (_: number, m: { mediaTime: number }) => { if (stop) return; see(m.mediaTime); id = v.requestVideoFrameCallback(frame); };
		const time = () => see(v.currentTime);
		if ('requestVideoFrameCallback' in v) id = v.requestVideoFrameCallback(frame); else (v as HTMLVideoElement).addEventListener('timeupdate', time);
		$effect(() => { if (get().live) void v.play().catch(() => {}); else v.pause(); });
		v.addEventListener('rest', () => { stop = true; v.pause(); });
		return { destroy() { stop = true; if ('cancelVideoFrameCallback' in v) v.cancelVideoFrameCallback(id); v.removeEventListener('timeupdate', time); v.pause(); } };
	}
	/** a loop that fades out stands: only one plays */
	const rest = (e: Event) => { (e.currentTarget as HTMLElement).querySelector('video')?.dispatchEvent(new Event('rest')); part = 0; };
</script>

<a class="shot" bind:clientWidth={wide} href={modelHref(entry.id, shown.view)} data-sveltekit-reload data-tip={shown.text} aria-label="{entry.title}: {shown.label}. Open in the workbench">
	{#key shown.file.poster}
		<div class="fill" transition:fade={{ duration: soft }} onoutrostart={rest}>
			<img src={bannerUrl(shown.file.poster)} alt={shown.text} width="1120" height="840" decoding="async" />
			{#if !still && shown.file.video && urls[shown.file.video]}<video src={urls[shown.file.video]} muted loop playsinline disablepictureinpicture tabindex="-1" aria-hidden="true" use:play={() => ({ live, onperiod: period })}></video>{/if}
		</div>
	{/key}
	<span class="plate" bind:offsetWidth={icons}><PhysicsIcons physics={entry.physics} couplings={entry.couplings} /></span>
</a>
{#if pause}<div class="ctl" bind:offsetWidth={ctl} bind:offsetHeight={high}><Tool icon={moving.paused ? 'run' : 'pause'} name={moving.paused ? 'Play' : 'Pause'} tip={moving.paused ? 'pictures change by themselves' : 'hold the pictures of the page'} onclick={() => (moving.paused = !moving.paused)} /></div>{/if}
{#if pictures.length > 1}
	<div class="which" role="group" aria-label="Pictures of this model">
		{#each pictures as p, i (p.key)}<button class:on={i === at} aria-pressed={i === at} onclick={() => onpick(i)} data-tip={p.text}>{p.label}</button>{/each}
	</div>
{/if}
{#if shown.file.marks}<div class="mark mono">{shown.file.marks[part]}</div>{/if}
{#if shown.file.scale}
	{@const c = shown.file.scale}
	<div class="scale" style:left="{above ? 3 : lead}px" style:bottom="{above ? Math.max(20, high) + 7 : 3}px" role="img" aria-label="{c.label}, {fmt(c.min, 4)} to {fmt(c.max, 4)} {c.unit}"><span bind:offsetWidth={t1}>{c.label}</span><span class="mono" bind:offsetWidth={t2}>{fmt(c.min, 4)}</span><i style:width="{bar}px" style:background="linear-gradient(to right, {c.stops})"></i><span class="mono" bind:offsetWidth={t3}>{fmt(c.max, 4)} {c.unit}</span></div>
{/if}

<style>
	.shot, .fill, .fill img, .fill video { position: absolute; inset: 0; width: 100%; height: 100%; }
	.fill img, .fill video { object-fit: contain; }
	.which { position: absolute; left: 6px; top: 6px; display: flex; }
	.which button { height: 20px; padding: 0 7px; font-size: 11px; color: var(--ink-2); }
	.which button + button { border-left: 0; }
	.which button.on { color: var(--accent-ink); }
	.mark { position: absolute; right: 8px; top: 8px; font-size: 12px; color: var(--ink); pointer-events: none; }
	.plate, .scale { position: absolute; bottom: 3px; height: 20px; padding: 0 4px; display: inline-flex; align-items: center; background: color-mix(in srgb, var(--bg) 86%, transparent); border: 1px solid var(--line); }
	.plate { right: 3px; }
	.scale { gap: 6px; font-size: 11px; color: var(--ink-2); pointer-events: none; }
	.ctl { position: absolute; left: 3px; bottom: 3px; display: flex; }
	.scale span { white-space: nowrap; }
	.scale i { flex: none; height: 8px; }
	@media (max-width: 760px) { .which button { height: 32px; padding: 0 12px; } }
</style>
