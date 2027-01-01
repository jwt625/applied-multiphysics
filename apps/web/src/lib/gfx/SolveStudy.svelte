<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A plot or table whose study has no results, or whose fields were let go: says so and computes that study.
	import { studiesOf, type Session } from '../workbench/session.svelte';
	import { LET_GO } from '../state/kept-runs.ts';

	let { s, study, text = true }: { s: Session; study: string; /** false: the button only, where the message stands already */ text?: boolean } = $props();
	const label = $derived(studiesOf(s.model.data).find((x) => x.id === study)?.label);
	/** it has results, but what is asked for is not in memory, or not on the present geometry */
	const why = $derived(s.fieldsLetGo(study) ? LET_GO : s.resultsFor(study)?.why ? 'results out of date' : 'no results yet');
	const busy = $derived(s.status === 'solving');
	/** its results are there, but another study is solved now */
	const waits = $derived(busy && why === 'no results yet' && !!s.resultsFor(study));
</script>

{#if text}<div class="na" data-tip={`study ${study}`}>{label ?? `Study ${study}`}: {waits ? 'shown again when the run has ended' : why}</div>{/if}
{#if !waits}<button disabled={busy} data-study={study} onclick={() => { s.study = study; s.requestCompute(); }} data-tip={`Compute study ${study}`}>{busy ? 'computing...' : text ? 'Compute this study' : `Compute ${label ?? study}`}</button>{/if}
