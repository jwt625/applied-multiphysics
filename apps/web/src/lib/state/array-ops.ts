// SPDX-License-Identifier: GPL-3.0-or-later
// Rows of copies and imported outlines (DevLog-098). "Repeat" puts an array behind a shape; what used the shape uses the
// array from then on, so a groove that a difference cuts becomes a row of grooves in one operation. An import adds one
// polygon per outline, and a difference where outlines lie inside others, also in one operation.
import type { Registry } from '@amp/spec';
import { solidType } from '@amp/geom/spec';
import { resolveQuantity } from '@amp/spec';
import { diffPatch } from './diff.ts';
import { allIds, arr, arraysOf, clone, editTarget, freshId, isObj, rewriteDotted, str, type EditResult, type O } from './edit-base.ts';
import { boxOf, flatShapes, parts, say, type Scope, type Unit } from './draw.ts';
import { sumOf, textOf, times } from './formula.ts';

const featuresOf = (data: unknown): O[] => arr(isObj(data) && isObj(data.geometry) ? data.geometry.features : null).filter(isObj);
/** why a shape cannot be repeated; '' = it can */
export const repeatNo = (type: string): string => (type === 'extrude' || type === 'revolve' ? 'repeat its sketch' : '');

/** The array behind the shape at `pointer`. */
export function repeatPatch(data: unknown, pointer: string, reg: Registry | null, settings: O = {}): EditResult {
	const t = editTarget(data, pointer);
	if (!t || t.kind !== 'feature' || !isObj(data)) return { ok: false, reason: 'only a shape can be repeated' };
	const type = str((t.node as O).type), no = repeatNo(type);
	if (no) return { ok: false, reason: `${t.id} is ${type === 'extrude' ? 'an extrusion' : 'a turned body'}: ${no}` };
	const id = freshId(allIds(data), 'array'), node = { id, type: 'array', settings: { ...clone(settings), input: t.id } }, doc = clone(data) as O;
	const swap = (v: unknown, key: string, refs: readonly string[]): unknown => (v === t.id && refs.includes(key) ? id : Array.isArray(v) ? v.map((x) => swap(x, key, refs)) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x, k, refs)])) : v);
	const F = (doc.geometry as { features: unknown[] }).features;
	F.forEach((f, i) => { if (i > t.index && isObj(f) && isObj(f.settings)) f.settings = swap(f.settings, '', [...(reg?.get('feature', str(f.type))?.refs ?? ['input', 'inputs', 'base', 'tools']), 'sketch']) as O; });
	rewriteDotted(data, doc, t.keys, { insertAfter: true });
	const p = `${t.list}/${t.index + 1}`, base = clone(data) as O;
	(base.geometry as { features: unknown[] }).features.splice(t.index + 1, 0, clone(node));
	F.splice(t.index + 1, 0, node);
	return { ok: true, patch: [{ op: 'add', path: p, value: node }, ...diffPatch(base, doc)], id, pointer: p };
}

/** What a new row starts with, to be changed in the form or with the handle: two copies, one width apart. A row of a row goes upwards. */
export function repeatStart(data: unknown, pointer: string, scope: Scope, unit: Unit): O {
	const F = featuresOf(data), f = editTarget(data, pointer)?.node as O | undefined;
	if (!f || !isObj(f.settings)) return {};
	const s = f.settings, type = solidType(F as never, f as never), up = f.type === 'array', twice = (v: unknown, k = 2) => { try { const q = resolveQuantity(v, scope), t = sumOf(v); return !q.na && q.si > 0 && t ? textOf(times(t, k)) : null; } catch { return null; } };
	const zero = `0 ${unit.unit}`, along = (d: string | null, i: number, n: number): O => (d ? { count: 2, step: Array.from({ length: n }, (_, k) => (k === i ? d : zero)) } : { count: 2 });
	if (type) {
		let b: O | undefined = f;
		for (let k = 0; k <= F.length && b?.type === 'array'; k++) { const x: unknown = (b.settings as O | undefined)?.input; b = F.find((y) => y.id === x); }
		const q = (isObj(b?.settings) ? b!.settings : {}) as O, i = up ? 1 : 0;
		return along(type === 'box' ? twice(parts(q.size)[i]) : q.axis === 'xyz'[i] ? twice(q.height) : twice(q.radius, 4), i, 3);
	}
	if (f.type === 'rect') return along(twice(parts(s.size)[0]), 0, 2);
	// of a shape made of others: all that goes into it
	const own = new Set([str(f.id), ...(arraysOf({ geometry: { features: [...F, { id: ' ', type: 'array', settings: { input: f.id } }] } }).get(' ')?.inner ?? [])]);
	const b = boxOf(flatShapes(data, scope).filter((x) => own.has(x.id))), i = up ? 1 : 0;
	return along(b && b[i + 2]! > b[i]! ? say(2 * (b[i + 2]! - b[i]!), unit, 3) : null, i, 2);
}

/** what the numbers of an import can be given in; the model file has to know each of them */
export const IMPORT_UNITS = ['nm', 'um', 'mm', 'cm', 'm', 'inch'] as const;
export interface Imported { settings: { points: Array<[string, string]> }; /** index of the outline around it */ inside: number | null }
/** The shapes of an import: outer outlines and what lies in a hole are bodies, a hole is taken out of the outline around it. */
export function importShapes(data: unknown, list: readonly Imported[]): Array<{ type: string; id: string; settings: O }> {
	const used = allIds(data), ids = list.map(() => freshId(used, 'outline')), depth = (i: number): number => { let n = 0; for (let k = list[i]!.inside; k !== null && n < list.length; k = list[k]?.inside ?? null) n++; return n; };
	const out = list.map((o, i) => ({ type: 'polygon', id: ids[i]!, settings: { points: o.settings.points } as O }));
	list.forEach((_, i) => {
		const holes = depth(i) % 2 ? [] : list.flatMap((o, k) => (o.inside === i ? [ids[k]!] : []));
		if (holes.length) out.push({ type: 'difference', id: freshId(used, 'cut'), settings: { base: ids[i]!, tools: holes } });
	});
	return out;
}
