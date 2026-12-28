// SPDX-License-Identifier: GPL-3.0-or-later
// The values of a material as the form edits them (workbench/MaterialForm.svelte): the library material, own values, and
// where each own value comes from. A value and its origin are two entries of the model file: materials[i].override.<p> and
// provenance.values["materials.<id>.override.<p>"]. Each builder gives one patch; nothing is filled in for the visitor.
import type { JsonPatchOp } from '@amp/spec/types';
import { diffPatch } from './diff.ts';
import { clone, editTarget, isObj, str, type O } from './edit-base.ts';

/** Where a value can come from: the words of the form, what each means, and whether it needs a source. The keys are those of the model file. */
export const ORIGINS: ReadonlyArray<{ id: string; label: string; tip: string; source: boolean }> = [
	{ id: 'measured', label: 'Measured', tip: 'a measured value, or an evaluated collection of measurements', source: true },
	{ id: 'handbook', label: 'Handbook', tip: 'from a reference handbook', source: true },
	{ id: 'datasheet', label: 'Datasheet', tip: "from the manufacturer's datasheet", source: true },
	{ id: 'paper', label: 'Paper', tip: 'reported in a paper', source: true },
	{ id: 'paper_model_input', label: 'Model input of a paper', tip: 'a paper used it in its own model and did not measure it', source: true },
	{ id: 'figure_digitized', label: 'Read off a figure', tip: 'taken from a plot', source: true },
	{ id: 'textbook', label: 'Textbook', tip: 'value or formula of a textbook', source: true },
	{ id: 'standard', label: 'Standard', tip: 'fixed by a standard or design code', source: true },
	{ id: 'benchmark', label: 'Benchmark', tip: 'input of a published benchmark case', source: true },
	{ id: 'reference_correlation', label: 'Reference formula', tip: 'from a reference equation at the stated condition', source: true },
	{ id: 'derived', label: 'Derived', tip: 'computed from other sourced values; say how', source: true },
	{ id: 'inference', label: 'Estimate', tip: 'concluded from indirect evidence; say from what', source: true },
	{ id: 'user', label: 'Own choice', tip: 'chosen for this model; not data', source: false },
	{ id: 'unknown', label: 'Not known', tip: 'the origin is not known', source: false }
];
export interface Origin { basis?: string; source?: string; date?: string }

/** The path of a value in the list of origins. */
const pathOf = (id: string, prop: string) => `materials.${id}.override.${prop}`;
const valuesOf = (data: unknown): O => { const p = isObj(data) && isObj(data.provenance) ? data.provenance.values : null; return isObj(p) ? p : {}; };

/** Origin of an own value. One given for the material or for all its own values counts for each of them. */
export function originOf(data: unknown, id: string, prop: string): Origin | null {
	const v = valuesOf(data);
	for (const p of [pathOf(id, prop), `materials.${id}.override`, `materials.${id}`]) if (isObj(v[p])) return v[p] as Origin;
	return null;
}

/** What is not said yet about where a value comes from ('' = nothing). */
export function originMissing(o: Origin | null): string {
	if (!o?.basis) return 'origin not stated';
	return (ORIGINS.find((x) => x.id === o.basis)?.source ?? true) && !o.source?.trim() ? 'source not stated' : '';
}

function edit(data: unknown, pointer: string, change: (doc: O, node: O, id: string) => void): JsonPatchOp[] {
	const t = editTarget(data, pointer);
	if (t?.kind !== 'material') return [];
	const doc = clone(data) as O;
	change(doc, (doc.materials as O[])[t.index]!, t.id);
	return diffPatch(data, doc);
}
function setOrigin(doc: O, path: string, o: Origin | null) {
	const values = { ...valuesOf(doc) };
	if (o) values[path] = o; else delete values[path];
	const { values: _v, ...rest } = isObj(doc.provenance) ? doc.provenance : {};
	if (Object.keys(values).length || Object.keys(rest).length) doc.provenance = { ...rest, values }; else delete doc.provenance;
}

/** `materials/<id>` of the library, or none. */
export const setLibrary = (data: unknown, pointer: string, id: string): JsonPatchOp[] =>
	edit(data, pointer, (_, m) => { if (id) m.ref = `materials/${id}`; else { delete m.ref; delete m.alternative; } });

/** An own value; undefined takes it away together with its origin. Another value is no longer what the source says: its origin is open again, unless none was claimed. */
export const setOwnValue = (data: unknown, pointer: string, prop: string, value: unknown): JsonPatchOp[] =>
	edit(data, pointer, (doc, m, id) => {
		const o = { ...(isObj(m.override) ? m.override : {}) };
		if (value === undefined) { delete o[prop]; if (valuesOf(doc)[pathOf(id, prop)] !== undefined) setOrigin(doc, pathOf(id, prop), null); }
		else {
			const at = pathOf(id, prop), was = originOf(doc, id, prop);
			if (o[prop] !== undefined && diffPatch({ v: o[prop] }, { v: value }).length && was && (was.source || !['user', 'unknown'].includes(String(was.basis)))) {
				setOrigin(doc, at, null);
				// one stated for the whole material would count for it still
				if (originOf(doc, id, prop)) setOrigin(doc, at, { basis: 'unknown' });
			}
			o[prop] = value;
		}
		if (Object.keys(o).length) m.override = o; else delete m.override;
	});

/** Origin of the named own values. `date`: the day it is stated. A key of `o` that is absent stays; an empty text removes it. */
export const setOrigins = (data: unknown, pointer: string, props: readonly string[], o: { basis?: string; source?: string }, date: string): JsonPatchOp[] =>
	edit(data, pointer, (doc, _, id) => {
		for (const p of props) {
			const next: Record<string, unknown> = { ...(originOf(data, id, p) ?? {}), ...o };
			for (const k of ['basis', 'source']) if (!str(next[k]).trim()) delete next[k];
			// the model file has no origin without its kind
			setOrigin(doc, pathOf(id, p), next.basis ? { ...next, date } : null);
		}
	});
