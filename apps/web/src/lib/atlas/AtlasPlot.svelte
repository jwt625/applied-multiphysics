<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// All values of one property on one axis: each stored row is its own mark or line, with its ranges and uncertainty;
	// the value the simulations use is white and on top. Colours as in the line plots of the workbench.
	// Zoom: drag a box or along one axis, wheel over an axis (with Ctrl or Cmd in the drawing), pinch; Shift and drag
	// moves; double click shows all. A drag is not a click. The rules are in results/plot-zoom.ts.
	import { paint, token } from '../ui/palette';
	import { onMount } from 'svelte';
	import { atPixel, axisTicks, clipLine, dragBox, dragMode, limit, regionAt, shift, toPixel, toScale, wheelFactor, zoomAt, type Mode, type Range } from '../results/plot-zoom';
	import { DASH, drawMark, SIM_COLOR, type Mark } from './marks';
	import type { Series, Tip } from './view';
	import type { Row } from './types';

	interface Props {
		series: Series[];
		mark: (r: Row) => Mark;
		tip: (s: Series, at: [number, number] | null) => Tip;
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
		/** what is drawn: another text shows all values again */
		viewKey?: string;
		/** a part of an axis is shown */
		zoomed?: boolean;
	}
	let { series, mark, tip, xLabel, yLabel, logX, logY, label, focus = null, active = null, onpick, viewKey = '', zoomed = $bindable(false) }: Props = $props();

	let box: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let width = $state(300);
	let height = $state(200);
	let hover = $state<{ s: Series; x: number; y: number; at: [number, number] | null; tip: Tip } | null>(null);
	let tipH = $state(0);
	let tipW = $state(0);
	type View = { x0: number; x1: number; y0: number; y1: number; left: number; top: number; w: number; h: number };
	let frame: View | null = null;
	const TOP = 8, BOTTOM = 32;
	/** room for the labels of the y axis: grows when a strong zoom needs more digits */
	let left = 58;
	const RIGHT = 10;

	const ok = (v: number, log: boolean) => Number.isFinite(v) && (!log || v > 0);
	const px = (f: View, v: number) => toPixel([f.x0, f.x1], toScale(v, logX), f.left, f.w);
	const py = (f: View, v: number) => toPixel([f.y0, f.y1], toScale(v, logY), f.top, f.h, true);

	/** the range of each axis that shows all values */
	const home = $derived.by((): { x: Range; y: Range } | null => {
		let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
		const X = (v: number) => { if (ok(v, logX)) { x0 = Math.min(x0, toScale(v, logX)); x1 = Math.max(x1, toScale(v, logX)); } };
		const Y = (v: number) => { if (ok(v, logY)) { y0 = Math.min(y0, toScale(v, logY)); y1 = Math.max(y1, toScale(v, logY)); } };
		for (const s of series) { s.x.forEach(X); s.y.forEach(Y); s.xr?.forEach(X); s.yr?.forEach(Y); if (s.err) for (let i = 0; i < s.x.length; i++) s.err(i)?.forEach(Y); }
		if (!Number.isFinite(x0) || !Number.isFinite(y0)) return null;
		const pad = (a: number, b: number): Range => (a === b ? [a - (Math.abs(a) || 1) * 0.05, b + (Math.abs(b) || 1) * 0.05] : [a - (b - a) * 0.04, b + (b - a) * 0.04]);
		return { x: pad(x0, x1), y: pad(y0, y1) };
	});

	/** the part of each axis that is shown; null = all */
	let zx = $state.raw<Range | null>(null);
	let zy = $state.raw<Range | null>(null);
	const viewX = $derived(home && ((zx && limit(zx, home.x)) ?? home.x));
	const viewY = $derived(home && ((zy && limit(zy, home.y)) ?? home.y));
	// another scale resets its axis, another content both
	$effect.pre(() => { void [viewKey, logX]; zx = null; hover = null; });
	$effect.pre(() => { void [viewKey, logY]; zy = null; hover = null; });
	$effect(() => { zoomed = !!home && (viewX !== home.x || viewY !== home.y); });
	export function reset(which: Mode = 'both') { if (which !== 'y') zx = null; if (which !== 'x') zy = null; hover = null; }

	let drag = $state.raw<{ id: number; region: Mode; from: [number, number]; to: [number, number]; pan: { x: Range; y: Range } | null } | null>(null);
	const selecting = $derived(drag && !drag.pan ? dragMode(drag.region, drag.to[0] - drag.from[0], drag.to[1] - drag.from[1]) : null);
	/** where the pointer moved to last; a strip that scrolls under a resting pointer does not catch the wheel */
	let over = $state<Mode | null>(null);
	let dragged = false;

	function draw() {
		if (!canvas) return;
		const dpr = devicePixelRatio || 1, css = (n: string) => getComputedStyle(box).getPropertyValue(n).trim() || token(n);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, width, height);
		const h = Math.max(10, height - TOP - BOTTOM);
		ctx.font = '10px system-ui, sans-serif';
		const yt = viewY ? axisTicks(viewY, logY, Math.max(2, Math.floor(h / 40))) : [];
		left = Math.max(58, ...yt.map((t) => Math.ceil(ctx.measureText(t.text).width) + 22));
		const LEFT = left, w = Math.max(10, width - LEFT - RIGHT);
		ctx.fillStyle = css('--ink-3');
		ctx.textAlign = 'center';
		ctx.fillText(xLabel, LEFT + w / 2, height - 4);
		ctx.save(); ctx.translate(11, TOP + h / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(yLabel, 0, 0); ctx.restore();
		ctx.strokeStyle = css('--line');
		ctx.lineWidth = 1;
		ctx.strokeRect(LEFT + 0.5, TOP + 0.5, w, h);
		if (!viewX || !viewY) { frame = null; ctx.fillText('No positive values', LEFT + w / 2, TOP + h / 2); return; }
		const f = (frame = { x0: viewX[0], x1: viewX[1], y0: viewY[0], y1: viewY[1], left: LEFT, top: TOP, w, h });
		const xt = axisTicks(viewX, logX, Math.max(2, Math.floor(w / 70)));
		const ink = css('--ink-2'), grid = css('--hover');
		ctx.fillStyle = ink;
		let lastX = -Infinity;
		for (const t of xt) {
			const p = Math.round(px(f, t.v)) + 0.5, text = t.text, tw = ctx.measureText(text).width / 2 + 3;
			ctx.strokeStyle = grid; ctx.beginPath(); ctx.moveTo(p, TOP); ctx.lineTo(p, TOP + h); ctx.stroke();
			if (p - tw > lastX) { ctx.fillText(text, p, TOP + h + 12); lastX = p + tw; }
		}
		ctx.textAlign = 'right';
		let lastY = Infinity;
		for (const t of yt) {
			const p = Math.round(py(f, t.v)) + 0.5;
			ctx.strokeStyle = grid; ctx.beginPath(); ctx.moveTo(LEFT, p); ctx.lineTo(LEFT + w, p); ctx.stroke();
			if (p < lastY - 10) { ctx.fillText(t.text, LEFT - 4, p + 3); lastY = p; }
		}
		ctx.save(); ctx.beginPath(); ctx.rect(LEFT, TOP, w, h); ctx.clip();
		const on = (hover ? (hover.s.row.twin ?? hover.s.row.id) : null) ?? active;
		const one = (s: Series) => {
			const r = s.row, sim = r.lib === 'default', m = mark(r), color = paint(sim ? SIM_COLOR : m.color), strong = r.id === on;
			ctx.globalAlpha = focus !== null && !sim && m.key !== focus ? 0.12 : 1;
			ctx.strokeStyle = color;
			// bars run along an axis: far ends are drawn just outside the frame
			const near = (v: number, lo: number, size: number) => Math.min(lo + size + 20, Math.max(lo - 20, v));
			const seg = (ax: number, ay: number, bx: number, by: number, cap: 'x' | 'y') => {
				const x0 = near(ax, LEFT, w), x1 = near(bx, LEFT, w), y0 = near(ay, TOP, h), y1 = near(by, TOP, h);
				ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
				if (cap === 'x') { ctx.moveTo(x0, y0 - 3); ctx.lineTo(x0, y0 + 3); ctx.moveTo(x1, y1 - 3); ctx.lineTo(x1, y1 + 3); }
				else { ctx.moveTo(x0 - 3, y0); ctx.lineTo(x0 + 3, y0); ctx.moveTo(x1 - 3, y1); ctx.lineTo(x1 + 3, y1); }
				ctx.stroke();
			};
			const lowY = (v: number) => (ok(v, logY) ? py(f, v) : TOP + h + 5);
			if (s.constant) { if (!ok(s.y[0]!, logY)) return; ctx.lineWidth = strong ? 3 : 2; const y = py(f, s.y[0]!); ctx.beginPath(); ctx.moveTo(LEFT, y); ctx.lineTo(LEFT + w, y); ctx.stroke(); return; }
			if (s.line) {
				const seen = s.x.flatMap((x, i) => (inside(f, x, s.y[i]!) ? i : []));
				// uncertainty of a curve: bars at up to 12 of its points
				if (s.err && !sim) { ctx.lineWidth = 1; const here = s.x.flatMap((x, i) => (ok(x, logX) && inX(f, x) ? i : [])), step = Math.max(1, Math.ceil(here.length / 12)); for (let k = 0; k < here.length; k += step) { const i = here[k]!, b = s.err(i); if (b) { const x = px(f, s.x[i]!); seg(x, lowY(b[0]), x, lowY(b[1]), 'y'); } } }
				ctx.lineWidth = strong ? 3 : sim ? 2 : 1.5;
				ctx.setLineDash(sim ? [] : DASH[r.status]);
				ctx.beginPath();
				// each piece is cut at the frame, so a curve without a stored point in view is still drawn
				let a = NaN, b = NaN, pen = false;
				s.x.forEach((v, i) => {
					if (!ok(v, logX) || !ok(s.y[i]!, logY)) { a = NaN; pen = false; return; }
					const x = px(f, v), y = py(f, s.y[i]!), c = Number.isNaN(a) ? null : clipLine(f, a, b, x, y);
					if (c) { if (!pen || c[0] !== a || c[1] !== b) ctx.moveTo(c[0], c[1]); ctx.lineTo(c[2], c[3]); }
					pen = !!c && c[2] === x && c[3] === y;
					a = x; b = y;
				});
				ctx.stroke();
				ctx.setLineDash([]);
				// the stored points of a long curve too, once a zoom sets them apart
				if (!sim && seen.length <= 25 && (s.x.length <= 25 || Math.abs(px(f, s.x[seen.at(-1)!]!) - px(f, s.x[seen[0]!]!)) >= 14 * (seen.length - 1))) for (const i of seen) drawMark(ctx, px(f, s.x[i]!), py(f, s.y[i]!), m.shape, r.status, color, 2.6);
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
		if (hover?.at && inside(f, hover.at[0], hover.at[1])) { ctx.strokeStyle = paint(SIM_COLOR); ctx.lineWidth = 1; ctx.strokeRect(hover.x - 4, hover.y - 4, 8, 8); }
		if (drag && selecting) {
			const q = dragBox(f, selecting, drag.from, drag.to);
			ctx.fillStyle = css('--border'); ctx.fillRect(q.left, q.top, q.w, q.h);
			ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1; ctx.strokeRect(Math.round(q.left) + 0.5, Math.round(q.top) + 0.5, Math.max(1, Math.round(q.w) - 1), Math.max(1, Math.round(q.h) - 1));
		}
		ctx.restore();
	}
	const inX = (f: View, x: number, m = 4) => { const p = px(f, x); return p >= f.left - m && p <= f.left + f.w + m; };
	const inY = (f: View, y: number, m = 4) => { const p = py(f, y); return p >= f.top - m && p <= f.top + f.h + m; };
	const inside = (f: View, x: number, y: number) => ok(x, logX) && ok(y, logY) && inX(f, x) && inY(f, y);

	/** nearest mark or line within 14 px; of a line the nearest stored point is reported */
	function nearest(mx: number, my: number): { s: Series; i: number; d: number } | null {
		const f = frame;
		if (!f || mx < f.left - 4 || mx > f.left + f.w + 4 || my < TOP - 4 || my > TOP + f.h + 4) return null;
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
				if (x >= f.left - 4 && x <= f.left + f.w + 4 && y >= f.top - 4 && y <= f.top + f.h + 4) take(s, i, s.line ? d + 1 : d);
				if (!Number.isNaN(a)) {
					const L = (x - a) ** 2 + (y - b) ** 2, t = L ? Math.max(0, Math.min(1, ((mx - a) * (x - a) + (my - b) * (y - b)) / L)) : 0;
					take(s, t < 0.5 ? i - 1 : i, Math.hypot(a + t * (x - a) - mx, b + t * (y - b) - my) + 1.5);
				}
				a = x; b = y;
			}
		}
		return best.s ? { s: best.s, i: best.i, d: best.d } : null;
	}
	const place = (e: { clientX: number; clientY: number }): [number, number] => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
	function point(mx: number, my: number) {
		const n = nearest(mx, my);
		if (!n || !frame) { hover = null; return; }
		const at: [number, number] | null = n.i < 0 ? null : [n.s.x[n.i]!, n.s.y[n.i]!];
		// the box is beside the point, or beside the pointer when the nearest stored point is out of view
		const seen = at && inside(frame, at[0], at[1]);
		hover = { s: n.s, at, x: seen ? px(frame, at[0]) : mx, y: seen ? py(frame, at[1]) : at ? my : py(frame, n.s.y[0]!), tip: tip(n.s, at) };
	}
	function down(e: PointerEvent) {
		const at = place(e), region = frame && regionAt(frame, ...at);
		dragged = false;
		if (e.pointerType !== 'touch' && e.button === 0 && region && viewX && viewY) {
			canvas.setPointerCapture(e.pointerId);
			drag = { id: e.pointerId, region, from: at, to: at, pan: e.shiftKey ? { x: viewX, y: viewY } : null };
		}
		point(...at);
	}
	function move(e: PointerEvent) {
		const at = place(e);
		if (e.movementX || e.movementY) over = frame && regionAt(frame, ...at);
		if (!drag || drag.id !== e.pointerId || !frame || !home) { if (!pinch) point(...at); return; }
		drag = { ...drag, to: at };
		if (dragMode(drag.region, at[0] - drag.from[0], at[1] - drag.from[1])) dragged = true;
		if (!dragged) return;
		hover = null;
		if (!drag.pan) return;
		const { x, y } = drag.pan;
		if (drag.region !== 'y') zx = shift(x, ((drag.from[0] - at[0]) / frame.w) * (x[1] - x[0]), home.x);
		if (drag.region !== 'x') zy = shift(y, ((at[1] - drag.from[1]) / frame.h) * (y[1] - y[0]), home.y);
	}
	function up(e: PointerEvent) {
		if (!drag || drag.id !== e.pointerId) return;
		if (selecting && frame && home) {
			const f = frame, q = dragBox(f, selecting, drag.from, drag.to), x: Range = [f.x0, f.x1], y: Range = [f.y0, f.y1];
			if (selecting !== 'y') zx = limit([atPixel(x, q.left, f.left, f.w), atPixel(x, q.left + q.w, f.left, f.w)], home.x);
			if (selecting !== 'x') zy = limit([atPixel(y, q.top + q.h, f.top, f.h, true), atPixel(y, q.top, f.top, f.h, true)], home.y);
		}
		drag = null;
	}
	/** both axes about a place in px, or one of them */
	function zoom(which: Mode, at: [number, number], k: number) {
		const f = frame;
		if (!f || !home) return;
		if (which !== 'y') zx = zoomAt([f.x0, f.x1], atPixel([f.x0, f.x1], at[0], f.left, f.w), k, home.x);
		if (which !== 'x') zy = zoomAt([f.y0, f.y1], atPixel([f.y0, f.y1], at[1], f.top, f.h, true), k, home.y);
		hover = null;
	}
	function wheel(e: WheelEvent) {
		const at = place(e), region = frame && regionAt(frame, ...at), keys = e.ctrlKey || e.metaKey;
		// the wheel in the drawing scrolls the page, and so does one that began elsewhere
		if (!region || !e.cancelable || drag || (region === 'both' ? !keys : region !== over && !keys)) return;
		const k = wheelFactor(e.deltaY, e.deltaMode, e.ctrlKey);
		if (k > 1 && !zoomed && !keys) return;
		e.preventDefault();
		zoom(region, at, k);
	}
	// two fingers: zoom about their middle. One finger scrolls the page (touch-action) or shows the values
	let pinch: { d: number; at: [number, number] } | null = null;
	function touch(e: TouchEvent) {
		if (e.touches.length !== 2) { pinch = null; return; }
		if (e.cancelable) e.preventDefault();
		const [a, b] = [place(e.touches[0]!), place(e.touches[1]!)], now = { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as [number, number] };
		if (pinch) zoom('both', now.at, pinch.d / now.d);
		pinch = now;
		dragged = true;
	}
	const cursor = $derived(drag?.pan ? 'grabbing' : (drag?.region ?? over) === 'x' ? 'ew-resize' : (drag?.region ?? over) === 'y' ? 'ns-resize' : hover ? 'pointer' : 'crosshair');

	onMount(() => {
		const size = () => { width = Math.max(60, box.clientWidth); height = Math.max(60, box.clientHeight); };
		const ro = new ResizeObserver(size);
		ro.observe(box);
		size();
		// not passive: these stop the page from moving while the plot zooms
		canvas.addEventListener('wheel', wheel, { passive: false });
		canvas.addEventListener('touchstart', touch, { passive: false });
		canvas.addEventListener('touchmove', touch, { passive: false });
		return () => ro.disconnect();
	});
	$effect(() => { void [series, mark, xLabel, yLabel, logX, logY, focus, active, width, height, hover, viewX, viewY, drag, selecting]; draw(); });
</script>

<svelte:window onpointerdown={(e) => { if (hover && !box.contains(e.target as Node)) hover = null; }} />
<div class="plot" bind:this={box} role="img" aria-label={label}>
	<canvas bind:this={canvas} style:cursor style:width="{width}px" style:height="{height}px" onpointermove={move} onpointerdown={down} onpointerup={up}
		onpointercancel={() => { drag = null; hover = null; }} onpointerleave={(e) => { if (e.pointerType !== 'touch') { hover = null; over = null; } }} ontouchend={() => (pinch = null)} ontouchcancel={() => (pinch = null)}
		onclick={() => { if (hover && !dragged) onpick?.(hover.s.row); }} ondblclick={(e) => { const at = frame && regionAt(frame, ...place(e)); if (at && !dragged) reset(at); }}></canvas>
	{#if hover}
		<div class="tip" bind:clientHeight={tipH} bind:clientWidth={tipW} style:left="{Math.max(4, hover.x + 14 + tipW + 2 > width ? hover.x - tipW - 16 : hover.x + 14)}px" style:top="{Math.min(Math.max(4, hover.y - tipH / 2), height - tipH - 4)}px">
			{#each hover.tip.lines as [k, v], i (i)}<div class="k">{k}</div><div class:v={i === 0}>{v}</div>{/each}
			{#if hover.tip.source || hover.tip.used}<div class="src">{hover.tip.source}{#if hover.tip.used}<span class="tag used">used in simulations</span>{/if}</div>{/if}
		</div>
	{/if}
</div>

<style>
	.plot { position: relative; width: 100%; height: 100%; min-width: 0; }
	canvas { display: block; position: absolute; left: 0; top: 0; touch-action: pan-y; }
	.tip { position: absolute; z-index: 20; pointer-events: none; display: grid; grid-template-columns: max-content 1fr; gap: 1px 8px; width: max-content; white-space: nowrap; padding: 5px 7px; background: var(--pop); border: 1px solid var(--border); font-size: 11px; line-height: 1.35; box-shadow: 0 2px 8px var(--shadow); }
	.k { color: var(--ink-3); }
	.v { color: var(--ink); font-weight: 600; }
	.src { grid-column: 1 / -1; display: flex; gap: 8px; align-items: center; color: var(--ink-2); }
</style>
