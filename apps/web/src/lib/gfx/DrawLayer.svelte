<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// What drawing puts over the picture: the outlines that clicks snap to, the shape under way, the point a click
	// would take, and at the pointer the boxes for typed values. Keys: Enter, Backspace, Esc, and any letter or number
	// begins to type.
	import { onMount } from 'svelte';
	import type { Drawing } from '../workbench/drawing.svelte';
	import DrawBoxes from './DrawBoxes.svelte';
	export interface Over { w: number; h: number; roof: number; scale: number; toPx: (x: number, y: number) => { px: number; py: number }; toWorld: (px: number, py: number) => { x: number; y: number } }
	let { d, v, lit = null }: { d: Drawing; v: Over; /** a point, or a side, that a table lights up: x y (x y), m */ lit?: number[] | null } = $props();
	let boxes = $state<DrawBoxes>();
	const phone = $derived(typeof window !== 'undefined' && window.innerWidth <= 760);
	const path = (L: readonly number[]) => { let s = ''; for (let i = 0; i + 3 < L.length; i += 4) { const a = v.toPx(L[i]!, L[i + 1]!), b = v.toPx(L[i + 2]!, L[i + 3]!); s += `M${a.px.toFixed(1)} ${a.py.toFixed(1)}L${b.px.toFixed(1)} ${b.py.toFixed(1)}`; } return s; };
	$effect(() => { if (v.scale > 0) d.px = 1 / v.scale; });
	const next = $derived(d.ready ? v.toPx(d.ready.x, d.ready.y) : null);
	const kind = $derived(d.at && !d.a && !d.b ? d.at.kind : 'typed');
	const spot = $derived(next ?? (d.pts.length ? v.toPx(d.pts.at(-1)!.x, d.pts.at(-1)!.y) : { px: v.w / 2, py: v.h / 2 }));
	const BW = 150, BH = 46;
	const place = $derived({ x: Math.max(4, spot.px + 14 + BW > v.w ? spot.px - 14 - BW : spot.px + 14), y: Math.max(v.roof, Math.min(v.h - BH - 66, spot.py + 14)) });

	onMount(() => {
		const key = (e: KeyboardEvent) => {
			if (!d.tool || e.defaultPrevented) return;
			const t = e.target as HTMLElement | null;
			if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
			const own = () => { e.preventDefault(); e.stopImmediatePropagation(); };
			if (e.key === 'Escape') { own(); d.stop(); return; }
			if (e.metaKey || e.ctrlKey || e.altKey) return;
			if (e.key === 'Enter' && t?.tagName !== 'BUTTON') { own(); d.enter(); }
			else if (e.key === 'Backspace') { own(); d.back(); }
			else if (e.key === 'Tab' && !phone && t?.tagName !== 'BUTTON') { own(); boxes?.focus(0); }
			else if (e.key.length === 1 && /[\w.(+-]/.test(e.key) && !phone) { own(); boxes?.focus(0, e.key); }
		};
		window.addEventListener('keydown', key, true);
		return () => window.removeEventListener('keydown', key, true);
	});
</script>

<svg class="dl" width={v.w} height={v.h}>
	{#if d.on}{#each d.shapes as f (f.id)}<path class="sh" d={path(f.segs)} />{/each}{/if}
	{#if d.tool}
		{@const D = path(d.draft)}
		{#if D}<path class="eg" d={D} /><path class="dr" d={D} />{/if}
		{#each d.pts as p, i (i)}{@const q = v.toPx(p.x, p.y)}<rect class="pt" x={q.px - 3} y={q.py - 3} width="6" height="6" />{/each}
		{#if next}<rect class="nx {kind}" x={next.px - 6} y={next.py - 6} width="12" height="12" />{/if}
	{/if}
	{#if lit}
		{#if lit.length > 2}<path class="eg" d={path(lit)} /><path class="li" d={path(lit)} />{/if}
		{@const q = v.toPx(lit[0]!, lit[1]!)}<rect class="lp" x={q.px - 5} y={q.py - 5} width="10" height="10" />
	{/if}
</svg>
{#if d.tool && !phone && (d.at || d.a || d.b || d.pts.length)}
	<div class="at" style:left="{place.x}px" style:top="{place.y}px"><DrawBoxes bind:this={boxes} {d} />{#if d.said}<div class="on" class:warn={!!d.fault || kind === 'typed'}>{d.said}</div>{/if}</div>
{/if}

<style>
	.dl { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
	path { fill: none; }
	.sh { stroke: var(--ink-2); stroke-width: 1; }
	.eg { stroke: var(--bg); stroke-width: 5; }
	.dr { stroke: var(--accent); stroke-width: 2; }
	.pt { fill: var(--accent); stroke: var(--bg); }
	.nx { fill: none; stroke: var(--ink); stroke-width: 1.5; }
	.nx.point, .nx.edge { fill: var(--accent); fill-opacity: 0.45; stroke: var(--ink); }
	.nx.free { stroke-dasharray: 2 2; }
	.li { stroke: var(--pick); stroke-width: 3; }
	.lp { fill: var(--pick); stroke: var(--bg); stroke-width: 1.5; }
	.at { position: absolute; z-index: 2; pointer-events: none; }
	.on { width: max-content; max-width: 220px; margin-top: 1px; padding: 1px 5px; background: var(--surface); font-size: 11px; color: var(--ink-2); }
	.on.warn { color: var(--warn); }
</style>
