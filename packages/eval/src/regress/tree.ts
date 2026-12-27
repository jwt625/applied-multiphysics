// SPDX-License-Identifier: GPL-3.0-or-later
// One solve folder per paper: a small copy of the repository with the engine under test, the frozen inputs, and none of
// the stored results. Solves run inside it, so they cannot find an earlier number, and later edits cannot reach them.

import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readlinkSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { REPO_ROOT } from '../node-io.ts';
import { ENGINE, engineHash, put, walk, type Entry, type Manifest } from './common.ts';

function copy(from: string, to: string): void {
  const s = lstatSync(from);
  mkdirSync(dirname(to), { recursive: true });
  if (s.isSymbolicLink()) symlinkSync(readlinkSync(from), to);
  else if (s.isDirectory()) { mkdirSync(to, { recursive: true }); for (const f of readdirSync(from)) copy(join(from, f), join(to, f)); } else copyFileSync(from, to, constants.COPYFILE_EXCL);
}
/** Links between our packages are relative and must stay inside the folder; third-party modules (200 MB) are only linked. */
function linkModules(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(from)) if (f === '@amp') copy(join(from, f), join(to, f)); else if (!f.startsWith('.')) symlinkSync(join(from, f), join(to, f));
}

/** `engine`: 'repo' (the working tree) or a version of the manifest. Returns the hash of the engine in the folder. */
export function makeTree(snap: string, m: Manifest, e: Entry | null, to: string, engine = 'repo'): string {
  if (existsSync(to)) throw new Error(`refused: ${to} exists. Every run gets a new folder`);
  mkdirSync(join(to, 'packages'), { recursive: true });
  for (const p of readdirSync(join(REPO_ROOT, 'packages'))) {
    const src = join(REPO_ROOT, 'packages', p);
    if (!existsSync(join(src, 'package.json'))) continue;
    const old = engine !== 'repo' && (ENGINE as readonly string[]).includes(p);
    for (const d of ['package.json', 'node_modules', 'src', 'scripts']) if (existsSync(join(src, d)) && !(old && d !== 'node_modules')) (d === 'node_modules' ? linkModules : copy)(join(src, d), join(to, 'packages', p, d));
  }
  if (engine !== 'repo') {
    const s = m.engines[engine]; if (!s) throw new Error(`no engine version '${engine}' (there are: ${Object.keys(m.engines).join(', ')})`);
    const files = new Map<string, string>();
    for (const x of [s.base ? m.engines[s.base]! : null, s]) if (x) for (const f of Object.keys(x.files)) files.set(f, join(snap, 'engine', x.source, f));
    for (const f of s.remove) files.delete(f);
    for (const [f, from] of files) put(from, join(to, f));
  }
  copy(join(REPO_ROOT, 'eval/schema'), join(to, 'eval/schema'));  // imported by the evaluation package; format rules, no numbers
  symlinkSync(join(REPO_ROOT, 'node_modules'), join(to, 'node_modules'));
  const now = engineHash(to);
  if (engine !== 'repo' && now !== engine) throw new Error(`the engine in the snapshot is not version ${engine} (hash ${now})`);
  if (e) {
    for (const f of walk(join(snap, e.folder, 'files'))) put(join(snap, e.folder, 'files', f), join(to, f));
    for (const f of Object.keys(m.materials)) if (!existsSync(join(to, f))) put(join(snap, f), join(to, f));
  }
  return now;
}
