<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A selection of bodies, faces, edges or points: one tag per name with a cross, a button that fills it from the
	// picture, a list of what can be taken at once, and a box for typed names (with or without their kind).
	import { ENTITY_ID } from '@amp/spec';
	import TextCommit from './TextCommit.svelte';
	import Tool from './Tool.svelte';
	import type { Picking } from '../workbench/picking.svelte';
	import { sameAs } from '../state/pick';
	import { fitting, partsCalled, sharedNames, splitNames } from './names';

	let { pointer, value, kinds, parts = [], picking, data, label, tip, invalid = false, required = false, onpick, onset }: {
		pointer: string; value: unknown; kinds: readonly string[]; /** names of the drawn geometry */ parts?: readonly string[];
		picking: Picking; data: unknown; /** name of the entry */ label: string; tip: string; invalid?: boolean; required?: boolean;
		/** start or end picking in the picture */ onpick: (on: boolean) => void; onset: (ids: string[]) => void;
	} = $props();
	const on = $derived(picking.at?.pointer === pointer);
	const list = $derived([...new Set(on ? picking.stored : Array.isArray(value) ? value.map(String) : [])]);
	const near = $derived(new Map(list.map((w) => [w, fitting(w, parts, kinds)])));
	const lost = $derived(list.filter((w) => near.get(w) !== null));
	const drawn = $derived(parts.some((p) => kinds.includes(p.slice(0, p.indexOf(':')))));
	const MANY = 14, MOST = 400;
	let all = $state(false);
	const shown = $derived(all || list.length <= MANY + 2 ? list : list.slice(0, MANY));
	const what = $derived(kinds.includes('dom') ? 'bodies' : picking.flat ? 'outer edges' : 'outside faces');
	const every = $derived(picking.every(pointer, kinds, false)), rest = $derived(picking.every(pointer, kinds, true));
	const named = $derived(picking.choices(kinds, list).map((g) => ({ ...g, more: g.of.length - MOST, of: g.of.slice(0, MOST) })));
	/** shapes of the model, drawn or not */
	const shapes = $derived(new Set(((data as { geometry?: { features?: Array<{ id?: unknown }> } } | null)?.geometry?.features ?? []).map((f) => String(f?.id))));
	const undrawn = (w: string) => { const b = w.replace(/^\w+:/, ''), f = shapes.has(b) ? b : b.split('.')[0]!; return shapes.has(f) && !parts.some((p) => p === `dom:${f}`) ? f : null; };
	const copies = $derived(picking.copies(list));
	const same = $derived(sameAs(data, pointer, kinds));
	const say = (w: string) => { const e = near.get(w); return `${w}${/#\d/.test(w) ? '\none piece of a face or body that others cut; its number can change when the number of pieces does' : ''}${e === null ? '' : undrawn(w) ? `\n${undrawn(w)} is not drawn yet` : drawn ? '\nnames no part of the drawn geometry' : '\ncannot be checked: the geometry is not drawn yet'}`; };
	/** typed words that are no name the model can hold: not stored, the parts they could mean are offered */
	const words = $derived(picking.typed.get(pointer) ?? []);
	const half = $derived(words.length ? words.map((w) => { const own = partsCalled(w, parts, kinds, (x) => picking.name(x)); return { w, n: own.length > 1 ? own : (fitting(w, parts, kinds) ?? []) }; }) : []);
	/** typed or chosen names that were in the list already */
	let had = $state.raw<{ at: string; of: string[]; list: string }>({ at: '', of: [], list: '' });
	const twice = $derived(had.at === pointer && had.list === list.join() ? had.of : []);
	/** on a copied entry the first choice replaces what it brought along */
	function add(ids: string[]) {
		const now = on && picking.at?.fresh ? [] : list, r = picking.join(now, ids);
		had = { at: pointer, of: r.had, list: r.ids.join() };
		if (r.ids.join() !== now.join() || now !== list) onset(r.ids);
	}
	const take = (w: string, ids: string[]) => { picking.leave(pointer, words.filter((x) => x !== w)); if (ids.length) add(ids); };
	/** a wall and a line can have one name: both then say which they are */
	const shared = $derived(sharedNames(parts, kinds));
	const kindOf = (id: string) => (shared.has(id.replace(/^\w+:/, '')) ? picking.word(1, id.slice(0, 3) as 'dom') : '');
	/** the name of a shape that is not drawn yet is kept as it will be: `rod`, `rod.left` */
	const ahead = (w: string) => { if (/^\w+:/.test(w) || !undrawn(w)) return w; const k = shapes.has(w) ? 'dom' : kinds.find((x) => x !== 'dom'); return k && kinds.includes(k) ? `${k}:${w}` : w; };
	/** typed names are added; on a copied entry they replace what it brought along */
	function type(s: string) {
		const a = splitNames(s, / /.test(s.trim()) ? parts.filter((p) => kinds.includes(p.slice(0, 3))).map((p) => picking.name(p)) : []).map((w) => { const p = /^(dom|bnd|edg|pnt):/.test(w) ? [] : partsCalled(w, parts, kinds, (x) => picking.name(x)); return p.length === 1 ? p[0]! : p.length ? w : ahead(w); });
		picking.leave(pointer, a.filter((w) => !ENTITY_ID.test(w)));
		const b = a.filter((w) => ENTITY_ID.test(w));
		if (b.length) add(b);
	}
	/** a piece and the face it comes from can read the same: one button for both */
	const offer = (n: readonly string[]) => [...new Map(n.map((x) => [`${kindOf(x)} ${picking.name(x)}`, x])).values()];
	/** names whose whole list is shown */
	let whole = $state.raw<readonly string[]>([]);
	const FEW = 8;
	const oneKind = (n: readonly string[]) => n.length > 1 && n.every((x) => x.slice(0, 3) === n[0]!.slice(0, 3));
	function more(e: Event) {
		const el = e.currentTarget as HTMLSelectElement, v = el.value;
		el.value = '';
		if (v === 'list') { if (!on) onpick(true); picking.listed = true; return; }
		if (v.startsWith('=')) add([v.slice(1)]); else if (v === 'all') onset(every); else if (v === 'rest') onset([...new Set([...(on && picking.at?.fresh ? [] : list), ...rest])]); else if (v === 'none') onset([]); else if (v.startsWith('c')) onset(copies[Number(v.slice(1))]!.ids); else if (v) onset(same[Number(v)]!.ids);
	}
</script>

<span class="sf" class:on>
	<span class="tags" class:old={on && picking.at?.fresh}>
		{#each shown as w (w)}
			<span class="part" role="group" aria-label={picking.name(w)} class:lost={near.get(w) !== null && drawn && !undrawn(w)} class:over={picking.over === w} data-tip={say(w)} onpointerenter={() => (picking.tag = w)} onpointerleave={() => (picking.tag = null)}><span class="nm">{picking.name(w)}</span>{#if kindOf(w)}<span class="kd">{kindOf(w)}</span>{/if}<button type="button" aria-label={`Remove ${picking.name(w)}`} onclick={() => { picking.tag = null; onset(list.filter((x) => x !== w)); }}>&times;</button></span>
		{/each}
		{#if shown.length < list.length}<button type="button" class="n" onclick={() => (all = true)}>{list.length - shown.length} more</button>{/if}
		<span class="box"><TextCommit mono value="" placeholder={list.length ? '' : on ? 'click in the picture' : 'nothing selected'} tip={`${tip}\nor type names, with spaces between them`} {invalid} stay oncommit={type} /></span>
	</span>
	<Tool icon="pick" name={on ? 'End picking' : 'Pick in the picture'} tip={on ? '' : 'a click takes or drops a part'} key={on ? 'Esc' : ''} no={picking.sketch ? 'the picture shows only sketches, no body yet' : drawn ? '' : parts.length ? 'the drawn geometry has no such part' : 'nothing is drawn yet'} {on} onclick={() => onpick(!on)} />
	<select class="more" value="" aria-label="Select several" data-tip="Take several at once" disabled={!(drawn && !picking.sketch) && !every.length && !same.length && !list.length && !named.length} onchange={more}>
		<option value="">more</option>
		{#if drawn && !picking.sketch}<option value="list">List with a filter</option>{/if}
		{#if every.length}<option value="all">All {what} ({every.length})</option>{/if}
		{#if rest.length && rest.length < every.length}<option value="rest">Rest, in no other entry ({rest.length})</option>{/if}
		{#each copies as x, i (x.label)}<option value={`c${i}`}>All copies of {x.label}</option>{/each}
		{#each same as x, i (x.label)}<option value={i}>Same as {x.label} ({x.ids.length})</option>{/each}
		{#if list.length}<option value="none">None</option>{/if}
		{#each named as g (g.word)}<optgroup label={g.word}>{#each g.of as x (x.id)}<option value={`=${x.id}`}>{x.label}</option>{/each}{#if g.more > 0}<option disabled>{g.more} more: type the name</option>{/if}</optgroup>{/each}
	</select>
</span>
{#snippet names(w: string, n: readonly string[], one: (x: string) => void, every: () => void)}
	{@const of = offer(n)}{@const open = whole.includes(w)}
	<span class="dim">is one of</span><span class="of" class:open>{#each open ? of : of.slice(0, FEW) as x (x)}<button type="button" data-tip={x} onclick={() => one(x)}>{picking.name(x)}{#if kindOf(x)}{` (${kindOf(x)})`}{/if}</button>{/each}</span>
	{#if !open && of.length > FEW}<button type="button" onclick={() => (whole = [...whole, w])}>show all {of.length}</button>{:else if oneKind(n)}<button type="button" data-tip={n.length > of.length ? `${n.length} parts with ${of.length} names` : undefined} onclick={every}>take all {of.length}</button>{/if}
{/snippet}
{#each lost as w (w)}{@const n = near.get(w)!}
	{#if drawn}<span class="near"><span class="crit">{w}</span>
		{#if n.length}{@render names(w, n, (x) => onset([...new Set(list.map((y) => (y === w ? x : y)))]), () => onset([...new Set(list.flatMap((y) => (y === w ? n : [y])))]))}
		{:else}<span class="dim">{undrawn(w) ? 'is not drawn yet' : 'names no part of the drawn geometry'}</span>{/if}</span>{/if}
{/each}
{#each half as { w, n } (w)}
	<span class="near"><span class="crit">{w}</span>
		{#if n.length}{@render names(w, n, (x) => take(w, [x]), () => take(w, [...n]))}
		{:else}<span class="dim">{drawn ? 'names no part of the drawn geometry' : 'is no full name, such as dom:block or bnd:block.zmax'}</span>{/if}<button type="button" data-tip="Forget what was typed" onclick={() => take(w, [])}>drop it</button></span>
{/each}
{#if twice.length}<span class="near dim">{twice.map((x) => picking.name(x)).join(', ')} {twice.length > 1 ? 'are' : 'is'} in the list already</span>{/if}

<style>
	.sf { min-width: 0; display: flex; align-items: flex-start; gap: 3px; }
	.tags { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; gap: 2px; padding: 1px; border: 1px solid var(--border); background: var(--field, var(--bg)); }
	.sf.on .tags { border-color: var(--accent); }
	.part { display: inline-flex; align-items: center; max-width: 100%; min-height: 18px; padding-left: 5px; font: 11px var(--mono); background: var(--surface-2, var(--hover)); overflow: hidden; }
	.nm { min-width: 0; overflow-wrap: anywhere; }
	.kd { padding-left: 4px; color: var(--ink-3); font-size: 10px; }
	.part button { flex: none; }
	.part.over { background: var(--sel); }
	.part.lost { color: var(--crit); }
	.old .part { opacity: 0.5; }
	.part button { height: 18px; min-width: 16px; padding: 0 3px; border: 0; background: none; color: var(--ink-3); }
	.part button:hover { color: var(--ink); }
	.n { height: 18px; padding: 0 5px; font-size: 11px; }
	.box { flex: 1 1 60px; min-width: 40px; display: flex; }
	.box :global(input) { border: 0; background: none; height: 18px; width: 100%; }
	.more { flex: none; width: 54px; padding: 0 2px; color: var(--ink-2); }
	.near { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; font-size: 11px; }
	.of { display: contents; }
	.of.open { display: flex; flex-wrap: wrap; gap: 3px; flex-basis: 100%; max-height: 180px; overflow: auto; }
	.near button { height: auto; min-height: 18px; padding: 1px 5px; font: 11px var(--mono); text-align: left; }
	@media (pointer: coarse) { .part, .part button, .n { height: 24px; } .part button { min-width: 24px; } }
</style>
