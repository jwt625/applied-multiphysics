<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Sources, assumptions and open points of a model (DevLog-099): one row per entry, a click opens its fields. The last
	// row makes a new entry and is written once it is complete, as with parameters. Every change is one operation of the
	// tree (state/note-ops.ts). A source names the value it belongs to, and a click leads there; its origin is edited with
	// the fields that parameters and material values have.
	import { resolveDotted } from '@amp/spec';
	import type { TreeOp } from '../state/edit-ops';
	import { arr, isObj, str } from '../state/edit-base';
	import { noteFields, sourcePointer, sourcesOf, type NoteBlock } from '../state/note-ops';
	import { leadTo, linkPieces, NEEDS, originWord, placeName, placeOf, placesOf, type Place } from '../state/notes';
	import { originMissing, type Origin } from '../state/origins';
	import Icon from '../icons/Icon.svelte';
	import InfoPop from '../ui/InfoPop.svelte';
	import TextCommit from '../ui/TextCommit.svelte';
	import Tool from '../ui/Tool.svelte';
	import LongText from './LongText.svelte';
	import OriginFields from './OriginFields.svelte';
	import PlaceSelect from './PlaceSelect.svelte';

	let { data, block, open = $bindable(), issueAt, onop, onlead }: {
		data: unknown; block: NoteBlock; /** pointer of the entry whose fields show */ open: string; issueAt: (pointer: string) => string;
		onop?: (op: TreeOp, what: string) => Promise<boolean>; onlead?: (to: { pointer: string; key?: string }) => void;
	} = $props();

	interface Row { at: string; key: string; v: Record<string, unknown>; place: Place | null; text: string; more: string[] }
	const rows = $derived.by((): Row[] => {
		if (block === 'provenance') return Object.entries(sourcesOf(data)).map(([key, x]) => { const v = noteFields(block, x), said = [v.source, v.locator, v.note].map(str).filter(Boolean); return { at: sourcePointer(key), key, v, place: placeOf(data, key), text: said.join('; '), more: said }; });
		return arr(isObj(data) ? data[block] : null).map((x, i) => { const v = noteFields(block, x), text = str(v.text) || str(v.what); return { at: `/${block}/${i}`, key: String(i + 1), v, place: null, text, more: [text, str(v.source), str(v.note)].filter(Boolean) }; });
	});
	/** sources stand under the part of the model they belong to */
	const groups = $derived.by(() => { if (block !== 'provenance') return [{ name: '', rows }]; const m = new Map<string, Row[]>(); for (const r of rows) m.set(r.place!.group, [...(m.get(r.place!.group) ?? []), r]); return [...m].map(([name, rows]) => ({ name, rows })); });
	const linksOf = (t: string) => [...new Set(linkPieces(t).flatMap((p) => p.href ?? []))];
	const places = () => placesOf(data);
	/** values that have no source yet */
	const free = () => { const at = (p: string) => resolveDotted(data, p)?.join('/'), has = new Set(Object.keys(sourcesOf(data)).map(at)); return places().filter((p) => !has.has(at(p.path))); };
	const go = (path: string) => { const to = leadTo(data, path); if (to) onlead?.(to); };

	const run = async (op: TreeOp, what: string) => (await onop?.(op, what)) ?? false;
	const set = (r: Row, settings: Record<string, unknown>) => run({ op: 'set', pointer: r.at, settings }, 'not changed');
	let deleting = false;
	/** a second quick click does not take the next entry too */
	async function remove(r: Row) { if (deleting) return; deleting = true; if (await run({ op: 'delete', pointer: r.at }, 'not deleted')) open = ''; deleting = false; }
	async function move(r: Row, by: -1 | 1) { if (await run({ op: 'move', pointer: r.at, by }, 'not moved')) open = `/${block}/${Number(r.key) - 1 + by}`; }
	async function belong(r: Row, path: string) { if (await run({ op: 'rename', pointer: r.at, id: path }, 'not changed')) open = sourcePointer(path); }

	// ---- the last row
	let fresh = $state(''), copied = $state('');
	let newRow = $state<HTMLDivElement>();
	async function add(settings: Record<string, unknown>): Promise<boolean> {
		const type = block === 'provenance' ? 'source' : block === 'assumptions' ? 'assumption' : 'open-point', n = rows.length, path = fresh;
		if (!(await run({ op: 'add', parent: `/${block}`, type, ...(path ? { id: path } : {}), settings }, 'not added'))) return false;
		fresh = '';
		open = path ? sourcePointer(path) : `/${block}/${n}`;
		return true;
	}
	async function copy(r: Row) {
		if (block === 'provenance') { copied = r.key; fresh = ''; newRow?.scrollIntoView({ block: 'nearest' }); newRow?.querySelector('select')?.focus({ preventScroll: true }); return; }
		if (await run({ op: 'duplicate', pointer: r.at }, 'not copied')) open = `/${block}/${Number(r.key)}`;
	}
	async function chosen(path: string) {
		if (!copied) { fresh = path; return; }
		const from = copied;
		copied = '';
		if (path && (await run({ op: 'duplicate', pointer: sourcePointer(from), id: path }, 'not copied'))) open = sourcePointer(path);
	}
</script>

{#snippet linked(t: string)}{#each linkPieces(t) as p, i (i)}{#if p.href}<a href={p.href} target="_blank" rel="noopener noreferrer">{p.text}</a>{:else}{p.text}{/if}{/each}{/snippet}
{#snippet to(path: string)}{@const p = placeOf(data, path)}<Tool icon="next" name="Show in the model" tip={placeName(p)} kind="bare" no={p.ok ? '' : 'it names nothing in the model'} onclick={() => go(path)} />{/snippet}

<div class="nf">
	{#if !rows.length}<div class="none dim">No {block === 'provenance' ? 'sources' : block === 'assumptions' ? 'assumptions' : 'open points'} yet</div>{/if}
	{#each groups as g (g.name)}
		{#if g.name}<div class="gn">{g.name}</div>{/if}
		{#each g.rows as r (r.at)}
			{@const isOpen = open === r.at}{@const bad = issueAt(r.at)}{@const lacks = block === 'provenance' ? originMissing(r.v as Origin) : ''}
			<div class="n" class:isopen={isOpen} data-pointer={r.at} role="group" aria-label={r.place ? `Source of ${r.place.text}` : `${block === 'missing' ? 'Open point' : 'Assumption'} ${r.key}`}>
				<div class="h">
					<button class="m" class:list={!r.place} aria-expanded={isOpen} onclick={() => (open = isOpen ? '' : r.at)}>
						<svg class:turned={isOpen} viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1.5 7 5 3 8.5" /></svg>
						{#if r.place}<span class="nm mono" class:bad={!!bad}>{r.place.text}</span><span class="tag">{originWord(r.v.basis) || 'N/A'}</span>{/if}
						<span class="tx" class:bad={!r.place && !!bad}>{r.text}{#if lacks}<span class="lacks">{r.text ? '; ' : ''}{lacks}</span>{/if}</span>
					</button>
					{#each linksOf(r.more.join(' ')) as href (href)}<a class="ln" {href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${href}`} data-tip={`${href}\nopens in a new tab`}><Icon name="link" /></a>{/each}
					<InfoPop label={r.place ? `All about the source of ${r.place.text}` : `Full text of ${r.key}`}>
						{#if r.place}<div><b>{placeName(r.place)}</b>: {originWord(r.v.basis) || 'N/A'}</div>{/if}
						{#each r.more as t, i (i)}<div>{@render linked(t)}</div>{/each}
						{#each arr(r.v.paths).concat(r.v.path ?? []) as p, i (i)}<div class="dim">{placeName(placeOf(data, str(p)))}</div>{/each}
						{#if r.v.date}<div class="dim">stated {str(r.v.date)}</div>{/if}
						{#if bad}<div class="crit">{bad}</div>{/if}
					</InfoPop>
				</div>
				{#if isOpen}
					<div class="b">
						{#if block === 'provenance'}
							<span>Value</span><span class="w"><PlaceSelect now={r.place} places={free} label="Value the source belongs to" empty="" tip="The value or part of the model that this source belongs to; another choice moves the source there" onset={(p) => void belong(r, p)} />{@render to(r.key)}</span>
							<span>Origin</span><span class="og"><OriginFields o={r.v as Origin} name={r.place!.text} onset={(x) => void set(r, x)} /></span>
							{#if str(r.v.source).length > 40 || linksOf(str(r.v.source)).length}<span></span><span class="full">{@render linked(str(r.v.source))}</span>{/if}
							<span data-tip="Page, table, figure or equation of the source">Page</span><LongText value={str(r.v.locator)} label="Place in the source" oncommit={(t) => set(r, { locator: t })} />
							<span>Note</span><LongText value={str(r.v.note)} label="Note" oncommit={(t) => set(r, { note: t })} />
							<span>Stated</span><span class="w"><TextCommit mono value={str(r.v.date)} placeholder="YYYY-MM-DD" label="Date on which the origin was stated" tip="Date on which the origin was stated" oncommit={(t) => void set(r, { date: t.trim() })} /><span class="k2">Checked</span><TextCommit mono value={str(r.v.verified_on)} placeholder="YYYY-MM-DD" label="Date on which the value was compared with its source" tip="Date on which the value was compared with its source" oncommit={(t) => void set(r, { verified_on: t.trim() })} /></span>
							{#if r.v.status}<span>Status</span><TextCommit value={str(r.v.status)} label="Status" tip="reported, derived, public, template or user; empty takes it away" oncommit={(t) => void set(r, { status: t.trim() })} />{/if}
						{:else if block === 'assumptions'}
							<span>Text</span><LongText value={str(r.v.text)} label="Text of the assumption" oncommit={(t) => set(r, { text: t })} />
							{#if r.v.id}<span>Name</span><TextCommit mono value={str(r.v.id)} label="Name of the assumption" oncommit={(t) => void set(r, { id: t.trim() })} />{/if}
							<span>About</span><span class="ps">
								{#each arr(r.v.paths).map(str) as p, i (i)}{@const at = placeOf(data, p)}<span class="w"><button class="pl" class:bad={!at.ok} disabled={!at.ok} data-tip={at.ok ? 'Show in the model' : 'It names nothing in the model'} onclick={() => go(p)}>{placeName(at)}</button><Tool icon="close" name={`Not about ${placeName(at)}`} kind="bare" onclick={() => void set(r, { paths: arr(r.v.paths).filter((_, j) => j !== i) })} /></span>{/each}
								<PlaceSelect places={() => places().filter((p) => !arr(r.v.paths).includes(p.path))} label="Add a place of the model" empty="add a place..." tip="A place of the model that the assumption is about" onset={(p) => void set(r, { paths: [...arr(r.v.paths), p] })} />
							</span>
						{:else}
							<span>Text</span><LongText value={str(r.v.what)} label="Text of the open point" oncommit={(t) => set(r, { what: t })} />
							<span>About</span><span class="w"><PlaceSelect now={r.v.path ? placeOf(data, str(r.v.path)) : null} {places} label="Place of the model" empty="no place" clear="no place" tip="The value or part of the model that is open" onset={(p) => void set(r, { path: p })} />{#if r.v.path}{@render to(str(r.v.path))}{/if}</span>
							<span>Needed for</span><span class="nd">{#each NEEDS as x (x.id)}{@const L = arr(r.v.needed_for)}{@const on = L.includes(x.id)}<button class:on aria-pressed={on} onclick={() => void set(r, { needed_for: on ? L.filter((y) => y !== x.id) : [...L, x.id] })}>{x.label}</button>{/each}</span>
							<span>Source</span><LongText value={str(r.v.source)} label="Source" oncommit={(t) => set(r, { source: t })} />
							<span>Note</span><LongText value={str(r.v.note)} label="Note" oncommit={(t) => set(r, { note: t })} />
						{/if}
						<span></span><span class="w act">
							<Tool icon="duplicate" name="Duplicate" tip={block === 'provenance' ? 'the same source for another value; choose it below' : ''} kind="bare" onclick={() => void copy(r)} />
							{#if block !== 'provenance'}<Tool icon="up" name="Move up" kind="bare" no={r.key === '1' ? 'already first' : ''} onclick={() => void move(r, -1)} /><Tool icon="down" name="Move down" kind="bare" no={Number(r.key) === rows.length ? 'already last' : ''} onclick={() => void move(r, 1)} />{/if}
							<Tool icon="delete" name="Delete" kind="bare" onclick={() => void remove(r)} />
						</span>
					</div>
				{/if}
			</div>
		{/each}
	{/each}
	<div class="newnote" bind:this={newRow} role="group" aria-label={block === 'provenance' ? 'New source' : block === 'assumptions' ? 'New assumption' : 'New open point'}>
		{#if block === 'provenance'}
			{#if copied}<div class="w dim"><span class="full">Copy the source of {placeOf(data, copied).text} to</span><Tool icon="close" name="No copy" kind="bare" onclick={() => (copied = '')} /></div>{/if}
			<PlaceSelect now={fresh ? placeOf(data, fresh) : null} places={free} label="Value of a new source" empty={copied ? 'choose the value...' : 'new source for...'} clear="none" tip="The value or part of the model that the source belongs to" onset={(p) => void chosen(p)} />
			{#if fresh}<span class="og"><OriginFields o={null} name={placeOf(data, fresh).text} onset={(x) => void add(x)} /></span>{/if}
		{:else}
			<LongText value="" label={block === 'assumptions' ? 'Text of a new assumption' : 'Text of a new open point'} placeholder={block === 'assumptions' ? 'new assumption' : 'new open point'} oncommit={(t) => add(block === 'assumptions' ? { text: t } : { what: t })} />
		{/if}
	</div>
</div>

<style>
	.nf { display: flex; flex-direction: column; gap: 1px; }
	.none { font-size: 11px; }
	.gn { margin-top: 4px; color: var(--ink-3); font-size: 11px; }
	.h { display: flex; align-items: flex-start; gap: 4px; padding: 2px 2px 2px 0; }
	.h:hover { background: var(--hover); }
	.isopen > .h { background: var(--sel); }
	.m { flex: 1; min-width: 0; display: flex; align-items: center; gap: 5px; min-height: 18px; padding: 0; border: 0; background: transparent; color: var(--ink); text-align: left; white-space: nowrap; }
	.m:hover:not(:disabled) { background: transparent; }
	svg { flex: none; width: 10px; height: 10px; margin: 0 1px; fill: none; stroke: var(--ink-3); stroke-width: 1.5; }
	svg.turned { transform: rotate(90deg); }
	.nm { flex: 0 1 auto; max-width: 45%; overflow: hidden; text-overflow: ellipsis; }
	.tx { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--ink-2); font-size: 11px; }
	.list { align-items: flex-start; height: auto; padding: 1px 0; }
	.list svg { margin-top: 3px; }
	.list .tx { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; white-space: normal; overflow-wrap: anywhere; line-height: 1.35; }
	.lacks { color: var(--warn); }
	.bad { color: var(--crit); }
	.ln { flex: none; display: inline-flex; align-items: center; height: 16px; }
	.ln :global(svg) { width: 12px; height: 12px; }
	.b { display: grid; grid-template-columns: 62px minmax(0, 1fr); gap: 3px 6px; align-items: start; padding: 4px 2px 8px 12px; color: var(--ink-2); }
	.b > span:nth-child(odd) { padding-top: 3px; font-size: 11px; }
	.b > :global(input) { width: 100%; }
	.w { display: flex; align-items: center; gap: 4px; min-width: 0; }
	.k2 { font-size: 11px; }
	.og { display: grid; grid-template-columns: 112px minmax(0, 1fr); gap: 3px; min-width: 0; }
	/* long names of sources get the whole width */
	.b .og { grid-template-columns: minmax(0, 1fr); }
	.full { flex: 1; min-width: 0; font-size: 11px; line-height: 1.35; overflow-wrap: anywhere; user-select: text; }
	.ps { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
	.pl { min-width: 0; padding: 0 5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
	.nd { display: flex; flex-wrap: wrap; gap: 3px; }
	.nd button { padding: 0 6px; font-size: 11px; }
	.newnote { display: flex; flex-direction: column; gap: 3px; margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--line); }
</style>
