// SPDX-License-Identifier: GPL-3.0-or-later
// Which entries of a model take part in a run (DevLog-089 s.8).
//   activeData: the model without geometry features and conditions that are switched off (`enabled: false`). Validation,
//     mesh and run all read this copy.
//   runnable:   the model without unfinished entries that the asked run does not read; when it does read one, the run is
//     refused with the list. Nothing the visitor added to a study is left out silently.
//   couplingHints: physics solved by one study that a registered coupling could connect, and none does.

import { validateSpec, resolveDotted, type SpecIssue, type ValidationResult, type ValidateOptions } from './validate.ts';
import { duplicateIds } from './duplicates.ts';
import type { PathKey, Registry, SpaceDim } from './registry.ts';

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const off = (x: unknown) => isObj(x) && x.enabled === false;
const name = (x: unknown, i: number) => (isObj(x) && typeof x.id === 'string' ? x.id : `#${i + 1}`);

/** A list element to leave out: keys of its list and its index. */
interface Drop { at: PathKey[]; index: number }

const under = (keys: readonly PathKey[], at: readonly PathKey[]) => keys.length > at.length && at.every((k, i) => keys[i] === k);

/** Copy of the model without the given list elements; paths of provenance, assumptions and missing entries follow. */
function without(data: O, drops: readonly Drop[]): O {
  const out: O = { ...data };
  const cut = (at: readonly PathKey[]) => new Set(drops.filter((d) => d.at.length === at.length && d.at.every((k, i) => k === at[i])).map((d) => d.index));
  const filtered = (v: unknown, keys: PathKey[]): unknown => {
    if (Array.isArray(v)) { const gone = cut(keys); return v.flatMap((x, i) => (gone.has(i) ? [] : [touched([...keys, i]) ? filtered(x, [...keys, i]) : x])); }
    if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, touched([...keys, k]) ? filtered(x, [...keys, k]) : x]));
    return v;
  };
  const touched = (keys: readonly PathKey[]) => drops.some((d) => d.at.length >= keys.length && keys.every((k, i) => d.at[i] === k));
  for (const k of Object.keys(out)) if (touched([k])) out[k] = filtered(out[k], [k]);
  // dotted paths: null = into something left out; indices written as numbers follow their element
  const follow = (path: string): string | null => {
    const keys = resolveDotted(data, path);
    if (!keys) return path;
    const seg = path.split('.');
    for (const d of drops) {
      if (!under(keys, d.at)) continue;
      const at = keys[d.at.length] as number;
      if (at === d.index) return null;
      if (at > d.index && /^\d+$/.test(seg[d.at.length] ?? '')) seg[d.at.length] = String(Number(seg[d.at.length]) - 1);
    }
    return seg.join('.');
  };
  if (isObj(data.provenance) && isObj(data.provenance.values)) out.provenance = { ...data.provenance, values: Object.fromEntries(Object.entries(data.provenance.values).flatMap(([k, v]) => { const n = follow(k); return n === null ? [] : [[n, v]]; })) };
  // an entry that only spoke of something left out stays, without its path, so that the places in the list are the same
  if (Array.isArray(data.assumptions)) out.assumptions = data.assumptions.map((a) => (isObj(a) && Array.isArray(a.paths) ? { ...a, paths: a.paths.flatMap((p) => { const n = typeof p === 'string' ? follow(p) : p; return n === null ? [] : [n]; }) } : a));
  if (Array.isArray(data.missing)) out.missing = data.missing.map((m) => { if (!isObj(m) || typeof m.path !== 'string') return m; const n = follow(m.path); const { path: _p, ...rest } = m; return n === null ? rest : { ...m, path: n }; });
  return out;
}

/** Features and conditions that are switched off. */
function disabled(data: unknown): Drop[] {
  if (!isObj(data)) return [];
  const out: Drop[] = [];
  if (isObj(data.geometry)) list(data.geometry.features).forEach((f, index) => { if (off(f)) out.push({ at: ['geometry', 'features'], index }); });
  list(data.physics).forEach((p, i) => { if (isObj(p)) list(p.bcs).forEach((b, index) => { if (off(b)) out.push({ at: ['physics', i, 'bcs'], index }); }); });
  return out;
}

/** The model as it is solved: without features and conditions that are switched off. The same object when there are none. */
export function activeData<T>(data: T): T {
  const d = disabled(data);
  return d.length ? (without(data as O, d) as T) : data;
}

/** Ids of the features and conditions that are switched off (for messages about references to them). */
export function disabledIds(data: unknown): Set<string> {
  const out = new Set<string>();
  for (const d of disabled(data)) { const e = d.at.reduce<unknown>((v, k) => (v as Record<PathKey, unknown>)[k], data) as O[]; const id = e[d.index]?.id; if (typeof id === 'string') out.add(id); }
  return out;
}

/** Features, and conditions of the physics that study `id` solves (none: the first), that are switched off: the visitor's choice, to be said beside the result. */
export function switchedOff(data: unknown, id?: string): string[] {
  if (!isObj(data)) return [];
  const { physics } = readBy(data, id);
  return disabled(data).flatMap((d) => {
    const at = (n: number) => d.at.slice(0, n).reduce<unknown>((v, k) => (v as Record<PathKey, unknown>)[k], data);
    const e = (at(d.at.length) as unknown[])[d.index], p = d.at[0] === 'physics' ? at(2) : null;
    if (!isObj(p)) return [`shape ${name(e, d.index)}`];
    return typeof p.id === 'string' && physics.has(p.id) ? [`condition ${name(e, d.index)} of ${p.id}`] : [];
  });
}

/** Keys in `activeData(data)` -> keys in `data`. */
export function originalKeys(data: unknown, keys: readonly PathKey[]): PathKey[] {
  const drops = disabled(data);
  if (!drops.length) return [...keys];
  const out = [...keys];
  for (const at of new Set(drops.map((d) => JSON.stringify(d.at)))) {
    const a = JSON.parse(at) as PathKey[];
    if (!under(out, a) || typeof out[a.length] !== 'number') continue;
    let i = out[a.length] as number;
    for (const g of drops.filter((d) => JSON.stringify(d.at) === at).map((d) => d.index).sort((x, y) => x - y)) if (g <= i) i++;
    out[a.length] = i;
  }
  return out;
}

export interface LeftOut { pointer: string; what: string; why: string }
export interface Runnable {
  /** the model to run; null when the run is refused */
  data: O | null;
  /** its validation (of the last copy tried) */
  check: ValidationResult;
  /** unfinished entries the run does not read */
  left: LeftOut[];
  /** unfinished entries the run needs */
  needs: LeftOut[];
}

/** Study that is solved when `id` is asked for, and what it reads. */
function readBy(data: O, id: string | undefined): { studies: Set<string>; physics: Set<string> } {
  const st = list(data.studies).filter(isObj), studies = new Set<string>(), physics = new Set<string>();
  let s = id === undefined ? st[0] : st.find((x) => x.id === id);
  for (let n = 0; s && n < 3; n++) {
    if (typeof s.id === 'string') studies.add(s.id);
    for (const p of list(s.physics)) if (typeof p === 'string') physics.add(p);
    const inner = isObj(s.settings) ? (s.type === 'parametric' ? s.settings.study : s.type === 'time' ? s.settings.startFrom : undefined) : undefined;
    s = typeof inner === 'string' ? st.find((x) => x.id === inner) : undefined;
  }
  return { studies, physics };
}

const FREE = new Set(['results', 'views', 'provenance', 'assumptions']);

/**
 * The model of one run. `what` is the study that is solved, or 'geometry' for the picture of the geometry and its mesh,
 * which leaves out unfinished shapes as well.
 */
export function runnable(data: unknown, reg: Registry, what: { study?: string } | 'geometry' = {}, opts: ValidateOptions = {}): Runnable {
  let cur = activeData(data) as O;
  let check = validateSpec(cur, reg, opts);
  const left: LeftOut[] = [];
  // an id used twice is not an unfinished entry: leaving one of the two out would change or empty the results
  const twice = duplicateIds(data).filter((d) => what !== 'geometry' || [d.path, d.first].every((p) => p[0] === 'geometry' || p[0] === 'materials'));
  if (twice.length) return { data: null, check: validateSpec(data, reg, opts), left, needs: twice.map((d) => ({ pointer: `/${d.path.join('/')}/id`, what: `id '${d.id}'`, why: d.used })) };
  /** list elements of `cur` -> their place in `data`, kept through every cut */
  const src = new Map<string, PathKey[]>();
  const place = (keys: PathKey[]): string => {
    let k = keys;
    for (let n = keys.length; n > 0; n--) { const m = src.get(JSON.stringify(keys.slice(0, n))); if (m) { k = [...m, ...keys.slice(n)]; break; } }
    return `/${originalKeys(data, k).map((x) => String(x).replace(/~/g, '~0').replace(/\//g, '~1')).join('/')}`;
  };
  for (let round = 0; round < 200 && !check.ok; round++) {
    if (!isObj(cur)) break;
    const { studies, physics } = readBy(cur, what === 'geometry' ? undefined : what.study);
    const drops: Drop[] = [], keysGone: PathKey[][] = [], needs: LeftOut[] = [];
    const seen = new Set<string>();
    for (const i of check.issues) {
      if (i.severity === 'notice') continue;
      const e = entryOf(cur, i.path);
      const k = JSON.stringify(e.keys);
      const free = what === 'geometry' ? freeForPicture(e) : freeForStudy(e, studies, physics);
      if (seen.has(k)) continue;
      seen.add(k);
      const row = { pointer: place(i.path), what: e.what, why: i.message.replace(/^missing required key '([^']+)'( \[.*\])?$/, '$1 is missing') };
      if (!free) needs.push(row);
      else if (typeof e.keys.at(-1) === 'number') { drops.push({ at: e.keys.slice(0, -1), index: e.keys.at(-1) as number }); left.push(row); }
      else { keysGone.push(e.keys); left.push(row); }
    }
    if (needs.length || (!drops.length && !keysGone.length)) return { data: null, check, left, needs };
    const next = without(cur, drops);
    for (const [k, sub] of keysGone) {
      if (sub === undefined) delete next[k!];
      else if (isObj(next[k!])) { const { [sub]: _gone, ...rest } = next[k!] as O; next[k!] = rest; }
    }
    // places of the elements that moved up
    for (const at of new Set(drops.map((d) => JSON.stringify(d.at)))) {
      const a = JSON.parse(at) as PathKey[], gone = new Set(drops.filter((d) => JSON.stringify(d.at) === at).map((d) => d.index));
      const arr = a.reduce<unknown>((v, k) => (v as Record<PathKey, unknown>)[k], cur) as unknown[];
      const from = arr.map((_, n) => src.get(JSON.stringify([...a, n])) ?? [...a, n]);
      arr.forEach((_, n) => src.delete(JSON.stringify([...a, n])));
      from.filter((_, n) => !gone.has(n)).forEach((f, n) => src.set(JSON.stringify([...a, n]), f));
    }
    cur = next;
    check = validateSpec(cur, reg, opts);
  }
  return { data: check.ok ? cur : null, check, left, needs: [] };
}

interface Entry { kind: string; keys: PathKey[]; what: string; node: unknown; phys?: unknown }
/** The entry of the model an issue belongs to. */
function entryOf(data: O, path: readonly PathKey[]): Entry {
  const at = (n: number) => path.slice(0, n).reduce<unknown>((v, k) => (v === null || v === undefined ? undefined : (v as Record<PathKey, unknown>)[k]), data);
  const el = (kind: string, n: number, word: string): Entry | null => (path.length >= n && typeof path[n - 1] === 'number' ? { kind, keys: path.slice(0, n), node: at(n), what: `${word} ${name(at(n), path[n - 1] as number)}` } : null);
  const top = String(path[0] ?? '');
  if (top === 'geometry' && path[1] === 'features') { const e = el('feature', 3, 'shape'); if (e) return e; }
  if (top === 'physics') {
    if (path[2] === 'bcs') { const e = el('bc', 4, 'condition'); if (e) return { ...e, phys: at(2) }; }
    const e = el('physics', 2, 'physics'); if (e) return e;
  }
  for (const [k, kind, word] of [['materials', 'material', 'material'], ['couplings', 'coupling', 'coupling'], ['studies', 'study', 'study']] as const) if (top === k) { const e = el(kind, 2, word); if (e) return e; }
  if (top === 'mesh' && path[1] === 'refine') { const e = el('refine', 3, 'mesh refinement'); if (e) return e; }
  if (top === 'params' && path.length > 1) return { kind: 'param', keys: path.slice(0, 2), node: at(2), what: `parameter ${String(path[1])}` };
  if (top === 'missing') return { kind: 'missing', keys: [...path.slice(0, 1)], node: at(1), what: 'missing values' };
  const words: Record<string, string> = { mesh: 'mesh size', geometry: 'geometry', results: 'results', views: 'saved views', provenance: 'sources', assumptions: 'assumptions' };
  return { kind: FREE.has(top) ? 'free' : top || 'model', keys: path.slice(0, 1), node: at(1), what: words[top] ?? 'model' };
}

function freeForStudy(e: Entry, studies: ReadonlySet<string>, physics: ReadonlySet<string>): boolean {
  const id = isObj(e.node) ? e.node.id : undefined;
  // a parameter that something needs is reported there once it is gone
  if (e.kind === 'free' || e.kind === 'param') return true;
  if (e.kind === 'study') return typeof id === 'string' && studies.size > 0 && !studies.has(id);
  if (e.kind === 'physics') return typeof id === 'string' && !physics.has(id);
  if (e.kind === 'bc') { const p = isObj(e.phys) ? e.phys.id : undefined; return typeof p === 'string' && !physics.has(p); }
  // a coupling without its ends could belong to this study
  if (e.kind === 'coupling') { const c = isObj(e.node) ? e.node : {}; return typeof c.to === 'string' && c.to !== '' && !physics.has(c.to); }
  return false;
}
const freeForPicture = (e: Entry): boolean => ['free', 'param', 'study', 'physics', 'bc', 'coupling', 'feature', 'material', 'mesh', 'refine', 'missing'].includes(e.kind);

// ---- couplings that are not used -------------------------------------------------------------------------------------

export interface CouplingHint { study: string; from: string; to: string; types: string[]; message: string }

/** Pairs of physics solved by one study that a registered coupling could connect, and none does. */
export function couplingHints(data: unknown, reg: Registry): CouplingHint[] {
  if (!isObj(data)) return [];
  const phys = list(data.physics).filter(isObj), typeOf = (id: unknown) => phys.find((p) => p.id === id)?.type;
  const g = isObj(data.geometry) ? data.geometry : {};
  const space: SpaceDim = g.dim === 1 ? '1d' : g.dim === 3 ? '3d' : g.axisym === true ? '2d-axisym' : '2d';
  const kinds = reg.list('coupling').filter((r) => !r.planned && r.for?.length === 2 && (!r.dims || (r.dims.includes(space) && !r.plannedDims?.includes(space))));
  const joined = (a: unknown, b: unknown) => list(data.couplings).some((c) => isObj(c) && ((c.from === a && c.to === b) || (c.from === b && c.to === a)));
  const out: CouplingHint[] = [];
  for (const s of list(data.studies).filter(isObj)) {
    if (s.type === 'parametric' || typeof s.id !== 'string') continue;
    const ids = list(s.physics).filter((x): x is string => typeof x === 'string');
    for (const from of ids) for (const to of ids) {
      if (from === to || joined(from, to)) continue;
      const types = kinds.filter((r) => r.for![0] === typeOf(from) && r.for![1] === typeOf(to)).map((r) => r.type);
      if (types.length) out.push({ study: s.id, from, to, types, message: `study '${s.id}' solves '${from}' and '${to}' without a coupling between them, so neither feels the other; possible: ${types.join(', ')}` });
    }
  }
  return out;
}
