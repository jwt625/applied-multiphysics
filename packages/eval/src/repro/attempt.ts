// SPDX-License-Identifier: GPL-3.0-or-later
// Numbered attempts. `freeze` records the hashes of everything that decides the result; every later step checks them.
// A frozen attempt is never changed or removed: another freeze makes the next attempt.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parse } from 'yaml';
import { isoWithOffset, REPO_ROOT } from '../node-io.ts';
import { engineVersion, sha256, type EngineVersion } from './jobs.ts';
import { changes, findFile, hookFiles, isKeyName, keyPath, showPath, type Limit, type Loaded, type ModelRef } from './setup.ts';

export interface KnownResult { id: string; unit: string; exact: number; simulated: number; error_pct: number; limit: Limit; pass: boolean }
export interface CheckFile { checked_at: string; files: Record<string, string>; engine: EngineVersion; known: KnownResult[]; no_known_reason: string | null; pass: boolean }
export interface Freeze {
  schema: 'amp-repro-freeze/0'; attempt: number; frozen_at: string; setup: string; reason: string | null; files: Record<string, string>;
  limits: Record<string, { limit: Limit; gated: boolean }>; limits_sha256: string; mesh_limit_pct: number; engine: EngineVersion; known: KnownResult[]; no_known_reason: string | null;
  /** time the key was first opened for this setup, when that was before this freeze: the attempt is then not blind */
  key_opened_before: string | null;
}
export interface Attempt { n: number; folder: string; freeze: Freeze }
export interface KeyOpening { attempt: number; opened_at: string; key: string; sha256: string }

export const readJson = <T>(f: string): T | null => (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : null);
export const writeJson = (f: string, d: unknown): void => writeFileSync(f, JSON.stringify(d, null, 1) + '\n');
/** File names next to the setup; a second setup in the same folder gets its own by its file name. */
const prefix = (l: Loaded): string => { const s = basename(l.file).replace(/\.ya?ml$/, ''); return s === 'setup' ? '' : `${s}-`; };
export const beside = (l: Loaded, name: string): string => join(l.dir, prefix(l) + name);

/** Every file that decides the result, with its hash: setup, blind file, models, materials, hook modules. */
export const inputFiles = (l: Loaded): Record<string, string> => Object.fromEntries([...inputPaths(l)].map(([show, abs]) => [show, sha256(readFileSync(abs))]));
/** The same files: name in the results -> place on disk. */
export function inputPaths(l: Loaded): Map<string, string> {
  const s = l.setup, out = new Map<string, string>(), models: ModelRef[] = [s.model];
  const add = (abs: string): void => { out.set(showPath(abs), abs); };
  add(l.file); add(findFile(l.dir, s.blind));
  const items = [...s.targets, ...(Array.isArray(s.known) ? s.known : []), ...(s.vary ? changes(s.vary) : [])];
  for (const i of items) if (i.model !== undefined) models.push(i.model);
  const refs = new Set<string>();
  const collect = (o: unknown): void => { if (Array.isArray(o)) o.forEach(collect); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (typeof v === 'string' && /^materials\/[\w-]+$/.test(v)) refs.add(v); if (k !== 'provenance') collect(v); } };
  for (const m of models) { if (typeof m === 'string') { const f = findFile(l.dir, m); add(f); collect(parse(readFileSync(f, 'utf8'))); } else collect(m); }
  collect(s.set); for (const i of items) collect(i.set);
  if (s.hook) for (const f of hookFiles(l.dir, s.hook.file)) add(findFile(l.dir, f));
  for (const r of refs) { const f = join(REPO_ROOT, `${r}.yaml`); if (existsSync(f)) add(f); }
  return out;
}

/** The key must not reach the setup or a hook. Returns the problems. */
export function keyLeaks(l: Loaded): string[] {
  const p: string[] = [];
  for (const f of Object.keys(inputFiles(l))) if (isKeyName(f)) p.push(`'${f}' is a key file and cannot be an input`);
  const key = basename(l.setup.key ?? '');
  if (l.setup.hook) for (const f of hookFiles(l.dir, l.setup.hook.file)) { const t = readFileSync(findFile(l.dir, f), 'utf8'); if (/key\.ya?ml/i.test(t) || (key && t.includes(key))) p.push(`hook file '${f}' names a key file; only the step 'compare' opens the key`); }
  return p;
}

export const keyOpenings = (l: Loaded): KeyOpening[] => readJson<KeyOpening[]>(beside(l, 'key-opened.json')) ?? [];

export function latestAttempt(l: Loaded): Attempt | null {
  const re = new RegExp(`^${prefix(l).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}attempt-(\\d+)$`);
  const n = Math.max(0, ...readdirSync(l.dir).flatMap((d) => { const m = re.exec(d); return m && existsSync(join(l.dir, d, 'freeze.json')) ? [Number(m[1])] : []; }));
  if (!n) return null;
  const folder = beside(l, `attempt-${n}`);
  return { n, folder, freeze: readJson<Freeze>(join(folder, 'freeze.json'))! };
}

export function changedFiles(before: Record<string, string>, now: Record<string, string>): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((f) => before[f] !== now[f]);
}

/** The attempt a step works on. Refuses when there is no freeze or an input changed after it. */
export function frozenAttempt(l: Loaded): Attempt {
  const a = latestAttempt(l);
  if (!a) throw new Error("not frozen yet. Run the steps 'check' and 'freeze' first");
  const diff = changedFiles(a.freeze.files, inputFiles(l));
  if (diff.length) throw new Error(`refused: changed after attempt ${a.n} was frozen: ${diff.join(', ')}. Put the frozen version back (copies in ${basename(a.folder)}/inputs), or run 'check' and 'freeze --reason "..."' to start attempt ${a.n + 1}; attempt ${a.n} is kept`);
  return a;
}

export function freeze(l: Loaded, reason: string | null): Attempt {
  const files = inputFiles(l), prev = latestAttempt(l), check = readJson<CheckFile>(beside(l, 'check.json'));
  if (prev && !changedFiles(prev.freeze.files, files).length) throw new Error(`refused: attempt ${prev.n} is already frozen (${prev.freeze.frozen_at}) and nothing changed since`);
  if (!check || changedFiles(check.files, files).length) throw new Error("refused: this version of the setup was not checked. Run the step 'check' first");
  if (!check.pass) throw new Error('refused: a known answer is outside its limit. Correct the model or the mesh first');
  if (prev && !reason) throw new Error(`refused: attempt ${prev.n} exists. Say why a new one is needed: freeze --reason "..." (it goes into the report)`);
  const n = (prev?.n ?? 0) + 1, folder = beside(l, `attempt-${n}`);
  const limits = Object.fromEntries(l.setup.targets.filter((t) => t.key).map((t) => [t.id, { limit: t.limit!, gated: t.gated !== false }]));
  const f: Freeze = {
    schema: 'amp-repro-freeze/0', attempt: n, frozen_at: isoWithOffset(), setup: showPath(l.file), reason, files, limits, limits_sha256: sha256(JSON.stringify(limits)), mesh_limit_pct: l.setup.mesh.limit_pct,
    engine: engineVersion(), known: check.known, no_known_reason: check.no_known_reason, key_opened_before: keyOpenings(l)[0]?.opened_at ?? null,
  };
  mkdirSync(join(folder, 'inputs'), { recursive: true });
  // every hashed file, so that the attempt can be repeated from its folder alone. Two files of one name: the later ones
  // go under their path from the repository root
  const taken = new Set<string>();
  for (const [show, abs] of inputPaths(l)) {
    const name = taken.has(basename(abs)) ? show : basename(abs), to = join(folder, 'inputs', name);
    taken.add(name); mkdirSync(dirname(to), { recursive: true }); copyFileSync(abs, to);
  }
  writeFileSync(join(folder, 'freeze.json'), JSON.stringify(f, null, 1) + '\n', { flag: 'wx' });
  return { n, folder, freeze: f };
}

type Key = { targets?: Array<Record<string, unknown>> };
/** Looks only at the form of the key: `problems` gets the parsed file and returns texts without values. Not an opening. */
function readKey(text: string): Key { try { return parse(text) as Key; } catch { throw new Error('the key file cannot be read as YAML'); } }
/** Problems of the places in the key, or null when the key file is not here. */
export function keyFormProblems(l: Loaded, problems: (k: Key) => string[]): string[] | null {
  let path: string;
  try { path = keyPath(l); } catch { return null; }
  try { return problems(readKey(readFileSync(path, 'utf8'))); } catch (e) { return [(e as Error).message]; }
}

export interface OpenKey { key: { targets?: Array<Record<string, unknown>> }; opening: KeyOpening }
/** Opens the measured values. Refuses without a freeze and a finished run, and while a place in the key is wrong; the
 * opening is written down first. */
export function openKey(l: Loaded, problems: (k: Key) => string[]): OpenKey & { attempt: Attempt } {
  const attempt = frozenAttempt(l);
  if (!existsSync(join(attempt.folder, 'run.json'))) throw new Error(`refused: attempt ${attempt.n} has no finished run. The key stays closed until the step 'run' is complete`);
  const path = keyPath(l), log = keyOpenings(l);
  const text = readFileSync(path, 'utf8'), key = readKey(text), wrong = problems(key);
  if (wrong.length) throw new Error(`the key stays closed: ${wrong.length} place(s) in it are wrong.\n${wrong.map((x) => `- ${x}`).join('\n')}\nThe setup stays frozen. Give the right place in a small file, e.g. "f_412: {target: 0, at: 412, column: 1}", with --key-map <file.yaml>; the report will say so`);
  const opening: KeyOpening = log.find((o) => o.attempt === attempt.n) ?? { attempt: attempt.n, opened_at: isoWithOffset(), key: showPath(path), sha256: sha256(text) };
  if (!log.includes(opening)) writeJson(beside(l, 'key-opened.json'), [...log, opening]);
  return { attempt, key, opening };
}
