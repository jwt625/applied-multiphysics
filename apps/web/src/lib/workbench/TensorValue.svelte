<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A material value that can depend on direction: the symmetry, and a small table of its components. Each component
	// typed is one operation; a symmetry that is chosen before there is a value is written with the first one.
	import { inBaseUnit, inForm, isTensor, leftOut, symmetryWord, withComponent, withUnit } from '../state/tensor-value';
	import { text } from '../ui/field-values';
	import type { Names } from '../ui/name-source';
	import TextCommit from '../ui/TextCommit.svelte';
	import { quantityLabel, unitLabel } from '../gfx/units';
	import { fmtExact } from '../gfx/ticks';

	let { prop, at, value, tensor, single, unit, what, names, issueAt, resolve, need = false, pending = $bindable(), onset, onsay }: {
		prop: string; at: string; value: unknown; /** symmetry -> names of its components */ tensor: Readonly<Record<string, readonly string[]>>;
		/** one value for all directions is allowed */ single: boolean; /** base unit */ unit: string; what: string; names?: Names;
		issueAt: (pointer: string) => string; resolve: (v: unknown) => string;
		/** symmetry chosen and not written yet; null = none */ pending: string | null; onset: (v: unknown) => void;
		/** the physics reads this value and nothing stands in for it */ need?: boolean; /** what an edit left out */ onsay?: (text: string) => void;
	} = $props();
	const now = $derived(isTensor(value) ? value.symmetry : ''), shown = $derived(pending ?? now);
	const held = $derived(isTensor(value) && value.symmetry === shown ? value : null);
	const list = $derived(tensor[shown] ?? (held ? Object.keys(held.components) : []));
	/** writes the value; components that the new symmetry has no place for are named */
	function put(v: unknown) { const gone = isTensor(value) && isTensor(v) && value.symmetry === v.symmetry ? '' : leftOut(value, v); onset(v); if (gone) onsay?.(`${prop}: left out ${gone}; Undo brings it back`); }
	function choose(sym: string) {
		const v = inForm(value, sym, tensor[sym] ?? []);
		pending = v === undefined ? sym : null;
		if (v !== undefined) put(v);
	}
	function typed(c: string, t: string) { const v = withComponent(value, shown, list, c, t); pending = v ? null : shown; put(v && inBaseUnit(v, unit)); }
	const show = (v: unknown) => (typeof v === 'number' ? fmtExact(v) : quantityLabel(text(v)));
	const unitNow = $derived(held?.unit ?? '');
</script>

<select class="sym" class:none={!shown && !single && need} value={shown} aria-label={`Directions of ${prop}`} data-tip={`${what}\n${shown ? `symmetry: ${shown}` : single ? 'the same in all directions' : 'choose the symmetry first'}`} onchange={(e) => choose(e.currentTarget.value)}>
	{#if single}<option value="">same in all directions</option>{:else if !shown}<option value="">symmetry...</option>{/if}
	{#each Object.keys(tensor) as x (x)}<option value={x}>{symmetryWord(x)}</option>{/each}
</select>
{#if shown}
	{#if unit !== '1' || unitNow}<TextCommit mono width="70px" value={unitNow} show={unitLabel(unitNow)} placeholder={unitLabel(unit)} readonly={!held} label={`Unit of ${prop}`} tip={held ? `Unit of the numbers; empty is ${unitLabel(unit) || 'none'}` : 'type a component first'} oncommit={(u) => held && onset(inBaseUnit(withUnit(held, u), unit))} />{/if}
	<div class="comps" role="group" aria-label={`Components of ${prop}`}>
		{#each list as c (c)}
			{@const v = held?.components[c]}{@const bad = issueAt(`${at}/components/${c}`)}
			<label data-component={c}><span class="mono" data-tip={`${prop}, ${c}${symmetryWord(c) !== c ? `: ${symmetryWord(c)} the axis` : ''}${v !== undefined && typeof v === 'string' ? `\n${resolve(v)}` : ''}${bad ? `\n${bad}` : ''}`}>{symmetryWord(c)}</span>
				<TextCommit mono {names} quiet value={text(v)} show={show(v)} invalid={!!bad && v !== undefined} placeholder="value" label={`${c} of ${prop}`} tip={`${c} of ${prop}: a number in ${unitLabel(unitNow || unit) || 'no unit'}, one with its own unit, or a formula`} oncommit={(t) => typed(c, t)} /></label>
		{/each}
	</div>
{/if}

<style>
	.sym { flex: 1; min-width: 0; }
	.none { color: var(--warn); }
	.comps { order: 1; flex: 0 0 100%; display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 3px 6px; padding-left: 63px; }
	label { display: flex; align-items: center; gap: 4px; min-width: 0; }
	label > span { flex: 0 0 38px; color: var(--ink-2); font-size: 11px; }
</style>
