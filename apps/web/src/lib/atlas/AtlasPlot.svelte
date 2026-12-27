<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// All values of one property on one axis: each stored row is its own mark or line, with its ranges and uncertainty;
	// the value the simulations use is white and on top. Axes, ticks and colours as in the line plots of the workbench.
	import { onMount } from 'svelte';
	import { linearTicks, logTicks, tickLabel } from '../results/LinePlot.svelte';
	import { DASH, drawMark, SIM_COLOR, type Mark } from './marks';
	import type { Series } from './view';
	import type { Row } from './types';

	interface Props {
		series: Series[];
		mark: (r: Row) => Mark;
		tip: (r: Row, at: [number, number] | null) => Array<[string, string]>;
		xLabel: string;
		yLabel: string;
		logX: boolean;
		logY: boolean;
		label: string;
		/** rows of one category drawn strong, the others faint */
		focus?: string | null;
		/** row marked from the table */
		active?: string | null;
		onpick?: (r: Row) => void;
	}
	let { series, mark, tip, xLabel, yLabel, logX, logY, label, focus = null, active = null, onpick }: Props = $props();

	let box: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let width = $state(300);
	let height = $state(200);
	let hover = $state<{ s: Series; x: number; y: number; at: [number, number] | null; lines: Array<[string, string]> } | null>(null);
	let tipH = $state(0);
	type Frame = { x0: number; x1: number; y0: number; y1: number; w: number; h: number };
	let frame: Frame | null = null;
	const LEFT = 58, RIGHT = 10, TOP = 8, BOTTOM = 32;

	const tx = (v: number) => (logX ? Math.log10(v) : v);
	const ty = (v: number) => (logY ? Math.log10(v) : v);
	const ok = (v: number, log: boolean) => Number.isFinite(v) && (!log || v > 0);
	const px = (f: Frame, v: number) => LEFT + ((tx(v) - f.x0) / (f.x1 - f.x0)) * f.w;
	const py = (f: Frame, v: number) => TOP + f.h - ((ty(v) - f.y0) / (f.y1 - f.y0)) * f.h;

	/** decades, with 2 and 5 between them when fewer than three fall in the range */
	function logs(a: number, b: number): number[] {
		const t = logTicks(a, b);
		if (t.length > 2) return t;
		return Array.from({ length: Math.ceil(Math.log10(b)) - Math.floor(Math.log10(a)) + 1 }, (_, i) => Math.floor(Math.log10(a)) + i).flatMap((d) => [1, 2, 5].map((m) => Number(`${m}e${d}`))).filter((v) => v >= a && v <= b);
	}

	function extent(): Omit<Frame, 'w' | 'h'> | null {
		let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
		const X = (v: number) => { if (ok(v, logX)) { x0 = Math.min(x0, tx(v)); x1 = Math.max(x1, tx(v)); } };
		const Y = (v: number) => { if (ok(v, logY)) { y0 = Math.min(y0, ty(v)); y1 = Math.max(y1, ty(v)); } };
		for (const s of series) { s.x.forEach(X); s.y.forEach(Y); s.xr?.forEach(X); s.yr?.forEach(Y); if (s.err) for (let i = 0; i < s.x.length; i++) s.err(i)?.forEach(Y); }
		if (!Number.isFinite(x0) || !Number.isFinite(y0)) return null;
		const pad = (a: number, b: number): [number, number] => (a === b ? [a - (Math.abs(a) || 1) * 0.05, b + (Math.abs(b) || 1) * 0.05] : [a - (b - a) * 0.04, b + (b - a) * 0.04]);
		const [a, b] = pad(x0, x1), [c, d] = pad(y0, y1);
		return { x0: a, x1: b, y0: c, y1: d };
	}

	function draw() {
		if (!canvas) return;
		const dpr = devicePixelRatio || 1, css = (n: string) => getComputedStyle(box).getPropertyValue(n).trim() || '#888';
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, width, height);
		const w = Math.max(10, width - LEFT - RIGHT), h = Math.max(10, height - TOP - BOTTOM), e = extent();
		ctx.font = '10px system-ui, sans-serif';
		ctx.fillStyle = css('--ink-3');
		ctx.textAlign = 'center';
		ctx.fillText(xLabel, LEFT + w / 2, height - 4);
		ctx.save(); ctx.translate(11, TOP + h / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(yLabel, 0, 0); ctx.restore();
		ctx.strokeStyle = css('--line');
		ctx.lineWidth = 1;
		ctx.strokeRect(LEFT + 0.5, TOP + 0.5, w, h);
		if (!e) { frame = null; ctx.fillText('No positive values', LEFT + w / 2, TOP + h / 2); return; }
		const f = (frame = { ...e, w, h });
		const xt = logX ? logs(10 ** e.x0, 10 ** e.x1) : linearTicks(e.x0, e.x1, Math.max(2, Math.floor(w / 70)));
		const yt = logY ? logs(10 ** e.y0, 10 ** e.y1) : linearTicks(e.y0, e.y1, Math.max(2, Math.floor(h / 40)));
		const ink = css('--ink-2'), grid = 'rgba(255, 255, 255, 0.07)';
		ctx.fillStyle = ink;
		let lastX = -Infinity;
		for (const t of xt) {
			const p = Math.round(px(f, t)) + 0.5, text = tickLabel(t), tw = ctx.measureText(text).width / 2 + 3;
			ctx.strokeStyle = grid; ctx.beginPath(); ctx.moveTo(p, TOP); ctx.lineTo(p, TOP + h); ctx.stroke();
			if (p - tw > lastX) { ctx.fillText(text, p, TOP + h + 12); lastX = p + tw; }
		}
		ctx.textAlign = 'right';
		let lastY = Infinity;
		for (const t of yt) {
			const p = Math.round(py(f, t)) + 0.5;
			ctx.strokeStyle = grid; ctx.beginPath(); ctx.moveTo(LEFT, p); ctx.lineTo(LEFT + w, p); ctx.stroke();
			if (p < lastY - 10) { ctx.fillText(tickLabel(t), LEFT - 4, p + 3); lastY = p; }
		}
		ctx.save(); ctx.beginPath(); ctx.rect(LEFT, TOP, w, h); ctx.clip();
		const on = (hover ? (hover.s.row.twin ?? hover.s.row.id) : null) ?? active;
		const one = (s: Series) => {
			const r = s.row, sim = r.lib === 'default', m = mark(r), color = sim ? SIM_COLOR : m.color, strong = r.id === on;
			ctx.globalAlpha = focus !== null && !sim && m.key !== focus ? 0.12 : 1;
			ctx.strokeStyle = color;
			const seg = (x0: number, y0: number, x1: number, y1: number, cap: 'x' | 'y') => {
				ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
				if (cap === 'x') { ctx.moveTo(x0, y0 - 3); ctx.lineTo(x0, y0 + 3); ctx.moveTo(x1, y1 - 3); ctx.lineTo(x1, y1 + 3); }
				else { ctx.moveTo(x0 - 3, y0); ctx.lineTo(x0 + 3, y0); ctx.moveTo(x1 - 3, y1); ctx.lineTo(x1 + 3, y1); }
				ctx.stroke();
			};
			const lowY = (v: number) => (ok(v, logY) ? py(f, v) : TOP + h + 5);
			if (s.constant) { if (!ok(s.y[0]!, logY)) return; ctx.lineWidth = strong ? 3 : 2; const y = py(f, s.y[0]!); ctx.beginPath(); ctx.moveTo(LEFT, y); ctx.lineTo(LEFT + w, y); ctx.stroke(); return; }
			if (s.line) {
				// uncertainty of a curve: bars at up to 12 of its points
				if (s.err && !sim) { ctx.lineWidth = 1; const step = Math.max(1, Math.ceil(s.x.length / 12)); for (let i = 0; i < s.x.length; i += step) { const b = s.err(i); if (b && ok(s.x[i]!, logX)) { const x = px(f, s.x[i]!); seg(x, lowY(b[0]), x, lowY(b[1]), 'y'); } } }
				ctx.lineWidth = strong ? 3 : sim ? 2 : 1.5;
				ctx.setLineDash(sim ? [] : DASH[r.status]);
				ctx.beginPath();
				let pen = false;
				s.x.forEach((x, i) => { if (!ok(x, logX) || !ok(s.y[i]!, logY)) { pen = false; return; } if (pen) ctx.lineTo(px(f, x), py(f, s.y[i]!)); else ctx.moveTo(px(f, x), py(f, s.y[i]!)); pen = true; });
				ctx.stroke();
				ctx.setLineDash([]);
				if (s.x.length <= 25 && !sim) s.x.forEach((x, i) => { if (ok(x, logX) && ok(s.y[i]!, logY)) drawMark(ctx, px(f, x), py(f, s.y[i]!), m.shape, r.status, color, 2.6); });
				return;
			}
			if (!ok(s.x[0]!, logX) || !ok(s.y[0]!, logY)) return;
			const x = px(f, s.x[0]!), y = py(f, s.y[0]!), b = s.err?.(0);
			ctx.lineWidth = 1;
			if (b) seg(x, lowY(b[0]), x, lowY(b[1]), 'y');
			if (s.yr) { ctx.lineWidth = 2.5; seg(x, lowY(s.yr[0]), x, lowY(s.yr[1]), 'y'); ctx.lineWidth = 1; }
			if (s.xr) seg(ok(s.xr[0], logX) ? px(f, s.xr[0]) : LEFT, y, px(f, s.xr[1]), y, 'x');
			drawMark(ctx, x, y, sim ? 3 : m.shape, r.status, color, strong ? 6 : sim ? 5 : 3.5);
		};
		const rank = (s: Series) => (s.row.lib === 'default' ? 2 : (s.row.twin ?? s.row.id) === on ? 3 : s.line ? 0 : 1);
		[...series].sort((a, b) => rank(a) - rank(b)).forEach(one);
		ctx.globalAlpha = 1;
		if (hover?.at) { ctx.strokeStyle = SIM_COLOR; ctx.lineWidth = 1; ctx.strokeRect(hover.x - 4, hover.y - 4, 8, 8); }
		ctx.restore();
	}

	/** nearest mark or line within 14 px; of a line the nearest stored point is reported */
	function nearest(mx: number, my: number): { s: Series; i: number; d: number } | null {
		const f = frame;
		if (!f || mx < LEFT - 4 || mx > LEFT + f.w + 4 || my < TOP - 4 || my > TOP + f.h + 4) return null;
		const best: { s: Series | null; i: number; d: number } = { s: null, i: 0, d: 14 };
		const take = (s: Series, i: number, d: number) => { if (d < best.d) { best.s = s; best.i = i; best.d = d; } };
		for (const s of series) {
			if (focus !== null && s.row.lib !== 'default' && mark(s.row).key !== focus) continue;
			if (s.constant) { take(s, -1, Math.abs(py(f, s.y[0]!) - my) + 2); continue; }
			let a = NaN, b = NaN;
			for (let i = 0; i < s.x.length; i++) {
				if (!ok(s.x[i]!, logX) || !ok(s.y[i]!, logY)) { a = NaN; continue; }
				const x = px(f, s.x[i]!), y = py(f, s.y[i]!), d = Math.hypot(x - mx, y - my);
				// marks win over lines passing through them
				take(s, i, s.line ? d + 1 : d);
				if (!Number.isNaN(a)) {
					const L = (x - a) ** 2 + (y - b) ** 2, t = L ? Math.max(0, Math.min(1, ((mx - a) * (x - a) + (my - b) * (y - b)) / L)) : 0;
					take(s, t < 0.5 ? i - 1 : i, Math.hypot(a + t * (x - a) - mx, b + t * (y - b) - my) + 1.5);
				}
				a = x; b = y;
			}
		}
		return best.s ? { s: best.s, i: best.i, d: best.d } : null;
	}
	function move(e: PointerEvent) {
		const r = canvas.getBoundingClientRect(), n = nearest(e.clientX - r.left, e.clientY - r.top);
		if (!n || !frame) { hover = null; return; }
		const at: [number, number] | null = n.i < 0 ? null : [n.s.x[n.i]!, n.s.y[n.i]!];
		hover = { s: n.s, at, x: at ? px(frame, at[0]) : e.clientX - r.left, y: at ? py(frame, at[1]) : py(frame, n.s.y[0]!), lines: tip(n.s.row, n.s.line && !n.s.constant ? at : null) };
	}

	onMount(() => {
		const size = () => { width = Math.max(60, box.clientWidth); height = Math.max(60, box.clientHeight); };
		const ro = new ResizeObserver(size);
		ro.observe(box);
		size();
		return () => ro.disconnect();
	});
	$effect(() => { void [series, mark, xLabel, yLabel, logX, logY, focus, active, width, height, hover]; draw(); });
	const tipW = $derived(Math.min(340, width - 8));
</script>

<div class="plot" bind:this={box} role="img" aria-label={label}>
	<canvas bind:this={canvas} class:hit={!!hover} style:width="{width}px" style:height="{height}px" onpointermove={move} onpointerdown={move} onpointerleave={() => (hover = null)} onclick={() => { if (hover) onpick?.(hover.s.row); }}></canvas>
	{#if hover}
		<div class="tip" bind:clientHeight={tipH} style:width="{tipW}px" style:left="{Math.max(4, hover.x + 14 + tipW > width ? hover.x - tipW - 14 : hover.x + 14)}px" style:top="{Math.min(Math.max(-60, hover.y - tipH / 2), height - tipH + 60)}px">
			{#each hover.lines as [k, v], i (i)}<div class="k">{k}</div><div>{v}</div>{/each}
		</div>
	{/if}
</div>

<style>
	.plot { position: relative; width: 100%; height: 100%; min-width: 0; }
	canvas { display: block; position: absolute; left: 0; top: 0; touch-action: pan-y; }
	canvas.hit { cursor: pointer; }
	.tip { position: absolute; z-index: 20; pointer-events: none; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1px 8px; padding: 5px 7px; background: var(--pop); border: 1px solid var(--border); font-size: 11px; line-height: 1.35; overflow-wrap: anywhere; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5); }
	.k { color: var(--ink-3); white-space: nowrap; }
</style>
