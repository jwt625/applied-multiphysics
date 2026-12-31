// SPDX-License-Identifier: GPL-3.0-or-later
// The selection field that is filled in the picture (DevLog-089 s.9). Each click is one `select` operation of the model.
// The first click at a place takes the part in front (or drops it when it is taken); another one there puts that back and
// does the same with the part behind it, and after the last one with nothing. With `byBody` a click on a body takes its outside faces that no
// other condition of the same physics has.
import type { Level } from '../post/entities';
import { kernelNames } from '../post/kernel-names';
import type { PickSink, ViewState } from '../gfx/view-state.svelte';
import { bodiesOfFaces, entities2d, entityName, faceTopology } from '../post/entities';
import { change, facesOfBody, heldByOthers, lastingName, listAt, meaning, outsideFaces, siblings } from '../state/pick';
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
	/** kept as "0 selected" when the last name goes, or left out of the model */
	required?: boolean;
}
export const LEVELS: readonly Level[] = ['dom', 'bnd', 'edg', 'pnt'];
const WORD = { dom: ['body', 'bodies'], bnd: ['face', 'faces'], edg: ['edge', 'edges'], pnt: ['point', 'points'] } as const;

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
	/** the view that takes the clicks */
	view = $state.raw<ViewState | null>(null);
	/** the list as the clicks so far leave it, until the model has them */
	private ahead = $state.raw<string[] | null>(null);
	private under = 0;
	private last: { ids: string; i: number; before: string[]; after: string; x: number; y: number } | null = null;
	private s: () => Session | null;
	private op: (op: TreeOp, what: string) => Promise<boolean>;

	constructor(s: () => Session | null, op: (op: TreeOp, what: string) => Promise<boolean>) { this.s = s; this.op = op; }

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
	readonly lit = $derived.by((): readonly string[] => (this.tag ? this.drawn([this.tag]) : []));
	/** what other entries of the same list hold: part -> their name */
	readonly holders = $derived.by((): Map<string, string> => {
		const out = new Map<string, string>(), d = this.s()?.model.data;
		if (this.at) for (const x of siblings(d, this.at.pointer)) for (const p of [...meaning(this.mesh?.entities, (x.select as string[] | undefined) ?? []).values()].flat()) out.set(p, String(x.id ?? 'another entry'));
		return out;
	});
	/** the part under the pointer, by the stored name it belongs to */
	readonly over = $derived.by((): string | null => { const h = this.view?.hover ?? null; if (!h || !this.on) return null; const k = this.names.get(h) ?? h; for (const [x, ps] of meaning(this.mesh?.entities, this.stored)) if (x === k || ps.includes(k)) return x; return null; });

	/** levels of the field: whether the picture has parts with names at each */
	levels(): Array<{ level: Level; no: string }> {
		const E = this.view?.ents;
		return LEVELS.filter((l) => this.at?.kinds.includes(l) && !(this.flat && l === 'edg')).map((level) => ({ level,
			no: !E ? '' : level === 'pnt' ? (E.pnt.some((p) => p.id.startsWith('pnt:')) ? '' : `the corners of these shapes have no name the model could keep`)
				: level === 'edg' ? (this.names.size ? '' : 'the edges of these shapes have no name the model could keep; stacks of layers have them') : '' }));
	}
	word(n: number, l: Level = this.kind): string { return this.flat && l === 'bnd' ? (n === 1 ? 'edge' : 'edges') : WORD[l][n === 1 ? 0 : 1]; }
	/** short name of a part or a stored name */
	name(id: string): string {
		const E = this.mesh?.entities, all = E && [E.domains, E.boundaries, E.edges ?? [], E.points ?? []].flat() as Array<{ id: string; label?: string }>;
		const one = meaning(E, [id]).get(id)!, e = all?.find((x) => x.id === (one.length === 1 ? one[0] : id));
		// the count of a height says nothing where the shape has only one part there
		if (e) return lastingName(E, e.id) === e.id ? entityName(e) : entityName(e).replace(/ in layer z\d+$/, '');
		return this.view?.ents && / /.test(id) ? this.view.name(id) : id.replace(/^\w+:/, '');
	}

	start(t: PickTarget) {
		this.at = t; this.ahead = null; this.last = null; this.note = ''; this.behind = null; this.byBody = false;
		// faces are what most conditions are for, also where points are allowed
		this.kind = LEVELS.find((l) => t.kinds.includes(l)) ?? 'dom';
	}
	stop() { this.at = null; this.last = null; this.note = ''; if (this.view) this.view.boxing = false; }
	setLevel(l: Level, byBody = false) { if (this.at?.kinds.includes(l)) { this.kind = l; this.byBody = byBody && l === 'bnd'; this.last = null; this.note = ''; } else if (l === 'dom' && this.at?.kinds.includes('bnd')) { this.kind = 'bnd'; this.byBody = true; this.last = null; this.note = ''; } }

	/** bodies beside each face, from the mesh itself: on a phone the picture may not have been open yet */
	private readonly beside = $derived.by((): number[][] => { const m = this.mesh; return !m ? [] : (this.view?.ents?.bodiesOf ?? (m.dim === 2 ? entities2d(m).bodies : bodiesOfFaces(m, faceTopology(m)))); });
	private outside(): string[] { const m = this.mesh; return m && this.at ? outsideFaces(this.s()?.model.data, m.entities, this.beside, this.at.pointer) : []; }
	/** what a part of the picture stands for in this field; empty with the reason in `note` */
	private parts(id: string): string[] {
		const m = this.mesh, E = this.view?.ents;
		if (!m || !E || !this.at) return [];
		if (this.byBody && id.startsWith('dom:')) {
			const all = facesOfBody(m.entities, this.beside, this.outside(), id), free = all.filter((f) => !this.holders.has(f));
			if (!free.length) this.note = all.length ? `other conditions have every outside face of ${this.name(id)}` : `${this.name(id)} has no outside face`;
			return free;
		}
		if (/^(dom|bnd|edg|pnt):/.test(id)) return [id];
		const k = this.names.get(id);
		if (!k) this.note = `this ${id.startsWith('edg') ? 'edge' : 'corner'} has no name the model could keep`;
		return k ? [k] : [];
	}
	private base(): string[] { const f = this.at?.fresh; if (f) this.at = { ...this.at!, fresh: false }; return f ? [] : this.stored; }
	private apply(c: readonly string[], parts: string[], on: boolean): string[] { const x = change(this.mesh?.entities, c, parts, on); return [...c.filter((y) => !x.remove.includes(y)), ...x.add.map((y) => lastingName(this.mesh?.entities, y))]; }

	tap = (ids: string[], e: { x: number; y: number; touch?: boolean }): void => {
		if (!this.at) return;
		this.note = ''; this.behind = null;
		if (!ids.length) { this.last = null; return; }
		const p = this.last, key = ids.join(), held = this.stored.join();
		// again at the same place, and nothing else changed since: the click before is taken back, the next part behind is meant
		const again = !!p && p.ids === key && p.after === held && Math.hypot(e.x - p.x, e.y - p.y) < (e.touch ? 14 : 4);
		const before = again ? p.before : this.base();
		let c = before, i = again ? p.i + 1 : 0;
		for (; i < ids.length; i++) {
			const P = this.parts(ids[i]!);
			if (!P.length) { if (i === 0 && !again) break; continue; }
			const m = new Set([...meaning(this.mesh?.entities, before).values()].flat());
			c = this.apply(before, P, !P.every((x) => m.has(x) || before.includes(x)));
			this.note = '';
			if (i) this.behind = { id: ids[i]!, front: ids[0]! };
			break;
		}
		this.last = { ids: key, i: i >= ids.length ? -1 : i, before, after: c.join(), x: e.x, y: e.y };
		this.set(c);
	};
	take = (ids: string[]): void => { this.last = null; this.note = ''; const P = [...new Set(ids.flatMap((x) => this.parts(x)))]; if (P.length) { this.note = ''; this.set(this.apply(this.base(), P, true)); } else this.note ||= `no ${this.word(1)} lies whole in the box`; };

	/** the whole list, from a click, a tag or a menu: one operation */
	set(ids: readonly string[], pointer = this.at?.pointer): void {
		if (!pointer) return;
		const mine = pointer === this.at?.pointer, now = mine ? this.stored : listAt(this.s()?.model.data, pointer);
		if (mine && this.at?.fresh) this.at = { ...this.at, fresh: false };
		if (ids.length === now.length && ids.every((x, i) => x === now[i])) return;
		if (mine) this.ahead = [...ids];
		this.under++;
		const label = mine ? this.at!.label : 'the selection';
		void this.op({ op: 'select', pointer, set: [...ids] }, `select for ${label}`).finally(() => { if (--this.under === 0) this.ahead = null; });
	}
	/** every part of the kind, or those no other entry has */
	every(pointer: string, kinds: readonly string[], rest: boolean): string[] {
		const m = this.mesh, l = LEVELS.find((x) => kinds.includes(x));
		if (!m || this.sketch) return [];
		const all = l === 'dom' ? m.entities.domains.map((d) => d.id) : l === 'bnd' ? outsideFaces(this.s()?.model.data, m.entities, this.beside, pointer) : [];
		const names = (l: string[]) => l.map((x) => lastingName(m.entities, x));
		if (!rest) return names(all);
		const held = heldByOthers(this.s()?.model.data, m.entities, pointer);
		return names(all.filter((x) => !held.has(x)));
	}
}
