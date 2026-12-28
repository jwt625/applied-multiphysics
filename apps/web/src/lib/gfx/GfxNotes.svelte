<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Note chips of the graphics view (split from Graphics.svelte, DevLog-052): plot-group items not evaluated or not
	// drawn, group info, solver notes of the solution; the details are in the tooltips. Bottom right, above the footer:
	// the headline box of the workbench sits bottom left (DevLog-040 s.5).
	let { one = '', missing = '', missingTip = 'Choose one of its steps in the list of the toolbar, or another field', errs = [], notes = [], info = [], infoLabel = 'info', solver = [], lacking = [] }: { /** the step drawn of a plot that names several */ one?: string; /** why nothing is drawn, shown in full */ missing?: string; /** what to do about it */ missingTip?: string; errs?: string[]; notes?: string[]; info?: string[]; infoLabel?: string; solver?: string[]; /** why the list of modes is not proved complete */ lacking?: string[] } = $props();
</script>

{#if one || missing || errs.length || notes.length || info.length || solver.length}
	<div class="gnotes">
		{#if one}<span data-tip="The plot names several steps and a map draws one; name another under steps in the settings of this plot">{one}</span>{/if}
		{#if missing}<span class="crit" data-tip={missingTip}>{missing}</span>{/if}
		{#if lacking.length}<span class="crit" data-tip={lacking.join('\n')}>a mode may be missing</span>{/if}
		{#if errs.length}<span class="crit" data-tip={errs.join('\n')}>{errs.length} not evaluated</span>{/if}
		{#if notes.length}<span class="na" data-tip={notes.join('\n')}>{notes.length} not drawn</span>{/if}
		{#if info.length}<span data-tip={info.join('\n')}>{infoLabel}</span>{/if}
		{#if solver.length}<span data-tip={solver.join('\n')}>{solver.length} solver note{solver.length > 1 ? 's' : ''}</span>{/if}
	</div>
{/if}

<style>
	.gnotes { position: absolute; right: 90px; bottom: 22px; display: flex; gap: 3px; font-size: 11px; pointer-events: auto; }
	.gnotes > span { background: color-mix(in srgb, var(--bg) 85%, transparent); border: 1px solid var(--border); padding: 0 5px; white-space: nowrap; color: var(--ink-2); }
	.gnotes > span.crit { border-color: var(--crit); color: var(--crit); }
	@media (max-width: 760px) { .gnotes { bottom: 74px; right: 6px; } }
</style>
