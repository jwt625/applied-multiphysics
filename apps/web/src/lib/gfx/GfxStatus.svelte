<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Status of the graphics view (split from Graphics.svelte, DevLog-052): badges (invalid model, stale, coarse,
	// disabled or 1D plot group) and the centre message when no result is drawn (computing, re-solving, unavailable with
	// its reasons, failed run, base model of a sweep, out of date, not computed, field without a display).
	import type { FieldData } from '@amp/spec/types';
	import type { Session } from '../workbench/session.svelte';
	import { fmtMs } from './ticks';
	import { isLarge, isOver } from '../engine/picture-says';
	import SolveStudy from './SolveStudy.svelte';
	import { studyOfPlot } from '../state/study-results';
	import { studiesOf } from '../workbench/session.svelte';

	let { s, mode, hasSol, field, drawable, invalid, stale, coarse, running, longRun, now, meshChanged, grp, showGroupBadges, top = 36, needs = null, onmissing, blank = false, onshape, hidden = null, onall, shared = [] }: {
		s: Session; mode: 'geometry' | 'mesh' | 'results'; hasSol: boolean; field: FieldData | null; drawable: boolean; invalid: string[]; stale: boolean; coarse: boolean;
		running: boolean; longRun: boolean; now: number; meshChanged: boolean; grp: { id: string; type: string; enabled?: boolean } | null; showGroupBadges: boolean;
		/** study the shown plot group reads when it is not the solved one */
		needs?: string | null;
		/** opens the list of what the study still needs */
		onmissing?: () => void;
		/** parts left out of the picture */
		hidden?: { n: number; word: string; all: boolean } | null; onall?: () => void;
		/** pairs of bodies that lie in each other */
		shared?: ReadonlyArray<{ a: string; b: string }>;
		/** the model has no shape */
		blank?: boolean; onshape?: () => void;
		/** px from the top (below the wrapping toolbar) */
		top?: number;
	} = $props();
	/** nothing is drawn because another study than the computed one is asked for: that one is offered */
	const wants = $derived.by(() => { const st = grp && grp.type !== 'plot1d' && studiesOf(s.model.data).length > 1 ? studyOfPlot(s.model.data, grp.id) : null; return st !== null && !(s.sweep?.studyId === st) ? st : null; });
	/** points of a finished sweep that were not computed because of their size */
	const big = $derived(s.sweep && s.status === 'solved' ? s.sweep.points.filter((p) => p.status === 'unavailable' && (isLarge([p.message]) || isOver([p.message]))) : []);
	const bigTip = $derived(big.map((p) => `${p.label}: ${p.message}`).join('\n'));
</script>

<!-- a question to the visitor: "What is new" keeps away from it (news/NewsHost.svelte) -->
{#snippet anyway(tip = s.reasons[0])}
	<button data-asks data-tip={`${tip}. It can take minutes and fill the memory; a larger mesh size is quicker`} onclick={() => { s.engine.allowLarge(); s.requestCompute(); }}>Compute anyway</button>
{/snippet}

<div class="badges" style:top="{top}px">
	{#if showGroupBadges && grp && (grp.type === 'plot2d' || grp.type === 'plot3d') && grp.enabled === false}<div class="badge"><span class="tag" data-tip="enabled: false: the group is not computed (Enable in the tree)">{grp.id}: disabled</span></div>{/if}
	{#if showGroupBadges && grp && grp.type === 'plot1d'}<div class="badge"><span class="tag" data-tip="1D plot groups are drawn in the 1D pane">{grp.id}: {grp.type} not drawn here</span></div>{/if}
	{#if shared.length}<div class="badge"><span class="tag warn" data-tip={`${shared.map((o) => `${o.b} lies in ${o.a}`).join('\n')}\nThe marked part belongs to both. Take one out of the other, join them or divide them before Compute.`}>{shared.length === 1 ? `${shared[0]!.b} and ${shared[0]!.a} overlap` : `${shared.length} overlaps`}</span></div>{/if}
	{#if big.length && !stale}<div class="badge"><span class="tag warn" data-tip={bigTip}>{big.length} of {s.sweep!.points.length} points not computed</span>{#if big.some((p) => isLarge([p.message]))}{@render anyway(`${bigTip}\nAll points run again`)}{/if}</div>{/if}
	{#if hidden && (mode !== 'results' || hidden.all)}<div class="badge"><button class="hid" data-tip="Show all parts of this picture (A)" onclick={onall}>{hidden.n.toLocaleString('en-US')} {hidden.word} hidden, show all</button></div>{/if}
	{#if stale}<div class="badge"><span class="tag warn" data-tip="This result was computed for an earlier version of the model; recompute for the current one">stale: earlier version of the model</span></div>
	{:else if coarse}<div class="badge"><span class="tag" data-tip="Coarse preview while dragging (mesh sizes x2); the full-resolution run follows on release">coarse preview</span></div>{/if}
</div>

{#if mode === 'results' && invalid.length}
	<div class="unav">
		<div>Not finished</div>
		{#if onmissing}<button onclick={onmissing}>What is missing</button>{:else}{#each invalid.slice(0, 4) as r}<div class="dim">{r}</div>{/each}{/if}
	</div>
{:else if mode !== 'results' && s.status === 'unavailable' && (isLarge(s.reasons) || isOver(s.reasons))}
	<div class="unav"><div class="na">Not computed</div><div class="dim">{s.reasons[0]}</div>{#if isLarge(s.reasons)}{@render anyway()}{/if}</div>
{:else if mode !== 'results' && blank}
	<div class="unav bare"><div class="dim">No shape yet</div>{#if onshape}<button onclick={onshape}>Add a shape</button>{/if}</div>
{:else if mode === 'results' && !hasSol}
	<div class="unav">
		{#if running}
			<div>computing{longRun ? ` ${fmtMs(now - s.runStart)}` : ''}...</div>
		{:else if s.pointLoading >= 0}
			<div data-tip="Sweep points beyond the displayed one and the most recently used are not held in memory (mesh and solution); their scalars are kept and the field is re-solved on selection">re-solving {s.activeLabel}...</div>
		{:else if s.status === 'unavailable'}
			<div class="na">Results unavailable</div>
			{#if onmissing}<button onclick={onmissing}>What is missing</button>{:else}{#each s.reasons as r}<div class="dim">{r}</div>{/each}{/if}
			{#if isLarge(s.reasons)}{@render anyway()}{/if}
			{#if s.caseInfo && !s.useCase && s.reasons.some((r) => /N\/A|no value/.test(r))}
				<button onclick={() => { s.useCase = true; s.requestCompute(); }} data-tip={`Fill missing values from the reference case, with their sources:\n${s.caseInfo.materials}`}>Fill missing values</button>
			{/if}
		{:else if s.status === 'error'}
			<div class="crit">Run failed</div>
			{#each s.error.split('\n').filter(Boolean).slice(0, 4) as r}<div>{r}</div>{/each}
		{:else if wants}
			<SolveStudy {s} study={wants} />
		{:else if s.sweep && s.active < 0 && s.sweep.done}
			<div class="na">Base model (spec values)</div><div class="dim">not a dataset of parametric sweep {s.sweep.studyId}: pick a dataset, or Compute to run the sweep again</div>
		{:else if meshChanged}
			<div class="na">Results out of date</div><div class="dim">the geometry or mesh changed since the last solve: Compute</div>
		{:else}
			<div class="dim">not computed yet</div>
		{/if}
	</div>
{:else if mode === 'results' && hasSol && needs}
	<div class="unav"><SolveStudy {s} study={needs} /></div>
{:else if mode === 'results' && hasSol && field && !drawable}
	<div class="unav"><div class="na">Field {field.name} ({field.space}): no display yet</div><div class="dim">the viewer draws nodal (H1) and per-cell (DG0) fields; {field.space} needs an H1 projection from @amp/physics or Nedelec evaluation in @amp/post</div></div>
{/if}

<style>
	.badges { position: absolute; right: 90px; display: flex; flex-direction: column; align-items: flex-end; gap: 3px; z-index: 1; pointer-events: none; }
	.badge { display: flex; background: var(--bg); pointer-events: auto; }
	.badge button { height: 20px; padding: 0 6px; font-size: 11px; }
	.hid { height: 20px; padding: 0 6px; font-size: 11px; pointer-events: auto; }
	.unav { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); background: color-mix(in srgb, var(--bg) 88%, transparent); border: 1px solid var(--border); padding: 8px 12px; max-width: 70%; font-size: 11px; display: flex; flex-direction: column; gap: 3px; align-items: flex-start; }
	.unav .na { font-size: 12px; }
	.unav.bare { border: 0; align-items: center; }
	.unav .crit { font-size: 12px; }
	@media (max-width: 760px) { .badges { right: 6px; } }
</style>
