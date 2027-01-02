// SPDX-License-Identifier: GPL-3.0-or-later
// "What is new": the entries hold their limits, and who gets them. In the browser: scripts/news-check.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { ENTRIES } from '../src/lib/news/entries.ts';
import { BEFORE, NEWS_KEY, calmPage, later, missed, pagesOf, parseSeen, seenAfter } from '../src/lib/news/seen.ts';
import { keyStep, sideKey } from '../src/lib/news/pass-on.ts';
import { isKnown } from '../src/lib/guide/steps.ts';

const at = (f: string) => new URL(f, import.meta.url), read = (f: string) => readFileSync(at(f), 'utf8');

/** Releases without a page in the box: small updates, such as a single repair (owner, 2027-01-01). To leave one out is a decision. */
const WITHOUT = ['0.3.16', '0.3.19', '0.3.20', '0.3.21'];

test('every entry belongs to a release and is short', () => {
	const log = read('../../../CHANGELOG.md'), section = (v: string) => log.split(/^## /m).find((x) => x.startsWith(v ? `${v} - ` : 'Unreleased')) ?? '', now = (JSON.parse(read('../package.json')) as { version: string }).version;
	const released = new Map([...log.matchAll(/^## (\d+\.\d+\.\d+) - (\d{4}-\d{2}-\d{2})$/gm)].map((m) => [m[1]!, m[2]!]));
	for (const e of ENTRIES) {
		// the entry of the release that is being prepared: its lines still stand under "Unreleased"
		const ahead = e === ENTRIES[0] && !released.has(e.version) && later(e.version, now);
		if (!ahead) assert.equal(released.get(e.version), e.date, `${e.version}: version and date as in CHANGELOG.md`);
		assert.ok(e.title.length <= 48, `${e.version}: title of ${e.title.length} characters, at most 48`);
		assert.ok(e.short.length <= 90, `${e.version}: short line of ${e.short.length} characters, at most 90`);
		assert.ok(e.items.length >= 1 && e.items.length <= 3, `${e.version}: one to three items`);
		for (const x of e.items) {
			assert.ok(x.title.length <= 28, `${x.title}: at most 28 characters`);
			assert.ok(x.text.length <= 110, `${x.title}: text of ${x.text.length} characters, at most 110`);
			assert.ok(!x.to || x.to.name.length <= 24, `${x.title}: link of at most 24 characters`);
			// it came with this version, not with another one
			assert.ok(x.log.length >= 20 && section(ahead ? '' : e.version).includes(x.log), `${x.title}: "${x.log}" stands under ${ahead ? 'Unreleased' : e.version} in CHANGELOG.md`);
			const sim = x.to && 'page' in x.to ? /[?&]sim=([^&#]+)/.exec(x.to.page)?.[1] : undefined;
			if (sim) statSync(at(`../../../sims/${sim}.yaml`));
		}
	}
	for (let i = 1; i < ENTRIES.length; i++) assert.ok(later(ENTRIES[i - 1]!.version, ENTRIES[i]!.version), 'newest first');
	assert.ok(ENTRIES.length <= 4, 'at most four: a fifth takes the oldest out, with its films (owner, 2027-01-01)');
	const own = new Set(ENTRIES.map((e) => e.version)), oldest = ENTRIES.at(-1)!.version;
	for (const v of released.keys()) if (later(v, ENTRIES.length < 4 ? BEFORE : oldest)) assert.ok(own.has(v) !== WITHOUT.includes(v), `${v}: an entry in entries.ts, or its place in WITHOUT, and not both`);
	for (const v of WITHOUT) assert.ok(released.has(v), `${v} is a release`);
});

test('films: each with its still and of one entry only, none left over, small', () => {
	const dir = at('../static/previews/new/'), films = ENTRIES.flatMap((e) => e.items.flatMap((x) => (x.film ? [x.film] : [])));
	assert.equal(new Set(films).size, films.length, 'each film belongs to one entry: a changed one needs a new name, browsers keep the old file for a week');
	const files = readdirSync(dir).filter((f) => !f.startsWith('.'));
	assert.deepEqual(files.sort(), films.flatMap((f) => [`${f}.mp4`, `${f}.webp`]).sort());
	for (const f of files) { const kb = statSync(new URL(f, dir)).size / 1000; assert.ok(kb <= (f.endsWith('.webp') ? 40 : 250), `${f}: ${kb} kB`); }
});

test('who gets it: once per missed version, after the guide for a first visitor', () => {
	const list = ['0.4.0', '0.3.17', '0.3.15'].map((version) => ({ ...ENTRIES[0]!, version })), versions = (...a: [string | null, Parameters<typeof missed>[2], boolean, boolean]) => missed(list, ...a).map((e) => e.version);
	// a first visitor: the guide is ahead, or under way
	assert.deepEqual(versions(null, null, false, false), []);
	for (const s of [{ at: 'welcome' }, { at: 'own' }, { at: 'result', wait: true }] as const) assert.deepEqual(versions(null, s, true, false), []);
	assert.deepEqual(versions(null, { at: 'done' }, false, false), ['0.4.0', '0.3.17', '0.3.15']);
	// somebody from before this box existed
	assert.equal(BEFORE, '0.3.13');
	assert.deepEqual(versions(null, null, true, false), ['0.4.0', '0.3.17', '0.3.15']);
	assert.deepEqual(versions('0.3.15', { at: 'done' }, true, false), ['0.4.0', '0.3.17']);
	assert.deepEqual(versions('0.3.16', null, true, false), ['0.4.0', '0.3.17']);
	assert.deepEqual(versions('0.4.0', null, true, false), []);
	// a page kept from before the update knows less than was seen
	assert.deepEqual(versions('0.10.0', null, true, false), []);
	// scripts: only with a version they have stored
	assert.deepEqual(versions(null, { at: 'done' }, true, true), []);
	assert.deepEqual(versions('0.3.17', null, true, true), ['0.4.0']);
});

test('a release without an entry: no box, none repeated, and the next entry still comes', () => {
	const of = (...v: string[]) => v.map((version) => ({ ...ENTRIES[0]!, version })), list = of('0.3.18', '0.3.17', '0.3.15'), gets = (l: typeof list, seen: string | null) => missed(l, seen, { at: 'done' }, true, false).map((e) => e.version);
	// the site is at 0.3.19, which has none
	assert.deepEqual(gets(list, '0.3.18'), []);
	// closed there: seen is the newest entry, not the version of the site, so nothing comes again and nothing is lost
	for (const had of [null, '0.3.13', '0.3.16', '0.3.18']) { const s = seenAfter(list, had); assert.equal(s, '0.3.18'); assert.deepEqual(gets(list, s), []); assert.deepEqual(gets(of('0.3.20', '0.3.18', '0.3.17'), s), ['0.3.20']); }
	// an older page does not lower it, and a page without entries leaves it alone
	assert.equal(seenAfter(list, '0.4.0'), '0.4.0');
	assert.deepEqual([seenAfter([], null), seenAfter([], '0.3.15')], [null, '0.3.15']);
	// one left out between two entries: from before it, at it and after it
	assert.deepEqual(['0.3.14', '0.3.15', '0.3.16', '0.3.17'].map((s) => gets(list, s).length), [3, 2, 2, 1]);
});

test('the pages go from old to new: page 1 is the oldest one missed', () => {
	const list = ['0.3.18', '0.3.17', '0.3.15', '0.3.14'].map((version) => ({ ...ENTRIES[0]!, version })), pages = (seen: string) => pagesOf(missed(list, seen, { at: 'done' }, true, false)).map((e) => e.version);
	assert.deepEqual(['0.3.13', '0.3.16', '0.3.17', '0.3.18'].map(pages), [['0.3.14', '0.3.15', '0.3.17', '0.3.18'], ['0.3.17', '0.3.18'], ['0.3.18'], []]);
	// the list itself stays newest first: others read its first entry as the newest
	assert.equal(list[0]!.version, '0.3.18'); assert.equal(pagesOf(ENTRIES).at(-1), ENTRIES[0]);
});

test('versions, stored text, pages', () => {
	assert.ok(later('0.3.15', '0.3.9') && later('1.0.0', '0.99.9') && !later('0.3.15', '0.3.15') && !later('0.3.9', '0.3.10'));
	assert.equal(parseSeen('0.3.15'), '0.3.15');
	for (const t of [null, '', '0.3', 'x', '{"a":1}']) assert.equal(parseSeen(t), null);
	// the seen version alone does not take the guide from a first visitor
	assert.equal(isKnown([NEWS_KEY, 'amp-guide']), false);
	assert.deepEqual(['/', '/about', '/materials/[id]', '/workbench', '/play/[sim]', '/play/rt/[kernel]', null].map(calmPage), [true, false, true, true, false, false, false]);
});

test('keys scroll the box', () => {
	const key = (key: string, more = {}) => keyStep({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...more }, 200);
	assert.deepEqual([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'a'].map((k) => key(k)), [170, 170, -170, 40, -40, 0]);
	assert.equal(key(' ', { shiftKey: true }), -170);
	assert.equal(key('ArrowDown', { metaKey: true }), 0);
	const side = (key: string, more = {}) => sideKey({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, target: null, ...more });
	assert.deepEqual([side('ArrowRight'), side('ArrowLeft'), side('ArrowDown'), side('ArrowLeft', { altKey: true }), side('ArrowRight', { target: { closest: () => ({}) } })], [1, -1, 0, 0, 0]);
});

test('films and box are fetched only when it is shown', () => {
	// one component for the pages, in the box and on the About page
	for (const f of ['News', 'Panel']) { const t = read(`../src/lib/news/${f}.svelte`); assert.match(t, /<Pages /, f); assert.doesNotMatch(t, /Films\.svelte|>Newest</, f); }
	assert.doesNotMatch(read('../src/lib/news/Panel.svelte'), /markSeen|notRead|hover\./);
	for (const f of ['news/NewsHost.svelte', 'news/store.ts', 'guide/GuideHost.svelte']) assert.doesNotMatch(read(`../src/lib/${f}`), /import (?!type)[^(\n]*(News|Card|Films)\.svelte|previews\/guide/, f);
	assert.match(read('../src/lib/guide/Help.svelte'), /What is new/);
});
