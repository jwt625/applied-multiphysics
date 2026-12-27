// SPDX-License-Identifier: GPL-3.0-or-later
// After the build: every record that starts with ...FRESH in the sources (@amp/spec/fresh says why) still starts with a
// spread in the minified files. A minifier that drops it would bring wrong numbers back on the site only.
// Counted per built file: the plugin freshRecord (vite.config.ts, pages and workers) writes down which records go into
// each file before it is minified; this script then compares every file of the build with that list.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { literals, shipped, ROOT } from '../../../tools/shared-numbers.ts';

export interface Place { where: string; keys: string }
/** Records of the sources that start with ...FRESH, the evaluation package and the material page data included (they are not shipped, which does no harm here). */
export const marked = (): Place[] => shipped().flatMap((p) => literals(p, readFileSync(p, 'utf8')).filter((l) => l.first === 'FRESH').map((l) => ({ where: `${relative(ROOT, p)}:${l.line}`, keys: l.keys })));

/** Per kind of record (its keys): how many start with a spread and how many do not. */
export type Count = Record<string, { spread: number; plain: number }>;
export function count(text: string, kinds: Set<string>, into: Count = {}): Count {
  for (const l of literals('built.js', text)) if (kinds.has(l.keys)) { const c = (into[l.keys] ??= { spread: 0, plain: 0 }); if (l.first === null) c.plain++; else c.spread++; }
  return into;
}
/**
 * Kinds of record that lost a leading spread in one built file: the minified file has more records of the kind without
 * a spread than went into it. A record that is not in the file, or that the minifier removed as unused, is no loss.
 */
export const lost = (before: Count, after: Count): string[] => Object.entries(after).flatMap(([k, a]) => { const n = a.plain - (before[k]?.plain ?? 0); return n > 0 ? [`${n} x { ${k} }`] : []; });

const RECORD = fileURLToPath(new URL('../.svelte-kit/fresh-record.json', import.meta.url));
const record: Record<string, Count> = {};
let kinds: Set<string> | undefined;
/** Vite plugin: writes the counts of every built file before minification to .svelte-kit/fresh-record.json. */
export function freshRecord(): Plugin {
  return {
    name: 'amp-fresh-record', apply: 'build',
    generateBundle(_, bundle) {
      kinds ??= new Set(marked().map((p) => p.keys));
      for (const c of Object.values(bundle)) {
        if (c.type !== 'chunk') continue;
        const n: Count = {}; for (const m of Object.values(c.modules)) if (m.code) count(m.code, kinds, n);
        record[basename(c.fileName)] = n;
      }
      mkdirSync(dirname(RECORD), { recursive: true }); writeFileSync(RECORD, JSON.stringify(record));
    },
  };
}
function js(dir: string): string[] { return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? js(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : [])); }

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = fileURLToPath(new URL('../build', import.meta.url));
  if (!existsSync(dir) || !existsSync(RECORD)) throw new Error('no build: run vite build first');
  const places = marked(), all = new Set(places.map((p) => p.keys)), rec = JSON.parse(readFileSync(RECORD, 'utf8')) as Record<string, Count>, bad: string[] = [];
  let files = 0, kept = 0;
  for (const p of js(dir)) {
    const after = count(readFileSync(p, 'utf8'), all), before = rec[basename(p)], name = relative(dir, p);
    if (!before) { if (Object.keys(after).length) bad.push(`${name}: not in the list written during the build`); continue; }
    const spreads = Object.values(after).reduce((a, c) => a + c.spread, 0);
    kept += spreads; if (spreads) files++;
    bad.push(...lost(before, after).map((x) => `${name}: ${x}`));
  }
  if (!kept) bad.push('no record with a leading spread in the whole build');
  if (bad.length) { console.error(`fresh-check: records without their leading spread in the build:\n${bad.map((b) => `  ${b}`).join('\n')}`); process.exit(1); }
  console.log(`fresh-check: ${kept} records in ${files} built files kept their leading spread (${places.length} places in the sources)`);
}
