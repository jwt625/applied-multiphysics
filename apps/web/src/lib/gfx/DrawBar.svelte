<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Shown in the picture while a shape is drawn: what the next click gives, a step back, the ways to end an outline. On a
	// phone the boxes for typed values stand here, not at the finger.
	import Tool from '../ui/Tool.svelte';
	import type { Drawing } from '../workbench/drawing.svelte';
	import DrawBoxes from './DrawBoxes.svelte';
	let { d }: { d: Drawing } = $props();
	const phone = $derived(typeof window !== 'undefined' && window.innerWidth <= 760);
	const n = $derived(d.pts.length);
</script>

<div class="draw" class:phone role="toolbar" aria-label="Drawing">
	<span class="n" aria-live="polite" data-tip="A click sets a point; a value can be typed at any time and is taken with Enter. Shift turns snapping round. Esc ends.">{d.hint}</span>
	{#if phone}<DrawBoxes {d} wide />{/if}
	<span class="seg icons">
		<Tool icon="undo" name="One point back" key="Backspace" no={n ? '' : 'no point yet'} onclick={() => d.back()} />
		{#if d.tool === 'line'}
			<Tool icon="polygon" name="Close to an area" key="Enter" tip="or click the first point" no={n > 2 ? '' : 'three points or more'} onclick={() => void d.finish(true)} />
			<Tool icon="polyline" name="End as a line" tip="or click the last point" no={n > 1 ? '' : 'two points or more'} onclick={() => void d.finish(false)} />
		{/if}
		<Tool icon="grid" name="Snap" tip="to points, edges, axes and grid" key="Shift" on={d.snaps} onclick={() => (d.snaps = !d.snaps)} />
	</span>
	{#if phone && (d.a || d.b)}<button type="button" class="go" onclick={() => void d.take()}>Set</button>{:else}<button type="button" class="go" data-tip="End drawing (Esc)" onclick={() => d.stop()}>Done</button>{/if}
	{#if phone && d.said}<span class="said" class:warn={!!d.fault}>{d.said}</span>{/if}
</div>

<style>
	.draw { position: absolute; left: 50%; bottom: 30px; transform: translateX(-50%); z-index: 2; display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 3px 0 8px; background: var(--surface); border: 1px solid var(--border); font-size: 11px; white-space: nowrap; }
	.n { min-width: 84px; color: var(--ink-2); }
	.phone { left: 6px; right: 6px; bottom: 54px; transform: none; height: auto; flex-wrap: wrap; padding: 4px; }
	.phone .n { min-width: 0; flex: 1; order: -2; }
	.phone > :global(.bx) { flex: 1 1 100%; }
	.phone .seg { order: -1; }
	.phone .go { height: 30px; min-width: 52px; order: -1; }
	.said { flex: 1 1 100%; color: var(--ink-2); }
	.warn { color: var(--warn); }
</style>
