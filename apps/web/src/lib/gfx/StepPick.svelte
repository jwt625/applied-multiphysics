<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The list of modes, frequencies or times of a picture or a line plot, with an arrow to the entry before and after it
	// (keys "[" and "]"). What is chosen here changes the drawing, never the model.
	import Tool from '../ui/Tool.svelte';
	import { entry, nextStep } from './step-list';
	let { word, have, now, value, named = [], no = '', gone = '', more = 0, back, onpick, onback }: {
		/** Mode, Frequency, Time ... */ word: string; /** steps that can be shown */ have: readonly number[]; /** the shown one; null: several at once */ now: number | null;
		/** value of a step in words */ value: (i: number) => string; /** steps that the plot names in the model */ named?: readonly number[]; /** why there is nothing to choose */ no?: string; /** the shown step has no field */ gone?: string;
		/** frequencies whose field was not kept */ more?: number; /** entry that shows all steps the plot names (a line plot with several) */ back?: string | undefined; onpick: (i: number) => void; onback?: () => void;
	} = $props();
	const off = $derived(no || (have.length < 2 && (now === null || have.includes(now)) ? 'one solution' : ''));
	const at = $derived(now ?? named.at(-1) ?? -1);
	const lower = $derived(word.toLowerCase());
	const go = (by: 1 | -1) => { const k = nextStep(have, at, by); if (k !== null) onpick(k); };
	const end = (by: 1 | -1) => off || (nextStep(have, at, by) === null ? `the ${by > 0 ? 'last' : 'first'} one is shown` : '');
	const line = (i: number) => `${entry(i, value(i))}${named.length === 1 && named[0] === i ? ' (saved in the plot)' : ''}`;
</script>

<span class="steps">
	<Tool icon="previous" name={`Previous ${lower}`} key="[" no={end(-1)} onclick={() => go(-1)} />
	<span class="tool lst" data-tip={`${word}${off ? `: ${off}` : ''}`}><select disabled={!!off} aria-label={word} data-list="step" value={now === null ? 'back' : now} onchange={(e) => { const v = (e.currentTarget as HTMLSelectElement).value; if (v === 'back') onback?.(); else onpick(Number(v)); }}>
		{#if off}<option value={now === null ? 'back' : now}>{no || now === null || !value(now) ? lower : entry(now, value(now))}</option>
		{:else}
			{#if back !== undefined}<option value="back">{back}</option>{/if}
			{#if now !== null && !have.includes(now)}<option value={now} disabled>{entry(now, value(now))}{gone}</option>{/if}
			{#each have as i (i)}<option value={i}>{line(i)}</option>{/each}
			{#if more > 0}<option disabled>{more} more: no field kept</option>{/if}
		{/if}
	</select></span>
	<Tool icon="next" name={`Next ${lower}`} key="]" no={end(1)} onclick={() => go(1)} />
</span>

<style>
	.steps { display: inline-flex; flex: 0 1 auto; min-width: 0; }
	.lst { flex: 0 1 auto; min-width: 0; background: var(--bg); }
	select { width: 120px; min-width: 0; text-overflow: ellipsis; border-left: 0; border-right: 0; }
	select:disabled { color: color-mix(in srgb, var(--ink-3) 60%, transparent); opacity: 1; pointer-events: none; }
	/* a finger needs more room than a mouse */
	@media (max-width: 760px), (pointer: coarse) { .steps > :global(.tool > button) { width: 40px; height: 32px; } select { height: 32px; } }
</style>
