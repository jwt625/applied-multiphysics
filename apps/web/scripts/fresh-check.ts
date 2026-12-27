// SPDX-License-Identifier: GPL-3.0-or-later
// After the build: every record that starts with ...FRESH in the sources (@amp/spec/fresh says why) still starts with a
// spread in the minified files. A minifier that drops it would bring wrong numbers back on the site only.
import ts from 'typescript';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { literals, shipped, ROOT } from '../../../tools/shared-numbers.ts';

export interface Place { where: string; keys: string }
/** Records of the sources that start with ...FRESH. Not in the site: the evaluation package and the material page data (lib/atlas/build.ts), which run in Node. */
export const marked = (): Place[] => shipped().filter((p) => !p.includes('/packages/eval/') && !p.endsWith('/lib/atlas/build.ts')).flatMap((p) => literals(p, readFileSync(p, 'utf8')).filter((l) => l.first === 'FRESH').map((l) => ({ where: `${relative(ROOT, p)}:${l.line}`, keys: l.keys })));

/** Places whose record stands in the built files without its leading spread. A record that is in neither form is not shipped. */
export function lost(places: Place[], built: string[]): Place[] {
  const kept = new Map<string, number>(), plain = new Set<string>(), want = new Map<string, number>();
  for (const s of built) for (const l of literals('built.js', s)) { if (l.first !== null) kept.set(l.keys, (kept.get(l.keys) ?? 0) + 1); else plain.add(l.keys); }
  return places.filter((p) => { const n = (want.get(p.keys) ?? 0) + 1; want.set(p.keys, n); return (kept.get(p.keys) ?? 0) < n && plain.has(p.keys); });
}
function js(dir: string): string[] { return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? js(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : [])); }

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = fileURLToPath(new URL('../build', import.meta.url));
  if (!existsSync(dir)) throw new Error('no build folder: run vite build first');
  const built = js(dir).map((p) => readFileSync(p, 'utf8')), places = marked(), bad = lost(places, built);
  if (!built.some((s) => /Object\.freeze\(\{\}\)/.test(s))) throw new Error('fresh-check: the empty start object is missing from the build');
  if (bad.length) { console.error(`fresh-check: ${bad.length} of ${places.length} records lost their leading spread in the build:\n${bad.map((b) => `  ${b.where} { ${b.keys} }`).join('\n')}`); process.exit(1); }
  console.log(`fresh-check: none of ${places.length} records lost its leading spread in the build`);
}
