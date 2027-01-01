<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The view that is saved with a picture of the model (geometry, mesh, a 2D or 3D plot): the camera as it is now, the way
	// back to it, and every value of it by hand. What is hidden in the picture is saved there and then (gfx/view-state);
	// here it is listed and can be taken back. Each change is one operation of the model.
	import type { View } from '@amp/spec';
	import type { Field } from '../schema/form';
	import { nested, without } from '../schema/nested';
	import { tidy } from '../gfx/view-ops';
	import Tool from '../ui/Tool.svelte';
	import FieldTree, { type Shared } from './FieldTree.svelte';

	let { at, view, dim, mesh, with: w, no, backNo, onsave, onback, onput }: {
		/** pointer of the view in the model */ at: string; view: View | null; /** of the drawn body */ dim: number; /** picture of the mesh */ mesh: boolean; with: Shared;
		/** why the camera of the picture cannot be saved now ('' = it can) */ no: string; backNo: string; onsave: () => void; onback: () => void; onput: (v: View | null, what: string) => void;
	} = $props();
	const LISTS = [['hide', 'hidden'], ['show', 'shown'], ['highlight', 'marked']] as const;
	const put = (rel: string, v: unknown) => onput(tidy((v === undefined ? without(view ?? {}, rel) : nested((view ?? {}) as Record<string, unknown>, rel, v)) as View), `view: ${rel.slice(1).replaceAll('/', ' ')}`);
	const mine = $derived<Shared>({ ...w, onset: (p, v) => put(p.slice(at.length), v), dimOf: () => dim });
	/** what does nothing in this picture */
	const idle = (k: string) => (dim < 3 && ['from', 'projection', 'grid'].includes(k)) || (k === 'highlightColor' && !view?.highlight?.length) || (k === 'undeformed' && !at.startsWith('/results')) || (k === 'color' && at.startsWith('/results'));
	const fields = $derived(w.walker.fields(w.data, at, view ?? undefined).filter((f) => !LISTS.some(([k]) => k === f.key)));
	const camera = $derived.by((): Field[] => { const c = fields.find((f) => f.key === 'camera'); return c ? w.walker.fieldsOf(c.schema, c.pointer, view?.camera) : []; });
	const rest = $derived(fields.filter((f) => f.key !== 'camera').flatMap((f) => (f.widget.kind === 'object' ? w.walker.fieldsOf(f.schema, f.pointer, f.value).filter((x) => x.key !== 'of' || x.value !== undefined || !!view?.elements?.where).map((x) => ({ ...x, required: false })) : [f])).filter((f) => f.value !== undefined || !idle(f.key)));
	const LABEL: Readonly<Record<string, string>> = { base: 'at first', rest: 'hidden parts', highlightColor: 'mark colour', where: 'keep elements', of: 'cut bodies', color: 'colour', from: 'direction', at: 'aimed at' };
</script>

<div class="acts">
	<button disabled={!!no} data-tip={no ? `not now: ${no}` : 'The picture opens with the camera and zoom it has now'} onclick={onsave}>Save camera</button>
	<button disabled={!!backNo} data-tip={backNo ? `not now: ${backNo}` : 'Move the picture back to the saved camera'} onclick={onback}>Go back to it</button>
	<button disabled={!view} data-tip={view ? 'Camera, hidden parts and the rest; Undo brings them back' : 'nothing is saved'} onclick={() => onput(null, 'remove the saved view')}>Remove all</button>
</div>
{#each camera.filter((f) => f.value !== undefined || !idle(f.key)) as f (f.pointer)}<FieldTree {f} label={LABEL[f.key] ?? f.key} with={mine} />{/each}
{#snippet parts(rel: string, word: string, tip: string, said: string, have: readonly string[], all: readonly string[])}
	{@const bad = w.issueAt(at + rel)}
	{@const free = all.filter((x) => !have.includes(x))}
	<div class="l" class:bad={!!bad} role="group" aria-label={`Parts ${said}`} data-key={rel.split('/').at(-1)} data-pointer={at + rel}>
		<span class="k" data-tip={`${tip}${bad ? `\n${bad}` : ''}`}>{word}?</span>
		<span class="ids">
			{#each have as x (x)}<span class="tag mono"><span data-tip={x}>{x}</span><Tool icon="close" name={`${x}: no longer ${said}`} kind="bare" onclick={() => put(rel, have.length > 1 ? have.filter((y) => y !== x) : undefined)} /></span>{/each}
			<select value="" disabled={!free.length} aria-label={`Add a part that is ${said}`} data-tip={w.parts?.length ? (rel.includes('elements') ? 'bodies of the model' : 'The select tools of the picture do the same by click') : 'the names come with the picture'} onchange={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ''; if (v) put(rel, [...have, v]); }}><option value="">add...</option>{#each free as x (x)}<option value={x}>{x}</option>{/each}</select>
		</span>
	</div>
{/snippet}
{#each LISTS as [k, word] (k)}{@render parts(`/${k}`, word, `Parts that are ${word} in this picture`, word, view?.[k] ?? [], w.parts ?? [])}{/each}
{#each rest as f (f.pointer)}{#if f.key === 'of'}{@render parts('/elements/of', LABEL.of!, 'The condition leaves out elements of these bodies only; without a name here it holds for all', 'cut by the condition', view?.elements?.of ?? [], (w.parts ?? []).filter((x) => x.startsWith('dom:')))}{:else}<FieldTree {f} label={f.key === 'color' && mesh ? 'element colour' : (LABEL[f.key] ?? f.key)} with={mine} />{/if}{/each}

<style>
	.acts { display: flex; flex-wrap: wrap; gap: 3px; margin: 2px 0; }
	.l { display: grid; grid-template-columns: var(--lab, 112px) minmax(0, 1fr); gap: 6px; align-items: start; min-height: 24px; }
	.k { color: var(--ink-2); line-height: 24px; }
	.bad .k { color: var(--crit); }
	.ids { display: flex; flex-wrap: wrap; gap: 3px; min-width: 0; align-items: center; }
	.ids > .tag { display: inline-flex; align-items: center; max-width: 100%; }
	.tag > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	select { min-width: 0; max-width: 130px; color: var(--ink-2); }
</style>
