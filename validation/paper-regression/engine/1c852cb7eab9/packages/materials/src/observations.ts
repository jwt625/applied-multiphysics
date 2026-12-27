// SPDX-License-Identifier: GPL-3.0-or-later
// Checker for the observation, interface and source tables of materials/observations/ (format: FORMAT.md there).
// Pure: takes the files as {relative path: text}; reading from disk is in observations-node.ts. The solver never
// reads these tables.

import { PROPERTY_BY_NAME } from './properties.ts';
import { parseUnit, sameDim, type Unit } from './units.ts';

export type Severity = 'error' | 'warning';
export interface TableIssue { file: string; line: number; column?: string; severity: Severity; message: string }
export type Row = Record<string, string>;
export interface ParsedTable { header: string[]; rows: Array<{ line: number; cells: string[] }>; error?: string }

/** Columns after the condition columns are the same for observations and interface records. */
const TAIL = ['T_K', 'wavelength_um', 'frequency_Hz', 'conditions', 'method', 'basis', 'fitted_to', 'uncertainty', 'uncertainty_origin', 'source_id', 'locator', 'read_status', 'note'];
export const OBSERVATION_COLUMNS: readonly string[] = ['obs_id', 'material_id', 'form', 'process', 'thickness_um', 'property', 'component', 'value', 'unit', 'curve', ...TAIL];
/** Optional last column: rows of one model parameter set share its value; empty or N/A when the row is in no set. */
export const SET_COLUMN = 'set_id';
export const INTERFACE_COLUMNS: readonly string[] = ['obs_id', 'material_a', 'material_b', 'interlayer', 'interlayer_thickness_um', 'process', 'property', 'value', 'unit', 'curve', 'pressure_Pa', ...TAIL];
export const SOURCE_COLUMNS: readonly string[] = ['source_id', 'citation', 'doi_or_url', 'year', 'access', 'licence', 'read_status', 'read_date', 'note'];

export const INTERFACE_PROPERTIES: ReadonlyMap<string, string> = new Map([
  ['R_th_boundary', 'm^2*K/W'], ['R_th_contact', 'm^2*K/W'], ['R_th_joint', 'm^2*K/W'],
  ['W_ad', 'J/m^2'], ['G_c', 'J/m^2'], ['rho_c', 'ohm*m^2'],
]);

const FORMS = ['bulk', 'film', 'plated', 'cured', 'wafer', 'laminate', 'N/A'];
const BASES = ['measured', 'evaluated', 'datasheet', 'handbook', 'derived', 'fitted', 'calculated'];
const READ = ['primary_read', 'primary_abstract', 'secondary'];
const MAY_BE_EMPTY = new Set(['value', 'curve', 'note']);
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const ID = /^[a-z0-9][a-z0-9._-]*$/;

/** Number in plain or exponent notation, else null (N/A, empty and text give null). */
export function parseNumber(s: string): number | null {
  if (!NUMBER.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

/** Condition cell: number, [lo, hi] for `a..b`, 'N/A', or null when malformed. */
export function parseCondition(s: string): number | [number, number] | 'N/A' | null {
  if (s === 'N/A') return 'N/A';
  const parts = s.split('..');
  if (parts.length === 2) {
    const a = parseNumber((parts[0] as string).trim()), b = parseNumber((parts[1] as string).trim());
    return a !== null && b !== null && a <= b ? [a, b] : null;
  }
  return parseNumber(s);
}

/** CSV with double-quote quoting (RFC 4180); blank lines are skipped, cells are trimmed. */
export function parseCsv(text: string): ParsedTable {
  const rows: ParsedTable['rows'] = [];
  let cells: string[] = [], cell = '', quoted = false, line = 1, start = 1;
  const src = text.replace(/^\uFEFF/, '');
  const endRow = (): void => {
    cells.push(cell.trim());
    if (cells.length > 1 || cells[0] !== '') rows.push({ line: start, cells });
    cells = []; cell = '';
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i] as string;
    if (c === '\n') line++;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; }
    else if (c === ',') { cells.push(cell.trim()); cell = ''; }
    else if (c === '\n') { endRow(); start = line; }
    else if (c !== '\r') cell += c;
  }
  const error = quoted ? `quote opened in the row at line ${start} is never closed` : undefined;
  endRow();
  const header = rows.shift()?.cells ?? [];
  return error ? { header, rows, error } : { header, rows };
}

export const toRow = (header: readonly string[], cells: readonly string[]): Row => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']));

const unitOf = (s: string): Unit | null => { try { return parseUnit(s); } catch { return null; } };
// Emoji presentation, variation selector 16, pictographs and dingbats; not (c), (R), TM, arrows or Greek.
const EMOJI = /\p{Emoji_Presentation}|\uFE0F|[\u{1F000}-\u{1FAFF}]|[\u2600-\u27BF]/u;
const ABS_PATH = /(^|[^\w.])(\/(Users|home|private|tmp|var|Volumes|mnt|opt)\/|~\/|[A-Za-z]:\\|file:\/\/)/;

export interface CheckInput {
  /** Files by path relative to materials/observations/, with `/` separators. */
  files: ReadonlyMap<string, string>;
  /** Ids of the curated entries; an id outside this set gives a warning. */
  curatedIds: ReadonlySet<string>;
}

export function checkObservations({ files, curatedIds }: CheckInput): TableIssue[] {
  const issues: TableIssue[] = [];
  const obsIds = new Map<string, string>();
  const usedCurves = new Set<string>();

  const add = (file: string, line: number, column: string | undefined, message: string, severity: Severity = 'error'): void => {
    issues.push(column === undefined ? { file, line, severity, message } : { file, line, column, severity, message });
  };

  for (const [file, text] of files) {
    if (!file.endsWith('.csv')) continue;
    text.split('\n').forEach((l, i) => {
      if (EMOJI.test(l)) add(file, i + 1, undefined, 'emoji');
      if (ABS_PATH.test(l.replace(/https?:\/\/[^\s",]+/g, ''))) add(file, i + 1, undefined, 'absolute local path');
    });
  }

  /** Header and cell-count checks; returns the rows that can be read by column name. */
  function readTable(file: string, columns: readonly string[], optional: readonly string[] = []): Array<{ line: number; r: Row }> {
    const t = parseCsv(files.get(file) as string);
    if (t.error) add(file, 1, undefined, t.error);
    const missing = columns.filter((c) => !t.header.includes(c));
    if (missing.length) { add(file, 1, undefined, `missing columns: ${missing.join(', ')}`); return []; }
    if (new Set(t.header).size !== t.header.length) { add(file, 1, undefined, 'duplicate column names'); return []; }
    const extra = t.header.filter((c) => !columns.includes(c) && !optional.includes(c));
    if (extra.length) add(file, 1, undefined, `columns not in FORMAT.md: ${extra.join(', ')}`, 'warning');
    const out: Array<{ line: number; r: Row }> = [];
    for (const { line, cells } of t.rows) {
      if (cells.length !== t.header.length) { add(file, line, undefined, `${cells.length} cells, header has ${t.header.length} (quote cells that contain a comma)`); continue; }
      const r = toRow(t.header, cells);
      for (const c of columns) if (r[c] === '' && !MAY_BE_EMPTY.has(c)) add(file, line, c, 'empty; write N/A when missing');
      out.push({ line, r });
    }
    return out;
  }

  function checkCurve(file: string): void {
    const t = parseCsv(files.get(file) as string);
    if (t.error) add(file, 1, undefined, t.error);
    if (t.header.length < 2) add(file, 1, undefined, 'a curve needs two or more columns');
    if (t.header.every((h) => parseNumber(h) !== null)) add(file, 1, undefined, 'no header row with units');
    if (t.rows.length < 2) add(file, 1, undefined, 'a curve needs two or more points');
    for (const { line, cells } of t.rows) {
      if (cells.length !== t.header.length) add(file, line, undefined, `${cells.length} cells, header has ${t.header.length}`);
      else if (cells.some((c) => parseNumber(c) === null)) add(file, line, undefined, 'curve cells must be numbers');
    }
  }

  function checkSources(file: string): Map<string, Row> {
    const out = new Map<string, Row>();
    for (const { line, r } of readTable(file, SOURCE_COLUMNS)) {
      const id = r.source_id as string;
      if (out.has(id)) add(file, line, 'source_id', `duplicate source '${id}'`);
      out.set(id, r);
      if (r.year !== 'N/A' && !/^\d{4}$/.test(r.year as string)) add(file, line, 'year', `'${r.year}' is not a four-digit year or N/A`);
      if (!READ.includes(r.read_status as string)) add(file, line, 'read_status', `'${r.read_status}' is not one of ${READ.join(', ')}`);
      const d = r.read_date as string;
      if (d !== 'N/A' && !(/^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toJSON()?.startsWith(d))) add(file, line, 'read_date', `'${d}' is not an ISO date or N/A`);
    }
    return out;
  }

  /** Checks shared by observations and interface records. `prefix` is the obs_id part before `--<property>`. */
  function checkRow(file: string, line: number, r: Row, prefix: string, unitFor: (p: string) => string | undefined, warned: Set<string>): void {
    const err = (c: string, m: string): void => add(file, line, c, m);
    const warn = (c: string, m: string): void => add(file, line, c, m, 'warning');
    const id = r.obs_id as string, prop = r.property as string, curve = r.curve as string;
    if (obsIds.has(id)) err('obs_id', `duplicate id '${id}' (also in ${obsIds.get(id)})`);
    obsIds.set(id, file);
    const head = `${prefix}--${prop}--`;
    if (!(id.startsWith(head) && /^\d{3,}$/.test(id.slice(head.length)))) err('obs_id', `'${id}' should be ${head}NNN`);

    const unit = unitOf(r.unit as string), ref = unitFor(prop);
    if (ref === undefined) {
      if (!warned.has(prop)) warn('property', `new property name '${prop}'`);
      warned.add(prop);
      if (!unit) warn('unit', `unit '${r.unit}' does not parse`);
    } else if (!unit) err('unit', `unit '${r.unit}' does not parse`);
    else if (!sameDim(unit.dim, parseUnit(ref).dim)) err('unit', `unit '${r.unit}' has another dimension than ${prop} (${ref})`);
    else if (Math.abs(unit.factor / parseUnit(ref).factor - 1) > 1e-12 || unit.offset !== 0) warn('unit', `unit '${r.unit}' is not the SI unit ${ref}`);

    const hasCurve = curve !== '' && curve !== 'N/A';
    if (hasCurve) {
      if (r.value !== '' && r.value !== 'N/A') err('value', 'give a value or a curve, not both');
      // curves are stored beside the table: observations/curves/ or observations/interfaces/curves/
      const path = `${file.includes('/') ? file.slice(0, file.lastIndexOf('/') + 1) : ''}${curve}`;
      if (!/^curves\/[^/]+\.csv$/.test(curve)) err('curve', `'${curve}' should be curves/<obs_id>.csv`);
      else if (!files.has(path)) err('curve', `file '${curve}' not found`);
      else {
        usedCurves.add(path);
        if (curve !== `curves/${id}.csv`) warn('curve', `file is not named after its obs_id`);
      }
    } else if (r.value === 'N/A' || parseCondition(r.value as string) === null) err('value', `'${r.value}' is not a number or a range low..high, and no curve is given`);

    for (const c of ['thickness_um', 'interlayer_thickness_um']) {
      const v = r[c];
      if (v === undefined || v === '' || v === 'N/A') continue;
      const x = parseNumber(v);
      if (x === null || x <= 0) err(c, `'${v}' is not a positive number or N/A`);
    }
    for (const c of ['T_K', 'wavelength_um', 'frequency_Hz', 'pressure_Pa']) {
      const v = r[c];
      if (v === undefined || v === '') continue;
      const x = parseCondition(v);
      const lo = Array.isArray(x) ? x[0] : x;
      if (lo === null) err(c, `'${v}' is not a number, a range a..b or N/A`);
      else if (lo !== 'N/A' && (lo < 0 || (lo === 0 && c === 'wavelength_um'))) err(c, `'${v}' is out of range`);
    }

    if (!BASES.includes(r.basis as string)) err('basis', `'${r.basis}' is not one of ${BASES.join(', ')}`);
    if (r.basis === 'fitted' && r.fitted_to === 'N/A') err('fitted_to', 'a fitted value names what it was fitted to');
    const u = r.uncertainty as string, origin = r.uncertainty_origin as string;
    if (u !== 'N/A' && u !== '') {
      const x = parseNumber(u.replace(/\s*%$/, ''));
      if (x === null || x < 0) err('uncertainty', `'${u}' is not a number, a percentage or N/A`);
      if (origin === 'N/A') err('uncertainty_origin', 'uncertainty given without its origin');
    }
    if (origin !== '' && !['stated', 'reading', 'N/A'].includes(origin) && !origin.includes('estimate')) err('uncertainty_origin', `'${origin}' is not stated, reading, N/A or marked as estimate`);
    if (!READ.includes(r.read_status as string)) err('read_status', `'${r.read_status}' is not one of ${READ.join(', ')}`);
    if (r.locator === 'N/A') warn('locator', 'no page, table, figure or equation');
  }

  const isSources = (f: string): boolean => f.endsWith('.sources.csv');
  const sourcesOf = (f: string): string => f.replace(/\.csv$/, '.sources.csv');
  for (const file of files.keys()) {
    if (!file.endsWith('.csv')) continue;
    if (/^(interfaces\/)?curves\//.test(file)) { checkCurve(file); continue; }
    if (isSources(file)) {
      if (!files.has(file.replace(/\.sources\.csv$/, '.csv'))) { add(file, 1, undefined, 'no observation table for these sources', 'warning'); checkSources(file); }
      continue;
    }
    const isInterface = file.startsWith('interfaces/');
    const stem = file.replace(/^interfaces\//, '').replace(/\.csv$/, '');
    let sources = new Map<string, Row>();
    if (files.has(sourcesOf(file))) sources = checkSources(sourcesOf(file));
    else add(file, 1, undefined, `sources file ${sourcesOf(file)} not found`);
    const materials = isInterface ? stem.split('--') : [stem];
    if (isInterface && !(materials.length === 2 && (materials[0] as string) <= (materials[1] as string))) add(file, 1, undefined, 'file name should be <material_a>--<material_b>.csv in alphabetical order');
    for (const m of new Set(materials)) {
      if (!ID.test(m)) add(file, 1, undefined, `'${m}' is not a material id`);
      else if (!curatedIds.has(m)) add(file, 1, undefined, `material '${m}' has no curated entry`, 'warning');
    }

    const warned = new Set<string>(), used = new Set<string>(), sets = new Map<string, { line: number; n: number }>();
    for (const { line, r } of readTable(file, isInterface ? INTERFACE_COLUMNS : OBSERVATION_COLUMNS, isInterface ? [] : [SET_COLUMN])) {
      if (isInterface) {
        for (const [c, m] of [['material_a', materials[0]], ['material_b', materials[1]]] as const) if (r[c] !== m) add(file, line, c, `'${r[c]}' differs from the file name`);
        checkRow(file, line, r, stem, (p) => INTERFACE_PROPERTIES.get(p), warned);
      } else {
        if (r.material_id !== stem) add(file, line, 'material_id', `'${r.material_id}' differs from the file name`);
        if (!FORMS.includes(r.form as string)) add(file, line, 'form', `form '${r.form}' is not listed in FORMAT.md`, 'warning');
        checkRow(file, line, r, stem, (p) => PROPERTY_BY_NAME.get(p)?.unit, warned);
      }
      const set = isInterface ? undefined : r[SET_COLUMN];
      if (set && set !== 'N/A') sets.set(set, { line: sets.get(set)?.line ?? line, n: (sets.get(set)?.n ?? 0) + 1 });
      const s = sources.get(r.source_id as string);
      used.add(r.source_id as string);
      if (!s) add(file, line, 'source_id', `source '${r.source_id}' not in the sources file`);
      else if (r.read_status === 'primary_read' && s.read_status !== 'primary_read') add(file, line, 'read_status', `row says primary_read, source '${r.source_id}' says ${s.read_status}`, 'warning');
    }
    for (const [id, s] of sets) if (s.n === 1) add(file, s.line, SET_COLUMN, `set '${id}' has only this row`, 'warning');
    for (const id of sources.keys()) if (!used.has(id)) add(sourcesOf(file), 1, 'source_id', `source '${id}' is not used`, 'warning');
  }
  for (const file of files.keys()) if (/^(interfaces\/)?curves\/.*\.csv$/.test(file) && !usedCurves.has(file)) add(file, 1, undefined, 'curve is not used by any row', 'warning');
  return issues;
}
