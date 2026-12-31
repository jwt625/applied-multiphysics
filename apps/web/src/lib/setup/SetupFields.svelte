<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The fields of one entry of the model on the start page: those it needs and those that are set, drawn by the same
	// editors as the Settings panel. A field that holds the name of a parameter shows that parameter.
	import { resolveQuantity, units } from '@amp/spec';
	import type { Session } from '../workbench/session.svelte';
	import type { Picking } from '../workbench/picking.svelte';
	import type { Field, SchemaWalker } from '../schema/form';
	import { scopeOf } from '../engine/spec-adapter';
	import { getAt, setOp } from '../state/diff';
	import { nameChoices } from '../ui/names';
	import { fmt } from '../gfx/ticks';
	import { plainWhy } from '../state/open-items';
	import FieldEditor from '../ui/FieldEditor.svelte';
	import ExampleRow from './ExampleRow.svelte';
	let { s, walker, pointer, label, picking, onpick, skip = [] }: { s: Session; walker: SchemaWalker; pointer: string; /** of the entry, for the bar of the picture */ label: string; picking: Picking; onpick: (f: Field, on: boolean) => void; skip?: readonly string[] } = $props();
	const data = $derived(s.model.data);
	const dim = $derived(Number((data as { geometry?: { dim?: number } }).geometry?.dim ?? 2));
	const HEAD = ['id', 'type', 'enabled', 'label', 'physics', 'bcs'];
	const at = (p: string): Field[] => walker.fields(data, p, getAt(data, p) ?? {}).filter((f) => (f.required || f.value !== undefined) && !HEAD.includes(f.key) && !skip.includes(f.key)).flatMap((f) => (f.key === 'settings' || f.widget.kind === 'object' ? at(f.pointer) : [f]));
	const fields = $derived(at(pointer));
	const params = $derived((data as { params?: Record<string, unknown> }).params ?? {});
	const isParam = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(params, v);
	const scope = $derived(scopeOf(s.model.parsed?.params ?? new Map()));
	const resolve = (v: unknown): string => { try { const r = resolveQuantity(v, scope); return r.na ? 'N/A' : `= ${fmt(r.si, 6)} ${units.formatUnit(r.dim)} (SI)`; } catch { return ''; } };
	const issueAt = (p: string) => s.issues.filter((i) => i.pointer === p || i.pointer.startsWith(`${p}/`)).map((i) => plainWhy(i.message)).join('\n');
	const parts = $derived(s.mesh ? Object.values(s.mesh.entities).flatMap((l) => (l ?? []).flatMap((e: { id: string; parent?: string[] }) => [e.id, ...(e.parent ?? [])])) : []);
	const set = (p: string, v: unknown) => void s.model.edit((d) => setOp(d, p, v), `set ${p}`);
</script>

{#each fields as f (f.pointer)}
	{#if isParam(f.value)}<ExampleRow {data} name={f.value} said={f.description} issue={issueAt(`/params/${f.value}`)} onset={set} />
	{:else}<FieldEditor {f} onset={set} {resolve} issue={issueAt(f.pointer)} {dim} choices={nameChoices(data, s.model.reg, f.pointer)} {parts} pick={{ with: picking, data, label, start: onpick }} />{/if}
{/each}
