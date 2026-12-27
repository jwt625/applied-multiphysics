<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A plot of a study that is not the solved one: says so and solves that study.
	import { studiesOf, type Session } from '../workbench/session.svelte';
	import { notSolvedText } from '../state/study-results';

	let { s, study, text = true }: { s: Session; study: string; /** false: the button only, where the message stands already */ text?: boolean } = $props();
	const label = $derived(studiesOf(s.model.data).find((x) => x.id === study)?.label);
	const busy = $derived(s.status === 'solving');
</script>

{#if text}<div class="na" data-tip={label}>{notSolvedText(study)}</div>{/if}
<button disabled={busy} onclick={() => { s.study = study; s.requestCompute(); }} data-tip={`Chooses study '${study}' and computes it; the results shown now are replaced`}>{busy ? 'computing...' : 'Solve this study'}</button>
