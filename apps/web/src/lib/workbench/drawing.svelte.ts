// SPDX-License-Identifier: GPL-3.0-or-later
// Drawing of shapes in the picture of a 2D model, or in the flat view of the sketches of a 3D model. Clicks and typed
// values give points (state/draw.ts); the finished shape is one operation of the model tree. Nothing reaches the model
// before that, so Esc leaves no trace. The tool stays on for the next shape.
import { scopeOf } from '../engine/spec-adapter';
import { lengthUnit } from '../gfx/units';
import { boxOf, circle, emptyBox, flatShapes, gridStep, nextPoint, outline, placed, polar, rectangle, snap, typedAngle, typedLength, type Flat, type Made, type Pt, type Scope, type Snapped, type Typed, type Unit } from '../state/draw';
import { sketchNo } from '../state/edit-ops';
import type { Session } from './session.svelte';

export type DrawTool = 'line' | 'rect' | 'circle';
type Box = [number, number, number, number];
/** px from which a click snaps */
const REACH = 10, FINGER = 22;

export class Drawing {
	#session: () => Session | null;
	#insert: (type: string, settings: Record<string, unknown>) => Promise<boolean>;
	tool = $state<DrawTool | null>(null);
	/** the sketches of a 3D model lie flat in the picture */
	flat = $state(false);
	pts = $state.raw<Pt[]>([]);
	/** where the pointer is, snapped */
	at = $state.raw<Snapped | null>(null);
	/** the two boxes: x and y of the first point, then length and angle, width and height, or the radius */
	a = $state(''); b = $state('');
	snaps = $state(true);
	fault = $state('');
	/** m per px of the picture */
	px = $state(0);
	/** the frame stays while a shape is drawn */
	#frame = $state.raw<Box | null>(null);

	constructor(session: () => Session | null, add: (type: string, settings: Record<string, unknown>) => Promise<boolean>) { this.#session = session; this.#insert = add; }

	readonly #data = $derived.by(() => this.#session()?.model.data ?? null);
	readonly scope: Scope = $derived.by(() => scopeOf(this.#session()?.model.parsed?.params ?? new Map()));
	readonly shapes: Flat[] = $derived.by(() => (this.#data ? flatShapes(this.#data, this.scope) : []));
	readonly #geo = $derived((this.#data as { geometry?: { dim?: number; axisym?: boolean; features?: unknown[] } } | null)?.geometry);
	readonly dim = $derived(this.#geo?.dim ?? 0);
	readonly axisym = $derived(!!this.#geo?.axisym);
	readonly names: [string, string] = $derived(this.axisym ? ['r', 'z'] : ['x', 'y']);
	readonly box: Box = $derived.by(() => this.#frame ?? this.#own());
	readonly unit: Unit = $derived(lengthUnit(Math.max(this.box[2] - this.box[0], this.box[3] - this.box[1])));
	readonly step = $derived(this.px ? gridStep(this.px) : 0);
	/** the shapes with room to draw around them */
	#own(): Box {
		const b = boxOf(this.shapes);
		if (!b || !(b[2] > b[0] || b[3] > b[1])) return emptyBox(this.scope, this.axisym);
		const m = 0.12 * Math.max(b[2] - b[0], b[3] - b[1]);
		return [this.axisym ? Math.max(0, b[0] - m) : b[0] - m, b[1] - m, b[2] + m, b[3] + m];
	}
	/** the picture is a flat one that this draws, without a mesh */
	readonly on = $derived(!!this.tool || this.flat);

	/** why there is nothing to draw on */
	readonly no = $derived(this.dim === 1 ? 'not for a 1D model' : !this.dim ? 'no model' : sketchNo(this.#data) ? 'not with boxes and cylinders' : '');

	start(tool: DrawTool): void {
		if (this.tool === tool) { this.stop(); return; }
		if (this.no) return;
		this.#clear();
		this.tool = tool;
		this.#frame ??= this.#own();
		if (this.dim === 3) this.flat = true;
	}
	/** ends drawing; an outline that is not finished is gone */
	stop(): void { this.tool = null; this.#clear(); this.at = null; this.#frame = null; }
	setFlat(on: boolean): void { if (!on) this.stop(); this.flat = on; }
	#clear(): void { this.pts = []; this.a = this.b = ''; this.fault = ''; }

	// ---- the next point
	/** what the two boxes are called, '' = no box */
	readonly heads: [string, string] = $derived.by((): [string, string] => (!this.pts.length ? this.names : this.tool === 'line' ? ['length', 'angle'] : this.tool === 'rect' ? ['width', 'height'] : ['radius', '']));
	readonly #typed: [Typed, Typed] = $derived([typedLength(this.a, this.unit, this.scope), this.tool === 'line' && this.pts.length ? typedAngle(this.b, this.scope) : typedLength(this.b, this.unit, this.scope)]);
	/** where the next point goes, from the pointer and what is typed */
	readonly next: Pt | { error: string } | null = $derived.by(() => {
		if (!this.tool) return null;
		const [a, b] = this.#typed, last = this.pts.at(-1), at = this.at;
		if (!last) {
			if (at) return placed(at, a, b, this.axisym);
			return a || b ? (a && b ? placed({ x: 0, y: 0, tx: '', ty: '' }, a, b, this.axisym) : { error: 'type both, or click in the picture' }) : null;
		}
		if (this.tool === 'line') return at || a || b ? nextPoint(last, at ?? last, a, b, this.unit, this.scope) : null;
		// without a pointer: to the upper right
		const to = at ?? { ...last, x: last.x + 1e-12, y: last.y + 1e-12 };
		if (this.tool === 'rect') { if (!at && !(a && b)) return a || b ? { error: 'type both, or click in the picture' } : null; const r = rectangle(last, to, a, b, this.unit); return 'error' in r ? r : r.to!; }
		if (!at && !a) return null;
		const c = circle(last, to, a, this.unit);
		return 'error' in c ? c : a && 'si' in a ? { x: last.x + a.si, y: last.y, tx: '', ty: '' } : to;
	});
	readonly ready: Pt | null = $derived(this.next && !('error' in this.next) ? this.next : null);
	/** what the boxes show while nothing is typed */
	readonly live: [string, string] = $derived.by((): [string, string] => {
		const p = this.ready, last = this.pts.at(-1), say = (v: number) => String(Number((v * this.unit.f).toPrecision(4)));
		if (!p) return ['', ''];
		if (!last) return [p.tx || say(p.x), p.ty || say(p.y)];
		if (this.tool === 'rect') return [say(Math.abs(p.x - last.x)), say(Math.abs(p.y - last.y))];
		const q = polar(last, p);
		return [say(q.length), this.tool === 'line' ? `${Number(q.angle.toFixed(2))}°` : ''];
	});
	/** the drawn shape as it stands, x0 y0 x1 y1 */
	readonly draft: number[] = $derived.by(() => {
		const p = this.ready, P = this.pts, seg = (a: Pt, b: Pt) => [a.x, a.y, b.x, b.y];
		if (!P.length) return [];
		const own = P.slice(1).flatMap((q, i) => seg(P[i]!, q));
		if (!p) return own;
		const o = P[0]!;
		if (this.tool === 'rect') return [o.x, o.y, p.x, o.y, p.x, o.y, p.x, p.y, p.x, p.y, o.x, p.y, o.x, p.y, o.x, o.y];
		if (this.tool === 'circle') { const r = Math.hypot(p.x - o.x, p.y - o.y), at = (i: number) => [o.x + r * Math.cos((i * Math.PI) / 36), o.y + r * Math.sin((i * Math.PI) / 36)]; return Array.from({ length: 72 }, (_, i) => [...at(i), ...at(i + 1)]).flat(); }
		return [...own, ...seg(P.at(-1)!, p)];
	});

	/** pointer over the picture, m */
	point(e: { kind: 'move' | 'click' | 'out'; x: number; y: number; px: number; shift: boolean; touch: boolean }): void {
		if (!this.tool) return;
		if (e.kind === 'out') { this.at = null; return; }
		this.px = e.px;
		const own = this.tool === 'line' ? this.pts : [];
		const at = snap(e.x, e.y, { shapes: this.shapes, px: e.px, reach: e.touch ? FINGER : REACH, unit: this.unit, axisym: this.axisym, free: e.shift === this.snaps, own, names: this.names });
		this.at = at;
		if (e.kind === 'click') { void this.take(); if (e.touch) this.at = null; }
	}
	/** the next point is taken; the first one again closes the line, the last one again ends it open */
	async take(): Promise<void> {
		const n = this.next;
		if (!n || 'error' in n) { this.fault = n ? n.error : ''; return; }
		if (this.axisym && n.x < 0) { this.fault = 'the radius cannot be below zero'; return; }
		const P = this.pts, same = (q: Pt | undefined) => !!q && q.x === n.x && q.y === n.y;
		if (this.tool === 'line') {
			if (P.length > 2 && same(P[0])) return this.finish(true);
			if (P.length && same(P.at(-1))) return P.length > 1 ? this.finish(false) : undefined;
			this.pts = [...P, n];
		} else if (!P.length) this.pts = [n];
		else {
			const [a, b] = this.#typed, to = this.at ?? n;
			await this.#done(this.tool === 'rect' ? rectangle(P[0]!, to, a, b, this.unit) : circle(P[0]!, to, a, this.unit));
			return;
		}
		this.a = this.b = ''; this.fault = '';
	}
	async finish(closed: boolean): Promise<void> { await this.#done(outline(this.pts, closed)); }
	async #done(m: Made): Promise<void> {
		if ('error' in m) { this.fault = m.error; return; }
		this.#clear();
		this.at = null;
		await this.#insert(m.type, m.settings);
	}
	/** Enter: what is typed, else the outline is finished */
	enter(): void {
		if (this.a.trim() || this.b.trim()) void this.take();
		else if (this.tool === 'line' && this.pts.length > 1) void this.finish(this.pts.length > 2);
	}
	back(): void { if (this.a || this.b) this.a = this.b = ''; else this.pts = this.pts.slice(0, -1); this.fault = ''; }
	readonly said = $derived.by((): string => {
		if (this.fault) return this.fault;
		const e = this.next && 'error' in this.next && (this.a || this.b) ? this.next.error : '';
		return e || (this.at?.on ?? '');
	});
	readonly hint = $derived(this.tool === 'line' ? (this.pts.length ? `${this.pts.length} point${this.pts.length > 1 ? 's' : ''}` : 'First point') : this.tool === 'rect' ? (this.pts.length ? 'Opposite corner' : 'First corner') : this.pts.length ? 'Radius' : 'Middle');
}
