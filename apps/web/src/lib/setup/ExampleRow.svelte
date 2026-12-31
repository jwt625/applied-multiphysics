<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// One value of the start page that is a parameter of the model: its plain name, number, unit, and the tag "example"
	// until it is edited. The edit is that of the parameter table.
	import { paramFromText, paramUnit, paramViews } from '../state/params';
	import { paramOrigin } from '../state/origins';
	import { EXAMPLE } from '../state/setup';
	import { fmtBox, fmtExact } from '../gfx/ticks';
	import { unitLabel } from '../gfx/units';
	import TextCommit from '../ui/TextCommit.svelte';
	let { data, name, said = '', issue = '', onset }: { data: unknown; /** of the parameter */ name: string; /** what the field does with it */ said?: string; issue?: string; onset: (pointer: string, v: unknown) => void } = $props();
	const def = $derived((data as { params?: Record<string, unknown> } | null)?.params?.[name]);
	const p = $derived(paramViews({ [name]: def as never }, undefined)[0]!);
	const example = $derived(paramOrigin(data, name)?.source === EXAMPLE.source);
	const label = $derived(p.description || name);
	const tip = $derived(`${label}\nparameter ${name}${said ? `\n${said}` : ''}${issue ? `\n${issue}` : ''}`);
	const set = (v: unknown) => onset(`/params/${name}`, v);
</script>

<div class="er" class:bad={!!issue} data-param={name} data-pointer={`/params/${name}`}>
	<span class="k" data-tip={tip}>{label}</span>
	<TextCommit mono invalid={!!issue} value={p.value !== null ? fmtExact(p.value) : (p.expr ?? '')} show={p.value !== null ? fmtBox(p.value) : (p.expr ?? '')} {label} {tip} placeholder="5 mm" oncommit={(t) => set(paramFromText(def, t))} />
	{#if p.value !== null}<TextCommit mono width="64px" value={p.unit === '1' ? '' : p.unit} show={unitLabel(p.unit)} label={`Unit of ${label}`} tip="Unit" oncommit={(u) => set(paramUnit(def, u))} />{:else}<span class="fx dim">formula</span>{/if}
	<span class="tg">{#if example}<span class="tag" data-tip="An example value, not data. Type your own.">example</span>{/if}</span>
</div>

<style>
	.er { display: grid; grid-template-columns: var(--lab, 150px) minmax(0, 1fr) 64px 54px; gap: 4px; align-items: center; min-height: 26px; }
	.er :global(input) { width: 100%; }
	.k { color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.bad .k { color: var(--crit); }
	.fx { font-size: 11px; }
	@media (pointer: coarse) { .er { min-height: 34px; } }
</style>
