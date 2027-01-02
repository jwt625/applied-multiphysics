// SPDX-License-Identifier: GPL-3.0-or-later
// The guide of a first visit: order of its steps, who gets it, what it points to. In the browser: scripts/guide-check.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { ORDER, PICKED, begin, isKnown, next, pageOf, parseState, shownOn, type GuideEvent, type GuideState } from '../src/lib/guide/steps.ts';
import { findRoom, inSight, type Box } from '../src/lib/guide/room.ts';
import { LAYOUT_KEYS } from '../src/lib/ui/reset.ts';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { LISTED_ENTRIES } = await import('../src/lib/library/catalog.ts');

const src = new URL('../src/', import.meta.url), read = (f: string) => readFileSync(new URL(f, src), 'utf8');
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const walk = (s: GuideState, ...e: GuideEvent[]) => e.reduce(next, s);

test('doing what each step says leads through all of them', () => {
	let s: GuideState = { at: 'welcome' };
	const seen = [s.at as string];
	for (const e of ['act', 'act', 'act', 'solved', 'act', 'act', 'solved', 'act'] as const) { s = next(s, e); if (!s.wait && s.at !== seen.at(-1)) seen.push(s.at); }
	assert.deepEqual(seen, [...ORDER, 'done']);
});

test('a click elsewhere moves on; the result is not announced before there is one', () => {
	const s = walk({ at: 'open' }, 'elsewhere', 'elsewhere');
	assert.deepEqual(s, { at: 'result', wait: true });
	assert.equal(shownOn(s, 'model'), false);
	assert.deepEqual(walk(s, 'elsewhere', 'act'), s);
	assert.deepEqual(walk(s, 'solved'), { at: 'result' });
	assert.deepEqual(walk(s, 'solved', 'elsewhere', 'elsewhere', 'elsewhere'), { at: 'done' });
	// Compute by a key or in the tree, without a click on the button
	assert.deepEqual(next({ at: 'compute' }, 'solved'), { at: 'result' });
});

test('Skip ends it from every step, and nothing brings it back', () => {
	for (const at of ORDER) for (const wait of [false, true]) assert.deepEqual(next({ at, wait }, 'skip'), { at: 'done' });
	for (const e of ['act', 'elsewhere', 'solved', 'skip'] as const) assert.deepEqual(next({ at: 'done' }, e), { at: 'done' });
	for (const p of ['examples', 'model', 'other'] as const) assert.equal(begin(p, { at: 'done' }, false, false), null);
});

test('first visit: the step that fits the page, or nothing', () => {
	assert.deepEqual(begin('examples', null, false, false), { at: 'welcome' });
	assert.deepEqual(next({ at: 'welcome' }, 'elsewhere'), { at: 'open' });
	assert.deepEqual(begin('model', { at: 'welcome' }, true, false), { at: 'compute' });
	assert.deepEqual(begin('model', null, false, false), { at: 'compute' });
	assert.equal(begin('other', null, false, false), null);
	// own models or settings are kept here
	for (const p of ['examples', 'model', 'other'] as const) assert.equal(begin(p, null, true, false), null);
	// under way: the examples page shows its own steps only
	assert.equal(begin('examples', { at: 'compute' }, true, false), null);
	assert.deepEqual(begin('model', { at: 'open' }, true, false), { at: 'compute' });
	assert.deepEqual(begin('model', { at: 'result', wait: true }, true, false), { at: 'result', wait: true });
});

test('a browser driven by a script gets no guide, unless it asks for one', () => {
	assert.equal(begin('examples', null, false, true), null);
	assert.equal(begin('model', null, false, true), null);
	assert.deepEqual(begin('examples', { at: 'open' }, false, true), { at: 'open' });
});

test('pages, stored state, known visitors', () => {
	assert.equal(pageOf('/', '', ''), 'examples');
	assert.equal(pageOf('/workbench', '?sim=a', ''), 'model');
	assert.equal(pageOf('/workbench', '?own=a', ''), 'model');
	assert.equal(pageOf('/workbench', '?shared', '#m=abc'), 'model');
	for (const [r, q] of [['/workbench', ''], ['/workbench', '?setup=2'], ['/play/[sim]', ''], ['/about', ''], [null, '']] as const) assert.equal(pageOf(r, q, ''), 'other');
	assert.deepEqual(parseState('{"at":"own","wait":true}'), { at: 'own', wait: true });
	for (const t of [null, '', 'null', '{', '{"at":"x"}', '7']) assert.equal(parseState(t), null);
	assert.equal(isKnown(['amp-guide', 'theme', 'ampere']), false);
	for (const k of ['amp-own:1', 'amp-web-panes', 'amp.play.conditions']) assert.equal(isKnown([k]), true, k);
});

test('what the steps point to is there', () => {
	const first = LISTED_ENTRIES.find((e) => e.category === 'multiphysics');
	assert.equal(first?.id, PICKED, 'the picked example is the first card of the page');
	const bench = read('lib/workbench/Workbench.svelte');
	for (const x of ['name="Compute"', 'name="New model"', 'aria-label="Model Builder"', 'class="graphics"', 'class="gv"', 'class="g1b"', 'class="mob"']) assert.ok(bench.includes(x), x);
	assert.match(read('lib/workbench/Tree.svelte'), /data-row=\{n\.key\}/);
	assert.match(read('lib/landing/Banner.svelte'), /class="facts" class:off=\{i !== at\}[^]*<h2><a /);
});

test('the reset of panels knows every stored entry of panels and sections', () => {
	const found = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.(ts|svelte)$/.test(f)).flatMap((f) => [...read(f).matchAll(/new (?:Panes|Folds)(?:<[^>]*>)?\('([^']+)'/g)].map((m) => m[1]!));
	assert.ok(found.length >= 7, String(found));
	assert.deepEqual(found.filter((k) => !(LAYOUT_KEYS as readonly string[]).includes(k)), []);
});

test('the bubble finds a place that hides neither its element nor a title', () => {
	// the first card of the examples page with the title of its section above, at 1440 px
	const card = { x: 295, y: 776, w: 220, h: 226 }, title = { x: 314, y: 730, w: 171, h: 24, cost: 1 }, size = { w: 300, h: 34 }, room = { x: 288, y: 74, w: 1146, h: 822 };
	const at = findRoom(card, size, room, ['above', 'below', 'right'], [title])!, me = { x: at.x, y: at.y, ...size };
	assert.equal(hits(me, card) || hits(me, title), false, JSON.stringify(at));
	assert.ok(me.x >= room.x && me.x + me.w <= room.x + room.w && me.y >= room.y && me.y + me.h <= room.y + room.h);
	// its line ends on the card
	assert.ok(at.side === 'above' && at.x + at.tip > card.x && at.x + at.tip < card.x + card.w && at.y + size.h + at.gap === card.y);
	// nor does the line run over the title
	assert.ok(at.x + at.tip > title.x + title.w, JSON.stringify(at));
	// over a picture: at the rim, beside the legend
	const pic = { x: 0, y: 200, w: 390, h: 600 }, legend = { x: 0, y: 200, w: 390, h: 60, cost: 1 }, on = findRoom(pic, size, pic, ['below', 'inside'], [legend])!;
	assert.equal(on.side, 'inside');
	assert.ok(on.y > 600, String(on.y));
	assert.equal(findRoom(card, { w: 2000, h: 34 }, room, ['above'], []), null);
});

test('tooltips rest while the bubble is in sight: one switch, read by all that open by hovering', () => {
	const view = { x: 283, y: 70, w: 1157, h: 830 }, b = { x: 490, y: 730, w: 290, h: 34 };
	assert.equal(inSight(b, view), true);
	assert.equal(inSight({ ...b, y: 40 }, view), true, 'the lower edge is still seen');
	assert.equal(inSight({ ...b, y: 30 }, view), false, 'behind the bar of the page');
	assert.equal(inSight({ ...b, y: -170 }, view), false);
	assert.equal(inSight({ ...b, y: 900 }, view), false);
	for (const f of ['ui/Tip', 'library/HoverCard', 'ui/InfoPop', 'results/LinePlot', 'gfx/PolarPlot']) assert.match(read(`lib/${f}.svelte`), /(hover|tips)\.quiet/, f);
	const set = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.(ts|svelte)$/.test(f) && /\.quiet = /.test(read(f)));
	assert.deepEqual(set.sort(), ['lib/guide/Guide.svelte', 'lib/news/News.svelte']);
});

test('loops of the welcome: each has its still, none is left over, small together', () => {
	const dir = new URL('../static/previews/guide/', import.meta.url), names = [...read('lib/guide/Welcome.svelte').match(/const LOOPS = (.*) as const;/)![1]!.matchAll(/\['([a-z]+)', /g)].map((m) => m[1]!);
	assert.equal(names.length, 3);
	assert.deepEqual(readdirSync(dir).filter((f) => !f.startsWith('.')).sort(), names.flatMap((x) => [`${x}.mp4`, `${x}.webp`]).sort());
	const kb = readdirSync(dir).reduce((s, f) => s + statSync(new URL(f, dir)).size / 1000, 0);
	assert.ok(kb <= 1000, `${kb} kB`);
	// the code of other visitors does not name them, so nothing is fetched for them
	for (const f of ['lib/guide/GuideHost.svelte', 'lib/guide/store.ts', 'routes/+layout.svelte']) assert.doesNotMatch(read(f), /import (?!type)[^(\n]*(Guide|Welcome)\.svelte|previews/, f);
});

test('the line to the element is drawn only where it crosses no text', () => {
	const t = { x: 100, y: 10, w: 60, h: 20 }, room = { x: 0, y: 0, w: 400, h: 300 }, size = { w: 200, h: 30 };
	assert.equal(findRoom(t, size, room, ['below'], [])!.clear, true);
	const far = findRoom(t, size, room, ['below'], [{ x: 0, y: 32, w: 400, h: 40, cost: 1 }])!;
	assert.ok(far.y >= 72);
	assert.equal(far.clear, false);
});

test('a bubble as wide as the room is shown, for an element anywhere above it', () => {
	const room = { x: 13, y: 100, w: 364, h: 700 }, size = { w: 364, h: 44 };
	for (let x = 20; x < 320; x += 7) {
		const s = findRoom({ x, y: 32, w: 51, h: 24 }, size, room, ['below'], []);
		assert.ok(s && s.x === 13 && s.tip > 0 && s.tip < 364, `element at ${x}: ${JSON.stringify(s)}`);
	}
});

test('no width leaves a step without a bubble: every side, 200 px to the whole room, phones of 320 to 430 px', () => {
	let n = 0;
	for (const view of [320, 360, 390, 430]) {
		const H = 800, room = { x: 13, y: 13, w: view - 26, h: H - 26 };
		// a button at either end of the header, a title, a picture over the whole width, a low one, a row of a list, one at the lower edge
		const elements = [{ x: 4, y: 32, w: 51, h: 24 }, { x: view - 60, y: 32, w: 51, h: 24 }, { x: 15, y: 152, w: view - 30, h: 22 }, { x: 0, y: 145, w: view, h: 600 }, { x: 0, y: 300, w: view, h: 40 }, { x: 0, y: 400, w: 140, h: 20 }, { x: 20, y: H - 30, w: 60, h: 24 }];
		for (const t of elements) for (const sides of [['below'], ['above'], ['right'], ['left'], ['inside'], ['below', 'inside', 'left'], ['above', 'below', 'right', 'left']] as const) for (const h of [34, 44, 60]) for (let w = 200; w <= room.w; w += w < room.w - 10 ? 9 : 1) {
			const s = findRoom(t, { w, h }, room, sides, [{ x: 0, y: 0, w: view, h: 120, cost: 1 }]), what = `${view} px, ${sides.join()}, ${w} x ${h} for ${JSON.stringify(t)}: ${JSON.stringify(s)}`;
			assert.ok(s && s.x >= room.x && s.y >= room.y && s.x + w <= room.x + room.w && s.y + h <= room.y + room.h, what);
			n++;
		}
	}
	assert.ok(n > 8000, String(n));
	assert.equal(findRoom({ x: 0, y: 145, w: 390, h: 600 }, { w: 364, h: 44 }, { x: 13, y: 13, w: 364, h: 774 }, ['below', 'inside', 'left'], [])!.x, 13);
});

test('over a picture the bubble stands above a button at the lower rim, not on it', () => {
	const pic = { x: 0, y: 270, w: 360, h: 480 }, notes = { x: 270, y: 708, w: 84, h: 18, cost: 1 }, line = { x: 100, y: 732, w: 250, h: 14, cost: 1 };
	for (const w of [300, 328, 334]) for (const h of [34, 44]) { const s = findRoom(pic, { w, h }, { x: 13, y: 13, w: 334, h: 774 }, ['inside'], [notes, line])!; assert.equal(hits({ x: s.x, y: s.y, w, h }, notes) || hits({ x: s.x, y: s.y, w, h }, line), false, `${w} x ${h}: ${JSON.stringify(s)}`); }
});

test('a page built without scripts has no help or settings button in its header', () => {
	const dir = new URL('routes/', src), all = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\+(page|layout)(\.server)?\.ts$/.test(f) && /csr = false/.test(readFileSync(new URL(f, dir), 'utf8')));
	assert.deepEqual(all, ['materials/404/+page.ts']);
	for (const f of readdirSync(new URL('materials/404/', dir)).filter((f) => f.endsWith('.svelte'))) assert.match(readFileSync(new URL(`materials/404/${f}`, dir), 'utf8'), /<TopBar [^>]*plain/);
});
