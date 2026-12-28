// SPDX-License-Identifier: GPL-3.0-or-later
// Tree operations on the parts of a model beside shapes, materials, physics and conditions (DevLog-089 s.8): parameters,
// couplings, mesh size and refinements, studies; and for every list of the model: move by one place, switch off and on.
// Called through edit-ops.ts treeOpPatch, one patch per operation, or a refusal with the reason.
//   - parameters: an entry without a value is unfinished (listed under Messages). A rename follows the name into every
//     quantity and expression (fields that the schema marks as such), the swept parameters of studies, and dotted
//     paths; never into options or texts. It is refused when any resolved parameter value would change.
//   - couplings: one menu entry per type and pair of physics of the model that fit it.
//   - mesh: `size` and `refine` without lengths, so both are unfinished until the lengths are typed.
//   - studies: listed with all physics of the model; the sweep of a study is made by the sweep editor (state/sweep.ts).
import { classifyString, PARAM_NAME, resolveParams, schemaAt, type PathKey, type Registration, type Registry } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { cascadeRemovePatch, duplicatePatch, movePatch, togglePatch } from '../results/plot-ops.ts';
import { diffPatch } from './diff.ts';
import { allIds, arr, clone, editTarget, esc, freshId, getKeys, idProblem, isObj, listRefs, PATH_SECTIONS, ptrOf, referencesTo, rewriteDotted, selPieces, str, TEXT_KEYS,
	type EditKind, type EditResult, type ModelMenuEntry, type O, type TreeOp, type Validator } from './edit-base.ts';

type No = { ok: false; reason: string };
const no = (reason: string): No => ({ ok: false, reason });
const brief = (r: Registration) => (r.description ?? '').split(/(?<=\.)\s|\n|; | \(/)[0]!.replace(/\.$/, '') || r.type;
const needsSettings = (r: Registration) => !!r.settings && !r.settings.safeParse({}).success;

/** A parameter or the mesh size at a pointer (the nodes that are no list elements). */
export function blockTarget(data: unknown, pointer: string): { kind: EditKind; name: string } | null {
	if (!isObj(data)) return null;
	const p = /^\/params\/([^/]+)$/.exec(pointer);
	if (p) { const name = p[1]!.replace(/~1/g, '/').replace(/~0/g, '~'); return isObj(data.params) && Object.hasOwn(data.params, name) ? { kind: 'param', name } : null; }
	return pointer === '/mesh/size' && isObj(data.mesh) && isObj(data.mesh.size) ? { kind: 'meshsize', name: 'size' } : null;
}

// ---- parameters in quantities and expressions ----------------------------------------------------------------------

/** Text outside `[unit]` brackets. */
const outside = (s: string, f: (part: string) => string) => s.split(/(\[[^\]]*\])/).map((p, i) => (i % 2 ? p : f(p))).join('');
const nameRe = (n: string) => new RegExp(`(?<![A-Za-z0-9_.])${n}(?![A-Za-z0-9_(]|\\.[A-Za-z_])`, 'g');
/** the text has the name where an expression would have it; whether the place takes an expression is asked of the schema */
const uses = (s: string, n: string): boolean => {
	if (!s.includes(n) || classifyString(s).kind !== 'expr') return false;
	let hit = false;
	outside(s, (p) => { hit ||= nameRe(n).test(p); return p; });
	return hit;
};

/** The schema takes an expression at this place. An option that has the name of a parameter is not one. */
function isExpressionPlace(reg: Registry | null | undefined, data: unknown, keys: readonly PathKey[], s: string): boolean {
	if (!reg) return true;
	for (let n = keys.length; n > 1; n--) {
		const at = schemaAt(reg, ptrOf(keys.slice(0, n)), data);
		if (!at) continue;
		const j = JSON.stringify(at.json);
		return /"x-amp-(quantity|vector|expression)"/.test(j) && !(PARAM_NAME.test(s) && (j.includes(`"const":"${s}"`) || new RegExp(`"enum":\\[[^\\]]*"${s}"`).test(j)));
	}
	return false;
}

/** Places that use a parameter: pointer and keys. */
export function paramUses(data: unknown, name: string, reg?: Registry | null): PathKey[][] {
	const out: PathKey[][] = [];
	const walk = (v: unknown, keys: PathKey[], key: string) => {
		if (keys.length === 1 && PATH_SECTIONS.has(String(keys[0]))) return;
		if (typeof v === 'string') {
			if (keys[0] === 'params') { if ((keys.length === 2 || (keys.length === 3 && key === 'value')) && uses(v, name)) out.push(keys); return; }
			if (keys[0] === 'studies' && key === 'param') { if (v === name) out.push(keys); return; }
			if (key === 'id' || TEXT_KEYS.has(key) || selPieces(v) || !uses(v, name)) return;
			if (isExpressionPlace(reg, data, keys, v)) out.push(keys);
			return;
		}
		if (Array.isArray(v)) { v.forEach((x, i) => walk(x, [...keys, i], key)); return; }
		if (isObj(v)) for (const [k, x] of Object.entries(v)) walk(x, [...keys, k], k);
	};
	walk(data, [], '');
	return out;
}

function paramNameProblem(data: O, name: string): string {
	if (!PARAM_NAME.test(name)) return `'${name}' is not a valid name: a letter or underscore, then letters, digits or _ (at most 64)`;
	if (isObj(data.params) && Object.hasOwn(data.params, name)) return `parameter '${name}' exists already`;
	const why = resolveParams({ [name]: 1 }).issues[0];
	return why ? why.message : '';
}
const freeParam = (data: O, stem: string): string => freshId(new Set(Object.keys(isObj(data.params) ? data.params : {})), stem);

function renameParam(data: O, from: string, to: string, o: { reg?: Registry | null; validate?: Validator }): EditResult & { updated?: string[] } {
	if (from === to) return no(`the name is already '${to}'`);
	const why = paramNameProblem(data, to);
	if (why) return no(why);
	const doc = clone(data), places = paramUses(data, from, o.reg);
	for (const keys of places) {
		const at = getKeys(doc, keys.slice(0, -1)) as Record<PathKey, unknown>, v = String(at[keys.at(-1)!]);
		at[keys.at(-1)!] = keys[0] === 'studies' && keys.at(-1) === 'param' ? to : outside(v, (p) => p.replace(nameRe(from), to));
	}
	doc.params = Object.fromEntries(Object.entries(doc.params as O).map(([k, v]) => [k === from ? to : k, v]));
	rewriteDotted(data, doc, ['params', from], { rename: to });
	const was = resolveParams(data.params).scope, now = resolveParams(doc.params).scope;
	for (const [k, v] of was) { const n = now.get(k === from ? to : k); if (n?.si !== v.si) return no(`renaming '${from}' to '${to}' would change the value of parameter '${k}'`); }
	if (o.validate) {
		const key = (i: { pointer: string; message: string }) => `${i.pointer} ${i.message}`.split(to).join(from), before = new Set(o.validate(data).map(key));
		const added = o.validate(doc).filter((i) => !before.has(key(i)));
		if (added.length) return no(`renaming '${from}' to '${to}' would add ${added.length} validation issue(s): ${added.slice(0, 3).map((i) => `${i.pointer}: ${i.message}`).join('; ')}`);
	}
	// a move keeps the place of the parameter in its block; the rest is compared with the model after it
	const moved = clone(data);
	moved.params = Object.fromEntries(Object.entries(data.params as O).map(([k, v]) => [k === from ? to : k, v]));
	const patch: JsonPatchOp[] = [{ op: 'move', from: `/params/${esc(from)}`, path: `/params/${esc(to)}` }, ...diffPatch(moved, doc)], updated = places.map(ptrOf);
	return { ok: true, patch, id: to, pointer: `/params/${esc(to)}`, updated, ...(updated.length ? { note: `${updated.length} use(s) updated` } : {}) };
}

// ---- menus -----------------------------------------------------------------------------------------------------------

const ids = (v: unknown) => arr(v).filter(isObj).map((x) => ({ id: str(x.id), type: str(x.type) })).filter((x) => x.id);
const spaceOf = (data: O) => { const g = isObj(data.geometry) ? data.geometry : {}; return g.dim === 1 ? '1d' : g.dim === 3 ? '3d' : g.axisym === true ? '2d-axisym' : '2d'; };
const couplingKinds = (reg: Registry) => reg.list('coupling').filter((r) => !r.planned && r.for?.length === 2);
/** why a coupling cannot be added between two physics ('' = it can) */
function couplingNo(data: O, r: Registration, from: string, to: string): string {
	const space = spaceOf(data) as '2d';
	if (r.dims && (!r.dims.includes(space) || r.plannedDims?.includes(space))) return `not for ${space} models`;
	if (arr(data.couplings).some((c) => isObj(c) && c.type === r.type && c.from === from && c.to === to)) return 'in the model already';
	return '';
}
const pairsOf = (data: O, r: Registration) => ids(data.physics).filter((p) => p.type === r.for![0]).flatMap((a) => ids(data.physics).filter((p) => p.type === r.for![1] && p.id !== a.id).map((b) => [a.id, b.id] as const));

export function blockMenu(data: unknown, reg: Registry, parent: string): ModelMenuEntry[] {
	if (!isObj(data)) return [];
	if (parent === '/params') return [{ parent, kind: 'param', type: 'param', label: 'Parameter', tip: 'a named value or formula, without a value yet; quantities of the model can use its name' }];
	if (parent === '/studies') return reg.list('study').filter((r) => !r.planned).map((r) => ({
		parent, kind: 'study' as const, type: r.type, label: r.type, tip: `${brief(r)}\nlists all physics of the model; change the list in the form`,
		...(r.type === 'parametric' ? { disabled: 'make it under Parametric sweep of the study it repeats' } : {})
	}));
	if (parent === '/couplings') return couplingKinds(reg).flatMap((r): ModelMenuEntry[] => {
		const pairs = pairsOf(data, r), e = { parent, kind: 'coupling' as const, type: r.type, tip: brief(r) };
		if (!pairs.length) return [{ ...e, label: r.type, disabled: `needs ${r.for![0]} and ${r.for![1]} physics` }];
		return pairs.map(([from, to]) => { const why = couplingNo(data, r, from, to); return { ...e, label: pairs.length > 1 ? `${r.type} ${from} to ${to}` : r.type, tip: `${e.tip}\nfrom ${from} to ${to}`, from, to, ...(why ? { disabled: why } : {}) }; });
	});
	if (parent === '/mesh') {
		const size = isObj(data.mesh) && isObj(data.mesh.size);
		return [
			{ parent, kind: 'meshsize', type: 'size', label: 'Size', tip: 'largest element size of the whole model; type it in the form', ...(size ? { disabled: 'in the model already' } : {}) },
			{ parent, kind: 'refine', type: 'refine', label: 'Refinement', tip: 'smaller elements at chosen domains or boundaries; choose them and type the size in the form' }
		];
	}
	return [];
}

// ---- add -------------------------------------------------------------------------------------------------------------

/** Add to a list or block that may not exist yet. */
const append = (data: O, key: string, value: unknown): { patch: JsonPatchOp[]; pointer: string } =>
	Array.isArray(data[key]) ? { patch: [{ op: 'add', path: `/${key}/${(data[key] as unknown[]).length}`, value }], pointer: `/${key}/${(data[key] as unknown[]).length}` } : { patch: [{ op: 'add', path: `/${key}`, value: [value] }], pointer: `/${key}/0` };

export function addBlock(data: O, reg: Registry | null, op: Extract<TreeOp, { op: 'add' }>): EditResult | null {
	const { parent, type } = op;
	const pick = (stem: string): string | No => { if (op.id === undefined) return freshId(allIds(data), stem); const why = idProblem(data, op.id); return why ? no(why) : op.id; };
	if (parent === '/params') {
		if (type !== 'param') return no(`under /params the type is 'param' (got '${type}')`);
		const name = op.id ?? freeParam(data, 'p'), why = paramNameProblem(data, name);
		if (why) return no(why);
		const value = op.value === undefined ? {} : op.value;
		return { ok: true, patch: isObj(data.params) ? [{ op: 'add', path: `/params/${name}`, value }] : [{ op: 'add', path: '/params', value: { [name]: value } }], id: name, pointer: `/params/${name}`, ...(op.value === undefined ? { note: 'it has no value yet' } : {}) };
	}
	if (parent === '/studies') {
		const r = reg?.get('study', type);
		if (reg && (!r || r.planned)) return no(`unknown study type '${type}' (types: ${reg.list('study').filter((x) => !x.planned).map((x) => x.type).join(', ')})`);
		if (type === 'parametric') return no('a parametric study is made by the sweep editor (define_sweep), from the study it repeats');
		const id = pick(type);
		if (typeof id !== 'string') return id;
		return { ok: true, ...append(data, 'studies', { id, type, physics: ids(data.physics).map((p) => p.id), ...(r && needsSettings(r) ? { settings: {} } : {}) }), id, note: 'it lists all physics of the model' };
	}
	if (parent === '/couplings') {
		const r = reg?.get('coupling', type);
		if (reg && (!r || r.planned)) return no(`unknown coupling type '${type}' (types: ${couplingKinds(reg).map((x) => x.type).join(', ')})`);
		let { from, to } = op;
		if (r) {
			const fit = pairsOf(data, r).filter(([a, b]) => (from === undefined || a === from) && (to === undefined || b === to));
			if (!fit.length) return no(from !== undefined || to !== undefined ? `'${type}' goes from a ${r.for![0]} to a ${r.for![1]} physics; '${from ?? 'N/A'}' and '${to ?? 'N/A'}' are not such a pair` : `'${type}' needs ${r.for![0]} and ${r.for![1]} physics in the model`);
			const open = fit.filter(([a, b]) => !couplingNo(data, r, a, b));
			if (!open.length) return no(`'${type}': ${couplingNo(data, r, ...fit[0]!)}`);
			if (open.length > 1) return no(`'${type}' fits ${open.map(([a, b]) => `${a} to ${b}`).join(', ')}; say which (from, to)`);
			[from, to] = open[0]!;
		}
		if (!from || !to) return no('a coupling needs from and to');
		const id = pick(type);
		if (typeof id !== 'string') return id;
		return { ok: true, ...append(data, 'couplings', { id, type, from, to, ...(r && needsSettings(r) ? { settings: {} } : {}) }), id };
	}
	if (parent === '/mesh') {
		const mesh = isObj(data.mesh) ? data.mesh : null;
		if (op.id !== undefined) return no('mesh entries have no name');
		if (type === 'size') {
			if (mesh && isObj(mesh.size)) return no('the mesh has a size already');
			return { ok: true, patch: [mesh ? { op: 'add', path: '/mesh/size', value: {} } : { op: 'add', path: '/mesh', value: { size: {} } }], id: 'size', pointer: '/mesh/size', note: 'type the largest element size' };
		}
		if (type !== 'refine') return no(`under /mesh the types are 'size' and 'refine' (got '${type}')`);
		const value = { select: [] as string[] }, n = arr(mesh?.refine).length;
		// without `size` the model would not be complete: it is added empty beside a first refinement
		return { ok: true, patch: !mesh ? [{ op: 'add', path: '/mesh', value: { size: {}, refine: [value] } }] : Array.isArray(mesh.refine) ? [{ op: 'add', path: `/mesh/refine/${n}`, value }] : [{ op: 'add', path: '/mesh/refine', value: [value] }], id: `refine${n + 1}`, pointer: `/mesh/refine/${n}`, note: 'choose the places and type the size' };
	}
	return null;
}

// ---- delete, duplicate, rename -----------------------------------------------------------------------------------------

/** Delete a parameter, the mesh size or a results node; null for a list element of the model (edit-ops.ts). */
export function deleteBlock(data: O, pointer: string, reg: Registry | null): EditResult | null {
	const b = blockTarget(data, pointer);
	if (b?.kind === 'param') {
		const at = paramUses(data, b.name, reg);
		if (at.length) return no(`parameter '${b.name}' is used at ${listRefs(at.map(ptrOf))}; change those first`);
		return dropKey(data, ['params', b.name], b.name, '/params');
	}
	if (b?.kind === 'meshsize') {
		const alone = Object.keys(data.mesh as O).length === 1;
		return alone ? dropKey(data, ['mesh'], 'size', '/mesh') : dropKey(data, ['mesh', 'size'], 'size', '/mesh');
	}
	const t = editTarget(data, pointer);
	if (t?.kind !== 'result') return null;
	const c = cascadeRemovePatch(data, t.pointer);
	return { ok: true, patch: c.patch, id: t.id, pointer: t.list.replace(/\/items$/, ''), ...(c.removed.length > 1 ? { note: `with the nodes that read it: ${c.removed.filter((x) => x !== t.id).join(', ')}` } : {}) };
}

/** Remove a key of a map and the dotted paths into it. */
function dropKey(data: O, keys: string[], id: string, pointer: string): EditResult {
	const doc = clone(data), { missingGone } = rewriteDotted(data, doc, keys, { remove: true });
	delete (getKeys(doc, keys.slice(0, -1)) as O)[keys.at(-1)!];
	const gone = [...missingGone].sort((a, b) => b - a);
	if (gone.length) doc.missing = clone(data.missing);
	const patch = diffPatch(data, doc);
	for (const i of gone) patch.push({ op: 'remove', path: `/missing/${i}` });
	return { ok: true, patch, id, pointer };
}

export function duplicateBlock(data: O, pointer: string, id?: string): EditResult | null {
	const b = blockTarget(data, pointer);
	if (b?.kind === 'param') {
		const name = id ?? freeParam(data, `${b.name.replace(/\d+$/, '') || 'p'}_copy`), why = paramNameProblem(data, name);
		return why ? no(why) : { ok: true, patch: [{ op: 'add', path: `/params/${name}`, value: clone((data.params as O)[b.name]) }], id: name, pointer: `/params/${name}` };
	}
	if (b) return no('the mesh has one size; add a refinement for smaller elements at a place');
	const t = editTarget(data, pointer);
	if (t?.kind === 'coupling') return no('the same coupling twice would count twice');
	if (t?.kind === 'refine') {
		if (id !== undefined) return no('mesh entries have no name');
		const doc = clone(data);
		rewriteDotted(data, doc, t.keys, { insertAfter: true });
		return { ok: true, patch: [{ op: 'add', path: `${t.list}/${t.index + 1}`, value: clone(t.node) }, ...diffPatch(data, doc)], id: `refine${t.index + 2}`, pointer: `${t.list}/${t.index + 1}` };
	}
	if (t?.kind !== 'result') return null;
	if (id !== undefined) return no('the copy of a results node gets its id by itself; rename it afterwards');
	const r = duplicatePatch(data, t.pointer);
	return r ? { ok: true, ...r } : no(`nothing to copy at ${pointer}`);
}

export function renameBlock(data: O, pointer: string, id: string, o: { reg?: Registry | null; validate?: Validator }): (EditResult & { updated?: string[] }) | null {
	const b = blockTarget(data, pointer);
	if (b?.kind === 'param') return renameParam(data, b.name, id, o);
	return b || editTarget(data, pointer)?.kind === 'refine' ? no('mesh entries have no name') : null;
}

// ---- move, switch off --------------------------------------------------------------------------------------------------

export function moveNode(data: O, pointer: string, by: -1 | 1): EditResult {
	const t = editTarget(data, pointer);
	if (!t) return no(blockTarget(data, pointer) ? 'parameters and the mesh size have no order' : `nothing to move at ${pointer}`);
	const list = getKeys(data, t.keys.slice(0, -1)) as unknown[], j = t.index + by, id = t.id || `refine${j + 1}`;
	if (j < 0 || j >= list.length) return no(`'${id}' is already ${by < 0 ? 'first' : 'last'}`);
	if (t.kind === 'result') { const r = movePatch(data, t.pointer, by); return r ? { ok: true, id, ...r } : no(`nothing to move at ${pointer}`); }
	if (t.kind === 'feature') {
		// a shape is built from shapes above it
		const [first, second] = (by < 0 ? [list[j], t.node] : [t.node, list[j]]) as [O, O];
		if (referencesTo({ settings: second.settings }, str(first.id)).length) return no(`'${str(second.id)}' is built from '${str(first.id)}', which must stay above it`);
	}
	const doc = clone(data);
	rewriteDotted(data, doc, t.keys, { swap: j });
	const rest = diffPatch(data, doc);
	return { ok: true, patch: [{ op: 'move', from: t.pointer, path: `${t.list}/${j}` }, ...rest], id, pointer: `${t.list}/${j}` };
}

export function toggleNode(data: O, pointer: string): EditResult {
	const t = editTarget(data, pointer);
	if (!t || !['feature', 'bc', 'result'].includes(t.kind)) return no('only shapes, conditions and results nodes can be switched off');
	if (t.kind === 'result') return { ok: true, patch: togglePatch(data, t.pointer), id: t.id, pointer: t.pointer };
	if (t.node.enabled === false) return { ok: true, patch: [{ op: 'remove', path: `${t.pointer}/enabled` }], id: t.id, pointer: t.pointer };
	const at = referencesTo(data, t.id, t.pointer);
	return { ok: true, patch: [{ op: Object.hasOwn(t.node, 'enabled') ? 'replace' : 'add', path: `${t.pointer}/enabled`, value: false }], id: t.id, pointer: t.pointer, ...(at.length ? { note: `still used at ${listRefs(at)}` } : {}) };
}
