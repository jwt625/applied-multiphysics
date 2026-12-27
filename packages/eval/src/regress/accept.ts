// SPDX-License-Identifier: GPL-3.0-or-later
// Takes the numbers of a finished regression run as the new reference, with the reason. The frozen numbers stay: every
// later report still says how far it is from them. Numbers accepted before stay too, with their reason (`earlier`).

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isoWithOffset } from '../node-io.ts';
import { put, shaFile, SNAPSHOT, type Accepted, type Manifest } from './common.ts';
import { SCRIPTS } from './scripts.ts';
import type { Report } from './run.ts';

export interface AcceptOptions { from: string; ids: string[]; reason: string; snapshot?: string; /** also take a changed verdict */ verdict?: boolean; say?: (s: string) => void }

export function accept(o: AcceptOptions): void {
  const snap = o.snapshot ?? SNAPSHOT, file = join(snap, 'manifest.json'), m = JSON.parse(readFileSync(file, 'utf8')) as Manifest, run = JSON.parse(readFileSync(o.from, 'utf8')) as { schema: string; level: string; reports: Report[] }, say = o.say ?? (() => {});
  if (run.schema !== 'amp-regress/0' || run.level === 'merge') throw new Error("accept: needs the report.json of a 'stage', 'daily' or 'moved' run. Records of measured cases are made again with measured-record.ts");
  if (o.reason.trim().length < 15) throw new Error('accept: give the reason in words, e.g. --reason "linear tetrahedra use the matched integration rule"');
  if (!o.ids.length) throw new Error('accept: name the runs, one by one');
  // everything is checked before anything is written
  const list = o.ids.map((id) => {
    const r = run.reports.find((x) => x.id === id), e = m.entries.find((x) => x.id === id);
    if (!r || !e) throw new Error(`accept: '${id}' is not in that report (it has: ${run.reports.map((x) => x.id).join(', ')})`);
    if ((r.max_rel as unknown) === 'infinite') r.max_rel = null;
    if (r.from_frozen && (r.from_frozen.max_rel as unknown) === 'infinite') r.from_frozen.max_rel = null;
    if (!r.engine || !['same', 'within', 'moved', 'verdict changed'].includes(r.status)) throw new Error(`accept: '${id}' cannot be accepted: ${r.status}${r.notes.length ? ` (${r.notes.join('; ')})` : ''}`);
    if ((r.verdicts.length || r.from_frozen?.verdicts.length) && !o.verdict) throw new Error(`accept: '${id}' changes a verdict (${[...r.verdicts, ...(r.from_frozen?.verdicts ?? [])].map((v) => `${v.target} ${v.before} -> ${v.now}`).join('; ')}). Look at it first, tell the owner, then add --verdict`);
    const base = join(dirname(o.from), id.replaceAll('/', '--')), n = readdirSync(dirname(o.from)).filter((f) => f === id.replaceAll('/', '--') || new RegExp(`^${id.replaceAll('/', '--').replace(/[.]/g, '\\.')}-\\d+$`).test(f)).length, folder = n > 1 ? `${base}-${n}` : base, files = new Map<string, string>();
    if (e.kind === 'setup') files.set('result.json', join(folder, 'result.json'));
    else {
      const s = SCRIPTS[e.paper]!, at = `DevLog/research/paper-pool/runs/${e.paper}`;
      for (const c of [...s.base, ...(run.level === 'moved' ? s.more : [])]) for (const f of Object.keys(c.out)) files.set(f, join(folder, 'tree', at, f));
      if (s.grade && existsSync(join(folder, 'grade', at, s.grade.out))) files.set(`grade-${s.grade.out}`, join(folder, 'grade', at, s.grade.out));
    }
    for (const f of files.values()) if (!existsSync(f)) throw new Error(`accept: ${f} is gone; repeat the run`);
    for (const [f, h] of Object.entries(m.accepted?.[id]?.files ?? {})) if (shaFile(join(snap, 'accepted', id, f)) !== h) throw new Error(`accept: accepted/${id}/${f} is not as recorded; run 'verify' first`);
    return { id, r, files };
  });
  for (const { id, r, files } of list) {
    const to = join(snap, 'accepted', id), entry: Accepted = { engine: r.engine!, on: isoWithOffset(), reason: o.reason.trim(), from_frozen: r.from_frozen ?? { max_rel: r.max_rel, where: r.where, verdicts: r.verdicts, notes: [...r.modes, ...r.notes.filter((x) => /missing/.test(x))] }, files: {} };
    mkdirSync(to, { recursive: true });
    const old = m.accepted?.[id];
    if (old) {
      const { earlier = [], ...last } = old, kept = join(to, `earlier-${earlier.length + 1}`);
      for (const f of Object.keys(last.files)) put(join(to, f), join(kept, f));
      for (const f of Object.keys(last.files)) if (!files.has(f)) rmSync(join(to, f));
      entry.earlier = [...earlier, last];
    }
    for (const [f, from] of files) { copyFileSync(from, join(to, f)); entry.files[f] = shaFile(join(to, f))!; }
    (m.accepted ??= {})[id] = entry;
    say(`${id}: accepted, ${files.size} file(s), engine ${entry.engine}${entry.earlier ? `; ${entry.earlier.length} earlier acceptance(s) kept` : ''}`);
  }
  m.accepted = Object.fromEntries(Object.entries(m.accepted ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(file, JSON.stringify(m, null, 1) + '\n');
}
