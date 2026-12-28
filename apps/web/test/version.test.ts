// SPDX-License-Identifier: GPL-3.0-or-later
// One version for the whole site: both package files and the newest numbered entry of CHANGELOG.md agree. Changes that wait
// for the next release stand above it under "Unreleased" (.claude/skills/release-site/scripts/merge-pr.sh).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f: string) => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8');
const version = (f: string) => (JSON.parse(read(f)) as { version: string }).version;

test('version: package files and changelog agree, entries fall in number and date', () => {
	const entries = [...read('CHANGELOG.md').matchAll(/^## (.*)$/gm)].map((m) => m[1]!);
	// lines of a branch without a number yet stand on top; the merge asks for the number
	if (entries[0] === 'Unreleased') entries.shift();
	const parsed = entries.map((e) => /^(\d+)\.(\d+)\.(\d+) - (\d{4}-\d{2}-\d{2})$/.exec(e) ?? assert.fail(`CHANGELOG.md heading: ${e}`));
	assert.equal(version('package.json'), entries[0]!.split(' ')[0]);
	assert.equal(version('apps/web/package.json'), version('package.json'));
	for (let i = 1; i < parsed.length; i++) {
		const [a, b] = [parsed[i - 1]!, parsed[i]!], [x, y] = [a, b].map((p) => p.slice(1, 4).map(Number)) as [number[], number[]];
		const d = x.map((v, k) => v - y[k]!).find((v) => v !== 0) ?? 0;
		assert.ok(d > 0, `${a[0]} is not above ${b[0]}`);
		assert.ok(a[4]! >= b[4]!, `${a[0]} is dated before ${b[0]}`);
	}
});
