<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// 3D canvas around Viewer3D: the canvas fills its container absolutely; props map onto uniforms and drawables.
	// Click pick (DevLog-020): a press released within 4 px (not an orbit) reports the camera ray through the cursor in
	// the viewer frame (relative to the mesh centre); the owner intersects it with what it drew (post/probe.ts rayHit).
	import { AXES } from '../ui/palette';
	import { onMount, untrack } from 'svelte';
	import { Viewer3D, type Drawable, type Instant3D, type Repeat3D } from './viewer3d';
	import { registerCapture } from './capture';
	import { registerCameraTarget } from './camera';
	import type { ColormapName } from './colormaps';
	import type { Layers3D } from './layers3d';
	import { grid3d, wallSides, type Grid3D } from './grid3d';
	import type { Pointer3D } from './view-ops';

	let {
		surface,
		regionColors = null,
		edges = null,
		edgeDisp = null,
		colormap = 'viridis',
		range,
		logScale = false,
		wire = true,
		showSurface = true,
		deform = 0,
		clip = null,
		cuts = [],
		repeat = null,
		instant = null,
		phase = null,
		animValue = false,
		animAbs = false,
		half,
		toolbar = 0, padTop = 0,
		fitKey = 0,
		onframe,
		onerror,
		onpick,
		marks = [],
		smooth = true,
		reverse = false,
		origin = [0, 0, 0],
		triad = true,
		layers = null,
		parallel = false,
		darkWire = false,
		grid = null,
		dots = [],
		pointer,
		boxing = false,
		onbox
	}: {
		/** what a view adds: faint bodies, highlights, outlines, arrows (gfx/layers3d.ts) */
		layers?: Layers3D | null;
		parallel?: boolean;
		darkWire?: boolean;
		/** length grid behind the model: display length unit */
		grid?: { unit: string; f: number } | null;
		/** highlighted, selected and hovered points (viewer frame) */
		dots?: Array<{ p: [number, number, number]; color: string; tip?: string }>;
		/** the cursor over the picture, and clicks (a press released within 4 px) */
		pointer?: (e: Pointer3D) => void;
		/** a drag draws a selection box instead of turning the view */
		boxing?: boolean;
		onbox?: (e: { rect: [number, number, number, number]; shift: boolean; project: (P: Float32Array) => Float32Array }) => void;
		/** reversed colormap */
		reverse?: boolean;
		/** model coordinates (m) of the viewer frame origin (the mesh centre): camera presets take model coordinates */
		origin?: [number, number, number];
		/** x, y, z axis triad in the lower right corner */
		triad?: boolean;
		/** per-fragment P2 on tet10 faces (DevLog-019); false = raw, linear on the face sub-triangles */
		smooth?: boolean;
		/** labelled points (viewer frame, relative to the mesh centre), projected on every frame (not occluded) */
		marks?: Array<{ p: [number, number, number]; label: string; tip: string }>;
		onpick?: (origin: [number, number, number], dir: [number, number, number]) => void;
		surface: Drawable | null;
		regionColors?: string[] | null;
		edges?: Float32Array | null;
		edgeDisp?: Float32Array | null;
		colormap?: ColormapName;
		range: { min: number; max: number };
		logScale?: boolean;
		wire?: boolean;
		showSurface?: boolean;
		deform?: number;
		clip?: { n: [number, number, number]; d: number } | null;
		cuts?: Drawable[];
		/** copies of a periodic cell, or a complex field that moves: drawn instead of the surface and the cuts */
		repeat?: Repeat3D | null;
		/** the instant of a complex field */
		instant?: Instant3D | null;
		phase?: number | null;
		animValue?: boolean;
		/** the drawn value is a magnitude: animate |cos(phase)| */
		animAbs?: boolean;
		half: [number, number, number];
		/** height of the toolbar over the top of the canvas and, on phones, of the headline below it, px (as in Canvas2D) */
		toolbar?: number; padTop?: number;
		fitKey?: number;
		onframe?: (ms: number) => void;
		onerror?: (msg: string) => void;
	} = $props();

	let host: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let v = $state.raw<Viewer3D | null>(null);
	let failed = $state('');
	let fitted = -1;
	let layered = false, toned = false;
	let press: { x: number; y: number } | null = null;
	let shown = $state.raw<Array<{ x: number; y: number; label: string; tip: string }>>([]);
	let axesDirs = $state.raw<Array<[number, number, number]>>([]);
	/** numbers of the grid, highlighted points, on the canvas */
	let gridText = $state.raw<Array<{ x: number; y: number; text: string }>>([]);
	let dotAt = $state.raw<Array<{ x: number; y: number; color: string; tip?: string | undefined }>>([]);
	let walls = $state('');
	const gridOf = $derived.by((): Grid3D | null => (grid && walls ? grid3d(half, origin, walls, grid) : null));
	const flat = (L: ReadonlyArray<readonly [number, number, number]>) => { const o = new Float32Array(3 * L.length); L.forEach((p, i) => o.set(p, 3 * i)); return o; };
	function project() {
		if (!v) return;
		if (triad) axesDirs = v.triad();
		if (grid) { const p = v.pose(), k = wallSides(p.pos.map((x, i) => x - p.target[i]!)); if (k !== walls) walls = k; }
		const V = v, on = (P: Float32Array, i: number) => P[3 * i + 2]! > 0;
		if (marks.length) { const P = V.project(flat(marks.map((m) => m.p))); shown = marks.map((m, i) => ({ x: P[3 * i]!, y: P[3 * i + 1]!, label: m.label, tip: m.tip })).filter((_, i) => on(P, i)); }
		else if (shown.length) shown = [];
		if (dots.length) { const P = V.project(flat(dots.map((m) => m.p))); dotAt = dots.map((m, i) => ({ x: P[3 * i]!, y: P[3 * i + 1]!, color: m.color, tip: m.tip })).filter((_, i) => on(P, i)); }
		else if (dotAt.length) dotAt = [];
		const G = gridOf;
		if (G) {
			// numbers stand off the box, away from its middle on the screen, and never over each other
			const P = V.project(flat([[0, 0, 0], ...G.labels.map((l) => l.p)])), out: typeof gridText = [];
			G.labels.forEach((l, i) => {
				const j = i + 1, dx = P[3 * j]! - P[0]!, dy = P[3 * j + 1]! - P[1]!, n = Math.hypot(dx, dy) || 1, x = P[3 * j]! + (14 * dx) / n, y = P[3 * j + 1]! + (10 * dy) / n, w = 6.4 * l.text.length;
				if (on(P, j) && out.every((o) => Math.abs(o.x - x) > (w + 6.4 * o.text.length) / 2 + 4 || Math.abs(o.y - y) > 12)) out.push({ x, y, text: l.text });
			});
			gridText = out;
		} else if (gridText.length) gridText = [];
	}
	$effect(() => { void marks; void dots; void gridOf; untrack(project); });
	const at = (e: { clientX: number; clientY: number }) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
	let box = $state.raw<[number, number, number, number] | null>(null);
	function tell(e: PointerEvent, kind: 'move' | 'click') {
		const V = v!, q = at(e), r = V.ray(q.x / q.w, q.y / q.h);
		pointer!({ kind, ...r, x: q.x, y: q.y, shift: e.shiftKey, touch: e.pointerType === 'touch', project: (P) => V.project(P) });
	}
	function pdown(e: PointerEvent) {
		press = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
		if (press && boxing) { const q = at(e); box = [q.x, q.y, q.x, q.y]; host.setPointerCapture(e.pointerId); e.stopPropagation(); }
	}
	function pmove(e: PointerEvent) {
		if (box) { const q = at(e); box = [box[0], box[1], q.x, q.y]; return; }
		if (v && pointer && !e.buttons && e.pointerType !== 'touch') tell(e, 'move');
	}
	function pout() { if (pointer && v && !box) pointer({ kind: 'out', o: [0, 0, 0], d: [0, 0, 1], x: 0, y: 0, shift: false, touch: false, project: (P) => P }); }
	function pup(e: PointerEvent) {
		const p0 = press, b = box;
		press = null; box = null;
		if (!p0 || !v) return;
		if (Math.hypot(e.clientX - p0.x, e.clientY - p0.y) >= (e.pointerType === 'touch' ? 8 : 4)) {
			if (b) { const V = v; onbox?.({ rect: [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])], shift: e.shiftKey, project: (P) => V.project(P) }); }
			return;
		}
		if (pointer) { tell(e, 'click'); return; }
		if (!onpick) return;
		const q = at(e), r = v.ray(q.x / q.w, q.y / q.h);
		onpick(r.o, r.d);
	}

	onMount(() => {
		try {
			v = new Viewer3D(canvas);
			v.onframe = (ms) => { onframe?.(ms); project(); };
		} catch (e) {
			failed = `3D viewer unavailable: ${(e as Error).message}`;
			onerror?.(failed);
			return;
		}
		const ro = new ResizeObserver(() => {
			const b = host.getBoundingClientRect();
			// a hidden pane (phone) has no size: the picture keeps the one it had, and with it the zoom
			if (!b.width || !b.height) return;
			v?.resize(b.width, b.height, devicePixelRatio || 1);
			high = b.height;
		});
		ro.observe(host);
		const unreg = registerCapture(() => v?.grab() ?? null, (use) => { if (!v) return false; v.redraw(); use(canvas); return true; });
		return () => {
			unreg();
			ro.disconnect();
			v?.dispose();
			v = null;
		};
	});

	$effect(() => { if (v) v.setSurface(surface ?? { pos: new Float32Array(0), val: new Float32Array(0), disp: null }, regionColors, edges, edgeDisp); });
	$effect(() => { if (v) v.setColormap(colormap, reverse); });
	$effect(() => { if (v) v.setSmooth(smooth); });
	$effect(() => { if (v) v.setRange(range.min, range.max, logScale); });
	$effect(() => { if (v) v.showWire(wire); });
	$effect(() => { void surface; if (v) v.showSurface(showSurface); });
	$effect(() => { if (v) v.setDeform(deform); });
	$effect(() => { if (v) { if (clip) v.setClip(true, clip.n, clip.d); else v.setClip(false); } });
	$effect(() => { if (v) v.setCuts(cuts); });
	$effect(() => { if (v && (layers || gridOf || layered)) { layered = true; v.setLayers({ ...layers, grid: gridOf ? { pos: gridOf.lines } : null }); } });
	$effect(() => { if (v && (darkWire || toned)) { toned = true; v.setWireTone(darkWire); } });
	$effect(() => { if (v) v.setParallel(parallel); });
	$effect(() => { if (v) v.setRepeat(repeat); });
	$effect(() => { if (v && instant) { void repeat; v.setInstant(instant); } });
	$effect(() => { if (v) { if (phase === null) v.resetPhase(); else v.setPhase(phase, animValue, animAbs); } });
	/** the free area starts here, the same as in 2D */
	let high = $state(0);
	const roof = $derived(toolbar && high ? Math.round(Math.min(0.4 * high, window.innerWidth <= 760 ? Math.max(64 + padTop, toolbar + 12) : toolbar + 12)) : 0);
	$effect(() => { if (v) v.setRoof(roof); });
	// refit on request, and when the model size changes by more than 5 % (a parameter drag), not on every new mesh
	let fittedHalf: [number, number, number] | null = null;
	$effect(() => {
		if (!v) return;
		const moved = !fittedHalf || half.some((x, i) => Math.abs(x - fittedHalf![i]!) > 0.05 * Math.max(...fittedHalf!));
		if (fitted !== fitKey || moved) { const fitKey0 = fitted; fitted = fitKey; fittedHalf = [...half]; v.fit(half, fitKey0 === fitKey); }
		// camera presets (gfx/camera.ts) after the first fit, so a queued link pose is not overwritten by it
		if (!unregCam) {
			const V = v;
			const o = () => untrack(() => origin);
			unregCam = registerCameraTarget({
				preset: (dir, lookAt) => { const c = o(); V.look(dir, lookAt ? [lookAt[0] - c[0], lookAt[1] - c[1], lookAt[2] - c[2]] : [0, 0, 0]); },
				pose: () => { const c = o(), p = V.pose(); return { pos: [p.pos[0] + c[0], p.pos[1] + c[1], p.pos[2] + c[2]], target: [p.target[0] + c[0], p.target[1] + c[1], p.target[2] + c[2]] }; },
				setPose: (p) => { const c = o(); V.setPose([p.pos[0] - c[0], p.pos[1] - c[1], p.pos[2] - c[2]], [p.target[0] - c[0], p.target[1] - c[1], p.target[2] - c[2]]); },
				look: (l) => { const c = o(); V.lookAt({ dir: l.dir, zoom: l.zoom, target: [l.at[0] - c[0], l.at[1] - c[1], l.at[2] - c[2]] }); },
				zoom: () => V.zoom(),
				centre: () => { const c = o(); return [c[0], c[1], c[2]]; }
			});
		}
	});
	let unregCam: (() => void) | null = null;
	onMount(() => () => { unregCam?.(); unregCam = null; });
	const TRIAD = ['x', 'y', 'z'].map((n, i) => ({ n, c: AXES[i]! }));
	/** triad arm length in px (a model axis seen end-on shrinks toward 0) */
	const TRIAD_ARM = 32;
</script>

<div class="host" bind:this={host} role="presentation" class:boxing onpointerdowncapture={pdown} onpointermove={pmove} onpointerup={pup} onpointerleave={pout}>
	<canvas bind:this={canvas}></canvas>
	{#if gridText.length || dotAt.length || box}
		<svg class="ov">
			{#each gridText as t}<text class="gt" x={t.x} y={t.y + 3.5}>{t.text}</text>{/each}
			{#each dotAt as d}<rect class="dot" x={d.x - 3.5} y={d.y - 3.5} width="7" height="7" style:fill={d.color} data-tip={d.tip} />{/each}
			{#if box}<rect class="box" x={Math.min(box[0], box[2])} y={Math.min(box[1], box[3])} width={Math.abs(box[2] - box[0])} height={Math.abs(box[3] - box[1])} />{/if}
		</svg>
	{/if}
	{#if shown.length}
		<svg class="ov">
			{#each shown as m}
				{@const x = Math.round(m.x) + 0.5}
				{@const y = Math.round(m.y) + 0.5}
				<g class="mk" data-tip={m.tip}>
					<path d="M{x - 7} {y}H{x - 3}M{x + 3} {y}H{x + 7}M{x} {y - 7}V{y - 3}M{x} {y + 3}V{y + 7}" />
					<rect x={x - 3} y={y - 3} width="6" height="6" />
					<rect class="b" x={x + 9} y={y - 21} width={6.7 * m.label.length + 8} height="17" />
					<text x={x + 13} y={y - 8.5}>{m.label}</text>
				</g>
			{/each}
		</svg>
	{/if}
	{#if triad && axesDirs.length === 3}
		<svg class="triad" width="96" height="96" viewBox="-48 -48 96 96" role="img" aria-label="axis triad" data-tip="Model axes x, y, z (z up) as seen by the camera">
			{#each [0, 1, 2].sort((a, b) => axesDirs[a]![2] - axesDirs[b]![2]) as k (k)}
				{@const d = axesDirs[k]!}
				<line x1="0" y1="0" x2={TRIAD_ARM * d[0]} y2={-TRIAD_ARM * d[1]} style:stroke={TRIAD[k]!.c} />
				<text x={(TRIAD_ARM + 9) * d[0]} y={-(TRIAD_ARM + 9) * d[1] + 4} style:fill={TRIAD[k]!.c}>{TRIAD[k]!.n}</text>
			{/each}
		</svg>
	{/if}
	{#if failed}<div class="fail">{failed}</div>{/if}
</div>

<style>
	.host { position: absolute; inset: 0; overflow: hidden; touch-action: none; }
	canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
	.ov { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
	.gt { fill: var(--ink-2); font: 11px var(--mono); text-anchor: middle; paint-order: stroke; stroke: color-mix(in srgb, var(--bg) 80%, transparent); stroke-width: 3px; }
	.dot { stroke: var(--bg); stroke-width: 1; pointer-events: all; }
	.box { fill: color-mix(in srgb, var(--pick) 14%, transparent); stroke: var(--pick); stroke-width: 1; shape-rendering: crispEdges; }
	.boxing { cursor: crosshair; }
	.mk { pointer-events: all; shape-rendering: crispEdges; }
	.mk path, .mk rect { fill: none; stroke: var(--pick); stroke-width: 1; }
	.mk path { filter: drop-shadow(0 0 0.8px var(--pick-edge)) drop-shadow(0 0 0.8px var(--pick-edge)); }
	.mk rect.b { fill: color-mix(in srgb, var(--bg) 82%, transparent); stroke: color-mix(in srgb, var(--pick) 60%, transparent); }
	.mk text { fill: var(--pick); font: 11px var(--mono); shape-rendering: auto; }
	.triad { position: absolute; right: 6px; bottom: 44px; pointer-events: auto; overflow: visible; }
	.triad line { stroke-width: 2.5; stroke-linecap: square; }
	.triad text { font: 600 12px var(--mono); text-anchor: middle; paint-order: stroke; stroke: color-mix(in srgb, var(--bg) 85%, transparent); stroke-width: 3px; }
	.fail { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--ink-3); }
</style>
