<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The parts that bodies of a flat picture share while the model is being built, hatched (engine/overlap.ts).
	import { loops, type Overlap } from '../engine/overlap';
	import type { Over } from './DrawLayer.svelte';
	let { list, v }: { list: readonly Overlap[]; v: Over } = $props();
	const rings = $derived(list.map((o) => loops(o.lines)));
	const path = (L: number[][]) => L.map((p) => { let s = ''; for (let i = 0; i < p.length; i += 2) { const q = v.toPx(p[i]!, p[i + 1]!); s += `${i ? 'L' : 'M'}${q.px.toFixed(1)} ${q.py.toFixed(1)}`; } return `${s}Z`; }).join('');
</script>

<svg width={v.w} height={v.h} aria-hidden="true">
	<defs><pattern id="shared-part" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="st" width="2" height="7" /></pattern></defs>
	{#each rings as r, i (i)}{@const d = path(r)}<path class="un" {d} /><path class="sh" {d} />{/each}
</svg>

<style>
	svg { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
	.st { fill: var(--crit); }
	.sh { fill: url(#shared-part); fill-rule: evenodd; stroke: var(--crit); stroke-width: 1.5; }
	.un { fill: none; stroke: var(--bg); stroke-width: 4; }
</style>
