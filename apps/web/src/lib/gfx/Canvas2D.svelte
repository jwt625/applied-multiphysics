<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// 2D graphics canvas: WebGL2 layered field renderer (renderer2d.ts), pan (drag), wheel zoom at the cursor, fit,
	// hover probe in world coordinates, click pick (a press released within 4 px: probe table, DevLog-020), and
	// draggable handles (SVG overlay) for direct manipulation. The canvas fills its container absolutely, so nothing in
	// the page can shift or resize it except the container itself.
	// Results (DevLog-027): a draw tool ('line': press-drag-release, 'point': click) reports world points instead of
	// panning; overlays for coloured boundary lines (plot2d line item), arrows (arrow surface) and dataset guides (cut
	// lines and cut points, dashed, labelled).
	import { token } from '../ui/palette';
	import { onMount, untrack, type Snippet } from 'svelte';
	import type { Over } from './DrawLayer.svelte';
	import { Renderer2D, type Layer2D, type Strokes2D, type View2D } from './renderer2d';
	import { grabCanvas, registerCapture } from './capture';
	import { axisLabel, axisMargin, niceTicks, fmtEng } from './ticks';
	import { unitLabel } from './units';
	import { placeLabels } from './labels';
	import type { EdgeTag } from '../play/conditions';

	export interface Handle {
		id: string;
		/** world position (m) */
		x: number;
		y: number;
		tip: string;
		/** drag constrained to an axis: 'x', 'y' or 'radial' about (cx, cy) */
		axis?: 'x' | 'y' | 'xy' | 'radial';
		cx?: number;
		cy?: number;
		/** radius ring drawn about (cx, cy) for radial handles */
		ring?: number;
		/** it cannot be moved: why */
		off?: string;
	}

	let {
		layers,
		strokes = null,
		bbox,
		background = token('--bg'),
		fitKey = 0,
		handles = [],
		onhover,
		onpick,
		onhandle,
		onframe,
		lines = null,
		hiLines = null,
		markers = [],
		padRight = 0,
		padTop = 0,
		axisRoom = false,
		toolbar = 24,
		flow = null,
		frameKey = '',
		draw = null,
		ondraw,
		colorLines = [],
		arrows = null,
		guides = [],
		axes = 'none',
		axesBox = null,
		axisNames = ['x', 'y'],
		lu = { unit: 'm', f: 1 },
		boxes = [],
		selLines = null,
		hovLines = null,
		dots = [],
		onpoint,
		tags = [],
		barLines = null,
		over,
		under
	}: {
		/** drawn over the picture, such as a shape under way (DrawLayer.svelte) */
		over?: Snippet<[Over]>;
		/** drawn in the picture below its axes, as SVG (DrawGrid.svelte) */
		under?: Snippet<[Over]>;
		/** conditions written beside their edges (Play) */
		tags?: readonly EdgeTag[];
		/** segments drawn as a thick line (heaters) */
		barLines?: Float64Array | null;
		/** selected boundaries, and the one under the cursor */
		selLines?: Float64Array | null;
		hovLines?: Float64Array | null;
		/** highlighted, selected and hovered points, m */
		dots?: Array<{ x: number; y: number; color: string; tip?: string | undefined }>;
		/** the cursor and clicks at a point in m; px = m per px */
		onpoint?: (e: { kind: 'move' | 'click' | 'out'; x: number; y: number; px: number; shift: boolean; touch: boolean }) => void;
		/** frame axes along the model box (ticks in the length unit), a scale bar, or nothing (DevLog-052) */
		axes?: 'axes' | 'scale' | 'none';
		/** model box the axes follow (m); clamped to the visible area */
		axesBox?: [number, number, number, number] | null;
		/** axis names (x, y; r, z for axisymmetric models) */
		axisNames?: [string, string];
		/** display length unit: value in the unit = f times the value in m */
		lu?: { unit: string; f: number };
		/** dashed rectangles with a label (e.g. the inner edge of a PML), world m */
		boxes?: Array<{ x0: number; y0: number; x1: number; y1: number; label: string; tip: string }>;
		/** draw tool: 'line' = press-drag-release reports both ends, 'point' = a click reports the point; no pan */
		draw?: 'line' | 'point' | null;
		ondraw?: (p0: { x: number; y: number }, p1: { x: number; y: number } | null) => void;
		/** boundary segments x0 y0 x1 y1 (m) per colour */
		colorLines?: Array<{ segs: Float64Array; color: string }>;
		/** arrows x y vx vy (m) */
		arrows?: Float64Array | null;
		/** dataset guides: a cut line (seg) or cut point (pt), world m */
		guides?: Array<{ id: string; seg?: [number, number, number, number]; pt?: [number, number]; label: string; tip: string; on?: boolean }>;
		/** flux / stream lines: segments x0, y0, x1, y1 and direction marks x, y, dx, dy (m) */
		flow?: { segs: Float64Array; arrows: Float64Array } | null;
		/** extra px kept free at the top on phones (an overlay such as the Play headline) when fitting */
		padTop?: number;
		/** keep room for the y axis left of the model when fitting */
		axisRoom?: boolean;
		/** height of the toolbar over the top of the canvas (it wraps in narrow windows), px */
		toolbar?: number;
		/** a change re-frames the view to `bbox` with an eased camera move (ROI / All, ROI after a drag) */
		frameKey?: string;
		/** labelled point markers (e.g. the peak of the drawn field), world coordinates */
		markers?: Array<{ x: number; y: number; label: string; tip: string; kind?: 'probe' }>;
		layers: Layer2D[];
		/** outline and arrows drawn by WebGL with the layers (moving or repeated views) */
		strokes?: Strokes2D[] | null;
		/** segments x0, y0, x1, y1 (m) drawn as an outline overlay (geometry boundaries) */
		lines?: Float64Array | null;
		/** highlighted segments (navigation highlight) */
		hiLines?: Float64Array | null;
		/** px reserved on the right (colorbar) and top (toolbar) when fitting */
		padRight?: number;
		bbox: [number, number, number, number] | null;
		background?: string;
		fitKey?: number;
		handles?: Handle[];
		onhover?: (p: { x: number; y: number } | null, px?: number) => void;
		/** click (press and release within 4 px, no handle): world point in m */
		onpick?: (p: { x: number; y: number }) => void;
		/** px = m per px */
		onhandle?: (id: string, x: number, y: number, phase: 'move' | 'end', px: number) => void;
		onframe?: (ms: number) => void;
	} = $props();

	let host: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let r: Renderer2D | null = null;
	let failed = $state('');
	let w = $state(1);
	let h = $state(1);
	let view = $state<View2D>({ cx: 0, cy: 0, scale: 1 });
	let fittedKey = -1;
	/** the user panned or zoomed since the last fit: a container resize then keeps the view (else it re-fits) */
	let userMoved = false;
	let fittedBox: [number, number, number, number] | null = null;
	/** the drawing starts here: toolbar (6 px from the top), gap, one line for the name of the y axis */
	const roof = $derived(toolbar + 28);
	let raf = 0;

	// eased camera (DevLog-015): log-scale zoom and linear pan over EASE_MS; any pan or wheel stops it
	const EASE_MS = 380;
	let anim = 0;
	function animateTo(t: View2D) {
		cancelAnimationFrame(anim);
		const a = { ...view }, t0 = performance.now();
		const step = (now: number) => {
			const k = Math.min(1, (now - t0) / EASE_MS), e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
			view = { cx: a.cx + (t.cx - a.cx) * e, cy: a.cy + (t.cy - a.cy) * e, scale: a.scale * (t.scale / a.scale) ** e };
			if (k < 1) anim = requestAnimationFrame(step);
		};
		anim = requestAnimationFrame(step);
	}

	function fitted(box: [number, number, number, number]): View2D {
		const [x0, y0, x1, y1] = box;
		// room for the axis names above and below the model (the same in every view, so a change of view does not move it);
		// desktop: colorbar on the right; phones (<= 760 px): horizontal colorbar at the bottom
		const narrow = typeof window !== 'undefined' && window.innerWidth <= 760;
		const pr = !narrow && w > 2 * padRight ? padRight : 0, pl = axisRoom && w > 240 ? 46 : 0, pt = Math.min(0.4 * h, narrow && toolbar ? Math.max(64 + padTop, roof) : roof), pb = 62;
		const aw = Math.max(1, w - pr - pl - 8), ah = Math.max(1, h - pt - pb);
		const scale = Math.min((0.94 * aw) / Math.max(1e-30, x1 - x0), (0.94 * ah) / Math.max(1e-30, y1 - y0));
		// centre of the free area (left of the colorbar, below the toolbar)
		const dx = (pr - pl - 8) / 2 / scale, dy = (pt - pb) / 2 / scale;
		return { cx: (x0 + x1) / 2 + dx, cy: (y0 + y1) / 2 + dy, scale };
	}
	function fit(ease = false) {
		// a hidden pane has no size: it is fitted when it is shown (resize below)
		if (!bbox || w <= 1) return;
		userMoved = false;
		fittedBox = bbox;
		const t = fitted(bbox);
		if (ease && Number.isFinite(view.scale) && view.scale > 0) animateTo(t);
		else { cancelAnimationFrame(anim); view = t; }
	}

	export function fitView() { fit(true); }
	/** the view as fractions of a box and a size relative to that box fitted (the inverse of `fit`) */
	export function look(b: [number, number, number, number]): { at: [number, number]; zoom: number } {
		const v = { ...view }, own = untrack(() => userMoved), ref = fitted(b);
		userMoved = own;
		const zoom = v.scale / ref.scale;
		return { at: [(v.cx - (ref.cx - (b[0] + b[2]) / 2) / zoom - b[0]) / (b[2] - b[0] || 1), (v.cy - (ref.cy - (b[1] + b[3]) / 2) / zoom - b[1]) / (b[3] - b[1] || 1)], zoom };
	}

	const toWorld = (px: number, py: number) => ({ x: view.cx + (px - w / 2) / view.scale, y: view.cy - (py - h / 2) / view.scale });
	const toPx = (x: number, y: number) => ({ px: w / 2 + (x - view.cx) * view.scale, py: h / 2 - (y - view.cy) * view.scale });

	// handle size: 12 px with a mouse, 26 px on touch-sized screens (audit M3)
	const hs = $derived(typeof window !== 'undefined' && window.innerWidth <= 760 ? 26 : 12);

	const pathOf = (L: Float64Array | null) => {
		if (!L || !L.length) return '';
		const v = view;
		let d = '';
		const lines = L;
		for (let i = 0; i < lines.length; i += 4) {
			const a = { px: w / 2 + (lines[i]! - v.cx) * v.scale, py: h / 2 - (lines[i + 1]! - v.cy) * v.scale };
			const b = { px: w / 2 + (lines[i + 2]! - v.cx) * v.scale, py: h / 2 - (lines[i + 3]! - v.cy) * v.scale };
			d += `M${a.px.toFixed(1)} ${a.py.toFixed(1)}L${b.px.toFixed(1)} ${b.py.toFixed(1)}`;
		}
		return d;
	};
	const linePath = $derived(pathOf(lines));
	const flowPath = $derived(pathOf(flow?.segs ?? null));
	const flowMarks = $derived.by(() => {
		const A = flow?.arrows;
		if (!A || !A.length) return '';
		let d = '';
		for (let i = 0; i < A.length; i += 4) {
			const p = toPx(A[i]!, A[i + 1]!), dx = A[i + 2]!, dy = -A[i + 3]!;
			const s = 5, bx = p.px - dx * s, by = p.py - dy * s;
			d += `M${(bx - dy * 3.5).toFixed(1)} ${(by + dx * 3.5).toFixed(1)}L${(p.px + dx * 2).toFixed(1)} ${(p.py + dy * 2).toFixed(1)}L${(bx + dy * 3.5).toFixed(1)} ${(by - dx * 3.5).toFixed(1)}`;
		}
		return d;
	});
	const barPath = $derived(pathOf(barLines));
	const hiPath = $derived(pathOf(hiLines)), selPath = $derived(pathOf(selLines)), hovPath = $derived(pathOf(hovLines));

	function schedule() {
		if (raf) return;
		raf = requestAnimationFrame(() => {
			raf = 0;
			if (!r) return;
			const t0 = performance.now();
			r.resize(w, h, devicePixelRatio || 1);
			r.draw({ view, background, layers, strokes: strokes ?? [] });
			onframe?.(performance.now() - t0);
		});
	}

	onMount(() => {
		r = Renderer2D.create(canvas);
		if (!r) failed = 'WebGL2 is not available in this browser';
		const ro = new ResizeObserver(() => {
			const b = host.getBoundingClientRect();
			// a hidden pane (phone) has no size: the picture keeps the one it had, and with it the zoom
			if (!b.width || !b.height) return;
			const changed = Math.abs(b.width - w) > 1 || Math.abs(b.height - h) > 1;
			w = Math.max(1, b.width);
			h = Math.max(1, b.height);
			// e.g. the agent column opens: re-fit unless the user has moved the view (audit S5)
			if (changed && fittedKey !== -1 && !userMoved) fit(false);
		});
		ro.observe(host);
		const unreg = registerCapture(() => (r ? grabCanvas(canvas, () => r!.draw({ view, background, layers, strokes: strokes ?? [] })) : null), (use) => { if (!r) return false; r.draw({ view, background, layers, strokes: strokes ?? [] }); use(canvas); return true; });
		return () => {
			unreg();
			ro.disconnect();
			cancelAnimationFrame(raf);
			cancelAnimationFrame(anim);
			r?.dispose();
			r = null;
		};
	});

	// fit on the first mesh and on requests, and when the model outgrows the fitted box or shrinks to less than half of it
	// (a new shape); a view the user has moved, and a model under a dragged handle, stay where they are
	$effect(() => {
		const b = bbox, f = fittedBox;
		if (!b || !f || w <= 1 || userMoved || drag) return;
		const size = Math.max(f[2] - f[0], f[3] - f[1]), out = Math.max(f[0] - b[0], f[1] - b[1], b[2] - f[2], b[3] - f[3]);
		if (out > 0.05 * size || Math.max(b[2] - b[0], b[3] - b[1]) < 0.5 * size) untrack(() => fit(true));
	});
	let framed: string | null = null;
	$effect(() => {
		if (bbox && w > 1 && fittedKey !== fitKey) {
			const first = fittedKey === -1;
			fittedKey = fitKey;
			framed = frameKey;
			untrack(() => fit(!first));
		}
	});
	// the toolbar got another row (or lost one): keep the model clear of it, unless the user has moved the view
	$effect(() => { void roof; untrack(() => { if (framed !== null && !userMoved) fit(true); }); });
	$effect(() => {
		if (bbox && w > 1 && framed !== null && frameKey !== framed) {
			framed = frameKey;
			untrack(() => fit(true));
		}
	});

	$effect(() => {
		void layers; void strokes; void view; void w; void h; void background;
		schedule();
	});

	let drag = $state.raw<{ kind: 'pan'; x: number; y: number; cx: number; cy: number; moved: boolean } | { kind: 'handle'; h: Handle } | { kind: 'draw'; p0: { x: number; y: number }; p1: { x: number; y: number } } | null>(null);
	const colorPaths = $derived(colorLines.map((c) => ({ d: pathOf(c.segs), color: c.color })));
	const arrowPath = $derived.by(() => {
		const A = arrows;
		if (!A || !A.length) return '';
		let d = '';
		for (let i = 0; i < A.length; i += 4) {
			const a = toPx(A[i]!, A[i + 1]!), b = toPx(A[i]! + A[i + 2]!, A[i + 1]! + A[i + 3]!);
			const dx = b.px - a.px, dy = b.py - a.py, L = Math.hypot(dx, dy);
			if (L < 0.5) continue;
			const ux = dx / L, uy = dy / L, hl = Math.min(6, 0.35 * L);
			d += `M${a.px.toFixed(1)} ${a.py.toFixed(1)}L${b.px.toFixed(1)} ${b.py.toFixed(1)}M${(b.px - hl * ux - 0.5 * hl * uy).toFixed(1)} ${(b.py - hl * uy + 0.5 * hl * ux).toFixed(1)}L${b.px.toFixed(1)} ${b.py.toFixed(1)}L${(b.px - hl * ux + 0.5 * hl * uy).toFixed(1)} ${(b.py - hl * uy - 0.5 * hl * ux).toFixed(1)}`;
		}
		return d;
	});
	/** a label next to a point, kept inside the canvas (flipped to the left near the right edge; 10 px mono) */
	function sideLabel(px: number, py: number, text: string): { x: number; y: number; anchor: 'start' | 'end' } {
		const tw = 6.1 * text.length;
		const right = px + 6 + tw <= w - 4;
		return { x: right ? px + 6 : px - 6, y: Math.max(12, Math.min(h - 6, py - 4)), anchor: right ? 'start' : 'end' };
	}
	/** label box of each marker, null outside the picture */
	const markerBoxes = $derived(placeLabels(markers.map((mk) => {
		const p = toPx(mk.x, mk.y);
		return { px: Math.round(p.px) + 0.5, py: Math.round(p.py) + 0.5, label: mk.label };
	}), w, h, toolbar + 16));
	/** label of each cut line and cut point; one that would cover a marker label or an earlier one moves above it */
	const guideLabels = $derived.by(() => {
		const out: Array<{ x: number; y: number; anchor: 'start' | 'end' }> = [], used: Array<[number, number, number, number]> = [];
		for (const b of markerBoxes) if (b) used.push([b.lx, b.lx + b.tw, b.ly, b.ly + b.th]);
		for (const g of guides) {
			const q = g.seg ? toPx(g.seg[2], g.seg[3]) : g.pt ? toPx(g.pt[0], g.pt[1]) : null;
			const t = q ? sideLabel(q.px, q.py, g.label) : { x: 0, y: 0, anchor: 'start' as const };
			const tw = 6.1 * g.label.length, x0 = t.anchor === 'start' ? t.x : t.x - tw;
			for (let k = 0; q && k <= used.length; k++) {
				const hit = used.find(([a, b, y0, y1]) => x0 < b && x0 + tw > a && t.y - 8 < y1 && t.y + 2 > y0);
				if (!hit) break;
				t.y = hit[2] - 3;
			}
			if (q) used.push([x0, x0 + tw, t.y - 8, t.y + 2]);
			out.push(t);
		}
		return out;
	});
	/** frame axes: an x axis under and a y axis left of the model box, clamped into the visible area, nice ticks */
	const axisDraw = $derived.by(() => {
		if (axes !== 'axes' || !axesBox || w < 80 || h < 80) return null;
		const [x0, y0, x1, y1] = axesBox;
		const a = toPx(x0, y0), b = toPx(x1, y1);
		const top = Math.min(0.4 * h, roof), bot = h - 56, rgt = w - 10;
		const ya = Math.min(bot, Math.max(top + 20, a.py + 6)), py0 = Math.min(ya, a.py), py1 = Math.max(top, b.py);
		const wy0 = toWorld(0, py0).y, wy1 = toWorld(0, py1).y;
		const ty = niceTicks(wy0 * lu.f, wy1 * lu.f, Math.max(2, Math.floor((py0 - py1) / 50))).map((v) => ({ v: axisLabel(v), p: toPx(0, v / lu.f).py }));
		const xa = Math.max(axisMargin(ty.map((t) => t.v)), Math.min(rgt - 20, a.px - 6)), px0 = Math.max(xa, a.px), px1 = Math.min(rgt, b.px);
		if (px1 - px0 < 20 || py0 - py1 < 20) return null;
		const wx0 = toWorld(px0, 0).x, wx1 = toWorld(px1, 0).x;
		const tx = niceTicks(wx0 * lu.f, wx1 * lu.f, Math.max(2, Math.floor((px1 - px0) / 80))).map((v) => ({ v: axisLabel(v), p: toPx(v / lu.f, 0).px }));
		return { ya, xa, px0, px1, py0, py1, tx, ty };
	});
	/** scale bar: a 1-2-5 length near 100 px, bottom right */
	const scaleBar = $derived.by(() => {
		if (axes !== 'scale' || !(view.scale > 0) || w < 120) return null;
		const want = 100 / view.scale, e = 10 ** Math.floor(Math.log10(want));
		const L = [1, 2, 5, 10].map((k) => k * e).reduce((p, q) => (Math.abs(q * view.scale - 100) < Math.abs(p * view.scale - 100) ? q : p));
		const px = L * view.scale, eng = fmtEng(L, 'm', 3);
		return { x0: w - 16 - px, x1: w - 16, y: h - 50, label: `${eng.num} ${unitLabel(eng.unit)}` };
	});

	/** conditions beside their edges: outside the edge, upright edges with turned text; `far` ones stay at the rim */
	const tagAt = $derived.by(() => { const placed: Array<{ x: number; y: number; bw: number; bh: number }> = [], grips = hs > 12 ? handles.map((d) => { const q = toPx(d.x, d.y); return { x: q.px - hs / 2, y: q.py - hs / 2, bw: hs, bh: hs }; }) : []; return tags.flatMap((t) => {
		const p = toPx(t.x, t.y), tw = 6.1 * t.text.length + 8, up = t.side === 'l' || t.side === 'r', body = t.id.startsWith('body:');
		const bw = up && !body ? 15 : tw, bh = up && !body ? tw : 15;
		let x = t.side === 'l' ? p.px - 4 - bw : t.side === 'r' ? p.px + (body ? 14 : 4) : p.px - bw / 2, y = t.side === 't' ? p.py - 4 - bh : t.side === 'b' ? p.py + 4 : p.py - bh / 2;
		const top = roof - 22 + padTop, x1 = w - 4 - bw, y1 = h - 26 - bh;
		if (t.far) { x = Math.min(x1, Math.max(4, x)); y = Math.min(y1, Math.max(top, y)); }
		else if (p.px < 0 || p.px > w || p.py < 0 || p.py > h) return [];
		// a label moves outwards where it would cover another one, or lie under a handle of touch size
		const hit = () => [...placed, ...grips].some((q) => x < q.x + q.bw && q.x < x + bw && y < q.y + q.bh && q.y < y + bh);
		if (!t.far && !body) for (let i = 0; i < 2 && hit(); i++) { if (up) x += t.side === 'l' ? -15 : 15; else y += t.side === 't' ? -15 : 15; }
		// no room outside: the label moves onto the edge's own side of the picture instead of being cut
		x = Math.min(x1, Math.max(2, x)); y = Math.min(y1, Math.max(top, y));
		placed.push({ x, y, bw, bh });
		return [{ t, x, y, bw, bh, turn: up && !body }];
	}); });

	function down(e: PointerEvent) {
		if (e.button !== 0) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		if (draw) {
			const b = host.getBoundingClientRect(), p = toWorld(e.clientX - b.left, e.clientY - b.top);
			drag = { kind: 'draw', p0: p, p1: p };
			return;
		}
		drag = { kind: 'pan', x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy, moved: false };
	}
	function handleDown(e: PointerEvent, hd: Handle) {
		if (hd.off) return;
		e.stopPropagation();
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		drag = { kind: 'handle', h: hd };
	}
	/** let go of a handle without an end of the drag; false = none is held */
	export function letGo(): boolean { if (drag?.kind !== 'handle') return false; drag = null; return true; }
	function move(e: PointerEvent) {
		const b = host.getBoundingClientRect();
		const p = toWorld(e.clientX - b.left, e.clientY - b.top);
		if (drag?.kind === 'pan') {
			// a press that has not moved 4 px is still a click candidate (no pan yet)
			if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
			if (!drag.moved) { drag = { ...drag, moved: true }; cancelAnimationFrame(anim); userMoved = true; }
			view = { ...view, cx: drag.cx - (e.clientX - drag.x) / view.scale, cy: drag.cy + (e.clientY - drag.y) / view.scale };
		} else if (drag?.kind === 'handle') {
			onhandle?.(drag.h.id, p.x, p.y, 'move', 1 / view.scale);
		} else if (drag?.kind === 'draw') {
			drag = { ...drag, p1: p };
		} else { onhover?.(p, 1 / view.scale); onpoint?.({ kind: 'move', x: p.x, y: p.y, px: 1 / view.scale, shift: e.shiftKey, touch: e.pointerType === 'touch' }); }
	}
	function up(e: PointerEvent) {
		if (drag?.kind === 'draw') {
			const d = drag, a = toPx(d.p0.x, d.p0.y), b = toPx(d.p1.x, d.p1.y);
			drag = null;
			if (draw === 'point') ondraw?.(d.p0, null);
			else if (Math.hypot(b.px - a.px, b.py - a.py) >= 6) ondraw?.(d.p0, d.p1);
			return;
		}
		if (drag?.kind === 'handle') {
			const b = host.getBoundingClientRect();
			const p = toWorld(e.clientX - b.left, e.clientY - b.top);
			onhandle?.(drag.h.id, p.x, p.y, 'end', 1 / view.scale);
		} else if (drag?.kind === 'pan' && !drag.moved && (onpoint || onpick)) {
			const b = host.getBoundingClientRect(), p = toWorld(e.clientX - b.left, e.clientY - b.top);
			if (onpoint) onpoint({ kind: 'click', x: p.x, y: p.y, px: 1 / view.scale, shift: e.shiftKey, touch: e.pointerType === 'touch' });
			else onpick?.(p);
		}
		drag = null;
	}
	function wheel(e: WheelEvent) {
		e.preventDefault();
		cancelAnimationFrame(anim);
		userMoved = true;
		const b = host.getBoundingClientRect();
		const px = e.clientX - b.left, py = e.clientY - b.top;
		const before = toWorld(px, py);
		const k = Math.exp(-e.deltaY * 0.0015);
		const scale = view.scale * k;
		view = { scale, cx: before.x - (px - w / 2) / scale, cy: before.y + (py - h / 2) / scale };
	}
</script>

<div class="host" class:drawing={!!draw} bind:this={host} role="presentation" onpointerdown={down} onpointermove={move} onpointerup={up} onpointerleave={() => { if (!drag) { onhover?.(null); onpoint?.({ kind: 'out', x: 0, y: 0, px: 1, shift: false, touch: false }); } }} onwheel={wheel}>
	<canvas bind:this={canvas}></canvas>
	<svg class="ov" width={w} height={h}>
		{#if flowPath}<path class="fl" d={flowPath} /><path class="fm" d={flowMarks} />{/if}
		{#if linePath}<path class="ln" d={linePath} />{/if}
		{#if barPath}<path class="eg bar" d={barPath} /><path class="hb" d={barPath} />{/if}
		<!-- picked: yellow between dark lines, which hold it against every colour of a field -->
		{#if hiPath}<path class="eg" d={hiPath} /><path class="hl" d={hiPath} />{/if}
		{#if hovPath}<path class="eg thin" d={hovPath} /><path class="hv" d={hovPath} />{/if}
		{#if selPath}<path class="eg" d={selPath} /><path class="sl" d={selPath} />{/if}
		{#each dots as d}{@const q = toPx(d.x, d.y)}<rect class="dot" x={q.px - 3.5} y={q.py - 3.5} width="7" height="7" style:fill={d.color} data-tip={d.tip} />{/each}
		{#each colorPaths as c, k (k)}<path class="cl" d={c.d} style:stroke={c.color} />{/each}
		{#if arrowPath}<path class="ar" d={arrowPath} />{/if}
		{#each boxes as bx, k (k)}
			{@const p = toPx(bx.x0, bx.y1)}
			{@const q = toPx(bx.x1, bx.y0)}
			<g class="bx" data-tip={bx.tip}><rect x={p.px} y={p.py} width={Math.max(0, q.px - p.px)} height={Math.max(0, q.py - p.py)} /><text x={p.px + 3} y={p.py - 4}>{bx.label}</text></g>
		{/each}
		{@render under?.({ w, h, roof, scale: view.scale, toPx, toWorld })}
		{#if axisDraw}
			{@const A = axisDraw}
			<g class="ax">
				<path d="M{A.px0} {A.ya + 0.5}H{A.px1}M{A.xa + 0.5} {A.py0}V{A.py1}" />
				{#each A.tx as t}<path d="M{t.p} {A.ya}v4" /><text x={t.p} y={A.ya + 14} text-anchor="middle">{t.v}</text>{/each}
				{#each A.ty as t}<path d="M{A.xa} {t.p}h-4" /><text x={A.xa - 6} y={t.p + 3} text-anchor="end">{t.v}</text>{/each}
				<text class="an" x={(A.px0 + A.px1) / 2} y={A.ya + 30} text-anchor="middle">{axisNames[0]} ({unitLabel(lu.unit)})</text>
				<text class="an" x={A.xa} y={A.py1 - 13} text-anchor="middle">{axisNames[1]} ({unitLabel(lu.unit)})</text>
			</g>
		{/if}
		{#if scaleBar}
			{@const B = scaleBar}
			<g class="sb"><path d="M{B.x0} {B.y - 4}V{B.y}H{B.x1}V{B.y - 4}" /><text x={(B.x0 + B.x1) / 2} y={B.y - 6} text-anchor="middle">{B.label}</text></g>
		{/if}
		{#each guides as g, gi (g.id)}
			{@const t = guideLabels[gi]!}
			{#if g.seg}
				{@const a = toPx(g.seg[0], g.seg[1])}
				{@const b = toPx(g.seg[2], g.seg[3])}
				<g class="gd" class:on={g.on} data-tip={g.tip}><line class="eg thin" x1={a.px} y1={a.py} x2={b.px} y2={b.py} /><line x1={a.px} y1={a.py} x2={b.px} y2={b.py} /><line class="hit" x1={a.px} y1={a.py} x2={b.px} y2={b.py} /><text x={t.x} y={t.y} text-anchor={t.anchor}>{g.label}</text></g>
			{:else if g.pt}
				{@const a = toPx(g.pt[0], g.pt[1])}
				<g class="gd" class:on={g.on} data-tip={g.tip}><path d="M{a.px - 4} {a.py - 4}L{a.px + 4} {a.py + 4}M{a.px - 4} {a.py + 4}L{a.px + 4} {a.py - 4}" /><text x={t.x} y={t.y} text-anchor={t.anchor}>{g.label}</text></g>
			{/if}
		{/each}
		{#if drag?.kind === 'draw'}
			{@const a = toPx(drag.p0.x, drag.p0.y)}
			{@const b = toPx(drag.p1.x, drag.p1.y)}
			{#if draw === 'line'}<line class="eg thin" x1={a.px} y1={a.py} x2={b.px} y2={b.py} /><line class="rub" x1={a.px} y1={a.py} x2={b.px} y2={b.py} />{:else}<circle class="rub" cx={a.px} cy={a.py} r="4" />{/if}
		{/if}
		{#each markers as mk, i}
			{@const p = toPx(mk.x, mk.y)}
			{@const px = Math.round(p.px) + 0.5}
			{@const py = Math.round(p.py) + 0.5}
			{@const b = markerBoxes[i]}
			{#if b}
				<g class="mk" class:pr={mk.kind === 'probe'} data-tip={mk.tip}>
					<path class="mkx" d="M{px - 7} {py}H{px - 3}M{px + 3} {py}H{px + 7}M{px} {py - 7}V{py - 3}M{px} {py + 3}V{py + 7}" />
					<rect class="mkr" x={px - 3} y={py - 3} width="6" height="6" />
					<path class="mkl" d="M{px} {py}L{b.ax} {b.ay}" />
					<rect class="mkb" x={b.lx} y={b.ly} width={b.tw} height={b.th} />
					<text x={b.lx + 4} y={b.ly + 12.5}>{mk.label}</text>
				</g>
			{/if}
		{/each}
		{#each tagAt as q (q.t.id + q.t.side)}
			<g class="tg" data-tip={q.t.tip}><rect x={q.x} y={q.y} width={q.bw} height={q.bh} />
				{#if q.turn}<text transform="translate({q.x + 11} {q.y + q.bh - 4}) rotate(-90)">{q.t.text}</text>{:else}<text x={q.x + 4} y={q.y + 11}>{q.t.text}</text>{/if}</g>
		{/each}
		<!-- handles above the markers (a marker at a cut-line end must not hide the handle) -->
		{#each handles as hd (hd.id)}
			{@const p = toPx(hd.x, hd.y)}
			{#if hd.ring !== undefined && hd.cx !== undefined && hd.cy !== undefined && drag?.kind === 'handle' && drag.h.id === hd.id}
				{@const c = toPx(hd.cx, hd.cy)}
				<circle class="ring" cx={c.px} cy={c.py} r={hd.ring * view.scale} />
			{/if}
			<rect class="hd" class:off={!!hd.off} x={p.px - hs / 2} y={p.py - hs / 2} width={hs} height={hs} data-tip={hd.tip} role="slider" aria-valuenow={0} tabindex="-1" onpointerdown={(e) => handleDown(e, hd)} />
		{/each}
	</svg>
	{@render over?.({ w, h, roof, scale: view.scale, toPx, toWorld })}
	{#if failed}<div class="fail">{failed}</div>{/if}
</div>

<style>
	.host { position: absolute; inset: 0; overflow: hidden; touch-action: none; cursor: crosshair; }
	.host.drawing { cursor: cell; }
	canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
	.ov { position: absolute; inset: 0; pointer-events: none; }
	.hd { fill: color-mix(in srgb, var(--pick) 25%, transparent); stroke: var(--pick); stroke-width: 1.5; pointer-events: all; cursor: grab; }
	.hd.off, .hd.off:hover { fill: color-mix(in srgb, var(--ink-3) 30%, transparent); stroke: var(--ink-3); cursor: not-allowed; }
	.hd:hover { fill: color-mix(in srgb, var(--pick) 60%, transparent); }
	.fl { fill: none; stroke: var(--ink); stroke-width: 1.1; opacity: 0.62; }
	.fm { fill: none; stroke: var(--ink); stroke-width: 1.3; opacity: 0.85; }
	.ln { fill: none; stroke: var(--draw); stroke-width: 1; opacity: 0.85; }
	.hl { fill: none; stroke: var(--pick); stroke-width: 3; }
	.eg.bar { stroke-width: 9; }
	.hb { fill: none; stroke: var(--warn); stroke-width: 6; }
	.hv { fill: none; stroke: var(--pick); stroke-width: 2; }
	.eg, .gd line.eg { fill: none; stroke: var(--pick-edge); stroke-width: 6; stroke-dasharray: none; }
	.eg.thin, .gd line.eg.thin { stroke-width: 4.5; }
	.hd, .ring, circle.rub, .pr .mkx, .pr .mkr, .gd path { filter: drop-shadow(0 0 0.8px var(--pick-edge)) drop-shadow(0 0 0.8px var(--pick-edge)); }
	.sl { fill: none; stroke: var(--pick); stroke-width: 3; }
	.dot { stroke: var(--bg); stroke-width: 1; pointer-events: all; }
	.mk { pointer-events: all; shape-rendering: crispEdges; }
	.mkx { stroke: var(--ink); stroke-width: 1; fill: none; }
	.mkr { fill: none; stroke: var(--ink); stroke-width: 1; }
	.mkl { stroke: color-mix(in srgb, var(--ink) 70%, transparent); stroke-width: 1; fill: none; shape-rendering: auto; }
	.mkb { fill: color-mix(in srgb, var(--bg) 82%, transparent); stroke: color-mix(in srgb, var(--ink) 35%, transparent); stroke-width: 1; }
	.mk text { fill: var(--ink); font: 11px var(--mono); shape-rendering: auto; }
	.pr .mkx, .pr .mkr { stroke: var(--pick); }
	.pr .mkb { stroke: color-mix(in srgb, var(--pick) 60%, transparent); }
	.pr text { fill: var(--pick); }
	.cl { fill: none; stroke-width: 3; stroke-linecap: round; }
	.ar { fill: none; stroke: var(--ink); stroke-width: 1.1; opacity: 0.9; }
	.gd { pointer-events: all; }
	.gd line, .gd path { stroke: var(--pick); stroke-width: 1.2; stroke-dasharray: 5 3; fill: none; }
	.gd line.hit { stroke: transparent; stroke-width: 9; stroke-dasharray: none; }
	.gd.on line:not(.hit, .eg), .gd.on path { stroke-width: 2; stroke-dasharray: none; }
	.gd text { fill: var(--pick); font: 10px var(--mono); paint-order: stroke; stroke: var(--pick-edge); stroke-width: 3px; }
	.bx rect { fill: none; stroke: var(--ink-2); stroke-width: 1; stroke-dasharray: 6 4; opacity: 0.8; }
	.bx text { fill: var(--ink-2); font: 10px var(--mono); }
	.bx { pointer-events: all; }
	.tg { pointer-events: all; }
	.tg rect { fill: color-mix(in srgb, var(--bg) 82%, transparent); }
	.tg text { fill: var(--ink); font: 10px var(--mono); }
	.ax path, .sb path { stroke: color-mix(in srgb, var(--ink) 55%, transparent); stroke-width: 1; fill: none; shape-rendering: crispEdges; }
	.ax text, .sb text { fill: var(--ink-2); font: 10px var(--mono); paint-order: stroke; stroke: color-mix(in srgb, var(--bg) 80%, transparent); stroke-width: 3px; }
	.ax text.an { fill: var(--ink-3); }
	.rub { fill: none; stroke: var(--pick); stroke-width: 1.5; stroke-dasharray: 4 3; }
	.ring { fill: none; stroke: var(--pick); stroke-width: 1; stroke-dasharray: 4 3; }
	.fail { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--ink-3); }
</style>
