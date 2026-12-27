// SPDX-License-Identifier: GPL-3.0-or-later
// The content scan of a release (.claude/skills/release-site) finds emoji and leaves plain text signs alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scan = fileURLToPath(new URL('../../../.claude/skills/release-site/scripts/content-scan.sh', import.meta.url));

test('content scan: emoji are found, ticks, arrows and units are not', () => {
	const dir = mkdtempSync(join(tmpdir(), 'scan-')), f = join(dir, 'a.txt'), list = join(dir, 'list');
	try {
		writeFileSync(list, 'a.txt\n');
		for (const [codes, code] of [[[0x2713], 0], [[0x2192], 0], [[0xb5], 0], [[0xa9], 0], [[0x1f680], 1], [[0x26a0, 0xfe0f], 1], [[0x2705], 1]] as const) {
			writeFileSync(f, `first line\ntext ${String.fromCodePoint(...codes)}\n`);
			const r = spawnSync('sh', [scan, dir, list, dir], { encoding: 'utf8' });
			assert.equal(r.status, code, `${codes.map((c) => c.toString(16)).join(' ')}: ${r.stdout}${r.stderr}`);
			if (code) assert.match(r.stdout, /== emoji\na\.txt:2:/);
		}
	} finally { unlinkSync(f); unlinkSync(list); rmdirSync(dir); }
});
