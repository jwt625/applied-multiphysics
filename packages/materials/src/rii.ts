// SPDX-License-Identifier: GPL-3.0-or-later
// Turns one entry (YAML text) of the refractiveindex.info database (CC0 1.0) into rows and curves of
// materials/observations/. Pure: reading and writing files is in scripts/import-rii.ts.
// What the entry does not state is N/A; what we add (form, basis, flags) comes from the entry list.

import { createHash } from 'node:crypto';
import { parse } from 'yaml';
import { OBSERVATION_COLUMNS, SOURCE_COLUMNS, type Row } from './observations.ts';

/** Our additions to one database entry. */
export interface RiiEntry {
  /** Path below database/data/, without .yml. */
  entry: string;
  source_id: string;
  form?: string;
  process?: string;
  basis?: string;
  fitted_to?: string;
  /** Only when the entry's own temperature is missing or wrong; give the reason. */
  T_K?: number;
  T_reason?: string;
  /** Thickness given only in the entry's comment. */
  thickness_um?: number;
  /** Replaces a DOI that is damaged in the entry; give the reason. */
  doi?: string;
  doi_reason?: string;
  /** Damaged data lines, exactly as in the entry, left out; give the reason. */
  drop?: string[];
  drop_reason?: string;
  /** Stated uncertainty of n, with its remark. */
  uncertainty_n?: string;
  duplicate_of?: string;
  rights?: string;
  note?: string;
}
export interface RiiMaterial { id: string; entries: RiiEntry[] }
export interface RiiList {
  commit: string; commit_date: string; archive_sha256: string; read_date: string;
  /** Kept wavelength window, um. */
  window_um: [number, number];
  materials: RiiMaterial[];
}
export interface RiiBlock { type: string; range: [number, number]; quantities: Array<{ property: 'n' | 'kappa'; points: Array<[string, string]> }>; formula?: { number: number; text: string; coefficients: number[] } }
export interface RiiParsed {
  citation: string; doi: string | null; year: string; comments: string; T_K: number | null; roomTemperature: boolean;
  thickness_um: string; substrate: string | null; direction: string | null; blocks: RiiBlock[]; sha256: string;
}

export const FORMULA_TEXT: Readonly<Record<number, string>> = {
  1: 'n^2 = 1 + C1 + sum C(2i) L^2/(L^2 - C(2i+1)^2)',
  2: 'n^2 = 1 + C1 + sum C(2i) L^2/(L^2 - C(2i+1))',
  4: 'n^2 = C1 + C2 L^C3/(L^2 - C4^C5) + C6 L^C7/(L^2 - C8^C9) + C10 L^C11 + ...',
  5: 'n = C1 + sum C(2i) L^C(2i+1)',
  7: 'n = C1 + C2/(L^2 - 0.028) + C3/(L^2 - 0.028)^2 + C4 L^2 + C5 L^4 + C6 L^6',
};

/** Index from a database formula (database/doc/Dispersion formulas.pdf, 2014-06-29) at wavelength L in um. */
export function riiFormula(num: number, c: readonly number[], L: number): number {
  const C = (i: number): number => c[i - 1] ?? 0;
  const L2 = L * L;
  let s = C(1);
  switch (num) {
    case 1: for (let i = 2; i <= c.length; i += 2) s += C(i) * L2 / (L2 - C(i + 1) ** 2); s += 1; break;
    case 2: for (let i = 2; i <= c.length; i += 2) s += C(i) * L2 / (L2 - C(i + 1)); s += 1; break;
    case 4:
      for (const i of [2, 6]) if (C(i) !== 0) s += C(i) * L ** C(i + 1) / (L2 - C(i + 2) ** C(i + 3));
      for (let i = 10; i <= c.length; i += 2) s += C(i) * L ** C(i + 1);
      break;
    case 5: for (let i = 2; i <= c.length; i += 2) s += C(i) * L ** C(i + 1); return s;
    case 7: { const q = 1 / (L2 - 0.028); return s + C(2) * q + C(3) * q * q + C(4) * L2 + C(5) * L2 ** 2 + C(6) * L2 ** 3; }
    default: throw new Error(`formula ${num} is not implemented`);
  }
  if (!(s > 0)) throw new Error(`formula ${num}: n^2 = ${s} at ${L} um`);
  return Math.sqrt(s);
}

/** Wavelengths for a formula: 121 points evenly spaced in log(wavelength) and common laser lines, all inside [lo, hi]. */
export function formulaGrid(lo: number, hi: number): number[] {
  const N = 120, g = Array.from({ length: N + 1 }, (_, i) => i === 0 ? lo : i === N ? hi : Number((lo * (hi / lo) ** (i / N)).toPrecision(5)));
  return [...new Set([...g, 0.6328, 0.78, 0.85, 1.064, 1.31, 1.55])].filter((x) => x >= lo && x <= hi).sort((a, b) => a - b);
}

/** Database text (HTML and Unicode signs) to plain text on one line. */
export function plainText(s: string): string {
  return s.replace(/<br\s*\/?>/g, ' ').replace(/<sup>(.*?)<\/sup>/g, '^$1').replace(/<\/?(a|i|b|sub|p)\b[^>]*>/g, '')
    .replaceAll('\u00d7', ' x ').replace(/[\u2212\u2013\u2010]/g, '-').replaceAll('\u00b0', '').replace(/[\u00b5\u03bc]/g, 'u')
    .replaceAll('\u2264', '<=').replace(/\s+/g, ' ').trim();
}

const num = (s: string, what: string): number => { const v = Number(s); if (s === '' || !Number.isFinite(v)) throw new Error(`${what}: '${s}' is not a number`); return v; };
const DEPOSITED = /deposit|evaporat|sputter|substrate temperature|prepared/i;

export function parseRii(text: string, drop: readonly string[] = []): RiiParsed {
  const d = parse(text) as { REFERENCES?: string; COMMENTS?: string; NOTES?: string; CONDITIONS?: Record<string, unknown>; DATA: Array<Record<string, unknown>> };
  const refs = String(d.REFERENCES ?? ''), raw = String(d.COMMENTS ?? d.NOTES ?? '');
  const cond = d.CONDITIONS ?? {}, comments = plainText(raw).replace(/\.$/, ''), citation = plainText(refs);
  // Temperature: CONDITIONS first; a temperature in the comment must agree. Deposition temperatures are not used.
  const said: number[] = [];
  if (!DEPOSITED.test(raw)) {
    for (const m of raw.matchAll(/(-?\d+(?:\.\d+)?)\s*\u00b0\s*C\b/g)) said.push(Number(m[1]) + 273.15);
    for (const m of raw.matchAll(/(\d+(?:\.\d+)?)\s*K\b/g)) said.push(Number(m[1]));
  }
  let T: number | null = cond.temperature === undefined ? null : num(String(cond.temperature), 'CONDITIONS.temperature');
  if (T !== null && said.some((x) => Math.abs(x - (T as number)) > 1)) throw new Error(`temperature ${T} in CONDITIONS, ${said.join(', ')} K in the comment`);
  if (T === null && said.length) {
    if (Math.max(...said) - Math.min(...said) > 1) throw new Error(`several temperatures in the comment: ${said.join(', ')} K`);
    T = said.at(-1) as number;
  }
  const blocks = d.DATA.map((b): RiiBlock => {
    const type = String(b.type), f = /^formula (\d+)$/.exec(type);
    if (f) {
      const [lo, hi] = String(b.wavelength_range).trim().split(/\s+/).map((s) => num(s, 'wavelength_range')) as [number, number];
      const coefficients = String(b.coefficients).trim().split(/\s+/).map((s) => num(s, 'coefficients'));
      const n = Number(f[1]), form = FORMULA_TEXT[n];
      if (!form) throw new Error(`formula ${n} is not implemented`);
      return { type, range: [lo, hi], quantities: [], formula: { number: n, text: form, coefficients } };
    }
    const cols = { 'tabulated n': ['n'], 'tabulated k': ['kappa'], 'tabulated nk': ['n', 'kappa'] }[type] as Array<'n' | 'kappa'> | undefined;
    if (!cols) throw new Error(`data type '${type}' is not known`);
    const rows = String(b.data).trim().split('\n').map((l) => l.trim()).filter((l) => !drop.includes(l)).map((l) => l.split(/\s+/));
    let last = 0;
    for (const r of rows) {
      if (r.length !== cols.length + 1) throw new Error(`${type}: row '${r.join(' ')}'`);
      r.forEach((c) => num(c, type));
      if (Number(r[0]) <= last) throw new Error(`${type}: wavelength ${r[0]} does not increase`);
      last = Number(r[0]);
    }
    return { type, range: [Number(rows[0]?.[0]), last], quantities: cols.map((property, i) => ({ property, points: rows.map((r): [string, string] => [r[0] as string, r[i + 1] as string]) })) };
  });
  const t = cond.film_thickness, doi = /doi\.org\/(10\.[^"\s<>]+)/.exec(refs)?.[1];
  return {
    citation, comments, blocks,
    doi: doi ? decodeURIComponent(doi) : null,
    year: /\((\d{4})\)/.exec(citation)?.[1] ?? 'N/A',
    T_K: T === null ? null : Number(T.toFixed(2)), roomTemperature: /room temp/i.test(raw),
    thickness_um: t === undefined ? 'N/A' : String(Number((num(String(t), 'film_thickness') * 1e6).toPrecision(6))),
    substrate: cond.substrate === undefined ? null : String(cond.substrate), direction: cond.direction === undefined ? null : String(cond.direction),
    sha256: createHash('sha256').update(text).digest('hex'),
  };
}

export interface RiiTables { observations: Row[]; sources: Row[]; curves: Map<string, string> }

/** Rows and curves of one material; `read` gives the text of an entry. Entries are numbered in list order: append only. */
export function riiTables(m: RiiMaterial, list: Pick<RiiList, 'commit' | 'read_date' | 'window_um'>, read: (entry: string) => string): RiiTables {
  const out: RiiTables = { observations: [], sources: [], curves: new Map() }, count = { n: 0, kappa: 0 };
  const [w0, w1] = list.window_um;
  for (const e of m.entries) {
    const p = (() => { try { return parseRii(read(e.entry), e.drop); } catch (err) { throw new Error(`${e.entry}: ${(err as Error).message}`); } })();
    const doi = e.doi ?? p.doi;
    for (const [v, why, k] of [[e.T_K, e.T_reason, 'T_K'], [e.doi, e.doi_reason, 'doi'], [e.drop, e.drop_reason, 'a data line']] as const) if (v !== undefined && !why) throw new Error(`${e.entry}: ${k} is replaced without a reason`);
    out.sources.push({
      source_id: e.source_id, citation: p.citation, doi_or_url: doi ?? 'N/A', year: p.year, access: 'data open; paper not read',
      licence: 'database entry CC0 1.0', read_status: 'secondary', read_date: list.read_date,
      note: [`primary not read, taken from refractiveindex.info: database/data/${e.entry}.yml at commit ${list.commit}, sha256 ${p.sha256}`, e.doi_reason, e.rights && `origin of the data: ${e.rights}`].filter(Boolean).join('; '),
    });
    p.blocks.forEach((b, i) => {
      const lo = Math.max(b.range[0], w0), hi = Math.min(b.range[1], w1);
      const quantities = b.formula
        ? [{ property: 'n' as const, points: formulaGrid(lo, hi).map((x): [string, string] => [String(x), String(Number(riiFormula((b.formula as { number: number }).number, (b.formula as { coefficients: number[] }).coefficients, x).toPrecision(7)))]) }]
        : b.quantities.map((q) => ({ property: q.property, points: q.points.filter(([x]) => Number(x) >= w0 && Number(x) <= w1) }));
      for (const { property, points } of quantities) {
        if (points.length < 2) throw new Error(`${e.entry}: fewer than two points of ${property} inside ${w0} to ${w1} um`);
        const id = `${m.id}--${property}--${String(++count[property]).padStart(3, '0')}`, curve = `curves/${id}.csv`;
        out.curves.set(curve, `wavelength_um,${property}\n${points.map((q) => q.join(',')).join('\n')}\n`);
        const first = points[0] as [string, string], last = points.at(-1) as [string, string], un = property === 'n' ? e.uncertainty_n : undefined;
        const conditions = [
          p.comments, p.substrate && !p.comments.includes(p.substrate) && `substrate ${p.substrate}`,
          e.T_K === undefined && p.T_K === null && !p.roomTemperature && 'temperature not stated',
          property === 'n' && 'air or vacuum index not stated',
          b.formula && `${b.type}: ${b.formula.text}, L in um; C1.. = ${b.formula.coefficients.join(' ')}; stated range ${b.range[0]} to ${b.range[1]} um`,
        ].filter(Boolean).join('; ');
        const zeros = property === 'kappa' ? points.filter((q) => Number(q[1]) === 0).length : 0;
        const row: Row = {
          obs_id: id, material_id: m.id, form: e.form ?? 'N/A', process: e.process ?? 'N/A', thickness_um: String(e.thickness_um ?? p.thickness_um), property,
          component: p.direction ?? 'N/A', value: '', unit: '1', curve, T_K: String(e.T_K ?? p.T_K ?? 'N/A'),
          wavelength_um: `${Number(first[0])}..${Number(last[0])}`, frequency_Hz: 'N/A', conditions, method: 'N/A',
          basis: b.formula ? 'fitted' : e.basis ?? 'measured', fitted_to: b.formula || e.basis === 'fitted' ? e.fitted_to ?? 'not stated in the database entry' : 'N/A',
          uncertainty: un ?? 'N/A', uncertainty_origin: un ? 'stated' : 'N/A', source_id: e.source_id,
          locator: `refractiveindex.info ${e.entry}.yml, data block ${i + 1} (${b.type})`, read_status: 'secondary',
          note: [e.duplicate_of && `DUPLICATE: ${e.duplicate_of}`, e.T_reason, e.drop_reason, b.formula && `curve evaluated here at ${points.length} wavelengths`,
            (b.range[0] < w0 || b.range[1] > w1) && `entry spans ${b.range[0]} to ${b.range[1]} um, kept ${w0} to ${w1} um`,
            zeros > 0 && `k is 0 at ${zeros} of ${points.length} points: not a measured loss`, property === 'kappa' && !zeros && e.basis === 'fitted' && 'small k is model output, not a measured loss', e.note].filter(Boolean).join('; '),
        };
        out.observations.push(row);
      }
    });
  }
  return out;
}

const cell = (s: string): string => /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
const csv = (columns: readonly string[], rows: readonly Row[]): string => [columns, ...rows.map((r) => columns.map((c) => cell(r[c] ?? '')))].map((l) => l.join(',')).join('\n') + '\n';
export const observationsCsv = (rows: readonly Row[]): string => csv(OBSERVATION_COLUMNS, rows);
export const sourcesCsv = (rows: readonly Row[]): string => csv(SOURCE_COLUMNS, rows);
