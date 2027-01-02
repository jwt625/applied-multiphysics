// SPDX-License-Identifier: GPL-3.0-or-later
// The counts in README.md against the catalog, the evaluation cases and the result records, so that they cannot drift apart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NEWS_ABOVE, aboutOf } from '../src/lib/about/readme.ts';
import { pointsOf, type MeasuredRecord } from '../src/lib/measured/record.ts';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const cat = await import('../src/lib/library/catalog.ts');
const { loadFrom, readPublic } = await import('../src/lib/atlas/disk.server.ts');
const { parseCsv } = await import('../../../packages/materials/src/observations.ts');

const repo = new URL('../../../', import.meta.url);
const readme = readFileSync(new URL('README.md', repo), 'utf8');
const files = (dir: string, end: string) => readdirSync(new URL(dir, repo)).filter((f) => f.endsWith(end));
const has = (line: string) => assert.ok(readme.includes(line), `README.md must say: ${line}`);

test('README: materials and values, as the materials page counts them', () => {
	const root = fileURLToPath(repo), all = loadFrom(root).materials.map((m) => m.summary);
	const shown = all.reduce((n, m) => n + m.values, 0);
	const inTables = [...readPublic(root).tables].filter(([f]) => !f.includes('curves/') && !f.endsWith('.sources.csv')).reduce((n, [, t]) => n + parseCsv(t).rows.length, 0);
	const en = (n: number) => n.toLocaleString('en');
	has(`| ${all.length} materials, ${en(shown)} values with conditions, sources and licences: ${en(inTables)} collected in tables and ${en(shown - inTables)} more in the simulation library, a curve counts once;`);
});

test('README: number of models, cases, papers and measured values', () => {
	const records = files('eval/measured/', '.json').map((f) => JSON.parse(readFileSync(new URL(`eval/measured/${f}`, repo), 'utf8')) as MeasuredRecord);
	const inRecords = new Set(records.flatMap((r) => r.sims));
	has(`| ${cat.LISTED_ENTRIES.length} models with previews;`);
	has(`| ${cat.LISTED_ENTRIES.filter((e) => inRecords.has(e.id)).length} models compared with measurements from ${new Set(records.map((r) => r.citation)).size} published papers |`);
	const n = Object.fromEntries((['a', 'b', 'c'] as const).map((k) => [k, files(`eval/cases/${k}/`, '.yaml').length])) as Record<'a' | 'b' | 'c', number>;
	has(`: ${n.a + n.b + n.c} cases.`);
	has(`| a | ${n.a} |`); has(`| b | ${n.b} | published papers, ${records.length} of them the measured examples; ${files('eval/cases/b/', '.yaml').filter((f) => /(^|\/)LIB-/.test(f)).length} comparisons made for library models, mostly with formulas |`); has(`| c | ${n.c} |`);
	// one value solved with two sets of crystal constants counts once, as on the dashboard
	const count: Record<string, number> = {};
	for (const r of records) for (const p of pointsOf(r.targets)) if (p[0]!.gated) {
		const k = `${p[0]!.reference === 'measured' ? 'measured' : 'calculated'} ${['fail', 'pending', 'pass'].find((s) => p.some((t) => t.status === s))}`;
		count[k] = (count[k] ?? 0) + 1;
	}
	const c = (k: string) => count[k] ?? 0;
	has(`Comparisons with measurements: ${c('measured pass')} values are within their limits, ${c('measured fail')} miss, ${c('measured pending')} are pending.`);
	has(`Comparisons with calculations, counted separately: ${c('calculated pass')} within, ${c('calculated fail')} miss.`);
});

test('About page: shows the README sections, links resolved, no Markdown left over', () => {
	const about = aboutOf(readme), text = JSON.stringify(about);
	assert.equal(about.intro.length, 1);
	assert.equal(about.sections.filter((s) => s.title === NEWS_ABOVE).length, 1, `"What is new" stands above the section ${NEWS_ABOVE}`);
	for (const s of about.sections) assert.ok(s.blocks.length, s.title);
	assert.deepEqual(about.sections.map((s) => s.blocks[0]!.kind), ['table', 'table', 'list', 'list', 'code', 'p']);
	assert.ok(!/\*\*|\]\(|`|DevLog/.test(text), 'Markdown or internal names on the About page');
	assert.ok(text.includes('"href":"/materials"') && text.includes(`${cat.LISTED_ENTRIES.length} models with previews;`));
	assert.throws(() => aboutOf(readme.replace('**Engine**', '')), /Engine/);
});
