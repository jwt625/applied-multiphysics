// SPDX-License-Identifier: GPL-3.0-or-later
// The banner of the examples page and the model shown large in each section: their pictures and numbers belong to the models as they stand, and stay small.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { simHash } from '../scripts/preview-inputs.ts';
import { BACK_MESHES, BANNER_MODELS } from '../src/lib/landing/banner-models.ts';
import { heroPlace } from '../src/lib/landing/hero-layout.ts';
import { HERO_MODELS } from '../src/lib/landing/hero-models.ts';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { CATEGORIES, LISTED_ENTRIES } = await import('../src/lib/library/catalog.ts');

const at = (p: string) => new URL(p, import.meta.url);
interface Made { poster: string; video?: string; seconds?: number }
const M = JSON.parse(readFileSync(at('../src/lib/landing/banner.json'), 'utf8')) as { back: Record<string, Made & { hash: string }>; models: Record<string, { hash: string; values: Array<{ label: string }>; media: Record<string, Made> }> };

test('banner: every picture is there, made from the model file as it stands', () => {
	for (const m of [...BANNER_MODELS, ...HERO_MODELS]) {
		const r = M.models[m.id];
		assert.ok(r, `${m.id}: run scripts/banner-media.ts`);
		assert.equal(r.hash, simHash(readFileSync(at(`../../../sims/${m.id}.yaml`), 'utf8')), `${m.id}: the model changed, run scripts/banner-media.ts --only ${m.id}`);
		assert.deepEqual(Object.keys(r.media).sort(), m.media.map((x) => x.key).sort(), m.id);
		assert.deepEqual(r.values.map((v) => v.label), m.values.map((v) => v.label), m.id);
	}
	for (const m of BACK_MESHES) {
		assert.ok(![...BANNER_MODELS, ...HERO_MODELS].some((x) => x.id === m.id), `${m.id}: shown large and behind the banner`);
		assert.equal(M.back[m.id]?.hash, simHash(readFileSync(at(`../../../sims/${m.id}.yaml`), 'utf8')), `${m.id}: the model changed, run scripts/banner-media.ts --part mesh --only ${m.id}`);
	}
});

test('banner: sizes, and no file without a use', () => {
	const dir = at('../static/previews/banner/'), kb = (f: string) => statSync(new URL(f, dir)).size / 1000, used = new Set<string>();
	let front = 0;
	const take = (x: Made, limit: number) => [x.poster, x.video].reduce((s, f) => { if (!f) return s; used.add(f); assert.ok(kb(f) <= limit, `${f}: ${kb(f)} kB`); return s + kb(f); }, 0);
	for (const m of BANNER_MODELS) for (const x of Object.values(M.models[m.id]!.media)) front += take(x, 600);
	// a section: its loops are fetched one after the other, each small
	for (const m of HERO_MODELS) for (const x of Object.values(M.models[m.id]!.media)) take(x, 130);
	for (const m of BACK_MESHES) take(M.back[m.id]!, 150);
	assert.ok(front <= 2000, `${front} kB`);
	assert.deepEqual(readdirSync(dir).filter((f) => !used.has(f)), []);
});

test('sections: each has one model shown large, multiphysics has the banner', () => {
	const cat = (id: string) => LISTED_ENTRIES.find((e) => e.id === id)?.category;
	assert.deepEqual(HERO_MODELS.map((m) => cat(m.id)).sort(), CATEGORIES.map((c) => c.id as string).filter((c) => c !== 'multiphysics' && LISTED_ENTRIES.some((e) => e.category === c)).sort());
	const all = [...BANNER_MODELS, ...HERO_MODELS].map((m) => m.id);
	assert.equal(new Set(all).size, all.length);
});

test('sections: the large model and the cards beside it fill their rows', () => {
	for (let cols = 1; cols <= 12; cols++) for (let n = 1; n <= 40; n++) {
		const p = heroPlace(cols, n), at = `${cols} columns, ${n} others`;
		assert.ok(p.cards >= 1 && p.cards <= n, at);
		if (cols < 4) { assert.deepEqual([p.shape, p.span], ['top', cols], at); continue; }
		assert.equal(p.rows * (cols - p.span), p.cards, at);
		if (n >= cols) assert.ok(p.span >= Math.floor(cols / 2) && p.span <= (2 / 3) * cols, at);
	}
	assert.deepEqual(heroPlace(5, 12), { shape: 'tall', span: 2, rows: 2, cards: 6 });
	assert.deepEqual(heroPlace(7, 4), { shape: 'flat', span: 3, rows: 1, cards: 4 });
});
