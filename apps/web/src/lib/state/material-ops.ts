// SPDX-License-Identifier: GPL-3.0-or-later
// The values of a material as the form edits them (workbench/MaterialForm.svelte): the library material, own values, and
// where each own value comes from. A value and its origin are two entries of the model file: materials[i].override.<p> and
// provenance.values["materials.<id>.override.<p>"]. Each builder gives one patch; nothing is filled in for the visitor.
import type { JsonPatchOp } from '@amp/spec/types';
import { diffPatch } from './diff.ts';
import { fitAxes, onePermittivity, putAxes, settleAxes, type Joins } from './crystal-axes.ts';
import { applyPatch } from '@amp/spec';
import { arr, clone, editTarget, isObj, str, type O } from './edit-base.ts';
import { dropOrigin, editOrigin, originAt, setOrigin, type Origin } from './origins.ts';
export { ORIGINS, originMissing } from './origins.ts';

/** Where the origin of an own value is stated: for itself, for all own values, for the material. */
const pathsOf = (id: string, prop: string) => [`materials.${id}.override.${prop}`, `materials.${id}.override`, `materials.${id}`];

/** Origin of an own value. One given for the material or for all its own values counts for each of them. */
export const originOf = (data: unknown, id: string, prop: string): Origin | null => originAt(data, pathsOf(id, prop));

function edit(data: unknown, pointer: string, change: (doc: O, node: O, id: string) => void): JsonPatchOp[] {
	const t = editTarget(data, pointer);
	if (t?.kind !== 'material') return [];
	const doc = clone(data) as O;
	change(doc, (doc.materials as O[])[t.index]!, t.id);
	return diffPatch(data, doc);
}
/** `materials/<id>` of the library, or none; one whose values depend on the direction comes with its usual one. */
export const setLibrary = (data: unknown, pointer: string, id: string, joins?: Joins): JsonPatchOp[] =>
	edit(data, pointer, (doc, m) => { const was = str(m.ref); if (id) { m.ref = `materials/${id}`; fitAxes(doc, m, was, joins); } else { delete m.ref; delete m.alternative; settleAxes(data as O, doc, m, joins); } });
/** How the material lies in the model: one of the choices of crystal-axes.ts. */
export const setAxes = (data: unknown, pointer: string, choice: string, joins?: Joins): JsonPatchOp[] => edit(data, pointer, (doc, m) => putAxes(doc, m, choice, joins));

/** An own value; undefined takes it away together with its origin. Another value is no longer what the source says: its origin is open again, unless none was claimed. */
export const setOwnValue = (data: unknown, pointer: string, prop: string, value: unknown): JsonPatchOp[] =>
	edit(data, pointer, (doc, m, id) => {
		const o = { ...(isObj(m.override) ? m.override : {}) };
		if (value === undefined) { delete o[prop]; setOrigin(doc, pathsOf(id, prop)[0]!, null); }
		else { if (o[prop] !== undefined && diffPatch({ v: o[prop] }, { v: value }).length) dropOrigin(doc, pathsOf(id, prop)); o[prop] = value; }
		if (Object.keys(o).length) m.override = o; else delete m.override;
		if (prop === 'eps_r') onePermittivity(doc, m);
		settleAxes(data as O, doc, m);
	});

/** What a study solves, what a coupling joins and which bodies a physics or a material has decide where a direction is read. */
export const placesAxes = (pointer: string): boolean => /^\/(studies\/\d+\/physics|couplings\/\d+\/(from|to)|(physics|materials)\/\d+\/select)$/.test(pointer);
/** An edit of the model together with the directions that follow from it: another physics, coupling, study or body can read the direction of a material at another place. */
export function withAxes(data: unknown, patch: JsonPatchOp[]): JsonPatchOp[] {
	if (!isObj(data) || !arr(data.materials).length || !patch.some((p) => /^\/(physics|couplings|studies|materials)\b/.test(p.path))) return patch;
	const now = applyPatch(data, patch).doc as O, doc = clone(now) as O, studiesOnly = !patch.some((p) => /^\/(geometry|physics|couplings|materials)\b/.test(p.path));
	for (const m of arr(doc.materials).filter(isObj)) settleAxes(data, doc, m, undefined, studiesOnly);
	return [...patch, ...diffPatch(now, doc)];
}

/** Origin of the named own values. `date`: the day it is stated. A key of `o` that is absent stays; an empty text removes it. */
export const setOrigins = (data: unknown, pointer: string, props: readonly string[], o: { basis?: string; source?: string }, date: string): JsonPatchOp[] =>
	edit(data, pointer, (doc, _, id) => { for (const p of props) editOrigin(doc, pathsOf(id, p), o, date); });
