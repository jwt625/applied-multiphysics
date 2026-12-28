// SPDX-License-Identifier: GPL-3.0-or-later
// Regression set of finished paper reproductions: shared types, hashes, and the comparison of old and new numbers.
// Plan: DevLog/DevLog-083-chunk-4-start.md, section 4.

import { createHash } from 'node:crypto';
import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { REPO_ROOT } from '../node-io.ts';
import type { Limit } from '../repro/setup.ts';

export const SNAPSHOT = join(REPO_ROOT, 'validation/paper-regression');
/** Packages that decide a result: the list hashed by `engineVersion` of repro/jobs.ts. */
export const ENGINE = ['core', 'geom', 'materials', 'mesh', 'physics', 'post', 'spec'] as const;

export interface FileEntry {
  /** place in the repository when frozen; also its place in the solve folder */
  path: string;
  hash_frozen: string | null;   // null: the run recorded no hash for this file
  hash_now: string | null;      // null: no longer in the repository
  hash_copy: string | null;     // null: not recovered
  /** where the copy was taken from */
  source: string;
}
export interface Entry {
  id: string; papers: string[]; paper: string; attempt: string; kind: 'setup' | 'script';
  /** 'open': blind run not compared yet; take the snapshot again when it is */
  state: 'compared' | 'solved' | 'frozen only' | 'open';
  blind: boolean; blind_note: string;
  frozen_at: string | null;
  engine: { source: string; basis: string };
  /** folder inside the snapshot: files/ (inputs) and frozen/ (results) */
  folder: string;
  files: FileEntry[]; results: Record<string, string>;
}
/** Numbers that replace the frozen ones as the reference, because a later engine changes them for a known reason. The
 *  frozen files stay. Written only by the step 'accept'. */
export interface Accepted {
  /** engine that gave these numbers */
  engine: string; on: string; reason: string;
  /** distance from the frozen numbers */
  from_frozen: { max_rel: number | null; where: string | null; verdicts: Array<{ target: string; before: string; now: string }>; notes: string[] };
  /** files below accepted/<run>/ and their hashes */
  files: Record<string, string>;
  /** acceptances that this one replaced, oldest first; their files are in accepted/<run>/earlier-<n>/, n from 1 */
  earlier?: Array<Omit<Accepted, 'earlier'>>;
}
export interface EngineState { source: string; note: string; base: string | null; files: Record<string, string>; remove: string[] }
export interface Manifest {
  schema: 'amp-paper-regression/0'; about: string; updated: string;
  totals: Record<string, number>;
  engines: Record<string, EngineState>;
  /** every curated material file at the time of the first snapshot; files of an entry replace them */
  materials: Record<string, string>;
  accepted?: Record<string, Accepted>;
  entries: Entry[]; missing: Array<{ entry: string; path: string; hash_frozen: string; consequence: string }>;
}

export const sha = (x: string | Buffer): string => createHash('sha256').update(x).digest('hex');
export const shaFile = (f: string): string | null => (existsSync(f) ? sha(readFileSync(f)) : null);
/** Copy that never overwrites a different file. */
export function put(from: string, to: string): void {
  if (existsSync(to)) { if (shaFile(to) !== shaFile(from)) throw new Error(`refused: ${to} exists with other content`); return; }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to, constants.COPYFILE_EXCL);
}
export function walk(dir: string, rel = ''): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(join(dir, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((f) => { const r = rel ? `${rel}/${f.name}` : f.name; return f.isDirectory() ? walk(dir, r) : [r]; });
}
/** Same hash as `engineVersion().source`, for any tree with a packages/ folder. */
export function engineHash(root: string): string {
  const h = createHash('sha256');
  const go = (d: string): void => { for (const f of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = join(d, f.name); if (f.isDirectory()) go(p); else if (/\.(m?[jt]s|wasm)$/.test(f.name)) h.update(f.name).update(readFileSync(p)); } };
  for (const p of ENGINE) go(join(root, 'packages', p, 'src'));
  return h.digest('hex').slice(0, 12);
}

/** Relative difference. A value smaller than its own limit band (it may be near zero) is measured against that band.
 * Two values that both lie within `floor` of zero are the same. */
export function relDiff(now: number, before: number, band = 0, floor = 0): number {
  if (Object.is(now, before) || now === before) return 0;
  if (floor > 0 && Math.abs(now) <= floor && Math.abs(before) <= floor) return 0;
  if (!Number.isFinite(now) || !Number.isFinite(before)) return Infinity;
  return Math.abs(now - before) / Math.max(Math.abs(before), band, Number.MIN_VALUE);
}
/** Engine scalars that are a share of a whole, between 0 and 1. Where symmetry makes one zero, only rounding is left of it. */
const SHARE = /^(ez|te|pml)Fraction(_\d+)*$/;
/** Values up to this size count as zero, for shares only; every other quantity has no floor. */
export const floorOf = (quantity: string): number => (SHARE.test(quantity) ? 1e-12 : 0);
export const bandOf = (l: Limit | null | undefined, ref: number | null): number => (l?.abs ?? (l?.rel !== undefined && ref !== null ? l.rel * Math.abs(ref) : 0));

export interface Flat { numbers: Map<string, number>; texts: Map<string, string> }
/** Facts of the run that change every time and are no result. */
const SKIP = /^(run_at|started|finished|saved|at|date|node|hashes|redone|notes?|engine_notes|.*sha256.*|.*seconds.*|runtime.*|s|ms|wall.*|.*rss.*|.*peak_?MB.*|.*memory.*|.*residual.*|check|iterations)$/i;
export function flatten(x: unknown): Flat {
  const out: Flat = { numbers: new Map(), texts: new Map() };
  const go = (v: unknown, p: string): void => {
    if (typeof v === 'number') out.numbers.set(p, v);
    else if (typeof v === 'string') { const n = v.trim() === '' ? NaN : Number(v); if (Number.isFinite(n)) out.numbers.set(p, n); else out.texts.set(p, v); }
    else if (typeof v === 'boolean') out.texts.set(p, String(v));
    else if (Array.isArray(v)) v.forEach((y, i) => { go(y, `${p}[${i}]`); });
    else if (v && typeof v === 'object') for (const [k, y] of Object.entries(v)) if (!SKIP.test(k)) go(y, p ? `${p}.${k}` : k);
  };
  go(x, '');
  return out;
}
/** Result file of an older script folder: JSON, or CSV as a list of rows. */
export function readResult(f: string): unknown {
  const t = readFileSync(f, 'utf8');
  if (f.endsWith('.json')) return JSON.parse(t);
  const cells = (l: string): string[] => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1]!.replace(/^"|"$/g, '').replaceAll('""', '"'));
  const [head, ...rows] = t.trim().split('\n').map(cells);
  // the pattern also matches the empty end of a line: that is no column
  const width = head!.at(-1) === '' ? head!.length - 1 : head!.length;
  return rows.map((r) => Object.fromEntries(head!.slice(0, width).map((k, i) => [k || `column ${i}`, r[i] ?? ''])));
}
/** Columns of a table that hold results: missing ones count as a change (through their entries), new ones do not. */
export function columnNotes(now: unknown, before: unknown): string[] {
  const of = (x: unknown): string[] | null => (Array.isArray(x) && x[0] && typeof x[0] === 'object' ? Object.keys(x[0] as object).filter((k) => !SKIP.test(k)) : null), a = of(now), b = of(before);
  if (!a || !b) return [];
  const gone = b.filter((k) => !a.includes(k)), fresh = a.filter((k) => !b.includes(k)), say = (l: string[], what: string): string[] => (l.length ? [`${what} column${l.length > 1 ? 's' : ''} ${l.join(', ')}`] : []);
  return [...say(gone, 'missing'), ...say(fresh, 'new, not compared:')];
}
/** Entries that are themselves a small difference of two values: compared on the scale of the value they refer to. */
const SMALL = /(err|error|change|dev|deviation|_vs_|last_|identity|rel)(?!.*\bf_)/i;
/** Takes the entries out that a rule names (see `unordered` in scripts.ts); returns how many. */
export function leaveOut(x: Flat, at: RegExp): number {
  let n = 0;
  for (const l of [x.numbers, x.texts]) for (const k of [...l.keys()]) if (at.test(k)) { l.delete(k); n++; }
  return n;
}
/** Entry of a grading table that is the verdict of a simulated value: not the verdict of a simple formula beside it, not the mark whether a value is graded, not a value that is only reported. */
export const isVerdict = (key: string, word: string): boolean => /(^|[.\]])(result|verdict|pass|within[\w.]*)$/i.test(key) && /^(pass|miss|fail|yes|no|true|false)$/i.test(word);
export interface Diff { max: number; where: string | null; compared: number; texts: Array<{ at: string; before: string; now: string }>; absent: string[] }
export function diffFlat(now: Flat, before: Flat): Diff {
  const d: Diff = { max: 0, where: null, compared: 0, texts: [], absent: [] };
  for (const [k, b] of before.numbers) {
    const n = now.numbers.get(k);
    if (n === undefined) { d.absent.push(k); continue; }
    const leaf = k.split('.').at(-1)!, band = SMALL.test(leaf) ? (/pct|percent/i.test(leaf) ? 100 : 1) : 0, r = relDiff(n, b, band);
    d.compared++;
    if (r > d.max) { d.max = r; d.where = k; }
  }
  for (const [k, b] of before.texts) { const n = now.texts.get(k); if (n === undefined) d.absent.push(k); else if (n !== b) d.texts.push({ at: k, before: b, now: n }); }
  return d;
}
