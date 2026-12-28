<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Names of parts of the model: one or several of a list (shapes, physics), or the bodies, sides and points of a
	// selection. A typed text stays as it is; for one that names nothing, the names that fit are offered below the box.
	import TextCommit from './TextCommit.svelte';
	import { fitting, wordsOf, type NameChoice } from './names';
	let { value, single = false, choices, parts, kinds = [], tip, invalid = false, required = false, onset }: {
		value: unknown; /** one name, not a list */ single?: boolean;
		/** names to choose from; undefined = a selection */ choices?: NameChoice[];
		/** parts of the drawn geometry */ parts?: readonly string[]; kinds?: readonly string[];
		tip: string; invalid?: boolean; required?: boolean; onset: (v: unknown) => void;
	} = $props();
	const list = $derived(Array.isArray(value) ? value.map(String) : []);
	const one = $derived(typeof value === 'string' ? value : '');
	const open = $derived((choices ?? []).filter((c) => !list.includes(c.id)));
	const lost = $derived(choices ? [] : list.map((w) => ({ w, near: fitting(w, parts ?? [], kinds) })).filter((x) => x.near !== null));
	const put = (a: string[]) => onset(a.length ? a : undefined);
	const WORDS = [['dom:', 'bodies'], ['bnd:', 'sides'], ['edg:', 'edges'], ['pnt:', 'points']] as const;
	const swap = (w: string, by: string[]) => put([...new Set(list.flatMap((x) => (x === w ? by : [x])))]);
</script>

{#if single}
	<select class="one" value={one} data-tip={tip} onchange={(e) => onset(e.currentTarget.value || undefined)}>
		{#if !required || !one}<option value="">{required ? '(choose)' : '(not set)'}</option>{/if}
		{#if one && !choices?.some((c) => c.id === one)}<option value={one}>{one} (not found)</option>{/if}
		{#each choices ?? [] as c (c.id)}<option value={c.id}>{c.label}</option>{/each}
	</select>
{:else}
	<span class="nb">
		<span class="l">
			<TextCommit mono value={list.join(' ')} {tip} {invalid} oncommit={(s) => put(choices ? s.split(/[\s,]+/).filter(Boolean) : wordsOf(s, parts ?? [], kinds))} />
			{#if choices}<select class="more" value="" aria-label="Add a name" disabled={!open.length} data-tip={open.length ? 'Add one of the list' : 'Nothing more to add'} onchange={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ''; if (v) put([...list, v]); }}><option value="">add...</option>{#each open as c (c.id)}<option value={c.id}>{c.label}</option>{/each}</select>{/if}
		</span>
		{#each lost as x (x.w)}
			<span class="near"><span class="crit">{x.w}</span>
				{#if x.near!.length}<span class="dim">is one of</span>{#each x.near!.slice(0, 8) as n (n)}<button type="button" data-tip="Take this one" onclick={() => swap(x.w, [n])}>{n}</button>{/each}{#each WORDS as [k, word] (k)}{@const same = x.near!.filter((n) => n.startsWith(k))}{#if same.length > 1}<button type="button" onclick={() => swap(x.w, same)}>all {same.length} {word}</button>{/if}{/each}{#if x.near!.length > 8}<span class="dim">and {x.near!.length - 8} more</span>{/if}
				{:else}<span class="dim">{parts?.length ? 'names no part of the drawn geometry' : 'cannot be checked: the geometry is not drawn yet'}</span>{/if}
			</span>
		{/each}
	</span>
{/if}

<style>
	.one { flex: 1; min-width: 0; }
	.nb { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
	.l { display: flex; gap: 3px; min-width: 0; }
	.more { flex: none; width: 58px; color: var(--ink-2); }
	.near { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; font-size: 11px; }
	.near button { padding: 0 5px; font: 11px var(--mono); }
</style>
