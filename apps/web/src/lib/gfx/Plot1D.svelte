<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// 1D plot group view (DevLog-027): the group's series (results/plot-data.ts, values from R3's ResultsClient in the
	// post worker) in the ported LinePlot (Canvas 2D, nice ticks, log x / y, hover crosshair). Recomputed when the spec,
	// the solution or the group changes; the latest request wins (a drag of a cut-line end previews through here).
	// Honesty: a stale solution is badged; items that cannot be evaluated list their reason; absolute units on the axes.
	import { studiesOf, type Session } from '../workbench/session.svelte';
	import LinePlot from '../results/LinePlot.svelte';
	import SweepMap from '../results/SweepMap.svelte';
	import PatternPlot from '../results/PatternPlot.svelte';
	import { growsLive, liveRun, plot1dData, plotGroup, type Plot1DData } from '../results/plot-data';
	import { resultsClient, runOf, runStudies } from '../results/api';
	import { fmtMs } from './ticks';
	import SolveStudy from './SolveStudy.svelte';
	import { plotUnsolved, studyOfPlot } from '../state/study-results';
	import { onMount, untrack, type ComponentProps } from 'svelte';
	import type StepPick from './StepPick.svelte';
	import StepSaved from './StepSaved.svelte';
	import { keyIsTaken, lineSteps, itemNames, newName, nextStep, plotAt, saveStep, stepKey, stepsAt, stepValue, stepWord } from './step-list';

	let { s, group, data = null, onms, line = $bindable(null), alone = true, keys = true, onsetting }: { /** lead to a setting of the plot */ onsetting?: (node: string, key: string) => void; s: Session; group: string; /** the list of modes, frequencies or times for the head of the pane; null: nothing here is drawn at one */ line?: ComponentProps<typeof StepPick> | null; /** no picture beside it that "[" and "]" could mean */ alone?: boolean; keys?: boolean; /** spec data to plot (a drag preview passes its own) */ data?: unknown; onms?: (ms: number) => void } = $props();
	const spec = $derived(data ?? s.model.data);
	const saved = $derived(plotGroup(spec, group));
	// ---- the shown step: the plot's own, or one chosen here until another plot is opened or the study is solved again
	const at = $derived(`${group} ${s.solvedSeq}`);
	let asked = $state.raw<{ at: string; step: number } | null>(null);
	/** chosen, not yet drawn; a newer choice takes its place */
	let wanted = $state.raw<{ at: string; step: number } | null>(null);
	const st = $derived(s.solution?.steps);
	const can = $derived(saved && s.solution && !s.live && s.mesh?.hash === s.solution.meshHash ? lineSteps(spec, saved, s.solution, runStudies(spec, s.solvedStudy)) : null);
	const shown = $derived(asked?.at === at && can?.have.includes(asked.step) ? asked.step : null);
	const g = $derived(saved && shown !== null ? plotAt(saved, shown, st) : saved);
	const own = $derived(can?.named.length === 1 ? can.named[0]! : null);
	const word = $derived(stepWord(st));
	const now = $derived(wanted?.at === at ? wanted.step : (shown ?? own));
	const pick = (step: number) => (wanted = { at, step });
	const back = () => { wanted = null; asked = null; };
	$effect(() => { const w = wanted; if (w && !busy) untrack(() => { wanted = null; asked = w.at === at && w.step !== own ? w : null; }); });
	$effect(() => { line = can && st ? { word, have: can.have, now, value: (i) => stepValue(st, i), named: can.named, ...(own === null ? { back: `${can.named.length} saved in the plot` } : {}), onpick: pick, onback: back } : null; });
	function save() {
		const k = shown;
		if (k !== null && can) void s.model.edit((d) => saveStep(d, group, k, st, can.ids), `save ${word.toLowerCase()} ${k + 1} in ${group}`).then(back);
	}
	let box = $state<HTMLDivElement>();
	onMount(() => {
		// before the picture hears it (Graphics.svelte)
		const key = (e: KeyboardEvent) => {
			const by = stepKey(e);
			if (!by || !keys || keyIsTaken(e.target) || !(alone || box?.parentElement?.parentElement?.contains(e.target as Node))) return;
			const k = can && can.have.length > 1 ? nextStep(can.have, now ?? can.named.at(-1) ?? -1, by) : null;
			e.preventDefault();
			if (k !== null) pick(k);
		};
		addEventListener('keydown', key, true);
		return () => { removeEventListener('keydown', key, true); line = null; };
	});
	let out = $state.raw<Plot1DData | null>(null);
	let err = $state('');
	let busy = $state(false);
	/** the curve shown belongs to a run that goes on: its axes follow the steps */
	let growing = $state(false);
	let logX = $state(false);
	let logY = $state(false);
	let tok = 0;
	$effect(() => {
		const gg = g, sp = spec, sol = s.solution, mesh = s.mesh;
		const sweep = s.sweep, live = s.live, params = s.activeParams;
		void s.activeParams;
		if (!gg || gg.type !== 'plot1d') { out = null; err = gg ? `${gg.id} is a ${gg.type} group` : `no plot group ${group}`; return; }
		if (gg.enabled === false) { out = null; err = `${gg.id} is disabled (enabled: false): not computed`; return; }
		if (live && params && growsLive(sp, group, live, params)) {
			// over the frequencies that are solved so far; items that need fields come with the solution
			const t = ++tok, rc = resultsClient(s.post), run = liveRun(sp, live, params, `live:${live.spec}:${live.seq}:${group}`), st = live.solution.steps!;
			busy = true;
			plot1dData(rc, sp, gg, run).then((d) => { if (t === tok) { out = { ...d, errors: [], notes: [`${live.done} of ${live.of} ${st.kind === 'freq' ? 'frequencies' : st.name ? `${st.name}s` : 'steps'}`] }; err = ''; growing = true; } }, () => {}).finally(() => { rc.release(run.key); if (t === tok) busy = false; });
			return;
		}
		if (sol && mesh && sol.meshHash !== mesh.hash) { out = null; err = 'results out of date: the geometry or mesh changed since the last solve (Compute)'; return; }
		if (!sol || !mesh) { out = null; err = 'not computed: Compute runs the registered physics module'; return; }
		const t = ++tok, t0 = performance.now();
		busy = true;
		void (async () => {
			try {
				const run = await runOf(s);
				if (!run) { if (t === tok) { out = null; err = 'no solution on the current mesh'; } return; }
				const d = await plot1dData(resultsClient(s.post), sp, gg, run, sweep);
				if (t !== tok) return;
				out = d; err = ''; growing = false;
				onms?.(performance.now() - t0);
			} catch (e) {
				if (t === tok) { out = null; err = e instanceof Error ? e.message : String(e); }
			} finally { if (t === tok) busy = false; }
		})();
	});
	/** a study that the group reads and that is not solved */
	const needs = $derived(s.solution ? (out?.errors.length ? (plotUnsolved(spec, group, s.solvedStudy)[0] ?? null) : null) : saved && s.status !== 'solving' && !s.sweep?.done && studiesOf(spec).length > 1 ? studyOfPlot(spec, group) : null);
	const stale = $derived(!growing && !!s.solution && s.staleSolution);
	const note = $derived(out ? [...out.notes, ...(growing ? [] : [`${fmtMs(out.ms)}`])].join('; ') : '');
</script>

<div class="p1" class:stale bind:this={box}>
	{#if shown !== null && can && st}<div class="moved"><StepSaved {word} now={shown} named={can.named} name={saved?.label || group} rename={newName(spec, group, shown, st, can.ids)} items={itemNames(spec, group, shown, st, can.ids)} onback={back} onsave={save}
		onsetting={can.named.length > 1 ? () => onsetting?.(stepsAt(spec, group, can.ids), 'steps') : undefined} /></div>{/if}
	{#if out?.map}
		<div class="mp"><SweepMap map={out.map.map} name={out.map.name} tip={out.map.tip} bind:log={logY} /></div>
	{:else if out?.pattern}
		<div class="mp"><PatternPlot table={out.pattern.table} name={out.pattern.name} unit={out.pattern.unit} tip={out.pattern.tip} /></div>
	{:else if out && out.series.length}
		<div class="mp"><LinePlot series={out.series} xLabel={out.xLabel} yLabel={out.yLabel} bind:logX bind:logY viewKey={`${s.startSeq} ${s.model.id} ${group}`} live={growing || s.status === 'solving'} ariaLabel={`1D plot group ${group}`} {note} /></div>
	{:else}
		<div class="msg dim">{#if needs && !s.solution}<SolveStudy {s} study={needs} />{:else}{err || (busy ? 'evaluating...' : out?.errors.length ? '' : 'no enabled items: add a Line Graph, Point Graph, Global or Table Graph (+ on the group)')}{/if}</div>
	{/if}
	{#if out?.errors.length}
		<div class="errs">{#each out.errors as e}<div class="na" data-tip={e.message}>{e.id}: {e.message}</div>{/each}</div>
		{#if needs}<div class="need"><SolveStudy {s} study={needs} text={false} /></div>{/if}
	{/if}
	{#if stale}<div class="badge"><span class="tag warn" data-tip="This result was computed for an earlier version of the model; recompute for the current one">stale: earlier version of the model</span></div>
	{:else if s.solutionCoarse}<div class="badge"><span class="tag" data-tip="Coarse preview while dragging (mesh sizes x2); the full-resolution run follows on release">coarse preview</span></div>{/if}
</div>

<style>
	.p1 { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--bg); padding: 2px 4px 4px; }
	.p1.stale :global(canvas) { filter: saturate(0.2) brightness(0.65); }
	.moved { flex: none; padding: 2px 0; }
	.mp { position: relative; flex: 1; min-height: 0; }
	.msg { margin: auto; font-size: 11px; max-width: 80%; text-align: center; }
	.errs { flex: none; font-size: 11px; max-height: 60px; overflow: auto; }
	.need { flex: none; margin: 3px 0; }
	.errs div { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.badge { position: absolute; right: 6px; top: 26px; display: flex; background: var(--bg); }
</style>
