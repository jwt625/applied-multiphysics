// SPDX-License-Identifier: GPL-3.0-or-later
// Versions of the model format (DevLog-109). A model names its format in `schema: amp-spec/<n>`. Older ones are brought
// up to date when they are read, one version after the other. What is read stays as it is until the visitor saves.
//   - A rule gets the plain data and gives a JSON patch; the frame makes the same change in the YAML text by splices, so
//     comments, order and spelling of everything else stay.
//   - A converter that was released is never changed: files were saved by it. It uses no list, default or library value of
//     the code of today, only what is written in the converter itself.
//   - A rule never changes a result. What cannot be known is not guessed: the rule throws FormatError, which visitors read.
import { applyPatch, type JsonPatchOp } from './patch.ts';
import { parseStrict, setIn, insertIn, deleteIn, renameIn } from './yaml-edit.mjs';
import type { PatchStep } from './patch.ts';

/** Format that this version of the site opens and writes. */
export const SPEC_VERSION: number = 0;
export const schemaId = (n: number): string => `amp-spec/${n}`;
export const SCHEMA_ID = schemaId(SPEC_VERSION);

export class FormatError extends Error {}

export interface Rule { /** what changes, for the person who reads the converter */ what: string; patch(data: Obj): JsonPatchOp[] }
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const esc = (k: string | number): string => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
const at = (d: unknown, keys: readonly (string | number)[]): unknown => keys.reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string | number, unknown>)[k] : undefined), d);

/** Takes an entry out, with what the file says about where its value comes from: a path to nothing is a fault. */
export function drop(data: Obj, keys: readonly (string | number)[]): JsonPatchOp[] {
  if (at(data, keys) === undefined) return [];
  const dotted = keys.join('.'), values = at(data, ['provenance', 'values']);
  const origins = isObj(values) ? Object.keys(values).filter((p) => p === dotted || p.startsWith(`${dotted}.`)) : [];
  return [{ op: 'remove', path: `/${keys.map(esc).join('/')}` }, ...origins.map((p): JsonPatchOp => ({ op: 'remove', path: `/provenance/values/${esc(p)}` }))];
}

/** CONVERTERS[n] makes format n + 1 out of format n. The last one may be ahead of SPEC_VERSION while it is being written. */
export const CONVERTERS: ReadonlyArray<readonly Rule[]> = [
  [
    { what: 'the mesher, which nothing read', patch: (d) => drop(d, ['mesh', 'mesher']) },
    { what: 'the limit of unknowns of the mesh, which nothing read', patch: (d) => { const b = at(d, ['mesh', 'budget']); return drop(d, isObj(b) && Object.keys(b).length === 1 && 'maxDof' in b ? ['mesh', 'budget'] : ['mesh', 'budget', 'maxDof']); } },
  ],
];
/** The newest format that is written here, released or not. */
export const NEWEST = CONVERTERS.length;
/** Formats that the check accepts. Two have the same rules until the converter between them is finished. */
export const KNOWN_FORMATS: readonly string[] = Array.from({ length: NEWEST + 1 }, (_, n) => schemaId(n));

/** Number of the format that a model names, or null when it is no model of this site. */
export function formatOf(data: unknown): number | null {
  const m = isObj(data) && typeof data.schema === 'string' ? /^amp-spec\/(0|[1-9]\d{0,5})$/.exec(data.schema) : null;
  return m ? Number(m[1]) : null;
}

/** Why a model of format `from` cannot be opened here ('' = it can). */
export const tooNew = (from: number, to = SPEC_VERSION): string => (from > to ? 'made with a newer version of the site; reload the page to get it' : '');

/** The primitive steps of a patch on the YAML text, by splices that keep comments (C7: never a whole-file rewrite). */
export function spliceSteps(text: string, steps: readonly PatchStep[]): string {
  let t = text;
  for (const s of steps) {
    if (s.kind === 'set') t = setIn(t, s.keys, s.value);
    else if (s.kind === 'insert') t = insertIn(t, s.keys, s.index, s.value);
    else if (s.kind === 'rename') t = renameIn(t, s.keys, s.to);
    else t = deleteIn(t, s.keys, { prune: false });
  }
  return t;
}

/** Data of an older format as format `to`, and the steps that lead there. Data of that format, or of none (`from` null), comes back as it is. */
export function convertData(data: unknown, to = SPEC_VERSION, converters = CONVERTERS): { data: unknown; steps: PatchStep[]; from: number | null } {
  const from = formatOf(data);
  if (from === null) return { data, steps: [], from };
  if (from > to) throw new FormatError(tooNew(from, to));
  let doc = data;
  const steps: PatchStep[] = [];
  const go = (patch: JsonPatchOp[]): void => { if (!patch.length) return; const r = applyPatch(doc, patch); doc = r.doc; steps.push(...r.steps); };
  for (let n = from; n < to; n++) {
    for (const rule of converters[n]!) go(rule.patch(doc as Obj));
    go([{ op: 'replace', path: '/schema', value: schemaId(n + 1) }]);
  }
  return { data: doc, steps, from };
}

/** Text of an older format as format `to`, comments included. A text of that format comes back unchanged. */
export function convertText(text: string, to = SPEC_VERSION, converters = CONVERTERS): { text: string; from: number | null } {
  // the line of the format stands at the start of a line in every file of the site: no need to read the whole text
  const quick = /^schema: *["']?amp-spec\/(\d+)["']? *(?:#.*)?\r?$/m.exec(text);
  if (quick && Number(quick[1]) === to) return { text, from: to };
  const { steps, from } = convertData(parseStrict(text).toJS(), to, converters);
  return { text: steps.length ? spliceSteps(text, steps) : text, from };
}
