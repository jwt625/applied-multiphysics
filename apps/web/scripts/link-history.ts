// SPDX-License-Identifier: GPL-3.0-or-later
// Writes src/lib/state/link-history.json: which entries every version of every example had, for links with numbers
// (state/link.ts). Made once from the history up to the last release that wrote such links; links since then name their
// entries, so it is not made again. Needs the full git history.
//   node --no-warnings apps/web/scripts/link-history.ts v0.3.21
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { formOf, sumOf, type Form, type History } from '../src/lib/state/link.ts';

const last = process.argv[2];
if (!last) throw new Error('give the last release that wrote links with numbers');
const git = (...a: string[]): string => execFileSync('git', a, { cwd: new URL('../../../', import.meta.url), maxBuffer: 2 ** 30 }).toString();
// every version on the main line: before 0.2.0 each change went live without a release
const versions = new Map<string, Set<string>>();
for (const l of git('ls-tree', '-r', last, 'sims/').split('\n')) { const m = /blob (\w+)\tsims\/([^/]+)\.yaml$/.exec(l); if (m) versions.set(m[2]!, new Set([m[1]!])); }
for (const l of git('log', '--raw', '--no-abbrev', '--no-renames', '--format=', last, '--', 'sims').split('\n')) { const m = /^:\d+ \d+ \w+ (\w+) \w\tsims\/([^/]+)\.yaml$/.exec(l); if (m && !/^0+$/.test(m[1]!)) versions.get(m[2]!)?.add(m[1]!); }
const out: Record<string, History> = {};
let all = 0;
for (const [id, blobs] of [...versions].sort(([a], [b]) => (a < b ? -1 : 1))) {
	const seen = new Set<string>(), forms = new Map<string, Form>();
	let newest: Map<string, string> | null = null, sum = '';
	for (const b of blobs) {
		const data = parseYaml(git('cat-file', 'blob', b)).data;
		if (!data) continue;
		const s = await sumOf(data);
		if (seen.has(s)) continue;
		seen.add(s);
		const { lists, plain } = formOf(data);
		if (!newest) { newest = plain; sum = s; }
		const other = [...plain].filter(([p, v]) => newest!.get(p) !== v).map(([p]) => p), f: Form = { lists, ...(other.length ? { other } : {}) };
		forms.set(JSON.stringify(f), f);
	}
	all += seen.size;
	out[id] = { last: sum, n: seen.size, forms: [...forms.values()] };
}
const text = `{\n${Object.entries(out).map(([id, h]) => `${JSON.stringify(id)}:${JSON.stringify(h)}`).join(',\n')}\n}\n`;
writeFileSync(new URL('../src/lib/state/link-history.json', import.meta.url), text);
process.stdout.write(`${Object.keys(out).length} examples, ${all} versions, ${Object.values(out).filter((h) => h.forms.length > 1).length} with more than one make-up, ${text.length} bytes\n`);
