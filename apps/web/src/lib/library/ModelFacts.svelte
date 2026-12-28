<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// What the catalog says about a model beside its title and physics: study, example type, reference, result, notes. For the
	// hover card and the banner of the examples page.
	import type { Snippet } from 'svelte';
	import { STUDIES } from '../icons/map';
	import { cardRows, shownRow, STATUS_TEXT, statusOf } from './compared';
	import { referenceLines, resultTag, typesText, type CatalogEntry } from './catalog';
	let { entry: e, more }: { entry: CatalogEntry; /** further rows (dt, dd) */ more?: Snippet } = $props();
	const result = $derived(resultTag(e));
	const ref = $derived(referenceLines(e));
	/** graded values outside their limit, with their numbers */
	const rows = $derived(e.measured === undefined ? cardRows(e.id, e.ref.status) : []);
</script>

<dl>
	{#if e.studies?.length}<dt>Study</dt><dd>{e.studies.map((x) => STUDIES[x] ?? x).join(', ')}</dd>{/if}
	{#if e.time}<dt>Time</dt><dd>{e.time}</dd>{/if}
	<dt>Example type</dt><dd>{typesText(e) || 'N/A'}</dd>
	{#if ref.reference.length}<dt>Reference</dt><dd>{#each ref.reference as r (r)}<div>{r}</div>{/each}</dd>{/if}
	<dt>Result</dt><dd><span class="tag {result.kind}">{result.text}</span>{#if e.ref.date && !e.measured}{' '}<span class="dim">{e.ref.date}</span>{/if}<div>{result.tip}</div></dd>
	{@render more?.()}
</dl>
{#each rows as r, i (i)}
	{@const v = shownRow(r)}
	{@const st = STATUS_TEXT[statusOf(r)]}
	<dl class="cmp">
		<dt class="q"><span>{v.label}</span><span class="tag {st.tag}">{st.text}</span></dt>
		<dt>Reference</dt><dt>Computed</dt><dt>Error</dt><dt>Limit</dt>
		<dd>{v.reference} {v.unit}</dd><dd>{v.computed} {v.unit}</dd><dd>{v.error} %</dd><dd>{v.limit}</dd>
	</dl>
{/each}
{#if rows.some((r) => statusOf(r) === 'mesh')}<div class="nt">{STATUS_TEXT.mesh.tip}.</div>{/if}
{#each ref.notes as x (x)}<div class="nt">{x}</div>{/each}

<style>
	.dim { color: var(--ink-3); }
	dl { display: grid; grid-template-columns: 74px 1fr; gap: 2px 7px; margin: 5px 0 0; }
	dl :global(dt) { color: var(--ink-3); }
	dl :global(dd) { margin: 0; min-width: 0; overflow-wrap: anywhere; }
	.cmp { grid-template-columns: 1.3fr 1.3fr 1fr 1fr; padding-top: 5px; border-top: 1px solid var(--line); }
	.q { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; gap: 6px; color: var(--ink); }
	.nt { margin-top: 4px; color: var(--ink-2); }
</style>
