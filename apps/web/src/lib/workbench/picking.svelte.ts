// SPDX-License-Identifier: GPL-3.0-or-later
// The selection field that is filled in the picture (DevLog-089 s.9). Each click is one `select` operation of the model.
// The first click at a place takes the part in front (or drops it when it is taken); another one there puts that back and
// does the same with the part behind it, and after the last one with nothing. With `byBody` a click on a body takes its outside faces that no
// other condition of the same physics has.
import type { Level } from '../post/entities';
import { kernelNames } from '../post/kernel-names';
import type { PickSink, ViewState } from '../gfx/view-state.svelte';
import { bodiesOfFaces, entities2d, entityName, faceTopology } from '../post/entities';
import { allCopies, axisEdges, copyWords, carry, clearOf, covered, facesOfBody, follow, heldByOthers, lastingName, listAt, meaning, merged, movedWords, outsideFaces, siblings, track, type Track } from '../state/pick';
import { arraysOf, getKeys, isObj, keysAt } from '../state/edit-base';
import type { TreeOp } from '../state/edit-ops';
import type { Session } from './session.svelte';

export interface PickTarget {
	/** the list in the model */
	pointer: string;
	kinds: readonly string[];
	/** what it is for: the name of the entry */
	label: string;
	/** a copied entry: the first click replaces what it brought along */
	fresh?: boolean;
}
export const LEVELS: readonly Level[] = ['dom', 'bnd', 'edg', 'pnt'];
const WORD = { dom: ['body', 'bodies'], bnd: ['face', 'faces'], edg: ['edge', 'edges'], pnt: ['point', 'points'] } as const;

/** `at`: the place of the selection when the operation is carried out; null = its entry is gone */
type Op = (op: TreeOp, what: string, at: (data: unknown) => string | null) => Promise<boolean>;

export class Picking implements PickSink {
	at = $state.raw<PickTarget | null>(null);
	/** level that is picked */
	kind = $state<Level>('dom');
	byBody = $state(false);
	/** a stored name the pointer is on in the form */
	tag = $state<string | null>(null);
	/** a part behind others that the last click took, and what is in front there */
	behind = $state.raw<{ id: string; front: string } | null>(null);
	/** why the last click took nothing */
	note = $state('');
	/** the list of bodies, faces and edges is open beside the picture */
	listed = $state(false);
	/** typed words that no field could store, by the place of the field now */
	typed = $state.raw<ReadonlyMap<string, readonly string[]>>(new Map());
	/** the entries of these fields, to find them again when a list has changed */
	private tracks = new Map<string, Track>();
	leave(pointer: string, words: readonly string[]) { if (!words.length && !this.typed.has(pointer)) return; const m = new Map(this.typed); if (words.length) { m.set(pointer, words); this.tracks.set(pointer, track(this.s()?.model.data, pointer)); } else { m.delete(pointer); this.tracks.delete(pointer); } this.typed = m; }
	/** After an edit: the words go along with their entry, and away with it for good. */
	keep(): void {
		if (!this.typed.size) return;
		const d = this.s()?.model.data, r = movedWords(d, this.typed, this.tracks);
		this.tracks = r.tracks;
		if (r.changed) this.typed = r.typed;
	}
	/** width that the list takes from the picture, px */
	aside = $state(0);
	/** the view that takes the clicks */
	view = $state.raw<ViewState | null>(null);
	/** the list as the clicks so far leave it, until the model has them */
	private ahead = $state.raw<string[] | null>(null);
	private under = 0;
	private last: { ids: string; i: number; list: string[]; fresh: boolean; after: string; x: number; y: number } | null = null;
	private s: () => Session | null;
	private op: Op;
	private moved: (entry: string) => void;
	/** the entry that is filled, to find it again when its list has changed */
	private track: Track | null = null;
	/** changes with every start, end and level: a click that was made before belongs to nothing any more */
	turn = 0;

	/** `moved`: the entry that is filled has another place in the model now */
	constructor(s: () => Session | null, op: Op, moved: (entry: string) => void = () => {}) { this.s = s; this.op = op; this.moved = moved; }

	readonly on = $derived.by(() => this.at !== null);
	readonly level = $derived.by((): Level => (this.byBody && this.kind === 'bnd' ? 'dom' : this.kind));
	private readonly mesh = $derived.by(() => this.s()?.mesh ?? null);
	/** only sketches of a 3D model are drawn: they are not its bodies yet */
	readonly sketch = $derived.by(() => !!this.s()?.picture?.sketch);
	readonly flat = $derived.by(() => this.mesh?.dim === 2);
	readonly stored = $derived.by((): string[] => (this.at ? (this.ahead ?? listAt(this.s()?.model.data, this.at.pointer)) : []));
	/** names the geometry has for edges and corners of the picture; most shapes have none */
	private readonly names = $derived.by((): Map<string, string> => { const V = this.view, m = this.mesh; return m && V?.ents && this.wants ? kernelNames(m, V.ents, V.lines) : new Map(); });
	private readonly wants = $derived.by(() => !!this.at?.kinds.some((k) => k === 'edg' || k === 'pnt'));
	/** stored names as ids of the picture */
	private drawn(ids: readonly string[]): string[] { const E = new Set(ids.filter((x) => x.startsWith('edg:'))); return [...ids.filter((x) => !E.has(x)), ...(E.size ? [...this.names].filter(([, k]) => E.has(k)).map(([v]) => v) : [])]; }
	readonly shown = $derived.by((): readonly string[] => this.drawn(this.stored));
	readonly held = $derived.by((): ReadonlySet<string> => new Set([...this.shown, ...covered(this.mesh?.entities, this.stored)]));
	/** number of drawn parts the names stand for; a name that is not drawn counts as one */
	readonly count = $derived.by((): number => { const m = meaning(this.mesh?.entities, this.stored); return new Set([...m].flatMap(([k, v]) => (v.length ? v : [k]))).size; });
	readonly lit = $derived.by((): readonly string[] => (this.tag ? this.drawn([this.tag]) : []));
	/** what other entries of the same list hold: part -> their name */
	readonly holders = $derived.by((): Map<string, string> => {
		const out = new Map<string, string>(), d = this.s()?.model.data;
		if (this.at) for (const x of siblings(d, this.at.pointer)) for (const p of [...meaning(this.mesh?.entities, (x.select as string[] | undefined) ?? []).values()].flat()) out.set(p, String(x.id ?? 'another entry'));
		return out;
	});
	/** the part under the pointer, by the stored name it belongs to */
	readonly over = $derived.by((): string | null => { const h = this.view?.hover ?? null; if (!h || !this.on) return null; const k = this.names.get(h) ?? h; for (const [x, ps] of this.means) if (x === k || ps.includes(k)) return x; return null; });
	/** what each stored name stands for; does not change with the pointer */
	private readonly means = $derived.by(() => meaning(this.mesh?.entities, this.stored));

	/** levels of the field: whether the picture has parts with names at each */
	levels(): Array<{ level: Level; no: string }> {
		const E = this.view?.ents;
		return LEVELS.filter((l) => this.at?.kinds.includes(l) && !(this.flat && l === 'edg')).map((level) => ({ level,
			no: !E ? '' : level === 'pnt' ? (E.pnt.some((p) => p.id.startsWith('pnt:')) ? '' : `the corners of these shapes have no name the model could keep`)
				: level === 'edg' ? (this.names.size ? '' : 'the edges of these shapes have no name the model could keep; stacks of layers have them') : '' }));
	}
	word(n: number, l: Level = this.kind): string { return this.flat && l === 'bnd' ? (n === 1 ? 'edge' : 'edges') : WORD[l][n === 1 ? 0 : 1]; }
	private readonly arrays = $derived.by(() => arraysOf(this.s()?.model.data));
	private readonly repeated = $derived.by(() => new Set([...this.arrays.values()].map((a) => a.of)));
	/** lists with the name of all copies in place of single ones */
	copies(list: readonly string[]) { return allCopies(this.arrays, list); }
	/** names added to a list, none twice; `had`: those that were in it */
	join(list: readonly string[], ids: readonly string[]) { return merged(this.mesh?.entities, list, ids); }
	/** short name of a part or a stored name */
	name(id: string): string {
		const w = this.arrays.size ? copyWords(this.arrays, this.repeated, id) : null;
		if (w) return w;
		const E = this.mesh?.entities, all = E && [E.domains, E.boundaries, E.edges ?? [], E.points ?? []].flat() as Array<{ id: string; label?: string }>;
		const one = meaning(E, [id]).get(id)!, e = all?.find((x) => x.id === (one.length === 1 ? one[0] : id));
		// the layer says nothing where the shape has only one part there
		if (e) return lastingName(E, e.id) === e.id ? entityName(e) : entityName(e).replace(/ in layer \S+$/, '');
		return this.view?.ents && / /.test(id) ? this.view.name(id) : id.replace(/^\w+:/, '');
	}

	start(t: PickTarget) {
		this.turn++; this.track = track(this.s()?.model.data, t.pointer);
		this.at = t; this.ahead = null; this.last = null; this.note = ''; this.behind = null; this.byBody = false;
		// faces are what most conditions are for, also where points are allowed
		this.kind = LEVELS.find((l) => t.kinds.includes(l)) ?? 'dom';
	}
	/** The entry again after the model has changed: at its new place, or the end of picking when it is gone. */
	sync(): boolean {
		const t = this.at, d = this.s()?.model.data;
		if (!t || !this.track) return false;
		const to = follow(d, this.track);
		if (to === null) { this.stop(); return false; }
		this.track = track(d, to);
		const up = to.slice(0, to.lastIndexOf('/')), k = keysAt(d, up), e = k ? getKeys(d, k) : null, label = isObj(e) && typeof e.id === 'string' && e.id ? e.id : t.label;
		if (to !== t.pointer || label !== t.label) this.at = { ...t, pointer: to, label };
		if (to !== t.pointer) this.moved(up);
		return true;
	}
	stop() { this.turn++; this.listed = false; this.track = null; this.at = null; this.last = null; this.note = ''; if (this.view) this.view.boxing = false; }
	setLevel(l: Level, byBody = false) { this.turn++; if (this.at?.kinds.includes(l)) { this.kind = l; this.byBody = byBody && l === 'bnd'; this.last = null; this.note = ''; } else if (l === 'dom' && this.at?.kinds.includes('bnd')) { this.kind = 'bnd'; this.byBody = true; this.last = null; this.note = ''; } }

	/** bodies beside each face, from the mesh itself: on a phone the picture may not have been open yet */
	private readonly beside = $derived.by((): number[][] => { const m = this.mesh; return !m ? [] : (this.view?.ents?.bodiesOf ?? (m.dim === 2 ? entities2d(m).bodies : bodiesOfFaces(m, faceTopology(m)))); });
	/** edges on the axis of a turned model */
	private readonly axis = $derived.by((): Set<string> => (this.mesh ? axisEdges(this.mesh) : new Set()));
	private outside(): string[] { const m = this.mesh; return m && this.at ? outsideFaces(this.s()?.model.data, m.entities, this.beside, this.at.pointer, this.axis) : []; }
	/** what a part of the picture stands for in this field; empty with the reason in `note` */
	private parts(id: string): string[] {
		const m = this.mesh;
		if (!m || !this.at) return [];
		if (this.byBody && id.startsWith('dom:')) {
			const all = facesOfBody(m.entities, this.beside, this.outside(), id), free = clearOf(m.entities, all, new Set(this.holders.keys()));
			if (!free.length) this.note = all.length ? `other conditions have every outside face of ${this.name(id)}` : `${this.name(id)} has no outside face`;
			return free;
		}
		if (this.axis.has(id) && this.at.pointer.startsWith('/physics/') && !covered(m.entities, this.stored).has(id)) { this.note = `${this.name(id)} is the axis of rotation, no surface: nothing can be set there`; return []; }
		if (/^(dom|bnd|edg|pnt):/.test(id)) return [id];
		const k = this.names.get(id);
		if (!k) this.note = `this ${id.startsWith('edg') ? 'edge' : 'corner'} has no name the model could keep`;
		return k ? [k] : [];
	}
	/** a click carried out on `list`, with what has to be said about it in `note` */
	private carry(list: readonly string[], parts: string[], on: boolean): string[] {
		const x = carry(this.mesh?.entities, list, parts, on), say = (l: string[]) => `${l.slice(0, 3).map((y) => this.name(y)).join(', ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''}`;
		this.note = x.stuck ? `${say(parts)} belongs to ${this.name(x.stuck)} and cannot be left out alone` : x.also.length ? `also takes ${say(x.also)}: no name stands for ${say(parts)} alone` : '';
		return x.ids;
	}

	tap = (ids: string[], e: { x: number; y: number; touch?: boolean }): void => {
		if (!this.at || !this.sync()) return;
		this.note = ''; this.behind = null;
		if (!ids.length) { this.last = null; return; }
		const p = this.last, key = ids.join(), held = this.stored.join();
		// again at the same place, and nothing else changed since: the click before is taken back, the next part behind is meant
		const again = !!p && p.ids === key && p.after === held && Math.hypot(e.x - p.x, e.y - p.y) < (e.touch ? 14 : 4);
		const list = again ? p.list : [...this.stored], fresh = again ? p.fresh : !!this.at.fresh, before = fresh ? [] : list;
		let c: string[] | null = null, i = again ? p.i + 1 : 0;
		for (; i < ids.length; i++) {
			const P = this.parts(ids[i]!);
			if (!P.length) { if (i === 0 && !again) break; continue; }
			const m = covered(this.mesh?.entities, before);
			c = this.carry(before, P, !P.every((x) => m.has(x) || before.includes(x)));
			if (i) this.behind = { id: ids[i]!, front: ids[0]! };
			break;
		}
		this.last = { ids: key, i: i >= ids.length ? -1 : i, list, fresh, after: (c ?? list).join(), x: e.x, y: e.y };
		// a click that takes nothing changes nothing; past the last part behind, all is as before the first click
		if (c) this.set(c); else if (again) this.set(list, undefined, fresh);
	};
	/** a row of the list of entities: its kind is picked from then on, where the field takes it */
	row = (id: string, level: Level): void => {
		if (!this.at) return;
		if (!this.at.kinds.includes(level) && !(this.byBody && level === 'dom')) { this.note = `this field takes ${LEVELS.filter((l) => this.at!.kinds.includes(l)).map((l) => this.word(2, l)).join(', ')}`; return; }
		if (this.level !== level) this.setLevel(level);
		this.tap([id], { x: -1e6, y: -1e6 });
	};
	take = (ids: string[]): void => {
		if (!this.at || !this.sync()) return;
		this.last = null; this.note = '';
		const P = [...new Set(ids.flatMap((x) => this.parts(x)))];
		if (P.length) this.set(this.carry(this.at.fresh ? [] : this.stored, P, true)); else this.note ||= `no ${this.word(1)} lies whole in the box`;
	};

	/** A shape clicked in the tree: its body by its own name, taken or dropped; for a list of faces its free outside. */
	body(f: string): void {
		if (!this.at || !this.sync()) return;
		this.last = null; this.note = ''; this.behind = null;
		const E = this.mesh?.entities, id = `dom:${f}`, parts = meaning(E, [id]).get(id)!, list = this.at.fresh ? [] : this.stored, kinds = this.at.kinds;
		if (!parts.length) { this.note = `${f} is no body of the picture`; return; }
		if (kinds.includes('dom')) {
			const held = covered(E, list);
			if (parts.every((p) => held.has(p))) { this.set(this.carry(list, parts, false)); return; }
			const m = meaning(E, list);
			this.set([...list.filter((x) => !m.get(x)!.length || !m.get(x)!.every((p) => parts.includes(p))), id]);
		} else if (kinds.includes('bnd')) {
			const out = this.outside(), faces = [...new Set(parts.flatMap((p) => facesOfBody(E!, this.beside, out, p)))], free = clearOf(E, faces, new Set(this.holders.keys()));
			if (!free.length) { this.note = faces.length ? `other conditions have every outside face of ${f}` : `${f} has no outside face`; return; }
			const held = covered(E, list);
			this.set(this.carry(list, free, !free.every((p) => held.has(p))));
		} else this.note = `this list takes no ${f}`;
	}
	/** Names for a list to choose from, by kind: a body in several parts by its own name, a face by the name that lasts. */
	choices(kinds: readonly string[], list: readonly string[]): Array<{ word: string; of: Array<{ id: string; label: string }> }> {
		const E = this.mesh?.entities;
		if (!E || this.sketch) return [];
		const held = covered(E, list);
		return LEVELS.filter((l) => kinds.includes(l)).map((l) => {
			const L = { dom: E.domains, bnd: E.boundaries, edg: E.edges ?? [], pnt: E.points ?? [] }[l], n = new Map<string, number>(), ids = new Set<string>();
			for (const e of L) { const w = e.id.replace(/#\d+$/, ''); if (w !== e.id) n.set(w, (n.get(w) ?? 0) + 1); }
			for (const e of L) if (!this.axis.has(e.id) && !held.has(e.id)) { const w = e.id.replace(/#\d+$/, ''); if ((n.get(w) ?? 0) > 1) ids.add(w); ids.add(lastingName(E, e.id)); }
			const word = this.word(2, l);
			return { word: word[0]!.toUpperCase() + word.slice(1), of: [...ids].map((id) => ({ id, label: `${this.name(id)}${n.has(id) ? `, all ${n.get(id)} parts` : ''}` })) };
		}).filter((g) => g.of.length);
	}

	/** the whole list, from a click, a tag or a menu: one operation */
	set(ids: readonly string[], pointer = this.at?.pointer, fresh = false): void {
		if (!pointer) return;
		const mine = pointer === this.at?.pointer, now = mine ? this.stored : listAt(this.s()?.model.data, pointer);
		if (mine && !!this.at!.fresh !== fresh) this.at = { ...this.at!, fresh };
		if (ids.length === now.length && ids.every((x, i) => x === now[i])) return;
		if (mine) this.ahead = [...ids];
		this.under++;
		// other edits can be on their way: the place is looked up when it is this one's turn
		const here = track(this.s()?.model.data, pointer), label = mine ? this.at!.label : 'the selection';
		void this.op({ op: 'select', pointer, set: [...ids] }, `select for ${label}`, (d) => follow(d, here)).finally(() => { if (--this.under === 0) this.ahead = null; });
	}
	/** every part of the kind, or those no other entry has */
	every(pointer: string, kinds: readonly string[], rest: boolean): string[] {
		const m = this.mesh, l = LEVELS.find((x) => kinds.includes(x));
		if (!m || this.sketch) return [];
		const all = l === 'dom' ? m.entities.domains.map((d) => d.id) : l === 'bnd' ? outsideFaces(this.s()?.model.data, m.entities, this.beside, pointer, this.axis) : [];
		const names = (l: string[]) => l.map((x) => lastingName(m.entities, x));
		if (!rest) return names(all);
		return names(clearOf(m.entities, all, heldByOthers(this.s()?.model.data, m.entities, pointer)));
	}
}
