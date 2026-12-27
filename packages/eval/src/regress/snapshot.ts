// SPDX-License-Identifier: GPL-3.0-or-later
// Copies every input and result of the frozen paper runs into one folder, with a manifest. Copies only: nothing is
// moved, changed or overwritten, and no key file is read. Can be repeated: finished entries are kept, new ones added.

import { copyFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, normalize, relative } from 'node:path';
import { isoWithOffset, REPO_ROOT } from '../node-io.ts';
import type { Freeze } from '../repro/attempt.ts';
import { ENGINE, engineHash, put, shaFile, SNAPSHOT, walk, type Entry, type FileEntry, type Manifest } from './common.ts';
import { IS_RESULT, LEFT_OUT, SCRIPTS } from './scripts.ts';

export interface SnapshotOptions { to?: string; /** folders with earlier working copies, looked through by hash */ search?: string[]; /** trees with a packages/ folder of an earlier engine */ engines?: string[]; now?: string; runs?: string; dry?: boolean; say?: (s: string) => void }
const RUNS = 'DevLog/research/paper-pool/runs', POOL = 'DevLog/research/paper-pool';
const RESULTS = ['freeze.json', 'run.json', 'converge.json', 'vary.json', 'comparison.json'];
const isKey = (f: string): boolean => /\.key\.ya?ml$/i.test(f);

/** Hash -> file, for all small text files below the search folders. Built only when something is not in the repository. */
function indexOf(dirs: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const go = (d: string): void => {
    let list; try { list = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const f of list) {
      const p = join(d, f.name);
      if (f.isDirectory()) { if (!['node_modules', '.git', '.venv', 'dist', 'build'].includes(f.name)) go(p); }
      else if (f.isFile() && /\.(ya?ml|ts|mjs|json|py|csv|md)$/.test(f.name) && !isKey(f.name) && statSync(p).size < 2e6) { const h = shaFile(p)!; if (!out.has(h)) out.set(h, p); }
    }
  };
  dirs.forEach(go);
  return out;
}

export function snapshot(o: SnapshotOptions = {}): Manifest {
  const to = o.to ?? SNAPSHOT, now = o.now ?? isoWithOffset(), say = o.say ?? (() => {}), file = join(to, 'manifest.json'), runs = join(REPO_ROOT, o.runs ?? RUNS), dry = !!o.dry;
  const before = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Manifest) : null;
  const copy = (from: string, dst: string): void => { if (!dry && from !== dst) put(from, dst); };
  const m: Manifest = before ?? { schema: 'amp-paper-regression/0', about: '', updated: now, totals: {}, engines: {}, materials: {}, entries: [], missing: [] };
  m.updated = now;
  m.about = 'Inputs, results and engine versions of all frozen paper reproductions, for repeating them on a later engine. Do not edit: each file is checked by its hash. Measured values appear only as the reference numbers of finished comparisons; key files, papers and result texts are not included. Command: node packages/eval/src/regress/cli.ts';
  let index: Map<string, string> | null = null;
  const lost = (h: string): string | null => (index ??= indexOf(o.search ?? [])).get(h) ?? null;
  const label = (p: string): string => { const s = (o.search ?? []).find((d) => p.startsWith(d)); return s ? `earlier working copy, <scratch>/${relative(s, p)}` : relative(REPO_ROOT, p); };

  // engine states: the present one whole, others as differences to it
  const present = engineHash(REPO_ROOT);
  const solvedOn = (h: string): boolean => existsSync(runs) && readdirSync(runs).some((p) => { const d = join(runs, p); return statSync(d).isDirectory() && readdirSync(d).some((x) => { const f = join(d, x, 'run.json'); return existsSync(f) && (JSON.parse(readFileSync(f, 'utf8')) as { engine?: { source?: string } }).engine?.source === h; }); });
  // the working tree is stored when it is the first engine or a frozen run was solved on it; any other one with --engine-tree
  if (!m.engines[present] && (!Object.keys(m.engines).length || solvedOn(present))) {
    const whole = Object.values(m.engines).find((e) => e.base === null), files: Record<string, string> = {}, remove: string[] = [];
    for (const [root, id] of [[REPO_ROOT, present]] as Array<[string, string]>) Object.assign(m.engines, addEngine(root, id, whole?.source ?? null, files, remove));
  }
  for (const root of o.engines ?? []) { const id = engineHash(root); if (!m.engines[id]) Object.assign(m.engines, addEngine(root, id, Object.values(m.engines).find((e) => e.base === null)!.source, {}, [])); }
  function addEngine(root: string, id: string, base: string | null, files: Record<string, string>, remove: string[]): Manifest['engines'] {
    const old = base ? m.engines[base]!.files : {}, have = new Set<string>();
    for (const p of ENGINE) for (const f of [...walk(join(root, 'packages', p, 'src')).map((x) => `packages/${p}/src/${x}`), `packages/${p}/package.json`]) {
      const h = shaFile(join(root, f))!; have.add(f);
      if (old[f] === h) continue;
      files[f] = h; copy(join(root, f), join(to, 'engine', id, f));
    }
    if (base) remove.push(...Object.keys(old).filter((f) => !have.has(f)));
    say(`engine ${id}: ${Object.keys(files).length} files${base ? ` that differ from ${base}` : ''}`);
    return { [id]: { source: id, base, files, remove, note: root === REPO_ROOT ? `working tree on ${now.slice(0, 10)}` : 'source copy kept by an earlier session' } };
  }
  if (!Object.keys(m.materials).length) for (const f of readdirSync(join(REPO_ROOT, 'materials')).filter((x) => x.endsWith('.yaml'))) { m.materials[`materials/${f}`] = shaFile(join(REPO_ROOT, 'materials', f))!; copy(join(REPO_ROOT, 'materials', f), join(to, 'materials', f)); }

  const missing = (entry: string, path: string, hash_frozen: string, consequence: string): void => { if (!m.missing.some((x) => x.entry === entry && x.hash_frozen === hash_frozen)) m.missing.push({ entry, path, hash_frozen, consequence }); };
  const keep = (e: Entry): void => { const i = m.entries.findIndex((x) => x.id === e.id); if (i < 0) m.entries.push(e); else m.entries[i] = e; say(`${e.id}: ${e.files.length} inputs, ${Object.keys(e.results).length} results, ${e.state}${e.files.some((f) => !f.hash_copy) ? ', NOT COMPLETE' : ''}`); };
  /** A file with this hash: in the repository, in the attempt folder, or in an earlier working copy. */
  const find = (path: string, h: string, near: string[]): [string, string] | null => {
    const live = join(REPO_ROOT, path);
    if (shaFile(live) === h) return [live, 'repository'];
    for (const d of near) for (const f of walk(d)) if (!isKey(f) && shaFile(join(d, f)) === h) return [join(d, f), `copy in ${relative(REPO_ROOT, join(d, f))}`];
    const s = lost(h);
    return s ? [s, label(s)] : null;
  };

  /** The copy this snapshot already holds (its working copy may be gone by now), with the origin written down at that time. */
  const stored = (id: string, path: string, h: string, old?: Entry): [string, string] | null => {
    const f = join(to, 'papers', id, 'files', path);
    return shaFile(f) === h ? [f, old?.files.find((x) => x.path === path)?.source ?? 'snapshot'] : null;
  };

  const papers = readdirSync(runs, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  for (const paper of papers) {
    const dir = join(runs, paper), attempts = readdirSync(dir).flatMap((d) => { const x = /^(.*?)attempt-(\d+)$/.exec(d); return x && existsSync(join(dir, d, 'freeze.json')) ? [{ d, prefix: x[1]!, n: Number(x[2]) }] : []; });
    for (const a of attempts) {
      const id = `${paper}/${a.d}`, old = m.entries.find((e) => e.id === id), folder = join(dir, a.d), has = (d: string, f: string): boolean => existsSync(join(dir, d, f));
      if (old?.state === 'compared') continue;
      const fz = JSON.parse(readFileSync(join(folder, 'freeze.json'), 'utf8')) as Freeze, run = has(a.d, 'run.json') ? (JSON.parse(readFileSync(join(folder, 'run.json'), 'utf8')) as { after_key: boolean; engine: { source: string } }) : null;
      const anyDone = attempts.some((b) => b.prefix === a.prefix && has(b.d, 'comparison.json'));
      const files: FileEntry[] = [];
      for (const [path, h] of Object.entries(fz.files)) {
        if (isKey(path)) throw new Error(`${id}: a key file is listed as an input`);
        const f = find(path, h, [join(folder, 'inputs')]) ?? stored(id, path, h, old);
        if (f) copy(f[0], join(to, 'papers', id, 'files', path)); else missing(id, path, h, run ? 'this attempt cannot be repeated' : 'attempt without a result');
        files.push({ path, hash_frozen: h, hash_now: shaFile(join(REPO_ROOT, path)), hash_copy: f ? shaFile(f[0]) : null, source: f?.[1] ?? 'not found' });
      }
      const results: Record<string, string> = {};
      for (const f of RESULTS) if (has(a.d, f)) { results[f] = shaFile(join(folder, f))!; copy(join(folder, f), join(to, 'papers', id, 'frozen', f)); }
      keep({
        id, papers: [paper], paper, attempt: a.d, kind: 'setup', state: results['comparison.json'] ? 'compared' : !anyDone ? 'open' : run ? 'solved' : 'frozen only',
        blind: fz.key_opened_before === null && !run?.after_key, blind_note: fz.key_opened_before !== null ? `key opened before this freeze (${fz.key_opened_before})` : run?.after_key ? 'solved after the key was opened' : 'key opened after the run or not yet', frozen_at: fz.frozen_at,
        engine: { source: run?.engine.source ?? fz.engine.source, basis: run && run.engine.source !== fz.engine.source ? `recorded by the run; the freeze names ${fz.engine.source}` : 'recorded by the run' }, folder: `papers/${id}`, files, results,
      });
    }
    const s = SCRIPTS[paper];
    if (!s || m.entries.some((e) => e.id === `${paper}/script`)) continue;
    const id = `${paper}/script`, files: FileEntry[] = [], results: Record<string, string> = {}, frozen = new Map<string, string>();   // hash -> name as written
    let frozenAt: string | null = null;
    for (const f of readdirSync(dir).filter((x) => /^frozen.*\.(json|txt)$|\.sha256$|sha256.*\.txt$/.test(x)).concat(walk(join(dir, 'logs')).filter((x) => x.endsWith('.sha256')).map((x) => `logs/${x}`))) {
      const t = readFileSync(join(dir, f), 'utf8');
      if (/^frozen\.(json|txt)$/.test(f)) frozenAt = /\d{4}-\d\d-\d\d[T ][\d:.]+(?:Z| PST)?/.exec(t)?.[0] ?? null;
      for (const x of t.matchAll(/"([^"\n]+)": "([0-9a-f]{64})"/g)) frozen.set(x[2]!, x[1]!);
      for (const x of t.matchAll(/^([0-9a-f]{64})\s+(\S+)$/gm)) frozen.set(x[1]!, x[2]!);
      for (const x of t.matchAll(/^(\S+) sha256 ([0-9a-f]{64})$/gm)) frozen.set(x[2]!, x[1]!);
    }
    const place = (n: string): string => { const c = [join(RUNS, paper, n), n, join(POOL, n)].map((x) => normalize(x)); return c.find((x) => existsSync(join(REPO_ROOT, x))) ?? c[n.startsWith('DevLog/') || n.startsWith('materials/') || n.startsWith('packages/') ? 1 : 0]!; };
    for (const f of walk(dir)) {
      if (LEFT_OUT.test(f)) continue;
      const h = shaFile(join(dir, f))!;
      if (IS_RESULT.test(f)) { results[f] = h; copy(join(dir, f), join(to, 'papers', id, 'frozen', f)); continue; }
      const path = join(RUNS, paper, f);
      files.push({ path, hash_frozen: frozen.has(h) ? h : null, hash_now: h, hash_copy: h, source: 'repository' });
      copy(join(dir, f), join(to, 'papers', id, 'files', path));
    }
    const names = new Set(files.map((f) => f.path));
    for (const [h, n] of frozen) {
      const path = place(n), f = basename(n);
      if (files.some((x) => x.hash_copy === h) || results[f] === h || path.startsWith('packages/') || IS_RESULT.test(f)) continue;
      const hit = find(path, h, [dir]), earlier = names.has(path);   // the folder holds a later version of this file
      const where = earlier ? `earlier/${h.slice(0, 8)}-${f}` : path;
      if (hit) copy(hit[0], earlier ? join(to, 'papers', id, where) : join(to, 'papers', id, 'files', path));
      else missing(id, path, h, 'an earlier version of a file whose final version is kept; its results were replaced and are not published');
      if (hit || !earlier) files.push({ path: earlier ? where : path, hash_frozen: h, hash_now: shaFile(join(REPO_ROOT, path)), hash_copy: hit ? h : null, source: `${hit?.[1] ?? 'not found'}${earlier ? ' (earlier version, not used for solving)' : ''}` });
      if (!earlier) names.add(path);
    }
    keep({ id, papers: s.papers ?? [paper], paper, attempt: 'script', kind: 'script', state: 'compared', blind: s.blind, blind_note: s.note, frozen_at: frozenAt, engine: s.engine, folder: `papers/${id}`, files, results });
  }
  m.entries.sort((a, b) => (a.id < b.id ? -1 : 1));
  const all = m.entries.flatMap((e) => e.files), done = m.entries.filter((e) => e.state === 'compared'), papersOf = (es: Entry[]): number => new Set(es.flatMap((e) => e.papers)).size;
  m.totals = {
    papers: papersOf(m.entries), papers_compared: papersOf(done), papers_open: new Set(m.entries.filter((e) => e.state === 'open').flatMap((e) => e.papers).filter((p) => !done.some((d) => d.papers.includes(p)))).size,
    papers_compared_setup: papersOf(done.filter((e) => e.kind === 'setup')), papers_compared_script: papersOf(done.filter((e) => e.kind === 'script')),
    entries: m.entries.length, entries_compared: done.length, entries_blind: m.entries.filter((e) => e.blind).length, input_files: all.length,
    inputs_from_repository: all.filter((f) => f.source.startsWith('repository')).length, inputs_from_attempt_copies: all.filter((f) => f.source.startsWith('copy in')).length, inputs_from_earlier_working_copies: all.filter((f) => f.source.startsWith('earlier')).length,
    inputs_changed_since_freeze: all.filter((f) => f.hash_frozen && f.hash_frozen !== f.hash_now).length, inputs_not_recovered: m.missing.length, engine_versions: Object.keys(m.engines).length,
  };
  if (!dry) { if (before) copyFileSync(file, join(to, `manifest-before-${now.slice(0, 19).replace(/[-:]/g, '')}.json`)); writeFileSync(file, JSON.stringify(m, null, 1) + '\n'); }
  return m;
}

/** Files of the snapshot whose content is not what the manifest says. */
export function altered(dir: string, m: Manifest, e?: Entry): string[] {
  const out: string[] = [], check = (f: string, h: string | null): void => { if (h && shaFile(join(dir, f)) !== h) out.push(f); };
  for (const x of e ? [e] : m.entries) {
    for (const f of x.files) check(join(x.folder, f.path.startsWith('earlier/') ? f.path : join('files', f.path)), f.hash_copy);
    for (const [f, h] of Object.entries(x.results)) check(join(x.folder, 'frozen', f), h);
  }
  for (const [f, h] of Object.entries(m.materials)) check(f, h);
  for (const [id, a] of Object.entries(m.accepted ?? {})) if (!e || e.id === id) { for (const [f, h] of Object.entries(a.files)) check(join('accepted', id, f), h); (a.earlier ?? []).forEach((x, i) => { for (const [f, h] of Object.entries(x.files)) check(join('accepted', id, `earlier-${i + 1}`, f), h); }); }
  if (!e) for (const [id, s] of Object.entries(m.engines)) for (const [f, h] of Object.entries(s.files)) check(join('engine', id, f), h);
  return out;
}
