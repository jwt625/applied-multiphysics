<script lang="ts" module>
	import type { ComponentProps } from 'svelte';
	import type FieldEditor from '../ui/FieldEditor.svelte';
	import type { Field, SchemaWalker } from '../schema/form';
	import type { NameChoice } from '../ui/names';

	type Editor = ComponentProps<typeof FieldEditor>;
	/** what the fields of a form share */
	export interface Shared extends Pick<Editor, 'onset' | 'resolve' | 'parts' | 'pick' | 'tryOptions' | 'table'> {
		walker: SchemaWalker; data: unknown; issueAt: (pointer: string) => string;
		/** components of a vector */ dimOf: (f: Field) => number;
		/** names that a field can hold */ choicesOf: (pointer: string) => NameChoice[] | null;
		/** names that a map can have; null = any */ keysOf: (pointer: string) => NameChoice[] | null;
		/** how many numbers a list of fixed ones has here */ slotsOf: (pointer: string) => number | undefined;
	}
</script>

<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A field of Settings with what stands inside it: entries of a list, each with its own fields; the forms that a value
	// can have, with the fields of the chosen one; values under names. Everything else is one line (ui/FieldEditor.svelte).
	// A form or a name that is chosen is written with its first value, so nothing empty gets into the model, and each
	// value typed is one operation.
	import Line from '../ui/FieldEditor.svelte';
	import Tool from '../ui/Tool.svelte';
	import { tableOf } from '../ui/table';
	import { nested, without } from '../schema/nested';
	import { onlyOpen } from '../state/open-items';
	import type { Form, JS } from '../schema/form';
	import Self from './FieldTree.svelte';

	let { f, label = f.key, with: w, headless = false }: { f: Field; label?: string; with: Shared; /** its name stands above already */ headless?: boolean } = $props();
	const kind = $derived(f.widget.kind);
	const isObj = (x: unknown): x is JS => !!x && typeof x === 'object' && !Array.isArray(x);
	const asTable = $derived(kind === 'rows' && !!w.table && !!tableOf(f, { dim: w.dimOf(f) }));
	const issue = $derived(w.issueAt(f.pointer));
	const tip = $derived(`${f.description ?? f.key}${f.required ? ' (required)' : ''}${issue ? `\n${issue}` : ''}`);

	// ---- entries of a list
	const list = $derived(Array.isArray(f.value) ? f.value : []);
	const one = $derived(/[^s]s$/.test(f.key) ? f.key.slice(0, -1) : f.key);
	const max = $derived(f.widget.kind === 'rows' ? (f.widget.max ?? Infinity) : Infinity);
	/** with more fields than this an entry shows those that are set, and a list adds the others */
	const MANY = 7;
	let opened = $state<{ at: string; keys: string[] }>({ at: '', keys: [] });
	const extra = $derived(opened.at === f.pointer ? opened.keys : []);
	const open = (k: string) => { opened = { at: f.pointer, keys: [...extra, k] }; };
	const shut = (k: string) => { opened = { at: f.pointer, keys: extra.filter((x) => x !== k && !x.startsWith(`${k}/`)) }; };

	// ---- forms of a value
	const forms = $derived<Form[]>(f.widget.kind === 'either' ? f.widget.forms : []);
	/** chosen, and not written yet */
	let chosen = $state<{ at: string; i: number }>({ at: '', i: -1 });
	const now = $derived(w.walker.which(forms, f.value)), pending = $derived(chosen.at === f.pointer && chosen.i !== now ? chosen.i : -1), shown = $derived(pending >= 0 ? pending : now);
	const form = $derived(shown >= 0 && forms[shown]!.value === undefined ? forms[shown]! : null);
	const held = $derived(pending >= 0 ? undefined : f.value);
	function choose(i: number) {
		const to = forms[i];
		chosen = { at: f.pointer, i };
		if (!to) { w.onset(f.pointer, undefined); return; }
		if (to.value !== undefined) { w.onset(f.pointer, to.value); return; }
		// one value in place of several of its kind: each starts with it, which means the same
		const inner = w.walker.fieldsOf(to.schema, f.pointer, undefined);
		if (f.value !== undefined && now >= 0 && w.walker.widget(forms[now]!.schema).kind === 'quantity' && inner.length > 1 && inner.every((x) => x.required && x.widget.kind === 'quantity')) w.onset(f.pointer, Object.fromEntries(inner.map((x) => [x.key, f.value])));
	}
	/** a value inside the chosen form: the first one brings the form with it, the last one takes it away */
	const into = (g: Form): Shared => ({ ...w, onset: (p, v) => {
		if (p === f.pointer) { w.onset(p, v); return; }
		const rel = p.slice(f.pointer.length), base = w.walker.fixed(g);
		if (held === undefined) { if (v !== undefined) w.onset(f.pointer, nested(base, rel, v)); }
		else if (v === undefined && Object.keys(without(held, rel) as JS).every((k) => Object.hasOwn(base, k))) w.onset(f.pointer, undefined);
		else w.onset(p, v);
	} });
	const inside = (g: Form): Field[] => w.walker.fieldsOf(g.schema, f.pointer, held).filter((x) => x.schema.const === undefined);

	// ---- values under names
	const names = $derived(isObj(f.value) ? Object.keys(f.value) : []);
	const all = $derived([...names, ...extra.filter((k) => !names.includes(k))]);
	const keys = $derived(kind === 'map' ? w.keysOf(f.pointer) : null), free = $derived((keys ?? []).filter((k) => !all.includes(k.id)));

	const PART: Readonly<Record<string, readonly [string, string]>> = { re: ['real', 'real part'], im: ['imag', 'imaginary part'] };
	const inner = (x: Field): Field => ({ ...x, description: [f.description, PART[x.key]?.[1] ?? x.description].filter(Boolean).join('\n') });
</script>

{#snippet adder(said: string, free: ReadonlyArray<{ id: string; label: string }>, take: (id: string) => void)}
	<select class="add" value="" aria-label={said} data-tip={free.length ? said : 'nothing more to add'} disabled={!free.length} onchange={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ''; if (v) take(v); }}><option value="">add...</option>{#each free as c (c.id)}<option value={c.id}>{c.label}</option>{/each}</select>
{/snippet}

{#if kind === 'rows' && !asTable}
	<div class="rows" role="group" aria-label={f.key} data-key={f.key} data-pointer={f.pointer}>
		{#each list as e, i (i)}
			{@const fs = w.walker.fields(w.data, `${f.pointer}/${i}`, e)}
			{@const few = fs.length <= MANY}
			{@const more = few ? [] : fs.filter((x) => !x.required && x.value === undefined && !extra.includes(`${i}/${x.key}`))}
			<div class="rh"><span data-tip={tip}>{one} {i + 1}</span><span class="ops">{#if !few}{@render adder(`Add a value to ${one} ${i + 1}`, more.map((x) => ({ id: x.key, label: x.description ? `${x.key}: ${x.description.split(/[:;(]/)[0]}` : x.key })), (k) => open(`${i}/${k}`))}{/if}<Tool icon="delete" name={`Delete ${one} ${i + 1}`} kind="bare" no={list.length === 1 && f.required ? 'one is needed' : ''} onclick={() => { opened = { at: '', keys: [] }; w.onset(f.pointer, list.length === 1 ? undefined : list.filter((_, j) => j !== i)); }} /></span></div>
			{#each fs.filter((x) => !more.includes(x)) as x (x.key)}<Self f={x} with={w} />{/each}
		{/each}
		<div class="rh"><span data-tip={tip}>{list.length ? '' : `${f.key}${f.required ? '' : '?'}`}</span><Tool icon="add" name={`Add ${one}`} kind="bare" no={list.length >= max ? `at most ${max}` : ''} onclick={() => w.onset(f.pointer, [...list, {}])} /></div>
	</div>
{:else if kind === 'either' && (f.value === undefined || now >= 0)}
	<div class="form" data-key={f.key} data-pointer={f.pointer} class:bad={!!issue} class:open={onlyOpen(issue)}>
		<div class="line">
			<span class="k" data-tip={tip}>{headless ? '' : `${label}${f.required ? '' : '?'}`}</span>
			<select value={String(shown)} aria-label={`Form of ${f.key}`} data-tip={tip} onchange={(e) => choose(Number(e.currentTarget.value))}>
				{#if !f.required || shown < 0}<option value="-1">{f.required ? '(choose)' : '(not set)'}</option>{/if}
				{#each forms as x, i (x.label)}<option value={String(i)}>{x.label}</option>{/each}
			</select>
		</div>
		{#if form}
			{@const W = into(form)}
			{@const own = w.walker.widget(form.schema)}
			<div class="in">
				{#if own.kind === 'object'}{#each inside(form) as x (x.key)}<Self f={x} with={W} />{/each}
				{:else}<Self f={{ ...f, schema: form.schema, widget: own, value: held, required: true }} label="" headless with={W} />{/if}
			</div>
		{/if}
	</div>
{:else if kind === 'map'}
	{#snippet adding()}
		<div class="line"><span class="k" data-tip={tip}>{headless ? '' : `${label}${f.required ? '' : '?'}`}</span>
			{#if keys}{@render adder(`Add to ${f.key}`, free, open)}{:else}<input value="" placeholder="add a name" aria-label={`Add a name to ${f.key}`} onchange={(e) => { const k = e.currentTarget.value.trim(); e.currentTarget.value = ''; if (k && !all.includes(k)) open(k); }} />{/if}
		</div>
	{/snippet}
	<div class="form" role="group" aria-label={f.key} data-key={f.key} data-pointer={f.pointer}>
		{#if !headless}{@render adding()}{/if}
		<div class="ent" class:in={!headless}>
			{#each all as k (k)}
				{@const x = w.walker.named(f.schema, f.pointer, k, isObj(f.value) ? f.value[k] : undefined)}
				<div class="named"><div class="grow"><Self f={{ ...x, description: [f.description, x.description].filter(Boolean).join('\n'), required: true }} with={w} /></div><Tool icon="delete" name={`Remove ${k}`} kind="bare" onclick={() => { shut(k); if (names.includes(k)) w.onset(x.pointer, undefined); }} /></div>
			{/each}
		</div>
		{#if headless}{@render adding()}{/if}
	</div>
{:else if kind === 'object'}
	<div class="form" role="group" aria-label={f.key} data-key={f.key} data-pointer={f.pointer}>
		{#each w.walker.fieldsOf(f.schema, f.pointer, f.value).filter((x) => x.schema.const === undefined) as x (x.key)}<Self f={inner(x)} label={`${label} ${PART[x.key]?.[0] ?? x.key}`.trim()} with={w} />{/each}
	</div>
{:else}
	<Line f={kind === 'either' ? { ...f, widget: { kind: 'snippet' } } : f} {label} slots={w.slotsOf(f.pointer)} onset={w.onset} resolve={w.resolve} {issue} dim={w.dimOf(f)} choices={w.choicesOf(f.pointer)} parts={w.parts} pick={w.pick} tryOptions={w.tryOptions} table={w.table} />
{/if}

<style>
	.rh { display: flex; justify-content: space-between; align-items: center; min-height: 22px; color: var(--ink-3); font-size: 11px; }
	.ops { display: flex; align-items: center; gap: 3px; }
	.rows, .form { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
	.line { display: grid; grid-template-columns: var(--lab, 112px) minmax(0, 1fr); gap: 6px; align-items: center; min-height: 24px; }
	.k { color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.open { --crit: var(--warn); }
	.bad > .line > .k { color: var(--crit); }
	.in { padding-left: 10px; }
	.in, .ent { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
	.named { display: flex; align-items: flex-start; gap: 3px; min-width: 0; }
	.grow { flex: 1; min-width: 0; }
	select, input { min-width: 0; }
	.add { color: var(--ink-2); max-width: 130px; justify-self: start; }
</style>
