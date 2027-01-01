// SPDX-License-Identifier: GPL-3.0-or-later
// Which choices of a list cannot work in this model (DevLog-089 s.9): each is tried on a copy, and what the check of the
// model and the readiness of the engine then say on top of what they say already is the reason. A choice that only asks
// for more fields, or for the same choice in entries of its kind beside it, is fine.
import { applyPatch, runnable, validateSpec, type Registry, type Spec } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { walkerOf } from '../schema/walker.ts';
import { getKeys, isObj, keysAt } from './edit-base.ts';
import { isUnfinished, plainWhy } from './open-items.ts';

type Ready = (spec: Spec, study?: string) => { reasons: string[] };

function said(data: unknown, reg: Registry, study: string | null, ready?: Ready): Set<string> {
	const out = new Set(validateSpec(data, reg).issues.filter((i) => i.severity !== 'notice' && !isUnfinished(i, data)).map((i) => plainWhy(i.message)));
	if (ready) try { const r = runnable(data, reg, study === null ? {} : { study }).data; if (r) for (const x of ready(r as unknown as Spec, study ?? undefined).reasons) out.add(x); } catch { /* values are missing */ }
	return out;
}

/** the reason names a setting that the entry could have and has not: something to fill in next */
function asks(why: string, data: unknown, reg: Registry, pointer: string): boolean {
	if (!/\b(needs?|give|missing|required)\b/.test(why)) return false;
	const at = pointer.slice(0, pointer.lastIndexOf('/')), k = keysAt(data, at), own = k ? getKeys(data, k) : null;
	return walkerOf(reg).fields(data, at, isObj(own) ? own : {}).some((f) => f.value === undefined && new RegExp(`\\b${f.key}\\b`).test(why));
}
/** the same setting in the other conditions of this type */
function beside(data: unknown, pointer: string, value: unknown): JsonPatchOp[] {
	const m = /^(\/physics\/\d+\/bcs)\/(\d+)\/settings\/(\w+)$/.exec(pointer), k = m ? keysAt(data, m[1]!) : null, L = k ? getKeys(data, k) : null;
	if (!m || !Array.isArray(L)) return [];
	const own = L[Number(m[2])] as { type?: unknown };
	return L.flatMap((x, i) => (i !== Number(m[2]) && isObj(x) && x.type === own?.type ? [isObj(x.settings) ? { op: 'add' as const, path: `${m[1]}/${i}/settings/${m[3]}`, value } : { op: 'add' as const, path: `${m[1]}/${i}/settings`, value: { [m[3]!]: value } }] : []));
}

/** option -> why it cannot be chosen; the present one is never refused */
export function optionProblems(data: unknown, reg: Registry, pointer: string, now: unknown, options: readonly string[], study: string | null, ready?: Ready, numbers = false): Map<string, string> {
	const out = new Map<string, string>(), before = said(data, reg, study, ready), op = keysAt(data, pointer) ? 'replace' : 'add';
	for (const o of options) {
		if (o === String(now)) continue;
		const v = numbers ? Number(o) : o;
		let next: unknown;
		try { next = applyPatch(data, [{ op, path: pointer, value: v }]).doc; } catch { continue; }
		const more = (d: unknown) => [...said(d, reg, study, ready)].filter((x) => !before.has(x) && !asks(x, d, reg, pointer));
		let why: string | undefined = more(next)[0];
		const also = why ? beside(data, pointer, v) : [];
		if (also.length) try { if (!more(applyPatch(next, also).doc).length) why = undefined; } catch { /* the reason stays */ }
		if (why) out.set(o, why);
	}
	return out;
}
