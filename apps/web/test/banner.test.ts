// SPDX-License-Identifier: GPL-3.0-or-later
// The banner of the examples page: its pictures and numbers belong to the models as they stand, and stay small.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { simHash } from '../scripts/preview-inputs.ts';
import { BANNER_MODELS } from '../src/lib/landing/banner-models.ts';

const at = (p: string) => new URL(p, import.meta.url);
interface Made { poster: string; video?: string; seconds?: number }
const M = JSON.parse(readFileSync(at('../src/lib/landing/banner.json'), 'utf8')) as { mosaic: string; models: Record<string, { hash: string; values: Array<{ label: string }>; media: Record<string, Made>; back: Record<string, Made> }> };

test('banner: every picture is there, made from the model file as it stands', () => {
	for (const m of BANNER_MODELS) {
		const r = M.models[m.id];
		assert.ok(r, `${m.id}: run scripts/banner-media.ts`);
		assert.equal(r.hash, simHash(readFileSync(at(`../../../sims/${m.id}.yaml`), 'utf8')), `${m.id}: the model changed, run scripts/banner-media.ts --only ${m.id}`);
		assert.deepEqual(Object.keys(r.media).sort(), m.media.map((x) => x.key).sort(), m.id);
		assert.deepEqual(r.values.map((v) => v.label), m.values.map((v) => v.label), m.id);
	}
});

test('banner: sizes, and no file without a use', () => {
	const dir = at('../static/previews/banner/'), kb = (f: string) => statSync(new URL(f, dir)).size / 1000, used = new Set([M.mosaic]);
	let front = 0;
	for (const m of BANNER_MODELS) for (const [kind, limit] of [['media', 600], ['back', 300]] as const) for (const x of Object.values(M.models[m.id]![kind])) for (const f of [x.poster, x.video]) if (f) { used.add(f); assert.ok(kb(f) <= limit, `${f}: ${kb(f)} kB`); if (kind === 'media') front += kb(f); }
	assert.ok(front <= 2000, `${front} kB`);
	assert.deepEqual(readdirSync(dir).filter((f) => !used.has(f)), []);
});
