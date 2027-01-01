<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The parameters of the model as one table: name, value or formula, unit, value in SI. The slider of a row stands in
	// place of the SI value while the pointer or the focus is on the row (always on a touch screen). The last row makes a new
	// one: Enter in it goes on to the next. Below the table: origin, text and slider range of the chosen row.
	import { units } from '@amp/spec';
	import type { ParamInfo } from '@amp/spec';
	import { tick } from 'svelte';
	import type { Session } from './session.svelte';
	import type { TreeOp } from '../state/edit-ops';
	import { paramFromText, paramUnit, paramValue, paramWith, rangeTyped, type HalfRange, type ParamView } from '../state/params';
	import { setOp } from '../state/diff';
	import { paramOrigin, setParamOrigin } from '../state/origins';
	import OriginFields from './OriginFields.svelte';
	import { fmt, fmtBox, fmtExact } from '../gfx/ticks';
	import { unitLabel } from '../gfx/units';
	import Slider from '../ui/Slider.svelte';
	import TextCommit from '../ui/TextCommit.svelte';
	import Tool from '../ui/Tool.svelte';
	import ExpressionList from '../ui/ExpressionList.svelte';
	import { nameSource } from '../ui/name-source';
	import InfoPop from '../ui/InfoPop.svelte';

	let { s, params, info, at = '', issueAt, onset, onop }: { s: Session; params: ParamView[]; info?: Map<string, ParamInfo>; /** the parameter chosen in the tree */ at?: string; issueAt: (pointer: string) => string; onset: (pointer: string, v: unknown) => unknown; onop?: (op: TreeOp, what: string) => Promise<boolean> } = $props();
	const from = nameSource();
	const defs = $derived(((s.model.data as { params?: Record<string, unknown> } | null)?.params ?? {}));
	/** the row the pointer or the focus is on, and the one whose details show */
	let over = $state(''), cur = $state('');
	$effect(() => { cur = at; });
	const sel = $derived(params.find((p) => p.name === cur) ?? null);
	/** the value under the pointer, with the range the slider had when the drag began: it would run away otherwise */
	let live = $state.raw<{ name: string; v: number; span: [number, number] | null } | null>(null);
	const si = (name: string) => { const i = info?.get(name); return i ? `${fmtBox(i.si)} ${unitLabel(units.formatUnit(i.dim))}`.trim() : ''; };
	const set = (name: string, v: unknown) => onset(`/params/${name}`, v);
	const tip = (p: ParamView) => [`${p.name}${p.description ? `: ${p.description}` : ''}`, si(p.name) ? `= ${si(p.name)} (SI)` : 'no value yet', issueAt(`/params/${p.name}`), p.value !== null && fmtBox(p.value) !== String(p.value) ? `value ${p.value}` : ''].filter(Boolean).join('\n');
	const range = (p: ParamView) => (p.span ? `slider ${fmt(p.span[0])} to ${fmt(p.span[1])} ${unitLabel(p.unit)}${p.spanFromSpec ? ' (range of the model)' : ' (half to twice the value; the model gives no range)'}` : '');
	function drag(p: ParamView, at: number) { const v = Number(at.toPrecision(6)); live = { name: p.name, v, span: live?.name === p.name ? live.span : p.span }; void s.model.dragStep(setOp(s.model.data, p.pointer, paramValue(p, v)), `drag ${p.name}`); }
	function drop(p: ParamView, v: number) { drag(p, v); live = null; s.finishDrag(); }

	let name = $state(''), value = $state('');
	let first = $state<HTMLInputElement>(), second = $state<HTMLInputElement>();
	/** said while the name is typed; nothing typed is lost */
	const taken = $derived(Object.hasOwn(defs, name.trim()) ? `${name.trim()} exists already: change it in its row, or type another name` : '');
	async function add() {
		const n = name.trim(), v = value.trim();
		if (!n || !onop || taken) return;
		if (await onop({ op: 'add', parent: '/params', type: 'param', id: n, ...(v ? { value: paramFromText(undefined, v) as number | string } : {}) }, `add ${n}`)) {
			name = value = '';
			await tick();
			first?.focus();
		}
	}
	function keys(e: KeyboardEvent) {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		if (e.currentTarget === first && !value) second?.focus(); else void add();
	}
	/** leaving the last row with a name in it keeps what was typed */
	function leave(e: FocusEvent) { if (name.trim() && !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) void add(); }
	const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
	/** ends of ranges that are not whole yet, by parameter */
	let half = $state.raw<Record<string, { ends: HalfRange; why: string }>>({});
	function ranged(p: ParamView, i: 0 | 1, t: string) {
		const r = rangeTyped(p, half[p.name]?.ends, i, t), { [p.name]: _gone, ...rest } = half;
		half = r.half ? { ...rest, [p.name]: { ends: r.half, why: r.why ?? '' } } : rest;
		if (r.range !== undefined) set(p.name, paramWith(defs[p.name], { range: r.range ?? undefined }));
	}
</script>

<div class="pt0">
	<div class="r head"><span>Name</span><span>Value or formula</span><span>Unit</span><span>SI<InfoPop label="About parameters">A value is a number with a unit (5 mm) or a formula of other parameters (2*a + 1[um]). Every quantity of the model can use the names. A new name follows into every formula. The slider appears on the row under the pointer; it goes from half to twice the value unless a range is given below. A parameter that is used somewhere is not deleted. Another value takes away the origin and source of the former one.</InfoPop></span><span></span></div>
	{#each params as p, i (i)}
		{@const span = live?.name === p.name ? live.span : p.span}
		{@const bad = !!issueAt(`/params/${p.name}`)}
		<div class="r" class:cur={p.name === cur} role="group" aria-label={p.name} data-param={p.name} data-pointer={`/params/${p.name}`} onpointerenter={() => (over = p.name)} onpointerleave={() => (over = '')} onfocusin={() => (cur = p.name)}>
			<TextCommit mono value={p.name} tip={tip(p)} label="Name" oncommit={(v) => { const id = v.trim(); if (id && id !== p.name) void onop?.({ op: 'rename', pointer: `/params/${p.name}`, id }, `rename ${p.name} to ${id}`); }} />
			<TextCommit mono names={from?.formula(p.name)} quiet invalid={bad} value={live?.name === p.name ? fmt(live.v, 4) : p.value !== null ? fmtExact(p.value) : (p.expr ?? '')} show={live?.name === p.name ? fmt(live.v, 4) : p.value !== null ? fmtBox(p.value) : (p.expr ?? '')} tip={tip(p)} placeholder="5 mm or 2*a" label={`Value of ${p.name}`} oncommit={(t) => set(p.name, paramFromText(defs[p.name], t))} />
			{#if p.value !== null}<TextCommit mono value={p.unit === '1' ? '' : p.unit} show={unitLabel(p.unit)} tip="Unit" label={`Unit of ${p.name}`} oncommit={(u) => set(p.name, paramUnit(defs[p.name], u))} />{:else}<span class="dim mono u" data-tip="A formula has the unit of what it computes">{p.expr ? 'fx' : ''}</span>{/if}
			<span class="si" class:slide={p.span !== null && p.value !== null}>
				<span class="mono dim t">{si(p.name)}</span>
				{#if span && p.value !== null}<span class="sl" class:show={over === p.name || cur === p.name}><Slider min={span[0]} max={span[1]} step={(span[1] - span[0]) / 200} value={live?.name === p.name ? live.v : p.value} label={p.name} tip={range(p)} oninput={(v) => drag(p, v)} onchange={(v) => drop(p, v)} /></span>{/if}
			</span>
			<Tool icon="delete" name="Delete" kind="bare" onclick={() => void onop?.({ op: 'delete', pointer: `/params/${p.name}` }, `delete ${p.name}`)} />
		</div>
	{/each}
	<div class="r new" role="group" aria-label="New parameter" onfocusout={leave}>
		<input class="mono" bind:this={first} bind:value={name} placeholder="new name" aria-label="Name of a new parameter" class:taken={!!taken} aria-invalid={!!taken} data-tip={taken || undefined} spellcheck="false" onkeydown={keys} />
		<span class="fx"><input class="mono" bind:this={second} bind:value={value} placeholder="5 mm or 2*a" aria-label="Value of the new parameter" spellcheck="false" onkeydown={keys} />{#if from}<ExpressionList names={from.formula(name.trim())} quiet />{/if}</span>
		<span></span><span></span>
		<Tool icon="add" name="Add" key="Enter" kind="bare" no={taken || (name.trim() ? '' : 'type a name')} onclick={() => void add()} />
	</div>
	{#if taken}<div class="no" role="status">{taken}</div>{/if}
	{#if sel}
		{@const n = sel.name}
		<div class="more">
			<span>Origin</span><span class="og"><OriginFields o={paramOrigin(s.model.data, n)} name={n} onset={(o) => void s.model.edit((d) => setParamOrigin(d, n, o, today()), `origin of ${n}`)} /></span>
			<span>Text</span><TextCommit value={sel.description} label={`Text of ${sel.name}`} tip="What the parameter is" oncommit={(t) => set(sel.name, paramWith(defs[sel.name], { description: t.trim() || undefined }))} />
			{#if sel.value !== null}
				<span>Range</span><span class="rg"><TextCommit mono value={half[sel.name]?.ends[0] || (sel.spanFromSpec ? String(sel.span![0]) : '')} invalid={!!half[sel.name]?.ends[0] && !Number.isFinite(Number(half[sel.name]!.ends[0]))} placeholder={sel.span ? fmt(sel.span[0]) : ''} label="Smallest value of the slider" tip="Smallest value of the slider, in the unit of the parameter" oncommit={(t) => ranged(sel, 0, t)} /><TextCommit mono value={half[sel.name]?.ends[1] || (sel.spanFromSpec ? String(sel.span![1]) : '')} invalid={!!half[sel.name]?.ends[1] && !Number.isFinite(Number(half[sel.name]!.ends[1]))} placeholder={sel.span ? fmt(sel.span[1]) : ''} label="Largest value of the slider" tip="Largest value of the slider, in the unit of the parameter" oncommit={(t) => ranged(sel, 1, t)} /><span class="dim mono">{unitLabel(sel.unit)}</span></span>
				{#if half[sel.name]?.why}<span></span><span class="no" role="status">{half[sel.name]!.why}</span>{/if}
			{/if}
		</div>
	{/if}
</div>

<style>
	.fx { display: flex; min-width: 0; }
	.fx input { flex: 1; min-width: 0; }
	.r { display: grid; grid-template-columns: minmax(48px, 0.8fr) minmax(70px, 1.2fr) 52px minmax(56px, 0.9fr) 20px; gap: 2px; align-items: center; min-height: 22px; }
	.r.head { color: var(--ink-3); font-size: 11px; }
	.r.head > span:not(:last-child) { padding-left: 5px; }
	.r.head > span:nth-child(4) { display: flex; align-items: center; gap: 5px; }
	.r.cur { background: var(--sel); }
	.u { padding-left: 5px; font-size: 11px; }
	.si { position: relative; display: flex; align-items: center; height: 20px; min-width: 0; padding: 0 3px; }
	.t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
	.cur .t { color: var(--ink-2); }
	.sl { display: none; position: absolute; inset: 2px 3px; }
	.sl.show { display: block; }
	.si:has(.show) .t { visibility: hidden; }
	@media (hover: none) { .sl { display: block; } .slide .t { visibility: hidden; } }
	.new { margin-top: 2px; }
	.taken { border-color: var(--crit); }
	.no { padding: 2px 5px; color: var(--crit); font-size: 11px; }
	.more { display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 2px 6px; align-items: center; margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--line); color: var(--ink-2); }
	.more > :global(input) { width: 100%; }
	.og { display: grid; grid-template-columns: 112px minmax(0, 1fr); gap: 3px; }
	.rg { display: flex; gap: 3px; align-items: center; }
</style>
