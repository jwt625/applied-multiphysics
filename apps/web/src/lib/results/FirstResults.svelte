<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The offer after the first solve of a study without plots: a row under the picture, as the headline numbers, so it
	// covers nothing. The same entry stands in the menus of Plots and Evaluations.
	import Tool from '../ui/Tool.svelte';
	import { TOOLS } from '../state/tool-entries';
	let { onkeep, onclose }: { onkeep: () => Promise<void>; onclose: () => void } = $props();
	let busy = $state(false);
	async function keep() { busy = true; try { await onkeep(); } finally { busy = false; } }
</script>

<div class="first">
	<span class="dim">No plots yet</span>
	<Tool icon="save-plot" name={TOOLS['plot-and-table'].label} word={TOOLS['plot-and-table'].label} tip={TOOLS['plot-and-table'].tip} no={busy ? 'reading the values' : ''} onclick={() => void keep()} />
	<span class="gap"></span>
	<Tool icon="close" name="Not now" tip="it stays in the menu of Plots" onclick={onclose} />
</div>

<style>
	.first { flex: none; display: flex; align-items: center; gap: 8px; padding: 3px 8px; background: var(--surface); border-top: 1px solid var(--line); font-size: 11px; }
	.dim { color: var(--ink-3); }
	.gap { flex: 1; }
</style>
