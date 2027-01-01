// SPDX-License-Identifier: GPL-3.0-or-later
// Model tree operations: add, delete, duplicate, rename, move, switch off and on. Here those on geometry features,
// materials, physics nodes and conditions; parameters, couplings, mesh and studies: block-ops.ts; sources, assumptions and open points: note-ops.ts; names of a selection: select-ops.ts; rows of a list: rows-ops.ts. Each builder is pure and returns one JSON Patch (one op-log operation, so undo / redo
// and the YAML tab stay consistent) or a refusal with the reason. `applyTreeOp` applies one through a host (the
// workbench model, or the agent's op log wrapper).
//
// Rules (DevLog-051 s.2):
//   - ids are one namespace over the whole spec; new ids are `<prefix><n>`, the first free one.
//   - add: the node gets its id and type and empty required containers only (`select: []`, `settings: {}` when the
//     settings schema needs keys). Nothing physical is filled in; the node shows its validation issues until the form
//     is filled.
//   - delete: refused while the node's id (or an id inside it) is referenced elsewhere (selections, feature refs,
//     studies, couplings, result expressions, parity keys); dotted paths into the node (provenance keys, assumption
//     paths, missing entries) are removed in the same op and index-addressed paths of later siblings are shifted.
//   - duplicate: deep copy after the original with fresh ids (every nested id too: one namespace); index-addressed
//     dotted paths of later siblings are shifted up by one (as delete shifts them down).
//   - rename: references are updated in the same op (selection tokens incl. `&` pieces, feature refs, studies'
//     physics lists, coupling from / to, result expressions `<physics>.<name>`, parity keys, dotted paths). If the old
//     id is still found anywhere outside free text afterwards, or the optional validator reports new issues, the
//     rename is refused with the places named.
import { applyPatch, type PathKey, type Registry, type SpaceDim } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { diffPatch } from './diff.ts';
import { solidType } from '@amp/geom/spec';
import { allIds, arr, arraysOf, clone, editTarget, freshId, getKeys, idProblem, isObj, PATH_SECTIONS, referencesTo, renameIn, renameProblem, rewriteDotted, selPieces, shapesIn, str, TEXT_KEYS, exprRe,
	type Arrays, type EditKind, type EditResult, type ModelMenuEntry, type O, type TreeOp, type Validator } from './edit-base.ts';
import { selectPatch, type SelectCheck } from './select-ops.ts';
import { repeatPatch } from './array-ops.ts';
import { rowsPatch } from './rows-ops.ts';
import { describeNote, noteMenu, noteOpPatch } from './note-ops.ts';
import { plainType } from '../icons/map.ts';
import { withAxes } from './material-ops.ts';
import { copyWithout, withoutDirections, placesSaid, usesOf } from './delete-uses.ts';
import { addBlock, blockMenu, deleteBlock, duplicateBlock, moveNode, renameBlock, toggleNode } from './block-ops.ts';
export { ADD_PARENTS, allIds, editTarget, freshId, idProblem, referencesTo, type EditKind, type EditResult, type EditTarget, type ModelMenuEntry, type TreeOp, type Validator } from './edit-base.ts';

// ---- add ---------------------------------------------------------------------------------------------------------

const spaceOf = (data: unknown): SpaceDim | null => {
	const g = isObj(data) && isObj(data.geometry) ? data.geometry : null;
	if (!g) return null;
	return g.dim === 1 ? '1d' : g.dim === 2 ? (g.axisym ? '2d-axisym' : '2d') : g.dim === 3 ? '3d' : null;
};
const KIND_WORD: Record<string, string> = { dom: 'domains', bnd: 'sides', edg: 'edges', pnt: 'points' };
const firstLine = (s: string | undefined) => (s ?? '').split(/(?<=\.)\s|\n/)[0] ?? '';
/** settings `{}` is accepted (the key may be left out) */
const settingsOptional = (r: { settings?: { safeParse(x: unknown): { success: boolean } } }) => !r.settings || r.settings.safeParse({}).success;

/** space dimensions a type can be solved in today */
const ready = (r: { dims?: readonly SpaceDim[]; plannedDims?: readonly SpaceDim[] }) => r.dims?.filter((d) => !r.plannedDims?.includes(d));

/** "+" menu of a tree node: features (Geometry), a blank material (Materials), physics types (Physics), conditions of a physics node. */
const SOLIDS: Readonly<Record<string, true>> = { box: true, cylinder: true, extrude: true, revolve: true };
/** the geometry kernel builds a solid model from boxes and cylinders, from one stack of layers, or from one turned sketch */
function solidRule(data: unknown): (type: string) => string {
	const has = (...t: string[]) => arr(isObj(data) && isObj(data.geometry) ? data.geometry.features : null).filter(isObj).find((f) => f.enabled !== false && t.includes(str(f.type)));
	const F = arr(isObj(data) && isObj(data.geometry) ? data.geometry.features : null).filter(isObj) as never, prim = has('box', 'cylinder') ?? arr(F).filter(isObj).find((f) => f.enabled !== false && solidType(F, f as never) !== null), ext = has('extrude'), rev = has('revolve');
	return (type) => {
		// repeats either: which shapes, says its form
		if (type === 'array') return rev || ext || has('rect', 'circle', 'ellipse', 'polygon', 'polyline', 'arc', 'pixels', 'union', 'intersection', 'difference', 'fragment') || prim ? '' : 'it repeats a shape: add that first';
		const own = type === 'box' || type === 'cylinder';
		if (rev && type in SOLIDS) return `${str(rev.id)} is a turned body, the only one of its model; draw other parts in its sketch`;
		if (ext && type === 'extrude') return `${str(ext.id)} holds every layer; add a layer there`;
		if (ext && (own || type === 'revolve')) return `${str(ext.id)} is a stack of layers; draw this as a rect or circle in one of them`;
		if (prim && !own) {
			const n = arr(F).filter(isObj).filter((f) => f.enabled !== false && solidType(F, f as never) !== null).length - 1;
			return `boxes and cylinders cannot be combined with sketches; delete ${str(prim.id)}${n > 0 ? ` and ${n} more` : ''} first`;
		}
		return '';
	};
}

/** why a 3D model takes no sketches ('' = it does) */
export const sketchNo = (data: unknown): string => (spaceOf(data) === '3d' ? solidRule(data)('rect') : '');

export function modelAddMenu(data: unknown, reg: Registry, pointer: string): ModelMenuEntry[] {
	const space = spaceOf(data);
	const okDim = (dims: readonly SpaceDim[] | undefined) => !dims || !space || dims.includes(space);
	if (pointer === '/geometry') {
		const all = reg.list('feature').map((r) => ({
			parent: pointer, kind: 'feature' as const, type: r.type, label: r.type, tip: `${firstLine(r.description) || r.type}${settingsOptional(r) ? '' : '\nits values are filled in the form'}`,
			...(okDim(ready(r)) ? {} : { disabled: `not for ${space} models (supports ${ready(r)!.join(', ')})` })
		}));
		if (space !== '3d') return all;
		const solid = all.filter((e) => e.type in SOLIDS), flat = all.filter((e) => !(e.type in SOLIDS)), no = solidRule(data);
		return [...solid, ...flat].map((e, i) => ({ ...e, ...(i === 0 ? { head: 'Bodies' } : i === solid.length ? { head: 'Sketches for extrude or revolve' } : {}), ...(!e.disabled && no(e.type) ? { disabled: no(e.type) } : {}) }));
	}
	if (pointer === '/materials') return [{ parent: pointer, kind: 'material', type: 'material', label: 'Material', tip: 'a material with an empty selection; choose a library ref or override values in the form' }];
	if (pointer === '/physics') {
		return reg.list('physics').filter((r) => !r.planned).map((r) => ({
			parent: pointer, kind: 'phys' as const, type: r.type, label: plainType('phys', r.type), raw: r.type, tip: `${r.type}: ${firstLine(r.description) || r.type}\nchoose its domains in the form`,
			...(okDim(ready(r)) ? {} : { disabled: `not for ${space} models (supports ${ready(r)!.join(', ')})` })
		}));
	}
	if (pointer !== '' && !pointer.startsWith('/physics')) return noteMenu(pointer) ?? blockMenu(data, reg, pointer);
	const t = editTarget(data, pointer);
	if (t?.kind === 'phys' && t.physicsType) {
		return reg.bcsFor(t.physicsType).map((r) => ({ parent: t.pointer, kind: 'bc' as const, type: r.type, label: r.type, tip: `${firstLine(r.description) || r.type}\nfor ${(r.select ?? []).map((k) => KIND_WORD[k] ?? k).join(' or ') || 'parts'}; choose them in the form` }));
	}
	return [];
}

/** Add a node of `type` under a parent ('/geometry', '/materials', '/physics', or a physics node for a condition). */
export function addNodePatch(data: unknown, reg: Registry | null, parent: string, type: string, id?: string, settings?: O): EditResult {
	if (!isObj(data)) return { ok: false, reason: 'no model data' };
	const used = allIds(data);
	const pick = (prefix: string): string | { reason: string } => {
		if (id === undefined) return freshId(used, prefix);
		const why = idProblem(data, id);
		return why ? { reason: why } : id;
	};
	const settingsFor = (r: { settings?: { safeParse(x: unknown): { success: boolean } } } | undefined) => (r && !settingsOptional(r) ? { settings: {} } : {});
	if (parent === '/geometry') {
		if (!isObj(data.geometry)) return { ok: false, reason: 'the model has no geometry block' };
		const r = reg?.get('feature', type);
		if (reg && !r) return { ok: false, reason: `unknown feature type '${type}' (types: ${reg.list('feature').map((x) => x.type).join(', ')})` };
		if (r?.dims && spaceOf(data) && !r.dims.includes(spaceOf(data)!)) return { ok: false, reason: `feature type '${type}' does not support ${spaceOf(data)} models` };
		const nid = pick(type);
		if (typeof nid !== 'string') return { ok: false, ...nid };
		const n = arr(data.geometry.features).length;
		const node = { id: nid, type, ...(settings && Object.keys(settings).length ? { settings: clone(settings) } : settingsFor(r)) };
		// a stack or a turned body takes the sketches that stand before it: a new one goes in front of it
		const body = spaceOf(data) === '3d' && !(type in SOLIDS) ? arr(data.geometry.features).findIndex((f) => isObj(f) && (f.type === 'extrude' || f.type === 'revolve')) : -1;
		if (body >= 0) {
			const doc = clone(data) as O, base = clone(data) as O;
			if (body > 0) rewriteDotted(data, doc, ['geometry', 'features', body - 1], { insertAfter: true });
			else rewriteDotted(data, doc, ['geometry', 'features', -1], { insertAfter: true });
			return { ok: true, patch: [{ op: 'add', path: `/geometry/features/${body}`, value: node }, ...diffPatch(base, doc)], id: nid, pointer: `/geometry/features/${body}` };
		}
		return Array.isArray(data.geometry.features)
			? { ok: true, patch: [{ op: 'add', path: `/geometry/features/${n}`, value: node }], id: nid, pointer: `/geometry/features/${n}` }
			: { ok: true, patch: [{ op: 'add', path: '/geometry/features', value: [node] }], id: nid, pointer: '/geometry/features/0' };
	}
	if (parent === '/materials') {
		if (type !== 'material') return { ok: false, reason: `under /materials the type is 'material' (got '${type}'); choose a library ref or override values in the new node` };
		const nid = pick('mat');
		if (typeof nid !== 'string') return { ok: false, ...nid };
		const node = { id: nid, select: [] as string[] };
		const n = arr(data.materials).length;
		return Array.isArray(data.materials)
			? { ok: true, patch: [{ op: 'add', path: `/materials/${n}`, value: node }], id: nid, pointer: `/materials/${n}`, note: 'choose a library ref or override values, and the domains' }
			: { ok: true, patch: [{ op: 'add', path: '/materials', value: [node] }], id: nid, pointer: '/materials/0', note: 'choose a library ref or override values, and the domains' };
	}
	if (parent === '/physics') {
		const r = reg?.get('physics', type);
		if (reg && !r) return { ok: false, reason: `unknown physics type '${type}' (types: ${reg.list('physics').map((x) => x.type).join(', ')})` };
		if (r?.dims && spaceOf(data) && !ready(r)!.includes(spaceOf(data)!)) return { ok: false, reason: `physics type '${type}' does not support ${spaceOf(data)} models` };
		const nid = pick(type);
		if (typeof nid !== 'string') return { ok: false, ...nid };
		// the form of the equations where the space leaves one only; in 2D plane stress or plane strain is the visitor's choice
		const only = type === 'elastic' ? ({ '3d': '3d', '2d-axisym': 'axisym' } as Record<string, string>)[spaceOf(data) ?? ''] : undefined;
		const node = { id: nid, type, select: [] as string[], ...(only ? { settings: { model: only } } : settingsFor(r)) };
		const n = arr(data.physics).length;
		return Array.isArray(data.physics)
			? { ok: true, patch: [{ op: 'add', path: `/physics/${n}`, value: node }], id: nid, pointer: `/physics/${n}`, note: 'choose the domains; a study must list it to be solved' }
			: { ok: true, patch: [{ op: 'add', path: '/physics', value: [node] }], id: nid, pointer: '/physics/0', note: 'choose the domains; a study must list it to be solved' };
	}
	const t = editTarget(data, parent);
	if (t?.kind === 'phys') {
		const r = reg && t.physicsType ? reg.getBc(t.physicsType, type) : undefined;
		if (reg && !r) return { ok: false, reason: `condition type '${type}' does not apply to physics type '${t.physicsType ?? 'N/A'}'` };
		const nid = pick(type);
		if (typeof nid !== 'string') return { ok: false, ...nid };
		const node = { id: nid, type, select: [] as string[], ...settingsFor(r) };
		const n = arr(t.node.bcs).length;
		return Array.isArray(t.node.bcs)
			? { ok: true, patch: [{ op: 'add', path: `${t.pointer}/bcs/${n}`, value: node }], id: nid, pointer: `${t.pointer}/bcs/${n}`, note: 'choose the entities in the form' }
			: { ok: true, patch: [{ op: 'add', path: `${t.pointer}/bcs`, value: [node] }], id: nid, pointer: `${t.pointer}/bcs/0`, note: 'choose the entities in the form' };
	}
	return { ok: false, reason: `nothing can be added under ${parent || '/'} (parents: /params, /geometry, /materials, /physics, a physics node, /couplings, /mesh, /studies)` };
}

// ---- delete ------------------------------------------------------------------------------------------------------

export function deleteNodePatch(data: unknown, pointer: string, reg: Registry | null = null, free = false): EditResult {
	const block = isObj(data) ? deleteBlock(data, pointer, reg) : null;
	if (block) return block;
	const t = editTarget(data, pointer);
	if (!t) return { ok: false, reason: `no entry of the model at ${pointer}` };
	const uses = usesOf(data, t);
	if (uses.need.length) return { ok: false, reason: `'${t.id}' is needed by ${placesSaid(data, uses.need)}; change that first` };
	if (uses.out.length && !free) return { ok: false, reason: `'${t.id}' is used by ${placesSaid(data, uses.out)}; take it out there first` };
	// the directions of a material go first, then the entry itself
	const rest = withoutDirections(data, t), doc = copyWithout(rest, usesOf(rest, t));
	const { missingGone } = rewriteDotted(rest, doc, t.keys, { remove: true });
	// remove the node from the clone, then diff the rest; explicit removes keep the YAML splice small
	const patch: JsonPatchOp[] = [{ op: 'remove', path: t.pointer }];
	(getKeys(doc, t.keys.slice(0, -1)) as unknown[]).splice(t.index, 1);
	for (const i of [...missingGone].sort((a, b) => b - a)) { patch.push({ op: 'remove', path: `/missing/${i}` }); (doc.missing as unknown[]).splice(i, 1); }
	const base = clone(data) as O;
	(getKeys(base, t.keys.slice(0, -1)) as unknown[]).splice(t.index, 1);
	for (const i of [...missingGone].sort((a, b) => b - a)) (base.missing as unknown[]).splice(i, 1);
	patch.push(...diffPatch(base, doc));
	return { ok: true, patch, id: t.id || 'refinement', pointer: t.kind === 'refine' ? '/mesh' : t.list, ...(uses.out.length ? { note: `taken out of ${placesSaid(data, uses.out)}` } : patch.length > 1 ? { note: 'provenance, assumption or missing paths into the node were updated' } : {}) };
}

// ---- duplicate ---------------------------------------------------------------------------------------------------

export function duplicateNodePatch(data: unknown, pointer: string, id?: string): EditResult {
	const block = isObj(data) ? duplicateBlock(data, pointer, id) : null;
	if (block) return block;
	const t = editTarget(data, pointer);
	if (!t) return { ok: false, reason: `no entry of the model at ${pointer}` };
	const used = allIds(data);
	if (id !== undefined) { const why = idProblem(data, id); if (why) return { ok: false, reason: why }; used.add(id); }
	const prefix = (x: string) => `${x.replace(/\d+$/, '') || 'n'}_copy`;
	const copy = clone(t.node);
	copy.id = id ?? freshId(used, prefix(t.id));
	// one id namespace: every nested `id` of the copy (a physics node's conditions, ids inside a feature, material or
	// condition) gets a fresh one too, in document order
	const named = new Map<string, string>();
	const renest = (v: unknown): void => {
		if (Array.isArray(v)) { for (const x of v) renest(x); return; }
		if (!isObj(v)) return;
		for (const [k, x] of Object.entries(v)) { if (k === 'id' && typeof x === 'string') named.set(x, String(v.id = freshId(used, prefix(x)))); else renest(x); }
	};
	for (const [k, x] of Object.entries(copy)) if (k !== 'id') renest(x);
	// the moved levels of an extrusion name its layers, `<layer>.top`
	if (t.kind === 'feature') for (const m of arr(isObj(copy.settings) ? copy.settings.map : undefined)) if (isObj(m) && typeof m.at === 'string') {
		const [layer = '', ...rest] = m.at.split('.');
		m.at = [named.get(layer) ?? layer, ...rest].join('.');
	}
	const p = `${t.list}/${t.index + 1}`;
	// index-addressed dotted paths (provenance keys, assumption paths, missing paths) of later siblings shift up by one,
	// exactly as delete shifts them down; paths into the original node keep pointing at it
	const doc = clone(data) as O;
	rewriteDotted(data, doc, t.keys, { insertAfter: true });
	const patch: JsonPatchOp[] = [{ op: 'add', path: p, value: copy }];
	const base = clone(data) as O;
	(getKeys(base, t.keys.slice(0, -1)) as unknown[]).splice(t.index + 1, 0, clone(copy));
	(getKeys(doc, t.keys.slice(0, -1)) as unknown[]).splice(t.index + 1, 0, clone(copy));
	patch.push(...diffPatch(base, doc));
	return { ok: true, patch, id: String(copy.id), pointer: p, ...(patch.length > 1 ? { note: 'index-addressed provenance, assumption or missing paths of later nodes were shifted' } : {}) };
}

// ---- rename ------------------------------------------------------------------------------------------------------

/** keys of results nodes that hold ids of other results nodes */
const RESULT_REFS = new Set(['data', 'a', 'b', 'from', 'table', 'columns']);

/** Replace references to `from` by `to` in every non-text string of `v` (in place on a clone); returns the new value. */
function rewriteRefs(v: unknown, from: string, to: string, kind: EditKind, key: string, featRefKey: (k: string) => boolean, inFeatureSettings: boolean, A: Arrays = new Map()): unknown {
	if (typeof v === 'string') {
		if (TEXT_KEYS.has(key)) return v;
		const sel = selPieces(v);
		if (sel && kind === 'feature' && shapesIn(A, sel).includes(from)) return renameIn(A, sel, from, to);
		if (v === from) {
			if (kind === 'feature' && inFeatureSettings && featRefKey(key)) return to;
			if (kind === 'study' && (key === 'study' || key === 'startFrom' || key === 'data')) return to;
			if (kind === 'result' && RESULT_REFS.has(key)) return to;
			if (kind === 'material' && key === 'material') return to;
			if (kind === 'phys' && (key === 'physics' || key === 'from' || key === 'to')) return to;
			return v;
		}
		if (kind === 'phys' && !sel) return v.replace(exprRe(from), (_m, pre: string) => `${pre}${to}`);
		return v;
	}
	if (Array.isArray(v)) return v.map((x) => rewriteRefs(x, from, to, kind, key, featRefKey, inFeatureSettings, A));
	if (isObj(v)) {
		const out: O = {};
		for (const [k, x] of Object.entries(v)) {
			const nk = kind === 'phys' && key === 'parity' && (k === from || k.startsWith(`${from}.`)) ? `${to}${k.slice(from.length)}` : kind === 'material' && key === 'dndlambda' && k === from ? to : k;
			out[nk] = k === 'id' ? x : rewriteRefs(x, from, to, kind, k, featRefKey, inFeatureSettings, A);
		}
		return out;
	}
	return v;
}

/**
 * Rename a node and update the references to it in the same patch. Refused when the new id is invalid or taken, when
 * the old id is still referenced somewhere the rename cannot update (listed), or when `validate` reports new issues.
 */
export function renameNodePatch(data: unknown, pointer: string, newId: string, o: { reg?: Registry | null; validate?: Validator } = {}): EditResult & { updated?: string[] } {
	const block = isObj(data) ? renameBlock(data, pointer, newId, o) : null;
	if (block) return block;
	const t = editTarget(data, pointer);
	if (!t) return { ok: false, reason: `no entry of the model at ${pointer}` };
	if (newId === t.id) return { ok: false, reason: `the id is already '${newId}'` };
	const why = idProblem(data, newId);
	if (why) return { ok: false, reason: why };
	const from = t.id, A = arraysOf(data);
	const doc = clone(data) as O;
	// feature refs: settings keys the feature type lists (`refs`), else any settings key
	const featRefsOf = (f: O): ((k: string) => boolean) => {
		const r = t.kind === 'feature' && o.reg ? o.reg.get('feature', str(f.type))?.refs : undefined;
		return r ? (k: string) => r.includes(k) : () => true;
	};
	for (const k of Object.keys(doc)) {
		if (k === 'id' || PATH_SECTIONS.has(k)) continue;
		if (k === 'geometry' && isObj(doc.geometry)) {
			const g = doc.geometry;
			if (Array.isArray(g.features)) g.features = g.features.map((f) => (isObj(f) ? { ...f, ...(isObj(f.settings) ? { settings: rewriteRefs(f.settings, from, newId, t.kind, 'settings', featRefsOf(f), true, A) } : {}) } : f));
			continue;
		}
		doc[k] = rewriteRefs(doc[k], from, newId, t.kind, k, () => false, false, A);
	}
	(getKeys(doc, t.keys) as O).id = newId;
	rewriteDotted(data, doc, t.keys, { rename: newId });
	// residual scan: the old id must be gone (outside free text and the path sections)
	const left = referencesTo(doc, from);
	if (left.length) return { ok: false, reason: `'${from}' is also used by ${placesSaid(doc, left)}, which a rename does not update; edit those in the YAML tab, or rename there` };
	const worse = o.validate ? renameProblem(o.validate, data, doc, from, newId) : '';
	if (worse) return { ok: false, reason: worse };
	const patch = diffPatch(data, doc);
	const updated = patch.map((p) => p.path).filter((p) => p !== `${t.pointer}/id`);
	return { ok: true, patch, id: newId, pointer: t.pointer, updated, ...(updated.length ? { note: `${updated.length} reference(s) updated` } : {}) };
}

function shapesPatch(data: unknown, reg: Registry | null, shapes: Extract<TreeOp, { op: 'shapes' }>['shapes']): EditResult {
	let now = data, last: EditResult = { ok: false, reason: 'no shape' };
	const patch: JsonPatchOp[] = [];
	for (const x of shapes) {
		last = addNodePatch(now, reg, '/geometry', x.type, x.id, x.settings);
		if (!last.ok) return last;
		patch.push(...last.patch);
		now = applyPatch(now, last.patch).doc;
	}
	return last.ok ? { ...last, patch } : last;
}

// ---- one entry point (UI and agent tools) ------------------------------------------------------------------------

/** the first plots and the table of the solved study (results/first-results.ts), known only where its solution is */
export interface KeepResults { results?: (data: unknown) => EditResult }

export function treeOpPatch(data: unknown, op: TreeOp, o: { reg?: Registry | null; validate?: Validator } & SelectCheck & KeepResults = {}): EditResult {
	const r = opPatch(data, op, o);
	return r.ok ? { ...r, patch: withAxes(data, r.patch) } : r;
}
function opPatch(data: unknown, op: TreeOp, o: { reg?: Registry | null; validate?: Validator } & SelectCheck & KeepResults): EditResult {
	const note = noteOpPatch(data, op);
	if (note) return note;
	switch (op.op) {
		case 'add':
			if (op.parent === '/results') return op.type !== 'plot-and-table' ? { ok: false, reason: `under /results the type is 'plot-and-table' (got '${op.type}'); other entries go into its lists` } : o.results ? o.results(data) : { ok: false, reason: 'not computed' };
			if (op.settings && op.parent !== '/geometry') return { ok: false, reason: 'only a shape can be added with its settings; fill in another entry after it was added' };
			return (isObj(data) ? addBlock(data, o.reg ?? null, op) : null) ?? addNodePatch(data, o.reg ?? null, op.parent, op.type, op.id, op.settings);
		case 'delete': return deleteNodePatch(data, op.pointer, o.reg ?? null, op.free);
		case 'duplicate': return duplicateNodePatch(data, op.pointer, op.id);
		case 'rename': return renameNodePatch(data, op.pointer, op.id, o);
		case 'move': return isObj(data) ? moveNode(data, op.pointer, op.by) : { ok: false, reason: 'no model data' };
		case 'rows': return rowsPatch(data, op);
		case 'repeat': return repeatPatch(data, op.pointer, o.reg ?? null, op.settings);
		case 'shapes': return shapesPatch(data, o.reg ?? null, op.shapes);
		case 'select': return selectPatch(data, op, o);
		case 'set': return { ok: false, reason: 'no model data' };
		case 'toggle': return isObj(data) ? toggleNode(data, op.pointer) : { ok: false, reason: 'no model data' };
	}
}

/** What applies a patch as one operation: the workbench model (`ModelState`) or an agent wrapper on `applyAgent`. */
export interface EditHost {
	readonly data: unknown;
	apply(patch: JsonPatchOp[], reason: string): Promise<unknown>;
	/** the same with the patch built once every edit under way is done, so that two quick edits do not work on one state */
	edit?(build: (data: unknown) => JsonPatchOp[] | null, reason: () => string): Promise<unknown>;
}

export const describeOp = (op: TreeOp, r: { id: string }): string =>
	describeNote(op, r.id) ||
	(op.op === 'select' ? `select for ${r.id}` : op.op === 'rows' ? `rows of ${r.id}` : op.op === 'repeat' ? `repeat as ${r.id}` : op.op === 'shapes' ? `import ${op.shapes.filter((x) => x.type === 'polygon').length} outline(s)` : op.op === 'add' ? (op.parent === '/results' ? 'keep as plot and table' : `add ${op.type} ${r.id}`) : op.op === 'delete' ? `delete ${r.id}` : op.op === 'duplicate' ? `duplicate as ${r.id}` : op.op === 'rename' ? `rename to ${r.id}` : op.op === 'move' ? `move ${r.id} ${op.by < 0 ? 'up' : 'down'}` : `switch ${r.id} off or on`);

/** `at`: the place of the node when it is the turn of this op (edits before it can move it); null = it is gone.
 *  `make`: the op itself from the model of that moment, or the reason why there is none.
 *  Build and apply one tree op; refusals (and a failed apply) come back with the reason, nothing is applied. */
export async function applyTreeOp(host: EditHost, op0: TreeOp, o: { reg?: Registry | null; validate?: Validator; reason?: string; at?: (data: unknown) => string | null; make?: (op: TreeOp, data: unknown) => TreeOp | string } & KeepResults = {}): Promise<EditResult> {
	let op = op0;
	const build = (data: unknown): EditResult => {
		const to = o.at?.(data);
		if (to === null) return { ok: false, reason: 'the entry is gone' };
		if (to !== undefined && 'pointer' in op0) op = { ...op0, pointer: to };
		if (o.make) { const m = o.make(op, data); if (typeof m === 'string') return { ok: false, reason: m }; op = m; }
		return treeOpPatch(data, op, o);
	};
	try {
		if (host.edit) {
			let r: EditResult = { ok: false, reason: 'the operation was not applied' };
			const done = await host.edit((data) => { r = build(data); return r.ok ? r.patch : null; }, () => o.reason ?? describeOp(op, r as { id: string }));
			return r.ok && done === null ? { ok: false, reason: 'the operation was not applied' } : r;
		}
	} catch (e) {
		return { ok: false, reason: (e as Error).message };
	}
	const r = build(host.data);
	if (!r.ok) return r;
	try {
		const done = await host.apply(r.patch, o.reason ?? describeOp(op, r));
		if (done === null) return { ok: false, reason: 'the operation was not applied' };
	} catch (e) {
		return { ok: false, reason: (e as Error).message };
	}
	return r;
}
