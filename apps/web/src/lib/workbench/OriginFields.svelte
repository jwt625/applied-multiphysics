<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Where a value comes from: its kind, and the source. For own material values and for parameters.
	import { ORIGINS, originMissing, type Origin } from '../state/origins';
	import { originWord } from '../state/notes';
	import TextCommit from '../ui/TextCommit.svelte';
	let { o, name, onset }: { o: Origin | null; name: string; onset: (o: { basis?: string; source?: string }) => void } = $props();
	/** the box shows what the model says, also when a choice is refused */
	function choose(el: HTMLSelectElement) { const basis = el.value; el.value = o?.basis ?? ''; onset({ basis }); }
</script>

<select value={o?.basis ?? ''} class:none={!o?.basis} aria-label={`Origin of ${name}`} data-tip={ORIGINS.find((x) => x.id === o?.basis)?.tip ?? 'Where the value comes from'} onchange={(e) => choose(e.currentTarget)}>
	<option value="">origin...</option>
	{#if o?.basis && !ORIGINS.some((x) => x.id === o.basis)}<option value={o.basis}>{originWord(o.basis)}</option>{/if}
	{#each ORIGINS as x (x.id)}<option value={x.id}>{x.label}</option>{/each}
</select>
<TextCommit value={o?.source ?? ''} readonly={!o?.basis} placeholder={o?.basis ? (originMissing(o) ? 'source' : '') : ''} label={`Source of ${name}`} tip={o?.source ? `${o.source}${o.date ? `\nstated ${o.date}` : ''}` : o?.basis ? 'Source: book and page, datasheet, DOI' : 'Choose the origin first'} oncommit={(t) => onset({ source: t })} />

<style>
	select { min-width: 0; }
	.none { color: var(--warn); }
</style>
