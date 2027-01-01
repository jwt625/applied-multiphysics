<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The two boxes of the next point: x and y, then length and angle, width and height, or the radius. They show where the
	// pointer is until something is typed. Tab goes from one to the other, Enter takes the point.
	import type { Drawing } from '../workbench/drawing.svelte';
	import { unitLabel } from './units';
	let { d, wide = false }: { d: Drawing; wide?: boolean } = $props();
	let box = $state<HTMLDivElement>();
	export function focus(i: 0 | 1, text = '') {
		const el = box?.querySelectorAll('input')[i];
		if (!el) return;
		if (text) { if (i) d.b = text; else d.a = text; }
		el.focus();
		requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
	}
	function key(e: KeyboardEvent, i: 0 | 1) {
		e.stopPropagation();
		const el = e.currentTarget as HTMLInputElement;
		if (e.key === 'Enter') { e.preventDefault(); d.enter(); if (!d.fault) focus(0); }
		else if (e.key === 'Escape') { e.preventDefault(); el.blur(); d.stop(); }
		else if (e.key === 'Backspace' && !el.value && !d.a && !d.b) { e.preventDefault(); d.back(); }
		else if (e.key === 'Tab' && d.heads[1]) { e.preventDefault(); focus(i ? 0 : 1); }
	}
	const angle = $derived(d.heads[1] === 'angle');
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="bx" class:wide bind:this={box} onpointerdown={(e) => e.stopPropagation()} onpointerup={(e) => e.stopPropagation()}>
	{#each d.heads as h, i (i)}
		{#if h}<label><span>{h}</span><input class="mono" value={i ? d.b : d.a} placeholder={d.live[i]} aria-label={h} autocomplete="off" autocapitalize="off" spellcheck="false"
			data-tip={i && angle ? 'From the first axis, against the clock; a bare number is in degrees' : `A number${d.unit.unit ? ` in ${unitLabel(d.unit.unit)}` : ''}, one with a unit, or a formula with parameters`}
			oninput={(e) => { const v = (e.currentTarget as HTMLInputElement).value; if (i) d.b = v; else d.a = v; d.fault = ''; }} onkeydown={(e) => key(e, i as 0 | 1)} /></label>{/if}
	{/each}
</div>

<style>
	.bx { display: flex; flex-direction: column; gap: 1px; background: var(--surface); border: 1px solid var(--border); padding: 2px; pointer-events: auto; cursor: default; }
	label { display: grid; grid-template-columns: 42px 96px; align-items: center; font-size: 11px; color: var(--ink-3); padding-left: 3px; }
	input { width: 100%; height: 20px; border: 0; }
	.wide { flex-direction: row; flex: 1; border: 0; padding: 0; background: none; gap: 6px; min-width: 0; }
	.wide label { flex: 1; grid-template-columns: auto minmax(0, 1fr); gap: 4px; padding: 0; }
	.wide input { height: 30px; border: 1px solid var(--border); }
</style>
