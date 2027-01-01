<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Polar plot of a quantity over the angle phi (degrees from +x, counter-clockwise, the model's x-y frame): the 2D
	// scattering width sigma_2D(phi) of a driven solve (DevLog-052 s.2 item 4). SVG; radial axis linear in an absolute
	// unit with an engineering prefix, or dB relative to a reference with a floor; hover reads the nearest sample.
	import { FRESH } from '@amp/spec/fresh';
	import { hover as tips } from '../ui/hover.svelte';
	import { keepOpen } from '../ui/popover.ts';
	import { niceTicks, fmt, fmtEng } from './ticks';
	import { sigmaDb } from './driven';
	import { unitLabel } from './units';
	import { untrack } from 'svelte';
	import { PlotZoom } from '../results/zoom.svelte';

	let { phiDeg, r, unit, db = false, floorDb = 40, label, color = 'var(--series-1)', viewKey = '' }: {
		phiDeg: number[];
		/** radial values (SI, >= 0) */
		r: number[];
		unit: string;
		/** dB relative to 1 unit (10 log10), clamped `floorDb` below the maximum */
		db?: boolean;
		floorDb?: number;
		label: string;
		color?: string;
		/** another text shows all values again after a zoom */
		viewKey?: string;
	} = $props();

	const uid = $props.id();
	let W = $state(240), H = $state(240);
	const R = $derived(Math.max(10, Math.min(W, H) / 2 - 22));
	const cxp = $derived(W / 2), cyp = $derived(H / 2);
	const vals = $derived(db ? sigmaDb(r, floorDb) : r.slice());
	const all = $derived.by(() => {
		let mx = -Infinity, mn = Infinity;
		for (const v of vals) if (Number.isFinite(v)) { mx = Math.max(mx, v); mn = Math.min(mn, v); }
		if (!Number.isFinite(mx)) return { lo: 0, hi: 1 };
		if (db) return { ...FRESH, lo: Math.floor(mn / 10) * 10, hi: Math.ceil(mx / 10) * 10 === Math.floor(mn / 10) * 10 ? Math.ceil(mx / 10) * 10 + 10 : Math.ceil(mx / 10) * 10 };
		const t = niceTicks(0, mx, 4);
		return { ...FRESH, lo: 0, hi: t.length && t[t.length - 1]! >= mx ? t[t.length - 1]! : mx };
	});
	// a zoom (Ctrl and wheel, or two fingers) keeps the centre and brings the outer ring in
	const zoom: PlotZoom = new PlotZoom(() => ({ x: [0, 1], y: [all.lo, all.hi] }), () => ({ left: 0, top: cyp - R, w: W, h: 2 * R, x: zoom.view!.x, y: zoom.view!.y }), (at, e) => { if (at && e) point(...at, e); else leave(); }, false);
	const lim = $derived({ ...FRESH, lo: all.lo, hi: all.lo + zoom.view!.y[1] - zoom.view!.y[0] });
	const rad = (v: number) => (lim.hi > lim.lo ? (R * (Math.max(lim.lo, v) - lim.lo)) / (lim.hi - lim.lo) : 0);
	const xy = (deg: number, rr: number) => ({ x: cxp + rr * Math.cos((deg * Math.PI) / 180), y: cyp - rr * Math.sin((deg * Math.PI) / 180) });
	const path = $derived.by(() => {
		let d = '';
		for (let i = 0; i < phiDeg.length; i++) {
			const v = vals[i]!;
			if (!Number.isFinite(v)) continue;
			const p = xy(phiDeg[i]!, rad(v));
			d += `${d ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
		}
		return d ? `${d}Z` : '';
	});
	const rings = $derived(niceTicks(lim.lo, lim.hi, db ? Math.min(5, Math.round((lim.hi - lim.lo) / 10)) : 4).filter((t) => t > lim.lo));
	const ringLabel = (t: number) => (db ? `${fmt(t)} dB` : (() => { const e = fmtEng(t, unit); return `${e.num} ${unitLabel(e.unit)}`; })());
	let hover = $state<{ x: number; y: number; text: string } | null>(null);
	let svg = $state<SVGSVGElement>();
	/** the readout came from a finger: it stays after the finger is lifted, until a tap elsewhere or Escape (ui/popover.ts) */
	let held = $state(false);
	const leave = () => { hover = null; held = false; };
	$effect(() => { if (held) return keepOpen(() => [svg], leave); });
	function point(mx: number, my: number, e: PointerEvent) {
		held = e.pointerType === 'touch';
		const x = mx - cxp, y = cyp - my;
		if (Math.hypot(x, y) > R + 12 || !phiDeg.length) { hover = null; return; }
		const a = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
		let k = 0, best = Infinity;
		for (let i = 0; i < phiDeg.length; i++) { const d = Math.abs(((phiDeg[i]! - a + 540) % 360) - 180); if (d < best) { best = d; k = i; } }
		const p = xy(phiDeg[k]!, rad(vals[k]!));
		const e0 = fmtEng(r[k]!, unit);
		hover = { x: p.x, y: p.y, text: `φ ${fmt(phiDeg[k]!, 4)}°  ${e0.num} ${unitLabel(e0.unit)}${db ? ` (${fmt(vals[k]!, 3)} dB)` : ''}` };
	}
	const shownOf = $derived(`${viewKey}|${db}`);
	$effect.pre(() => { void shownOf; untrack(() => zoom.reset()); });
</script>

<div class="pp" bind:clientWidth={W} bind:clientHeight={H}>
	<svg bind:this={svg} width={W} height={H} role="img" aria-label={label} {@attach zoom.on}>
		<clipPath id={uid}><circle cx={cxp} cy={cyp} r={R} /></clipPath>
		{#each rings as t}
			<circle class="g" cx={cxp} cy={cyp} r={rad(t)} />
			<text class="tl" x={cxp + 3} y={cyp - rad(t) - 2}>{ringLabel(t)}</text>
		{/each}
		<circle class="g o" cx={cxp} cy={cyp} r={R} />
		{#each Array.from({ length: 12 }, (_, i) => 30 * i) as a}
			{@const p = xy(a, R)}
			{@const q = xy(a, R + 11)}
			<line class="g" x1={cxp} y1={cyp} x2={p.x} y2={p.y} />
			<text class="al" x={q.x} y={q.y + 3}>{a}°</text>
		{/each}
		{#if path}<path d={path} style:stroke={color} class="c" clip-path="url(#{uid})" />{/if}
		{#if hover && Math.hypot(hover.x - cxp, hover.y - cyp) <= R + 1}<circle class="h" cx={hover.x} cy={hover.y} r="3" />{/if}
	</svg>
	{#if zoom.zoomed}<button class="reset" onclick={() => zoom.reset()} data-tip={'Show all values again, same as a double click\nCtrl and wheel, or two fingers: zoom'}>Reset</button>{/if}
	{#if hover && !tips.quiet}<div class="tip mono">{hover.text}</div>{/if}
</div>

<style>
	.pp { position: relative; width: 100%; height: 100%; min-height: 0; overflow: hidden; }
	svg { display: block; touch-action: pan-y; }
	.reset { position: absolute; right: 4px; top: 2px; height: 18px; padding: 0 6px; font-size: 11px; }
	.g { fill: none; stroke: var(--border); stroke-width: 1; }
	.g.o { stroke: var(--guide); }
	.c { fill: color-mix(in srgb, var(--accent) 12%, transparent); stroke-width: 1.5; }
	.tl { font: 10px var(--mono); fill: var(--ink-3); }
	.al { font: 10px var(--mono); fill: var(--ink-3); text-anchor: middle; }
	.h { fill: none; stroke: var(--ink); stroke-width: 1; }
	.tip { position: absolute; left: 4px; top: 2px; font-size: 10px; color: var(--ink); background: color-mix(in srgb, var(--bg) 85%, transparent); padding: 0 4px; pointer-events: none; }
</style>
