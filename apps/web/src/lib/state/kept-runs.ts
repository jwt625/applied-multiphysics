// SPDX-License-Identifier: GPL-3.0-or-later
// Results of the studies of the open model that are not shown now, side by side with the shown ones (the session puts
// them here when another study is computed or shown). Fields and meshes have a limit in memory that follows the device:
// those of the study not used for longest go first; its single numbers and the tables that were read stay.
import type { Mesh, Solution } from '@amp/spec/types';
import type { ParamMap, ResultTable } from '../results/api.ts';
import { memoryLimit } from './memory-limit.ts';
import { tableSource } from './read-from.ts';

const GB = 2 ** 30;
type Device = { deviceMemory?: number; maxTouchPoints?: number } | undefined;
/** Memory for fields and meshes of the studies that are not shown, bytes: a sixteenth of the memory the browser names, at
 *  most 512 MB. Where it names none (Firefox, Safari): 256 MB, on a touch device 128 MB, since a page on a phone is ended
 *  by the system at about 1.5 GB, solver included. Never more than a quarter of the limit of the page (memory-limit.ts), into
 *  which it counts: a run has less room beside it. The shown study comes on top. These shares are choices, not measured. */
export const keptLimit = (d: Device = globalThis.navigator as Device, page = memoryLimit()): number =>
	Math.min(page / 4, typeof d?.deviceMemory === 'number' && d.deviceMemory > 0 ? (Math.min(d.deviceMemory, 8) * GB) / 16 : (d?.maxTouchPoints ?? 0) > 1 ? GB / 8 : GB / 4);

/** Bytes of all number arrays in `x`; an array that stands in several places counts once (`seen`). */
export function arrayBytes(x: unknown, seen: Set<unknown> = new Set()): number {
	if (!x || typeof x !== 'object' || seen.has(x)) return 0;
	seen.add(x);
	if (ArrayBuffer.isView(x)) { if (seen.has(x.buffer)) return 0; seen.add(x.buffer); return x.buffer.byteLength; }
	if (Array.isArray(x) && typeof x[0] !== 'object') return 8 * x.length;
	let n = 0;
	for (const v of x instanceof Map ? x.values() : Object.values(x)) n += arrayBytes(v, seen);
	return n;
}

/** What is kept of a study: `bytes` of its fields and meshes, 0 when they were let go; `used`: larger = used later. */
export interface Kept { study: string; bytes: number; used: number }
/** Studies whose fields go so that the rest fits into `limit`, in this order: the one not used for longest first. */
export function toLetGo(kept: Iterable<Kept>, limit: number): string[] {
	const list = [...kept].filter((k) => k.bytes > 0).sort((a, b) => a.used - b.used), out: string[] = [];
	let sum = list.reduce((n, k) => n + k.bytes, 0);
	for (const k of list) { if (sum <= limit) break; out.push(k.study); sum -= k.bytes; }
	return out;
}

/** The words where a field is asked for that was let go. */
export const LET_GO = 'its fields were dropped to save memory, its numbers and tables stay';

const gone = new WeakSet<Solution>();
/** The solution is there with its single numbers only. */
export const isLetGo = (s: Solution | null | undefined): boolean => !!s && gone.has(s);
/** number arrays up to this size are no fields: steps, far fields, spectra */
const SMALL = 2 ** 18;
const slim = (x: unknown): unknown => {
	if (!x || typeof x !== 'object' || ArrayBuffer.isView(x)) return x;
	const big = (v: unknown) => ArrayBuffer.isView(v) && v.byteLength > SMALL;
	if (Array.isArray(x)) return typeof x[0] === 'object' ? x.map((v) => (big(v) ? null : slim(v))) : x;
	return Object.fromEntries(Object.entries(x).filter(([, v]) => !big(v)).map(([k, v]) => [k, slim(v)]));
};
/** A solution and its mesh without fields and nodes: the single numbers, the steps and the record of the run stay. */
export function withoutFields(solution: Solution, mesh: Mesh): { solution: Solution; mesh: Mesh } {
	const { fields: _, run, ...rest } = solution;
	const s = { ...(slim(rest) as Omit<Solution, 'fields' | 'run'>), fields: [], run } as Solution;
	gone.add(s);
	return { solution: s, mesh: emptyMesh(mesh) };
}

/** The tables read before the fields went, by the name they were asked for, with what they were read from. */
export type TablesRead = ReadonlyMap<string, { from: string; table: ResultTable }>;
/** Those of them that the model still asks for as they were read. */
export interface KeptTables { get(id: string): ResultTable | null }
export const keptTables = (had: TablesRead, spec: unknown, params: ParamMap | undefined): KeptTables => ({ get: (id) => { const t = had.get(id); return t && t.from === tableSource(spec, id, params) ? t.table : null; } });

/** What the single numbers of a run are read from when its fields are not needed: its numbers, its steps and an empty mesh. */
export function numbersOnly(s: Solution, mesh: Mesh): { solution: Solution; mesh: Mesh } {
	return { solution: { meshHash: s.meshHash, fields: [], scalars: s.scalars, ...(s.steps ? { steps: s.steps } : {}), run: s.run, stats: s.stats } as unknown as Solution, mesh: emptyMesh(mesh) };
}
function emptyMesh(mesh: Mesh): Mesh {
	const none = new Float64Array(0), ids = new Int32Array(0);
	return { ...mesh, nodes: none, cells: { ...mesh.cells, conn: ids, domain: ids }, facets: { ...mesh.facets, conn: ids, boundary: ids } } as Mesh;
}

/** Studies whose own definition an edit of the studies changed, and those that name such a study (a sweep over it). */
export function touchedStudies(before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>): Set<string> {
	const out = new Set([...before.keys(), ...after.keys()].filter((id) => before.get(id) !== after.get(id)));
	for (let n = -1; n !== out.size;) {
		n = out.size;
		for (const [id, text] of after) if (!out.has(id) && [...out].some((x) => text.includes(JSON.stringify(x)))) out.add(id);
	}
	return out;
}
/** Every study of the model as text, by name. */
export function studyTexts(data: unknown): Map<string, string> {
	const st = (data as { studies?: unknown } | null)?.studies;
	return new Map((Array.isArray(st) ? st : []).filter((x) => typeof x?.id === 'string').map((x) => [x.id as string, JSON.stringify(x)]));
}
