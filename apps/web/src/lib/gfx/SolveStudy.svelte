<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A plot or table whose study has no results: says so and computes that study.
	import { studiesOf, type Session } from '../workbench/session.svelte';

	let { s, study, text = true }: { s: Session; study: string; /** false: the button only, where the message stands already */ text?: boolean } = $props();
	const label = $derived(studiesOf(s.model.data).find((x) => x.id === study)?.label);
	const busy = $derived(s.status === 'solving');
</script>

{#if text}<div class="na" data-tip={`study ${study}`}>{label ?? `Study ${study}`}: no results yet</div>{/if}
<button disabled={busy} onclick={() => { s.study = study; s.requestCompute(); }} data-tip={`Compute study ${study}`}>{busy ? 'computing...' : text ? 'Compute this study' : `Compute ${label ?? study}`}</button>
