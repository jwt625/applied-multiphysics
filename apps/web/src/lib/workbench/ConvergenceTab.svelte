<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Convergence tab of the graphics panel (DevLog-092): error against iteration of the shown run, live while it solves, and the time steps of
	// a time study; second view: the values of the study against the element size (MeshTab). One plot per type of loop, one colour per curve, tolerance dashed, a cross where it was not reached.
	import LinePlot, { seriesColor, type Series } from '../results/LinePlot.svelte';
	import InfoPop from '../ui/InfoPop.svelte';
	import { axesOf, COUNT_LABEL, curvesCsv, curveSeries, KIND_TITLE, KINDS, yLabelOf } from '../state/convergence';
	import { hertzOf } from '../gfx/ticks';
	import type { Session } from './session.svelte';
	import MeshTab from './MeshTab.svelte';

	let { s }: { s: Session } = $props();
	const all = $derived(s.convergence);
	let chosen = $state<'iterations' | 'mesh' | null>(null);
	$effect(() => { void s.startSeq; chosen = null; });
	const view = $derived(chosen ?? 'iterations');
	const none = $derived(s.status === 'solving' ? 'No iteration yet.' : s.status === 'error' ? 'No plot: the run ended before its first iteration.' : !s.solution ? 'No plot yet: it is drawn while a study is solved.' : 'No plot: this run kept no record of iterations. A single direct solve has none; what is not drawn stands under "i".');
	const plot = $derived(s.convergencePlot);
	// each plot, curve and legend entry of the run keeps its place while points and curves come in
	const plots = $derived(KINDS.map((kind) => {
		const cs = plot.curves.filter((c) => c.kind === kind), several = new Set(cs.map((c) => c.physics ?? '')).size > 1;
		const missed = { x: [] as number[], y: [] as number[] };
		const series: Series[] = cs.flatMap((c, i) => {
			const d = curveSeries(c, s.physName, several), color = kind === 'modes' ? modeColor(c.name) : seriesColor(i);
			missed.x.push(...d.missed.x); missed.y.push(...d.missed.y);
			return [
				{ name: d.name, x: d.x, y: d.y, color, markers: d.x.length < 60 || !!c.along, line: !c.along || inOrder(d.x), tip: d.tip, info: d.where },
				// the modes of a search share one tolerance
				...(kind === 'modes' && i ? [] : [{ name: 'threshold', x: d.tol.x, y: d.tol.y, color: kind === 'modes' ? 'var(--ink-2)' : color, dash: true, quiet: true, limit: true }])
			];
		});
		// the legend keeps its room for this entry, during the run and after it: nothing moves
		const had = plot.missed.has(kind);
		if (had || kind !== 'time') series.unshift({ unseen: !had, name: kind === 'ramp' ? 'failed' : 'not reached', ...missed, color: 'var(--ink)', line: false, cross: true, tip: kind === 'ramp' ? 'No solution with this step; the next one is half as large' : 'The solve ended here above its threshold' });
		// over a frequency instead of a count: in kHz, MHz, GHz ...
		const along = cs[0]?.along, ext = plot.extents[kind], range = ext && axesOf(ext), [f, unit] = along ? hertzOf(along.unit, Math.max(Math.abs(along.from), Math.abs(along.to))) : [1, ''];
		if (f !== 1) for (const q of series) q.x = Array.from(q.x, (v) => v / f);
		return { kind, series, y: yLabelOf(cs), n: cs.length, x: along ? `${along.name} (${unit})` : COUNT_LABEL[kind], count: !along, range: range && f !== 1 ? { x: [range.x[0] / f, range.x[1] / f] as [number, number], y: range.y } : range };
	}).filter((p) => p.n));
	/** the points of a sweep in one direction; others stay points without a line */
	const inOrder = (x: number[]) => x.every((v, i) => !i || v > x[i - 1]!) || x.every((v, i) => !i || v < x[i - 1]!);
	/** Up to 12 modes in colours of their own: the theme's six, then six between them. */
	const MORE = [28, 268, 158, 232, 62, 318];
	function modeColor(name: string): string {
		const k = Number(name.split(' ')[1]) - 1;
		return !(k >= 0) ? 'var(--ink-3)' : k < 6 ? seriesColor(k) : `hsl(${MORE[(k - 6) % 6]} 60% 62%)`;
	}
	function save() {
		const url = URL.createObjectURL(new Blob([curvesCsv(all, s.physName)], { type: 'text/csv' }));
		const a = Object.assign(document.createElement('a'), { href: url, download: `${s.model.id || 'model'}-convergence.csv` });
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 10_000);
	}
</script>

{#snippet views()}
	<div class="seg" role="group" aria-label="View">
		<button class:on={view === 'iterations'} aria-pressed={view === 'iterations'} onclick={() => (chosen = 'iterations')} data-tip="Error against iteration, and the steps of a time study">Iterations</button>
		<button class:on={view === 'mesh'} aria-pressed={view === 'mesh'} onclick={() => (chosen = 'mesh')} data-tip="Values of the study against the element size">Mesh</button>
	</div>
{/snippet}

{#snippet about()}
	<InfoPop label="About these curves">Iterations are counted through all solves of the run; each solve is a line of its own. The dashed line is its threshold, an arrow at the edge a threshold far outside the values, a cross a solve that did not reach it. A nonlinear solve may also end above it when its next step is bound to fall below. A direct solve does not iterate: a study at several frequencies or angles has one point per solve, the residual after it, with the threshold it may not pass where the solver has one. Other direct solves have no plot. A mode search has a line per mode, the one nearest to the search value first, against the vectors it has tried. Not drawn: the search for the modes of a port in a driven 3D wave run, and the second look for missed modes of a guide with losses.</InfoPop>
{/snippet}

{#snippet failed()}{#if s.status === 'error'}<span class="crit of" data-tip={s.error}>{s.error}</span>{/if}{/snippet}

{#if view === 'mesh'}
	<MeshTab {s} {views} />
{:else if !all.length}
	<div class="bar compact">{@render views()}{@render about()}{@render failed()}</div>
	<div class="m dim">{none}</div>
{:else}
<div class="cv">
	<div class="bar compact">
		{@render views()}
		{@render about()}
		<span class="dim of">{s.convergenceOf}</span>
		{@render failed()}
		<button class="csv" onclick={save} data-tip="All points as a table (CSV)">CSV</button>
	</div>
	<div class="ps">
		{#each plots as p (p.kind)}
			<section aria-label={KIND_TITLE[p.kind]}>
				<LinePlot series={p.series} xLabel={p.x} yLabel={p.y} range={p.range} live={s.status === 'solving'} viewKey={String(s.startSeq)} empty="No iteration yet" logY intX={p.count} yTop toggles={false} legend ariaLabel={`${KIND_TITLE[p.kind]}: ${p.y}`} />
			</section>
		{/each}
	</div>
</div>
{/if}

<style>
	.m { padding: 1px 8px; font-size: 11px; }
	.cv { position: absolute; inset: 0; display: flex; flex-direction: column; }
	.bar { display: flex; gap: 6px; align-items: center; padding: 3px 6px; border-bottom: 1px solid var(--line); flex: none; font-size: 11px; }
	.of { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.csv { margin-left: auto; height: 18px; padding: 0 6px; font-size: 11px; }
	.ps { display: flex; flex: 1; min-height: 0; overflow: auto; }
	section { flex: 1 1 0; min-width: 0; min-height: 120px; border-left: 1px solid var(--line); }
	section:first-child { border-left: 0; }
	.cv { container-type: inline-size; }
	.crit { color: var(--crit); }
	@container (max-width: 640px) {
		.ps { flex-direction: column; }
		section { flex: 1 0 220px; border-left: 0; border-top: 1px solid var(--line); }
		section:first-child { border-top: 0; }
	}
</style>
