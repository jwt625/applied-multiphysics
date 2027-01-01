// SPDX-License-Identifier: GPL-3.0-or-later
// Which parameters of a model only set the frequencies of a study: runs that differ in them alone have the same mesh,
// conditions and patterns. Names are looked for in every text of the model that is not a label, so that a doubt counts as
// "used elsewhere" and costs time, never a wrong answer.

import { resolveQuantity } from './quantity.ts';
import { resolveParams } from './validate.ts';

const C0 = 299792458;
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
/** Keys whose texts are for the reader, and the parts of a model that no solver reads. */
const LABELS = new Set(['id', 'name', 'title', 'label', 'note', 'notes', 'description', 'source', 'basis', 'date', 'unit', 'type']);
const UNREAD = new Set(['params', 'results', 'provenance', 'assumptions', 'missing', 'views', 'meta']);

function names(x: unknown, out: Set<string>): Set<string> {
  if (typeof x === 'string') for (const m of x.matchAll(/[A-Za-z_]\w*/g)) out.add(m[0]);
  else if (Array.isArray(x)) for (const v of x) names(v, out);
  else if (isObj(x)) for (const [k, v] of Object.entries(x)) if (!LABELS.has(k)) names(v, out);
  return out;
}
/** With the parameters that the parameters in `used` are computed from. */
function closure(params: Obj, used: Set<string>): Set<string> {
  const todo = [...used].filter((k) => k in params), all = new Set(todo);
  for (let k = todo.pop(); k !== undefined; k = todo.pop()) for (const n of names(params[k], new Set())) if (n in params && !all.has(n)) { all.add(n); todo.push(n); }
  return all;
}

/** The model without what only sets the frequencies of study `id`, as text: equal texts mean equal meshes, conditions and patterns. Null when the study states no frequencies. */
export function besideFrequency(data: unknown, id: string): string | null {
  if (!isObj(data)) return null;
  const list = Array.isArray(data.studies) ? (data.studies as unknown[]).filter(isObj) : [], st = list.find((s) => s.id === id);
  if (!st || st.type !== 'frequency') return null;
  const { values: _v, wavelengths: _w, ...settings } = isObj(st.settings) ? st.settings : {}, params = isObj(data.params) ? data.params : {};
  const rest = { ...Object.fromEntries(Object.entries(data).filter(([k]) => !UNREAD.has(k))), studies: [{ ...st, settings }] };
  const used = closure(params, names(rest, new Set()));
  return JSON.stringify({ rest, params: Object.fromEntries(Object.entries(params).filter(([k]) => used.has(k))) });
}

/** True when the parameters `swept` change nothing but the frequencies of study `id`. */
export function onlyFrequency(data: unknown, id: string, swept: readonly string[]): boolean {
  const t = besideFrequency(data, id);
  return t !== null && swept.length > 0 && swept.every((p) => !(p in ((JSON.parse(t) as { params: Obj }).params)));
}

/** The highest frequency of study `id` over several models (the points of a sweep), Hz; what does not resolve is left out. 0 without any. */
export function topFrequency(models: readonly unknown[], id: string): number {
  let top = 0;
  for (const data of models) {
    const st = isObj(data) && Array.isArray(data.studies) ? (data.studies as unknown[]).filter(isObj).find((s) => s.id === id) : undefined, set = isObj(st?.settings) ? st.settings : {};
    if (!Array.isArray(set.values ?? set.wavelengths)) continue;
    const { scope } = resolveParams((data as Obj).params);
    for (const x of (set.values ?? set.wavelengths) as unknown[]) try { const r = resolveQuantity(x, scope), f = r.na ? 0 : set.values ? r.si : C0 / r.si; if (Number.isFinite(f)) top = Math.max(top, f); } catch { /* the run of this point says what is wrong */ }
  }
  return top;
}
