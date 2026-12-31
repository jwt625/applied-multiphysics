// SPDX-License-Identifier: GPL-3.0-or-later
// Which choices of a list cannot work in this model (DevLog-089 s.9): each is tried on a copy, and what the check of the
// model and the readiness of the engine then say on top of what they say already is the reason. A choice that only asks
// for more fields is fine.
import { applyPatch, runnable, validateSpec, type Registry, type Spec } from '@amp/spec';
import { keysAt } from './edit-base.ts';
import { isUnfinished, plainWhy } from './open-items.ts';

type Ready = (spec: Spec, study?: string) => { reasons: string[] };

function said(data: unknown, reg: Registry, study: string | null, ready?: Ready): Set<string> {
	const out = new Set(validateSpec(data, reg).issues.filter((i) => i.severity !== 'notice' && !isUnfinished(i, data)).map((i) => plainWhy(i.message)));
	if (ready) try { const r = runnable(data, reg, study === null ? {} : { study }).data; if (r) for (const x of ready(r as unknown as Spec, study ?? undefined).reasons) out.add(x); } catch { /* values are missing */ }
	return out;
}

/** option -> why it cannot be chosen; the present one is never refused */
export function optionProblems(data: unknown, reg: Registry, pointer: string, now: unknown, options: readonly string[], study: string | null, ready?: Ready): Map<string, string> {
	const out = new Map<string, string>(), before = said(data, reg, study, ready), op = keysAt(data, pointer) ? 'replace' : 'add';
	for (const o of options) {
		if (o === now) continue;
		let next: unknown;
		try { next = applyPatch(data, [{ op, path: pointer, value: o }]).doc; } catch { continue; }
		const why = [...said(next, reg, study, ready)].find((x) => !before.has(x));
		if (why) out.set(o, why);
	}
	return out;
}
