<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Up to three small silent loops side by side, each with a text. Fetched only when this is shown and played from
	// memory; before that, with reduced motion and with a data saver the stills. Not shown, it only keeps its place.
	import type { Snippet } from 'svelte';
	import { asset } from '$app/paths';
	let { dir, files, text, rows = false, shown = true }: { /** folder in static/previews */ dir: string; /** names without ending; '' = a text without a film */ files: readonly string[]; /** what stands with film number i */ text: Snippet<[number]>; /** on a phone each film beside its text, one below the other */ rows?: boolean; /** nothing is fetched before this is true */ shown?: boolean } = $props();
	const url = (f: string) => asset(`previews/${dir}/${f}` as Parameters<typeof asset>[0]);
	let films = $state<Record<string, string>>({}), runs = $state<Record<string, boolean>>({}), gone = $state<Record<string, boolean>>({});
	// svelte-ignore state_referenced_locally (from then on they stay)
	let once = $state(shown);
	$effect(() => { if (shown) once = true; });
	$effect(() => {
		if (!once) return;
		const saves = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
		if (saves || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const stop = new AbortController();
		for (const f of new Set(files)) if (f) void fetch(url(`${f}.mp4`), { signal: stop.signal }).then(async (r) => { if (r.ok) { const b = new Blob([await r.arrayBuffer()], { type: 'video/mp4' }); if (!stop.signal.aborted) films[f] = URL.createObjectURL(b); } }).catch(() => { /* the still stays */ });
		return () => { stop.abort(); for (const u of Object.values(films)) URL.revokeObjectURL(u); };
	});
	/** the still stays in front until the film has a picture of its own */
	function play(v: HTMLVideoElement, f: string) {
		const shown = () => { runs[f] = true; };
		if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(shown); else (v as HTMLVideoElement).addEventListener('playing', shown, { once: true });
		void v.play().catch(() => {});
	}
</script>

<div class="films" class:rows class:mixed={rows && files.length === 2 && !!files[0] && !files[1]} style:--n={files.length}>
	{#each files as f, i (i)}<figure>{#if f && !gone[f]}<div class="film">{#if once}<img src={url(`${f}.webp`)} alt="" width="640" height="480" decoding="async" onerror={() => (gone[f] = true)} />{/if}{#if shown && films[f]}<video class:on={runs[f]} src={films[f]} muted loop playsinline disablepictureinpicture tabindex="-1" aria-hidden="true" use:play={f}></video>{/if}</div>{/if}<figcaption>{@render text(i)}</figcaption></figure>{/each}
</div>

<style>
	.films { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 10px; margin: 14px 0 12px; }
	figure { margin: 0; min-width: 0; }
	.film { position: relative; aspect-ratio: 4 / 3; background: color-mix(in srgb, var(--note) 70%, var(--bg)); overflow: hidden; }
	img, video { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; }
	video:not(.on) { opacity: 0; }
	figcaption { margin-top: 4px; }
	/* one alone stands beside its text */
	.rows figure:only-child:has(.film) { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 14px; align-items: start; }
	.rows figure:only-child figcaption { margin: 0; }
	/* two in a low window: each beside its text */
	@media (min-width: 561px) and (max-height: 540px) { .rows:not(.mixed) figure:first-child:nth-last-child(2), .rows:not(.mixed) figure:first-child:nth-last-child(2) ~ figure { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 10px; align-items: start; } .rows figcaption { margin-top: 0; } }
	/* a film and a text without one: both texts beside the film, on a phone the second below it */
	.mixed { grid-template-columns: 320px minmax(0, 1fr); grid-template-rows: auto 1fr; gap: 14px; }
	.mixed figure:first-child { display: contents; }
	.mixed .film { grid-row: 1 / span 2; align-self: start; }
	.mixed figcaption { grid-column: 2; margin: 0; }
	.mixed figure:last-child { grid-column: 2; }
	@media (max-width: 560px) {
		.mixed { grid-template-columns: 144px minmax(0, 1fr); grid-template-rows: auto; gap: 10px; }
		.mixed .film { grid-row: 1; }
		.mixed figure:last-child { grid-column: 1 / -1; }
	}
	@media (max-width: 560px) {
		.rows:not(.mixed) { grid-template-columns: minmax(0, 1fr); }
		.rows:not(.mixed) figure, .rows figure:only-child:has(.film) { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 10px; align-items: start; }
		.rows figure:not(:has(.film)) { grid-template-columns: minmax(0, 1fr); }
		.rows:not(.mixed) figure:first-child:nth-last-child(2), .rows:not(.mixed) figure:first-child:nth-last-child(2) ~ figure { grid-template-columns: 144px minmax(0, 1fr); }
		.rows figcaption { margin: 0; }
	}
	/* a phone: two films, the wide one below them */
	@media (max-width: 560px) and (min-height: 740px) { .films:not(.rows) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .films:not(.rows) figure:nth-child(3) { grid-column: 1 / -1; } .films:not(.rows) figure:nth-child(3) .film { aspect-ratio: 2 / 1; } }
</style>
