// SPDX-License-Identifier: GPL-3.0-or-later
// The list of the fixed set (README.md): one line per file, its checksum (SHA-256) and its path.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

export const HERE = new URL('./', import.meta.url);
export interface Listed { path: string; sha256: string }
export function listed(): Listed[] {
  const at = new URL('checksums.txt', HERE);
  return existsSync(at) ? readFileSync(at, 'utf8').split('\n').filter(Boolean).map((l) => { const m = /^([0-9a-f]{64}) {2}(\S+)$/.exec(l); if (!m) throw new Error(`checksums.txt: '${l}'`); return { sha256: m[1]!, path: m[2]! }; }) : [];
}
/** Files in the folders of the releases, and links and browser records. */
export const present = (): string[] => readdirSync(HERE, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => readdirSync(new URL(`${d.name}/`, HERE)).map((f) => `${d.name}/${f}`)).sort();
