// SPDX-License-Identifier: GPL-3.0-or-later
// Parts of the browser smoke (scripts/e2e-parts.ts): together they are the full list, once each and balanced, and the
// CI job runs every one of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseYaml } from '@amp/spec';
import { inPart, parsePart } from '../scripts/e2e-parts.ts';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { CATALOG } = await import('../src/lib/library/catalog.ts');
const root = new URL('../../../', import.meta.url);
const all = readdirSync(new URL('sims/', root)).filter((f) => f.endsWith('.yaml')).map((f) => f.slice(0, -5)).sort();
const no3d = all.filter((id) => CATALOG.find((e) => e.id === id)?.dimension !== '3D');

test('the parts are disjoint, complete and equal in size to one model, for every list and number of parts', () => {
	assert.ok(no3d.length > 0 && no3d.length < all.length);
	// the last two lengths leave a remainder of 1 and 2 for three parts
	const cut = (r: number) => all.slice(0, all.length - ((all.length - r) % 3));
	for (const list of [all, no3d, cut(1), cut(2), all.slice(0, 2), []]) for (const n of [1, 2, 3, 4, 7]) {
		const parts = Array.from({ length: n }, (_, k) => inPart(list, { i: k + 1, n }));
		assert.deepEqual(parts.flat().sort(), [...list]);
		const sizes = parts.map((p) => p.length);
		assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${list.length} in ${n}: ${sizes}`);
	}
	assert.deepEqual([cut(1).length % 3, cut(2).length % 3], [1, 2]);
});

test('models next to each other in the alphabet go to different parts', () => {
	for (const pre of ['tfln-', 'visible-']) {
		const n = [1, 2, 3].map((i) => inPart(no3d, { i, n: 3 }).filter((id) => id.startsWith(pre)).length);
		assert.ok(Math.max(...n) - Math.min(...n) <= 1, `${pre}: ${n}`);
	}
});

test('--part takes i/n and nothing else; the script stops before it starts anything', () => {
	assert.deepEqual(parsePart(undefined), { i: 1, n: 1 });
	assert.deepEqual(parsePart('2/3'), { i: 2, n: 3 });
	for (const bad of ['0/3', '4/3', '1/0', '', 'two', '1', '1/3/2', '-1/3', '1.5/3', ' 1/3']) assert.throws(() => parsePart(bad), /expected i\/n/, bad);
	const r = spawnSync(process.execPath, ['--no-warnings', new URL('../scripts/e2e-smoke.ts', import.meta.url).pathname, '--part', '4/3'], { encoding: 'utf8' });
	assert.equal(r.status, 2);
	assert.match(r.stderr, /--part 4\/3: expected i\/n/);
});

test('CI runs every part, each with its own log and artifact name', () => {
	const job = (parseYaml(readFileSync(new URL('.github/workflows/ci.yml', root), 'utf8')).data as { jobs: { e2e: { strategy: { 'fail-fast': boolean; matrix: { part: number[] } }; 'timeout-minutes': number; steps: Array<{ run?: string; with?: { name?: string; path?: string } }> } } }).jobs.e2e;
	const run = job.steps.map((s) => s.run ?? '').find((x) => x.includes('pnpm e2e'))!, up = job.steps.at(-1)!.with!;
	const n = Number(/--part \$\{\{ matrix\.part \}\}\/(\d+)/.exec(run)?.[1]);
	assert.deepEqual(job.strategy.matrix.part, Array.from({ length: n }, (_, k) => k + 1));
	assert.equal(job.strategy['fail-fast'], false);
	assert.match(up.name!, /\$\{\{ matrix\.part \}\}/);
	assert.equal(up.path, `logs/${/--tag (.+)$/.exec(run)![1]}-e2e-*`);
});
