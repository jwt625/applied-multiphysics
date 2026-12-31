// SPDX-License-Identifier: GPL-3.0-or-later
// Names of a selection as one operation: a click in the picture, a cross on a tag, "all" of a menu, and the agent.
import { ENTITY_ID, type Registry } from '@amp/spec';
import type { Mesh } from '@amp/spec/types';
import type { Field } from '../schema/form.ts';
import { walkerOf } from '../schema/walker.ts';
import { arr, getKeys, isObj, keysAt, ptrOf, str, type EditResult, type TreeOp } from './edit-base.ts';
import { kindOf, meaning } from './pick.ts';

type SelectOp = Extract<TreeOp, { op: 'select' }>;
export interface SelectCheck {
	reg?: Registry | null;
	/** the drawn geometry, for names that fit nothing; null = not known at the moment, which the answer then says */
	parts?: (data: unknown) => Mesh['entities'] | null;
}
interface Place { list: string; now: string[] | null; id: string; /** what the model format says about the list */ field: Field | null }

/** the entry of the model that holds the list at `pointer`, and the pointer of the list */
function placeOf(data: unknown, pointer: string, reg: Registry | null | undefined): Place | string {
	const own = keysAt(data, pointer), at = own ? getKeys(data, own) : undefined, cut = pointer.lastIndexOf('/');
	// the entry itself, or the list in it, which can be left out of the model
	const up = own && isObj(at) ? own : cut > 0 ? keysAt(data, pointer.slice(0, cut)) : null, owner = up ? getKeys(data, up) : undefined;
	if (!up || !isObj(owner)) return `no entry of the model at ${pointer || 'the top'}`;
	let id = '';
	for (let n = up.length; n > 0 && !id; n--) { const x = getKeys(data, up.slice(0, n)); if (isObj(x)) id = str(x.id); }
	id ||= ptrOf(up);
	const key = up === own ? null : pointer.slice(cut + 1), W = reg ? walkerOf(reg) : null, known = !!W?.at(data, ptrOf(up));
	const field = W?.fields(data, ptrOf(up), owner).find((f) => f.widget.kind === 'selection' && (key === null || f.key === key)) ?? null;
	// an entry of a type the format does not know keeps a selection that it has
	if (!field && (known || (key ?? 'select') !== 'select' || !Array.isArray(owner.select))) return key === null ? `${id} has no selection of bodies or faces` : `${key} of ${id} is not a selection of bodies or faces`;
	const k = field?.key ?? 'select', v = owner[k];
	if (v !== undefined && !Array.isArray(v)) return `the selection of ${id} is not a list of names`;
	return { list: `${ptrOf(up)}/${k}`, now: v === undefined ? null : arr(v).map(String), id, field };
}
const WORD = { dom: 'bodies', bnd: 'faces', edg: 'edges', pnt: 'points' } as const;
const KEY = { dom: 'domains', bnd: 'boundaries', edg: 'edges', pnt: 'points' } as const;

export function selectPatch(data: unknown, op: SelectOp, o: SelectCheck = {}): EditResult {
	const at = placeOf(data, op.pointer, o.reg);
	if (typeof at === 'string') return { ok: false, reason: at };
	// names it has already are not refused: a list with several faults is repaired one name at a time
	const fresh = [...(op.set ?? []), ...(op.add ?? [])].filter((x) => !at.now?.includes(x)), bad = fresh.find((x) => !ENTITY_ID.test(x));
	if (bad !== undefined) return { ok: false, reason: `'${bad}' is no name of a body, face, edge or point the model can hold` };
	const kinds = at.field?.widget.kind === 'selection' ? at.field.widget.kinds : null, flat = isObj(data) && isObj(data.geometry) && data.geometry.dim === 2;
	const word = (k: string) => (flat && k === 'bnd' ? 'edges' : WORD[k as 'dom'] ?? k), wrong = kinds && fresh.find((x) => !kinds.includes(kindOf(x)!));
	if (kinds && wrong) return { ok: false, reason: `${at.id} takes ${[...new Set(kinds.map(word))].join(' or ')}, and ${wrong} is not one of them` };
	const T = o.parts?.(data);
	if (T) {
		const m = meaning(T, fresh), gone = fresh.find((x) => T[KEY[kindOf(x)!]] !== undefined && !m.get(x)!.length);
		if (gone) { const L = (T[KEY[kindOf(gone)!]] ?? []).map((e) => e.id); return { ok: false, reason: `the geometry has no ${gone}; it has ${L.slice(0, 12).join(', ')}${L.length > 12 ? ` and ${L.length - 12} more` : ''}` }; }
	}
	const gone = new Set(op.remove ?? []), next = [...new Set([...(op.set ?? (at.now ?? []).filter((x) => !gone.has(x))), ...(op.add ?? [])])];
	if (at.now && next.length === at.now.length && next.every((x, i) => x === at.now![i])) return { ok: false, reason: `the selection of ${at.id} is that already` };
	// a list the model may leave out goes with its last name; one it must have stays, empty, as something to fill in
	if (!next.length && (at.field ? !at.field.required : !at.list.endsWith('/select'))) return at.now ? { ok: true, patch: [{ op: 'remove', path: at.list }], id: at.id, pointer: at.list.slice(0, at.list.lastIndexOf('/')), note: 'nothing selected' } : { ok: false, reason: 'nothing is selected there' };
	const n = next.length === 1 ? '1 selected' : `${next.length} selected`;
	return { ok: true, patch: [{ op: at.now ? 'replace' : 'add', path: at.list, value: next }], id: at.id, pointer: at.list.slice(0, at.list.lastIndexOf('/')), note: o.parts && !T && fresh.length ? `${n}; names not checked, the geometry is not drawn yet` : n };
}
