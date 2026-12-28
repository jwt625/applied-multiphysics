<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The one slider: square handle, 4 px track, the part left of the handle filled. The keys are the browser's own.
	let { value, min, max, step, tip, label, oninput, onchange }: { value: number; min: number; max: number; step: number; tip?: string; label: string; oninput?: (v: number) => void; onchange?: (v: number) => void } = $props();
	const f = $derived(max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0);
	const num = (e: Event) => Number((e.currentTarget as HTMLInputElement).value);
</script>

<!-- the middle of the 8 px handle runs from 4 px to 4 px before the end -->
<input type="range" {min} {max} {step} {value} style:--p="calc({f} * (100% - 8px) + 4px)" aria-label={label} data-tip={tip} oninput={(e) => oninput?.(num(e))} onchange={(e) => onchange?.(num(e))} />

<style>
	input { appearance: none; width: 100%; min-width: 0; height: 16px; margin: 0; padding: 0; border: 0; cursor: pointer; background: linear-gradient(var(--accent), var(--accent)) 0 50% / var(--p) 4px no-repeat, linear-gradient(var(--track), var(--track)) 0 50% / 100% 4px no-repeat; }
	input::-webkit-slider-runnable-track { height: 16px; background: transparent; }
	input::-webkit-slider-thumb { appearance: none; width: 8px; height: 16px; border: 0; border-radius: 0; background: var(--ink); }
	input::-moz-range-track { height: 16px; background: transparent; }
	input::-moz-range-thumb { width: 8px; height: 16px; border: 0; border-radius: 0; background: var(--ink); }
</style>
