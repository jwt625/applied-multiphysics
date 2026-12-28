<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One schema-generated settings field (widgets from schema/form.ts). Every commit calls onset(pointer, value) once;
	// the caller turns it into one operation. Values keep their spec form ({value, unit}, "5 mm", expression, "N/A").
	import type { Field } from '../schema/form';
	import { quantityLabel, unitLabel } from '../gfx/units';
	import TextCommit from './TextCommit.svelte';
	import { quantityFromText, setComponent, structureFromText, text as str, vectorBoxes } from './field-values';

	let { f, onset, resolve, issue = '', dim = 2 }: { f: Field; /** components of a position in this model */ dim?: number; onset: (pointer: string, v: unknown) => void; resolve: (v: unknown) => string; issue?: string } = $props();

	const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
	const num = (s: string) => (s.trim() === '' ? undefined : Number(s));

	/** a vector without a fixed length has the components of the space */
	const n = $derived(f.widget.kind === 'vector' ? (f.widget.n ?? dim) : 0);
	const isList = $derived(f.schema.type === 'array');
	const tipOf = (v: unknown) => `${f.description ?? f.key}${f.required ? ' (required)' : ''}\n${resolve(v)}${issue ? `\n${issue}` : ''}`;
</script>

<div class="row" class:bad={!!issue} data-key={f.key} data-pointer={f.pointer}>
	<span class="k" data-tip={tipOf(f.value)}>{f.key}{f.required ? '' : '?'}</span>
	<span class="v">
		{#if f.widget.kind === 'quantity'}
			{#if isObj(f.value) && typeof f.value.value === 'number'}
				{@const q = f.value as { value: number; unit: string }}
				<TextCommit mono value={String(q.value)} tip={tipOf(q)} invalid={!!issue} oncommit={(s) => onset(f.pointer, quantityFromText(s, q))} />
				<TextCommit mono width="64px" value={q.unit} show={unitLabel(q.unit) || q.unit} tip="Unit" oncommit={(u) => onset(f.pointer, { value: q.value, unit: u })} />
			{:else}
				<TextCommit mono value={str(f.value)} show={quantityLabel(str(f.value))} tip={tipOf(f.value)} invalid={!!issue} placeholder={`quantity [${f.widget.dim}]`} oncommit={(s) => onset(f.pointer, quantityFromText(s, f.value))} />
				<span class="dim u">[{f.widget.dim === '*' ? 'any' : f.widget.dim}]</span>
			{/if}
		{:else if f.widget.kind === 'vector'}
			{@const v = vectorBoxes(f.value, n)}
			{#each v.parts as c, i (i)}
				<TextCommit mono value={str(c)} show={quantityLabel(str(c))} tip={`${tipOf(v.unit === null ? c || undefined : f.value)}\ncomponent ${i + 1}; a whole vector such as 1, 2, 3 mm fills all`} placeholder={`${f.widget.dim === '1' ? '' : f.widget.dim}`} oncommit={(s) => onset(f.pointer, setComponent(f.value, i, s, n))} />
			{/each}
			{#if v.unit !== null}<TextCommit mono width="52px" value={v.unit} show={unitLabel(v.unit) || v.unit} tip="Unit" oncommit={(u) => onset(f.pointer, { value: v.parts, unit: u })} />{/if}
		{:else if f.widget.kind === 'selection' || f.widget.kind === 'idlist'}
			<TextCommit mono value={Array.isArray(f.value) ? f.value.join(' ') : ''} tip={`${f.widget.kind === 'selection' ? `entity ids (${f.widget.kinds.join(', ')}), space-separated` : 'ids, space-separated'}`} invalid={!!issue}
				oncommit={(s) => { const a = s.split(/[\s,]+/).filter(Boolean); onset(f.pointer, a.length ? a : undefined); }} />
		{:else if f.widget.kind === 'enum'}
			<select value={str(f.value)} data-tip={tipOf(f.value)} onchange={(e) => onset(f.pointer, (e.currentTarget as HTMLSelectElement).value || undefined)}>
				{#if !f.required}<option value="">(not set)</option>{/if}
				{#each f.widget.options as o}<option value={o}>{o}</option>{/each}
			</select>
		{:else if f.widget.kind === 'boolean'}
			<select value={f.value === undefined ? '' : String(f.value)} data-tip={tipOf(f.value)} onchange={(e) => { const v = (e.currentTarget as HTMLSelectElement).value; onset(f.pointer, v === '' ? undefined : v === 'true'); }}>
				{#if !f.required || f.value === undefined}<option value="">(not set)</option>{/if}
				<option value="true">on</option><option value="false">off</option>
			</select>
		{:else if f.widget.kind === 'number'}
			<TextCommit mono value={f.value === undefined ? '' : String(f.value)} tip={tipOf(f.value)} oncommit={(s) => onset(f.pointer, num(s))} />
		{:else if f.widget.kind === 'string'}
			<TextCommit value={str(f.value)} readonly={f.key === 'type'} tip={`${f.widget.untrusted ? 'free text (untrusted for agents)' : (f.widget.pattern ?? '')}`} oncommit={(s) => onset(f.pointer, s === '' ? undefined : s)} />
		{:else}
			<TextCommit mono value={f.value === undefined ? '' : JSON.stringify(f.value)} tip={`${f.description ?? f.key}\n${isList ? 'a list such as 1, 2, 5 mm or [a, 2*a]' : 'as in the model file: {key: value} or [a, b]'}${issue ? `\n${issue}` : ''}`} invalid={!!issue} oncommit={(s) => onset(f.pointer, structureFromText(s, isList))} />
		{/if}
	</span>
</div>

<style>
	.row { display: grid; grid-template-columns: var(--lab, 112px) minmax(0, 1fr); gap: 6px; align-items: center; min-height: 24px; }
	.k { color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.bad .k { color: var(--crit); }
	.v { display: flex; gap: 3px; min-width: 0; align-items: center; }
	.u { font-size: 10px; white-space: nowrap; }
	select { flex: 1; }
</style>
