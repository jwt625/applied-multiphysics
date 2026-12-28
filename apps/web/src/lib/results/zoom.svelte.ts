// SPDX-License-Identifier: GPL-3.0-or-later
// Pointer, wheel and touch handling of a plot with two axes (rules in plot-zoom.ts), one piece for all plots: drag a box
// or along one axis, wheel over an axis (with Ctrl or Cmd in the drawing), pinch; Shift and drag moves; double click
// shows all. A drag is not a click. One finger scrolls the page or shows the values.
import { atPixel, dragBox, dragMode, limit, regionAt, shift, wheelFactor, zoomAt, type Frame, type Mode, type Range } from './plot-zoom.ts';

export interface Axes { x: Range; y: Range }
type Spot = [number, number];
interface Drag { id: number; region: Mode; from: Spot; to: Spot; pan: Axes | null }

export class PlotZoom {
	/** the part of each axis that the visitor chose; null: all of it, also when more points come in */
	x = $state.raw<Range | null>(null);
	y = $state.raw<Range | null>(null);
	/** where the pointer moved to last; a strip that scrolls under a resting pointer does not catch the wheel */
	over = $state<Mode | null>(null);
	/** the last press was a drag or a pinch, not a click */
	dragged = false;
	private drag = $state.raw<Drag | null>(null);
	private pinch: { d: number; at: Spot } | null = null;
	private el: Element | null = null;
	private home: () => Axes | null;
	private frame: () => (Frame & Axes) | null;
	private point: (at: Spot | null, e?: PointerEvent) => void;
	private boxes: boolean;
	/** `home`: the ranges that show all values; `frame`: the plotting area with the ranges on the screen; `point`: the pointer
	 *  rests at a place, or null when a readout must go; `boxes` false: no drags, for a plot without straight axes */
	constructor(home: () => Axes | null, frame: () => (Frame & Axes) | null, point: (at: Spot | null, e?: PointerEvent) => void, boxes = true) { this.home = home; this.frame = frame; this.point = point; this.boxes = boxes; }

	private all = $derived.by((): Axes | null => this.home());
	/** the ranges to draw */
	view = $derived.by((): Axes | null => { const h = this.all; return h && { x: (this.x && limit(this.x, h.x)) ?? h.x, y: (this.y && limit(this.y, h.y)) ?? h.y }; });
	zoomed = $derived.by((): boolean => { const h = this.all, v = this.view; return !!h && !!v && (v.x !== h.x || v.y !== h.y); });
	selecting = $derived.by((): Mode | null => { const d = this.drag; return d && !d.pan ? dragMode(d.region, d.to[0] - d.from[0], d.to[1] - d.from[1]) : null; });
	cursor = $derived.by((): string => { const r = this.drag?.region ?? this.over; return this.drag?.pan ? 'grabbing' : r === 'x' ? 'ew-resize' : r === 'y' ? 'ns-resize' : 'crosshair'; });
	/** the rectangle being drawn, in px */
	box = $derived.by((): Frame | null => { const d = this.drag, f = this.selecting && this.frame(); return d && f ? dragBox(f, this.selecting!, d.from, d.to) : null; });

	reset(which: Mode = 'both'): void { if (which !== 'y') this.x = null; if (which !== 'x') this.y = null; this.point(null); }

	private place(e: { clientX: number; clientY: number }): Spot { const r = this.el!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
	down = (e: PointerEvent): void => {
		const at = this.place(e), f = this.frame(), region = f && regionAt(f, ...at);
		this.dragged = false;
		if (this.boxes && e.pointerType !== 'touch' && e.button === 0 && region) this.drag = { id: e.pointerId, region, from: at, to: at, pan: e.shiftKey ? { x: f!.x, y: f!.y } : null };
		this.point(at, e);
	};
	move = (e: PointerEvent): void => {
		const at = this.place(e), f = this.frame(), home = this.all, d = this.drag;
		if (e.movementX || e.movementY) this.over = f && regionAt(f, ...at);
		if (!d || d.id !== e.pointerId || !f || !home) { if (!this.pinch) this.point(at, e); return; }
		this.drag = { ...d, to: at };
		if (dragMode(d.region, at[0] - d.from[0], at[1] - d.from[1]) && !this.dragged) { this.dragged = true; this.el!.setPointerCapture(e.pointerId); }
		if (!this.dragged) return;
		this.point(null);
		if (!d.pan) return;
		const { x, y } = d.pan;
		if (d.region !== 'y') this.x = shift(x, ((d.from[0] - at[0]) / f.w) * (x[1] - x[0]), home.x);
		if (d.region !== 'x') this.y = shift(y, ((at[1] - d.from[1]) / f.h) * (y[1] - y[0]), home.y);
	};
	up = (e: PointerEvent): void => {
		const f = this.frame(), home = this.all, q = this.box, which = this.selecting;
		if (this.drag?.id !== e.pointerId) return;
		if (q && f && home) {
			if (which !== 'y') this.x = limit([atPixel(f.x, q.left, f.left, f.w), atPixel(f.x, q.left + q.w, f.left, f.w)], home.x);
			if (which !== 'x') this.y = limit([atPixel(f.y, q.top + q.h, f.top, f.h, true), atPixel(f.y, q.top, f.top, f.h, true)], home.y);
		}
		this.drag = null;
	};
	cancel = (): void => { this.drag = null; this.point(null); };
	leave = (e: PointerEvent): void => { if (e.pointerType !== 'touch') { this.point(null); this.over = null; } };
	twice = (e: MouseEvent): void => { const f = this.frame(), at = f && regionAt(f, ...this.place(e)); if (at && !this.dragged) this.reset(at); };

	/** both axes about a place in px, or one of them */
	private zoom(which: Mode, at: Spot, k: number): void {
		const f = this.frame(), home = this.all;
		if (!f || !home) return;
		if (which !== 'y') this.x = zoomAt(f.x, atPixel(f.x, at[0], f.left, f.w), k, home.x);
		if (which !== 'x') this.y = zoomAt(f.y, atPixel(f.y, at[1], f.top, f.h, true), k, home.y);
		this.point(null);
	}
	private wheel = (e: WheelEvent): void => {
		const at = this.place(e), f = this.frame(), region = f && regionAt(f, ...at), keys = e.ctrlKey || e.metaKey;
		// the wheel in the drawing scrolls the page, and so does one that began elsewhere
		if (!region || !e.cancelable || this.drag || (region === 'both' ? !keys : region !== this.over && !keys)) return;
		const k = wheelFactor(e.deltaY, e.deltaMode, e.ctrlKey);
		if (k > 1 && !this.zoomed && !keys) return;
		e.preventDefault();
		this.zoom(region, at, k);
	};
	/** two fingers zoom about their middle */
	private touch = (e: TouchEvent): void => {
		if (e.touches.length !== 2) { this.pinch = null; return; }
		if (e.cancelable) e.preventDefault();
		const a = this.place(e.touches[0]!), b = this.place(e.touches[1]!), d = Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), at: Spot = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
		if (this.pinch) this.zoom('both', at, this.pinch.d / d);
		this.pinch = { d, at };
		this.dragged = true;
	};
	private lift = (): void => { this.pinch = null; };
	/** all listeners on the drawing, as an attachment ({@attach zoom.on}) */
	on = (el: Element): (() => void) => {
		this.el = el;
		const all = { pointerdown: this.down, pointermove: this.move, pointerup: this.up, pointercancel: this.cancel, pointerleave: this.leave, dblclick: this.twice, wheel: this.wheel, touchstart: this.touch, touchmove: this.touch, touchend: this.lift, touchcancel: this.lift } as unknown as Record<string, EventListener>;
		// not passive: these stop the page from moving while the plot zooms
		for (const [k, f] of Object.entries(all)) el.addEventListener(k, f, { passive: false });
		return () => { for (const [k, f] of Object.entries(all)) el.removeEventListener(k, f); };
	};
}
