// SPDX-License-Identifier: GPL-3.0-or-later
// Measured against simulated. Values are read from the key by target number and row; nothing is solved here.

import { checkScalar } from '../metrics.ts';
import { buildModel, evalNames, evalNumber, scopeOf, toUnit, type Engine, type Hook } from './model.ts';
import { pointId, type Batch } from './jobs.ts';
import { versionOf, type KeyRef, type Limit, type Loaded, type Target, type Value } from './setup.ts';

export interface Row {
  id: string; label: string; unit: string; params: Record<string, Value>; study: string | null; model: string | null;
  reference: number | null; reference_kind: 'measured' | 'simulated_by_authors' | 'computed'; reference_uncertainty: string | null; uncertainty: number | null;
  simulated: number | null; interpolated: boolean; error_pct: number | null; limit: Limit | null; gated: boolean;
  status: 'pass' | 'fail' | 'info' | 'pending'; simple: number | null; simple_error_pct: number | null; simple_pass: boolean | null; note: string | null;
}
type KeyTarget = Record<string, unknown>;

const asNumber = (x: unknown): number => (typeof x === 'number' ? x : typeof x === 'string' && x.trim() ? Number(x) : NaN);
const same = (a: unknown, b: Value): boolean => String(a) === String(b) || Math.abs(asNumber(a) - asNumber(b)) <= 1e-9 * Math.abs(asNumber(a));

// The key is also read before it is opened, to check the places in it. So no message here may repeat what the key holds,
// row names included: a first cell can be a measured value.
const kindOf = (x: unknown): string => (typeof x === 'number' ? 'number' : typeof x === 'string' ? (x.trim() && Number.isFinite(Number(x)) ? 'number' : 'text') : Array.isArray(x) ? 'list' : x && typeof x === 'object' ? 'table' : 'empty');
/** Number of a cell; the text form `7.5` counts, a range or a remark does not. */
const num = (x: unknown, where: string): number => { if (kindOf(x) !== 'number' || !Number.isFinite(Number(x))) throw new Error(`${where}: not one number (${kindOf(x)})`); return Number(x); };
/** Value cell of a row whose first `named` cells name it. With more than one candidate the column must be given: the last cell may be the uncertainty. */
function valueCell(row: unknown[], named: number, column: number | number[] | undefined, where: string): number {
  const cells = row.map((x, i) => `${i} ${i < named ? 'row name' : kindOf(x)}`).join(', ');
  if (column !== undefined) {
    const v = [column].flat().map((c) => {
      if (c >= row.length || c < named) throw new Error(`${where}: column ${c} is ${c < named ? 'part of the row name' : 'not there'} (cells: ${cells})`);
      return num(row[c], `${where}, column ${c}`);
    });
    return v.reduce((a, b) => a + b, 0) / v.length;
  }
  // a text with a digit may be a value too, e.g. a range
  const may = row.flatMap((x, i) => (i >= named && (kindOf(x) === 'number' || (typeof x === 'string' && /\d/.test(x))) ? [i] : []));
  if (may.length !== 1) throw new Error(`${where}: ${may.length ? 'more than one cell can be the value, and one may be the uncertainty' : 'no cell with a number'}. Name it with 'column' (cells: ${cells}); the definition in the blind file says what they are`);
  return num(row[may[0]!], where);
}

type Key = { targets?: KeyTarget[] };
export function keyEntry(key: Key, r: KeyRef): KeyTarget {
  const t = key.targets?.[r.target];
  if (!t) throw new Error(`the key has no target ${r.target} (it has ${key.targets?.length ?? 0}, counted from 0)`);
  return t;
}
/** One value of the key. `blind`: the same entry of the blind file; its `compute_at` names the members of a plain list. */
export function keyValue(key: Key, r: KeyRef, blind?: KeyTarget | KeyTarget[]): number {
  if (r.expr !== undefined) {
    const v = Object.fromEntries(Object.entries(r.of!).map(([n, x]) => [n, keyValue(key, { target: r.target, ...x }, blind)]));
    let out = NaN;
    try { out = evalNames(r.expr, v); } catch (e) { throw new Error(`key expression '${r.expr}': ${/unknown|undefined|not defined/i.test((e as Error).message) ? `a name in it is not one of ${Object.keys(v).join(', ')}` : 'it cannot be evaluated'}`); }
    if (!Number.isFinite(out)) throw new Error(`key expression '${r.expr}': no finite value`);
    return out;
  }
  if (r.mean) { const v = r.mean.map((at) => { const { mean: _, ...one } = r; return keyValue(key, { ...one, at }, blind); }); return v.reduce((a, b) => a + b, 0) / v.length; }
  if (Array.isArray(blind)) blind = blind[r.target];
  const t = keyEntry(key, r), v = t.points ?? t.value, w = `key target ${r.target}`, plain = Array.isArray(v) && !v.some((x) => x && typeof x === 'object');
  if (r.at === undefined) {
    if (plain) return valueCell(v as unknown[], 0, r.column, w);
    if (v && typeof v === 'object') throw new Error(`${w}: a table; name the row with 'at'`);
    return num(v, w);
  }
  const at = r.at, where = `${w}, row '${at}'`, parts = String(at).split(',').map((x) => x.trim());
  let row: unknown, named = 0;
  if (r.nth !== undefined && (plain || !Array.isArray(v))) throw new Error(`${where}: 'nth' is for a list of rows that share a name`);
  if (plain) {
    const list = v as unknown[], c = blind?.compute_at;
    const names = typeof c === 'string' && /^[-+\d.,\s]+[^\d,]*$/.test(c) ? c.replace(/[^\d.]*$/, '').split(',').map((x) => x.trim()) : c;   // also '4.6, 9.0, 19.6 GHz'
    if (!Array.isArray(names) || names.length !== list.length) throw new Error(`${where}: the entry is a plain list of ${list.length} cells, and 'compute_at' of the blind file does not name each of them. Leave out 'at' and give 'column', from 0`);
    const hits = names.flatMap((n, i) => (same(Array.isArray(n) ? n.join(',') : n, Array.isArray(n) ? parts.join(',') : at) ? [i] : []));
    if (hits.length === 1) row = list[hits[0]!];
    else throw new Error(`${where}: ${hits.length || 'no'} such place(s) in 'compute_at' of the blind file`);
  } else if (Array.isArray(v)) {
    // a row is named by its first cell, or by several leading cells joined by commas, e.g. '0,1.5' for [0, 1.5, value]
    const hits = v.flatMap((x) => (!Array.isArray(x) ? [] : same(x[0], at) ? [{ x, n: 1 }] : parts.length > 1 && parts.length < x.length && parts.every((q, i) => same(x[i], q)) ? [{ x, n: parts.length }] : []));
    if (r.nth !== undefined && hits.length) {
      if (r.nth >= hits.length) throw new Error(`${where}: nth ${r.nth} is not there (${hits.length} such row(s), counted from 0)`);
      return hits.map((h) => valueCell(h.x, h.n, r.column, where)).sort((a, b) => a - b)[r.nth]!;
    }
    if (hits.length > 1) throw new Error(`${w}: ${hits.length} rows match '${at}'. Name one with its leading cells joined by commas, e.g. '0,1.5', or choose with nth: 0 to ${hits.length - 1} (lowest value first)`);
    if (hits[0]) { row = hits[0].x; named = hits[0].n; }
  } else if (v && typeof v === 'object') {
    row = Object.entries(v).find(([k]) => same(k, at))?.[1];
    // nested tables: one name per level joined by commas, e.g. 'S182,60'
    if (row === undefined) row = parts.reduce<unknown>((o, k) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).find(([n]) => same(n, k))?.[1] : undefined), v);
  }
  if (row === undefined) throw new Error(`${w}: no row '${at}' (${Array.isArray(v) ? `a list of ${v.length} rows` : v && typeof v === 'object' ? `a table of ${Object.keys(v).length} rows` : 'the entry is a single value'}); the names are in 'compute_at' of the blind file`);
  return Array.isArray(row) ? valueCell(row, named, r.column, where) : num(row, where);
}
/** All rows [x, y] of the key for a swept curve. */
export function keyRows(key: Key, r: KeyRef): Array<[number, number]> {
  const t = keyEntry(key, r), v = t.points ?? t.value, w = `key target ${r.target}`;
  if (!Array.isArray(v) || !v.length || v.some((x) => !Array.isArray(x))) throw new Error(`${w}: not a list of rows [x, y]`);
  return (v as unknown[][]).map((x, i) => [num(x[0], `${w}, row ${i} from 0, column 0`), valueCell(x, 1, r.column, `${w}, row ${i} from 0`)]);
}
/** Wrong places in the key, one text each and without any value. Empty: the comparison can read every place. */
export function keyProblems(l: Loaded, key: Key, map: Record<string, KeyRef> = {}): string[] {
  return l.setup.targets.flatMap((t) => {
    const r = map[t.id] ?? t.key;
    if (!r) return [];
    try { if (t.curve) keyRows(key, r); else keyValue(key, r, l.blind.targets); if (r.unit) toUnit(1, r.unit, t.unit); return []; }
    catch (e) { return [`target '${t.id}': ${(e as Error).message}`]; }
  });
}

/** Straight line between the two neighbours, on linear or on log-log axes. Null outside the swept range. */
export function interpolate(xs: number[], ys: number[], x: number, scale: 'linear' | 'log' = 'linear'): number | null {
  const i = xs.findIndex((a, k) => k + 1 < xs.length && a <= x && x <= xs[k + 1]!);
  if (i < 0) return null;
  const f = scale === 'log' ? Math.log : (v: number) => v, g = scale === 'log' ? Math.exp : (v: number) => v;
  const s = Math.sign(ys[i]!);
  if (scale === 'log' && (s === 0 || Math.sign(ys[i + 1]!) !== s)) throw new Error('a log scale needs values of one sign');
  const m = scale === 'log' ? s : 1, t = (f(x) - f(xs[i]!)) / (f(xs[i + 1]!) - f(xs[i]!));
  return m * g((1 - t) * f(m * ys[i]!) + t * f(m * ys[i + 1]!));
}

export function within(value: number, ref: number, l: Limit): boolean {
  if (l.side !== undefined) return Number.isFinite(value) && (l.side === 'below' ? value - ref : ref - value) <= Math.max(l.abs ?? 0, (l.rel ?? 0) * Math.abs(ref), 1e-12 * Math.abs(ref));
  if (l.factor !== undefined) { const r = value / ref; return r > 0 && Math.max(r, 1 / r) <= l.factor; }
  return checkScalar(value, ref, l).pass;
}

/** The simple estimate of one target, or null. A target combined from others takes the same combination of their
 * estimates unless it brings its own; the hook is not asked for it (setups of version 0: the hook is asked first). */
export function simpleValue(l: Loaded, t: Target, params: Record<string, Value>, e: Engine, hook: Hook | null): number | null {
  const x = t.extract, v0 = l.setup.schema === 'amp-repro/0';
  if (x.kind === 'combine' && t.simple === undefined) {
    const own = v0 && hook?.simple ? direct() : null;
    if (own !== null) return own;
    if (v0) return null;
    const v = Object.entries(x.targets).map(([n, id]) => { const m = l.setup.targets.find((q) => q.id === id)!, s = simpleValue(l, m, m.params ?? {}, e, hook); return [n, s, m.unit] as const; });
    return v.some(([, s]) => s === null) ? null : evalNames(x.expr, Object.fromEntries(v.map(([n, s, u]) => [n, [s!, u] as const])), t.unit);
  }
  return direct();
  function direct(): number | null {
    if (t.simple === undefined && !hook?.simple) return null;
    const { spec } = buildModel(e, { dir: l.dir, model: t.model ?? l.setup.model, ...(t.study ?? l.setup.study ? { study: (t.study ?? l.setup.study)! } : {}), params: { ...l.setup.params, ...params }, set: { ...l.setup.set, ...t.set }, ...versionOf(l.setup) }, hook, { ids: [t.id], params, change: null });
    const scope = scopeOf(spec);
    const own = hook?.simple?.(t.id, Object.fromEntries([...scope].map(([k, v]) => [k, v.si])));
    return own ?? (t.simple === undefined ? null : evalNumber(t.simple, scope, t.unit));
  }
}
/** Problems of the simple estimates, found before the freeze: each one is computed, at every simulated point of a curve. */
export function simpleProblems(l: Loaded, e: Engine, hook: Hook | null): string[] {
  return l.setup.targets.flatMap((t) => (t.curve?.values ?? [null]).flatMap((x) => {
    try { const v = simpleValue(l, t, { ...t.params, ...(x === null ? {} : { [t.curve!.param]: x }) }, e, hook); if (v !== null && !Number.isFinite(v)) throw new Error('not a finite number'); return []; } catch (err) { return [`simple estimate of target '${t.id}': ${(err as Error).message}`]; }
  }).slice(0, 1));
}

export function compareTargets(l: Loaded, run: Batch['values'], key: { targets?: KeyTarget[] }, map: Record<string, KeyRef>, e: Engine, hook: Hook | null): Row[] {
  const rows: Row[] = [];
  for (const t of l.setup.targets) {
    const ref = map[t.id] ?? t.key, entry = ref ? keyEntry(key, ref) : null;
    const conv = (v: number): number => (ref?.unit ? toUnit(v, ref.unit, t.unit) : v);
    const model = t.model ?? l.setup.model;
    const add = (id: string, label: string, params: Record<string, Value>, reference: number | null, simulated: number | null, interpolated: boolean, note: string | null): void => {
      const s = simpleValue(l, t, params, e, hook), limit = t.limit ?? null, gated = !!ref && t.gated !== false;
      const err = (v: number | null): number | null => (v !== null && reference ? (100 * (v - reference)) / Math.abs(reference) : null);
      const ok = (v: number | null): boolean | null => (v !== null && reference !== null && limit ? within(v, reference, limit) : null);
      const basis = String(entry?.basis ?? 'measured');
      rows.push({
        id, label, unit: t.unit, params, study: t.study ?? l.setup.study ?? null, model: typeof model === 'string' ? model : null,
        reference, reference_kind: /^(measured|figure_read)/.test(basis) ? 'measured' : basis === 'paper_sim' ? 'simulated_by_authors' : 'computed', reference_uncertainty: entry?.uncertainty === undefined || ref?.expr !== undefined ? null : String(entry.uncertainty), uncertainty: t.uncertainty ?? null,
        simulated, interpolated, error_pct: err(simulated), limit, gated, status: simulated === null ? 'pending' : !gated ? 'info' : ok(simulated) ? 'pass' : 'fail',
        simple: s, simple_error_pct: err(s), simple_pass: ok(s), note: [t.note, note].filter(Boolean).join(' ') || null,
      });
    };
    if (!t.curve) { add(t.id, t.label, t.params ?? {}, ref ? conv(keyValue(key, ref, l.blind.targets)) : null, run[t.id]!.value, false, null); continue; }
    if (!ref) continue;
    const xs = t.curve.values, ys = xs.map((x) => run[pointId(t.id, x)]!.value);
    for (const [x, y] of keyRows(key, ref)) {
      const hit = xs.indexOf(x), v = hit >= 0 ? ys[hit]! : interpolate(xs, ys, x, t.curve.scale);
      add(`${t.id}_${x}`, `${t.label}, ${t.curve.param} = ${x}`, { ...t.params, [t.curve.param]: x }, conv(y), v, hit < 0 && v !== null,
        v === null ? `Not compared: outside the simulated range ${xs[0]} to ${xs.at(-1)}.` : hit < 0 ? 'Interpolated between simulated points.' : null);
    }
  }
  return rows;
}
