// SPDX-License-Identifier: GPL-3.0-or-later
// Last step of `pnpm build`: the finished site must hold nothing of the folders kept on this machine only
// (materials-private/, eval-private/): neither their names, nor the ids of their values, nor runs of their curve points.
// The Materials pages must also be free of internal wording (INTERNAL).
// Where the folders do not exist (hosted build) only the names are searched.
// Usage: node scripts/private-check.ts [buildDir]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const files = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)) : []);

/** Texts that must not appear, from the private folders of a repository. */
export function needles(repo: string): string[] {
	const out = ['materials-private', 'eval-private'];
	for (const f of files(join(repo, 'materials-private'))) {
		if (!f.endsWith('.csv') || f.endsWith('.sources.csv')) continue;
		const lines = readFileSync(f, 'utf8').split(/\r?\n/).slice(1).filter(Boolean);
		if (/[/\\]curves[/\\]/.test(f)) {
			// four values in a row, as a JSON or YAML list
			const y = lines.slice(0, 4).map((l) => Number(l.split(',')[1]));
			if (y.length === 4 && new Set(y).size === 4 && y.every(Number.isFinite)) out.push(y.join(','), y.join(', '));
		} else for (const l of lines) { const id = l.split(',')[0]!.replace(/"/g, ''); if (/^[a-z0-9][\w.-]*--.+--\d+$/.test(id)) out.push(id); }
	}
	return [...new Set(out)];
}

export function scan(build: string, words: readonly string[]): Array<{ file: string; text: string }> {
	const hits: Array<{ file: string; text: string }> = [];
	for (const f of files(build)) {
		if (/\.(webp|png|jpg|wasm|ico)$/.test(f)) continue;
		const t = readFileSync(f, 'utf8');
		// an id must end there: value 1 is not value 12
		for (const w of words) {
			let i = t.indexOf(w);
			if (/--\d+$/.test(w)) while (i >= 0 && /\d/.test(t[i + w.length] ?? '')) i = t.indexOf(w, i + 1);
			if (i >= 0) hits.push({ file: f.slice(build.length + 1), text: w });
		}
	}
	return hits;
}

/** Wording of the tables and notes that no reader should see: row ids, file and note names, internal decisions. */
export const INTERNAL = /\w--\d{3}(?!\d)|\w--\w+--\d|\bDecided on\b|DUPLICATE|id retired|stored before|page image read|text layer read|page render|DevLog|materials\/[\w-]+\.yaml(?=[^"']* )|sims\/[\w-]+\.yaml|validation\/\w|-atlas\b|\/Users\//;
/** The Materials pages and downloads that hold such wording. */
export function internal(build: string): Array<{ file: string; text: string }> {
	return files(build).filter((f) => /[/\\](materials(\.html|[/\\][^/\\]+\.(html|json|csv|yaml)))$/.test(f)).flatMap((f) => {
		const t = readFileSync(f, 'utf8'), m = INTERNAL.exec(t);
		return m ? [{ file: f.slice(build.length + 1), text: t.slice(Math.max(0, m.index - 40), m.index + 60) }] : [];
	});
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	const build = resolve(process.argv[2] ?? 'build');
	const words = needles(resolve(import.meta.dirname, '../../..')), n = files(build).length;
	if (!n) { console.error(`private check: no build in ${build}`); process.exit(1); }
	const hits = [...scan(build, words), ...internal(build)];
	for (const h of hits.slice(0, 20)) console.error(`private check: ${h.file} holds ${h.text}`);
	if (hits.length) process.exit(1);
	console.log(`private check: ${n} files, ${words.length} texts, nothing found`);
}
