<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Behind the banner, faint: the meshes of other models of the library, one after the other, each for one swing of the
	// camera (DevLog-090). Drawn as lines in the pixels of the screen (mesh-draw.ts), by the clock, and only while the banner
	// moves. On phones, with reduced motion and where no graphics card draws: an SVG with the first view of the swing.
	// No line gets brighter than --mesh-line, so that the text in front keeps its contrast at every moment.
	import { fade } from 'svelte/transition';
	import { BACKS, bannerUrl } from './banner';
	import type { Drawer } from './mesh-draw';
	import { decode, view, type Lines } from './mesh-lines';
	import { moving } from './moving.svelte';

	let { live }: { live: boolean } = $props();
	/** seconds of a swing and of the change to the next mesh; shortest time between two pictures, ms */
	const SWING = 12, FADE = 1.2, STEP = 1000 / 31;
	/** mesh shown */
	let at = $state(0);
	/** nothing draws here: no graphics card, or it was taken away, or no mesh can be read */
	let no = $state(false);
	const draws = $derived(moving.ready && !moving.narrow && !moving.still && !no);

	// ---- the stills change by the clock; one that cannot be loaded does not replace the shown one
	let looking = false;
	async function next() {
		if (looking) return;
		looking = true;
		for (let k = 1; k < BACKS.length; k++) { const i = (at + k) % BACKS.length; if (await moving.has(BACKS[i]!)) { at = i; break; } }
		looking = false;
	}
	$effect(() => { if (!live || draws) return; const t = setInterval(next, SWING * 1000); return () => clearInterval(t); });

	// ---- the drawing
	const files = new Map<string, Promise<Lines | null>>();
	/** a mesh, asked for once; null when its file is gone or cannot be read */
	function load(file: string): Promise<Lines | null> {
		const get = async () => {
			const r = await fetch(bannerUrl(file));
			if (!r.ok || !r.body) throw new Error(String(r.status));
			return decode(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
		};
		if (!files.has(file)) files.set(file, get().catch(() => null));
		return files.get(file)!;
	}
	function draw(c: HTMLCanvasElement) {
		let ready = $state(false);
		let d: Drawer | null = null, gone = false, id = 0;
		const half = new Map<number, readonly number[]>();
		/** the mesh before the present one, which fades out where it stands; the next one, once it is there; seconds of the swing */
		let old = -1, after = -1, asked = false, t = 0, last = 0;
		/** gives mesh k to the card, or the first one after it that can be read; -1 when there is none */
		async function bring(k: number): Promise<number> {
			for (let i = 0; i < BACKS.length; i++) {
				const j = (k + i) % BACKS.length, m = await load(BACKS[j]!.lines);
				if (!d) return -1;
				if (m && !half.has(j)) { d.add(BACKS[j]!.id, m); half.set(j, m.half); }
				if (m) return j;
			}
			return -1;
		}
		function paint() {
			const one = (k: number, s: number, show: number) => ({ id: BACKS[k]!.id, view: view(half.get(k)!, BACKS[k]!, s / SWING, c.width, c.height), show }), f = t / FADE;
			d?.draw(old < 0 ? [one(at, t, 1)] : [one(old, 0, 1 - f), one(at, t, f)], c.width / c.clientWidth);
		}
		function step(ms: number) {
			id = requestAnimationFrame(step);
			if (ms - last < STEP) return;
			// a late picture shows where the clock is; after a stop the clock goes on from where it stood
			t += Math.min(0.25, (ms - last) / 1000); last = ms;
			if (t > FADE) old = -1;
			if (t > SWING / 2 && !asked) { asked = true; void bring((at + 1) % BACKS.length).then((k) => (after = k)); }
			if (t >= SWING) { t -= SWING; if (after >= 0 && after !== at) { old = at; at = after; } after = -1; asked = false; }
			paint();
		}
		const size = new ResizeObserver(() => {
			const s = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * s), h = Math.round(c.clientHeight * s);
			if (w && h && (w !== c.width || h !== c.height)) { c.width = w; c.height = h; if (ready) paint(); }
		});
		size.observe(c);
		const lost = () => { d = null; no = true; };
		c.addEventListener('webglcontextlost', lost);
		void (async () => {
			const m = await import('./mesh-draw'), css = getComputedStyle(c);
			if (gone) return;
			d = m.drawer(c, css.getPropertyValue('--mesh-line'), css.getPropertyValue('--bg'));
			const k = d ? await bring(at) : -1;
			if (gone) return;
			if (k < 0) no = true; else { at = k; ready = true; }
		})().catch(() => (no = true));
		$effect(() => {
			if (!ready) return;
			paint(); c.classList.add('on');
			if (!live) return;
			last = performance.now(); id = requestAnimationFrame(step);
			return () => cancelAnimationFrame(id);
		});
		return { destroy() { gone = true; size.disconnect(); c.removeEventListener('webglcontextlost', lost); d?.free(); d = null; } };
	}
</script>

{#if moving.ready}
	<div class="back" aria-hidden="true">
		{#if draws}<canvas use:draw></canvas>
		{:else}{#key at}<img src={bannerUrl(BACKS[at]!.poster)} alt="" width="1120" height="480" decoding="async" transition:fade={{ duration: moving.still ? 0 : 1200 }} />{/key}{/if}
	</div>
{/if}

<style>
	.back { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
	canvas, img { position: absolute; inset: 0; width: 100%; height: 100%; }
	canvas { opacity: 0; transition: opacity 0.6s; }
	canvas:global(.on) { opacity: 1; }
	/* the same place of the body as in the drawing: STAGE in mesh-lines.ts */
	img { object-fit: cover; object-position: 64% 50%; }
	/* the body behind the text above the picture, not enlarged to the height of the banner */
	@media (max-width: 760px) { img { inset: 0 auto auto calc(50% - 512px); width: 800px; height: 343px; } }
</style>
