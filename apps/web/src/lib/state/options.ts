// SPDX-License-Identifier: GPL-3.0-or-later
// Which choices of a list cannot work in this model (DevLog-089 s.9): each is tried on a copy, and what the check of the
// model and the readiness of the engine then say on top of what they say already is the reason. A choice that only asks
// for more fields, or for the same choice in entries of its kind beside it, is fine.
import { applyPatch, runnable, validateSpec, type Registry, type Spec } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { walkerOf } from '../schema/walker.ts';
import { getKeys, isObj, keysAt } from './edit-base.ts';
import { entryPtr, isUnfinished, leadOf, plainReason, plainWhy } from './open-items.ts';

type Ready = (spec: Spec, study?: string) => { reasons: string[] };

/** what the checks say of a model: each text with the place it leads to */
interface Said { /** the values have the right form, so that the entries are compared with each other */ formed: boolean; /** the engine could be asked */ asked: boolean; why: Map<string, string> }
function said(data: unknown, reg: Registry, study: string | null, ready?: Ready): Said {
	const v = validateSpec(data, reg), why = new Map(v.issues.filter((i) => i.severity !== 'notice' && !isUnfinished(i, data)).map((i) => [plainWhy(i.message), i.pointer]));
	let asked = false;
	if (ready) try { const r = runnable(data, reg, study === null ? {} : { study }).data; if (r) for (const x of ready(r as unknown as Spec, study ?? undefined).reasons) { asked = true; why.set(x, leadOf(x, data, study).pointer); } asked ||= !!r; } catch { /* values are missing */ }
	return { formed: !!v.spec, asked, why };
}

/** the reason names a setting that the entry could have and has not: something to fill in next */
function asks(why: string, data: unknown, reg: Registry, pointer: string): boolean {
	if (!/\b(needs?|give|missing|required|belong together)\b/.test(why)) return false;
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

/** option -> why it cannot be chosen; the present one is never refused. The last value a model waits for lets checks run
 *  that were silent before, and what they say is mostly about other entries ("no study yet"). It counts only when it
 *  depends on the choice, or, with one choice to compare, when it is about this very entry. */
export function optionProblems(data: unknown, reg: Registry, pointer: string, now: unknown, options: readonly string[], study: string | null, ready?: Ready, numbers = false): Map<string, string> {
	const out = new Map<string, string>(), before = said(data, reg, study, ready), op = keysAt(data, pointer) ? 'replace' : 'add', own = entryPtr(pointer);
	const fresh = (d: unknown) => { const s = said(d, reg, study, ready); return { opened: (!before.formed && s.formed) || (!before.asked && s.asked), why: new Map([...s.why].filter(([x]) => !before.why.has(x) && !asks(x, d, reg, pointer))) }; };
	const tried = options.filter((o) => o !== String(now)).flatMap((o) => {
		const v = numbers ? Number(o) : o;
		try { const next = applyPatch(data, [{ op, path: pointer, value: v }]).doc; return [{ o, v, next, ...fresh(next) }]; } catch { return []; }
	});
	const open = tried.filter((t) => t.opened);
	const mine = (opened: boolean, x: string, at: string) => !opened || (open.length > 1 ? !open.every((t) => t.why.has(x)) : at === own || at.startsWith(`${own}/`));
	const first = (t: { opened: boolean; why: Map<string, string> }) => [...t.why].find(([x, at]) => mine(t.opened, x, at))?.[0];
	for (const t of tried) {
		let why = first(t);
		const also = why ? beside(data, pointer, t.v) : [];
		if (also.length) try { if (!first(fresh(applyPatch(t.next, also).doc))) why = undefined; } catch { /* the reason stays */ }
		if (why) out.set(t.o, plainReason(why));
	}
	return out;
}
