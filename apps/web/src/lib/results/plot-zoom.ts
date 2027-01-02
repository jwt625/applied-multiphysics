// SPDX-License-Identifier: GPL-3.0-or-later
// Zoom of a plot as plain functions, without a DOM or a chart type. A range is in drawing units: the value itself on
// a linear axis, its decimal logarithm on a log axis, so every rule below holds for both. `home` is the range that
// shows all values; a view never leaves it.

import { isConstant, multiples, ROUNDING, TOO_NARROW } from '../gfx/axis-range.ts';

export type Range = readonly [number, number];
export type Mode = 'x' | 'y' | 'both';
/** plotting area in px of the canvas */
export interface Frame { left: number; top: number; w: number; h: number }

/** smallest view: this part of home, and this part of the largest number on the axis */
const MIN_PART = 1e-4, MIN_REL = ROUNDING;
/** a shorter drag (px) is a click */
export const CLICK_PX = 5;

export const toScale = (v: number, log: boolean): number => (log ? Math.log10(v) : v);
export const fromScale = (v: number, log: boolean): number => (log ? 10 ** v : v);

/** px along an axis of `size` px starting at `start` -> drawing units; `up` for y, where larger is higher */
export function atPixel(r: Range, px: number, start: number, size: number, up = false): number {
	const t = (px - start) / size;
	return r[0] + (up ? 1 - t : t) * (r[1] - r[0]);
}
export function toPixel(r: Range, v: number, start: number, size: number, up = false): number {
	const t = (v - r[0]) / (r[1] - r[0]);
	return start + (up ? 1 - t : t) * size;
}

function leastSpan(home: Range): number {
	const all = home[1] - home[0];
	return Math.min(all, Math.max(all * MIN_PART, Math.max(Math.abs(home[0]), Math.abs(home[1])) * MIN_REL));
}
/** The view kept inside home and not narrower than the limit; null when it is all of home. */
export function limit(r: Range, home: Range): Range | null {
	const all = home[1] - home[0], least = leastSpan(home);
	let [a, b] = r[0] <= r[1] ? r : [r[1], r[0]];
	if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
	const span = Math.min(all, Math.max(least, b - a)), mid = (a + b) / 2;
	if (span !== b - a) { a = mid - span / 2; b = mid + span / 2; }
	if (span >= all * (1 - 1e-9)) return null;
	if (a < home[0]) return [home[0], home[0] + span];
	if (b > home[1]) return [home[1] - span, home[1]];
	return [a, b];
}

/** factor < 1 zooms in; `at` keeps its place on the screen, also when the limit is reached */
export function zoomAt(r: Range, at: number, factor: number, home: Range): Range | null {
	const k = Math.max(factor, Math.min(1, leastSpan(home) / (r[1] - r[0])));
	return limit([at - (at - r[0]) * k, at + (r[1] - at) * k], home);
}
export const shift = (r: Range, by: number, home: Range): Range | null => limit([r[0] + by, r[1] + by], home);

/** Where the pointer is: in the drawing, on the strip of one axis, or in a corner (null). */
export function regionAt(f: Frame, x: number, y: number): Mode | null {
	const inX = x >= f.left && x <= f.left + f.w, inY = y >= f.top && y <= f.top + f.h;
	return inX && inY ? 'both' : inX && y > f.top + f.h ? 'x' : inY && x < f.left ? 'y' : null;
}

/** What a drag that started in `region` selects; null while it is still a click. */
export function dragMode(region: Mode, dx: number, dy: number): Mode | null {
	const w = Math.abs(dx), h = Math.abs(dy);
	if (region !== 'both') return (region === 'x' ? w : h) < CLICK_PX ? null : region;
	if (Math.max(w, h) < CLICK_PX) return null;
	if ((h < 12 && w > 2.5 * h) || w > 12 * h) return 'x';
	if ((w < 12 && h > 2.5 * w) || h > 12 * w) return 'y';
	return 'both';
}

/** The rectangle of a drag in px, cut at the frame; over the whole other axis when only one is zoomed. */
export function dragBox(f: Frame, mode: Mode, a: readonly [number, number], b: readonly [number, number]): Frame {
	const cut = (v: number, lo: number, size: number) => Math.min(lo + size, Math.max(lo, v));
	const x = [cut(a[0], f.left, f.w), cut(b[0], f.left, f.w)].sort((p, q) => p - q), y = [cut(a[1], f.top, f.h), cut(b[1], f.top, f.h)].sort((p, q) => p - q);
	return { left: mode === 'y' ? f.left : x[0]!, w: mode === 'y' ? f.w : x[1]! - x[0]!, top: mode === 'x' ? f.top : y[0]!, h: mode === 'x' ? f.h : y[1]! - y[0]! };
}

/** Zoom factor of one wheel step: about 1.2 for a notch of a mouse; a pinch on a trackpad sends small steps. */
export function wheelFactor(deltaY: number, deltaMode: number, pinch: boolean): number {
	const px = deltaY * (deltaMode === 1 ? 33 : deltaMode === 2 ? 400 : 1);
	return Math.min(2, Math.max(0.5, Math.exp(px * (pinch && Math.abs(px) < 50 ? 0.01 : 0.0018))));
}

/** The part of a line from a to b inside the frame grown by `m` px, or null. Keeps coordinates small at strong zoom. */
export function clipLine(f: Frame, ax: number, ay: number, bx: number, by: number, m = 20): [number, number, number, number] | null {
	const dx = bx - ax, dy = by - ay;
	let t0 = 0, t1 = 1;
	for (const [p, q] of [[-dx, ax - (f.left - m)], [dx, f.left + f.w + m - ax], [-dy, ay - (f.top - m)], [dy, f.top + f.h + m - ay]] as const) {
		if (p === 0) { if (q < 0) return null; continue; }
		const t = q / p;
		if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
		if (t0 > t1) return null;
	}
	// the ends stay exactly as given where nothing is cut
	return [t0 === 0 ? ax : ax + t0 * dx, t0 === 0 ? ay : ay + t0 * dy, t1 === 1 ? bx : ax + t1 * dx, t1 === 1 ? by : ay + t1 * dy];
}

/** Draws a line through n points, each piece cut at the frame, so that one without a point in view is still drawn; `at`
 *  gives px, null leaves a gap. */
export function traceLine(ctx: Pick<CanvasRenderingContext2D, 'moveTo' | 'lineTo'>, f: Frame, n: number, at: (i: number) => readonly [number, number] | null): void {
	let a = NaN, b = NaN, pen = false;
	for (let i = 0; i < n; i++) {
		const p = at(i);
		if (!p) { a = NaN; pen = false; continue; }
		const c = Number.isNaN(a) ? null : clipLine(f, a, b, p[0], p[1]);
		if (c) { if (!pen || c[0] !== a || c[1] !== b) ctx.moveTo(c[0], c[1]); ctx.lineTo(c[2], c[3]); }
		pen = !!c && c[2] === p[0] && c[3] === p[1];
		a = p[0]; b = p[1];
	}
}
/** what the button that undoes a zoom says */
export const ZOOM_TIP = 'Show all values again, same as a double click\nDrag: zoom to a box, or along one axis\nWheel over an axis, or Ctrl and wheel: zoom\nShift and drag: move';

export interface Tick { v: number; text: string }
/** 1, 2 or 5 times a power of ten between two values, each label with the digits its step needs. */
function evenTicks(a: number, b: number, target: number): Tick[] {
	if (!Number.isFinite(b - a) || a > b) return [];
	if (isConstant(a, b, TOO_NARROW)) return [{ v: a, text: label(a, Math.floor(Math.log10(Math.abs(a) || 1)) - 5) }];
	const raw = (b - a) / Math.max(1, target), e = Math.floor(Math.log10(raw)), norm = raw / 10 ** e;
	const m = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10, step = m * 10 ** e, digits = m === 10 ? e + 1 : e;
	return multiples(a, b, step).map((x) => { const v = x === 0 ? 0 : Number(x.toPrecision(14)); return { v, text: label(v, digits) }; });
}
/** `digits`: power of ten of the last digit that counts */
function label(v: number, digits: number): string {
	const a = Math.abs(v);
	if (a === 0) return '0';
	if (a >= 1e-3 && a < 1e5) return String(Number(v.toFixed(Math.min(20, Math.max(0, -digits)))));
	const [m, e] = v.toExponential(Math.min(15, Math.max(0, Math.floor(Math.log10(a) + 1e-9) - digits))).split('e');
	return `${m!.includes('.') ? m!.replace(/\.?0+$/, '') : m}e${e!.replace('+', '')}`;
}
/** Ticks of a view with about `target` steps. On a log axis whole powers of ten, 1-2-5 between them on a short one, and
 *  even steps of the value once fewer than three of those are in view. */
export function axisTicks(r: Range, log: boolean, target: number): Tick[] {
	if (!log) return evenTicks(r[0], r[1], target);
	// no number has a logarithm beyond these
	if (!(r[0] >= -330 && r[1] <= 310 && r[0] <= r[1])) return [];
	const d0 = Math.floor(r[0]), d1 = Math.ceil(r[1]), n = d1 - d0, every = n > 10 ? Math.ceil(n / 8) : 1;
	const at = (mult: number[]) => { const out: Tick[] = []; for (let d = d0; d <= d1; d += every) for (const m of mult) { const v = Number(`${m}e${d}`), s = Math.log10(v); if (s >= r[0] - 1e-9 && s <= r[1] + 1e-9) out.push({ v, text: label(v, d) }); } return out; };
	const tens = at([1]), more = n > 2 && tens.length > 2 ? tens : at([1, 2, 5]);
	return more.length > 2 ? more : evenTicks(10 ** r[0], 10 ** r[1], target);
}
