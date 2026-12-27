// SPDX-License-Identifier: GPL-3.0-or-later
// The mark has one source (src/lib/ui/mark.svg): the favicon is a copy of it, every icon the page and manifest name exists
// at its stated size, and manifest addresses are relative, so they work under a base path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url));
const size = (f: string) => { const b = read(`static/${f}`); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };

test('favicon is the mark of the headers (scripts/brand-icons.ts)', () => {
	assert.equal(read('static/favicon.svg').toString().trim(), read('src/lib/ui/mark.svg').toString().trim());
	assert.match(read('src/lib/ui/mark.svg').toString(), /^<svg [^>]*viewBox="0 0 16 16"/);
});

test('icons of the page and the manifest exist at their stated size', () => {
	const links = [...read('src/app.html').toString().matchAll(/<link rel="[^"]+" href="%sveltekit\.assets%\/([^"]+)"/g)].map((m) => m[1]!);
	assert.deepEqual(links, ['favicon-32.png', 'favicon.svg', 'apple-touch-icon.png', 'manifest.json']);
	assert.equal(size('favicon-32.png'), '32x32');
	assert.equal(size('apple-touch-icon.png'), '180x180');
	const m = JSON.parse(read('static/manifest.json').toString()) as { start_url: string; scope: string; icons: Array<{ src: string; sizes: string }> };
	for (const i of m.icons) assert.equal(size(i.src), i.sizes);
	for (const u of [m.start_url, m.scope, ...m.icons.map((i) => i.src)]) assert.doesNotMatch(u, /^\/|:/);
});
