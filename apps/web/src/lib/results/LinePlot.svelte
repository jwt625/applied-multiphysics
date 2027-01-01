<script lang="ts" module>
	// Ported from eo-modulator-atlas/app/src/lib/sim/LinePlot.svelte at 0546007 (GPL-3.0-or-later). Changes: CSV / PNG
	// export removed (no export of any kind, DevLog-023 s.5.1); the EO ticks helpers inlined below (linearTicks,
	// tickLabel from app/src/lib/sim/ticks.ts at 0546007); fills its container (width and height from a
	// ResizeObserver) instead of a fixed height; crosshair (vertical and horizontal) with a marker on each series at the
	// hovered sample; series titles and units in the legend tooltips; a pen break at every non-finite value (pieces of
	// discontinuous expressions and separate chains are separated by NaN); `bindable` log toggles kept; theme hook dropped
	// (dark only); grid colour from --line; `dash` per series (an overlay on a coinciding curve stays visible).
	// SPDX-License-Identifier: GPL-3.0-or-later
	export interface Series {
		name: string;
		x: ArrayLike<number>;
		y: ArrayLike<number>;
		color?: string;
		markers?: boolean;
		line?: boolean;
		/** Right y axis (second axis, own range and label). */
		y2?: boolean;
		/** legend tooltip (expression, dataset, method) */
		tip?: string;
		/** dashed line (overlaid series stay visible where they coincide) */
		dash?: boolean;
		/** not in the legend and the readout (a tolerance line that belongs to a curve) */
		quiet?: boolean;
		/** a threshold: a line where the axis holds it, else an arrow at the edge it lies behind */
		limit?: boolean;
		/** the legend keeps room for it without showing it */
		unseen?: boolean;
		/** points as crosses */
		cross?: boolean;
		/** what the readout adds for the i-th point */
		info?: (i: number) => string;
	}
	/**
	 * Curves take the six theme colours in the fixed order of app.css (--series-1 to --series-6); a seventh and later
	 * reuse them in order with a dashed line (secondary encoding).
	 */
	/** colour of the k-th series (0-based) */
	export const seriesColor = (k: number): string => SERIES[((k % SERIES_N) + SERIES_N) % SERIES_N]!;
	/** the k-th series is drawn dashed: its colour repeats an earlier series' */
	export const seriesDashed = (k: number): boolean => k >= SERIES_N;

	/** "Nice" linear ticks covering [min, max] with about `target` intervals. */
	export function linearTicks(min: number, max: number, target = 5): number[] {
		if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
		if (min === max) return [min];
		if (min > max) [min, max] = [max, min];
		const raw = (max - min) / Math.max(1, target);
		const mag = Math.pow(10, Math.floor(Math.log10(raw)));
		const norm = raw / mag;
		const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
		const out: number[] = [];
		const start = Math.ceil(min / step - 1e-9);
		const end = Math.floor(max / step + 1e-9);
		for (let k = start; k <= end; k++) out.push(Math.abs(k * step) < step * 1e-9 ? 0 : Number((k * step).toPrecision(12)));
		return out;
	}
	/** Tick label with no trailing zeros; exponent form outside [1e-3, 1e5). */
	export function tickLabel(v: number): string {
		if (v === 0) return '0';
		const a = Math.abs(v);
		if (a < 1e-3 || a >= 1e5) {
			const [m, e] = v.toExponential(2).split('e');
			return `${m!.replace(/\.?0+$/, '')}e${e!.replace('+', '')}`;
		}
		return String(Number(v.toPrecision(6)));
	}
</script>

<script lang="ts">
	import { paint, SERIES, SERIES_N, token } from '../ui/palette';
	import { onMount } from 'svelte';
	import { keepOpen } from '../ui/popover.ts';
	import { FRESH } from '@amp/spec/fresh';
	import { untrack } from 'svelte';
	import { axisTicks, traceLine, ZOOM_TIP } from './plot-zoom.ts';
	import { hover as tips } from '../ui/hover.svelte';
	import { PlotZoom } from './zoom.svelte.ts';

	interface Props {
		series: Series[];
		xLabel: string;
		yLabel: string;
		logX?: boolean;
		logY?: boolean;
		ariaLabel: string;
		toggles?: boolean;
		/** Label of the right y axis (series with y2). */
		y2Label?: string;
		/** extra legend / status text (right of the toggles) */
		note?: string;
		/** series keys shown without the log toggles (toggles false) */
		legend?: boolean;
		/** labelled vertical lines at x values (e.g. the symmetry points of a band path) */
		xMarks?: Array<{ x: number; label: string }>;
		/** axis ranges in place of those of the data */
		range?: { x: readonly [number, number]; y: readonly [number, number] };
		/** said in an empty frame */
		empty?: string;
		/** ticks of the x axis in place of the computed ones */
		xTicks?: Array<{ x: number; label: string }>;
		/** x counts something: ticks at whole numbers only */
		intX?: boolean;
		/** y label in the legend row instead of along the axis, for plots too low for it */
		yTop?: boolean;
		/** points come in: the axes go to their new range in a short move */
		live?: boolean;
		/** what is drawn: another text shows all values again after a zoom */
		viewKey?: string;
	}
	let { series, xLabel, yLabel, logX = $bindable(false), logY = $bindable(false), ariaLabel, toggles = true, y2Label = '', note = '', legend = false, xMarks = [], xTicks, range, empty = 'No data', intX = false, yTop = false, live = false, viewKey = '' }: Props = $props();
	const hasY2 = $derived(series.some((s) => s.y2));

	let wrap: HTMLDivElement;
	let cv: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let width = $state(300);
	let height = $state(200);
	/** width of the readout box, so that it stays inside the plot */
	let tipW = $state(190);
	let hover = $state<{ px: number; py: number; lines: string[]; marks: Array<{ x: number; y: number; c: string }> } | null>(null);
	let frame: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; left: number; top: number; w: number; h: number } | null = null;

	const tx = (v: number) => (logX ? Math.log10(v) : v);
	const ty = (v: number) => (logY ? Math.log10(v) : v);
	const okX = (v: number) => Number.isFinite(v) && (!logX || v > 0);
	const okY = (v: number) => Number.isFinite(v) && (!logY || v > 0);
	const colorOf = (s: Series, k: number) => s.color ?? seriesColor(k);
	/** dashed: requested, or a series past the palette without its own colour (colour repeats) */
	const dashOf = (s: Series, k: number) => !!s.dash || (!s.color && seriesDashed(k));

	function extent() {
		let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
		const add = (x: number, y: number, right = false) => {
			if (!okX(x)) return;
			if (!okY(y)) return;
			x0 = Math.min(x0, tx(x)); x1 = Math.max(x1, tx(x));
			if (right) { z0 = Math.min(z0, ty(y)); z1 = Math.max(z1, ty(y)); }
			else { y0 = Math.min(y0, ty(y)); y1 = Math.max(y1, ty(y)); }
		};
		for (const s of series) if (!s.limit) for (let i = 0; i < s.x.length; i++) add(s.x[i]!, s.y[i]!, !!s.y2);
		if (!Number.isFinite(x0)) return null;
		// a little more than the range, so that a point on its end is drawn whole
		const room = range ? (ty(range.y[1]) - ty(range.y[0])) * 0.05 : 0;
		if (range) return { ...FRESH, x0: tx(range.x[0]), x1: tx(range.x[1]), y0: ty(range.y[0]) - room, y1: ty(range.y[1]) + room, z0: Number.isFinite(z0) ? z0 : 0, z1: Number.isFinite(z1) ? z1 : 1 };
		const pad = (a: number, b: number) => (a === b ? [a - (Math.abs(a) || 1) * 0.05, b + (Math.abs(b) || 1) * 0.05] : [a - (b - a) * 0.04, b + (b - a) * 0.04]);
		if (!Number.isFinite(y0)) { y0 = 0; y1 = 1; }
		if (!Number.isFinite(z0)) { z0 = y0; z1 = y1; }
		[x0, x1] = pad(x0, x1) as [number, number];
		[y0, y1] = pad(y0, y1) as [number, number];
		[z0, z1] = pad(z0, z1) as [number, number];
		return { ...FRESH, x0, x1, y0, y1, z0, z1 };
	}

	const TOP = 8, BOTTOM = 32;
	/** the ranges that show all values */
	const home = $derived.by((): Box | null => {
		const e = extent();
		if (!e) return null;
		// the text of an arrow keeps clear of the curves
		const out = far(e.y0, e.y1), free = (18 * (e.y1 - e.y0)) / Math.max(40, height - TOP - BOTTOM - 36);
		if (out.above) e.y1 += free;
		if (out.below) e.y0 -= free;
		return e;
	});
	const zoom = new PlotZoom(() => home && { x: [home.x0, home.x1], y: [home.y0, home.y1] }, () => frame && { left: frame.left, top: frame.top, w: frame.w, h: frame.h, x: [frame.x0, frame.x1], y: [frame.y0, frame.y1] },
		(p, e) => { at = p && { ...FRESH, x: p[0], y: p[1] }; if (e || !p) held = e?.pointerType === 'touch'; plan(); });
	/** the ranges to draw: the right axis follows the left one */
	const shows = $derived.by((): Box | null => {
		const h = home, v = zoom.view;
		if (!h || !v || !zoom.zoomed) return h;
		const [y0, y1] = v.y, z = (y: number) => h.z0 + ((y - h.y0) / (h.y1 - h.y0)) * (h.z1 - h.z0);
		return { ...FRESH, x0: v.x[0], x1: v.x[1], y0, y1, z0: z(y0), z1: z(y1) };
	});
	/** thresholds outside of y0 to y1 (drawing units), lowest and highest */
	function far(y0: number, y1: number) {
		const out = { above: [] as number[], below: [] as number[] };
		for (const s of series) if (s.limit) for (let i = 0; i < s.y.length; i++) { const v = s.y[i]!; if (okY(v)) { if (ty(v) > y1) out.above.push(v); else if (ty(v) < y0) out.below.push(v); } }
		const text = (v: number[]) => { const a = Math.min(...v), b = Math.max(...v); return !v.length ? '' : a === b ? `threshold ${tickLabel(a)}` : `thresholds ${tickLabel(a)} to ${tickLabel(b)}`; };
		return { above: text(out.above), below: text(out.below) };
	}
	type Box = NonNullable<ReturnType<typeof extent>>;
	/** the move of the axes: from the range on the screen to that of the data */
	const MOVE_MS = 200;
	let shown: Box | null = null, start: Box | null = null, goal: Box | null = null, since = 0, axes = '';
	const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
	const ENDS = ['x0', 'x1', 'y0', 'y1', 'z0', 'z1'] as const;
	/** the range to draw now; `to` is where it goes */
	function moving(to: Box, key: string): Box {
		const now = performance.now();
		if (!live || still?.matches || !shown || key !== axes || !canvas.offsetWidth) { start = null; }
		else if (!goal || ENDS.some((k) => goal![k] !== to[k])) { start = shown; since = now; }
		axes = key; goal = to;
		const t = start ? Math.min(1, (now - since) / MOVE_MS) : 1;
		if (!start || t >= 1) { start = null; return (shown = to); }
		const f = 1 - (1 - t) ** 3, at = { ...to };
		for (const k of ENDS) at[k] = start[k] + (to[k] - start[k]) * f;
		plan();
		return (shown = at);
	}
	/** room for the tick labels: it only grows while the same axis is drawn */
	let room = { left: 58, of: '' };

	function css(name: string) {
		return getComputedStyle(wrap).getPropertyValue(name).trim() || token(name);
	}

	function draw() {
		if (!canvas || !wrap) return;
		const dpr = window.devicePixelRatio || 1;
		const W = width, H = height;
		canvas.width = Math.round(W * dpr);
		canvas.height = Math.round(H * dpr);
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, W, H);
		const ink = css('--ink-2'), ink3 = css('--ink-3'), grid = css('--hover'), line = css('--line');
		ctx.font = '10px system-ui, sans-serif';
		const to = shows;
		const right = hasY2 ? 58 : 10, top = TOP, h = Math.max(10, H - TOP - BOTTOM);
		const out = to ? far(to.y0, to.y1) : { above: '', below: '' };
		// a zoom or a move by the visitor shows at once
		const e = to && moving(to, [viewKey, xLabel, yLabel, logX, logY, zoom.x, zoom.y].join('|'));
		canvas.dataset.x = to ? `${to.x0} ${to.x1}` : '';
		canvas.dataset.y = to ? `${to.y0} ${to.y1}` : '';
		// ticks of the range the axes go to
		const yn = Math.max(2, Math.floor(h / 40)), yAll = to ? axisTicks([to.y0, to.y1], logY, yn) : [], thin = Math.ceil((yAll.length * 13) / h);
		const yt = yAll.filter((_, i) => i % thin === 0);
		// wider only for labels with many digits
		if (room.of !== yLabel) room = { ...FRESH, left: 58, of: yLabel };
		const left = room.left = Math.max(room.left, ...yt.map((t) => t.text).filter((l) => l.length > 8).map((l) => Math.ceil(ctx.measureText(l).width) + (yTop ? 8 : 22)));
		const w = Math.max(10, W - left - right);
		ctx.fillStyle = ink3;
		ctx.textAlign = 'center';
		ctx.fillText(xLabel, left + w / 2, H - 4);
		ctx.save();
		ctx.translate(11, top + h / 2);
		ctx.rotate(-Math.PI / 2);
		if (!yTop) ctx.fillText(yLabel, 0, 0);
		ctx.restore();
		if (hasY2) {
			ctx.save();
			ctx.translate(W - 6, top + h / 2);
			ctx.rotate(Math.PI / 2);
			ctx.fillText(y2Label, 0, 0);
			ctx.restore();
		}
		ctx.strokeStyle = line;
		ctx.strokeRect(left + 0.5, top + 0.5, w, h);
		if (!e || !to) {
			frame = null; shown = goal = null;
			read();
			ctx.fillText(empty, left + w / 2, top + h / 2);
			return;
		}
		frame = { ...e, left, top, w, h };
		read();
		const X = (v: number) => left + ((v - e.x0) / (e.x1 - e.x0)) * w;
		const Y = (v: number) => top + h - ((v - e.y0) / (e.y1 - e.y0)) * h;
		const Z = (v: number) => top + h - ((v - e.z0) / (e.z1 - e.z0)) * h;
		const xt = xTicks ? xTicks.filter((t) => okX(t.x)).map((t) => ({ v: t.x, text: t.label })) : axisTicks([to.x0, to.x1], logX, Math.max(2, Math.floor(w / 70))).filter((t) => !intX || Number.isInteger(t.v));
		let lastX = -Infinity;
		ctx.lineWidth = 1;
		for (const t of xt) {
			const px = Math.round(X(tx(t.v))) + 0.5, tw = ctx.measureText(t.text).width / 2 + 3;
			if (px < left - 1 || px > left + w + 1) continue;
			ctx.strokeStyle = grid;
			ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, top + h); ctx.stroke();
			ctx.fillStyle = ink;
			if (px - tw > lastX) { ctx.fillText(t.text, px, top + h + 12); lastX = px + tw; }
		}
		// labelled x marks (band path symmetry points): a line and the label at the top, right of it
		for (const m of xMarks) {
			if (!okX(m.x)) continue;
			const px = Math.round(X(tx(m.x))) + 0.5;
			if (px < left - 1 || px > left + w + 1) continue;
			ctx.strokeStyle = css('--guide');
			ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, top + h); ctx.stroke();
			ctx.fillStyle = css('--ink');
			const right = px + 3 + ctx.measureText(m.label).width > left + w;
			ctx.textAlign = right ? 'right' : 'left';
			ctx.fillText(m.label, right ? px - 3 : px + 3, top + 10);
		}
		ctx.textAlign = 'right';
		for (const t of yt) {
			const py = Math.round(Y(ty(t.v))) + 0.5;
			if (py < top - 1 || py > top + h + 1) continue;
			ctx.strokeStyle = grid;
			ctx.beginPath(); ctx.moveTo(left, py); ctx.lineTo(left + w, py); ctx.stroke();
			ctx.fillStyle = ink;
			ctx.fillText(t.text, left - 4, py + 3);
		}
		if (hasY2) {
			ctx.textAlign = 'left';
			const zt = axisTicks([to.z0, to.z1], logY, yn);
			for (const t of zt) {
				const py = Math.round(Z(ty(t.v))) + 0.5;
				if (py < top - 1 || py > top + h + 1) continue;
				ctx.strokeStyle = line;
				ctx.beginPath(); ctx.moveTo(left + w, py); ctx.lineTo(left + w + 4, py); ctx.stroke();
				ctx.fillStyle = ink;
				ctx.fillText(t.text, left + w + 6, py + 3);
			}
		}
		ctx.save();
		ctx.beginPath();
		ctx.rect(left, top, w, h);
		ctx.clip();
		series.forEach((s, k) => {
			const color = colorOf(s, k);
			ctx.strokeStyle = paint(color);
			ctx.fillStyle = paint(color);
			ctx.lineWidth = 1.6;
			const YY = s.y2 ? Z : Y;
			if (s.y2 || dashOf(s, k)) ctx.setLineDash(s.y2 ? [6, 3] : [7, 4]);
			if (s.line !== false) {
				ctx.beginPath();
				traceLine(ctx, frame!, s.x.length, (i) => (okX(s.x[i]!) && okY(s.y[i]!) ? [X(tx(s.x[i]!)), YY(ty(s.y[i]!))] : null));
				ctx.stroke();
			}
			ctx.setLineDash([]);
			if (s.cross) {
				ctx.lineWidth = 2;
				ctx.beginPath();
				for (let i = 0; i < s.x.length; i++) {
					if (!okX(s.x[i]!) || !okY(s.y[i]!)) continue;
					const px = X(tx(s.x[i]!)), py = YY(ty(s.y[i]!));
					ctx.moveTo(px - 6, py - 6); ctx.lineTo(px + 6, py + 6); ctx.moveTo(px - 6, py + 6); ctx.lineTo(px + 6, py - 6);
				}
				ctx.stroke();
			}
			if (s.markers) for (let i = 0; i < s.x.length; i++) {
				if (!okX(s.x[i]!) || !okY(s.y[i]!)) continue;
				ctx.fillRect(X(tx(s.x[i]!)) - 2.5, YY(ty(s.y[i]!)) - 2.5, 5, 5);
			}
		});
		ctx.restore();
		// a threshold far from the values: an arrow at the edge it lies behind
		for (const [text, tip, from] of [[out.above, top + 3, top + 13], [out.below, top + h - 3, top + h - 13]] as const) {
			if (!text) continue;
			const ax = left + 11, dir = Math.sign(from - tip);
			ctx.strokeStyle = ctx.fillStyle = ink;
			ctx.lineWidth = 1.5;
			ctx.beginPath(); ctx.moveTo(ax, from); ctx.lineTo(ax, tip); ctx.moveTo(ax - 3.5, tip + 4 * dir); ctx.lineTo(ax, tip); ctx.lineTo(ax + 3.5, tip + 4 * dir); ctx.stroke();
			ctx.textAlign = 'left';
			ctx.fillText(text, ax + 8, (tip + from) / 2 + 3.5);
		}
		const q = zoom.box;
		if (q) {
			ctx.fillStyle = css('--border'); ctx.fillRect(q.left, q.top, q.w, q.h);
			ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1; ctx.strokeRect(Math.round(q.left) + 0.5, Math.round(q.top) + 0.5, Math.max(1, Math.round(q.w) - 1), Math.max(1, Math.round(q.h) - 1));
		}
		if (hover) {
			ctx.strokeStyle = ink3;
			ctx.setLineDash([3, 3]);
			ctx.beginPath(); ctx.moveTo(Math.round(hover.px) + 0.5, top); ctx.lineTo(Math.round(hover.px) + 0.5, top + h); ctx.stroke();
			ctx.beginPath(); ctx.moveTo(left, Math.round(hover.py) + 0.5); ctx.lineTo(left + w, Math.round(hover.py) + 0.5); ctx.stroke();
			ctx.setLineDash([]);
			for (const m of hover.marks) { ctx.strokeStyle = paint(m.c); ctx.lineWidth = 1.5; ctx.strokeRect(m.x - 3.5, m.y - 3.5, 7, 7); }
		}
	}

	/** the readout came from a finger: it stays after the finger is lifted, until a tap elsewhere or Escape (ui/popover.ts) */
	let held = $state(false);
	const leave = () => { at = null; held = false; plan(); };
	$effect(() => { if (held) return keepOpen(() => [canvas], leave); });
	/** where the pointer is: the readout follows new data and new axes */
	let at: { x: number; y: number } | null = null;
	function read() {
		if (!frame || !at) { hover = null; return; }
		const mx = at.x, my = at.y;
		const f = frame;
		if (mx < f.left || mx > f.left + f.w || my < f.top || my > f.top + f.h) { hover = null; return; }
		const X = (v: number) => f.left + ((v - f.x0) / (f.x1 - f.x0)) * f.w;
		const Y = (v: number) => f.top + f.h - ((v - f.y0) / (f.y1 - f.y0)) * f.h;
		const Z = (v: number) => f.top + f.h - ((v - f.z0) / (f.z1 - f.z0)) * f.h;
		const lines: string[] = [];
		const marks: Array<{ x: number; y: number; c: string }> = [];
		let snap = mx, sy = my;
		series.forEach((s, k) => {
			if (s.quiet || s.cross) return;
			let best = -1, bd = Infinity;
			for (let i = 0; i < s.x.length; i++) {
				if (!okX(s.x[i]!) || !okY(s.y[i]!)) continue;
				const px = X(tx(s.x[i]!)), d = Math.abs(px - mx);
				if (px < f.left - 1 || px > f.left + f.w + 1) continue;
				if (d < bd) { bd = d; best = i; }
			}
			if (best >= 0 && bd < 40) {
				const px = X(tx(s.x[best]!)), py = (s.y2 ? Z : Y)(ty(s.y[best]!));
				if (!lines.length) { lines.push(`${xLabel}: ${tickLabel(Number(s.x[best]!.toPrecision(6)))}`); snap = px; sy = my; }
				const seen = py >= f.top - 1 && py <= f.top + f.h + 1;
				if (seen && !marks.length) sy = py;
				lines.push(`${s.name}: ${tickLabel(Number(s.y[best]!.toPrecision(6)))}`);
				const more = s.info?.(best);
				if (more) lines.push(more);
				if (seen) marks.push({ ...FRESH, x: px, y: py, c: colorOf(s, k) });
			}
		});
		hover = lines.length ? { px: snap, py: sy, lines, marks } : null;
	}

	onMount(() => {
		const ro = new ResizeObserver(() => { width = Math.max(60, cv.clientWidth); height = Math.max(60, cv.clientHeight); });
		ro.observe(cv);
		width = Math.max(60, cv.clientWidth);
		height = Math.max(60, cv.clientHeight);
		return () => { ro.disconnect(); cancelAnimationFrame(due); };
	});

	/** all changes of one frame are drawn together */
	let due = 0;
	function plan() { if (!due) due = requestAnimationFrame(() => { due = 0; draw(); }); }
	$effect(() => {
		void [series, logX, logY, width, height, xLabel, yLabel, y2Label, xMarks, xTicks, range, empty, live, shows, zoom.box];
		plan();
	});
	// another scale resets its axis, another content both; texts, so that new points alone reset nothing
	const ofX = $derived([viewKey, xLabel, logX].join('|')), ofY = $derived([viewKey, yLabel, logY].join('|'));
	$effect.pre(() => { void ofX; untrack(() => zoom.reset('x')); });
	$effect.pre(() => { void ofY; untrack(() => zoom.reset('y')); });
</script>

<div class="lp" bind:this={wrap} data-series={series.length}>
	{#if toggles || legend}
		<div class="bar">
			{#if toggles}
				<label data-tip="Logarithmic x axis (non-positive values are not drawn)"><input type="checkbox" bind:checked={logX} /> log x</label>
				<label data-tip="Logarithmic y axis (non-positive values are not drawn)"><input type="checkbox" bind:checked={logY} /> log y</label>
			{/if}
			{#if yTop}<span class="note">{yLabel}</span>{/if}
			<span class="grow"></span>
			{#if note}<span class="note">{note}</span>{/if}
			{#each series as s, k}{#if !s.quiet}<span class="key" class:unseen={s.unseen} aria-hidden={s.unseen} data-tip="{s.tip ?? s.name}{s.y2 ? '\n(right axis, dashed)' : ''}">{#if s.cross}<b style:color={colorOf(s, k)}>&#215;</b>{:else}<i class:dash={s.y2 || dashOf(s, k)} style:background={colorOf(s, k)}></i>{/if}{s.name}</span>{/if}{/each}
		</div>
	{/if}
	<div class="cv" bind:this={cv} role="img" aria-label={ariaLabel}>
		<canvas bind:this={canvas} style:width="{width}px" style:height="{height}px" style:cursor={zoom.cursor} {@attach zoom.on}></canvas>
		<!-- over the plot: it moves nothing when it comes -->
		{#if zoom.zoomed}<button class="reset" style:right="{(hasY2 ? 58 : 10) + 4}px" onclick={() => zoom.reset()} data-tip={ZOOM_TIP}>Reset</button>{/if}
		{#if hover && !tips.quiet}
			<div class="tip" bind:offsetWidth={tipW} style:left="{Math.max(0, Math.min(hover.px + 12, width - Math.max(190, tipW)))}px" style:top="{Math.max(0, Math.min(hover.py - 10, height - 16 * hover.lines.length - 10))}px">
				{#each hover.lines as l}<div>{l}</div>{/each}
			</div>
		{/if}
	</div>
</div>

<style>
	.lp { min-width: 0; width: 100%; height: 100%; display: flex; flex-direction: column; }
	.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 2px 4px 4px; color: var(--ink-3); font-size: 11px; flex: none; }
	.bar label { display: flex; align-items: center; gap: 4px; }
	.grow { flex: 1; }
	.note { color: var(--ink-3); }
	.key { display: inline-flex; align-items: center; gap: 4px; max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-2); }
	.key i { display: inline-block; width: 10px; height: 2px; flex: none; }
	.key.unseen { visibility: hidden; }
	.key b { font-size: 14px; line-height: 10px; }
	.key i.dash { width: 4px; box-shadow: 6px 0 0 0 currentColor; }
	.cv { position: relative; flex: 1; min-height: 0; }
	canvas { display: block; touch-action: pan-y; }
	.reset { position: absolute; top: 12px; height: 18px; padding: 0 6px; font-size: 11px; z-index: 1; }
	.tip { position: absolute; pointer-events: none; background: var(--surface); border: 1px solid var(--line); padding: 4px 6px; font-size: 11px; font-family: var(--mono); white-space: nowrap; max-width: 100%; box-sizing: border-box; overflow: hidden; text-overflow: ellipsis; z-index: 2; }
</style>
