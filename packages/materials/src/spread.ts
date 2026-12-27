// SPDX-License-Identifier: GPL-3.0-or-later
// Spread of the published observations per material, property, form and component, with the curated default beside it.
// Only values at comparable temperature, wavelength and frequency are put together; a group that cannot be compared
// says why. Curves are read by linear interpolation inside their span and never extrapolated.

import type { Library, EvalOptions } from './library.ts';
import type { Leaf } from './schema.ts';
import { PROPERTY_BY_NAME } from './properties.ts';
import { parseUnit, toSI, fromSI } from './units.ts';
import { parseCsv, parseCondition, parseNumber, toRow, SET_COLUMN, type Row } from './observations.ts';
import { FRESH } from '@amp/spec/fresh';

type Axis = 'T_K' | 'wavelength_um' | 'frequency_Hz';
const AXES: readonly Axis[] = ['T_K', 'wavelength_um', 'frequency_Hz'];
type Cond = number | [number, number] | 'N/A';
type Conds = Record<Axis, Cond>;

/** Largest span of one comparison group (reporting choices, not physical data). */
export const COMPARABLE = { T_K: 10, wavelength_rel: 0.01, frequency_factor: 2 } as const;
/** Where a curve is read when no single value of the same quantity sets the conditions. */
export const CURVE_READ_AT: Partial<Record<Axis, number>> = { T_K: 300, wavelength_um: 1.55 };

/** Forms kept under their own id, and the curated entry of the base material to show beside them (never as their default). */
export const OTHER_FORM: ReadonlyMap<string, string> = new Map([['copper-plated', 'copper']]);

const OPTICAL = new Set(['n', 'kappa', 'dndT', 'p_pe', 'r_eo']);
const NEEDS_FREQUENCY = new Set(['eps_r', 'tan_delta']);
const NO_FREQUENCY = new Set(['rho', 'k', 'cp', 'alpha', 'Tg', 'tcr', 'n', 'kappa', 'dndT', 'p_pe']);
/** Does the axis split groups for this property, and must it be stated for a comparison? Unknown names: all axes split. */
const splits = (p: string, a: Axis): boolean => a === 'T_K' ? p !== 'Tg' : a === 'wavelength_um' ? OPTICAL.has(p) || !PROPERTY_BY_NAME.has(p) : !NO_FREQUENCY.has(p);
const required = (p: string, a: Axis): boolean => a === 'T_K' ? p !== 'Tg' : a === 'wavelength_um' ? OPTICAL.has(p) : NEEDS_FREQUENCY.has(p);

const within = (a: Axis, lo: number, hi: number): boolean =>
  a === 'T_K' ? hi - lo <= COMPARABLE.T_K + 1e-9 : a === 'wavelength_um' ? hi <= lo * (1 + COMPARABLE.wavelength_rel) + 1e-12 : hi <= lo * COMPARABLE.frequency_factor;
const near = (a: Axis, x: number, y: number): boolean => within(a, Math.min(x, y), Math.max(x, y));
const same = (a: Axis, x: Cond, y: Cond): boolean =>
  Array.isArray(x) ? Array.isArray(y) && near(a, x[0], y[0]) && near(a, x[1], y[1])
    : typeof x === 'number' ? typeof y === 'number' && near(a, x, y) : x === y;

export function median(v: readonly number[]): number {
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] as number : ((s[m - 1] as number) + (s[m] as number)) / 2;
}

/** value: [low, high], equal for a single number; a range printed by the source has low < high. */
interface Obs { row: Row; at: Conds; value?: [number, number]; curve?: { axis: Axis; xs: number[]; ys: number[] } }
interface Group { at: Conds; members: Array<{ row: Row; value: [number, number] }> }

export interface SpreadRow {
  material: string; property: string; form: string; component: string;
  T_K: string; wavelength_um: string; frequency_Hz: string;
  /** n: single values (and curves read at the conditions); n_ranges: ranges given by the source. */
  n: number; n_ranges: number; n_sources: number; n_processes: number; thickness_um: string;
  min: number | null; median: number | null; max: number | null; unit: string;
  default: number | null;
  /** Default of another form of the same material, from the entry named in other_form. */
  other_form: string; other_form_default: number | null; note: string;
}
export const SPREAD_COLUMNS: ReadonlyArray<keyof SpreadRow> = ['material', 'property', 'form', 'component', 'T_K', 'wavelength_um', 'frequency_Hz', 'n', 'n_ranges', 'n_sources', 'n_processes', 'thickness_um', 'min', 'median', 'max', 'unit', 'default', 'other_form', 'other_form_default', 'note'];

/** Split along one axis: repeatedly take the window that holds the most values. */
function splitAxis(items: Obs[], a: Axis): Obs[][] {
  const out: Obs[][] = [];
  let nums = items.filter((o) => typeof o.at[a] === 'number').sort((p, q) => (p.at[a] as number) - (q.at[a] as number));
  while (nums.length) {
    let best: Obs[] = [];
    for (const s of nums) {
      const w = nums.filter((o) => (o.at[a] as number) >= (s.at[a] as number) && within(a, s.at[a] as number, o.at[a] as number));
      if (w.length > best.length) best = w;
    }
    out.push(best);
    nums = nums.filter((o) => !best.includes(o));
  }
  for (const o of items.filter((i) => typeof i.at[a] !== 'number')) {
    const g = out.find((h) => same(a, (h[0] as Obs).at[a], o.at[a]));
    if (g) g.push(o); else out.push([o]);
  }
  return out;
}

const representative = (items: Obs[], a: Axis): Cond => {
  const first = (items[0] as Obs).at[a];
  return typeof first === 'number' ? median(items.map((o) => o.at[a] as number)) : first;
};

function readCurve(files: ReadonlyMap<string, string>, r: Row): Obs['curve'] | string {
  const text = files.get(r.curve as string);
  if (text === undefined) return 'curve file not found';
  const t = parseCsv(text);
  const axis = AXES.find((a) => t.header.includes(a));
  if (!axis) return 'curve is not against T_K, wavelength_um or frequency_Hz';
  if (!splits(r.property as string, axis)) return `curve is against ${axis}`;
  const others = t.header.filter((h) => !(AXES as readonly string[]).includes(h));
  const named = others.filter((h) => h === r.property || h.startsWith(`${r.property}_`));
  const col = others.length === 1 ? others[0] : named.length === 1 ? named[0] : undefined;
  if (col === undefined || AXES.filter((a) => t.header.includes(a)).length > 1) return 'curve has several columns and the value column is not clear';
  const i = t.header.indexOf(axis), j = t.header.indexOf(col);
  const pts = t.rows.map((q) => [parseNumber(q.cells[i] ?? ''), parseNumber(q.cells[j] ?? '')]);
  if (pts.length < 2 || pts.some(([x, y]) => x === null || y === null)) return 'curve has missing or non-numeric cells';
  const p = (pts as Array<[number, number]>).sort((u, v) => u[0] - v[0]);
  return { axis, xs: p.map((q) => q[0]), ys: p.map((q) => q[1]) };
}

/** Linear interpolation; a point just outside the span (within the comparison window) takes the end value. */
function readAt(c: NonNullable<Obs['curve']>, x: number): number | null {
  const n = c.xs.length, lo = c.xs[0] as number, hi = c.xs[n - 1] as number;
  if (x <= lo) return near(c.axis, x, lo) ? c.ys[0] as number : null;
  if (x >= hi) return near(c.axis, x, hi) ? c.ys[n - 1] as number : null;
  const i = c.xs.findIndex((v) => v > x) - 1;
  const x0 = c.xs[i] as number, y0 = c.ys[i] as number;
  return y0 + (x - x0) / ((c.xs[i + 1] as number) - x0) * ((c.ys[i + 1] as number) - y0);
}

const LEAF_AXIS = { T_K: ['T', 'K', 1], wavelength_um: ['lambda', 'm', 1e-6], frequency_Hz: ['f', 'Hz', 1] } as const;

/** Range over which the curated leaf is stated, in the table's axis unit. */
function leafRange(l: Leaf, a: Axis): [number, number] | null {
  const [v] = LEAF_AXIS[a];
  const si = LEAF_AXIS[a][2];
  const out = (r: readonly [number, number], unit: string): [number, number] => [toSI(r[0], parseUnit(unit)) / si, toSI(r[1], parseUnit(unit)) / si];
  if (l.table?.x === v) return out([l.table.xs[0] as number, l.table.xs.at(-1) as number], l.table.x_unit);
  const f = l.fit?.vars.find((q) => q.name === v);
  if (f) return out(f.range, f.unit);
  const e = l.valid?.[v];
  return e && 'unit' in e ? out(e.range, e.unit) : null;
}

function curatedDefault(lib: Library, material: string, prop: string, component: string, at: Conds): { value: number | null; notes: string[] } {
  const leaf = lib.get(material)?.properties[prop];
  if (!lib.get(material)) return { value: null, notes: ['no curated entry'] };
  const fallback = prop === 'sigma' && !leaf ? lib.get(material)?.properties.rho_e : undefined;
  const src = leaf ?? fallback;
  if (!src) return { value: null, notes: ['no curated value'] };
  if (src.value === 'N/A') return { value: null, notes: ['curated value is N/A'] };
  const notes: string[] = [], opts: EvalOptions = {};
  for (const a of AXES) {
    if (!splits(prop, a)) continue;
    const x = at[a], r = leafRange(src, a), key = LEAF_AXIS[a][0];
    if (Array.isArray(x)) return { value: null, notes: [`default not evaluated over a ${a} range`] };
    if (typeof x !== 'number') continue;
    // the default may be stated at 25 C and the group sit at 300 K: comparable, so use the nearest stated condition
    const q = r ? Math.min(Math.max(x, r[0]), r[1]) : x;
    if (!near(a, x, q)) return { value: null, notes: [`default is stated for ${a} ${fmt(r?.[0] ?? NaN)}..${fmt(r?.[1] ?? NaN)} only`] };
    if (!r) notes.push(`default states no ${a}`);
    opts[key] = q * LEAF_AXIS[a][2];
  }
  if (src.tensor) {
    if (!(component in src.tensor.components)) return { value: null, notes: [`default is a tensor (${Object.keys(src.tensor.components).join(', ')})`] };
    opts.component = component;
  } else if (component !== 'N/A' && component !== 'iso') notes.push('default is a scalar');
  try {
    return { ...FRESH, value: lib.getProperty(material, prop, opts).value as number, notes };
  } catch (e) {
    return { value: null, notes: [`default not evaluated: ${(e as Error).message}`] };
  }
}

const fmt = (v: number): string => String(Number(v.toPrecision(6)));
const condText = (c: Cond): string => typeof c === 'number' ? fmt(c) : Array.isArray(c) ? `${fmt(c[0])}..${fmt(c[1])}` : c;

export interface SpreadReport {
  rows: SpreadRow[];
  /** Rows of model parameter sets (set_id): single coefficients are not comparable, so they are skipped and counted. */
  skippedSets: { rows: number; sets: number };
  notCompared: Array<{ obs_id: string; reason: string }>;
}

export function spreadReport(files: ReadonlyMap<string, string>, lib: Library): SpreadReport {
  const rows: SpreadRow[] = [], notCompared: SpreadReport['notCompared'] = [];
  const setIds = new Set<string>();
  let setRows = 0;
  const sets = new Map<string, { unit: string; obs: Obs[] }>();
  for (const [file, text] of files) {
    if (file.includes('/') || file.endsWith('.sources.csv')) continue;
    const t = parseCsv(text);
    for (const { line, cells } of t.rows) {
      const row = toRow(t.header, cells), prop = row.property ?? '';
      const skip = (reason: string): void => { notCompared.push({ obs_id: row.obs_id || `${file} line ${line}`, reason }); };
      if (cells.length !== t.header.length) { skip('row does not match the header'); continue; }
      const setId = row[SET_COLUMN];
      if (setId && setId !== 'N/A') { setRows++; setIds.add(`${file} ${setId}`); continue; }
      const def = PROPERTY_BY_NAME.get(prop);
      let unit = row.unit ?? '', conv = (v: number): number => v;
      if (def) {
        try {
          const u = parseUnit(unit), ref = parseUnit(def.unit);
          if (u.dim.some((d, i) => Math.abs(d - (ref.dim[i] ?? 0)) > 1e-9)) { skip('unit has the wrong dimension'); continue; }
          conv = (v) => fromSI(toSI(v, u), ref);
          unit = def.unit;
        } catch { skip('unit does not parse'); continue; }
      }
      const at = {} as Conds;
      let bad = '';
      for (const a of AXES) {
        const c = parseCondition(row[a] ?? '');
        if (c === null) bad = `${a} is not readable`;
        // a range narrower than the comparison window counts as one condition
        else at[a] = Array.isArray(c) && near(a, c[0], c[1]) ? (c[0] + c[1]) / 2 : c;
      }
      if (bad) { skip(bad); continue; }
      const o: Obs = { row, at };
      if (row.curve && row.curve !== 'N/A') {
        const c = readCurve(files, row);
        if (typeof c === 'string' || !c) { skip(c || 'curve not readable'); continue; }
        o.curve = { ...c, ys: c.ys.map(conv) };
      } else {
        const v = parseCondition(row.value ?? '');
        if (v === null || v === 'N/A') { skip('value is not a number or a range'); continue; }
        o.value = Array.isArray(v) ? [conv(v[0]), conv(v[1])] : [conv(v), conv(v)];
      }
      const key = JSON.stringify([row.material_id, prop, row.form, row.component, unit]);
      const s = sets.get(key) ?? { unit, obs: [] };
      s.obs.push(o);
      sets.set(key, s);
    }
  }

  for (const key of [...sets.keys()].sort()) {
    const { unit, obs } = sets.get(key) as { unit: string; obs: Obs[] };
    const [material, prop, form, component] = JSON.parse(key) as [string, string, string, string];
    const axes = AXES.filter((a) => splits(prop, a));
    let parts: Obs[][] = [obs.filter((o) => !o.curve)].filter((p) => p.length);
    for (const a of axes) parts = parts.flatMap((p) => splitAxis(p, a));
    const groups: Group[] = parts.map((p) => ({
      at: Object.fromEntries(AXES.map((a) => [a, axes.includes(a) ? representative(p, a) : 'N/A'])) as Conds,
      members: p.map((o) => ({ row: o.row, value: o.value as [number, number] })),
    }));
    for (const o of obs) {
      if (!o.curve) continue;
      const c = o.curve;
      const matches = (g: Group): number | null => typeof g.at[c.axis] === 'number' && axes.every((a) => a === c.axis || same(a, g.at[a], o.at[a])) ? readAt(c, g.at[c.axis] as number) : null;
      let joined = false;
      for (const g of groups) {
        const v = matches(g);
        if (v !== null) { g.members.push({ row: o.row, value: [v, v] }); joined = true; }
      }
      if (joined) continue;
      const lo = c.xs[0] as number, hi = c.xs.at(-1) as number, ref = CURVE_READ_AT[c.axis];
      const x = ref !== undefined && ref >= lo && ref <= hi ? ref : (lo + hi) / 2;
      const at = Object.fromEntries(AXES.map((a) => [a, a === c.axis ? x : axes.includes(a) ? o.at[a] : 'N/A'])) as Conds;
      const y = readAt(c, x) as number;
      groups.push({ at, members: [{ row: o.row, value: [y, y] }] });
    }
    for (const g of groups) {
      const v = g.members.map((m) => m.value), notes: string[] = [];
      const singles = v.filter(([lo, hi]) => lo === hi).map(([lo]) => lo);
      const distinct = (c: string): Set<string> => new Set(g.members.map((m) => m.row[c] ?? '').filter((x) => x !== '' && x !== 'N/A'));
      const unstated = axes.filter((a) => required(prop, a) && g.at[a] === 'N/A');
      if (unstated.length) notes.push(`cannot compare: ${unstated.join(', ')} not stated`);
      if (v.length === 1) notes.push('one observation');
      const show = v.length === 1 || !unstated.length;
      const d = curatedDefault(lib, material, prop, component, g.at);
      const other = OTHER_FORM.get(material);
      const od = other === undefined ? undefined : curatedDefault(lib, other, prop, component, g.at);
      if (other !== undefined && od) notes.push(...od.notes.map((s) => `${other}: ${s}`));
      if (unstated.length && d.value !== null) notes.push('default shown without matching conditions');
      const th = [...distinct('thickness_um')].map(Number).sort((a, b) => a - b);
      rows.push({
        material, property: prop, form, component,
        T_K: condText(g.at.T_K), wavelength_um: condText(g.at.wavelength_um), frequency_Hz: condText(g.at.frequency_Hz),
        n: singles.length, n_ranges: v.length - singles.length, n_sources: distinct('source_id').size, n_processes: distinct('process').size,
        thickness_um: th.length === 0 ? 'N/A' : th.length === 1 ? fmt(th[0] as number) : `${fmt(th[0] as number)}..${fmt(th.at(-1) as number)}`,
        min: show ? Math.min(...v.map((x) => x[0])) : null, median: show && singles.length ? median(singles) : null, max: show ? Math.max(...v.map((x) => x[1])) : null,
        unit, default: d.value, other_form: other ?? 'N/A', other_form_default: od?.value ?? null, note: [...notes, ...d.notes].join('; '),
      });
    }
  }
  return { rows, skippedSets: { rows: setRows, sets: setIds.size }, notCompared };
}

const csvCell = (s: string): string => /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;

export function spreadCsv(r: SpreadReport): string {
  const cell = (v: string | number | null): string => v === null ? 'N/A' : typeof v === 'number' ? fmt(v) : csvCell(v);
  return [SPREAD_COLUMNS.join(','), ...r.rows.map((x) => SPREAD_COLUMNS.map((c) => cell(x[c])).join(','))].join('\n');
}
