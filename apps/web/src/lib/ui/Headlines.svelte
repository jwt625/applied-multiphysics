<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The model's headline numbers (its max / min / point evaluation items, from the evaluation tables of the post worker;
	// post/headline.ts) on the displayed dataset, in the spec's unit. Stale or coarse values are marked; values that depend
	// on eval-case inputs say so. Only items of the solved study are listed (DevLog-051); one dim line names the others
	// and the study each needs (state/study-results.ts).
	import type { Session } from '../workbench/session.svelte';
	import { headlines, type Headline } from '../post/headline';
	import { fmt } from '../gfx/ticks';
	import { unitLabel } from '../gfx/units';
	import { headlineSplit } from '../state/study-results';

	let { s }: { s: Session } = $props();
	let list = $state.raw<Headline[]>([]);
	let hTok = 0;
	$effect(() => {
		// the displayed dataset (a sweep point has its own params and label); the full spec so the item's root study is honoured
		const sol = s.solution, mesh = s.mesh, params = s.activeParams, data = s.model.data, label = s.activeLabel, study = s.solvedStudy;
		const results = (data as { results?: unknown } | null)?.results;
		if (!sol || !mesh || !params || sol.meshHash !== mesh.hash) { list = []; return; }
		// latest request wins (requests resolve out of order in the worker, audit 8)
		const my = ++hTok;
		void headlines(results, sol, mesh, params, s.post, { spec: data, label, study }).then((h) => { if (my === hTok && s.solution === sol) list = h; }).catch(() => { if (my === hTok && s.solution === sol) list = []; });
	});
	const split = $derived(headlineSplit(s.model.data, s.solvedStudy));
	const shown = $derived(list.filter((h) => split.show.has(h.id)));
	const otherTip = $derived(split.other.map((o) => `${o.id}: needs study ${o.study}`).join('\n'));
	const otherStudies = $derived([...new Set(split.other.map((o) => o.study))]);
	const mark = $derived(s.staleSolution ? 'stale' : s.solutionCoarse ? 'coarse' : '');
	const caseNote = $derived(s.caseFilled.length && s.caseInfo ? `uses values from the reference case: ${s.caseFilled.join(', ')}` : '');
</script>

{#if list.length}
	<div class="hl" class:dim={!!mark}>
		{#each shown as h}
			<div class="row" data-tip={`${h.tip}${mark ? `\n${mark}: computed for ${mark === 'stale' ? 'an earlier version of the model' : 'a coarse preview mesh'}` : ''}${caseNote ? `\n${caseNote}` : ''}`}>
				<span class="k">{h.label}</span>
				{#if h.value === null}<span class="na">{h.note ?? 'not evaluated'}</span>
				{:else}<span class="v mono">{fmt(h.value, 4)}</span><span class="u mono">{unitLabel(h.unit)}</span>{/if}
				{#if mark}<span class="tag warn">{mark}</span>{/if}
				{#if caseNote}<span class="tag" data-tip={caseNote}>reference inputs</span>{/if}
			</div>
		{/each}
		{#if split.other.length}<div class="oth" data-tip={`Headline items of other studies (select the study and Compute):\n${otherTip}`}>{split.other.length} more for {otherStudies.join(', ')}</div>{/if}
	</div>
{/if}

<style>
	/* a row under the drawing: it never covers the axes, however the view is moved */
	.hl { flex: none; max-height: 30%; overflow: auto; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 16px; padding: 3px 8px; background: var(--surface); border-top: 1px solid var(--line); }
	.row { display: flex; align-items: baseline; gap: 6px; }
	.k { color: var(--ink-2); font-size: 11px; }
	.v { font-size: 14px; color: var(--ink); }
	.u { font-size: 11px; color: var(--ink-2); }
	.dim .v { color: var(--ink-3); }
	.na { font-size: 11px; color: var(--ink-3); }
	.oth { font-size: 10px; color: var(--ink-3); }
</style>
