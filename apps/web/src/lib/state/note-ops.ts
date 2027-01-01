// SPDX-License-Identifier: GPL-3.0-or-later
// Tree operations on the notes of a model: where its values come from (`provenance.values`), its assumptions and its
// open points (`missing`). One patch per operation or a refusal with the reason; called through edit-ops.ts treeOpPatch.
//   - a source belongs to a value: its id is the path of that value ("params.L"), and renaming it gives it to another one
//   - only what is said is written: nothing is filled in but the date on which an origin was stated
//   - a plain text stays one until it gets a second field; an empty field is left out of the file
//   - the last source takes its block along, as the origin of a parameter does (origins.ts); an empty list stays, for it
//     says that there is nothing
import { assumptionEntry, missingEntry, provenanceEntry, resolveDotted } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { diffPatch, jsonEq } from './diff.ts';
import { arr, clone, esc, idProblem, isObj, str, type EditResult, type ModelMenuEntry, type O, type TreeOp } from './edit-base.ts';

export type NoteBlock = 'provenance' | 'assumptions' | 'missing';
type No = { ok: false; reason: string };
const no = (reason: string): No => ({ ok: false, reason });

export const NOTE_BLOCKS: Readonly<Record<NoteBlock, { type: string; word: string; label: string; tip: string; /** field of the text */ text: string }>> = {
	provenance: { type: 'source', word: 'source', label: 'Source', tip: 'where a value of the model comes from', text: 'source' },
	assumptions: { type: 'assumption', word: 'assumption', label: 'Assumption', tip: 'what the model takes for granted or leaves out', text: 'text' },
	missing: { type: 'open-point', word: 'open point', label: 'Open point', tip: 'what is not known yet, and what it is needed for', text: 'what' }
};
/** of an entry with fields; a plain text is allowed besides */
const SCHEMA = { provenance: provenanceEntry, assumptions: assumptionEntry.options[1], missing: missingEntry.options[1] };
/** local date, as YYYY-MM-DD */
export const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** The block that a pointer names or leads into; null = another part of the model. */
export const noteBlockOf = (pointer: string): NoteBlock | null => (/^\/(provenance|assumptions|missing)(?=\/|$)/.exec(pointer)?.[1] as NoteBlock | undefined) ?? null;
export const sourcesOf = (data: unknown): O => { const p = isObj(data) && isObj(data.provenance) ? data.provenance.values : null; return isObj(p) ? p : {}; };
export const sourcePointer = (path: string) => `/provenance/values/${esc(path)}`;

interface Target { block: NoteBlock; pointer: string; /** path of the value, or the number in the list */ key: string; index: number; value: unknown }
export function noteTarget(data: unknown, pointer: string): Target | null {
	if (!isObj(data)) return null;
	const s = /^\/provenance\/values\/([^/]+)$/.exec(pointer);
	if (s) { const key = s[1]!.replace(/~1/g, '/').replace(/~0/g, '~'), v = sourcesOf(data); return Object.hasOwn(v, key) ? { block: 'provenance', pointer, key, index: -1, value: v[key] } : null; }
	const l = /^\/(assumptions|missing)\/(\d+)$/.exec(pointer), list = l ? arr(data[l[1]!]) : [], index = Number(l?.[2]);
	return l && index < list.length ? { block: l[1] as NoteBlock, pointer, key: String(index + 1), index, value: list[index] } : null;
}

/** The fields of an entry, also of one that is a plain text. */
export const noteFields = (block: NoteBlock, value: unknown): O => (isObj(value) ? value : typeof value === 'string' ? { [NOTE_BLOCKS[block].text]: value } : {});

/** why a source cannot belong to this path ('' = it can) */
export function sourceNo(data: unknown, path: string, except?: string): string {
	const keys = resolveDotted(data, path);
	if (!keys) return `'${path}' names nothing in the model`;
	const at = keys.join('/');
	// one value can be written in two ways: by the id or by the number of its entry
	const has = Object.keys(sourcesOf(data)).find((k) => k !== except && resolveDotted(data, k)?.join('/') === at);
	return has === undefined ? '' : `'${path}' has a source already`;
}

const empty = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);
/** `was` with the fields of `set` on top, as it is written in the file; or why it cannot be */
function entry(data: O, block: NoteBlock, was: unknown, set: O): { value: unknown } | No {
	const B = NOTE_BLOCKS[block], next: O = { ...noteFields(block, was) };
	for (const [k, v] of Object.entries(set)) if (empty(v)) delete next[k]; else next[k] = clone(v);
	if (block === 'provenance') {
		if (!next.basis) return no('a source needs the kind of origin (basis); delete the entry instead');
		if (!('date' in set) && (was === undefined || ['basis', 'source', 'locator'].some((k) => !jsonEq(next[k], noteFields(block, was)[k])))) next.date = today();
	} else if (empty(next[B.text])) return no(`an ${B.word} needs its text; delete the entry instead`);
	for (const p of block === 'assumptions' ? arr(set.paths) : block === 'missing' && !empty(set.path) ? [set.path] : []) if (!resolveDotted(data, str(p))) return no(`'${String(p)}' names nothing in the model`);
	if (block === 'assumptions' && !empty(set.id) && set.id !== noteFields(block, was).id) {
		const why = idProblem(data, str(set.id)) || (arr(data.assumptions).some((a) => isObj(a) && a.id === set.id) ? `another assumption is called '${str(set.id)}' already` : '');
		if (why) return no(why);
	}
	const read = SCHEMA[block].safeParse(next);
	if (!read.success) { const i = read.error.issues[0]!; return no(`${[B.word, ...i.path].join(' ')}: ${i.message}`); }
	return { value: typeof was === 'string' && Object.keys(next).length === 1 ? next[B.text] : next };
}

/** the patch that puts a source under `path`, with the blocks around it */
function putSource(data: O, path: string, value: unknown): JsonPatchOp[] {
	if (!isObj(data.provenance)) return [{ op: 'add', path: '/provenance', value: { values: { [path]: value } } }];
	return [isObj(data.provenance.values) ? { op: 'add', path: sourcePointer(path), value } : { op: 'add', path: '/provenance/values', value: { [path]: value } }];
}

/** Menu entry of a block, for the agent; the menus of the tree lead to the last row of the form instead (tool-entries.ts). */
export function noteMenu(pointer: string): ModelMenuEntry[] | null {
	const block = noteBlockOf(pointer);
	if (!block || pointer !== `/${block}`) return null;
	const { type, label, tip } = NOTE_BLOCKS[block];
	return [{ parent: pointer, kind: 'note', type, label, tip }];
}

/** The patch of an operation on a note; null = it is not about one. */
export function noteOpPatch(data: unknown, op: TreeOp): EditResult | null {
	if (!isObj(data)) return null;
	if (op.op === 'add') {
		const block = noteBlockOf(op.parent);
		if (!block || op.parent !== `/${block}`) return null;
		const B = NOTE_BLOCKS[block];
		if (op.type !== B.type) return no(`under ${op.parent} the type is '${B.type}' (got '${op.type}')`);
		if (block === 'provenance') {
			if (!op.id) return no("a source needs the value it belongs to: its path as id, such as 'params.L'");
			const why = sourceNo(data, op.id), e = why ? no(why) : entry(data, block, undefined, op.settings ?? {});
			return 'value' in e ? { ok: true, patch: putSource(data, op.id, e.value), id: op.id, pointer: sourcePointer(op.id) } : e;
		}
		if (op.id !== undefined && block === 'missing') return no('open points have no name');
		const e = entry(data, block, undefined, { ...op.settings, ...(op.id !== undefined ? { id: op.id } : {}) });
		if (!('value' in e)) return e;
		const n = arr(data[block]).length;
		return { ok: true, patch: [Array.isArray(data[block]) ? { op: 'add', path: `/${block}/${n}`, value: e.value } : { op: 'add', path: `/${block}`, value: [e.value] }], id: String(n + 1), pointer: `/${block}/${n}` };
	}
	if (!('pointer' in op)) return null;
	const block = noteBlockOf(op.pointer);
	if (!block) return op.op === 'set' ? no('set changes the fields of a source, an assumption or an open point; use the other operations for the rest of the model') : null;
	const t = noteTarget(data, op.pointer), B = NOTE_BLOCKS[block], list = `/${block}`;
	// a path inside an entry, or the block itself
	if (!t) return ['set', 'delete', 'duplicate', 'rename', 'move'].includes(op.op) ? no(`no entry of the model at ${op.pointer}`) : null;
	switch (op.op) {
		case 'set': {
			const e = entry(data, block, t.value, op.settings);
			if (!('value' in e)) return e;
			const patch = diffPatch(t.value, e.value, t.pointer);
			return patch.length ? { ok: true, patch, id: t.key, pointer: t.pointer } : no('nothing changes');
		}
		case 'delete': {
			const last = block === 'provenance' && Object.keys(sourcesOf(data)).length === 1 && Object.keys(data.provenance as O).length === 1;
			return { ok: true, patch: [{ op: 'remove', path: last ? '/provenance' : t.pointer }], id: t.key, pointer: list };
		}
		case 'duplicate': {
			if (block === 'provenance') {
				if (!op.id) return no("the copy needs the value it belongs to: its path as id, such as 'params.L'");
				const why = sourceNo(data, op.id);
				return why ? no(why) : { ok: true, patch: putSource(data, op.id, clone(t.value)), id: op.id, pointer: sourcePointer(op.id) };
			}
			if (op.id !== undefined) return no(`the copy of an ${B.word} has no name`);
			const copy = clone(t.value);
			if (isObj(copy)) delete copy.id;
			return { ok: true, patch: [{ op: 'add', path: `${list}/${t.index + 1}`, value: copy }], id: String(t.index + 2), pointer: `${list}/${t.index + 1}` };
		}
		case 'rename': {
			if (block !== 'provenance') return no(`an ${B.word} has no name`);
			if (op.id === t.key) return no(`it belongs to '${op.id}' already`);
			const why = sourceNo(data, op.id, t.key);
			return why ? no(why) : { ok: true, patch: [{ op: 'move', from: t.pointer, path: sourcePointer(op.id) }], id: op.id, pointer: sourcePointer(op.id) };
		}
		case 'move': {
			if (block === 'provenance') return no('sources have no order');
			const j = t.index + op.by;
			if (j < 0 || j >= arr(data[block]).length) return no(`it is already ${op.by < 0 ? 'first' : 'last'}`);
			return { ok: true, patch: [{ op: 'move', from: t.pointer, path: `${list}/${j}` }], id: String(j + 1), pointer: `${list}/${j}` };
		}
		default: return null;
	}
}

/** What the timeline says; '' = the operation is not about a note. */
export function describeNote(op: TreeOp, id: string): string {
	const block = 'pointer' in op ? noteBlockOf(op.pointer) : op.op === 'add' ? noteBlockOf(op.parent) : null;
	if (!block) return '';
	const what = `${NOTE_BLOCKS[block].word} ${block === 'provenance' ? 'of ' : ''}${id}`;
	return op.op === 'set' ? `change ${what}` : op.op === 'duplicate' ? `copy as ${what}` : op.op === 'rename' ? `make it the ${what}` : op.op === 'move' ? `move ${NOTE_BLOCKS[block].word} ${op.by < 0 ? 'up' : 'down'}` : `${op.op} ${what}`;
}
