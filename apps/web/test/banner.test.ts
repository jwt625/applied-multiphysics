// SPDX-License-Identifier: GPL-3.0-or-later
// The banner of the examples page: its pictures and numbers belong to the models as they stand, and stay small.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { simHash } from '../scripts/preview-inputs.ts';
import { BACK_MESHES, BANNER_MODELS } from '../src/lib/landing/banner-models.ts';

const at = (p: string) => new URL(p, import.meta.url);
interface Made { poster: string; video?: string; seconds?: number }
const M = JSON.parse(readFileSync(at('../src/lib/landing/banner.json'), 'utf8')) as { back: Record<string, Made & { hash: string }>; models: Record<string, { hash: string; values: Array<{ label: string }>; media: Record<string, Made> }> };

test('banner: every picture is there, made from the model file as it stands', () => {
	for (const m of BANNER_MODELS) {
		const r = M.models[m.id];
		assert.ok(r, `${m.id}: run scripts/banner-media.ts`);
		assert.equal(r.hash, simHash(readFileSync(at(`../../../sims/${m.id}.yaml`), 'utf8')), `${m.id}: the model changed, run scripts/banner-media.ts --only ${m.id}`);
		assert.deepEqual(Object.keys(r.media).sort(), m.media.map((x) => x.key).sort(), m.id);
		assert.deepEqual(r.values.map((v) => v.label), m.values.map((v) => v.label), m.id);
	}
	for (const m of BACK_MESHES) {
		assert.ok(!BANNER_MODELS.some((x) => x.id === m.id), `${m.id}: in front and behind`);
		assert.equal(M.back[m.id]?.hash, simHash(readFileSync(at(`../../../sims/${m.id}.yaml`), 'utf8')), `${m.id}: the model changed, run scripts/banner-media.ts --part mesh --only ${m.id}`);
	}
});

test('banner: sizes, and no file without a use', () => {
	const dir = at('../static/previews/banner/'), kb = (f: string) => statSync(new URL(f, dir)).size / 1000, used = new Set<string>();
	let front = 0;
	const take = (x: Made, limit: number) => [x.poster, x.video].reduce((s, f) => { if (!f) return s; used.add(f); assert.ok(kb(f) <= limit, `${f}: ${kb(f)} kB`); return s + kb(f); }, 0);
	for (const m of BANNER_MODELS) for (const x of Object.values(M.models[m.id]!.media)) front += take(x, 600);
	for (const m of BACK_MESHES) take(M.back[m.id]!, 150);
	assert.ok(front <= 2000, `${front} kB`);
	assert.deepEqual(readdirSync(dir).filter((f) => !used.has(f)), []);
});
