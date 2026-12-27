// SPDX-License-Identifier: GPL-3.0-or-later
// The setup file of one paper reproduction (`amp-repro/1`): what to solve, what to read from it, and the limits, all
// written before the measured values are looked at. Guide: DevLog/research/paper-pool/HOWTO-reproduce.md.

import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { parse } from 'yaml';
import { REPO_ROOT, isInside } from '../node-io.ts';
import type { ConstTerm } from '../loader.ts';

export type Value = number | string;
export type ModelRef = string | Record<string, unknown>;   // file (sims/<id>.yaml) or a model written in the setup
/** `side`: one-sided. The result must not be above (`below`) or below (`above`) the measured value, by more than rel or
 * abs when one is given. */
export interface Limit { rel?: number; abs?: number; factor?: number; side?: 'below' | 'above' }
/** Place of one measured value in the key file. No value is written here. `mean`: average over these rows; a list of
 * columns: average over these cells; `nth`: one of several rows with the same name, from 0, lowest value first.
 * `expr` with `of`: a value derived from several places, e.g. {target: 0, expr: b - a, of: {a: {at: 1}, b: {at: 2}}};
 * numbers as written in the key, places in entry `target` unless they name another, `unit` is that of the result. */
export interface KeyRef { target: number; at?: Value; nth?: number; mean?: Value[]; column?: number | number[]; unit?: string; expr?: string; of?: Record<string, Omit<KeyRef, 'target' | 'expr' | 'of'> & { target?: number }> }
export interface ModeChoice {
  /** rule of rankModes (@amp/post); numbers may be expressions in the model parameters */
  rule: { kind: 'swept-volume'; boundaries: string[] } | { kind: 'pattern'; pattern: Record<string, string>; domains?: string[] }
    | { kind: 'energy-share'; domains: string[] } | { kind: 'value'; order: 'highest' | 'lowest' | 'nearest'; target?: Value };
  where?: Array<{ scalar: string; min?: number; max?: number }>;
  range?: { min?: Value; max?: Value };
  density?: Record<string, number>;
  field?: string;
  /** relative difference below which modes are scored together (default 1e-6) */
  degenerate?: number;
  /** relative distance within which a mode that shares the shape counts as the other half of a pair split by the mesh (default 1e-3) */
  near?: number;
}
export interface Arm { params?: Record<string, Value>; set?: Record<string, unknown> }
export type Term = ConstTerm | { kind: 'scalar' | 'probe' | 'reduce' | 'expr'; name?: string; [k: string]: unknown };
export type Extraction =
  | { kind: 'scalar'; name: string }
  | { kind: 'mode'; name?: string }                          // step value of the chosen mode, or its scalar `<name>_<mode>`
  | { kind: 'probe'; field: string; point: Value[]; component?: number }                 // m, or expressions in the model parameters
  | { kind: 'reduce'; field: string; op: string; points: Value[][]; component?: number }
  | { kind: 'position'; field: string; from: Value[]; to: Value[]; op?: 'max' | 'min'; component?: number | 'norm' }   // distance from `from` to the highest or lowest value on a straight line
  | { kind: 'expr'; expr: string; terms: Record<string, Term> }
  | { kind: 'combine'; expr: string; targets: Record<string, string> }
  /** one result from several solves of the same model: the value `of` for every arm, each with its own parameters or
   *  model edits, joined by an expression in the arm names. Two arms of a push-pull modulator whose half-wave voltages
   *  times length are a and b: expr '2/(1/a + 1/b)'. `unit`: that of the arms, when it is not the target's */
  | { kind: 'join'; of: Extraction; arms: Record<string, Arm>; expr: string; unit?: string }
  | { kind: 'hook' };
/** What one solve needs. A known answer and a change may bring their own model. */
export interface SolveSpec { model?: ModelRef; study?: string; params?: Record<string, Value>; set?: Record<string, unknown>; mode?: ModeChoice }
export interface Target extends SolveSpec {
  id: string; label: string; unit: string; extract: Extraction;
  key?: KeyRef; limit?: Limit; gated?: boolean; uncertainty?: number; note?: string; simple?: Value;
  /** solve at these parameter values; the value at each measured point is interpolated when the key is opened */
  curve?: { param: string; values: number[]; scale?: 'linear' | 'log' };
}
export interface Known extends SolveSpec { id: string; unit: string; extract: Extraction; exact: Value; limit: Limit; level?: number }
export interface Change { id?: string; param?: string; values?: Value[]; params?: Record<string, Value>; set?: Record<string, unknown>; model?: ModelRef }
export interface Setup extends SolveSpec {
  /** version 1: a hook gets every model parameter as an SI number. Version 0: only the parameters of the setup, as
   * they are written there; and a typed heater power that differs from the solved heat is reported, not refused */
  schema: 'amp-repro/0' | 'amp-repro/1'; id: string; title: string; citation: string; doi?: string | null;
  blind: string; key?: string; case?: string; model: ModelRef;
  mesh: { levels: number[]; use?: number; limit_pct: number; /** largest accepted change in the unit of the target, instead of percent: for values that are zero by symmetry */ limit_abs?: Record<string, number>; converge?: string[] };
  targets: Target[];
  known: Known[] | string;
  vary?: { targets: string[]; level?: number; changes: Change[] };
  hook?: { file: string; gap: string };
  assumptions?: string[]; simple_formula?: string; memory_mb?: number;
}
export interface Loaded { file: string; dir: string; text: string; setup: Setup; blind: { targets?: Array<Record<string, unknown>> } }

/** Several problems at once, one per line. */
export class SetupError extends Error {
  problems: string[];
  constructor(problems: string[]) { super(problems.join('\n')); this.problems = problems; }
}

const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isVal = (x: unknown): x is Value => isNum(x) || (typeof x === 'string' && x.trim() !== '');

/** A path written in a setup: next to the setup file, else from the repo root. */
export function findFile(dir: string, p: string): string {
  if (isAbsolute(p)) throw new SetupError([`'${basename(p)}': write the path relative to the setup file or to the repo root, not an absolute path`]);
  for (const base of [dir, REPO_ROOT]) if (existsSync(join(base, p))) return join(base, p);
  throw new SetupError([`file '${p}' not found next to the setup file or from the repo root`]);
}
/** Path for output files: from the repo root, or the bare name outside the repo (no absolute paths in results). */
export const showPath = (p: string): string => (isInside(REPO_ROOT, p) ? relative(REPO_ROOT, p) : basename(p));
/** The hook module and the modules it imports by relative path, as written from the setup file (or the repo root). */
export function hookFiles(dir: string, file: string): string[] {
  const out: string[] = [];
  const add = (f: string): void => {
    if (out.includes(f)) return;
    out.push(f);
    const text = readFileSync(findFile(dir, f), 'utf8');
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const p = resolve(dirname(findFile(dir, f)), m[1]!);
      if (!isInside(join(REPO_ROOT, 'packages'), p)) add(relative(findFile(dir, f).startsWith(dir) ? dir : REPO_ROOT, p));
    }
  };
  add(file);
  return out;
}
export const isKeyName = (p: string): boolean => /\.key\.ya?ml$/i.test(p);
export const keyPath = (l: Loaded): string => findFile(l.dir, l.setup.key ?? l.setup.blind.replace(/\.ya?ml$/, '.key.yaml'));
/** Build argument of version 1; empty for version 0, so that the names of old solve files stay. */
export const versionOf = (s: Setup): { version?: 1 } => (s.schema === 'amp-repro/1' ? { version: 1 } : {});
export const levelInUse = (s: Setup): number => s.mesh.use ?? s.mesh.levels.at(-1)!;

const KEYS = {
  setup: ['schema', 'id', 'title', 'citation', 'doi', 'blind', 'key', 'case', 'model', 'study', 'params', 'set', 'mode', 'mesh', 'targets', 'known', 'vary', 'hook', 'assumptions', 'simple_formula', 'memory_mb'],
  solve: ['model', 'study', 'params', 'set', 'mode'],
  target: ['id', 'label', 'unit', 'extract', 'key', 'limit', 'gated', 'uncertainty', 'note', 'simple', 'curve'],
  known: ['id', 'unit', 'extract', 'exact', 'limit', 'level'],
  change: ['id', 'param', 'values', 'params', 'set', 'model'],
  mode: ['rule', 'where', 'range', 'density', 'field', 'degenerate', 'near'],
};
const EXTRACT: Record<string, { need: string[]; may: string[] }> = {
  scalar: { need: ['name'], may: [] }, mode: { need: [], may: ['name'] }, hook: { need: [], may: [] },
  probe: { need: ['field', 'point'], may: ['component'] }, reduce: { need: ['field', 'op', 'points'], may: ['component'] },
  position: { need: ['field', 'from', 'to'], may: ['op', 'component'] },
  expr: { need: ['expr', 'terms'], may: [] }, combine: { need: ['expr', 'targets'], may: [] }, join: { need: ['of', 'arms', 'expr'], may: ['unit'] },
};

/** Problems of one place in the key (`key` of a target, or an entry of a --key-map file). */
export function keyRefProblems(k: unknown, w: string): string[] {
  if (!obj(k) || !Number.isInteger(k.target) || (k.target as number) < 0) return [`${w}: {target: <number of the entry in the blind file, from 0>, at: <name of the row>, column: <from 0>}`];
  const p = Object.keys(k).filter((x) => !['target', 'at', 'nth', 'mean', 'column', 'unit', 'expr', 'of'].includes(x)).map((x) => `${w}: unknown entry '${x}' (allowed: target, at, nth, mean, column, unit, expr, of)`);
  const col = (x: unknown): boolean => Number.isInteger(x) && (x as number) >= 0;
  if (k.at !== undefined && !isVal(k.at)) p.push(`${w}.at: one row name; several leading cells are joined by commas in quotes, e.g. '0,1.5'`);
  if (k.mean !== undefined && (!Array.isArray(k.mean) || k.mean.length < 2 || k.mean.some((x) => !isVal(x)))) p.push(`${w}.mean: a list of at least two row names`);
  if (k.nth !== undefined && (!col(k.nth) || k.at === undefined)) p.push(`${w}.nth: a number from 0 (lowest value first), together with 'at'`);
  if (k.mean !== undefined && k.at !== undefined) p.push(`${w}: 'at' or 'mean', not both`);
  if (k.column !== undefined && !(Array.isArray(k.column) ? k.column.length > 1 && k.column.every(col) : col(k.column))) p.push(`${w}.column: number of a cell counted from 0, or a list of at least two for their mean`);
  if (k.unit !== undefined && (typeof k.unit !== 'string' || !k.unit.trim())) p.push(`${w}.unit: must be text`);
  if (k.expr !== undefined || k.of !== undefined) {
    if (typeof k.expr !== 'string' || !obj(k.of) || !Object.keys(k.of).length) p.push(`${w}: 'expr' and 'of' go together, e.g. {target: 0, expr: b - a, of: {a: {at: 1}, b: {at: 2}}}`);
    else for (const [n, x] of Object.entries(k.of)) p.push(...(!obj(x) || x.expr !== undefined || x.of !== undefined || x.unit !== undefined ? [`${w}.of.${n}: one place in the key, without expr, of or unit`] : keyRefProblems({ target: k.target, ...x }, `${w}.of.${n}`)));
    if (['at', 'nth', 'mean', 'column'].some((x) => k[x] !== undefined)) p.push(`${w}: with 'expr' the rows and columns are named inside 'of'`);
  }
  return p;
}

/** Entries that an arm of a joined target sets itself (parameters and model paths). */
export const armSets = (x: Extraction): string[] => (x.kind === 'join' ? [...new Set(Object.values(x.arms).flatMap((a) => [...Object.keys(a.params ?? {}), ...Object.keys(a.set ?? {})]))] : []);

/** All problems of a setup that can be seen without the engine. Empty when valid. */
export function setupProblems(s: unknown): string[] {
  const p: string[] = [];
  if (!obj(s)) return ['the setup file is not a list of `name: value` entries'];
  const known = (o: Record<string, unknown>, allowed: string[], where: string) => { for (const k of Object.keys(o)) if (!allowed.includes(k)) p.push(`${where}: unknown entry '${k}' (allowed: ${allowed.join(', ')})`); };
  const text = (o: Record<string, unknown>, k: string, where: string) => { if (typeof o[k] !== 'string' || !(o[k] as string).trim()) p.push(`${where}: '${k}' is missing or not text`); };
  const vals = (o: unknown, where: string) => { if (o !== undefined && (!obj(o) || Object.values(o).some((v) => !isVal(v)))) p.push(`${where}: must be a list of name: number or expression`); };
  const limit = (o: unknown, where: string, factor = true) => {
    if (!obj(o) || !Object.keys(o).length) { p.push(`${where}: a limit is missing. Write {rel: 0.03}, {abs: 0.2} (in the unit of the target)${factor ? ', {factor: 2} or, one-sided, {side: below}' : ''}`); return; }
    known(o, factor ? ['rel', 'abs', 'factor', 'side'] : ['rel', 'abs'], where);
    if (o.side !== undefined && o.side !== 'below' && o.side !== 'above') p.push(`${where}.side: below (the result must not exceed the measured value) or above`);
    if (Object.entries(o).some(([k, v]) => k !== 'side' && (!isNum(v) || v <= 0))) p.push(`${where}: limits must be positive numbers`);
    if (o.factor !== undefined && (Object.keys(o).length > 1 || !(isNum(o.factor) && o.factor > 1))) p.push(`${where}: 'factor' stands alone and is above 1`);
  };
  const mode = (o: unknown, where: string) => {
    if (o === undefined) return;
    if (!obj(o) || !obj(o.rule)) { p.push(`${where}: needs a rule, e.g. {rule: {kind: pattern, pattern: {x: "sin(pi*x/w)"}}}`); return; }
    known(o, KEYS.mode, where);
    for (const k of ['degenerate', 'near']) if (o[k] !== undefined && !(isNum(o[k]) && (o[k] as number) >= 0)) p.push(`${where}.${k}: a relative difference, 0 or more`);
    const r = o.rule, need = ({ 'swept-volume': 'boundaries', pattern: 'pattern', 'energy-share': 'domains', value: 'order' } as Record<string, string>)[String(r.kind)];
    if (!need) p.push(`${where}.rule.kind: '${String(r.kind)}' is not one of swept-volume, pattern, energy-share, value`);
    else if (r[need] === undefined) p.push(`${where}.rule: kind '${String(r.kind)}' needs '${need}'`);
    if (r.kind === 'value' && !['highest', 'lowest', 'nearest'].includes(String(r.order))) p.push(`${where}.rule.order: highest, lowest or nearest`);
    if (r.order === 'nearest' && !isVal(r.target)) p.push(`${where}.rule: order 'nearest' needs 'target'`);
  };
  const solve = (o: Record<string, unknown>, where: string) => {
    vals(o.params, `${where}.params`);
    if (o.set !== undefined && !obj(o.set)) p.push(`${where}.set: must be a list of model path: value`);
    if (o.study !== undefined) text(o, 'study', where);
    if (o.model !== undefined && typeof o.model !== 'string' && !obj(o.model)) p.push(`${where}.model: a file name or a model`);
    mode(o.mode, `${where}.mode`);
  };
  const extract = (o: unknown, own: Record<string, unknown>, where: string) => {
    if (!obj(o) || !EXTRACT[String(o.kind)]) { p.push(`${where}.extract.kind: must be one of ${Object.keys(EXTRACT).join(', ')}`); return; }
    const e = EXTRACT[String(o.kind)]!;
    known(o, ['kind', ...e.need, ...e.may], `${where}.extract`);
    for (const k of e.need) if (o[k] === undefined) p.push(`${where}.extract: kind '${String(o.kind)}' needs '${k}'`);
    if (o.kind === 'mode' && !own.mode && !s.mode) p.push(`${where}.extract: kind 'mode' needs a mode rule (entry 'mode' of this item or of the setup)`);
    const pt = (x: unknown): x is Value[] => Array.isArray(x) && (x.length === 2 || x.length === 3) && x.every(isVal), form = 'points [x, y] or [x, y, z] in m, or expressions in the model parameters';
    const reads = (x: Record<string, unknown>, w: string): void => {
      if (x.kind === 'probe' && x.point !== undefined && !pt(x.point)) p.push(`${w}.point: ${form}`);
      if (x.kind === 'reduce' && x.points !== undefined && (!Array.isArray(x.points) || !x.points.length || !x.points.every(pt))) p.push(`${w}.points: a list of ${form}`);
    };
    reads(o, `${where}.extract`);
    if (o.kind === 'expr' && obj(o.terms)) for (const [k, x] of Object.entries(o.terms)) if (obj(x)) reads(x, `${where}.extract.terms.${k}`);
    if (o.kind === 'position') {
      if (!pt(o.from) || !pt(o.to) || o.from.length !== o.to.length) p.push(`${where}.extract: 'from' and 'to' are ${form}`);
      if (o.op !== undefined && o.op !== 'max' && o.op !== 'min') p.push(`${where}.extract.op: max or min`);
      if (o.component !== undefined && o.component !== 'norm' && !(Number.isInteger(o.component) && (o.component as number) >= 0)) p.push(`${where}.extract.component: number of the component from 0, or norm`);
    }
    if (o.kind === 'join') {
      if (!where.startsWith('target ')) p.push(`${where}.extract: kind 'join' works for targets only`);
      if (obj(o.of) && (o.of.kind === 'join' || o.of.kind === 'combine')) p.push(`${where}.extract.of: a value read from one solve, not '${String(o.of.kind)}'`);
      else extract(o.of, own, `${where} (each arm)`);
      if (!obj(o.arms) || Object.keys(o.arms).length < 2) p.push(`${where}.extract.arms: at least two arms, e.g. {a: {params: {off: 0.3}}, b: {params: {off: -0.3}}}`);
      else for (const [n, a] of Object.entries(o.arms)) {
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(n)) p.push(`${where}.extract.arms: '${n}' is not a name that can stand in an expression`);
        if (!obj(a)) { p.push(`${where}.extract.arms.${n}: {params: {...}, set: {...}}`); continue; }
        known(a, ['params', 'set'], `${where}.extract.arms.${n}`); vals(a.params, `${where}.extract.arms.${n}.params`);
        if (a.set !== undefined && !obj(a.set)) p.push(`${where}.extract.arms.${n}.set: must be a list of model path: value`);
        if (typeof o.expr === 'string' && !new RegExp(`\\b${n}\\b`).test(o.expr)) p.push(`${where}.extract.expr: the arm '${n}' does not occur in it`);
      }
      if (o.unit !== undefined && (typeof o.unit !== 'string' || !o.unit.trim())) p.push(`${where}.extract.unit: must be text`);
      if (typeof o.expr !== 'string') p.push(`${where}.extract.expr: an expression in the names of the arms, e.g. 2/(1/a + 1/b)`);
      if (obj(own.curve) && obj(o.arms) && armSets(o as unknown as Extraction).includes(String(own.curve.param))) p.push(`${where}: the arms and the curve both set '${String(own.curve.param)}'`);
    }
    if (o.kind === 'hook' && !s.hook) p.push(`${where}.extract: kind 'hook' needs the entry 'hook' of the setup`);
  };

  if (s.schema !== 'amp-repro/0' && s.schema !== 'amp-repro/1') p.push(`schema: must be amp-repro/1, or amp-repro/0 for setups written before 2026-12-26 (got ${JSON.stringify(s.schema)})`);
  known(s, KEYS.setup, 'setup');
  for (const k of ['id', 'title', 'citation', 'blind']) text(s, k, 'setup');
  if (typeof s.id === 'string' && !/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(s.id)) p.push('id: letters, digits and - only');
  if (s.model === undefined) p.push('model: missing. Give a file such as sims/<id>.yaml, or the model itself');
  if (typeof s.blind === 'string' && isKeyName(s.blind)) p.push('blind: this is the key file. Name the blind file, which holds no measured values');
  solve(s, 'setup');
  if (s.assumptions !== undefined && (!Array.isArray(s.assumptions) || s.assumptions.some((x) => typeof x !== 'string'))) p.push('assumptions: must be a list of texts');
  if (s.memory_mb !== undefined && !(isNum(s.memory_mb) && s.memory_mb > 0)) p.push('memory_mb: must be a positive number');
  if (s.hook !== undefined) {
    if (!obj(s.hook)) p.push('hook: must be {file: ..., gap: ...}');
    else { known(s.hook, ['file', 'gap'], 'hook'); text(s.hook, 'file', 'hook'); if (typeof s.hook.gap !== 'string' || !s.hook.gap.trim()) p.push("hook: 'gap' is missing. Say in one sentence what the engine or this command lacks"); }
  }
  const m = s.mesh;
  let levels: number[] = [];
  if (!obj(m) || !Array.isArray(m.levels) || !m.levels.length || m.levels.some((x) => !isNum(x) || x <= 0)) p.push('mesh.levels: a list of element-size factors from coarse to fine, e.g. [1, 0.5, 0.25]');
  else {
    levels = m.levels as number[];
    known(m, ['levels', 'use', 'limit_pct', 'limit_abs', 'converge'], 'mesh');
    if (levels.some((x, i) => i > 0 && x >= levels[i - 1]!)) p.push('mesh.levels: must go from coarse to fine (each factor smaller than the one before)');
    if (levels.length < 2) p.push('mesh.levels: at least two levels, else the mesh error is unknown');
    if (m.use !== undefined && !levels.includes(m.use as number)) p.push(`mesh.use: ${String(m.use)} is not in mesh.levels`);
    if (!isNum(m.limit_pct) || m.limit_pct <= 0) p.push('mesh.limit_pct: the largest accepted change of the last refinement, in percent');
  }

  const targets = Array.isArray(s.targets) ? s.targets : [];
  if (!targets.length) p.push('targets: at least one');
  const ids = new Set<string>();
  const plain = new Set<string>();
  targets.forEach((t: unknown, i) => {
    if (!obj(t)) { p.push(`targets[${i}]: not an entry`); return; }
    const w = `target '${String(t.id ?? i)}'`;
    known(t, [...KEYS.target, ...KEYS.solve], w);
    if (typeof t.id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(t.id)) p.push(`${w}: id must be letters, digits, _ or -`);
    else if (ids.has(t.id)) p.push(`${w}: id used twice`); else { ids.add(t.id); if (!t.curve) plain.add(t.id); }
    text(t, 'label', w); text(t, 'unit', w); solve(t, w); extract(t.extract, t, w);
    if (t.key !== undefined) {
      p.push(...keyRefProblems(t.key, `${w}.key`));
      limit(t.limit, `${w}.limit`);
    } else if (t.limit !== undefined) p.push(`${w}: has a limit but no 'key', so nothing to compare with`);
    if (t.gated !== undefined && typeof t.gated !== 'boolean') p.push(`${w}.gated: true or false`);
    if (t.uncertainty !== undefined && !(isNum(t.uncertainty) && t.uncertainty > 0)) p.push(`${w}.uncertainty: a positive number in the unit of the target`);
    if (t.simple !== undefined && !isVal(t.simple)) p.push(`${w}.simple: a number or an expression in the model parameters`);
    if (t.curve !== undefined) {
      const c = t.curve;
      if (!obj(c) || typeof c.param !== 'string' || !Array.isArray(c.values) || c.values.length < 2 || c.values.some((x, k, a) => !isNum(x) || (k > 0 && x <= (a[k - 1] as number)))) p.push(`${w}.curve: {param: <name>, values: [at least two, increasing]}`);
      else { known(c, ['param', 'values', 'scale'], `${w}.curve`); if (c.scale !== undefined && c.scale !== 'linear' && c.scale !== 'log') p.push(`${w}.curve.scale: linear or log`); if (c.scale === 'log' && (c.values[0] as number) <= 0) p.push(`${w}.curve: a log scale needs positive values`); }
      if (obj(t.extract) && t.extract.kind === 'combine') p.push(`${w}: a curve cannot be a combination of other targets`);
      if (obj(t.key) && (t.key.at !== undefined || t.key.mean !== undefined || t.key.expr !== undefined || Array.isArray(t.key.column))) p.push(`${w}.key: a curve is compared at every row of the key entry; leave out 'at' and 'mean', and name one column`);
    }
  });
  for (const t of targets) if (obj(t) && obj(t.extract) && t.extract.kind === 'combine' && obj(t.extract.targets)) for (const id of Object.values(t.extract.targets)) {
    const o = targets.find((x) => obj(x) && x.id === id) as Record<string, unknown> | undefined;
    if (!plain.has(String(id)) || (obj(o?.extract) && o.extract.kind === 'combine')) p.push(`target '${String(t.id)}'.extract: '${String(id)}' is not a target that is solved directly`);
  }
  const list = (x: unknown, where: string) => { if (x !== undefined && (!Array.isArray(x) || !x.length)) p.push(`${where}: must be a list of target ids`); else for (const id of (x as unknown[]) ?? []) if (!plain.has(String(id))) p.push(`${where}: '${String(id)}' is not a target (curves cannot be used here)`); };
  if (obj(m)) {
    list(m.converge, 'mesh.converge');
    if (m.limit_abs !== undefined) {
      if (!obj(m.limit_abs) || Object.values(m.limit_abs).some((v) => !isNum(v) || v <= 0)) p.push('mesh.limit_abs: {<target id>: <largest accepted change in the unit of the target>}');
      else for (const id of Object.keys(m.limit_abs)) if (!plain.has(id)) p.push(`mesh.limit_abs: '${id}' is not a target (curves cannot be used here)`);
    }
  }

  if (typeof s.known === 'string' ? !s.known.trim() : !Array.isArray(s.known) || !s.known.length) p.push('known: at least one test with a known answer, or one sentence why there is none');
  if (Array.isArray(s.known)) s.known.forEach((k: unknown, i) => {
    if (!obj(k)) { p.push(`known[${i}]: not an entry`); return; }
    const w = `known answer '${String(k.id ?? i)}'`;
    known(k, [...KEYS.known, ...KEYS.solve], w); text(k, 'id', w); text(k, 'unit', w); solve(k, w); extract(k.extract, k, w); limit(k.limit, `${w}.limit`, false);
    if (!isVal(k.exact)) p.push(`${w}.exact: a number or an expression in the model parameters`);
    if (obj(k.extract) && k.extract.kind === 'combine') p.push(`${w}: cannot be a combination of targets`);
    if (k.level !== undefined && !(isNum(k.level) && k.level > 0)) p.push(`${w}.level: a positive element-size factor`);
  });
  if (s.vary !== undefined) {
    const v = s.vary;
    if (!obj(v) || !Array.isArray(v.changes) || !v.changes.length || v.targets === undefined) p.push('vary: {targets: [ids], changes: [...]}');
    else {
      known(v, ['targets', 'level', 'changes'], 'vary'); list(v.targets, 'vary.targets');
      if (v.level !== undefined && !levels.includes(v.level as number)) p.push('vary.level: must be one of mesh.levels');
      const own = new Set((Array.isArray(v.targets) ? v.targets : []).flatMap((id) => { const t = targets.find((x) => obj(x) && x.id === id) as unknown as Target | undefined; return obj(t?.extract) && obj((t.extract as { arms?: unknown }).arms) ? armSets(t.extract) : []; }));
      v.changes.forEach((c: unknown, i) => {
        if (obj(c)) for (const k of [c.param, ...Object.keys(obj(c.params) ? c.params : {}), ...Object.keys(obj(c.set) ? c.set : {})]) if (typeof k === 'string' && own.has(k)) p.push(`change '${String(c.id ?? c.param ?? i)}': the arms of a joined target set '${k}' themselves, so the change would have no effect there`);
        if (!obj(c)) { p.push(`vary.changes[${i}]: not an entry`); return; }
        const w = `change '${String(c.id ?? c.param ?? i)}'`;
        known(c, KEYS.change, w); vals(c.params, `${w}.params`);
        if (c.param !== undefined ? !Array.isArray(c.values) || !c.values.length || c.values.some((x) => !isVal(x)) : typeof c.id !== 'string') p.push(`${w}: give {param, values: [...]}, or {id: <name>} with params, set, model or a hook`);
      });
      try { const names = changes(v as unknown as NonNullable<Setup['vary']>).map((c) => c.id); names.forEach((n, i) => { if (names.indexOf(n) !== i) p.push(`change '${n}': name used twice`); }); } catch { /* reported above */ }
    }
  }
  return p;
}

/** `{param, values}` written out as one named change per value. */
export function changes(v: NonNullable<Setup['vary']>): Array<Change & { id: string }> {
  return v.changes.flatMap((c): Array<Change & { id: string }> => (c.param !== undefined
    ? c.values!.map((x) => ({ id: `${c.id ?? c.param} = ${x}`, params: { ...c.params, [c.param!]: x }, ...(c.set ? { set: c.set } : {}), ...(c.model ? { model: c.model } : {}) }))
    : [{ ...c, id: c.id! }]));
}

export function loadSetup(path: string): Loaded {
  const file = resolve(path);
  if (!existsSync(file)) throw new SetupError([`setup file '${path}' not found`]);
  const text = readFileSync(file, 'utf8');
  const read = (t: string, name: string): unknown => { try { return parse(t); } catch (e) { throw new SetupError([`${name}: ${(e as Error).message.split('\n')[0]}`]); } };
  const setup = read(text, basename(file)) as Setup;
  const problems = setupProblems(setup);
  if (problems.length) throw new SetupError(problems);
  const dir = dirname(file);
  const blind = read(readFileSync(findFile(dir, setup.blind), 'utf8'), setup.blind) as Loaded['blind'];
  const n = blind?.targets?.length ?? 0;
  for (const t of setup.targets) if (t.key) for (const k of [t.key.target, ...Object.values(t.key.of ?? {}).flatMap((x) => x.target ?? [])]) if (k >= n) problems.push(`target '${t.id}'.key.target: ${k}, but the blind file lists ${n} (counted from 0)`);
  if (problems.length) throw new SetupError(problems);
  return { file, dir, text, setup, blind };
}
