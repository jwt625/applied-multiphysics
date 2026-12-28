// SPDX-License-Identifier: GPL-3.0-or-later
// The banner of the examples page and the model shown large in each section: their pictures and numbers belong to the models as they stand, and stay small.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { parseYaml, resultsOf } from '@amp/spec';
import { linkOf } from '../scripts/landing-view.ts';
import { simHash } from '../scripts/preview-inputs.ts';
import { decodeView, viewCodeOf } from '../src/lib/gfx/view-link.ts';
import { BACK_MESHES, BANNER_MODELS } from '../src/lib/landing/banner-models.ts';
import { heroPlace } from '../src/lib/landing/hero-layout.ts';
import { decode, encode, outer } from '../src/lib/landing/mesh-lines.ts';
import { HERO_MODELS } from '../src/lib/landing/hero-models.ts';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { CATEGORIES, LISTED_ENTRIES } = await import('../src/lib/library/catalog.ts');

const at = (p: string) => new URL(p, import.meta.url);
interface Made { poster: string; video?: string; seconds?: number; marks?: string[]; scale?: { unit: string }; range?: { min: number; max: number } }
const M = JSON.parse(readFileSync(at('../src/lib/landing/banner.json'), 'utf8')) as { back: Record<string, { hash: string; poster: string; lines: string }>; models: Record<string, { hash: string; values: Array<{ label: string }>; media: Record<string, Made> }> };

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

test('pictures: each is a saved plot of its model with a plain name, and its link opens exactly that', () => {
	for (const m of [...BANNER_MODELS, ...HERO_MODELS]) {
		const spec = parseYaml(readFileSync(at(`../../../sims/${m.id}.yaml`), 'utf8')).data as { studies: Array<{ id: string; type: string; settings?: { sweep?: Array<{ param: string; values?: unknown[] }> } }> };
		const R = resultsOf(spec), study = (id: string) => spec.studies.find((s) => s.id === id);
		assert.ok(study(m.study), `${m.id}: study ${m.study}`);
		for (const v of m.values) assert.ok(study(v.study), `${m.id}: study ${v.study} of ${v.label}`);
		assert.equal(new Set(m.media.map((x) => x.plot)).size, m.media.length, `${m.id}: two pictures of one plot`);
		for (const x of m.media) {
			const name = `${m.id} ${x.key}`, p = R.plots.find((q) => q.id === x.plot), made = M.models[m.id]!.media[x.key]!;
			assert.ok(p && p.enabled !== false, `${name}: no plot ${x.plot}`);
			assert.ok(p.type === 'plot2d' || p.type === 'plot3d', `${name}: ${p.type}`);
			assert.ok(p.label && !/_/.test(p.label), `${name}: a name in plain words for ${x.plot}`);
			let d = R.datasets.find((q) => q.id === p.data) as { type: string; data?: string } | undefined;
			for (let k = 0; d && d.type !== 'solution' && k < 8; k++) d = R.datasets.find((q) => q.id === d!.data) as typeof d;
			const st = d && study(d.data!);
			assert.ok(st, `${name}: no study behind ${p.data}`);
			// what moves: a period, the camera, or the points of the sweep behind the plot
			const swept = /^sweep:(.+)$/.exec(x.anim ?? '')?.[1];
			if (swept) assert.ok(st.settings?.sweep?.some((q) => q.param === swept), `${name}: ${st.id} does not sweep ${swept}`);
			else assert.ok(x.anim === undefined || x.anim === 'harmonic' || x.anim === 'turn', `${name}: ${x.anim}`);
			assert.equal(!!made.video, !!x.anim, `${name}: a loop moves, a still does not`);
			assert.equal(!!made.marks, !!swept, name);
			// the scale of the picture has the unit of the workbench; a mode has no absolute size
			const unit = p.items[0]!.unit as string | undefined;
			if (x.scale) assert.ok(made.scale && (made.scale.unit === '' || made.scale.unit === unit?.replace('^2', '\u00b2')), `${name}: ${made.scale?.unit}, the plot has ${unit}`);
			assert.ok(made.scale || made.range, `${name}: no colour range, scripts/landing-links.ts compares it`);
			const v = decodeView(viewCodeOf(new URL(linkOf(m, x), 'http://x').hash)!);
			assert.deepEqual([v.mode, v.plot, v.anim], ['results', x.plot, x.anim], name);
			assert.ok(Math.abs((v.phase ?? 0) - ((x.start ?? 0) * Math.PI) / 180) < 1e-5, name);
			// nothing about the picture stands in the link that the model file does not say
			assert.deepEqual(Object.keys(v).filter((k) => !['mode', 'plot', 'anim', 'phase'].includes(k)), [], name);
		}
	}
});

test('banner: sizes, and no file without a use', () => {
	const dir = at('../static/previews/banner/'), kb = (f: string) => statSync(new URL(f, dir)).size / 1000, used = new Set<string>();
	let front = 0;
	const take = (x: Made, limit: number) => [x.poster, x.video].reduce((s, f) => { if (!f) return s; used.add(f); assert.ok(kb(f) <= limit, `${f}: ${kb(f)} kB`); return s + kb(f); }, 0);
	for (const m of BANNER_MODELS) for (const x of Object.values(M.models[m.id]!.media)) front += take(x, 600);
	// a section: its loops are fetched one after the other, each small
	for (const m of HERO_MODELS) for (const x of Object.values(M.models[m.id]!.media)) take(x, 130);
	// the meshes behind the banner: lines, much smaller than a film
	for (const m of BACK_MESHES) for (const f of [M.back[m.id]!.poster, M.back[m.id]!.lines]) { used.add(f); assert.ok(kb(f) <= 60, `${f}: ${kb(f)} kB`); }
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

test('meshes behind the banner: only element edges, each once, on the true shape, and the colour of the page', () => {
	// one tetrahedron whose edge 0-1 is bent; its outer surface is the whole of it
	const X = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, -0.1, 0], [0.5, 0.5, 0], [0, 0.5, 0], [0, 0, 0.5], [0.5, 0, 0.5], [0, 0.5, 0.5]];
	const L = decode(encode(outer(X.flat(), X.map((_, i) => i))));
	assert.equal(L.tri.length / 3, 2 * 16 + 2);
	// the bent edge in four parts, the five straight ones whole
	assert.equal(L.seg.length / 2, 4 + 5);
	const css = readFileSync(at('../src/app.css'), 'utf8'), ink = /--mesh-line: (#\w+)/.exec(css)![1]!;
	for (const m of BACK_MESHES) {
		const b = M.back[m.id]!, l = decode(gunzipSync(readFileSync(at(`../static/previews/banner/${b.lines}`))));
		assert.ok(l.seg.length > 1000 && Math.max(...l.half) > 0, m.id);
		assert.ok(readFileSync(at(`../static/previews/banner/${b.poster}`), 'utf8').includes(`stroke="${ink}"`), m.id);
	}
});
