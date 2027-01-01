// SPDX-License-Identifier: GPL-3.0-or-later
// Names of parts of the model for the fields that take them (NameBox.svelte).
import type { Registry } from '@amp/spec';
import { stepLength } from '@amp/geom/spec';
import { plainType } from '../icons/map.ts';

export interface NameChoice { id: string; label: string }
type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (x: unknown): O[] => (Array.isArray(x) ? x.filter(isObj) : []);

/** Names a field of the model may hold, when it takes other entries of the model: earlier shapes, or physics. null = another field. */
export function nameChoices(data: unknown, reg: Registry, pointer: string): NameChoice[] | null {
	if (!isObj(data)) return null;
	const m = /^\/geometry\/features\/(\d+)\/settings\/(\w+)$/.exec(pointer);
	if (m) {
		const all = list(isObj(data.geometry) ? data.geometry.features : null), i = Number(m[1]);
		if (!reg.get('feature', String(all[i]?.type))?.refs?.includes(m[2]!)) return null;
		// an array of a shape that cannot be repeated is not offered
		const fits = all[i]?.type === 'array' ? all.slice(0, i).filter((f) => stepLength(all as never, { type: 'array', settings: { input: f.id } }) !== null) : all.slice(0, i);
		return fits.map((f) => ({ id: String(f.id), label: `${String(f.id)}, ${String(f.type)}` }));
	}
	// of an extrusion: the part whose walls lean, one of the sketches of its layer; and the level that is moved
	const lean = /^\/geometry\/features\/(\d+)\/settings\/(?:layers\/(\d+)\/slopes\/\d+\/of|map\/\d+\/at)$/.exec(pointer);
	if (lean) {
		const set = (isObj(data.geometry) ? (data.geometry.features as O[] | undefined)?.[Number(lean[1])]?.settings : null) as O | null | undefined, layers = (Array.isArray(set?.layers) ? set.layers : []) as unknown[];
		if (lean[2]) { const L = layers[Number(lean[2])]; return (isObj(L) && Array.isArray(L.sketch) ? L.sketch : []).map((x) => ({ id: String(x), label: String(x) })); }
		// a level between two layers has two names; the one of the layer above it is offered only where the model says it
		const said = (set?.map as Array<{ at?: unknown }> | undefined)?.map((x) => x?.at), id = (k: number) => String((isObj(layers[k]) && (layers[k] as O).id) || `L${k}`);
		return layers.length ? [{ id: `${id(0)}.bottom`, label: `below ${id(0)}` }, ...layers.map((_, k) => ({ id: `${id(k)}.top`, label: k < layers.length - 1 ? `between ${id(k)} and ${id(k + 1)}` : `above ${id(k)}` })), ...layers.slice(1).map((_, k) => ({ id: `${id(k + 1)}.bottom`, label: `between ${id(k)} and ${id(k + 1)}` })).filter((x) => said?.includes(x.id))] : [];
	}
	if (/^\/(physics|couplings)\/\d+\/settings\/\w+\/\d+\/material$/.test(pointer)) return list(data.materials).map((m) => ({ id: String(m.id), label: String(m.id) }));
	// the values that the table of a drawn table holds
	const cols = /^\/results\/plots\/(\d+)\/items\/(\d+)\/columns$/.exec(pointer);
	if (cols && isObj(data.results)) {
		const R = data.results, item = list(list(R.plots)[Number(cols[1])]?.items)[Number(cols[2])], t = list(R.tables).find((x) => x.id === item?.table), ev = list(R.evaluations).find((x) => x.id === t?.from);
		return ev ? list(ev.items).map((x) => ({ id: String(x.id), label: typeof x.label === 'string' ? `${String(x.id)}, ${x.label}` : String(x.id) })) : null;
	}
	if (/^\/studies\/\d+\/physics$|^\/couplings\/\d+\/(from|to)$/.test(pointer)) return list(data.physics).map((p) => ({ id: String(p.id), label: `${String(p.id)}, ${plainType('phys', String(p.type))}` }));
	return null;
}

/** What is typed in a box whose name alone does not say it. */
const HINTS: ReadonlyArray<[RegExp, string]> = [
	[/\/settings\/azimuthal$/, 'number of waves around the axis: 0 is the same all around, 1 turns once; several such as 0, 1, 2 are solved one after another'],
	[/\/slopes\/\d+\/walls$/, 'edges of the sketch such as bnd:strip.left bnd:strip.right; empty = all of them'],
	[/\/datasets\/\d+\/copies$/, 'how many cells are drawn in each direction of repetition, such as 5 or 3, 3'],
	[/\/kPath\/\d+\/k$/, 'in units of 2 pi over the period, one number for each direction: 0.5 is the edge of the zone'],
	[/\/steps\/values$/, 'times, frequencies or swept values, such as 1, 2, 5; the nearest stored ones are taken'],
	[/\/path\/values$/, 'the values that are loaded one after another, each from the state before, such as 0, 0.5, 1'],
	[/\/fractions$/, 'parts of the whole change, such as 0.1, 0.5, 0.9'],
	[/\/camera\/from$/, 'from the body to the eye: 0, 0, 1 looks from above, 1, -1, 1 from a corner; its length does not count'],
	[/\/camera\/at$/, 'the place in the middle of the picture'],
	[/angles?$|\/rotation$|\/phase$|\/directions$|\/phi$|\/theta$/, 'an angle such as 15 deg or 0.26 rad; a bare number is in rad'],
];
export const hintOf = (pointer: string): string => HINTS.find(([r]) => r.test(pointer))?.[1] ?? '';

/** what the names of a map stand for, at this place of the model; null = free names */
export interface LibraryFile { properties?: Record<string, { alternatives?: ReadonlyArray<{ id: string; use?: string }> }> }
const filesOf = (data: O, id: string | undefined, file: (ref: string) => LibraryFile | undefined) => { const m = list(data.materials).find((x) => x.id === id); return typeof m?.ref === 'string' ? file(m.ref)?.properties : undefined; };
/** Names that a map at `pointer` can hold: physics and their fields, materials, or the properties of a library material with several published sets. */
export function keyChoices(data: unknown, pointer: string, fields: (type: string) => readonly string[], file: (ref: string) => LibraryFile | undefined): NameChoice[] | null {
	if (!isObj(data)) return null;
	if (/^\/results\/datasets\/\d+\/parity$/.test(pointer)) return list(data.physics).flatMap((p) => [{ id: String(p.id), label: `${String(p.id)}, all fields` }, ...fields(String(p.type)).filter((n) => /^[A-Za-z_]\w*$/.test(n)).map((n) => ({ id: `${String(p.id)}.${n}`, label: `${String(p.id)}.${n}` }))]);
	if (/^\/physics\/\d+\/settings\/\w+\/\w+$/.test(pointer)) return list(data.materials).map((m) => ({ id: String(m.id), label: String(m.id) }));
	const m = /^\/materials\/(\d+)\/alternative$/.exec(pointer);
	return m ? Object.entries(filesOf(data, String(list(data.materials)[Number(m[1])]?.id), file) ?? {}).filter(([, v]) => v.alternatives?.length).map(([k]) => ({ id: k, label: k })) : null;
}
/** Published sets of a library material beside its first one, for a field that names one; null = another field. */
export function setChoices(data: unknown, pointer: string, file: (ref: string) => LibraryFile | undefined): NameChoice[] | null {
	if (!isObj(data)) return null;
	const own = /^\/materials\/(\d+)\/alternative(?:\/([^/]+))?$/.exec(pointer), light = /^\/physics\/\d+\/settings\/dispersion\/library\/([^/]+)\/alternative$/.exec(pointer);
	if (!own && !light) return null;
	const P = filesOf(data, own ? String(list(data.materials)[Number(own[1])]?.id) : light![1], file) ?? {}, of = own ? (own[2] ? [own[2]] : Object.keys(P)) : ['n'];
	return [...new Map(of.flatMap((p) => (P[p]?.alternatives ?? []).map((a) => [a.id, { id: a.id, label: a.use ? `${a.id}: ${a.use}` : a.id }] as const))).values()];
}

const body = (s: string) => s.replace(/^\w+:/, '');
/** Parts of the kinds a field takes. */
const ofKinds = (parts: readonly string[], kinds: readonly string[]) => parts.filter((p) => !kinds.length || kinds.includes(p.slice(0, p.indexOf(':'))));

/** null when `word` names a part (or the whole of parts that were cut); else the parts that could be meant, best first. */
export function fitting(word: string, parts: readonly string[], kinds: readonly string[]): string[] | null {
	if (!parts.length) return /^(dom|bnd|edg|pnt):[^\s]+$/.test(word) ? null : [];
	if (parts.some((p) => p === word || p.startsWith(`${word}#`))) return null;
	const w = body(word).toLowerCase(), all = [...new Set(ofKinds(parts, kinds))];
	if (!w) return all;
	const low = (p: string) => body(p).toLowerCase();
	const own = all.filter((p) => low(p) === w || low(p).startsWith(`${w}.`) || low(p).startsWith(`${w}#`));
	return own.length ? own : all.filter((p) => low(p).includes(w));
}

/** Names in a typed or pasted text. They stand with blanks or commas between them, and a name as it is shown can hold
 *  blanks itself (`air.bottom#3 in layer port_1`): the longest one that is known counts. */
export function splitNames(text: string, known: Iterable<string>): string[] {
	const cut = (s: string) => s.split(/[\s,]+/).filter(Boolean), w = cut(text), long = new Map<string, string>(), out: string[] = [];
	let most = 1;
	for (const k of known) { const c = cut(k); if (c.length > 1) { long.set(c.join(' '), k); most = Math.max(most, c.length); } }
	for (let i = 0; i < w.length;) {
		let n = Math.min(most, w.length - i);
		while (n > 1 && !long.has(w.slice(i, i + n).join(' '))) n--;
		out.push(n > 1 ? long.get(w.slice(i, i + n).join(' '))! : w[i]!);
		i += n;
	}
	return out;
}
/** What a typed name without its kind means: one part, or one for each kind of part that has this name, for the visitor to
 *  choose from; none when no part is called so. `name`: how the picture calls a part. */
export function partsCalled(word: string, parts: readonly string[], kinds: readonly string[], name: (id: string) => string = body): string[] {
	const all = [...new Set(ofKinds(parts, kinds))], own = all.filter((p) => body(p) === word);
	// a piece and the face it comes from can read the same: the shorter name lasts
	return [...new Map((own.length ? own : all.filter((p) => name(p) === word)).sort((a, b) => b.length - a.length).map((p) => [p.slice(0, p.indexOf(':')), p])).values()];
}
/** names without their kind that parts of several of these kinds have */
export function sharedNames(parts: readonly string[], kinds: readonly string[]): Set<string> {
	const by = new Map<string, string>(), out = new Set<string>();
	for (const p of ofKinds(parts, kinds)) { const b = body(p), k = p.slice(0, p.indexOf(':')), had = by.get(b); if (had === undefined) by.set(b, k); else if (had !== k) out.add(b); }
	return out;
}

/** The words of a selection; one that is the full name of a single part without its kind ("wall.left") gets the kind. */
export function wordsOf(text: string, parts: readonly string[], kinds: readonly string[]): string[] {
	return text.split(/[\s,]+/).filter(Boolean).map((w) => {
		const same = /^(dom|bnd|edg|pnt):/.test(w) ? [] : ofKinds(parts, kinds).filter((p) => body(p) === w);
		return same.length === 1 ? same[0]! : w;
	});
}
