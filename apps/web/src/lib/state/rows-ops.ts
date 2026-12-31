// SPDX-License-Identifier: GPL-3.0-or-later
// The rows of a list as one operation of the model (DevLog-098): points of an outline, layers of an extrusion, points of
// a band path. Edges and corners of an outline are named by their number (`shape.e5`, `shape.v5`), a layer by its name or,
// without one, by its number (`L2`). When a row is put in, taken out or moved, the names that other entries hold follow
// in the same operation, so a condition stays on the edge it was put on.
//   edge: a new point on it splits it, both parts are held; without its first or last point it is the edge that takes its
//   place; without both it is gone: its name is taken out where it was held, for the number belongs to another edge now.
import type { JsonPatchOp } from '@amp/spec/types';
import { diffPatch, jsonEq } from './diff.ts';
import { PATH_SECTIONS, TEXT_KEYS, arraysOf, clone, getKeys, insideCopy, isObj, keysAt, ptrOf, selPieces, selText, str, type EditResult, type O, type TreeOp } from './edit-base.ts';

type RowsOp = Extract<TreeOp, { op: 'rows' }>;
/** place of each old row in the new list; null = gone */
type Places = Array<number | null>;

/** For new rows that do not say where they come from: the longest run of equal rows in order, then rows between two of them one for one when as many went as came. */
export function sources(was: readonly unknown[], now: readonly unknown[]): Array<number | null> {
	const n = was.length, m = now.length, out: Array<number | null> = Array(m).fill(null);
	if (n * m > 4e6) return out.map((_, i) => (n === m ? i : null));
	const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
	for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i]![j] = jsonEq(was[i], now[j]) ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
	for (let i = 0, j = 0; i < n && j < m;) if (jsonEq(was[i], now[j])) out[j++] = i++; else if (L[i + 1]![j]! >= L[i]![j + 1]!) i++; else j++;
	for (let j = 0, i = 0; j <= m;) {
		let k = j;
		while (k < m && out[k] === null) k++;
		const to = k < m ? out[k]! : n;
		if (k - j === to - i) for (let q = 0; q < k - j; q++) out[j + q] = i + q;
		i = to + 1; j = k + 1;
	}
	return out;
}

/** new numbers of an old edge (from point i to the next one); [] = gone */
export function edgePlaces(from: ReadonlyArray<number | null>, at: Places, i: number, closed: boolean): number[] {
	const n = at.length, m = from.length, last = closed ? m : m - 1, a = at[i]!, b = at[(i + 1) % n]!;
	const ok = (j: number) => (closed ? ((j % m) + m) % m : j);
	if (a === null && b === null) return [];
	if (a !== null && b !== null) {
		// the points between its ends in the new order, when all of them are new
		const on: number[] = [];
		for (let j = a; on.length < m; j = ok(j + 1)) { if (j >= last && !closed) return a < last ? [a] : []; on.push(j); const next = ok(j + 1); if (next === b) return on; if (next >= m || from[next] !== null) break; }
		return a < last ? [a] : [];
	}
	if (a !== null) return a < last ? [a] : [];
	const j = ok(b! - 1);
	return j >= 0 && j < last ? [j] : [];
}

/** `rewrite` on every name of a selection: what it stands for now, [] = nothing (it leaves its list), null = not concerned. Texts, sources and assumptions are left alone. */
function mapNames(doc: O, rewrite: (name: string, at: string) => string[] | null): void {
	const walk = (v: unknown, key: string, at: string): unknown => {
		if (TEXT_KEYS.has(key)) return v;
		if (typeof v === 'string') { const r = rewrite(v, at); return r?.length === 1 ? r[0] : v; }
		if (Array.isArray(v)) {
			if (!v.some((x) => typeof x === 'string')) { v.forEach((x, i) => { v[i] = walk(x, key, `${at}/${i}`); }); return v; }
			const out: unknown[] = [];
			for (const x of v) { const r = typeof x === 'string' ? rewrite(x, at) : null; for (const y of r ?? [typeof x === 'string' ? x : walk(x, key, at)]) if (typeof y !== 'string' || !out.includes(y) || !r) out.push(y); }
			return out;
		}
		if (isObj(v)) for (const k of Object.keys(v)) if (k !== 'id') v[k] = walk(v[k], k, `${at}/${k}`);
		return v;
	};
	for (const k of Object.keys(doc)) if (!PATH_SECTIONS.has(k) && k !== 'id' && k !== 'params') doc[k] = walk(doc[k], k, `/${k}`);
}

export function rowsPatch(data: unknown, op: RowsOp): EditResult {
	const keys = keysAt(data, op.pointer), up = keysAt(data, op.pointer.slice(0, op.pointer.lastIndexOf('/'))), owner = up ? getKeys(data, up) : null;
	if (!Array.isArray(op.rows)) return { ok: false, reason: 'the rows must be a list' };
	// a list that is not there yet: its group can be missing too
	const at = /^\/geometry\/features\/([^/]+)\/settings\/(points|layers)$/.exec(op.pointer), entry = keysAt(data, op.pointer.split('/').slice(0, 4).join('/'));
	if (!keys && !(isObj(owner) || (at && entry))) return { ok: false, reason: `no entry of the model at ${op.pointer}` };
	const list = keys ? getKeys(data, keys) : [];
	if (!Array.isArray(list)) return { ok: false, reason: `there is no list at ${op.pointer}` };
	const was = list as unknown[], now = op.rows as unknown[], node = entry ? getKeys(data, entry) : null;
	let id = '';
	for (let q = keys ?? up ?? entry ?? [], n = q.length; n > 0 && !id; n--) { const x = getKeys(data, q.slice(0, n)); if (isObj(x)) id = str(x.id); }
	id ||= op.pointer;
	if (keys && jsonEq(was, now)) return { ok: false, reason: `${id} has these rows already` };
	const from = op.from?.length === now.length ? op.from.map((x) => (typeof x === 'number' && x >= 0 && x < was.length ? x : null)) : sources(was, now);
	const place: Places = was.map((_, i) => { const j = from.indexOf(i); return j < 0 ? null : j; });
	const doc = clone(data) as O, gone = new Set<string>();
	const A = arraysOf(data);
	const outline = at && isObj(node) && (node.type === 'polygon' || node.type === 'polyline') && at[2] === 'points', stack = at && isObj(node) && node.type === 'extrude' && at[2] === 'layers';
	if (outline && was.length) {
		const own = str((node as O).id), closed = (node as O).type === 'polygon', re = /^([ev])(\d+)$/;
		mapNames(doc, (s) => {
			const sel = selPieces(s);
			// a wall of a layer is named without the kind in the list of leaning walls
			const bare = sel ? null : new RegExp(`^${own}\\.([ev]\\d+)$`).exec(s);
			// the same edge of the copies of an array: `teeth.3.e5`
			const copy = sel?.pieces.length === 1 ? insideCopy(A, sel.pieces[0]!, sel.subs[0]!) : null, head = sel ? `${sel.kind}:${sel.pieces[0]}${copy?.before ?? ''}` : own, rest = sel ? sel.rest.slice(copy?.before.length ?? 0) : bare ? `.${bare[1]}` : '';
			if (copy?.shape !== own && !bare) return null;
			const seg = rest.split('.'), m = re.exec((seg[1] ?? '').replace(/#.*$/, ''));
			if (!m) return null;
			const i = Number(m[2]);
			if (i >= was.length) return null;
			const to = m[1] === 'v' ? (place[i] === null ? [] : [place[i]!]) : edgePlaces(from, place, i, closed);
			if (!to.length) { gone.add(s); return []; }
			// pieces of a cut edge are counted per edge: the number stays with an edge that is still one
			const piece = /#.*$/.exec(seg[1]!)?.[0] ?? '';
			return to.map((j) => `${head}.${m[1]}${j}${piece}${seg.length > 2 ? `.${seg.slice(2).join('.')}` : ''}`);
		});
	}
	if (stack && was.length) {
		const name = (l: unknown, k: number) => (isObj(l) && str(l.id)) || `L${k}`, to = new Map<string, string | null>();
		was.forEach((l, k) => { const j = place[k]!, a = name(l, k), b = j === null ? null : name(now[j], j); if (a !== b) to.set(a, b); });
		if (to.size) mapNames(doc, (s, where) => {
			// a level of the layer map: '<layer>.top'
			const level = /\/settings\/map\/\d+\/at$/.test(where) ? /^(.+)\.(top|bottom)$/.exec(s) : null;
			if (level && to.has(level[1]!)) { const b = to.get(level[1]!); if (b == null) { gone.add(s); return null; } return [`${b}.${level[2]}`]; }
			const sel = selPieces(s);
			if (!sel) return null;
			const [body, piece = ''] = [sel.rest.replace(/#.*$/, ''), /#.*$/.exec(sel.rest)?.[0] ?? ''], seg = body.split('.').slice(1);
			const cap = /^(top|bottom)$/.test(seg.at(-1) ?? '') ? seg.pop()! : '';
			// body.layer, wall.side.layer, face body.layer.top; `rect.left` alone is the wall in every layer
			if (!seg.length || (seg.length === 1 && !cap && sel.kind !== 'dom')) return null;
			const a = seg.at(-1)!;
			if (!to.has(a)) return null;
			const b = to.get(a);
			if (b == null) { gone.add(s); return []; }
			return [selText(sel, `.${[...seg.slice(0, -1), b, ...(cap ? [cap] : [])].join('.')}${piece}`)];
		});
	}
	// the list itself: one replacement; the names that follow are small ones beside it
	const named = clone(doc);
	const patch: JsonPatchOp[] = [];
	if (keys) patch.push({ op: 'replace', path: ptrOf(keys), value: now });
	else if (isObj(owner)) patch.push({ op: 'add', path: `${ptrOf(up!)}/${op.pointer.slice(op.pointer.lastIndexOf('/') + 1)}`, value: now });
	else patch.push({ op: 'add', path: `${ptrOf(entry!)}/settings`, value: { [at![2]!]: now } });
	const others = diffPatch(data, named).filter((p) => !(keys && p.path.startsWith(`${ptrOf(keys)}/`)));
	patch.push(...others);
	const node0 = entry && isObj(node) ? ptrOf(entry) : op.pointer.slice(0, op.pointer.lastIndexOf('/'));
	const note = [others.length ? `${others.length} selection${others.length > 1 ? 's follow' : ' follows'}` : '', gone.size ? `no longer there: ${[...gone].slice(0, 4).join(', ')}` : ''].filter(Boolean).join('; ');
	return { ok: true, patch, id, pointer: node0, ...(note ? { note } : {}) };
}

/** The rows after `fill` cells were pasted from row r, column c on; what is missing below is added. */
export function pasted<T>(rows: readonly T[], cells: readonly string[][], r: number, c: number, columns: number, put: (row: T | undefined, column: number, text: string) => T): T[] {
	const out = [...rows];
	cells.forEach((line, i) => { let row: T | undefined = out[r + i]; line.forEach((t, j) => { if (c + j < columns) row = put(row, c + j, t); }); if (row !== undefined) out[r + i] = row; });
	return out;
}

/** a column of a table as a paste sees it: its name, and whether its cells are numbers or words */
export interface PasteColumn { head: string; number: boolean }
/** `left`: what of the text is not in the cells, to be told */
export interface Pasted { cells: string[][]; left: string[] }
/** Text of the clipboard as cells: tabs, semicolons or commas between them. null = one cell. The first line is a head only
 *  when it names the columns of this table, or stands as words over columns of numbers; it is left out then, and a unit in
 *  it holds for its column. Over words, in doubt it is a row like the others. */
export function cellsOf(text: string, into: readonly PasteColumn[], names: ReadonlySet<string> = new Set()): Pasted | null {
	const columns = into.length, left: string[] = [];
	const fit = (cells: string[][]): Pasted => { const n = Math.max(...cells.map((l) => l.length)) - columns; if (n > 0) left.push(`${n} column${n > 1 ? 's' : ''} too many, left out`); return { cells, left }; };
	const t = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
	if (/^\s*\[\s*\[/.test(t)) {
		// a list as the model file has it
		try { const v = JSON.parse(t) as unknown; if (Array.isArray(v) && v.every(Array.isArray)) return fit(v.map((l) => (l as unknown[]).map(String))); } catch { /* no quotes: cut up below */ }
		const lines = [...t.matchAll(/\[([^[\]]*(?:\[[^\]]*\][^[\]]*)*)\]/g)].map((m) => split(m[1]!.replace(/^\s*\[/, ''), ',').map((x) => x.trim().replace(/^(["'])(.*)\1$/, '$2')));
		if (lines.length) return fit(lines);
	}
	const lines = t.split('\n').filter((l) => l.trim() !== ''), empty = t.split('\n').length - lines.length;
	if (empty) left.push(`${empty} empty line${empty > 1 ? 's' : ''} left out`);
	const by = t.includes('\t') ? '\t' : columns > 1 && lines.every((l) => split(l, ';').length > 1) ? ';' : columns > 1 && lines.every((l) => split(l, ',').length > 1) ? ',' : '';
	if (lines.length < 2 && !by) return null;
	let out = lines.map((l) => (by ? (by === '\t' ? l.split('\t') : split(l, by)) : columns > 1 && /^\s*[-+\d.eE]+(\s+[-+\d.eE]+)+\s*$/.test(l) ? l.trim().split(/\s+/) : [l]).map((x) => x.trim()));
	const head = out[0]!.map((x) => /^([A-Za-z_]\w*)?\s*(?:[[(]\s*([^\])]+)\s*[\])])?$/.exec(x));
	// words that are no parameter; a formula or a number below them is a value
	const word = (x: string | undefined) => { const m = /^([A-Za-z_]\w*)\s*(?:[[(]\s*[^\])]+\s*[\])])?$/.exec(x ?? ''); return !!m && !names.has(m[1]!); };
	const at = head.slice(0, columns).map((m, i) => ({ c: into[i]!, named: !!m?.[1] && m[1].toLowerCase() === into[i]!.head.toLowerCase(), word: word(out[0]![i]) && out.slice(1).every((l) => !word(l[i])) }));
	const nums = at.filter((x) => x.c.number), said = at.filter((x) => !x.c.number);
	if (out.length > 1 && !head.some((m) => names.has(m?.[1] ?? '')) && nums.every((x) => x.named || x.word) && (said.every((x) => x.named) || (nums.length > 0 && nums.every((x) => x.named)))) {
		const unit = head.map((m) => m?.[2] ?? '');
		left.unshift(`the first line is taken as names of the columns: ${out[0]!.join(', ').slice(0, 60)}`);
		out = out.slice(1).map((l) => l.map((x, i) => (unit[i] && /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(x) ? `${x} ${unit[i]}` : x)));
	}
	return fit(out);
}
/** pieces between separators that stand outside brackets */
function split(s: string, by: string): string[] {
	const out: string[] = [];
	let d = 0, from = 0;
	for (let i = 0; i < s.length; i++) { if ('([{'.includes(s[i]!)) d++; else if (')]}'.includes(s[i]!)) d--; else if (s[i] === by && d === 0) { out.push(s.slice(from, i)); from = i + 1; } }
	return [...out, s.slice(from)];
}
