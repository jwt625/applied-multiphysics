<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Copies of the periodic cell on the shown plot (gfx/cells.ts): one count per periodic direction and the phase from
	// cell to cell. In the workbench this is the array dataset of the model; elsewhere it changes the view only.
	import type { ArrayPhase } from './cells';
	let { dirs, on, counts, phase, stated, tip, error, onset }: {
		dirs: number; on: boolean; counts: number[]; phase: ArrayPhase; /** the model's array states a wave vector */ stated: boolean;
		tip: string; error: string; onset: (v: { on: boolean; counts: number[]; phase: ArrayPhase }) => void;
	} = $props();
	const AX = ['first', 'second', 'third'];
	const count = (i: number, e: Event) => { const v = Math.round(Number((e.currentTarget as HTMLInputElement).value)); if (v >= 1 && v <= 100) onset({ on: true, phase, counts: counts.map((x, j) => (j === i ? v : x)) }); };
</script>

<div class="seg">
	<button class:on data-tip={on ? `Copies of the cell side by side. ${error || tip}` : 'Draw copies of the periodic cell side by side'} onclick={() => onset({ on: !on, counts, phase })}>Repeat cells</button>
</div>
{#if on}
	{#each Array.from({ length: dirs }, (_, i) => i) as i}<input class="n" type="number" min="1" max="100" value={counts[i] ?? 1} aria-label={`Copies, ${AX[i]} direction`} data-tip={`Number of cells${dirs > 1 ? ` along the ${AX[i]} periodic direction` : ''}`} onchange={(e) => count(i, e)} />{/each}
	<select value={phase} aria-label="Phase of the copies" data-tip={`Phase from cell to cell. Floquet: the wave vector the solution was computed with. Off: plain repeat. ${tip}`} onchange={(e) => onset({ on: true, counts, phase: (e.currentTarget as HTMLSelectElement).value as ArrayPhase })}>
		<option value="floquet">Floquet phase</option>
		<option value="off">no phase</option>
		{#if stated}<option value="stated">stated k</option>{/if}
	</select>
{/if}

<style>
	.n { width: 48px; }
</style>
