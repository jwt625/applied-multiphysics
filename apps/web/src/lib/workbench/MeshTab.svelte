<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Mesh convergence of the shown run (DevLog-092 s.8): the levels with their cost, started by the visitor; the chosen
	// value and its error against element size or unknowns; order and extrapolated value, or why there is none.
	import type { Snippet } from 'svelte';
	import LinePlot, { seriesColor, type Series } from '../results/LinePlot.svelte';
	import InfoPop from '../ui/InfoPop.svelte';
	import { units } from '@amp/spec';
	import { caseConvergence } from '../post/accuracy';
	import { choices, costOf, planLevels, referenceFor, resultOf, sizeText, STUDY_SIZES, studyCsv, timeLeft, tooLarge, valuesOf, type LevelValue } from '../post/mesh-study';
	import { MIN_TOTAL_MS, leftText } from '../state/remaining';
	import { fmt, fmtMs } from '../gfx/ticks';
	import { unitLabel } from '../gfx/units';
	import type { Session } from './session.svelte';

	let { s, views }: { s: Session; views: Snippet } = $props();
	const m = $derived(s.meshStudy);
	const first = $derived(s.meshStart);
	const running = $derived(m?.status === 'running');
	/** the solved levels, or the shown run alone */
	const levels = $derived(m && (running || s.meshStudyShown) ? m.levels : first ? [first.level] : (m?.levels ?? []));
	const own = $derived(!!m && levels === m.levels);
	const dim = $derived(own ? m!.dim : (first?.dim ?? 2));
	const at = $derived(levels.at(-1)?.h ?? 1);
	const hs = $derived(running ? m!.hs : STUDY_SIZES.slice(0, Math.max(3, at <= 0.25 ? 4 : 3)));
	const plan = $derived(planLevels(levels, hs, dim));
	/** 1/8 only when asked for */
	const can = $derived(!running && !!first && plan.fit.length > 0);

	let now = $state(performance.now());
	$effect(() => { if (!running) return; const t = setInterval(() => (now = performance.now()), 1000); return () => clearInterval(t); });
	const span = ([a, b]: [number, number]): string => (b < MIN_TOTAL_MS ? '' : leftText((a + b) / 2000, b > 1.2 * a ? (b - a) / (a + b) : 0));
	const left = $derived(running && m!.next ? span(timeLeft(levels, m!.hs.filter((h) => !tooLarge(costOf(levels, h, dim))), Math.max(0, now - m!.nextAt), dim)) : '');
	const need = $derived(can ? span(timeLeft(levels, plan.fit.map((f) => f.h), 0, dim)).replace(/ left$/, '') : '');

	const list = $derived(own ? choices(levels) : []);
	let pick = $state('');
	const c = $derived(list.find((x) => x.key === pick) ?? list.find((x) => x.v.value) ?? list[0] ?? null);
	const kindOf = (key: string): string => (key.startsWith('mode:') ? 'Modes' : key.startsWith('eval:') ? 'Evaluations' : 'Values of the solver');
	const groups = $derived([...new Set(list.map((x) => kindOf(x.key)))]);
	const nameOf = (v: LevelValue): string => `${v.label ?? v.name}${unitLabel(v.unit) ? ` (${unitLabel(v.unit)})` : ''}`;
	const got = $derived(c ? valuesOf(levels, c.key) : null);
	const res = $derived(c && m ? resultOf(m, c.key) : null);
	const u = $derived(unitLabel(got?.unit));
	const withUnit = (v: number, n: number): string => `${fmt(v, n)}${u ? ` ${u}` : ''}`;
	/** digits that the estimated error leaves meaningful, two more than certain */
	const digits = $derived(res?.error && res.extrapolated ? Math.min(12, Math.max(4, Math.ceil(Math.log10(Math.abs(res.extrapolated / res.error))) + 2)) : 8);

	const toSI = (v: number, unit: string) => { try { const p = units.parseUnit(unit); return { v: v * p.factor + p.offset, dim: p.dim.join() }; } catch { return null; } };
	/** reference of the paired case, while the model is as it came */
	const ref = $derived.by(() => {
		const f = got?.values.at(-1);
		if (!c || f === null || f === undefined || !s.caseInfo || s.sweep || !s.same(s.model.ops[0]?.before ?? s.model.specHash, s.model.specHash)) return null;
		return referenceFor(caseConvergence(s.caseInfo.id, s.caseInfo.data, '').refs, c.key, c.v.name, f, got!.unit, toSI);
	});

	let byDof = $state(false);
	const xs = $derived(levels.map((l) => (byDof ? l.dof : l.h)));
	const xLabel = $derived(byDof ? 'unknowns' : 'element size / that of the model');
	const xTicks = $derived(byDof ? undefined : levels.map((l) => ({ x: l.h, label: short(l.h) })));
	const flat = (y: number): Pick<Series, 'x' | 'y'> => ({ x: [xs[0]!, xs.at(-1)!], y: [y, y] });
	const label = $derived(c ? (c.v.label ?? c.v.name) : '');
	const valueSeries = $derived.by((): Series[] => (!got ? [] : [
		{ name: label, x: xs, y: got.values.map((v) => v ?? NaN), color: seriesColor(0), markers: true, tip: c!.v.tip, info: (i) => (got.values[i] === null ? '' : withUnit(got.values[i]!, 10)) },
		...(res?.extrapolated != null ? [{ name: 'extrapolated', ...flat(res.extrapolated), color: seriesColor(0), dash: true, tip: withUnit(res.extrapolated, digits) }] : []),
		...(ref !== null ? [{ name: 'reference', ...flat(ref), color: seriesColor(1), dash: true, tip: `${withUnit(ref, 8)}\nReference value of the comparison case of this model; the two can differ in details` }] : [])
	]));
	const errSeries = $derived.by((): Series[] => (!got || res?.extrapolated == null ? [] : [{ name: 'difference from the extrapolated value', x: xs, y: got.values.map((v) => Math.abs(v! - res.extrapolated!)), color: seriesColor(0), markers: true }]));

	const short = (h: number): string => sizeText(h).replace('element size ', '');
	const mem = (b: number): string => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
	const count = (n: number): string => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : String(Number(n.toPrecision(2))));
	function save() {
		const url = URL.createObjectURL(new Blob([studyCsv(m!)], { type: 'text/csv' }));
		const a = Object.assign(document.createElement('a'), { href: url, download: `${s.model.id || 'model'}-mesh-convergence.csv` });
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 10_000);
	}
</script>

<div class="mt">
	<div class="bar compact">
		{@render views()}
		{#if list.length}
			<select value={c?.key} onchange={(e) => (pick = e.currentTarget.value)} aria-label="Value" data-tip={c?.v.tip}>
				{#each groups as g (g)}<optgroup label={g}>{#each list.filter((x) => kindOf(x.key) === g) as x (x.key)}<option value={x.key}>{nameOf(x.v)}</option>{/each}</optgroup>{/each}
			</select>
			<div class="seg" role="group" aria-label="Horizontal axis">
				<button class:on={!byDof} aria-pressed={!byDof} onclick={() => (byDof = false)}>Element size</button>
				<button class:on={byDof} aria-pressed={byDof} onclick={() => (byDof = true)}>Unknowns</button>
			</div>
		{/if}
		{#if running}
			<button onclick={() => s.endMeshStudy()}>Stop</button>
		{:else if can}
			<button class="go" onclick={() => s.startMeshStudy(plan.fit.at(-1)!.h)} data-tip="Solves the shown run again on finer meshes. The shown result stays">{levels.length > 1 ? `Add ${short(plan.fit.at(-1)!.h)}` : 'Solve finer meshes'}</button>
		{/if}
		{#if left || need}<span class="dim">{left || need}</span>{/if}
		<InfoPop label="About mesh convergence">The study is solved again with every element split, to 1/2 and 1/4 of its size. When the value settles at a steady rate, that rate (the order) gives the value of an endlessly fine mesh and the error that is left. An order takes three meshes; with only three, nothing confirms it: add a fourth. Memory and time are estimates from the meshes solved so far.</InfoPop>
		{#if own && levels.length > 1}<button class="csv" onclick={save} data-tip="All values on all meshes as a table (CSV)">CSV</button>{/if}
	</div>
	{#if !levels.length}
		<div class="m dim">{s.status === 'solving' ? 'The run is not finished yet.' : 'Compute first.'}</div>
	{:else}
		<div class="ps">
			<section class="side">
				<div>
				{#if own && m!.label}<div class="dim">{m!.label}</div>{/if}
				{#if own && !running && !s.meshStudyShown}<div class="dim">These meshes belong to an earlier run.</div>{/if}
				<table>
					<thead><tr><th data-tip="Relative to the mesh of the model">Size</th><th>Unknowns</th><th data-tip="Solver and results; estimated">Memory</th><th>Time</th>{#if c}<th>{label}{u ? ` (${u})` : ''}</th>{/if}</tr></thead>
					<tbody>
						{#each levels as l, i (l.h)}
							<tr><td>{short(l.h)}</td><td>{l.dof}</td><td>{mem(costOf([l], l.h, dim).bytes)}</td><td>{fmtMs(l.ms)}</td>{#if c}<td data-tip={got?.values[i] == null ? (levels[i]!.values[c.key]?.why ?? '') : undefined}>{got?.values[i] == null ? 'N/A' : fmt(got.values[i]!, 8)}</td>{/if}</tr>
						{/each}
						{#each plan.fit as f (f.h)}
							<tr class="dim"><td>{short(f.h)}</td><td>~{count(f.cost.dof)}</td><td>~{mem(f.cost.bytes)}</td><td>{running && m!.next === f.h ? 'solving' : ''}</td>{#if c}<td></td>{/if}</tr>
						{/each}
					</tbody>
				</table>
				</div>
				<div class="r">
				{#if own && m!.reason}<div class="w">{m!.reason[0]!.toUpperCase()}{m!.reason.slice(1)}.</div>{/if}
				{#if own && res && !running && levels.length > 1}
					{#if res.order !== null}
						<dl>
							<dt>Order</dt><dd>{res.order.toFixed(2)} <span class="dim">from {levels.length === 3 ? 'three' : 'the last three'} meshes</span></dd>
							<dt>Extrapolated</dt><dd>{withUnit(res.extrapolated!, digits)}</dd>
							<dt data-tip="Of the finest mesh: difference from the extrapolated value times 1.25 (grid convergence index)">Estimated error</dt><dd>{withUnit(res.error!, 2)}</dd>
							{#if ref !== null}<dt data-tip="Of the comparison case of this model; the two can differ in details">Reference</dt><dd>{withUnit(ref, 8)}</dd>{/if}
						</dl>
						{#if res.note}<div>{res.note}</div>{/if}
					{:else}
						<div>No order: {res.why}.</div>
						{#if ref !== null}<dl><dt data-tip="Of the comparison case of this model; the two can differ in details">Reference</dt><dd>{withUnit(ref, 8)}</dd></dl>{/if}
					{/if}
				{/if}
				{#if plan.out}<div class="w">Left out: {short(plan.outH!)} {plan.out}.</div>{/if}
				</div>
			</section>
			{#if own && levels.length > 1}
				<section class="p" aria-label="Value"><LinePlot series={valueSeries} {xLabel} {xTicks} yLabel={u ? `${label} (${u})` : label} logX yTop toggles={false} legend ariaLabel={`${label} against ${xLabel}`} /></section>
				{#if errSeries.length}<section class="p" aria-label="Error"><LinePlot series={errSeries} {xLabel} {xTicks} yLabel={u ? `error (${u})` : 'error'} logX logY yTop toggles={false} legend ariaLabel={`Error of ${label} against ${xLabel}`} /></section>{/if}
			{/if}
		</div>
	{/if}
</div>

<style>
	.m { padding: 1px 8px; font-size: 11px; }
	.mt { position: absolute; inset: 0; display: flex; flex-direction: column; font-size: 11px; }
	.bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 3px 6px; border-bottom: 1px solid var(--line); flex: none; }
	.bar select { max-width: 220px; }
	.csv { margin-left: auto; height: 18px; padding: 0 6px; font-size: 11px; }
	.ps { display: grid; grid-template: auto minmax(120px, 1fr) / 1fr 1fr; flex: 1; min-height: 0; overflow: auto; }
	.side { grid-column: 1 / -1; overflow: auto; padding: 6px 8px; display: flex; flex-wrap: wrap; gap: 4px 24px; }
	.r { width: 260px; display: flex; flex-direction: column; gap: 6px; }
	.r:empty { display: none; }
	.p { min-width: 0; min-height: 120px; border-top: 1px solid var(--line); }
	.p + .p { border-left: 1px solid var(--line); }
	.p:last-child:nth-child(2) { grid-column: 1 / -1; }
	table { border-collapse: collapse; }
	th, td { text-align: right; padding: 1px 6px; white-space: nowrap; font-weight: normal; }
	th { color: var(--ink-3); border-bottom: 1px solid var(--line); }
	td { font-family: var(--mono); }
	th:last-child { max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
	th:first-child, td:first-child { text-align: left; padding-left: 0; }
	dl { display: grid; grid-template-columns: auto 1fr; gap: 1px 10px; margin: 0; }
	dt { color: var(--ink-3); }
	dd { margin: 0; font-family: var(--mono); }
	.w { color: var(--ink-2); }
	.mt { container-type: inline-size; }
	@container (max-width: 640px) {
		.ps { grid-template: auto / 1fr; grid-auto-rows: minmax(220px, 1fr); }
		.p + .p { border-left: 0; }
	}
</style>
