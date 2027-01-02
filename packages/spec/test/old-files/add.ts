// SPDX-License-Identifier: GPL-3.0-or-later
// Adds the model files of a release to the fixed set (README.md). Never changes or removes a file that is there.
//   node --no-warnings packages/spec/test/old-files/add.ts <tag> [<tag> ...]   e.g. v1.0.0, oldest first
//        --dry             only print what would be added and what the set covers
// Reads `sims/` of the tags (git, read only), takes the files that together hold everything the set does not hold yet
// (uses.ts), copies them unchanged into the folder of the release in which their content came up first, and adds their
// checksums. Files that a later one of the tags changed are preferred: they are the ones that only old copies still hold.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../src/index.ts';
import { spaceOf, usesOf } from './uses.ts';
import { HERE, listed } from './set.ts';

interface Candidate { id: string; tag: string; text: Buffer; changed: boolean; uses: Set<string> }
const args = process.argv.slice(2), dry = args.includes('--dry'), tags = args.filter((a) => !a.startsWith('--'));
if (!tags.length) throw new Error('name the tags, oldest first');
const git = (...a: string[]): Buffer => execFileSync('git', a, { cwd: fileURLToPath(HERE), maxBuffer: 1 << 28 });
const data = (b: Buffer): Record<string, unknown> => parseYaml(b.toString('utf8')).data as Record<string, unknown>;

const found = new Map<string, Candidate>(), last = new Map<string, string>();
for (const tag of tags) for (const l of git('ls-tree', '--full-tree', tag, 'sims/').toString().split('\n')) {
  const m = /^\d+ blob (\w+)\tsims\/(.+)\.yaml$/.exec(l); if (!m) continue;
  const key = `${m[2]} ${m[1]}`; last.set(m[2]!, key);
  if (!found.has(key)) { const text = git('cat-file', 'blob', m[1]!); found.set(key, { id: m[2]!, tag, text, changed: false, uses: usesOf(data(text)) }); }
}
for (const [k, c] of found) c.changed = last.get(c.id) !== k;

const have = listed(), held = new Set(have.flatMap((f) => [...usesOf(data(readFileSync(new URL(f.path, HERE))))])), sums = new Set(have.map((f) => f.sha256));
const sha = (b: Buffer): string => createHash('sha256').update(b).digest('hex');
const all = [...found.values()], open = new Set(all.flatMap((c) => [...c.uses]).filter((u) => !held.has(u))), wanted = open.size;
let pick: Candidate[] = [];
while (open.size) {
  let best: Candidate | null = null, most = 0;
  for (const c of all) { const n = [...c.uses].filter((u) => open.has(u)).length / (c.text.length ** 0.7 * (c.changed ? 0.5 : 1)); if (n > most) { most = n; best = c; } }
  pick.push(best!); for (const u of best!.uses) open.delete(u);
}
// a file taken early may be covered by later ones
for (const c of [...pick].sort((a, b) => b.text.length - a.text.length)) {
  const rest = new Set([...held, ...pick.filter((p) => p !== c).flatMap((p) => [...p.uses])]);
  if ([...c.uses].every((u) => rest.has(u))) pick = pick.filter((p) => p !== c);
}
pick = pick.filter((c) => !sums.has(sha(c.text))).sort((a, b) => tags.indexOf(a.tag) - tags.indexOf(b.tag) || (a.id < b.id ? -1 : 1));
if (!dry) for (const c of pick) {
  const path = `${c.tag}/${c.id}.yaml`, to = new URL(path, HERE);
  if (existsSync(to)) throw new Error(`${path} is there with other content: files of the set are never changed`);
  mkdirSync(new URL('.', to), { recursive: true }); writeFileSync(to, c.text, { flag: 'wx' });
  appendFileSync(new URL('checksums.txt', HERE), `${sha(c.text)}  ${path}\n`);
}

const kinds = (u: Iterable<string>): string => { const n = new Map<string, number>(); for (const x of u) { const k = x.split(' ')[0]!; n.set(k, (n.get(k) ?? 0) + 1); } return [...n].map(([k, v]) => `${k} ${v}`).join(', '); };
const now = new Set([...held, ...pick.flatMap((c) => [...c.uses])]), total = new Set(all.flatMap((c) => [...c.uses])), missing = [...total].filter((u) => !now.has(u));
process.stdout.write(`${all.length} different files in ${tags.length} releases; ${wanted} uses were not in the set
${dry ? 'would add' : 'added'} ${pick.length} files, ${pick.reduce((s, c) => s + c.text.length, 0)} bytes, ${pick.filter((c) => c.changed).length} of them changed or gone in a later release
${pick.map((c) => `  ${c.tag}/${c.id} (${spaceOf(data(c.text))})`).join('\n')}
covered: ${[...total].filter((u) => now.has(u)).length} of ${total.size} uses (${kinds(total)})
${missing.length ? `NOT covered:\n  ${missing.join('\n  ')}\n` : 'nothing of these releases is left out\n'}`);
