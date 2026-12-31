<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// What the catalog says about a model beside its title and physics: study, example type, reference, accuracy, notes. For the
	// hover card and the banner of the examples page.
	import type { Snippet } from 'svelte';
	import { STUDIES } from '../icons/map';
	import LevelTags from './LevelTags.svelte';
	import { errorText } from './grades';
	import { comparedOf } from './compared';
	import { levelText, NOT_PUBLISHED, pointsText, solverLevelsOf } from './solver-levels';
	import { gradeNotes, referenceLines, resultTag, typesText, type CatalogEntry } from './catalog';
	let { entry: e, more }: { entry: CatalogEntry; /** further rows (dt, dd) */ more?: Snippet } = $props();
	const result = $derived(resultTag(e));
	const ref = $derived(referenceLines(e));
	/** the values furthest off, with their numbers */
	const rows = $derived(e.grades?.worst ?? []);
	/** compared with another solver, levels only */
	const solver = $derived(solverLevelsOf(e.id));
	const about = $derived(gradeNotes(e));
	const date = $derived(e.measured?.date ?? comparedOf(e.id)?.date ?? e.ref.date);
</script>

<dl>
	{#if e.studies?.length}<dt>Study</dt><dd>{e.studies.map((x) => STUDIES[x] ?? x).join(', ')}</dd>{/if}
	{#if e.time}<dt>Time</dt><dd>{e.time}</dd>{/if}
	<dt>Example type</dt><dd>{typesText(e) || 'N/A'}</dd>
	{#if ref.reference.length}<dt>Reference</dt><dd>{#each ref.reference as r (r)}<div>{r}</div>{/each}</dd>{/if}
	<dt>Accuracy</dt><dd><span class="tags"><LevelTags {result} />{#if date && e.grades}<span class="dim">{date}</span>{/if}</span>{#if !e.grades}<div>{result.tip}</div>{/if}</dd>
	{@render more?.()}
</dl>
{#if rows.length}
	<div class="cmp">
		{#each rows as r, i (i)}
			<div class="q"><span>{r.label}</span><span class="tag {r.level}">{errorText(r)}</span></div>
			<div class="v">{r.simulated} {r.unit} <span class="dim">{r.kind}</span> {r.reference} {r.unit}{#if r.note}<span class="dim">; {r.note}</span>{/if}</div>
		{/each}
	</div>
{/if}
{#if solver?.metrics.length}
	<div class="cmp">
		<div class="dim">{NOT_PUBLISHED}, {solver.date}</div>
		{#each solver.metrics as m (m.name)}
			{@const more = [m.info ? 'For information' : '', pointsText(m), m.cause ?? ''].filter(Boolean)}
			<div class="q"><span class:dim={m.info}>{m.name}</span><span class="tag {m.level}">{levelText(m.level)}</span></div>
			{#if more.length}<div class="v">{more.join('. ')}</div>{/if}
		{/each}
		{#if solver.setup}<div class="nt">{solver.setup}.</div>{/if}
	</div>
{/if}
{#each about as x (x)}<div class="nt">{x}.</div>{/each}
{#each ref.notes as x (x)}<div class="nt">{x}</div>{/each}

<style>
	.dim { color: var(--ink-3); }
	dl { display: grid; grid-template-columns: 74px 1fr; gap: 2px 7px; margin: 5px 0 0; }
	dl :global(dt) { color: var(--ink-3); }
	dl :global(dd) { margin: 0; min-width: 0; overflow-wrap: anywhere; }
	.tags { display: inline-flex; flex-wrap: wrap; gap: 3px; align-items: center; }
	.cmp { margin-top: 5px; padding-top: 4px; border-top: 1px solid var(--line); }
	.q { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; margin-top: 2px; }
	.v { color: var(--ink-2); padding-left: 8px; }
	.nt { margin-top: 4px; color: var(--ink-2); }
</style>
