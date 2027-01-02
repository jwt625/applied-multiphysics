<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One schema-generated settings field (widgets from schema/form.ts). Every commit calls onset(pointer, value) once;
	// the caller turns it into one operation. Values keep their spec form ({value, unit}, "5 mm", expression, "N/A").
	import type { ComponentProps } from 'svelte';
	import { onlyOpen } from '../state/open-items';
	import type { Field } from '../schema/form';
	import { quantityLabel, unitLabel } from '../gfx/units';
	import TextCommit from './TextCommit.svelte';
	import NameBox from './NameBox.svelte';
	import { hintOf, type NameChoice } from './names';
	import { nameSource, takesResults } from './name-source';
	import SelectionField from './SelectionField.svelte';
	import TableField from './TableField.svelte';
	import { tableOf } from './table';
	import type { Picking } from '../workbench/picking.svelte';
	import { asList, formulaFromText, quantityFromText, setComponent, setNumber, someFromText, someText, shownText, structureFromText, text as str, vectorBoxes } from './field-values';

	let { f, label = f.key, slots, onset, resolve, issue = '', dim = 2, choices, parts, pick, tryOptions, table }: { /** what stands before it, when that is not its key */ label?: string; /** how many numbers a list of fixed ones has here */ slots?: number; /** lists of points, layers or path points are edited as a table */ table?: Omit<ComponentProps<typeof TableField>, 'f' | 't' | 'resolve'> & { heads?: readonly string[] }; /** choices of a list that cannot work, with the reason */ tryOptions?: (f: Field, options: readonly string[]) => Map<string, string>; f: Field; /** fills selections from the picture */ pick?: { with: Picking; data: unknown; label: string; start: (f: Field, on: boolean) => void }; /** names of other entries it may hold */ choices?: NameChoice[] | null; /** parts of the drawn geometry, for selections */ parts?: readonly string[]; /** components of a position in this model */ dim?: number; onset: (pointer: string, v: unknown) => void; resolve: (v: unknown) => string; issue?: string } = $props();

	const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
	const from = nameSource();
	/** the names that the field takes: of results, or those of a parameter formula */
	const results = $derived(from && takesResults(f) ? from.results(f.pointer) : undefined), formula = from?.formula();
	/** how the picture of this formula is to be read, when that is easily taken wrongly */
	const notes = $derived(results && typeof f.value === 'string' ? (from?.notes?.(f.pointer, f.value) ?? []) : []);
	/** the formula has a dimension of its own, such as `2*w` with a length w */
	const withUnit = (t: string) => { const u = /^= \S+ ?(.*) \(SI\)$/.exec(resolve(t))?.[1]; return !!u && u !== '1'; };
	const num = (s: string) => (s.trim() === '' ? undefined : Number(s));

	/** a vector without a fixed length has the components of the space */
	const n = $derived(f.widget.kind === 'vector' ? (f.widget.n ?? dim) : 0);
	const dimOf = $derived('dim' in f.widget && !('bare' in f.widget && f.widget.bare) ? f.widget.dim : undefined);
	/** one number of a list; the others that are not chosen yet stay open */
	const putOne = (i: number, size: number, v: unknown) => { const a = Array.from({ length: size }, (_, k): unknown => (k === i ? v : ((f.value as unknown[] | undefined)?.[k] ?? ''))); onset(f.pointer, a.every((x) => x === '') ? undefined : a); };
	const list = $derived(f.widget.kind === 'snippet' && f.widget.items ? { ...f.widget.items, n: f.widget.items.n ?? dim } : undefined);
	const rows = $derived(table ? tableOf(f, { dim, ...(table.heads ? { names: table.heads } : {}) }) : null);
	const KINDS: Record<string, string> = { dom: 'dom: a body', bnd: 'bnd: a side', edg: 'edg: an edge', pnt: 'pnt: a point' };
	const isList = $derived(f.schema.type === 'array');
	/** the words of the form in place of those of the file */
	const said = $derived((f.description ?? f.key).replace(/\btrue: /g, f.widget.kind === 'boolean' ? 'on: ' : 'all: '));
	const hint = $derived(hintOf(f.pointer));
	const about = $derived(`${said}${hint ? `\n${hint}` : ''}${f.required ? ' (required)' : ''}${issue ? `\n${issue}` : ''}`);
	const valued = $derived(f.widget.kind === 'quantity' || f.widget.kind === 'vector');
	const tipOf = (v: unknown) => { const is = valued ? resolve(v) : ''; return is ? `${said}${hint ? `\n${hint}` : ''}${f.required ? ' (required)' : ''}\n${is}${issue ? `\n${issue}` : ''}` : about; };
	/** looked up when the pointer or the focus gets to the list, before it opens */
	let no = $state.raw<ReadonlyMap<string, string>>(new Map());
	const look = () => { if (f.widget.kind === 'enum' && tryOptions) no = tryOptions(f, f.widget.options); };
</script>

{#if rows && table}
	<TableField {f} t={rows} {resolve} {...table} />
{:else}
<div class="row" class:bad={!!issue} class:open={onlyOpen(issue)} data-key={f.key} data-pointer={f.pointer}>
	<span class="k" data-tip={tipOf(f.value)}>{label}{f.required ? '' : '?'}</span>
	<span class="v">
		{#if choices}
			<NameBox value={f.value} single={f.widget.kind === 'string'} {choices} tip={about} invalid={!!issue} required={f.required} onset={(v) => onset(f.pointer, v)} />
		{:else if f.widget.kind === 'quantity'}
			{#if isObj(f.value) && typeof f.value.value === 'number'}
				{@const q = f.value as { value: number; unit: string }}
				<TextCommit mono names={formula} quiet value={String(q.value)} tip={tipOf(q)} invalid={!!issue} oncommit={(s) => onset(f.pointer, quantityFromText(s, q))} />
				<TextCommit mono width="64px" value={q.unit} show={unitLabel(q.unit) || q.unit} tip="Unit" oncommit={(u) => onset(f.pointer, { value: q.value, unit: u })} />
			{:else if isObj(f.value) && typeof f.value.expr === 'string' && typeof f.value.unit === 'string'}
				{@const q = f.value as { expr: string; unit: string }}
				<TextCommit mono names={formula} quiet value={q.expr} tip={tipOf(q)} invalid={!!issue} oncommit={(s) => onset(f.pointer, formulaFromText(s, q, withUnit))} />
				<span class="un"><TextCommit mono value={q.unit} show={unitLabel(q.unit) || q.unit} tip="Unit" oncommit={(u) => onset(f.pointer, { ...q, unit: u })} /></span>
			{:else}
				<TextCommit mono names={formula} quiet value={str(f.value)} show={quantityLabel(str(f.value))} tip={tipOf(f.value)} invalid={!!issue} placeholder={`quantity [${f.widget.dim}]`} oncommit={(s) => onset(f.pointer, quantityFromText(s, f.value, dimOf))} />
				{#if !f.widget.bare}<span class="dim u">[{f.widget.dim === '*' ? 'any' : f.widget.dim}]</span>{/if}
			{/if}
		{:else if f.widget.kind === 'vector'}
			{@const v = vectorBoxes(f.value, n)}
			{@const plain = f.widget.list}
			{@const numbers = f.widget.numbers}
			{#each v.parts as c, i (i)}
				<TextCommit mono names={numbers ? undefined : formula} quiet value={str(c)} show={quantityLabel(str(c))} tip={`${tipOf(v.unit === null ? c || undefined : f.value)}\ncomponent ${i + 1}; a whole vector such as ${numbers ? '1, 2, 3' : '1, 2, 3 mm'} fills all${f.required ? '' : '; all boxes empty: not set'}`} placeholder={`${f.widget.dim === '1' ? '' : f.widget.dim}`} oncommit={(s) => { const x = (numbers ? setNumber : setComponent)(f.value, i, s, n, dimOf); onset(f.pointer, plain ? asList(x) : x); }} />
			{/each}
			{#if v.unit !== null}<TextCommit mono width="52px" value={v.unit} show={unitLabel(v.unit) || v.unit} tip="Unit" oncommit={(u) => onset(f.pointer, { value: v.parts, unit: u })} />{/if}
		{:else if f.widget.kind === 'selection'}
			{@const tip = `${f.widget.kinds.map((k) => KINDS[k] ?? k).join(', ')}${issue ? `\n${issue}` : ''}`}
			{#if pick}<span class="sel"><SelectionField pointer={f.pointer} value={f.value} kinds={f.widget.kinds} {parts} picking={pick.with} data={pick.data} label={pick.label} {tip} invalid={!!issue} required={f.required} onpick={(on) => pick!.start(f, on)} onset={(ids) => pick!.with.set(ids, f.pointer)} /></span>
			{:else}<NameBox value={f.value} {parts} kinds={f.widget.kinds} {tip} invalid={!!issue} onset={(v) => onset(f.pointer, v)} />{/if}
		{:else if f.widget.kind === 'words'}
			{@const size = f.widget.n}
			{#each { length: size } as _, i (i)}
				<TextCommit mono value={str((f.value as unknown[] | undefined)?.[i])} tip={`${about}\n${i + 1} of ${size}`} invalid={!!issue} oncommit={(s) => putOne(i, size, s.trim())} />
			{/each}
		{:else if f.widget.kind === 'each'}
			{@const w = f.widget}
			{@const now = (f.value as unknown[] | undefined) ?? []}
			{@const size = Math.max(now.length, Math.min(w.max, slots ?? now.length + 1))}
			{#each { length: size } as _, i (i)}
				<select value={str(now[i] ?? '')} aria-label={`${label} ${i + 1}`} data-tip={`${about}${size > 1 ? `\n${i + 1} of ${size}` : ''}`} onchange={(e) => { const s = (e.currentTarget as HTMLSelectElement).value; putOne(i, size, s === '' ? '' : Number(s)); }}>
					<option value="">(choose)</option>
					{#each w.options as o (o)}<option value={String(o)}>{w.options.some((x) => x < 0) && o > 0 ? `+${o}` : o}</option>{/each}
				</select>
			{/each}
		{:else if f.widget.kind === 'idlist'}
			<TextCommit mono value={Array.isArray(f.value) ? f.value.join(' ') : ''} tip={`${about}\nnames with spaces between them`} invalid={!!issue}
				oncommit={(s) => { const a = s.split(/[\s,]+/).filter(Boolean); onset(f.pointer, a.length ? [...new Set(a)] : undefined); }} />
		{:else if f.widget.kind === 'some'}
			<TextCommit mono value={someText(f.value)} tip={`${about}\nall, off, or some of ${f.widget.options.join(', ')}`} placeholder="all or names" invalid={!!issue} oncommit={(s) => onset(f.pointer, someFromText(s))} />
		{:else if f.widget.kind === 'enum'}
			<select value={str(f.value)} data-tip={[tipOf(f.value), ...[...no].map(([o, why]) => `${o}: not here, ${why}`)].join('\n')} onpointerenter={look} onfocus={look} onchange={(e) => { const s = (e.currentTarget as HTMLSelectElement).value; onset(f.pointer, s === '' ? undefined : f.widget.kind === 'enum' && f.widget.numbers ? Number(s) : s); }}>
				{#if !f.required || f.value === undefined}<option value="">{f.required ? '(choose)' : '(not set)'}</option>{/if}
				{#each f.widget.options as o}<option value={o} disabled={no.has(o)} title={no.get(o)}>{o}</option>{/each}
			</select>
		{:else if f.widget.kind === 'boolean'}
			<select value={f.value === undefined ? '' : String(f.value)} data-tip={tipOf(f.value)} onchange={(e) => { const v = (e.currentTarget as HTMLSelectElement).value; onset(f.pointer, v === '' ? undefined : v === 'true'); }}>
				{#if !f.required || f.value === undefined}<option value="">(not set)</option>{/if}
				<option value="true">on</option><option value="false">off</option>
			</select>
		{:else if f.widget.kind === 'number'}
			<TextCommit mono value={f.value === undefined ? '' : String(f.value)} tip={tipOf(f.value)} oncommit={(s) => onset(f.pointer, num(s))} />
		{:else if f.widget.kind === 'string'}
			<TextCommit names={results} mono={!!results} value={str(f.value)} readonly={f.key === 'type'} tip={f.widget.untrusted ? `${about}\nfree text` : about} oncommit={(s) => onset(f.pointer, s === '' ? undefined : s)} />
		{:else}
			<TextCommit mono names={results ?? (list ? formula : undefined)} quiet={!results} value={shownText(f.value, isList, list)} tip={`${f.description ?? f.key}\n${hint ? hint : isList ? list?.point ? `points such as [1 mm, 2 mm], [3 mm, 4 mm]${list.dim === 'm' ? '; a bare number is in m' : ''}` : list && !['1', '*'].includes(list.dim) ? `a list such as 1, 2, 5 ${list.dim}; bare numbers alone are in ${list.dim}` : 'a list such as 1, 2, 5 or [a, 2*a]' : isObj(f.schema.additionalProperties) && f.schema.additionalProperties.type === 'array' ? 'such as {name: [1, -1]}' : isObj(f.schema.additionalProperties) ? 'such as {name: value}' : 'a word, or a list such as [a, b]'}${issue ? `\n${issue}` : ''}`} invalid={!!issue} oncommit={(s) => onset(f.pointer, structureFromText(s, isList, list))} />
		{/if}
	</span>
	{#each notes as t}<span class="about">{t}</span>{/each}
</div>
{/if}

<style>
	.row { display: grid; grid-template-columns: var(--lab, 112px) minmax(0, 1fr); gap: 6px; align-items: center; min-height: 24px; }
	.k { color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.about { grid-column: 2; font-size: 11px; color: var(--ink-2); }
	/* not filled in yet is no error */
	.open { --crit: var(--warn); }
	.bad .k { color: var(--crit); }
	/* what is said about a name stands below the field */
	.sel { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
	.v { display: flex; gap: 3px; min-width: 0; align-items: center; }
	.u { font-size: 10px; white-space: nowrap; }
	.un { flex: 0 0 48px; min-width: 0; display: flex; }
	select { flex: 1; }
</style>
