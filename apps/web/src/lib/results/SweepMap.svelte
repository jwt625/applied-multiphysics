<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Map of one quantity over the two parameters of a sweep: one cell per solved point, no interpolation; points without
	// a value stay empty. Colour range = smallest to largest value; values and parameters of a cell in its tooltip.
	import { cellEdges, type SweepMap } from '../state/sweep';
	import { axisRange } from '../gfx/axis-range';
	import Colorbar from '../gfx/Colorbar.svelte';
	import { colormapLut } from '../gfx/colormaps';
	import { fmtExact } from '../gfx/ticks';
	import { scaleT } from '../gfx/renderer2d';
	import { unitLabel } from '../gfx/units';
	import { tickLabel } from './LinePlot.svelte';
	import { axisTicks } from './plot-zoom';

	let { map, name, tip = '', log = $bindable(false), toggles = true }: { map: SweepMap; name: string; tip?: string; log?: boolean; toggles?: boolean } = $props();
	let w = $state(400), h = $state(240);
	const L = 58, T = 8, B = 32, R = 10;
	const pw = $derived(Math.max(10, w - L - R)), ph = $derived(Math.max(10, h - T - B));
	const ex = $derived(cellEdges(map.x)), ey = $derived(cellEdges(map.y));
	const X = (v: number) => L + ((v - ex[0]!) / (ex.at(-1)! - ex[0]!)) * pw;
	const Y = (v: number) => T + ph - ((v - ey[0]!) / (ey.at(-1)! - ey[0]!)) * ph;
	const range = $derived.by(() => {
		let lo = Infinity, hi = -Infinity;
		for (const v of map.v) if (Number.isFinite(v) && (!log || v > 0)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
		if (!(lo <= hi)) return null;
		const [min, max] = axisRange(lo, hi, { room: 0, around: 0.01 });
		return { min, max };
	});
	const lut = colormapLut('viridis');
	const color = (v: number) => {
		if (!range || !Number.isFinite(v) || (log && v <= 0)) return null;
		const t = range.max > range.min ? scaleT(v, log ? 'log' : 'linear', range) : 0.5, i = 4 * Math.min(255, Math.max(0, Math.round(255 * t)));
		return `rgb(${lut[i]},${lut[i + 1]},${lut[i + 2]})`;
	};
	const num = (v: number, unit: string) => `${fmtExact(Number(v.toPrecision(6)))}${unitLabel(unit) ? ` ${unitLabel(unit)}` : ''}`;
	const axis = (n: string, unit: string) => (unitLabel(unit) ? `${n} (${unitLabel(unit)})` : n);
	/** the swept values themselves where they fit, else round ticks */
	const ticks = (v: number[], px: number, each: number) => (v.length * each <= px ? v : axisTicks([Math.min(...v), Math.max(...v)], false, Math.max(2, Math.floor(px / each))).map((t) => t.v));
	const cells = $derived(map.v.map((v, k) => {
		const i = k % map.x.length, j = Math.floor(k / map.x.length), x0 = X(ex[i]!), y1 = Y(ey[j + 1]!);
		return { fill: color(v), x: x0, y: y1, w: X(ex[i + 1]!) - x0, h: Y(ey[j]!) - y1, tip: `${name}: ${Number.isFinite(v) ? num(v, map.unit) : 'no value'}\n${map.xName} = ${num(map.x[i]!, map.xUnit)}\n${map.yName} = ${num(map.y[j]!, map.yUnit)}` };
	}));
</script>

<div class="sm">
	{#if toggles}
		<div class="bar">
			<label data-tip="Logarithmic colour scale (values of zero or less are not drawn)"><input type="checkbox" bind:checked={log} /> log</label>
			<span class="nm" data-tip={tip || name}>{name}</span>
		</div>
	{/if}
	<div class="body">
		<div class="pl" bind:clientWidth={w} bind:clientHeight={h}>
			<svg width={w} height={h} role="img" aria-label={`${name} over ${map.xName} and ${map.yName}`}>
				{#each cells as c}<rect x={c.x} y={c.y} width={c.w + 0.5} height={c.h + 0.5} fill={c.fill ?? 'transparent'} shape-rendering="crispEdges" data-tip={c.tip} />{/each}
				<rect class="fr" x={L + 0.5} y={T + 0.5} width={pw} height={ph} />
				{#each ticks(map.x, pw, 38) as t}<line class="tk" x1={X(t)} x2={X(t)} y1={T + ph} y2={T + ph + 4} /><text x={X(t)} y={T + ph + 14} text-anchor="middle">{tickLabel(t)}</text>{/each}
				{#each ticks(map.y, ph, 16) as t}<line class="tk" x1={L - 4} x2={L} y1={Y(t)} y2={Y(t)} /><text x={L - 6} y={Y(t) + 3} text-anchor="end">{tickLabel(t)}</text>{/each}
				<text class="ax" x={L + pw / 2} y={h - 3} text-anchor="middle">{axis(map.xName, map.xUnit)}</text>
				<text class="ax" transform={`translate(11 ${T + ph / 2}) rotate(-90)`} text-anchor="middle">{axis(map.yName, map.yUnit)}</text>
			</svg>
		</div>
		{#if range}<Colorbar colormap="viridis" min={range.min} max={range.max} scale={log ? 'log' : 'linear'} label={name} unit={map.unit || '1'} />{/if}
	</div>
</div>

<style>
	.sm { width: 100%; height: 100%; min-width: 0; display: flex; flex-direction: column; }
	.bar { display: flex; align-items: center; gap: 10px; padding: 2px 4px 4px; font-size: 11px; color: var(--ink-3); flex: none; }
	.bar label { display: flex; align-items: center; gap: 4px; }
	.nm { color: var(--ink-2); margin-left: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.body { position: relative; flex: 1; min-height: 0; }
	.pl { position: absolute; inset: 0 84px 0 0; overflow: hidden; }
	svg { display: block; }
	text { font: 10px system-ui, sans-serif; fill: var(--ink-2); }
	.ax { fill: var(--ink-3); }
	.fr { fill: none; stroke: var(--line); pointer-events: none; }
	.tk { stroke: var(--ink-3); }
	@media (max-width: 760px) { .pl { inset: 0 0 52px 0; } }
</style>
