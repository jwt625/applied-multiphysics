// SPDX-License-Identifier: GPL-3.0-or-later
// The view of the shown picture and the selection in it (DevLog-086): which entities are visible, selected and under
// the cursor. A saved view belongs to its picture (geometry, mesh, a plot group) and every edit is one operation of the
// model, so Undo works; the quick view keeps its own until the page closes. Geometry of overlays comes from the post
// worker (post/scene.ts).
import { token } from '../ui/palette';
import { untrack } from 'svelte';
import type { FieldData, Mesh } from '@amp/spec/types';
import type { View } from '@amp/spec';
import { viewLevel } from '@amp/spec/view-elements';
import { turnZ } from '@amp/post/array';
import type { Session } from '../workbench/session.svelte';
import { entities2d, type GeometryLines, type Level } from '../post/entities';
import type { Param, SceneRequest, Soup } from '../post/scene';
import type { Mode } from './Graphics.svelte';
import { hoverColor, markColor, pickColor, type Layers3D, type Shape } from './layers3d';
import { along, find, hide, inBox, invert, nameOf, nearLines, nextOf, resolve, savedView, show, showAll, showOnly, tidy, bodiesAt, viewPatch, type Entities, type Picture, type Pointer3D, type Shown } from './view-ops';

export interface ViewHost {
	s: Session;
	mode(): Mode;
	plot(): string | null;
	/** entities can be picked and views edited (workbench) */
	tools(): boolean;
	/** displacement of the 3D drawing and its scale */
	disp(): FieldData | null;
	/** its imaginary part, for a complex solution that moves or whose copies differ by a phase */
	dispIm(): FieldData | null;
	deform(): number;
	clip(): { n: [number, number, number]; d: number } | null;
	/** the overlays apply (no revolved body) */
	plain(): boolean;
	/** the picture stands still: the cursor can pick */
	still(): boolean;
	/** copies of the cell: place in the viewer frame, and displacement = a Re u - b Im u; null: the cell alone */
	copies(): readonly Copy3[] | null;
	/** entities highlighted from the model tree */
	tree(): readonly string[];
	/** a selection field that is filled by clicks (workbench/picking.svelte.ts) */
	pick?(): PickSink | null;
}
/** Takes the clicks while a selection field is filled. */
export interface PickSink {
	readonly on: boolean;
	/** another one with every start, end and level: a click made before is dropped */
	readonly turn: number;
	/** level of the entities under the cursor */
	readonly level: Level;
	/** what the field holds, and what a name in the form points at, as ids of the picture */
	readonly shown: readonly string[];
	readonly lit: readonly string[];
	/** every part that the names of the field stand for */
	readonly held: ReadonlySet<string>;
	tap(ids: string[], e: { x: number; y: number; touch?: boolean }): void;
	take(ids: string[]): void;
	/** a row of the list of entities */
	row(id: string, level: Level): void;
}

export interface Copy3 { off: readonly [number, number, number]; /** turn about z of a copy of a sector: cosine, sine */ rot?: [number, number]; a: number; b: number }
const ALONE: Copy3 = { off: [0, 0, 0], a: 1, b: 0 };

export class ViewState {
	private h: ViewHost;
	private quick = $state.raw<View | null>(null);
	/** level a click selects; off: clicks do what they did before (probes) */
	level = $state<Level | 'off'>('dom');
	selected = $state.raw<string[]>([]);
	hover = $state<string | null>(null);
	list = $state(false);
	boxing = $state(false);
	/** entities of the mesh in view */
	private got = $state.raw<{ mesh: Mesh; ents: Entities; lines: GeometryLines | null } | null>(null);
	private soups = $state.raw<{ mark?: Soup | null; select?: Soup | null; hover?: Soup | null }>({});
	/** elements drawn and all of them, and why a condition was refused */
	count = $state.raw<{ cells: number; total: number; error: string } | null>(null);
	faint = $state.raw<Soup | null>(null);

	constructor(h: ViewHost) {
		this.h = h;
		// entities: when a view, the list or a selection needs them; built once per mesh
		$effect(() => {
			const m = h.s.mesh;
			if (!m || !(this.view || h.tools() || this.pick || this.shared.length)) return;
			if (untrack(() => this.got?.mesh) === m) return;
			untrack(() => { this.selected = []; this.hover = null; });
			if (m.dim === 2) { const r = entities2d(m); this.got = { mesh: m, lines: null, ents: { dim: 2, dom: m.entities.domains, bnd: m.entities.boundaries, edg: [], pnt: r.points, bodiesOf: r.bodies } }; return; }
			void h.s.post.call<'entities'>({ type: 'entities' }).then((r) => { if (h.s.mesh === m) this.got = { mesh: m, lines: r, ents: { dim: 3, dom: m.entities.domains, bnd: m.entities.boundaries, edg: r.edges, pnt: r.points, bodiesOf: r.bodies } }; }).catch(() => {});
		});
		$effect(() => { if (this.ents) untrack(() => { this.pump(); const f = this.late2; this.late2 = null; f?.(); }); });
		// what was selected before is not what the keys for hide and show only mean while a field is filled
		$effect(() => { if (this.pick) untrack(() => { if (this.selected.length) this.selected = []; }); });
		for (const [k, ids] of [['mark', () => this.marked], ['select', () => this.chosen], ['hover', () => this.lit]] as const) $effect(() => this.fetch(k, ids()));
	}

	/** the field that takes the clicks now */
	private readonly sink = $derived.by((): PickSink | null => this.h.pick?.() ?? null);
	readonly pick = $derived.by((): PickSink | null => (this.sink?.on ? this.sink : null));
	/** what stands out as selected, and as pointed at */
	readonly chosen = $derived.by((): readonly string[] => (this.pick ? this.pick.shown : this.selected));
	readonly lit = $derived.by((): readonly string[] => (this.hover ? [this.hover] : (this.sink?.lit ?? [])));
	readonly ents = $derived.by((): Entities | null => (this.got && this.got.mesh === this.h.s.mesh ? this.got.ents : null));
	readonly lines = $derived.by((): GeometryLines | null => (this.got && this.got.mesh === this.h.s.mesh ? this.got.lines : null));
	readonly picture = $derived.by((): Picture | null => { const m = this.h.mode(), p = this.h.plot(); return m !== 'results' ? { kind: m } : p ? { kind: 'plot', id: p } : null; });
	private readonly text = $derived.by(() => { const v = this.picture ? savedView(this.h.s.model.data, this.picture) : this.quick; return v ? JSON.stringify(v) : ''; });
	/** the same object as long as nothing in it changes, so an edit elsewhere in the model redraws nothing */
	readonly view = $derived.by((): View | null => (this.text ? (JSON.parse(this.text) as View) : null));
	readonly shown = $derived.by((): Shown | null => (this.ents ? resolve(this.ents, this.view) : null));
	readonly levels = $derived.by((): Level[] => (this.ents?.dim === 2 ? ['dom', 'bnd', 'pnt'] : ['dom', 'bnd', 'edg', 'pnt']));
	/** the level clicks act on now */
	readonly active = $derived.by((): Level | null => (this.pick ? (this.h.plain() && this.h.still() && this.levels.includes(this.pick.level) ? this.pick.level : null) : this.h.tools() && this.h.plain() && this.h.still() && this.level !== 'off' && this.levels.includes(this.level) ? this.level : null));
	private readonly marked = $derived.by((): string[] => [...(this.view?.highlight ?? []), ...(this.h.s.mesh?.dim === 3 ? this.h.tree().filter((x) => x.startsWith('bnd:')) : [])]);

	/** what the worker needs to draw this view; null: everything, as without a view; undefined: entities not read yet */
	readonly request = $derived.by((): Omit<SceneRequest, 'on'> | null | undefined => {
		const v = this.view;
		if (!v || !(v.base || v.hide || v.show || v.elements)) return null;
		const s = this.shown, E = this.ents;
		if (!s || !E) return undefined;
		return { dom: s.dom, face: s.face, where: this.where, faint: v.rest === 'faint' };
	});
	/** condition on the elements, as the worker takes it */
	readonly where = $derived.by((): { src: string; params: Param[]; of: Uint8Array | null } | null => {
		const e = this.view?.elements, E = this.ents;
		if (!e || !E) return null;
		const P = this.h.s.activeParams, params = [...(P ?? new Map())].filter(([, p]) => Number.isFinite(p.si)).map(([k, p]): Param => [k, { si: p.si, dim: [...p.dim] }]);
		const of = e.of ? new Uint8Array(E.dom.length) : null;
		if (of) for (const i of find(E, e.of).dom) of[i] = 1;
		return { src: e.where, params, of };
	});

	private tok: Record<string, number> = {};
	private fetch(k: 'mark' | 'select' | 'hover', ids: readonly string[]) {
		const E = this.ents, m = this.h.s.mesh, t = (this.tok[k] = (this.tok[k] ?? 0) + 1);
		if (!E || !m || m.dim !== 3) return;
		const f = find(E, ids), flag = (n: number, L: number[]) => { const o = new Uint8Array(n); for (const i of L) o[i] = 1; return o; };
		if (!f.dom.length && !f.bnd.length) { untrack(() => { if (this.soups[k]) this.soups = { ...this.soups, [k]: null }; }); return; }
		void this.h.s.post.call<'soup'>({ type: 'soup', dom: f.dom.length ? flag(E.dom.length, f.dom) : null, bnd: f.bnd.length ? flag(E.bnd.length, f.bnd) : null })
			.then((r) => { if (t === this.tok[k] && this.h.s.mesh === m) this.soups = { ...this.soups, [k]: r }; }).catch(() => {});
	}

	private c0 = $derived.by((): [number, number, number] => {
		const m = this.h.s.mesh, c: [number, number, number] = [0, 0, 0];
		if (!m || m.dim !== 3) return c;
		for (let k = 0; k < 3; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < m.nodes.length; i += 3) { const x = m.nodes[i]!; if (x < lo) lo = x; if (x > hi) hi = x; } c[k] = (lo + hi) / 2; }
		return c;
	});
	/** edges of bodies that move: a body around a solid has its displacement at the shared nodes only, and stays */
	private readonly moving = $derived.by((): Uint8Array | null => {
		const m = this.h.s.mesh, U = this.h.disp()?.data, W = this.h.dispIm()?.data, E = this.ents;
		if (!m || m.dim !== 3 || !U || !E) return null;
		const D = m.cells.domain, C = m.cells.conn, npe = C.length / D.length, all = new Uint32Array(E.dom.length), on = new Uint32Array(E.dom.length);
		for (let e = 0; e < D.length; e++) { let k = 0; while (k < npe) { const i = 3 * C[npe * e + k]!; if (!(U[i] || U[i + 1] || U[i + 2] || W?.[i] || W?.[i + 1] || W?.[i + 2])) break; k++; } all[D[e]!]!++; if (k === npe) on[D[e]!]!++; }
		return Uint8Array.from(E.edg, (g) => (g.faces.some((f) => E.bodiesOf[f]!.some((d) => 2 * on[d]! > all[d]!)) ? 1 : 0));
	});
	private at(nodes: ArrayLike<number>): Shape {
		const N = this.h.s.mesh!.nodes, pos = new Float32Array(3 * nodes.length);
		for (let i = 0; i < nodes.length; i++) for (let k = 0; k < 3; k++) pos[3 * i + k] = N[3 * nodes[i]! + k]! - this.c0[k]!;
		return { pos, ...this.moves(nodes) };
	}
	private moves(nodes: ArrayLike<number>): { disp: Float32Array | null; dispIm: Float32Array | null } {
		const of = (f: FieldData | null) => { if (!f) return null; const o = new Float32Array(3 * nodes.length); for (let i = 0; i < nodes.length; i++) for (let k = 0; k < 3; k++) o[3 * i + k] = f.data[3 * nodes[i]! + k]!; return o; };
		return { disp: of(this.h.disp()), dispIm: of(this.h.dispIm()) };
	}
	/** nodes as they are drawn in a copy of the cell (viewer frame) */
	private placed(nodes: ArrayLike<number>, c: Copy3): Float32Array {
		const S = this.at(nodes), s = this.h.deform();
		for (let i = 0; i < S.pos.length; i++) S.pos[i] = S.pos[i]! + (c.rot ? 0 : c.off[i % 3]!) + s * (c.a * (S.disp?.[i] ?? 0) - c.b * (S.dispIm?.[i] ?? 0));
		if (c.rot) for (let i = 0; i < S.pos.length; i += 3) S.pos.set(turnZ(S.pos.subarray(i, i + 3), c.rot).map((x, k) => x + c.off[k]!), i);
		return S.pos;
	}
	private solid(r: Soup | null | undefined): Shape | null { return r ? { pos: r.pos, ...this.moves(r.node) } : null; }
	private pieces(keep: (edge: number) => boolean): Shape | null {
		const L = this.lines;
		if (!L) return null;
		const n: number[] = [];
		for (let i = 0; i < L.of.length; i++) if (keep(L.of[i]!)) n.push(L.seg[2 * i]!, L.seg[2 * i + 1]!);
		return n.length ? this.at(n) : null;
	}
	private edgesOf(ids: readonly string[]): Shape | null { const E = this.ents, s = E && ids.length ? new Set(find(E, ids).edg) : null; return s?.size ? this.pieces((e) => s.has(e)) : null; }
	private readonly outline = $derived.by(() => {
		if (this.view?.rest !== 'outline' || !this.shown || !this.ents || (this.shown.all && !this.view.elements)) return null;
		const off = new Set(find(this.ents, this.view.hide).edg);
		const mv = this.moving, a = this.pieces((e) => !off.has(e) && (!mv || mv[e] === 1)), b = mv && this.pieces((e) => !off.has(e) && !mv[e]);
		if (!a || !b) return a ?? (b && { pos: b.pos });
		const join = (p: Float32Array, q: Float32Array) => { const o = new Float32Array(p.length + q.length); o.set(p); o.set(q, p.length); return o; };
		return { pos: join(a.pos, b.pos), disp: join(a.disp!, new Float32Array(b.pos.length)), dispIm: a.dispIm ? join(a.dispIm, new Float32Array(b.pos.length)) : null };
	});
	private readonly still = $derived.by(() => { const o = this.view?.undeformed && this.h.disp() && this.h.deform() ? this.pieces(() => true) : null; return o && { pos: o.pos }; });
	private readonly markLines = $derived.by(() => this.edgesOf(this.marked));
	private readonly selLines = $derived.by(() => this.edgesOf(this.chosen));
	private readonly hovLines = $derived.by(() => (this.lit.length ? this.edgesOf(this.lit) : null));
	private readonly fMark = $derived.by(() => this.solid(this.soups.mark));
	private readonly fSel = $derived.by(() => this.solid(this.soups.select));
	private readonly fHov = $derived.by(() => this.solid(this.soups.hover));
	private readonly fFaint = $derived.by(() => (this.view?.rest === 'faint' ? this.solid(this.faint) : null));
	/** bodies that lie in each other while the model is being built */
	readonly shared = $derived.by(() => (this.h.mode() !== 'results' ? (this.h.s.picture?.overlap ?? []) : []));
	private readonly fShared = $derived.by((): Shape | null => {
		if (this.h.s.mesh?.dim !== 3) return null;
		const L = this.shared.map((o) => o.lines), pos = new Float32Array(L.reduce((n, l) => n + l.length, 0));
		let k = 0;
		for (const l of L) for (const x of l) { pos[k] = x - this.c0[k % 3]!; k++; }
		return k ? { pos } : null;
	});
	/** bodies left out of this picture, else its faces, edges and points */
	readonly hidden = $derived.by((): { n: number; word: string; all: boolean } | null => {
		const s = this.shown, E = this.ents;
		if (!s || !E || s.all || !this.h.plain()) return null;
		const WORDS = [['dom', 'body', 'bodies'], ['bnd', E.dim === 2 ? 'edge' : 'face', E.dim === 2 ? 'edges' : 'faces'], ['edg', 'edge', 'edges'], ['pnt', 'point', 'points']] as const;
		for (const [l, one, many] of WORDS) { const n = s[l].reduce((a, x) => a + (x ? 0 : 1), 0); if (n) return { n, word: n === 1 ? one : many, all: l === 'dom' && n === E.dom.length }; }
		return null;
	});
	readonly layers = $derived.by((): Layers3D | null => {
		if (!this.h.plain() || !this.ents) return null;
		return { faint: this.fFaint, mark: this.fMark, markColor: this.view?.highlightColor ?? markColor(), select: this.fSel, hover: !this.pick && this.selected.includes(this.hover ?? '') ? null : this.fHov, outline: this.outline, rest: this.still, markLines: this.markLines, selectLines: this.selLines, hoverLines: this.hovLines, sharedLines: this.fShared };
	});
	/** highlighted, selected and hovered points */
	readonly dots = $derived.by(() => {
		const E = this.ents;
		if (!E || !E.pnt.length) return [];
		const node = (ids: readonly string[], color: string) => find(E, ids).pnt.map((i) => ({ node: E.pnt[i]!.node, color, tip: E.pnt[i]!.label }));
		return [...node(this.marked, this.view?.highlightColor ?? markColor()), ...(this.active === 'pnt' ? E.pnt.flatMap((p, i) => (this.shown!.pnt[i] ? [{ node: p.node, color: token('--outline'), tip: p.label }] : [])) : []), ...node(this.chosen, pickColor()), ...node(this.lit, hoverColor())];
	});
	readonly dots3 = $derived.by(() => {
		if (!this.h.plain() || !this.h.still() || this.h.s.mesh?.dim !== 3) return [];
		const D = this.dots, n = D.map((d) => d.node);
		return !n.length ? [] : (this.h.copies() ?? [ALONE]).flatMap((c) => { const P = this.placed(n, c); return D.map((d, i) => ({ p: [P[3 * i]!, P[3 * i + 1]!, P[3 * i + 2]!] as [number, number, number], color: d.color, tip: d.tip })); });
	});

	/** element edges without those of hidden geometric edges */
	without(pairs: Int32Array): Int32Array {
		const E = this.ents, L = this.lines, m = this.h.s.mesh, off = E && this.view?.hide ? new Set(find(E, this.view.hide).edg) : null;
		if (!off?.size || !L || !m) return pairs;
		// a line piece of a curved element runs over the middle node: both ends of two pieces in a row
		const nn = m.nodes.length / 3, key = (a: number, b: number) => (a < b ? a * nn + b : b * nn + a), gone = new Set<number>();
		for (let i = 0; i < L.of.length; i++) if (off.has(L.of[i]!)) { gone.add(key(L.seg[2 * i]!, L.seg[2 * i + 1]!)); if (i + 1 < L.of.length && L.seg[2 * i + 1] === L.seg[2 * i + 2]) gone.add(key(L.seg[2 * i]!, L.seg[2 * i + 3]!)); }
		const out: number[] = [];
		for (let i = 0; i < pairs.length; i += 2) if (!gone.has(key(pairs[i]!, pairs[i + 1]!))) out.push(pairs[i]!, pairs[i + 1]!);
		return Int32Array.from(out);
	}
	// ---- 2D
	boundaries(ids: readonly string[]): Set<number> { const E = this.ents; if (!E) return new Set(); const f = find(E, ids); return new Set([...f.bnd, ...f.dom.flatMap((d) => E.bodiesOf.flatMap((b, i) => (b.includes(d) ? [i] : [])))]); }
	readonly dots2 = $derived.by(() => { const N = this.h.s.mesh?.nodes; return this.h.s.mesh?.dim === 2 && N ? this.dots.map((d) => ({ x: N[2 * d.node]!, y: N[2 * d.node + 1]!, color: d.color, tip: d.tip })) : []; });
	/** cursor over a 2D picture: point in m, m per px */
	pointer2 = (e: { kind: 'move' | 'click' | 'out'; x: number; y: number; px: number; shift: boolean; touch: boolean }, turn = this.turn): void => {
		const E = this.ents, m = this.h.s.mesh, l = this.active, s = this.shown;
		if (e.kind === 'click' && m?.dim === 2 && !E) { this.late2 = () => this.pointer2(e, turn); return; }
		if (e.kind === 'out' || !E || !m || !l || !s || m.dim !== 2) { this.hover = null; return; }
		const done = (ids: string[]) => { if (e.kind === 'move') this.hover = ids[0] ?? null; else if (turn === this.turn) this.click(ids, { x: e.x / e.px, y: e.y / e.px, shift: e.shift, touch: e.touch }, l); };
		// bodies that lie in each other: each of them, the one on top first
		if (l === 'dom' && this.shared.length) { done(bodiesAt(m, e.x, e.y).filter((d) => s.dom[d]).map((d) => E.dom[d]!.id)); return; }
		if (l === 'dom') { this.h.s.post.probe(e.x, e.y, (h) => done(h.hit && s.dom[h.hit.domain] ? [E.dom[h.hit.domain]!.id] : [])); return; }
		const N = m.nodes, tol = (e.touch ? 16 : 8) * e.px;
		if (l === 'pnt') { done(E.pnt.map((p, i) => ({ i, d: Math.hypot(N[2 * p.node]! - e.x, N[2 * p.node + 1]! - e.y) })).filter((p) => p.d < tol && s.pnt[p.i]).sort((a, b) => a.d - b.d).map((p) => E.pnt[p.i]!.id)); return; }
		const F = m.facets, w = F.type === 'line3' ? 3 : 2, P = new Float32Array(6 * F.boundary.length);
		for (let i = 0; i < F.boundary.length; i++) { const a = F.conn[w * i]!, b = F.conn[w * i + 1]!; P.set([(N[2 * a]! - e.x) / e.px, (N[2 * a + 1]! - e.y) / e.px, 1, (N[2 * b]! - e.x) / e.px, (N[2 * b + 1]! - e.y) / e.px, 1], 6 * i); }
		done(nearLines(P, F.boundary, 0, 0, tol / e.px, 2).filter((i) => s.bnd[i]).map((i) => E.bnd[i]!.id));
	};

	/** words for the footer: the entity under the cursor, else the selection */
	readonly over = $derived.by((): string => { const id = this.hover ?? (this.pick ? null : this.selected.length === 1 ? this.selected[0]! : null); return id ? this.name(id) : this.selected.length && !this.pick ? `${this.selected.length} selected` : ''; });
	name(id: string): string { return this.ents ? nameOf(this.ents, id) : id; }

	// ---- cursor
	private last: { ids: string[]; id: string; x: number; y: number; level: Level } | null = null;
	private busy = false;
	private next: Pointer3D | null = null;
	/** clicks wait for the one before, and for the entities of a new mesh: none is lost */
	private clicks: Array<{ e: Pointer3D; turn: number }> = [];
	private get turn(): number { return untrack(() => this.sink?.turn ?? 0); }
	private late2: (() => void) | null = null;
	private sent: { u: FieldData | null; a: number; b: number } | null = null;
	pointer = (e: Pointer3D): void => {
		if (e.kind === 'out') { this.next = null; this.hover = null; return; }
		if (e.kind === 'click') { this.clicks.push({ e, turn: this.turn }); this.next = null; } else this.next = e;
		this.pump();
	};
	private pump() {
		if (this.busy || (this.clicks.length && this.h.s.mesh && !this.ents)) return;
		while (this.clicks.length && this.clicks[0]!.turn !== this.turn) this.clicks.shift();
		const c = this.clicks.shift(), e = c?.e ?? this.next;
		if (!e) return;
		if (e.kind !== 'click') this.next = null;
		this.busy = true;
		void this.point(e, c?.turn ?? 0).catch(() => {}).finally(() => { this.busy = false; this.pump(); });
	}
	/** half size of the drawn cell with its displacement */
	private readonly reach = $derived.by(() => { const m = this.h.s.mesh!, h = [0, 0, 0], U = this.h.disp()?.data, W = this.h.dispIm()?.data; let u = 0; for (let i = 0; i < m.nodes.length; i++) { h[i % 3] = Math.max(h[i % 3]!, Math.abs(m.nodes[i]! - this.c0[i % 3]!)); if (U) u = Math.max(u, Math.hypot(U[i]!, W?.[i] ?? 0)); } return { h, u }; });
	/** copies the ray may meet, nearest first */
	private along(e: Pointer3D): Copy3[] {
		const C = this.h.copies();
		if (!C || C.length < 2) return [C?.[0] ?? ALONE];
		const { h, u } = this.reach, pad = this.h.deform() * u;
		return C.map((c) => { let lo = -Infinity, hi = Infinity; const O = turnZ(e.o.map((x, k) => x - c.off[k]!), c.rot, true), D = turnZ(e.d, c.rot, true); for (let k = 0; k < 3; k++) { const o = O[k]!, w = h[k]! + pad, a = (-w - o) / D[k]!, b = (w - o) / D[k]!; if (D[k] === 0) { if (Math.abs(o) > w) hi = -Infinity; continue; } lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b)); } return { c, lo, hi }; }).filter((x) => x.hi >= x.lo).sort((x, y) => x.lo - y.lo).slice(0, 8).map((x) => x.c);
	}
	private async point(e: Pointer3D, turn: number) {
		const l = this.active, E = this.ents, U = this.h.disp(), W = this.h.dispIm()?.data, clip = this.h.clip();
		if (!l || !E || !this.shown) return;
		let cands: string[] = [];
		for (const c of this.along(e)) {
			const news = !this.sent || U !== this.sent.u || c.a !== this.sent.a || c.b !== this.sent.b;
			this.sent = { u: U, a: c.a, b: c.b };
			const r = await this.h.s.post.call<'pick'>({ type: 'pick', o: turnZ([e.o[0] - c.off[0], e.o[1] - c.off[1], e.o[2] - c.off[2]], c.rot, true) as [number, number, number], d: turnZ(e.d, c.rot, true) as [number, number, number], scale: this.h.deform(), clip: clip && { n: turnZ(clip.n, c.rot, true) as [number, number, number], d: clip.d - clip.n.reduce((s, x, k) => s + x * c.off[k]!, 0) }, ...(news ? { disp: U ? Float64Array.from(U.data, (x, i) => c.a * x - c.b * (W?.[i] ?? 0)) : null } : {}) });
			cands = l === 'dom' || l === 'bnd' ? along(E, r.hits, l) : this.onScreen(e, l, r.hits.find((h) => h.drawn)?.t ?? Infinity, c);
			if (cands.length) break;
		}
		if (e.kind === 'move') { this.hover = cands[0] ?? null; return; }
		if (turn === this.turn) this.click(cands, e, l);
	}
	private onScreen(e: Pointer3D, l: 'edg' | 'pnt', front: number, c: Copy3): string[] {
		const E = this.ents!, L = this.lines, s = this.shown!, tol = e.touch ? 16 : 7;
		// a line on the surface itself is in front of it
		const f = front * (1 + 1e-3) + 1e-9;
		if (l === 'pnt') { const P = e.project(this.placed(E.pnt.flatMap((p) => [p.node, p.node]), c)); return nearLines(P, E.pnt.map((_, i) => i), e.x, e.y, tol + 3, f).filter((i) => s.pnt[i]).map((i) => E.pnt[i]!.id); }
		return L ? nearLines(e.project(this.placed(L.seg, c)), L.of, e.x, e.y, tol, f).filter((i) => s.edg[i]).map((i) => E.edg[i]!.id) : [];
	}
	/** a click: the first candidate; again at the same place: the next one behind; with Shift added or taken away */
	click(ids: string[], e: { x: number; y: number; shift: boolean; touch?: boolean }, l: Level) {
		if (this.pick) { this.pick.tap(ids, e); return; }
		const p = this.last, same = !!p && p.level === l && Math.hypot(e.x - p.x, e.y - p.y) < 4 && p.ids.join() === ids.join(), id = nextOf(ids, p?.id ?? null, same);
		this.last = id ? { ids, id, x: e.x, y: e.y, level: l } : null;
		if (!id) { if (!e.shift) this.select([]); return; }
		if (!e.shift) { this.select([id]); return; }
		const L = same ? this.selected.filter((x) => x !== p!.id) : this.selected;
		this.select(L.includes(id) ? L.filter((x) => x !== id) : [...L, id]);
	}
	onselect: ((ids: string[]) => void) | null = null;
	select(ids: string[]) { if (this.pick) { for (const x of ids) if (this.pick.level === viewLevel(x)) this.pick.tap([x], { x: -1e6, y: -1e6 }); return; } this.selected = ids; if (ids.length) this.onselect?.(ids); }
	box = (e: { rect: [number, number, number, number]; shift: boolean; project: (P: Float32Array) => Float32Array }): void => {
		const E = this.ents, L = this.lines, l = this.active, s = this.shown;
		if (!E || !L || !l || !s) return;
		// inside the box in any copy of the cell
		const got = new Set((this.h.copies() ?? [ALONE]).slice(0, 100).flatMap((c) => inBox(E, e.project(this.placed(L.seg, c)), L.of, e.project(this.placed(E.pnt.map((p) => p.node), c)), e.rect, l)));
		const ids = [...got].filter((i) => s[l][i]).map((i) => E[l][i]!.id);
		if (this.pick) this.pick.take(ids); else this.select(e.shift ? [...new Set([...this.selected, ...ids])] : ids);
		this.boxing = false;
	};

	// ---- edits
	/** save a view with its picture as one operation (the quick view: here only) */
	async put(v: View | null, what: string, drag = false): Promise<void> {
		const p = this.picture, m = this.h.s.model;
		if (!p) { this.quick = v; return; }
		const patch = viewPatch(m.data, p, v) as Parameters<typeof m.apply>[0];
		if (!patch.length) return;
		if (drag) await m.dragStep(patch, what); else await m.apply(patch, what);
	}
	set(part: Partial<View>, what: string, drag = false) { return this.put(tidy({ ...this.view, ...part }), what, drag); }
	endDrag() { this.h.s.model.endDrag(); }
	private words = (ids: readonly string[]) => (ids.length === 1 ? this.name(ids[0]!) : `${ids.length} entities`);
	hide(ids = this.selected) { if (this.ents && ids.length) { void this.put(hide(this.ents, this.view, ids), `hide ${this.words(ids)}`); this.hover = null; if (ids === this.selected) this.selected = []; } }
	show(ids: string[]) { if (this.ents && ids.length) void this.put(show(this.ents, this.view, ids), `show ${this.words(ids)}`); }
	only(ids = this.selected) { if (ids.length) { void this.put(showOnly(this.view, ids), `show only ${this.words(ids)}`); if (ids === this.selected) this.selected = []; } }
	all() { void this.put(showAll(this.view), 'show all'); }
	invert() { if (this.ents) void this.put(invert(this.ents, this.view, this.active ?? 'dom'), 'swap visible and hidden'); }
	mark(ids = this.selected) {
		const old = this.view?.highlight ?? [], on = ids.every((x) => old.includes(x));
		void this.set({ highlight: on ? old.filter((x) => !ids.includes(x)) : [...new Set([...old, ...ids])] }, `${on ? 'remove highlight of' : 'highlight'} ${this.words(ids)}`);
		this.selected = [];
	}
}
