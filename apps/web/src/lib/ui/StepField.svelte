<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Which modes, frequencies or times a plot, item, dataset or evaluation reads (`steps` of the model file, which counts
	// from 0): a list with their values once the study is solved. Opening it changes nothing; what the list cannot show
	// stays as text (step-form.ts).
	import type { Solution } from '@amp/spec/types';
	import type { Field } from '../schema/form';
	import { entry, stepValue } from '../gfx/step-list';
	import { fmtEng } from '../gfx/ticks';
	import TextCommit from './TextCommit.svelte';
	import InfoPop from './InfoPop.svelte';
	import { formFromText, severalFromText, stepForm, valuesFromText } from './step-form';
	let { f, word, steps, count, unset, onset, issue = '' }: { f: Field; /** Mode, Frequency, Time, Step */ word: string; /** those of the solved study */ steps: Solution['steps'] | null; /** number of modes the study asks for */ count: number; /** what holds when nothing is stated */ unset: string; onset: (pointer: string, v: unknown) => void; issue?: string } = $props();
	const form = $derived(stepForm(f.value));
	/** a form chosen in the list, whose text is not typed yet */
	let open = $state.raw<{ of: unknown; kind: 'several' | 'values' } | null>(null);
	let bad = $state('');
	const kind = $derived(open && open.of === f.value ? open.kind : form.kind);
	const lower = $derived(word.toLowerCase());
	const plural = $derived(word === 'Frequency' ? 'frequencies' : `${lower}s`);
	const n = $derived(steps ? steps.values.length : count);
	const value = (i: number) => (steps ? stepValue(steps, i) : '');
	const unit = $derived(form.kind === 'values' ? String((f.value as { unit: string }).unit) : steps ? (steps.unit === 'Hz' ? fmtEng(steps.values.at(-1) ?? 1, 'Hz').unit : steps.unit) : word === 'Time' ? 's' : word === 'Frequency' || word === 'Mode' ? 'Hz' : '1');
	/** the shown entry, or the text of what is stated, to start from */
	const start = $derived('text' in form && form.kind === kind ? form.text : form.kind === 'one' ? (kind === 'several' ? String(form.step + 1) : value(form.step)) : '');
	function choose(v: string) {
		bad = ''; open = null;
		if (v === 'several' || v === 'values') open = { of: f.value, kind: v };
		else if (v !== 'text') onset(f.pointer, v === '' ? undefined : /^\d+$/.test(v) ? Number(v) : v);
	}
	function typed(s: string) {
		bad = '';
		const v = !s.trim() ? undefined : kind === 'several' ? severalFromText(s) : kind === 'values' ? valuesFromText(s, unit) : formFromText(s);
		if (v === null) { bad = kind === 'several' ? 'Numbers from 1, such as 1, 3 to 5' : 'Values and a unit, such as 1.2, 3 MHz'; return; }
		open = null;
		onset(f.pointer, v);
	}
</script>

<div class="row" class:bad={!!issue} data-key={f.key} data-pointer={f.pointer}>
	<span class="k"><span class="t" data-tip={`Which ${plural} are shown${issue ? `\n${issue}` : ''}`}>{word}</span><InfoPop label={`About: ${word}`}>In the model file this is <code>steps</code>, and it counts from 0: {lower} 7 is <code>steps: 6</code>.</InfoPop></span>
	<span class="v">
		<select aria-label={word} value={kind === 'unset' ? '' : kind === 'one' ? String(form.kind === 'one' ? form.step : '') : kind} onchange={(e) => choose((e.currentTarget as HTMLSelectElement).value)}>
			<option value="">{unset}</option>
			<option value="all">all</option><option value="first">first</option><option value="last">last</option>
			{#each { length: n } as _, i (i)}<option value={String(i)}>{entry(i, value(i))}</option>{/each}
			{#if form.kind === 'one' && form.step >= n}<option value={String(form.step)}>{form.step + 1}{steps ? ': not in the solution' : ''}</option>{/if}
			<option value="several">several</option><option value="values">by value</option>
			{#if form.kind === 'text'}<option value="text">as text</option>{/if}
		</select>
		{#if kind === 'several' || kind === 'values' || kind === 'text'}<TextCommit mono value={start} label={kind === 'several' ? `Numbers of the ${plural}` : kind === 'values' ? `Values of the ${plural}` : `${word}, as in the model file`} invalid={!!issue || !!bad} placeholder={kind === 'several' ? '1, 3, 5' : `1, 2 ${unit}`} tip={kind === 'several' ? `Numbers of the ${plural}, from 1, such as 1, 3 to 5` : kind === 'values' ? 'Values with their unit; the nearest solved ones are taken' : 'As written in the model file'} oncommit={typed} />{/if}
	</span>
	{#if bad}<span class="no crit" role="alert">{bad}</span>{/if}
</div>

<style>
	.row { display: grid; grid-template-columns: var(--lab, 112px) minmax(0, 1fr); gap: 6px; align-items: center; min-height: 24px; }
	.k { display: flex; align-items: center; gap: 4px; min-width: 0; color: var(--ink-2); }
	.t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.bad .k { color: var(--crit); }
	.v { display: flex; gap: 3px; min-width: 0; align-items: center; }
	select { flex: 1; min-width: 0; }
	.no { grid-column: 2; font-size: 11px; }
</style>
