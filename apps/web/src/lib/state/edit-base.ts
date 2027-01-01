// SPDX-License-Identifier: GPL-3.0-or-later
// What the operations of the model tree share (edit-ops.ts, block-ops.ts): locating a node, fresh ids, the places that
// refer to an id, and the dotted paths of provenance, assumptions and missing entries.
import { ENTITY_ID, namesInUse, NODE_ID, resolveDotted, type PathKey } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';

export type O = Record<string, unknown>;
export const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
export const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
export const str = (x: unknown): string => (typeof x === 'string' ? x : '');
export const esc = (k: string | number) => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
export const ptrOf = (keys: readonly PathKey[]) => keys.map((k) => `/${esc(k)}`).join('');
export const clone = <T>(x: T): T => structuredClone(x);

export type EditKind = 'param' | 'feature' | 'material' | 'phys' | 'bc' | 'coupling' | 'meshsize' | 'refine' | 'study' | 'result' | 'note';
/** Tree node kinds whose "+" adds a model node (the "+" of Results: results/plot-ops.ts). */
export const ADD_PARENTS = ['params', 'geometry', 'materials', 'physics', 'phys', 'couplings', 'mesh', 'studies'] as const;

export type EditResult =
	| { ok: true; patch: JsonPatchOp[]; id: string; pointer: string; note?: string }
	| { ok: false; reason: string };

/** One entry of a model "+" menu. */
export interface ModelMenuEntry {
	/** pointer of the parent: '/params', '/geometry', '/materials', '/physics', '/physics/<i>', '/couplings', '/mesh', '/studies' */
	parent: string;
	kind: EditKind;
	type: string;
	label: string;
	/** the entry by the words of the model file, where the label says it in plain ones */
	raw?: string;
	tip: string;
	disabled?: string;
	/** heading above this and the next entries */
	head?: string;
	/** coupling: the two physics */
	from?: string;
	to?: string;
}

export type TreeOp =
	/** from, to: ids of the two physics of a coupling; value: of a parameter; settings: of a shape that is complete already, as a drawn one is */
	| { op: 'add'; parent: string; type: string; id?: string; from?: string; to?: string; value?: number | string; settings?: O }
	/** free: also take it out of the selections and lists that hold it; without it such an entry is not deleted */
	| { op: 'delete'; pointer: string; free?: boolean }
	| { op: 'duplicate'; pointer: string; id?: string }
	| { op: 'rename'; pointer: string; id: string }
	/** an array behind a shape, with what used the shape using the array; settings: count and step to start with */
	| { op: 'repeat'; pointer: string; settings?: O }
	/** several complete shapes at once, as an import brings them */
	| { op: 'shapes'; shapes: ReadonlyArray<{ type: string; id: string; settings: O }> }
	/** one place up (-1) or down (1) in its list */
	| { op: 'move'; pointer: string; by: -1 | 1 }
	/** the rows of a list, such as the points of an outline or the layers of an extrusion; `from`: the old row each one comes from (null = new), else found by comparing */
	| { op: 'rows'; pointer: string; rows: readonly unknown[]; from?: ReadonlyArray<number | null> }
	/** switch a shape, a condition or a results node off or on (`enabled: false`) */
	| { op: 'toggle'; pointer: string }
	/** fields of a source, an assumption or an open point (note-ops.ts); null or an empty text takes a field away */
	| { op: 'set'; pointer: string; settings: O }
	/** names of a selection: `pointer` is the list, or the entry that has one `select`; `set` replaces, else `remove` then `add` */
	| { op: 'select'; pointer: string; set?: readonly string[]; add?: readonly string[]; remove?: readonly string[] };

/** Validation issues of a spec (for the rename guard); only `message` and `pointer` are read. */
export type Validator = (data: unknown) => ReadonlyArray<{ pointer: string; message: string }>;

/** What a rename would add to the open points of a model. Both names count as the same word, and only as whole words. */
export function renameProblem(validate: Validator, data: unknown, doc: unknown, from: string, to: string): string {
	const name = new RegExp(`(?<![A-Za-z0-9_-])(${reEsc(from)}|${reEsc(to)})(?![A-Za-z0-9_-])`, 'g');
	const key = (i: { pointer: string; message: string }) => `${i.pointer} ${i.message}`.replace(name, '*');
	const before = new Set(validate(data).map(key)), added = validate(doc).filter((i) => !before.has(key(i)));
	return added.length ? `renaming '${from}' to '${to}' would add ${added.length} validation issue(s): ${added.slice(0, 3).map((i) => `${i.pointer}: ${i.message}`).join('; ')}` : '';
}

// ---- locating nodes ----------------------------------------------------------------------------------------------

/** Concrete keys of a pointer; `@id` tokens address array elements by id. Null when it does not resolve. */
export function keysAt(data: unknown, pointer: string): PathKey[] | null {
	if (pointer === '') return [];
	if (!pointer.startsWith('/')) return null;
	const keys: PathKey[] = [];
	let cur: unknown = data;
	for (const raw of pointer.slice(1).split('/')) {
		const t = raw.replace(/~1/g, '/').replace(/~0/g, '~');
		if (Array.isArray(cur)) {
			const i = t.startsWith('@') ? cur.findIndex((e) => isObj(e) && e.id === t.slice(1)) : /^\d+$/.test(t) ? Number(t) : -1;
			if (i < 0 || i >= cur.length) return null;
			keys.push(i);
			cur = cur[i];
		} else if (isObj(cur) && Object.hasOwn(cur, t)) {
			keys.push(t);
			cur = cur[t];
		} else return null;
	}
	return keys;
}
export function getKeys(data: unknown, keys: readonly PathKey[]): unknown {
	let cur = data;
	for (const k of keys) cur = Array.isArray(cur) ? cur[k as number] : isObj(cur) ? cur[k as string] : undefined;
	return cur;
}

export interface EditTarget {
	kind: EditKind;
	/** canonical pointer (indices) of the node and of its array */
	pointer: string;
	list: string;
	keys: PathKey[];
	index: number;
	node: O;
	id: string;
	/** physics type of the condition's physics (bc) or of the node (phys) */
	physicsType?: string;
}

/** The list element at a pointer (`/geometry/features/<i>`, `/materials/<i>`, `/physics/<i>`, `/physics/<i>/bcs/<j>`, `/couplings/<i>`, `/studies/<i>`,
 *  `/mesh/refine/<i>`, results nodes; `@id` tokens accepted). Parameters and the mesh size are no list elements: state/block-ops.ts. */
export function editTarget(data: unknown, pointer: string): EditTarget | null {
	const keys = keysAt(data, pointer);
	if (!keys) return null;
	const node = getKeys(data, keys);
	if (!isObj(node)) return null;
	const k = keys.map(String).join('/');
	let kind: EditKind | null = null;
	if (/^geometry\/features\/\d+$/.test(k)) kind = 'feature';
	else if (/^materials\/\d+$/.test(k)) kind = 'material';
	else if (/^physics\/\d+$/.test(k)) kind = 'phys';
	else if (/^physics\/\d+\/bcs\/\d+$/.test(k)) kind = 'bc';
	else if (/^couplings\/\d+$/.test(k)) kind = 'coupling';
	else if (/^studies\/\d+$/.test(k)) kind = 'study';
	else if (/^mesh\/refine\/\d+$/.test(k)) kind = 'refine';
	else if (/^results\/(datasets|evaluations|tables|plots)\/\d+(\/items\/\d+)?$/.test(k)) kind = 'result';
	if (!kind) return null;
	const index = keys.at(-1) as number;
	const out: EditTarget = { kind, pointer: ptrOf(keys), list: ptrOf(keys.slice(0, -1)), keys, index, node, id: str(node.id) };
	const ph = kind === 'phys' ? node : kind === 'bc' ? getKeys(data, keys.slice(0, 2)) : null;
	if (isObj(ph) && typeof ph.type === 'string') out.physicsType = ph.type;
	return out;
}

/** Every string at an `id` key anywhere in the data, also of inner entries such as layers: what a made-up name keeps clear of. */
export function allIds(data: unknown, out = new Set<string>()): Set<string> {
	if (Array.isArray(data)) for (const x of data) allIds(x, out);
	else if (isObj(data)) for (const [k, v] of Object.entries(data)) { if (k === 'id' && typeof v === 'string') out.add(v); else allIds(v, out); }
	return out;
}
/** First free id `<prefix><n>` (n from 1); the prefix is reduced to id characters. */
export function freshId(used: Set<string>, prefix: string): string {
	let p = prefix.replace(/[^A-Za-z0-9_]/g, '_').replace(/^[^A-Za-z_]+/, '') || 'n';
	if (p.length > 56) p = p.slice(0, 56);
	for (let n = 1; ; n++) { const id = `${p}${n}`; if (!used.has(id)) { used.add(id); return id; } }
}

/** Why `id` cannot be a new node id ('' when it can). */
export function idProblem(data: unknown, id: string, except?: string): string {
	if (!NODE_ID.test(id)) return `'${id}' is not a valid id: a letter or underscore, then letters, digits, _ or - (at most 64)`;
	// as the check of the file has it: the model itself, a layer or another inner entry may be called the same
	const has = id === except ? undefined : namesInUse(data).get(id);
	if (has) return `id '${id}' is already used in this model, by ${/^[aeiou]/.test(has) ? 'an' : 'a'} ${has}`;
	return '';
}

// ---- references --------------------------------------------------------------------------------------------------

/** Keys whose string values are free text (never references). */
export const TEXT_KEYS = new Set(['label', 'description', 'title', 'text', 'note', 'source', 'what', 'date', 'basis', 'schema', 'type', 'unit', 'ref', 'mesher']);
/** Top-level sections whose strings are dotted paths or prose, handled separately. */
export const PATH_SECTIONS = new Set(['provenance', 'assumptions', 'missing']);

const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** `<id>.` as an expression prefix (not after a letter, digit, `_` or `.`); selection strings are not expressions. */
export const exprRe = (id: string) => new RegExp(`(^|[^A-Za-z0-9_.])${reEsc(id)}(?=\\.[A-Za-z_])`, 'g');

/** A name of a part: `dom:a.3&b.top#2` = shapes a and b, their parts '.3' and '.top', `rest` '.top#2' of the last one. */
export interface SelName { kind: string; pieces: string[]; subs: string[]; rest: string }
export function selPieces(s: string): SelName | null {
	const m = ENTITY_ID.exec(s);
	if (!m) return null;
	const p = m[2]!.split('&').map((x) => { const k = x.indexOf('.'); return k < 0 ? [x, ''] : [x.slice(0, k), x.slice(k)]; });
	return { kind: m[1]!, pieces: p.map((x) => x[0]!), subs: p.map((x, k) => (k === p.length - 1 ? (m[3] ?? '') : x[1]!)), rest: `${m[3] ?? ''}${m[4] ?? ''}` };
}
/** the name again, with `rest` after the last shape */
export const selText = (s: SelName, rest = s.rest): string => `${s.kind}:${s.pieces.map((p, k) => p + (k === s.pieces.length - 1 ? '' : s.subs[k])).join('&')}${rest}`;

/** per array: the shape it repeats, through arrays of arrays, and the shapes inside that one, whose names stand after
 *  the number of the copy (`teeth.3.core.top`, of all copies `teeth.core.top`) */
export type Arrays = ReadonlyMap<string, { of: string; inner: ReadonlySet<string> }>;
export function arraysOf(data: unknown): Arrays {
	const F = new Map(arr(isObj(data) && isObj(data.geometry) ? data.geometry.features : null).filter(isObj).map((f) => [str(f.id), f])), out = new Map<string, { of: string; inner: Set<string> }>();
	const inputs = (f: O | undefined): string[] => { const s = f && isObj(f.settings) ? f.settings : {}; return [s.input, s.base, ...arr(s.inputs), ...arr(s.tools)].filter((x): x is string => typeof x === 'string'); };
	for (const [id, f] of F) if (f.type === 'array') {
		let of = id;
		for (let k = 0; k <= F.size && F.get(of)?.type === 'array'; k++) of = inputs(F.get(of))[0] ?? '';
		const inner = new Set<string>(), walk = (x: string) => { for (const y of inputs(F.get(x))) if (!inner.has(y)) { inner.add(y); walk(y); } };
		walk(of); out.set(id, { of, inner });
	}
	return out;
}
/** In a part of the name of an array ('.3.core.top'): which shape's own part is meant, and how much stands before it. */
export function insideCopy(A: Arrays, shape: string, sub: string): { shape: string; before: string } {
	const a = A.get(shape), n = /^(?:\.\d+)+(?=\.|$)/.exec(sub)?.[0] ?? '';
	if (!a) return { shape, before: '' };
	const next = /^\.([^.#]+)/.exec(sub.slice(n.length))?.[1];
	if (next && a.inner.has(next)) { const in2 = insideCopy(A, next, sub.slice(n.length + 1 + next.length)); return { shape: in2.shape, before: `${n}.${next}${in2.before}` }; }
	return { shape: a.of, before: n };
}
/** every shape a name says, also those behind the number of a copy */
export function shapesIn(A: Arrays, s: SelName): string[] {
	return s.pieces.flatMap((p, k) => { const b = A.has(p) ? insideCopy(A, p, s.subs[k]!).before : ''; return [p, ...b.split('.').filter((x) => x && !/^\d+$/.test(x))]; });
}
/** the name after the shape `from` is called `to` */
export function renameIn(A: Arrays, s: SelName, from: string, to: string): string {
	const sub = (p: string, x: string) => { const b = A.has(p) ? insideCopy(A, p, x.replace(/#.*$/, '')).before : ''; return b.split('.').map((y) => (y === from ? to : y)).join('.') + x.slice(b.length); };
	const last = s.pieces.length - 1;
	return selText({ ...s, pieces: s.pieces.map((p) => (p === from ? to : p)), subs: s.subs.map((x, k) => (k === last ? x : sub(s.pieces[k]!, x))) }, sub(s.pieces[last]!, s.rest));
}

/** Places (JSON Pointers) where `id` is referenced, outside `skip` (a pointer prefix) and the path sections. */
export function referencesTo(data: unknown, id: string, skip = ''): string[] {
	const out: string[] = [];
	const re = exprRe(id), A = arraysOf(data);
	const walk = (v: unknown, keys: PathKey[], key: string) => {
		const p = ptrOf(keys);
		if (skip && (p === skip || p.startsWith(`${skip}/`))) return;
		if (keys.length === 1 && PATH_SECTIONS.has(String(keys[0]))) return;
		if (typeof v === 'string') {
			if (TEXT_KEYS.has(key)) return;
			const sel = selPieces(v);
			re.lastIndex = 0;
			if (v === id || (sel ? shapesIn(A, sel).includes(id) : re.test(v))) out.push(p);
			return;
		}
		if (Array.isArray(v)) { v.forEach((x, i) => walk(x, [...keys, i], key)); return; }
		if (isObj(v)) for (const [k, x] of Object.entries(v)) {
			if (k === 'id') continue;
			// record keys `<physics>.<field>` (results parity)
			if (key === 'parity' && (k === id || k.startsWith(`${id}.`))) out.push(`${p}/${esc(k)}`);
			// and `<material>` (dispersion of a study)
			if (key === 'dndlambda' && k === id) out.push(`${p}/${esc(k)}`);
			walk(x, [...keys, k], k);
		}
	};
	walk(data, [], '');
	return out;
}

/** Dotted-path holders of the spec: provenance keys, assumption paths, missing paths. */
interface DottedSite { where: 'prov' | 'assume' | 'missing'; i?: number; j?: number; path: string }
function dottedSites(data: unknown): DottedSite[] {
	if (!isObj(data)) return [];
	const out: DottedSite[] = [];
	const prov = isObj(data.provenance) && isObj(data.provenance.values) ? data.provenance.values : {};
	for (const k of Object.keys(prov)) out.push({ where: 'prov', path: k });
	arr(data.assumptions).forEach((a, i) => { if (isObj(a)) arr(a.paths).forEach((p, j) => { if (typeof p === 'string') out.push({ where: 'assume', i, j, path: p }); }); });
	arr(data.missing).forEach((m, i) => { if (isObj(m) && typeof m.path === 'string') out.push({ where: 'missing', i, path: m.path }); });
	return out;
}
export const startsWithKeys = (a: readonly PathKey[], b: readonly PathKey[]) => a.length >= b.length && b.every((k, i) => a[i] === k);

/**
 * Rewrite the dotted paths of `doc` (a clone of `data`) for a node at `keys`: `rename` replaces the id segment;
 * `remove` drops paths into the node and shifts index segments of later siblings down by one; `swap` trades places with the element at that index; `insertAfter` (a copy
 * inserted right after the node) shifts index segments of later siblings up by one (paths into the node stay).
 */
export function rewriteDotted(data: unknown, doc: O, keys: readonly PathKey[], act: { rename: string } | { remove: true } | { insertAfter: true } | { swap: number }): { missingGone: number[] } {
	const d = keys.length - 1;
	const list = keys.slice(0, -1), idx = keys[d] as number;
	const own = getKeys(data, keys), id = typeof idx === 'string' ? idx : isObj(own) ? str(own.id) : '';
	const missingGone: number[] = [];
	const provOld = isObj(doc.provenance) && isObj(doc.provenance.values) ? doc.provenance.values : null;
	const newProv: Array<[string, unknown]> = [];
	const dropAssume = new Map<number, Set<number>>();
	const fixAssume = new Map<string, string>();
	for (const s of dottedSites(data)) {
		const k = resolveDotted(data, s.path);
		if (!k) continue;
		const seg = s.path.split('.');
		if (seg.length !== k.length) continue;
		let next: string | null = s.path;
		if ('swap' in act) {
			if (startsWithKeys(k, list) && (k[d] === idx || k[d] === act.swap) && /^\d+$/.test(seg[d]!)) { seg[d] = String(k[d] === idx ? act.swap : idx); next = seg.join('.'); }
		} else if (startsWithKeys(k, keys)) {
			if ('rename' in act) { if (seg[d] === id) { seg[d] = act.rename; next = seg.join('.'); } }
			else if ('remove' in act) next = null;
		} else if (!('rename' in act) && startsWithKeys(k, list) && (k[d] as number) > idx && /^\d+$/.test(seg[d]!)) {
			seg[d] = String((k[d] as number) + ('remove' in act ? -1 : 1));
			next = seg.join('.');
		}
		if (next === s.path) continue;
		if (s.where === 'prov' && provOld) newProv.push([s.path, next]);
		else if (s.where === 'assume') {
			if (next === null) { const set = dropAssume.get(s.i!) ?? new Set(); set.add(s.j!); dropAssume.set(s.i!, set); }
			else fixAssume.set(`${s.i}/${s.j}`, next);
		} else if (s.where === 'missing') {
			if (next === null) missingGone.push(s.i!);
			else ((doc.missing as O[])[s.i!] as O).path = next;
		}
	}
	if (provOld && newProv.length) {
		// rebuild in the original key order (renamed keys keep their place)
		const map = new Map(newProv);
		const rebuilt: O = {};
		for (const [k, v] of Object.entries(provOld)) {
			if (!map.has(k)) { rebuilt[k] = v; continue; }
			const nk = map.get(k);
			if (typeof nk === 'string') rebuilt[nk] = v;
		}
		(doc.provenance as O).values = rebuilt;
	}
	for (const [key, v] of fixAssume) { const [i, j] = key.split('/').map(Number); ((doc.assumptions as O[])[i!]!.paths as string[])[j!] = v; }
	for (const [i, js] of dropAssume) {
		const a = (doc.assumptions as O[])[i]!;
		const kept = (a.paths as string[]).filter((_, j) => !js.has(j));
		if (kept.length) a.paths = kept; else delete a.paths;
	}
	return { missingGone };
}
