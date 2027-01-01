// SPDX-License-Identifier: GPL-3.0-or-later
// What uses an entry that is to be deleted (edit-ops.ts): the lists it can be taken out of, such as the selection of a
// material, and the places that cannot do without it, such as the base of a difference. Places are said as in the tree.
import { idPathOf } from '@amp/spec';
import { clone, editTarget, esc, getKeys, isObj, keysAt, PATH_SECTIONS, referencesTo, rewriteDotted, selPieces, str, arr, type EditTarget, type O } from './edit-base.ts';
import { placeName, placeOf } from './notes.ts';

export interface Uses { /** entries of lists: pointers */ out: string[]; /** the same in saved views, and the directions of a deleted material: gone without a word */ views: string[]; /** places that need it */ need: string[] }

/** lists that say what an entry works on or with; the lists of shapes need some that stay */
const LISTS = new Set(['select', 'physics']), SHAPES: Readonly<Record<string, number>> = { tools: 1, inputs: 2, sketch: 1, walls: 1 };
const at = (data: unknown, p: string) => keysAt(data, p) ?? [];
const parentOf = (p: string) => p.slice(0, p.lastIndexOf('/'));
const lastOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** The bodies and walls that an extrusion or a turned body makes of its sketches: `rod.L0`, `rod.edge.L0`, `space.turn`.
 *  They end with it, the sketches stay. A wall of a sketch can have the name of a layer: its name has no second part. */
function madeBy(data: unknown, t: EditTarget): string[] {
	const s = isObj(t.node.settings) ? t.node.settings : {};
	const own = new Set(t.node.type === 'revolve' ? [t.id] : t.node.type === 'extrude' ? arr(s.layers).map((l, i) => (isObj(l) && str(l.id)) || `L${i}`) : []), out: string[] = [];
	const walk = (v: unknown, p: string): void => {
		if (p === t.pointer) return;
		if (typeof v === 'string') {
			const n = selPieces(v);
			if (n && n.pieces.some((_, k) => { const sub = (k === n.pieces.length - 1 ? n.rest : n.subs[k]!).replace(/#\d+/g, '').split('.').filter(Boolean); return (n.kind === 'dom' || sub.length > 1) && sub.some((x) => own.has(x)); })) out.push(p);
		} else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}/${i}`));
		else if (isObj(v)) for (const [k, x] of Object.entries(v)) if (k !== 'id' && !(p === '' && PATH_SECTIONS.has(k))) walk(x, `${p}/${esc(k)}`);
	};
	if (own.size) walk(data, '');
	return out;
}

export function usesOf(data: unknown, t: EditTarget): Uses {
	// its own name and those of its conditions or items, and the bodies it makes
	const ids = [t.id, ...[...arr(t.node.bcs), ...arr(t.node.items)].map((x) => (isObj(x) ? str(x.id) : ''))].filter(Boolean);
	const found = [...new Set(ids.flatMap((id) => referencesTo(data, id, t.pointer)).concat(madeBy(data, t)))], u: Uses = { out: [], views: [], need: [] };
	for (const p of found) {
		const list = parentOf(p), name = lastOf(list), v = getKeys(data, at(data, list));
		if (/^\/views\/|^\/results\/plots\/\d+\/view\//.test(p) && Array.isArray(v)) u.views.push(p);
		// how a material lies says nothing without it, and the app may have written it: the whole row goes along
		else if (t.kind === 'material' && /\/settings\/crystals\/\d+\/material$/.test(p)) u.views.push(list);
		else if (name === 'parity' || name === 'dndlambda' || (Array.isArray(v) && LISTS.has(name))) u.out.push(p);
		else if (Array.isArray(v) && SHAPES[name] && v.length - found.filter((q) => parentOf(q) === list).length >= SHAPES[name]!) u.out.push(p);
		else u.need.push(p);
	}
	return u;
}

/** Takes the entries at these places out of `doc`; a map or a part of a saved view that is empty then goes too. */
export function takeOut(doc: O, places: readonly string[]): void {
	for (const list of new Set(places.map(parentOf))) {
		const keys = at(doc, list), gone = new Set(places.filter((p) => parentOf(p) === list).map(lastOf)), v = getKeys(doc, keys);
		const left = Array.isArray(v) ? v.filter((_, i) => !gone.has(String(i))) : Object.fromEntries(Object.entries(v as O).filter(([k]) => !gone.has(esc(k))));
		const up = getKeys(doc, keys.slice(0, -1)) as O, key = String(keys.at(-1));
		if (Object.keys(left).length || LISTS.has(key)) up[key] = left; else delete up[key];
		// settings that held nothing but directions
		if (key === 'crystals' && !Object.keys(up).length) delete (getKeys(doc, keys.slice(0, -2)) as O).settings;
	}
}

/** A copy without the directions of a material that is to be deleted, and without the notes on where they come from. */
export function withoutDirections(data: unknown, t: EditTarget): unknown {
	if (t.kind !== 'material') return data;
	let now = data;
	// the last row first: the places of the others stay
	for (const row of usesOf(data, t).views.filter((p) => /\/settings\/crystals\/\d+$/.test(p)).sort((a, b) => Number(lastOf(b)) - Number(lastOf(a)))) {
		const keys = at(now, row), list = keys.slice(0, -1), doc = clone(now) as O;
		const { missingGone } = rewriteDotted(now, doc, (getKeys(now, list) as unknown[]).length > 1 ? keys : list, { remove: true });
		for (const i of [...missingGone].sort((a, b) => b - a)) (doc.missing as unknown[]).splice(i, 1);
		takeOut(doc, [row]);
		now = doc;
	}
	return now;
}

/** the places of pointers in the words of the tree, each once */
export function placesSaid(data: unknown, pointers: readonly string[], most = 4): string {
	const said = [...new Set(pointers.map((p) => { const keys = at(data, p); return placeName(placeOf(data, idPathOf(data, Array.isArray(getKeys(data, keys.slice(0, -1))) && typeof getKeys(data, keys) === 'string' ? keys.slice(0, -1) : keys))); }))];
	return said.length > most ? `${said.slice(0, most).join('; ')}; and ${said.length - most} more` : said.join('; ');
}

/** "3 selections", "1 place": what a Delete takes it out of ('' = nothing) */
export function outOf(u: Uses): string {
	const lists = new Set(u.out.map(parentOf)), n = lists.size, word = [...lists].every((l) => lastOf(l) === 'select') ? 'selection' : 'place';
	return n && !u.need.length ? `${n} ${word}${n > 1 ? 's' : ''}` : '';
}
/** the same for the row at a pointer, as its Delete says it */
export function deleteFrom(data: unknown, pointer: string): string { const t = editTarget(data, pointer); return t && t.kind !== 'result' && t.kind !== 'note' ? outOf(usesOf(data, t)) : ''; }
export const copyWithout = (data: unknown, u: Uses): O => { const doc = clone(data) as O; takeOut(doc, [...u.out, ...u.views]); return doc; };
