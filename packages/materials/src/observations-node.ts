// SPDX-License-Identifier: GPL-3.0-or-later
// Reads materials/observations/ from disk for the checker and the spread report.

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEFAULT_MATERIALS_DIR } from './node.ts';

export const DEFAULT_OBSERVATIONS_DIR = resolve(DEFAULT_MATERIALS_DIR, 'observations');

/** All CSV files by path relative to `dir`, with `/` separators, sorted. */
export function readObservationFiles(dir: string = DEFAULT_OBSERVATIONS_DIR): Map<string, string> {
  if (!existsSync(dir)) throw new Error(`no observations folder at ${dir}`);
  const names = (readdirSync(dir, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.csv')).sort();
  return new Map(names.map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
}
