// SPDX-License-Identifier: GPL-3.0-or-later
// Link to the source and the start of a run. The behaviour in the browser is checked by scripts/e2e-smoke.ts
// (controls); here: the source link is on the About page and shows the mark with a name, and every start of a run goes through the two methods
// that open the Progress tab.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const src = new URL('../src/', import.meta.url);
const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.(svelte|ts)$/.test(f)).map((f) => ({ f, text: readFileSync(new URL(f, src), 'utf8') }));

test('the link to the repository is on the About page and in the help, with the GitHub mark and its name', () => {
	const links = files.flatMap(({ f, text }) => [...text.matchAll(/<a [^>]*href="https:\/\/github\.com\/jwt625\/applied-multiphysics"[^>]*>.*?<\/a>/gs)].map((m) => ({ f, a: m[0] })));
	assert.deepEqual(links.map((l) => l.f).sort(), ['lib/guide/Help.svelte', 'routes/about/+page.svelte']);
	for (const l of links) assert.match(l.a, /<GitHubMark \/>GitHub<\/a>$/);
	assert.match(files.find((x) => x.f === 'lib/ui/TopBar.svelte')!.text, /label: 'About', href: resolve\('\/about'\)/);
	const mark = readFileSync(new URL('lib/ui/github.svg', src), 'utf8');
	assert.match(mark, /viewBox="0 0 16 16" fill="currentColor"/);
	assert.match(readFileSync(new URL('../NOTICE', import.meta.url), 'utf8'), /src\/lib\/ui\/github\.svg: .*Octicons/);
});

test('the header link of the open page does nothing on a plain click', () => {
	const bar = files.find((x) => x.f === 'lib/ui/TopBar.svelte')!.text;
	assert.match(bar, /onclick=\{\(e\) => \(here\(e, l\.id\) \? e\.preventDefault\(\) : take\(e, l\.id, l\.href\)\)\}/);
	assert.match(bar, /const here = [^\n]*\(!!sim \|\| !!edits\) && id === page && !\(e\.metaKey \|\| e\.ctrlKey/);
});

test('every start of a run counts as one, so the workbench opens the Progress tab', () => {
	const session = files.find((x) => x.f.endsWith('workbench/session.svelte.ts'))!.text;
	for (const m of ['requestCompute()', 'computeNow()']) assert.match(session.slice(session.indexOf(`\t${m}`)), /^\t[^\n]*\n\t\tthis\.startSeq\+\+;/, m);
	const direct = files.filter((x) => !x.f.endsWith('session.svelte.ts') && /\bs(?:ess)?\??\.compute\(/.test(x.text)).map((x) => x.f);
	assert.deepEqual(direct, []);
});
