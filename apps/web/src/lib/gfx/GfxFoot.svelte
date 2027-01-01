<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Footer of the graphics view (split from Graphics.svelte, DevLog-052): hover probe readout, displayed sweep dataset,
	// mesh line, frame time.
	import { studiesOf, type Session } from '../workbench/session.svelte';
	import { fmt, fmtMs } from './ticks';
	import { unitLabel } from './units';

	let { s, over = '', probe, lu, label, unit, compact, frameMs }: {
		s: Session; /** entity under the cursor, else the selection */ over?: string; probe: { x: number; y: number; v: number | null; dom: string; off?: boolean } | null; lu: { unit: string; f: number }; label: string; unit: string; compact: boolean; frameMs: number;
	} = $props();
	/** the body under the cursor; where bodies lie in each other it can be another one than the one on top, which `over` names */
	const body = $derived((probe?.dom ?? '').replace(/^dom:/, ''));
	/** the study whose results are drawn, in a model with several */
	const study = $derived.by(() => { const all = studiesOf(s.model.data); return s.solution && all.length > 1 ? (all.find((x) => x.id === s.solvedStudy) ?? null) : null; });
</script>

<div class="foot mono">
	{#if over}<span class="over" data-tip="Under the cursor, else what is selected">{over}</span>{/if}
	{#if probe}
		<span data-tip="exact evaluation of the FE field at the cursor (post worker)">x {fmt(probe.x * lu.f)} {unitLabel(lu.unit)}, y {fmt(probe.y * lu.f)} {unitLabel(lu.unit)}</span>
		{#if probe.dom && !s.picture?.overlap.length && body !== over}<span>{body}</span>{/if}
		{#if probe.v !== null}<span>{label} = {fmt(probe.v)} {unitLabel(unit)}</span>{:else if probe.off}<span>{label} is not solved here</span>{/if}
	{/if}
	<span class="sp"></span>
	{#if study}<span class="dst" data-tip={`Results of study ${study.id}`}>{study.label ?? study.id}</span>{/if}
	{#if s.sweep && s.active >= 0}<span class="dst" data-tip={`displayed dataset: point ${s.active + 1} of ${s.sweep.points.length} of parametric sweep ${s.sweep.studyId}`}>{s.activeLabel}</span>{/if}
	{#if s.picture?.auto || s.picture?.left.length}<span class="dst" data-tip={[s.picture.auto && `Drawn with a size of its own: ${s.picture.auto}`, ...s.picture.left.map((l) => `${l.id} is not drawn: ${l.why}`)].filter(Boolean).join('\n')}>{s.picture.sketch ? 'sketches only' : 'picture only'}</span>
	{:else if s.meshInfo}<span data-tip={`mesh hash ${s.meshInfo.hash.slice(0, 16)}; mesher: ${s.meshInfo.source}; parse ${fmtMs(s.meshInfo.ms.parse)}, mesh ${fmtMs(s.meshInfo.ms.mesh)}; min quality ${fmt(s.meshInfo.qmin)}, mean ${fmt(s.meshInfo.qmean)}`}>{s.meshInfo.cells} {s.meshInfo.type}, {s.meshInfo.nodes} nodes</span>{/if}
	{#if !compact}<span data-tip="last frame draw time (CPU side)">{fmtMs(frameMs)}</span>{/if}
</div>

<style>
	.foot { position: absolute; left: 6px; right: 90px; bottom: 4px; display: flex; gap: 12px; font-size: 11px; color: var(--ink-2); pointer-events: none; white-space: nowrap; overflow: hidden; }
	.foot > span:not(.sp) { pointer-events: auto; background: color-mix(in srgb, var(--bg) 75%, transparent); padding: 0 3px; }
	.foot > span.dst { color: var(--ink); }
	.foot > span.over { color: var(--ink); max-width: 60%; overflow: hidden; text-overflow: ellipsis; }
	.sp { flex: 1; }
	@media (max-width: 760px) { .foot { right: 6px; bottom: 54px; } }
</style>
