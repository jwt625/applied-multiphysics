// SPDX-License-Identifier: GPL-3.0-or-later
// Names of a selection as one operation: a click in the picture, a cross on a tag, "all" of a menu, and the agent.
import { ENTITY_ID } from '@amp/spec';
import { arr, getKeys, isObj, keysAt, ptrOf, str, type EditResult, type TreeOp } from './edit-base.ts';

type SelectOp = Extract<TreeOp, { op: 'select' }>;

/** the entry of the model that holds the list at `pointer`, and the pointer of the list */
function placeOf(data: unknown, pointer: string): { list: string; now: string[] | null; id: string } | string {
	const own = keysAt(data, pointer), at = own ? getKeys(data, own) : undefined;
	if (own && own.length < 2) return `no entry with a selection at ${pointer || 'the model'}`;
	if (own && isObj(at)) {
		const s = at.select;
		if (s !== undefined && !Array.isArray(s)) return `the selection at ${pointer} is not a list of names`;
		return { list: `${ptrOf(own)}/select`, now: s === undefined ? null : arr(s).map(String), id: str(at.id) || 'the entry' };
	}
	if (own && Array.isArray(at) && !at.every((x) => typeof x === 'string')) return `${pointer} is not a list of names`;
	if (own && !Array.isArray(at)) return `${pointer} is not a list of names`;
	const cut = pointer.lastIndexOf('/'), up = cut > 0 ? keysAt(data, pointer.slice(0, cut)) : null, owner = up ? getKeys(data, up) : undefined;
	if (!up || !isObj(owner)) return `no entry of the model at ${pointer}`;
	let id = '';
	for (let n = up.length; n > 0 && !id; n--) { const x = getKeys(data, up.slice(0, n)); if (isObj(x)) id = str(x.id); }
	return { list: own ? ptrOf(own) : `${ptrOf(up)}${pointer.slice(cut)}`, now: own ? (at as string[]) : null, id: id || 'the entry' };
}

export function selectPatch(data: unknown, op: SelectOp): EditResult {
	const at = placeOf(data, op.pointer);
	if (typeof at === 'string') return { ok: false, reason: at };
	const bad = [...(op.set ?? []), ...(op.add ?? [])].find((x) => !ENTITY_ID.test(x));
	if (bad !== undefined) return { ok: false, reason: `'${bad}' is no name of a body, face, edge or point the model can hold` };
	const gone = new Set(op.remove ?? []), next = [...new Set([...(op.set ?? (at.now ?? []).filter((x) => !gone.has(x))), ...(op.add ?? [])])];
	if (at.now && next.length === at.now.length && next.every((x, i) => x === at.now![i])) return { ok: false, reason: `the selection of ${at.id} is that already` };
	// a list a results node may leave out goes with its last name; `select` stays, empty, as something to fill in
	if (!next.length && !at.list.endsWith('/select')) return at.now ? { ok: true, patch: [{ op: 'remove', path: at.list }], id: at.id, pointer: at.list, note: 'nothing selected' } : { ok: false, reason: 'nothing is selected there' };
	return { ok: true, patch: [{ op: at.now ? 'replace' : 'add', path: at.list, value: next }], id: at.id, pointer: at.list.replace(/\/select$/, ''), note: next.length === 1 ? '1 selected' : `${next.length} selected` };
}
