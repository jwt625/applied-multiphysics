// SPDX-License-Identifier: GPL-3.0-or-later
// Where a value of the model comes from: provenance.values["<path>"], for own material values (material-ops.ts) and for
// parameters. A value that is changed is no longer what its source says, so the origin is open again; Undo brings both back.
import { applyPatch } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { diffPatch, jsonEq } from './diff.ts';
import { clone, isObj, str, type O } from './edit-base.ts';
import { paramViews } from './params.ts';

/** Where a value can come from: the words of the form, what each means, and whether it needs a source. The keys are those of the model file. */
export const ORIGINS: ReadonlyArray<{ id: string; label: string; tip: string; source: boolean }> = [
	{ id: 'measured', label: 'Measured', tip: 'a measured value, or an evaluated collection of measurements', source: true },
	{ id: 'handbook', label: 'Handbook', tip: 'from a reference handbook', source: true },
	{ id: 'datasheet', label: 'Datasheet', tip: "from the manufacturer's datasheet", source: true },
	{ id: 'paper', label: 'Paper', tip: 'reported in a paper', source: true },
	{ id: 'paper_model_input', label: 'Model input of a paper', tip: 'a paper used it in its own model and did not measure it', source: true },
	{ id: 'figure_digitized', label: 'Read off a figure', tip: 'taken from a plot', source: true },
	{ id: 'paper_exact', label: 'Paper, exact value', tip: 'stated as an exact value in the text or a table of a paper', source: true },
	{ id: 'textbook', label: 'Textbook', tip: 'value or formula of a textbook', source: true },
	{ id: 'standard', label: 'Standard', tip: 'fixed by a standard or design code', source: true },
	{ id: 'benchmark', label: 'Benchmark', tip: 'input of a published benchmark case', source: true },
	{ id: 'reference_correlation', label: 'Reference formula', tip: 'from a reference equation at the stated condition', source: true },
	{ id: 'analytic', label: 'Closed formula', tip: 'from a closed formula of the theory', source: true },
	{ id: 'derived', label: 'Derived', tip: 'computed from other sourced values; say how', source: true },
	{ id: 'inference', label: 'Estimate', tip: 'concluded from indirect evidence; say from what', source: true },
	{ id: 'template', label: 'Default of a template', tip: 'the default of a template, kept because the source of the model does not state it', source: true },
	{ id: 'sensitivity', label: 'Variant of a study', tip: 'changed on purpose to see how much the result depends on it', source: false },
	{ id: 'memory', label: 'Kept default', tip: 'a default that was kept and has no source', source: false },
	{ id: 'user', label: 'Own choice', tip: 'chosen for this model; not data', source: false },
	{ id: 'unknown', label: 'Not known', tip: 'the origin is not known', source: false }
];
export interface Origin { basis?: string; source?: string; date?: string }

const valuesOf = (data: unknown): O => { const p = isObj(data) && isObj(data.provenance) ? data.provenance.values : null; return isObj(p) ? p : {}; };

/** The origin stated under the first of `paths` that has one: the value itself, then what stands for several values. */
export function originAt(data: unknown, paths: readonly string[]): Origin | null {
	const v = valuesOf(data);
	for (const p of paths) if (isObj(v[p])) return v[p] as Origin;
	return null;
}

/** What is not said yet about where a value comes from ('' = nothing). */
export function originMissing(o: Origin | null): string {
	if (!o?.basis) return 'origin not stated';
	return (ORIGINS.find((x) => x.id === o.basis)?.source ?? true) && !o.source?.trim() ? 'source not stated' : '';
}

export function setOrigin(doc: O, path: string, o: Origin | null) {
	const values = { ...valuesOf(doc) };
	if (o) values[path] = o; else delete values[path];
	const { values: _v, ...rest } = isObj(doc.provenance) ? doc.provenance : {};
	if (Object.keys(values).length || Object.keys(rest).length) doc.provenance = { ...rest, values }; else delete doc.provenance;
}

/** The value at `paths[0]` was changed: what was claimed about the former one goes. "Own choice" and "Not known" claim nothing. */
export function dropOrigin(doc: O, paths: readonly string[]): void {
	const was = originAt(doc, paths);
	if (!was || (!was.source && ['user', 'unknown'].includes(String(was.basis)))) return;
	if (valuesOf(doc)[paths[0]!] !== undefined) setOrigin(doc, paths[0]!, null);
	// one stated for several values would count for it still
	if (originAt(doc, paths)) setOrigin(doc, paths[0]!, { basis: 'unknown' });
}

/** The origin after an edit of its fields: a key of `o` that is absent stays, an empty text removes it, and without its kind there is none. */
export function editOrigin(doc: O, paths: readonly string[], o: { basis?: string; source?: string }, date: string): void {
	const next: Record<string, unknown> = { ...(originAt(doc, paths) ?? {}), ...o };
	for (const k of ['basis', 'source']) if (!str(next[k]).trim()) delete next[k];
	setOrigin(doc, paths[0]!, next.basis ? { ...next, date } : null);
}

const pathsOf = (name: string) => [`params.${name}`, 'params'];
export const paramOrigin = (data: unknown, name: string): Origin | null => originAt(data, pathsOf(name));
export function setParamOrigin(data: unknown, name: string, o: { basis?: string; source?: string }, date: string): JsonPatchOp[] {
	const doc = clone(data) as O;
	editOrigin(doc, pathsOf(name), o, date);
	return diffPatch(data, doc);
}

/** What goes with an edit of parameter values, however it was made (table, slider, handle in the picture, YAML text): the origin of the former value, unless the edit states one. */
export function originsAfter(data: unknown, patch: readonly JsonPatchOp[]): JsonPatchOp[] {
	if (!isObj(data) || !isObj(data.params) || !patch.some((o) => /^\/params(\/|$)/.test(o.path)) || !isObj(data.provenance)) return [];
	const after = applyPatch(data, patch as JsonPatchOp[]).doc as O;
	if (!isObj(after.params)) return [];
	const said = (d: unknown) => new Map(paramViews((d as { params: never }).params, undefined).map((p) => [p.name, JSON.stringify([p.value, p.value === null ? '' : p.unit || '1', p.expr])]));
	const was = said(data), now = said(after), doc = clone(after) as O;
	for (const [name, v] of now) if (was.has(name) && was.get(name) !== v && jsonEq(paramOrigin(data, name), paramOrigin(after, name))) dropOrigin(doc, pathsOf(name));
	return diffPatch(after, doc);
}
