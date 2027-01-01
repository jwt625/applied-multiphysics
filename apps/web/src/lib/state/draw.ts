// SPDX-License-Identifier: GPL-3.0-or-later
// Drawing of flat shapes (DevLog-098), without the page: the outlines of the shapes a model has, what a pointer snaps to,
// the next point from a typed length and angle, and the settings of the drawn shape. A point carries its two coordinates
// as numbers in m and as the text the model gets; one that lies on a corner has the formula of that corner.
import { resolveQuantity, type ScopeValue } from '@amp/spec';
import { arr, isObj, str } from './edit-base.ts';
import { isPlain, plus, sumOf, textOf, times, type Sum } from './formula.ts';

export type Scope = ReadonlyMap<string, ScopeValue>;
export interface Pt { x: number; y: number; tx: string; ty: string }
export interface Unit { unit: string; /** value in the unit = f times the value in m */ f: number }
export interface Flat {
	id: string; type: string; index: number; pointer: string;
	/** corners and other points with a place of their own; for an outline the first `corners` are its points in order */
	pts: Pt[]; corners: number;
	/** straight pieces between points: their numbers */
	edges: Array<[number, number]>;
	/** outline as pieces x0 y0 x1 y1 in m */
	segs: number[];
	closed: boolean;
	/** an array: the place of its first copy, and of the second one */
	step?: { x: number; y: number; to: { x: number; y: number } };
	round?: { x: number; y: number; rx: number; ry: number; rot: number; from: number; to: number };
}
const DRAWN = new Set(['rect', 'circle', 'ellipse', 'polygon', 'polyline', 'arc', 'array']);
/** outline pieces of all copies and points of copies to snap to, at most */
const MOST_PIECES = 40000, MOST_POINTS = 3000;

const LENGTH = resolveQuantity('1 m', new Map()) as { dim: number[] };
const isLength = (d: readonly number[]) => LENGTH.dim.every((x, i) => (d[i] ?? 0) === x), isNumber = (d: readonly number[]) => d.every((x) => x === 0);
/** a length of the model in m, or why it is none */
export function lengthOf(v: unknown, scope: Scope): number | string {
	try {
		const r = resolveQuantity(v, scope);
		if (r.na || !Number.isFinite(r.si)) return 'has no value';
		return isLength(r.dim) || (r.si === 0 && isNumber(r.dim)) ? r.si : 'is no length';
	} catch (e) { return (e as Error).message.replace(/^expression "[^"]*": /, ''); }
}
/** both components of a stored vector, each as the model would hold it alone */
export function parts(v: unknown): unknown[] {
	if (Array.isArray(v)) return v;
	return isObj(v) && Array.isArray(v.value) ? (v.value as unknown[]).map((x) => ({ value: x, unit: v.unit })) : [];
}
const sumOr = (v: unknown, si: number): Sum => sumOf(v) ?? new Map([['[m]', si]]);

/** The drawn shapes of a model, in m; one whose values are not complete is left out. */
export function flatShapes(data: unknown, scope: Scope): Flat[] {
	const out: Flat[] = [], F = isObj(data) && isObj(data.geometry) ? arr(data.geometry.features) : [];
	F.forEach((f0, index) => {
		if (!isObj(f0) || f0.enabled === false || !DRAWN.has(str(f0.type)) || !isObj(f0.settings)) return;
		const s = f0.settings, type = str(f0.type), base = { id: str(f0.id), type, index, pointer: `/geometry/features/${index}` };
		const at = (v: unknown): number => { const r = lengthOf(v, scope); return typeof r === 'number' ? r : NaN; };
		const point = (v: unknown): Pt | null => { const [a, b] = parts(v), x = at(a), y = at(b); return Number.isFinite(x + y) ? { x, y, tx: textOf(sumOr(a, x)), ty: textOf(sumOr(b, y)) } : null; };
		const line = (p: Pt, q: Pt) => [p.x, p.y, q.x, q.y];
		if (type === 'array') {
			// the copies of a shape that is drawn itself; of others nothing is known here
			const f = out.find((x) => x.id === s.input), d = point(s.step);
			let n = NaN;
			try { const r = resolveQuantity(s.count, scope); n = r.na ? NaN : Math.round(r.si); } catch { /* said at its field */ }
			if (!f || !d || !(n >= 1) || (n * f.segs.length) / 4 > MOST_PIECES) return;
			const sx = sumOr(parts(s.step)[0], d.x), sy = sumOr(parts(s.step)[1], d.y), P: Pt[] = [], edges: Array<[number, number]> = [], segs: number[] = [];
			for (let k = 0; k < n; k++) {
				if (P.length + f.pts.length <= MOST_POINTS) { const o = P.length; for (const p of f.pts) P.push(k ? { x: p.x + k * d.x, y: p.y + k * d.y, tx: textOf(plus(sumOr(p.tx, p.x), sx, k)), ty: textOf(plus(sumOr(p.ty, p.y), sy, k)) } : p); for (const [a, b] of f.edges) edges.push([o + a, o + b]); }
				for (let i = 0; i < f.segs.length; i += 2) segs.push(f.segs[i]! + k * d.x, f.segs[i + 1]! + k * d.y);
			}
			const b = boxOf([f])!, x = f.step?.x ?? (b[0] + b[2]) / 2, y = f.step?.y ?? (b[1] + b[3]) / 2;
			out.push({ ...base, pts: P, corners: 0, edges, segs, closed: f.closed, step: { x, y, to: { x: x + d.x, y: y + d.y } } });
			return;
		}
		if (type === 'polygon' || type === 'polyline') {
			const pts = arr(s.points).map(point);
			if (pts.length < 2 || pts.some((p) => !p)) return;
			const P = pts as Pt[], closed = type === 'polygon', edges = P.map((_, i): [number, number] => [i, (i + 1) % P.length]).slice(0, closed ? undefined : -1);
			out.push({ ...base, pts: P, corners: P.length, edges, segs: edges.flatMap(([a, b]) => line(P[a]!, P[b]!)), closed });
			return;
		}
		const c = point(s.center);
		if (!c) return;
		const cx = sumOr(parts(s.center)[0], c.x), cy = sumOr(parts(s.center)[1], c.y);
		const off = (dx: number, wx: Sum | null, dy: number, wy: Sum | null, kx: number, ky: number): Pt => ({ x: c.x + kx * dx, y: c.y + ky * dy, tx: textOf(wx && kx ? plus(cx, wx, kx) : cx), ty: textOf(wy && ky ? plus(cy, wy, ky) : cy) });
		if (type === 'rect') {
			const [W, H] = parts(s.size), w = at(W), h = at(H);
			if (!(w > 0 && h > 0)) return;
			const a = sumOr(W, w), b = sumOr(H, h), P = ([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0], [0, 0]] as const).map(([i, j]) => off(w, a, h, b, i, j));
			const edges: Array<[number, number]> = [[0, 1], [1, 2], [2, 3], [3, 0]];
			out.push({ ...base, pts: P, corners: 4, edges, segs: edges.flatMap(([p, q]) => line(P[p]!, P[q]!)), closed: true });
			return;
		}
		const [A, B] = type === 'ellipse' ? parts(s.semiAxes) : [s.radius, s.radius], rx = at(A), ry = at(B);
		if (!(rx > 0 && ry > 0)) return;
		const turn = (v: unknown, or: number) => { try { const r = v === undefined ? null : resolveQuantity(v, scope); return r && !r.na ? r.si : or; } catch { return or; } };
		const rot = turn(s.rotation, 0), from = type === 'arc' ? turn(s.start, 0) : 0, to = type === 'arc' ? turn(s.end, 2 * Math.PI) : 2 * Math.PI, n = Math.max(8, Math.ceil((72 * Math.abs(to - from)) / (2 * Math.PI)));
		const on = (t: number): [number, number] => { const u = rx * Math.cos(t), v = ry * Math.sin(t); return [c.x + u * Math.cos(rot) - v * Math.sin(rot), c.y + u * Math.sin(rot) + v * Math.cos(rot)]; };
		const segs: number[] = [];
		for (let i = 0; i < n; i++) segs.push(...on(from + ((to - from) * i) / n), ...on(from + ((to - from) * (i + 1)) / n));
		const a = sumOr(A, rx), b = sumOr(B, ry), quarter = rot === 0 && type !== 'arc' ? ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const).map(([i, j]) => off(rx, a, ry, b, i, j)) : [];
		out.push({ ...base, pts: [c, ...quarter], corners: 0, edges: [], segs, closed: type !== 'arc', round: { x: c.x, y: c.y, rx, ry, rot, from, to } });
	});
	return out;
}
/** x0 y0 x1 y1 around the shapes; null without one */
export function boxOf(shapes: readonly Flat[]): [number, number, number, number] | null {
	const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
	for (const f of shapes) for (let i = 0; i < f.segs.length; i += 2) { b[0] = Math.min(b[0], f.segs[i]!); b[1] = Math.min(b[1], f.segs[i + 1]!); b[2] = Math.max(b[2], f.segs[i]!); b[3] = Math.max(b[3], f.segs[i + 1]!); }
	return Number.isFinite(b[0]) ? b : null;
}
/** An empty drawing area: twice the largest length among the parameters, else 20 mm across. */
export function emptyBox(scope: Scope, axisym: boolean): [number, number, number, number] {
	const L = Math.max(0, ...[...scope.values()].filter((p) => isLength(p.dim)).map((p) => Math.abs(p.si))) || 0.01;
	return axisym ? [0, -L, 2 * L, L] : [-L, -L, L, L];
}

/** 1, 2 or 5 times a power of ten, at least `min` px wide */
export function gridStep(px: number, min = 14): number {
	const a = min * px, e = 10 ** Math.floor(Math.log10(a));
	return tidy([1, 2, 5, 10].find((k) => k * e >= a * 0.999)! * e);
}
const tidy = (v: number, n = 12) => Number(v.toPrecision(n));
/** a place in m as text in the unit of the picture */
export const say = (v: number, u: Unit, n = 9): string => `${tidy(v * u.f, n) || 0} ${u.unit}`;

export interface Snapped extends Pt { /** what it lies on, for the note at the pointer */ on: string; kind: 'point' | 'edge' | 'axis' | 'grid' | 'free' }
export interface SnapIn {
	shapes: readonly Flat[]; /** m per px */ px: number; /** how near, px */ reach: number; unit: Unit; axisym?: boolean;
	/** no snapping: the place itself, to a tenth of a px */ free?: boolean; /** points of the line that is being drawn */ own?: readonly Pt[]; /** names of the axes */ names?: readonly [string, string];
}
const POINT: Record<string, string[]> = { rect: ['corner', 'corner', 'corner', 'corner', 'middle of a side', 'middle of a side', 'middle of a side', 'middle of a side', 'middle'], circle: ['middle', 'edge', 'edge', 'edge', 'edge'], ellipse: ['middle', 'edge', 'edge', 'edge', 'edge'], arc: ['middle'] };

export function snap(x: number, y: number, o: SnapIn): Snapped {
	const r = o.reach * o.px, u = o.unit, [nx, ny] = o.names ?? ['x', 'y'], half = !!o.axisym;
	if (half && x < 0) x = 0;
	const plain = (a: number, b: number, kind: Snapped['kind'], on: string): Snapped => ({ x: a, y: b, tx: say(a, u), ty: say(b, u), kind, on });
	const fine = (v: number) => { const g = 10 ** Math.floor(Math.log10(o.px)); return tidy(Math.round(v / g) * g); };
	if (o.free) return plain(fine(x), fine(y), 'free', '');
	let best: Snapped | null = null, d = r;
	for (const p of o.own ?? []) { const q = Math.hypot(p.x - x, p.y - y); if (q <= d) { d = q; best = { ...p, kind: 'point', on: 'point of this line' }; } }
	for (const f of o.shapes) f.pts.forEach((p, i) => { const q = Math.hypot(p.x - x, p.y - y); if (q < d && !(half && p.x < 0)) { d = q; best = { ...p, kind: 'point', on: `${POINT[f.type]?.[i] ?? 'point'} of ${f.id}` }; } });
	if (best) return best;
	const step = gridStep(o.px), grid = (v: number) => tidy(Math.round(v / step) * step);
	const ax = Math.abs(x) <= r, ay = Math.abs(y) <= r;
	// an edge that lies along an axis keeps its formula; on another one the point is computed
	d = r;
	for (const f of o.shapes) {
		for (const [i, j] of f.edges) {
			const p = f.pts[i]!, q = f.pts[j]!, L2 = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
			if (!L2) continue;
			const t = Math.min(1, Math.max(0, ((x - p.x) * (q.x - p.x) + (y - p.y) * (q.y - p.y)) / L2)), ex = p.x + t * (q.x - p.x), ey = p.y + t * (q.y - p.y), far = Math.hypot(ex - x, ey - y);
			if (far >= d) continue;
			d = far;
			const tol = 1e-9 * Math.sqrt(L2), on = `edge of ${f.id}`, inside = (v: number, a: number, b: number) => (v > Math.min(a, b) && v < Math.max(a, b) ? v : null);
			if (Math.abs(p.y - q.y) < tol) { const gx = inside(ax ? 0 : grid(x), p.x, q.x) ?? ex; best = { x: gx, y: p.y, tx: say(gx, u), ty: p.ty, kind: 'edge', on }; }
			else if (Math.abs(p.x - q.x) < tol) { const gy = inside(ay ? 0 : grid(y), p.y, q.y) ?? ey; best = { x: p.x, y: gy, tx: p.tx, ty: say(gy, u), kind: 'edge', on }; }
			else best = plain(ex, ey, 'edge', on);
		}
		const c = f.round;
		if (c && c.rx === c.ry) { const a = Math.atan2(y - c.y, x - c.x), far = Math.abs(Math.hypot(x - c.x, y - c.y) - c.rx); if (far < d && f.closed) { d = far; best = plain(c.x + c.rx * Math.cos(a), c.y + c.rx * Math.sin(a), 'edge', `edge of ${f.id}`); } }
	}
	if (best) return best;
	const gx = ax ? 0 : grid(x), gy = ay ? 0 : grid(y);
	return plain(gx, gy, ax || ay ? 'axis' : 'grid', ax && ay ? 'origin' : ax ? `${nx} = 0` : ay ? `${ny} = 0` : '');
}

// ---- typed values -----------------------------------------------------------------------------------------------
export type Typed = { si: number; text: string } | { error: string } | null;
const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
/** a typed length: a bare number is in the unit of the picture; null = nothing typed */
export function typedLength(s: string, u: Unit, scope: Scope): Typed {
	const t = s.trim();
	if (!t) return null;
	const text = NUMBER.test(t) ? `${Number(t)} ${u.unit}` : t, si = lengthOf(text, scope);
	return typeof si === 'number' ? { si, text } : { error: si };
}
/** a typed angle, a bare number in degrees; si in rad */
export function typedAngle(s: string, scope: Scope): Typed {
	const t = s.trim();
	if (!t) return null;
	const text = NUMBER.test(t) ? `${Number(t)} deg` : t;
	try { const r = resolveQuantity(text, scope); return r.na ? { error: 'has no value' } : isNumber(r.dim) ? { si: r.si, text } : { error: 'is no angle' }; } catch (e) { return { error: (e as Error).message.replace(/^expression "[^"]*": /, '') }; }
}
const DEG = Math.PI / 180;
/** direction and distance from one point to the next, as the boxes at the pointer show them */
export function polar(a: Pt, b: { x: number; y: number }): { length: number; angle: number } { const t = Math.atan2(b.y - a.y, b.x - a.x) / DEG; return { length: Math.hypot(b.x - a.x, b.y - a.y), angle: tidy(t === -180 ? 180 : t, 10) }; }

/** The next point of a line. What is not typed follows the pointer: the direction in steps of 15 degrees when it is near one, else whole degrees. */
export function nextPoint(from: Pt, to: Snapped | Pt, length: Typed, angle: Typed, u: Unit, scope: Scope): Pt | { error: string } {
	for (const t of [length, angle]) if (t && 'error' in t) return t;
	const L = length as { si: number; text: string } | null, A = angle as { si: number; text: string } | null;
	if (!L && !A) return to;
	if (L && !(L.si > 0)) return { error: 'the length must be above zero' };
	const p = polar(from, to), near = Math.round(p.angle / 15) * 15, deg = A ? A.si / DEG : Math.abs(p.angle - near) < 5 ? near : Math.round(p.angle);
	const len = L ?? (() => { const d = Math.max(0, p.length * Math.cos((p.angle - deg) * DEG)), v = Number((d * u.f).toPrecision(3)); return { si: v / u.f, text: `${v} ${u.unit}` }; })();
	if (!(len.si > 0)) return { error: 'move the pointer away from the last point' };
	const quarter = Math.round(deg / 90), straight = Math.abs(deg - 90 * quarter) < 1e-9 && (!A || isPlain(A.text) || /deg$/.test(A.text));
	const cos = straight ? [1, 0, -1, 0][((quarter % 4) + 4) % 4]! : Math.cos(deg * DEG), sin = straight ? [0, 1, 0, -1][((quarter % 4) + 4) % 4]! : Math.sin(deg * DEG);
	const at = (c: number, own: string, v: number, name: 'cos' | 'sin'): { v: number; t: string } => {
		if (c === 0) return { v, t: own };
		const to = v + len.si * c, base = sumOr(own, v);
		if (straight) return { v: to, t: textOf(plus(base, sumOr(len.text, len.si), c)) };
		if (isPlain(len.text) && (!A || isPlain(A.text) || /deg$/.test(A.text))) return { v: to, t: textOf(plus(base, new Map([[`[${u.unit}]`, tidy(len.si * c * u.f, 9)]]))) };
		const turn = A && !/^[-+\d.eE]+ deg$/.test(A.text) ? A.text : `${tidy(deg, 9)}[deg]`, s = sumOf(`(${len.text})*${name}(${turn})`);
		return { v: to, t: textOf(plus(base, s ?? new Map([[`[${u.unit}]`, tidy(len.si * c * u.f, 9)]]))) };
	};
	const X = at(cos, from.tx, from.x, 'cos'), Y = at(sin, from.ty, from.y, 'sin');
	return { x: X.v, y: Y.v, tx: X.t, ty: Y.t };
}
/** a point from typed coordinates; what is not typed follows the pointer */
export function placed(to: Pt, x: Typed, y: Typed, axisym = false): Pt | { error: string } {
	for (const t of [x, y]) if (t && 'error' in t) return t;
	const X = x as { si: number; text: string } | null, Y = y as { si: number; text: string } | null;
	if (axisym && X && X.si < 0) return { error: 'the radius cannot be below zero' };
	return { x: X?.si ?? to.x, y: Y?.si ?? to.y, tx: X?.text ?? to.tx, ty: Y?.text ?? to.ty };
}

// ---- the drawn shape --------------------------------------------------------------------------------------------
export type Made = { type: string; settings: Record<string, unknown> } | { error: string };

export function outline(pts: readonly Pt[], closed: boolean): Made {
	const P = pts.filter((p, i) => !i || p.x !== pts[i - 1]!.x || p.y !== pts[i - 1]!.y);
	if (closed && P.length > 1 && P[0]!.x === P.at(-1)!.x && P[0]!.y === P.at(-1)!.y) P.pop();
	if (P.length < (closed ? 3 : 2)) return { error: closed ? 'an area needs three points' : 'a line needs two points' };
	if (closed) { let a = 0, l = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]!; a += (p.x - P[0]!.x) * (q.y - P[0]!.y) - (q.x - P[0]!.x) * (p.y - P[0]!.y); l = Math.max(l, Math.hypot(q.x - p.x, q.y - p.y)); }); if (Math.abs(a) < 1e-9 * l * l) return { error: 'these points enclose no area' }; }
	return { type: closed ? 'polygon' : 'polyline', settings: { points: P.map((p) => [p.tx, p.ty]) } };
}
/** Two corners, or one and a typed width or height; the pointer says to which side. */
export function rectangle(a: Pt, b: Pt, w: Typed, h: Typed, u: Unit = { unit: 'm', f: 1 }): Made & { to?: Pt } {
	for (const t of [w, h]) if (t && 'error' in t) return t;
	const one = (from: number, tf: string, to: number, tt: string, typed: { si: number; text: string } | null): { size: Sum; mid: Sum; v: number; t: string; end: number } | null => {
		const s = to < from ? -1 : 1, d = typed?.si ?? Math.abs(to - from);
		if (!(d > 0)) return null;
		// one end on a formula, the other on the grid: the size is the number it reads, and it hangs on the formula
		if (!typed && isPlain(tf) !== isPlain(tt)) {
			const size = sumOr(say(d, u), d);
			return { size, mid: isPlain(tf) ? plus(sumOr(tt, to), size, -s / 2) : plus(sumOr(tf, from), size, s / 2), v: d, t: tt, end: to };
		}
		const A = sumOr(tf, from), size = typed ? sumOr(typed.text, d) : s > 0 ? plus(sumOr(tt, to), A, -1) : plus(A, sumOr(tt, to), -1);
		return { size, mid: typed ? plus(A, size, s / 2) : times(plus(A, sumOr(tt, to)), 0.5), v: d, t: typed ? textOf(plus(A, size, s)) : tt, end: from + s * d };
	};
	const X = one(a.x, a.tx, b.x, b.tx, w as never), Y = one(a.y, a.ty, b.y, b.ty, h as never);
	if (!X || !Y) return { error: 'width and height must be above zero' };
	return { type: 'rect', settings: { size: [textOf(X.size, u.unit), textOf(Y.size, u.unit)], center: [textOf(X.mid, u.unit), textOf(Y.mid, u.unit)] }, to: { x: X.end, y: Y.end, tx: X.t, ty: Y.t } };
}
export function circle(c: Pt, to: Pt, r: Typed, u: Unit): Made {
	if (r && 'error' in r) return r;
	const d = r ? r.si : Math.hypot(to.x - c.x, to.y - c.y);
	if (!(d > 0)) return { error: 'the radius must be above zero' };
	// a point straight beside the middle keeps its formula
	const along = (tc: string, tt: string) => isPlain(tc) === isPlain(tt);
	const text = r ? r.text : to.y === c.y && along(c.tx, to.tx) ? textOf(to.x > c.x ? plus(sumOr(to.tx, to.x), sumOr(c.tx, c.x), -1) : plus(sumOr(c.tx, c.x), sumOr(to.tx, to.x), -1)) : to.x === c.x && along(c.ty, to.ty) ? textOf(to.y > c.y ? plus(sumOr(to.ty, to.y), sumOr(c.ty, c.y), -1) : plus(sumOr(c.ty, c.y), sumOr(to.ty, to.y), -1)) : say(d, u, 6);
	return { type: 'circle', settings: { center: [c.tx, c.ty], radius: text } };
}
