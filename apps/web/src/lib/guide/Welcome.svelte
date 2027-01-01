<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// First step of the guide: what this is, in a title, a line and three short loops. A box in the middle of the window;
	// the page behind it stays in use. The loops are parts of the site's demo video (static/previews/guide), fetched only
	// when this is shown and played from memory; with reduced motion or a data saver the stills.
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import Pulse from './Pulse.svelte';
	let { no, of, onnext, onskip }: { no: number; of: number; onnext: () => void; onskip: () => void } = $props();
	const LOOPS = [['mesh', 'Draw and mesh'], ['solve', 'Solve'], ['turn', 'See it move']] as const;
	const url = (f: string) => asset(`previews/guide/${f}` as Parameters<typeof asset>[0]);
	let films = $state<Record<string, string>>({}), said = $state(false);
	onMount(() => {
		said = true;
		const saves = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
		if (saves || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const stop = new AbortController();
		for (const [f] of LOOPS) void fetch(url(`${f}.mp4`), { signal: stop.signal }).then(async (r) => { if (r.ok) { const b = new Blob([await r.arrayBuffer()], { type: 'video/mp4' }); if (!stop.signal.aborted) films[f] = URL.createObjectURL(b); } }).catch(() => { /* the still stays */ });
		return () => { stop.abort(); for (const u of Object.values(films)) URL.revokeObjectURL(u); };
	});
	const play = (v: HTMLVideoElement) => void v.play().catch(() => {});
</script>

<div class="welcome"><Pulse /><div class="in">
	<div role="status">{#if said}<b>Simulate real devices in your browser</b><span class="line">Heat, mechanics, light, radio waves, sound. Nothing to install.</span>{/if}</div>
	<div class="films">
		{#each LOOPS as [f, name] (f)}<figure class={f}><div class="film"><img src={url(`${f}.webp`)} alt="" width="640" height="480" decoding="async" />{#if films[f]}<video src={films[f]} muted loop playsinline disablepictureinpicture tabindex="-1" aria-hidden="true" use:play></video>{/if}</div><figcaption>{name}</figcaption></figure>{/each}
	</div>
	<div class="foot"><span class="dim" aria-label="Step {no} of {of}">{no} / {of}</span><button type="button" aria-label="Skip the guide" onclick={onskip}>Skip</button><button type="button" class="next" onclick={onnext}>Next</button></div>
</div></div>

<style>
	.welcome { position: fixed; inset: 0; margin: auto; width: min(700px, calc(100vw - 26px)); height: fit-content; background: var(--note); color: var(--ink); border: 1px solid var(--note-line); box-shadow: 0 0 130px 70px var(--note-shadow), 0 0 24px 6px var(--note-shadow); font-size: 14px; line-height: 20px; }
	.in { max-height: calc(100vh - 28px); overflow: auto; padding: 18px 20px 14px; }
	[role='status'] { min-height: 52px; }
	b { display: block; font-size: 22px; line-height: 30px; }
	.films { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 14px 0 12px; }
	figure { margin: 0; }
	.film { position: relative; aspect-ratio: 4 / 3; background: var(--bg); overflow: hidden; }
	img, video { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; }
	figcaption { margin-top: 4px; }
	.foot { display: flex; align-items: center; gap: 10px; font-size: 12px; }
	.foot .dim { margin-right: auto; color: var(--note-dim); }
	.foot button { position: relative; height: 28px; padding: 0 16px; }
	.foot .next { background: var(--active); border-color: var(--accent); color: var(--accent-ink); }
	.foot button::before { content: ''; position: absolute; inset: -8px -4px; }
	@media (max-width: 760px) { .in { padding: 14px 14px 12px; } }
	/* a phone: two films, the wide one below them */
	@media (max-width: 560px) and (min-height: 600px) { .films { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .turn { grid-column: 1 / -1; } .turn .film { aspect-ratio: 2 / 1; } }
</style>
