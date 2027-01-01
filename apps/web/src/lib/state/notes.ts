// SPDX-License-Identifier: GPL-3.0-or-later
// Sources, assumptions and open points as read by people (workbench/NotesForm.svelte): the plain name of a place in the
// model, the places one can point to, the links inside a text, and the words of the file for an origin or a step.
import { idPathOf, resolveDotted, type PathKey } from '@amp/spec';
import { arr, isObj, ptrOf, str, type O } from './edit-base.ts';
import type { NoteBlock } from './note-ops.ts';
import { ORIGINS } from './origins.ts';

const GROUPS: Readonly<Record<string, string>> = { params: 'Parameters', geometry: 'Geometry', materials: 'Materials', physics: 'Physics', couplings: 'Couplings', mesh: 'Mesh', studies: 'Studies', results: 'Results', views: 'Saved views' };
/** lists of entries, pointed at as a whole */
const LISTS: Readonly<Record<string, string>> = { features: 'all shapes', bcs: 'all conditions', datasets: 'all datasets', evaluations: 'all evaluations', tables: 'all tables', plots: 'all plots' };
/** levels of the file that say nothing to a reader */
const LEVELS = new Set(['features', 'settings', 'override', 'bcs', 'datasets', 'evaluations', 'tables', 'plots', 'items']);

export interface Place { path: string; /** part of the model */ group: string; /** name inside that part */ text: string; /** false = the path names nothing any more */ ok: boolean }
export function placeOf(data: unknown, path: string): Place {
	const keys = resolveDotted(data, path), head = path.split('.')[0]!, group = GROUPS[head] ?? 'Model';
	if (!keys) return { path, group, text: path, ok: false };
	if (keys.length === 1) return { path, group, text: group === 'Model' ? path : `all of ${group.toLowerCase()}`, ok: true };
	const names: string[] = [], rest: string[] = [], said = idPathOf(data, keys).split('.');
	let cur: unknown = (data as O)[head];
	for (const [i, k] of keys.entries()) {
		if (!i) continue;
		const one = Array.isArray(cur);
		cur = (cur as Record<PathKey, unknown>)[k];
		// an entry of a list inside an entry, such as a layer: its own name says enough
		if (one) { if (isObj(cur) && str(cur.id)) { names.push(said[i]!); rest.pop(); } else rest.push(String(Number(k) + 1)); }
		else if (!LEVELS.has(String(k)) || rest.length) rest.push(k === 'select' ? 'selection' : String(k));
	}
	const last = String(keys.at(-1)), whole = last === 'settings' ? ['settings'] : last === 'override' ? ['own values'] : Array.isArray(cur) && LISTS[last] ? [LISTS[last]!] : [];
	const tail = [...rest, ...(rest.length ? [] : whole)].join(' ');
	return { path, group, text: names.length ? `${names.join(', ')}${tail ? `: ${tail}` : ''}` : tail || last, ok: true };
}
export const placeName = (p: Place): string => (p.group === 'Parameters' || /^all of /.test(p.text) ? p.text : `${p.group}, ${p.text}`);

/** Every place worth pointing at, in the order of the model: whole parts, entries, and the values of entries, also those
 *  in the rows of a list. One number of a point or of a list of numbers is none: the list stands for it. */
export function placesOf(data: unknown): Place[] {
	if (!isObj(data)) return [];
	const out: string[] = [];
	const values = (at: string, v: unknown, skip: readonly string[] = []) => { if (isObj(v) && !('value' in v)) for (const [k, x] of Object.entries(v)) if (!skip.includes(k) && !k.includes('.')) { out.push(`${at}.${k}`); inside(`${at}.${k}`, x); } };
	const inside = (at: string, v: unknown) => { if (!Array.isArray(v)) values(at, v); else if (v.some((x) => x && typeof x === 'object')) v.forEach((x, i) => { const p = `${at}.${isObj(x) && str(x.id) ? str(x.id) : i}`; out.push(p); values(p, x, ['id']); }); };
	const entries = (at: string, list: unknown, inner: (at: string, x: O) => void) => { if (!Array.isArray(list)) return; out.push(at); list.forEach((x) => { if (isObj(x) && str(x.id)) { const p = `${at}.${str(x.id)}`; out.push(p); inner(p, x); } }); };
	const fields = (at: string, x: O, keys: readonly string[]) => { for (const k of keys) if (x[k] !== undefined) { out.push(`${at}.${k}`); values(`${at}.${k}`, x[k]); } };
	const settings = (at: string, x: O) => fields(at, x, ['select', 'settings']);
	const block = (k: string, inner: () => void) => { if (data[k] === undefined) return; out.push(k); inner(); };
	const g = isObj(data.geometry) ? data.geometry : {}, m = isObj(data.mesh) ? data.mesh : {}, r = isObj(data.results) ? data.results : {};
	block('params', () => { for (const k of Object.keys(isObj(data.params) ? data.params : {})) out.push(`params.${k}`); });
	block('geometry', () => entries('geometry.features', g.features, settings));
	// all materials, all physics: the block itself stands for its list
	const whole = (k: string, list: unknown, inner: (at: string, x: O) => void) => block(k, () => { const n = out.length; entries(k, list, inner); if (out[n] === k) out.splice(n, 1); });
	whole('materials', data.materials, (at, x) => { fields(at, x, ['ref', 'T', 'select']); if (x.override !== undefined) { out.push(`${at}.override`); for (const k of Object.keys(isObj(x.override) ? x.override : {})) out.push(`${at}.override.${k}`); } });
	whole('physics', data.physics, (at, x) => { settings(at, x); entries(`${at}.bcs`, x.bcs, settings); });
	whole('couplings', data.couplings, settings);
	block('mesh', () => { fields('mesh', m, ['size']); arr(m.refine).forEach((x, i) => { out.push(`mesh.refine.${i}`); values(`mesh.refine.${i}`, x); }); });
	whole('studies', data.studies, settings);
	block('results', () => { for (const k of ['datasets', 'evaluations', 'tables', 'plots']) entries(`results.${k}`, r[k], (at, x) => { if (k === 'datasets') values(at, x, ['id', 'type', 'label', 'data']); }); });
	return out.map((p) => placeOf(data, p));
}

/** Where a click on a place leads: the entry or field; a value of a material by its name (open-items.ts). */
export function leadTo(data: unknown, path: string): { pointer: string; key?: string } | null {
	const keys = resolveDotted(data, path);
	if (!keys) return null;
	return keys[0] === 'materials' && keys[2] === 'override' && keys.length > 3 ? { pointer: ptrOf(keys.slice(0, 2)), key: `prop:${String(keys[3])}` } : { pointer: ptrOf(keys) };
}

export interface Piece { text: string; href?: string }
/** A text in pieces, its web addresses (http and https only) and DOIs as links. */
export function linkPieces(text: string): Piece[] {
	const out: Piece[] = [], re = /https?:\/\/[^\s<>"']+|\b10\.\d{4,9}\/[^\s<>"']+/gi;
	let from = 0;
	for (const m of text.matchAll(re)) {
		let t = m[0];
		// the punctuation of the sentence around it, and a bracket that was opened before it
		for (;;) { const c = t.at(-1)!; if (/[.,;:!?]/.test(c) || (c === ')' && t.split(')').length > t.split('(').length) || (c === ']' && t.split(']').length > t.split('[').length)) t = t.slice(0, -1); else break; }
		const href = /^http/i.test(t) ? webUrl(t) : webUrl('https://doi.org/', t);
		if (!href) continue;
		if (m.index > from) out.push({ text: text.slice(from, m.index) });
		out.push({ text: t, href });
		from = m.index + t.length;
	}
	if (from < text.length) out.push({ text: text.slice(from) });
	return out;
}
/** null: no web address, or broken characters that cannot stand in one */
function webUrl(t: string, doi = ''): string | null {
	try { const u = new URL(t + encodeURI(doi)); return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname ? u.href : null; } catch { return null; }
}

export const originWord = (basis: unknown): string => ORIGINS.find((x) => x.id === basis)?.label ?? str(basis);

/** what an open point holds up: word of the file, and what it means */
export const NEEDS: ReadonlyArray<{ id: string; label: string }> = [{ id: 'geometry', label: 'Geometry' }, { id: 'mesh', label: 'Mesh' }, { id: 'solution', label: 'Solution' }, { id: 'plots', label: 'Plots' }, { id: 'eval', label: 'Comparison' }];

/** what the "i" beside the name of a block says */
export const ABOUT: Readonly<Record<NoteBlock, { title: string; text: string }>> = {
	provenance: { title: 'About sources', text: 'Where the values of the model come from. A source belongs to one value, or to a part of the model. For a parameter it is the same entry as the origin in the table of parameters. When a parameter gets another value, its source goes, because it no longer fits. Nothing is filled in by itself except the date on which an origin was stated.' },
	assumptions: { title: 'About assumptions', text: 'What the model takes for granted or leaves out, in the order in which it is read. Each one can point to the places of the model it is about.' },
	missing: { title: 'About open points', text: 'What is not known yet. A value of the model that is N/A needs an open point that names its place.' }
};
