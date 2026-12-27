// SPDX-License-Identifier: GPL-3.0-or-later
// How the source of each simulation value was read decides its label; a value without a record is never called measured.
// The value itself says it (`reading` in materials/<id>.yaml), else the kind of its source in
// materials/observations/library-sources.yaml.
import { statusOf } from './build.ts';
import type { Status } from './types.ts';

export interface Records {
	/** by `<material>|<property>|<alternative or ''>` */
	entries: ReadonlyMap<string, { status: Status; note: string }>;
	/** by `<material>/<source key>` */
	sources: ReadonlyMap<string, { kind: string; licence: string }>;
}
export const NO_RECORDS: Records = { entries: new Map(), sources: new Map() };
const STATUSES: readonly string[] = ['measured', 'calculated', 'quoted'];
const ORIGINAL = new Set(['original', 'report']);

export function parseRecords(data: unknown): Records {
	const d = (data ?? {}) as { schema?: string; entries?: Array<Record<string, unknown>>; sources?: Array<Record<string, unknown>> };
	if (d.schema !== 'amp-library-sources/0') throw new Error(`library-sources.yaml: schema ${String(d.schema)}`);
	const entries = new Map<string, { status: Status; note: string }>(), sources = new Map<string, { kind: string; licence: string }>();
	for (const e of d.entries ?? []) {
		const key = `${String(e.material)}|${String(e.property)}|${String(e.alternative ?? '')}`;
		if (!STATUSES.includes(String(e.status)) || entries.has(key)) throw new Error(`library-sources.yaml: ${key}: ${entries.has(key) ? 'listed twice' : `status ${String(e.status)}`}`);
		entries.set(key, { status: e.status as Status, note: String(e.note ?? '').replace(/\.$/, '') });
	}
	for (const s of d.sources ?? []) for (const u of (s.used_in as string[] | undefined) ?? []) sources.set(u, { kind: String(s.kind ?? ''), licence: String(s.licence ?? '') });
	return { entries, sources };
}

/** Label of a simulation value, with the remark of its record; `unrecorded` when neither the value nor its source is listed. */
export function labelOfValue(r: Records, material: string, property: string, alternative: string, basis: string, keys: readonly string[], reading?: { status: Status; note: string }): { status: Status; note: string; unrecorded?: true } {
	if (reading) return { status: reading.status, note: reading.note.replace(/\.$/, '') };
	const e = r.entries.get(`${material}|${property}|${alternative}`);
	if (e) return e;
	const kinds = keys.map((k) => r.sources.get(`${material}/${k}`)?.kind);
	if (!kinds.length || kinds.some((k) => !k)) return { status: 'quoted', note: '', unrecorded: true };
	return { status: statusOf(basis, kinds.every((k) => ORIGINAL.has(k!)) ? 'primary_read' : 'secondary'), note: '' };
}
