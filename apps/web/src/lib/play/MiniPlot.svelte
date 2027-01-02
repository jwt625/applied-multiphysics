<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Small plot in the side panel of a Play view: lines from a closed formula, solved points, one marked abscissa.
	// Data only; what a line or a point is stands in its hover text. A line can be chosen by a click.
	import { axisRange } from '../gfx/axis-range';
	import { axisTicks, ZOOM_TIP } from '../results/plot-zoom';
	import { PlotZoom } from '../results/zoom.svelte';
	export interface Line { id: string; pts: ReadonlyArray<readonly [number, number]>; on?: boolean; dash?: boolean; label?: string; tip: string }
	let { lines, points = [], x, y, xName, yName, at = null, band = null, name, onpick }: { lines: readonly Line[]; points?: ReadonlyArray<{ x: number; y: number; on?: boolean; tip: string }>; x: [number, number]; y: [number, number]; xName: string; yName: string; /** marked abscissa */ at?: number | null; /** marked range of y */ band?: [number, number] | null; name: string; onpick?: (id: string) => void } = $props();
	let w = $state(280);
	const H = 178, L = 40, R = 8, T = 8, B = 30, uid = $props.id();
	const zoom: PlotZoom = new PlotZoom(() => ({ x: axisRange(...x, { room: 0 }), y: axisRange(...y, { room: 0 }) }), () => ({ left: L, top: T, w: w - L - R, h: H - B - T, ...zoom.view! }), () => {});
	const vx = $derived(zoom.view!.x), vy = $derived(zoom.view!.y);
	const px = $derived((v: number) => L + ((v - vx[0]) / (vx[1] - vx[0] || 1)) * (w - L - R));
	const py = $derived((v: number) => H - B - ((v - vy[0]) / (vy[1] - vy[0] || 1)) * (H - B - T));
	const path = $derived((p: Line['pts']) => p.map(([a, b], i) => `${i ? 'L' : 'M'}${px(a).toFixed(1)} ${py(b).toFixed(1)}`).join(''));
	const sorted = $derived([...lines].sort((a, b) => Number(!!a.on) - Number(!!b.on)));
</script>

<div class="mp" bind:clientWidth={w}>
	<svg width={w} height={H} role="img" aria-label={name} style:cursor={zoom.cursor} {@attach zoom.on}>
		<clipPath id={uid}><rect x={L} y={T} width={Math.max(0, w - L - R)} height={H - T - B} /></clipPath>
		<g class="ax">
			{#each axisTicks(vx, false, 5) as t}<path d="M{px(t.v)} {T}V{H - B + 3}" /><text x={px(t.v)} y={H - B + 13} text-anchor="middle">{t.text}</text>{/each}
			{#each axisTicks(vy, false, 4) as t}<path d="M{L - 3} {py(t.v)}H{w - R}" /><text x={L - 5} y={py(t.v) + 3} text-anchor="end">{t.text}</text>{/each}
			<text class="nm" x={(L + w - R) / 2} y={H - 3} text-anchor="middle">{xName}</text>
			<text class="nm" transform="translate(9 {(H - B + T) / 2}) rotate(-90)" text-anchor="middle">{yName}</text>
		</g>
		<g clip-path="url(#{uid})">
			{#if band}<rect class="bd" x={L} width={Math.max(0, w - L - R)} y={py(band[1])} height={Math.max(0, py(band[0]) - py(band[1]))} />{/if}
			{#if at !== null}<path class="at" d="M{px(at)} {T}V{H - B}" />{/if}
			{#each sorted as l (l.id)}
				<path class="ln" class:on={l.on} class:dash={l.dash} d={path(l.pts)} />
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the same choice is a button in the list of modes) -->
				<path class="hit" class:pick={!!onpick} d={path(l.pts)} data-tip={l.tip} onclick={() => { if (!zoom.dragged) onpick?.(l.id); }} />
			{/each}
			{#each points as p}<rect class="pt" class:on={p.on} x={px(p.x) - 2.5} y={py(p.y) - 2.5} width="5" height="5" data-tip={p.tip} />{/each}
			{#if zoom.box}<rect class="zb" x={zoom.box.left} y={zoom.box.top} width={zoom.box.w} height={zoom.box.h} />{/if}
		</g>
		{#each lines.filter((l) => l.on && l.label) as l (l.id)}
			{@const e = l.pts.filter(([a, b]) => a >= vx[0] && a <= vx[1] && b <= vy[1] && b >= vy[0]).at(-1)}
			{#if e}<text class="lb" x={Math.min(w - R - 2, px(e[0]) - 3)} y={Math.max(T + 9, py(e[1]) - 5)} text-anchor="end">{l.label}</text>{/if}
		{/each}
	</svg>
	{#if zoom.zoomed}<button class="reset" onclick={() => zoom.reset()} data-tip={ZOOM_TIP}>Reset</button>{/if}
</div>

<style>
	.mp { position: relative; width: 100%; height: 178px; }
	svg { display: block; touch-action: pan-y; user-select: none; }
	.reset { position: absolute; right: 12px; top: 11px; height: 18px; padding: 0 6px; font-size: 11px; }
	.zb { fill: var(--border); fill-opacity: 0.5; stroke: var(--ink); stroke-width: 1; pointer-events: none; }
	.ax path { stroke: var(--line); stroke-width: 1; fill: none; shape-rendering: crispEdges; }
	.ax text { fill: var(--ink-2); font: 10px var(--mono); }
	.ax text.nm { font-family: var(--sans); }
	.ln { fill: none; stroke: var(--ink-3); stroke-width: 1; }
	.ln.dash { stroke-dasharray: 4 2; }
	.ln.on { stroke: var(--accent); stroke-width: 2; }
	.hit { fill: none; stroke: transparent; stroke-width: 8; }
	.hit.pick { cursor: pointer; }
	.at { stroke: var(--ink-2); stroke-width: 1; stroke-dasharray: 2 2; fill: none; }
	.bd { fill: color-mix(in srgb, var(--pick) 22%, transparent); }
	.pt { fill: var(--ink); stroke: var(--bg); stroke-width: 1; }
	.pt.on { fill: var(--pick); }
	.lb { fill: var(--ink); font: 10px var(--mono); paint-order: stroke; stroke: var(--surface); stroke-width: 3px; }
</style>
