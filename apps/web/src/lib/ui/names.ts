// SPDX-License-Identifier: GPL-3.0-or-later
// Names of parts of the model for the fields that take them (NameBox.svelte).
import type { Registry } from '@amp/spec';
import { stepLength } from '@amp/geom/spec';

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
	if (/^\/(physics|couplings)\/\d+\/settings\/\w+\/\d+\/material$/.test(pointer)) return list(data.materials).map((m) => ({ id: String(m.id), label: String(m.id) }));
	if (/^\/studies\/\d+\/physics$|^\/couplings\/\d+\/(from|to)$/.test(pointer)) return list(data.physics).map((p) => ({ id: String(p.id), label: `${String(p.id)}, ${String(p.type)}` }));
	return null;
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

/** The words of a selection; one that is the full name of a single part without its kind ("wall.left") gets the kind. */
export function wordsOf(text: string, parts: readonly string[], kinds: readonly string[]): string[] {
	return text.split(/[\s,]+/).filter(Boolean).map((w) => {
		const same = /^(dom|bnd|edg|pnt):/.test(w) ? [] : ofKinds(parts, kinds).filter((p) => body(p) === w);
		return same.length === 1 ? same[0]! : w;
	});
}
