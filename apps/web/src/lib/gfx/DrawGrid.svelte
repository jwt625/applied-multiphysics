<svelte:options namespace="svg" />

<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The grid that clicks snap to and the two axes, below the numbers of the picture's axes.
	import type { Drawing } from '../workbench/drawing.svelte';
	import type { Over } from './DrawLayer.svelte';
	let { d, v }: { d: Drawing; v: Over } = $props();
	const grid = $derived.by(() => {
		if (!d.tool || !d.snaps || !d.step) return '';
		const a = v.toWorld(0, v.h), b = v.toWorld(v.w, 0), g = d.step, out: string[] = [];
		for (let i = Math.ceil((d.axisym ? Math.max(0, a.x) : a.x) / g); i * g <= b.x && out.length < 400; i++) out.push(`M${Math.round(v.toPx(i * g, 0).px) + 0.5} ${v.roof - 20}V${v.h}`);
		for (let i = Math.ceil(a.y / g); i * g <= b.y && out.length < 800; i++) { const y = Math.round(v.toPx(0, i * g).py) + 0.5; if (y > v.roof - 20) out.push(`M0 ${y}H${v.w}`); }
		return out.join('');
	});
	const o = $derived(v.toPx(0, 0));
</script>

{#if grid}<path class="gr" d={grid} /><path class="ax0" d="M{Math.round(o.px) + 0.5} {v.roof - 20}V{v.h}M0 {Math.round(o.py) + 0.5}H{v.w}" />{/if}

<style>
	path { fill: none; pointer-events: none; }
	.gr { stroke: var(--line); stroke-width: 1; opacity: 0.55; }
	.ax0 { stroke: var(--line-2); }
</style>
