// SPDX-License-Identifier: GPL-3.0-or-later
// Links with edits over an example of the library (#d=). The example can be another one by the time the link is opened, so
// a link names entries by their id, tells which example it was made on, and is laid over the example of today only where
// every entry is certain. Otherwise none of its edits is made and the page says so (DevLog-109).
//   link (from 0.3.22 on): {v: 1, format, base, edits}. `base`: start of the hash of the example; `edits`: JSON patch with
//     `@<id>` in place of numbers, and a `test` of the type of each entry that is entered: an id can be given anew.
//   older links: a plain JSON patch with numbers, which does not say on which version it was made. link-history.json has
//     the ids of the entries of every version up to 0.3.21; a number counts when all versions that the link fits agree.
import { applyPatch, convertData, specHash, SPEC_VERSION } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { encodeShare, jsonEq } from './diff.ts';

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const esc = (k: string | number) => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
const unesc = (k: string) => k.replace(/~1/g, '/').replace(/~0/g, '~');
const str = (x: unknown): string => (typeof x === 'string' ? x : '');

export interface Link { v: 1; format: number; base: string; edits: JsonPatchOp[] }
/** An entry of a list with ids: id, type ('' = it has none), and the lists inside it. */
export type Entry = [string, string, Lists?];
/** Lists of entries by the keys that lead to them, `bcs` or `results/plots`. */
export interface Lists { [path: string]: Entry[] }
/** One make-up of an example. `other`: lists without ids (by entry names) that were not as in the last version. */
export interface Form { lists: Lists; other?: string[] }
/** `last`: start of the hash of the last version that made links with numbers; `n`: how many versions there were; the last one comes first in `forms`. */
export interface History { last: string; n: number; forms: Form[] }

const SUM = 12;
export const sumOf = async (data: unknown): Promise<string> => (await specHash(data)).slice(0, SUM);

/** The list has an id of its own for each entry. */
export const hasIds = (v: unknown): v is Array<O & { id: string }> => Array.isArray(v) && v.length > 0 && v.every((x) => isObj(x) && typeof x.id === 'string') && new Set(v.map((x) => (x as O).id)).size === v.length;

// ---- a link is made ----------------------------------------------------------------------------------------------
/** What leads from `a` to `b`, entries by id. */
export function linkEdits(a: unknown, b: unknown, path = ''): JsonPatchOp[] {
	if (jsonEq(a, b)) return [];
	if (isObj(a) && isObj(b)) {
		const out: JsonPatchOp[] = [];
		for (const k of Object.keys(a)) if (!Object.hasOwn(b, k)) out.push({ op: 'remove', path: `${path}/${esc(k)}` });
		for (const k of Object.keys(b)) out.push(...(Object.hasOwn(a, k) ? linkEdits(a[k], b[k], `${path}/${esc(k)}`) : [{ op: 'add', path: `${path}/${esc(k)}`, value: b[k] } as JsonPatchOp]));
		return out;
	}
	if (hasIds(a) && hasIds(b)) {
		const was = new Map(a.map((x) => [x.id, x])), is = new Map(b.map((x) => [x.id, x])), stay = a.filter((x) => is.has(x.id));
		if (stay.length && jsonEq(stay.map((x) => x.id), b.filter((x) => was.has(x.id)).map((x) => x.id))) {
			const out: JsonPatchOp[] = [], typed = (x: O, at: string): JsonPatchOp[] => (typeof x.type === 'string' ? [{ op: 'test', path: `${at}/type`, value: x.type }] : []);
			for (const x of a) { const at = `${path}/@${esc(x.id)}`; if (!is.has(x.id)) out.push(...typed(x, at), { op: 'remove', path: at }); }
			b.forEach((x, i) => {
				const at = `${path}/@${esc(x.id)}`, old = was.get(x.id);
				if (old) { const more = linkEdits(old, x, at); if (more.length) out.push(...typed(old, at), ...more); return; }
				out.push({ op: 'add', path: i ? `${path}/@${esc(b[i - 1]!.id)}+` : `${path}/@${esc(stay[0]!.id)}`, value: x });
			});
			return out;
		}
	}
	if (path === '') throw new Error('root replacement is not an edit');
	// entries without an id: only over the list that the edit was made on
	const entries = Array.isArray(a) && a.some(isObj);
	return [...(entries ? [{ op: 'test', path, value: a } as JsonPatchOp] : []), { op: 'replace', path, value: b }];
}

/** `sum`: hash of the example that the edits are made on. */
export const encodeLink = (edits: JsonPatchOp[], sum: string, format = SPEC_VERSION): string => encodeShare({ v: 1, format, base: sum.slice(0, SUM), edits } satisfies Link);

// ---- a link is read ----------------------------------------------------------------------------------------------
/** What is in the code, or null when it is damaged. */
export function decodeLink(code: string): Link | JsonPatchOp[] | 'newer' | null {
	try {
		const v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))) as unknown;
		if (Array.isArray(v)) return v as JsonPatchOp[];
		if (!isObj(v) || typeof v.v !== 'number') return null;
		if (v.v > 1) return 'newer';
		return typeof v.format === 'number' && typeof v.base === 'string' && Array.isArray(v.edits) ? (v as unknown as Link) : null;
	} catch { return null; }
}

/** `patch` leads from the example of today to the model of the link. `changed`: the example is, or for an old link may be, another one than the link was made on. */
export type Read = { patch: JsonPatchOp[]; changed: '' | 'since' | 'perhaps' } | { no: 'damaged' | 'newer' | 'unclear'; why: string; /** an old link, which does not say on which version it was made */ old?: true };
export interface Today {
	/** the example as it is open */
	data: unknown;
	/** the example in an earlier format, or null when there is none */
	base: (format: number) => Promise<unknown | null>;
	history: () => Promise<History | null>;
	/** number of faults that the check of a model finds */
	faults: (data: unknown) => number;
	format?: number;
}

export async function readLink(code: string, o: Today): Promise<Read> {
	const link = decodeLink(code), to = o.format ?? SPEC_VERSION;
	if (link === null) return { no: 'damaged', why: 'the code cannot be read' };
	if (link === 'newer' || (!Array.isArray(link) && link.format > to)) return { no: 'newer', why: 'the link has a newer form' };
	const unclear = (why: string): Read => ({ no: 'unclear', why, ...(Array.isArray(link) ? { old: true } : {}) });
	const format = Array.isArray(link) ? 0 : link.format, base = format === to ? o.data : await o.base(format);
	if (base === null) return unclear(`the example is not there in format ${format}`);
	try {
		const sum = await sumOf(base);
		let edits: JsonPatchOp[], changed: '' | 'since' | 'perhaps';
		if (Array.isArray(link)) {
			const h = await o.history();
			if (!h) return unclear('no earlier version of the example is known');
			changed = h.n > 1 || h.last !== sum ? 'perhaps' : '';
			edits = changed ? byName(link, h, base, h.last === sum) : link;
		} else { changed = link.base === sum ? '' : 'since'; edits = changed ? placed(link.edits, base) : link.edits; }
		// edits of an earlier format: made there, and both sides brought up to date
		if (format !== to) {
			const made = convertData(applyPatch(base, edits).doc, to).data, was = convertData(base, to).data;
			if (!changed && !jsonEq(was, o.data)) changed = 'since';
			edits = placed(linkEdits(was, made), o.data);
		}
		const made = applyPatch(o.data, edits).doc;
		if (changed && o.faults(made) > o.faults(o.data)) return unclear('the edits do not fit the example of today');
		return { patch: edits, changed };
	} catch (e) { return unclear((e as Error).message); }
}

/** New entries whose neighbour is gone go to the end of their list. */
function placed(edits: readonly JsonPatchOp[], data: unknown): JsonPatchOp[] {
	let doc = data;
	return edits.map((e) => {
		const m = e.op === 'add' ? /^(.*)\/@[^/]*$/.exec(e.path) : null;
		let op = e;
		if (m && !Array.isArray(at(doc, m[1]!))) throw new Error(`${m[1]} is no list any more`);
		if (m) try { applyPatch(doc, [e]); } catch { op = { ...e, path: `${m[1]}/-` } as JsonPatchOp; }
		doc = applyPatch(doc, [op]).doc;
		return op;
	});
}

/** Lists in which the place is the meaning: x, y and z of a point or a direction. */
const COMPONENTS = new Set(['center', 'size', 'semiAxes', 'from', 'to', 'at', 'up', 'normal', 'direction', 'vector', 'axis', 'traction']);
const NUMBER = /^(0|[1-9]\d*)$/;

/** Where an edit with numbers belongs on one version of the example; null = it was not made on that version. */
function nameOn(form: Form, op: JsonPatchOp, lastIsToday: boolean): { path: string; types: Array<[string, string]>; list?: Entry[]; unsure?: string } | null {
	const t = op.path.split('/').slice(1).map(unesc), types: Array<[string, string]> = [];
	let lists: Lists | undefined = form.lists, path = '', key = '', list: Entry[] | undefined, unsure: string | undefined;
	for (const k of t) {
		if (list) {
			const e: Entry | undefined = NUMBER.test(k) ? list[Number(k)] : undefined;
			if (!e) return null;
			path += `/@${esc(e[0])}`; types.push([path, e[1]]); lists = e[2]; key = ''; list = undefined;
			continue;
		}
		if (NUMBER.test(k) && key && !COMPONENTS.has(key.split('/').at(-1)!) && (!lastIsToday || form.other?.includes(path))) unsure = `entry ${k} of ${path} by number`;
		path += `/${esc(k)}`; key = key ? `${key}/${k}` : k;
		list = lists?.[key];
	}
	// links replace a list as a whole only when its length changed
	if (list && (op.op === 'add' || (op.op === 'replace' && Array.isArray(op.value) && op.value.length === list.length))) return null;
	return { path, types, ...(list ? { list } : {}), ...(unsure ? { unsure } : {}) };
}

/** Edits with numbers as edits by id, when all versions that they fit say the same; throws when it cannot be known. */
function byName(ops: readonly JsonPatchOp[], h: History, today: unknown, lastIsToday: boolean): JsonPatchOp[] {
	const fits = h.forms.map((f) => ops.map((op) => nameOn(f, op, lastIsToday))).filter((r) => r.every((x) => x !== null)) as Array<Array<NonNullable<ReturnType<typeof nameOn>>>>;
	if (!fits.length) throw new Error('no version of the example has the entries of the link');
	const one = fits[0]!, unsure = fits.flat().find((x) => x.unsure);
	if (unsure) throw new Error(unsure.unsure);
	if (fits.some((r) => !jsonEq(r.map((x) => [x.path, x.types]), one.map((x) => [x.path, x.types])))) throw new Error('the numbers of the link stand for other entries in other versions of the example');
	let doc = today;
	const out: JsonPatchOp[] = [], entered = new Set<string>();
	ops.forEach((op, i) => {
		const { path, types } = one[i]!, mine: JsonPatchOp[] = [];
		for (const [at, type] of types) if (!entered.has(at)) entered.add(at), mine.push(type ? { op: 'test', path: `${at}/type`, value: type } : { op: 'absent', path: `${at}/type` });
		let whole = true;
		const lists = fits.map((r) => r[i]!.list), value = (op as { value?: unknown }).value, now = at(doc, path);
		if (lists.some(Boolean) && !Array.isArray(now)) throw new Error(`${path} is no list any more`);
		// a list that got longer or shorter: only what came and went, when the rest is as it is today
		const ids = lists[0]?.map((e) => e[0]), sure = ids && lists.every((l) => jsonEq(l?.map((e) => e[0]), ids));
		if (op.op === 'replace' && sure && hasIds(now) && Array.isArray(value) && value.every((x) => isObj(x) && typeof x.id === 'string')) {
			const v = value as Array<O & { id: string }>, kept = v.filter((x) => ids.includes(x.id)), cur = new Map(now.map((x) => [x.id, x]));
			if (kept.every((x) => jsonEq(cur.get(x.id), x))) {
				const gone = new Set(ids.filter((id) => !v.some((x) => x.id === id)));
				let next: unknown[] = now.filter((x) => !gone.has(x.id));
				v.forEach((x, k) => { if (ids.includes(x.id)) return; const p = k ? next.findIndex((y) => (y as O).id === v[k - 1]!.id) : -1; next = k && p < 0 ? [...next, x] : [...next.slice(0, p + 1), x, ...next.slice(p + 1)]; });
				mine.push({ op: 'replace', path, value: next });
				whole = false;
			}
		}
		if (whole) mine.push({ ...op, path } as JsonPatchOp);
		doc = applyPatch(doc, mine).doc;
		out.push(...mine);
	});
	return out;
}
function at(data: unknown, pointer: string): unknown {
	return pointer.split('/').slice(1).map(unesc).reduce<unknown>((o, k) => (Array.isArray(o) ? (k.startsWith('@') ? o.find((x) => isObj(x) && x.id === k.slice(1)) : o[Number(k)]) : isObj(o) ? o[k] : undefined), data);
}

// ---- what the page says --------------------------------------------------------------------------------------------
export type LinkSays = { key: string; text: string; bad?: boolean } | null;
/** `from`: an address, or the changes this tab kept over a reload, which are kept as the code of a link. */
export function linkSays(r: Read, from: 'link' | 'tab'): LinkSays {
	const tab = from === 'tab';
	if (!('no' in r)) {
		if (!r.changed) return null;
		const where = `${tab ? 'Your changes' : 'The changes of the link'} are in place, on the example as it is today.`;
		if (tab) return { key: 'changed', text: `This example is another one than before the reload. ${where}` };
		return { key: 'changed', text: `${r.changed === 'since' ? 'This example has changed since the link was made.' : 'This is an older link, and this example has changed over time.'} ${where}` };
	}
	const today = `This is the example without ${tab ? 'them' : 'its changes'}.`;
	if (r.no === 'damaged') return { key: 'damaged', bad: true, text: tab ? `Your changes from before the reload cannot be read. ${today}` : `The link is not complete. ${today}` };
	if (r.no === 'newer') return { key: 'newer', bad: true, text: `${tab ? 'Your changes were made' : 'The link was made'} with a newer version of the site; reload the page to get it. ${today}` };
	return { key: 'unclear', bad: true, text: tab ? `This example has changed, and it is not certain where your changes from before the reload belong. ${today}` : `${r.old ? 'This is an older link, and this example has changed over time: it' : 'This example has changed since the link was made, and it'} is not certain where the changes of the link belong. ${today} Ask for a new link.` };
}

// ---- the make-up of a version (scripts/link-history.ts) ------------------------------------------------------------
/** Lists of entries with an id, and the other lists by their path with entry names. */
export function formOf(data: unknown): { lists: Lists; plain: Map<string, string> } {
	const plain = new Map<string, string>();
	const walk = (v: unknown, path: string, key: string, out: Lists): void => {
		if (hasIds(v)) out[key] = v.map((x): Entry => { const inner: Lists = {}; for (const [k, y] of Object.entries(x)) walk(y, `${path}/@${esc(x.id)}/${esc(k)}`, k, inner); return Object.keys(inner).length ? [x.id, str(x.type), inner] : [x.id, str(x.type)]; });
		else if (Array.isArray(v)) plain.set(path, JSON.stringify(v));
		else if (isObj(v)) for (const [k, y] of Object.entries(v)) walk(y, `${path}/${esc(k)}`, key ? `${key}/${k}` : k, out);
	};
	const lists: Lists = {};
	walk(data, '', '', lists);
	return { lists, plain };
}
