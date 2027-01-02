// SPDX-License-Identifier: GPL-3.0-or-later
// "What is new" in the browser, at 1440 (mouse), 390 and 360 px (touch): who gets it, when, every way to close it and that
// the action behind it happened, both ways of scrolling over it, the moment it ignores, two tabs, storage that is refused,
// several missed versions, less motion, the help. Run by hand, not in CI. Any build will do.
//   node scripts/news-check.ts <origin with base path> [--out <dir for pictures>] [--width 1440|390|360]
import { mkdirSync, readdirSync } from 'node:fs';
import { chromium, type BrowserContext, type BrowserContextOptions, type Page } from 'playwright-core';
import { ENTRIES } from '../src/lib/news/entries.ts';
import { pagesOf } from '../src/lib/news/seen.ts';

const args = process.argv.slice(2), i = args.indexOf('--out'), out = i < 0 ? '' : args.splice(i, 2)[1]!, k = args.indexOf('--width'), only = k < 0 ? 0 : Number(args.splice(k, 2)[1]), origin = args[0]!.replace(/\/$/, '');
if (out) mkdirSync(out, { recursive: true });
const root = `${process.env.HOME}/Library/Caches/ms-playwright`;
const shell = () => { const v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!; return `${root}/${v}/${readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome-headless'))!}/chrome-headless-shell`; };
const browser = await chromium.launch({ executablePath: process.env.AMP_CHROMIUM || shell(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0;
const say = (ok: boolean, what: string, more: unknown = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : `: ${typeof more === 'string' ? more : JSON.stringify(more)}`}`); };
/** from old to new, as the box shows them */
const PAGES = pagesOf(ENTRIES), FILMS = PAGES[0]!.items.filter((x) => x.film).length, V = ENTRIES[0]!.version, BOX = '.whatsnew', MODEL = '/workbench?sim=steel-bar-rectangular';
const shows = (p: Page, ms = 12000) => p.waitForSelector(BOX, { timeout: ms }).then(() => true, () => false);
const gone = (p: Page, ms = 1500) => p.waitForFunction((q) => !document.querySelector(q), BOX, { timeout: ms }).then(() => true, () => false);
const open = (p: Page) => p.locator(BOX).count().then((c) => c > 0);
const seen = (p: Page) => p.evaluate(() => { try { return localStorage.getItem('amp-news'); } catch { return 'refused'; } });
const top = (p: Page) => p.evaluate(() => Math.round(document.querySelector('.land .view')?.scrollTop ?? -1));
/** the page of the box that is shown */
const PAGE = `${BOX} .stack > div:not(.off)`, NEXT = `${BOX} [aria-label="Newer version"]`, BACK = `${BOX} [aria-label="Older version"]`, NEWEST = `${BOX} .turn .link`;
/** the first page with an item like this */
const entryWith = (is: (x: (typeof ENTRIES)[number]['items'][number]) => boolean) => PAGES.findIndex((e) => e.items.some(is));
const KNOWN = { 'amp.play.conditions': '1' };

for (const [w, h] of [[1440, 900], [390, 844], [360, 800]] as const) {
	if (only && only !== w) continue;
	const touch = w < 500, at = (t: string) => `${w} ${t}`;
	const visitor = async (kept: Record<string, string> | 'refused' | null, o: BrowserContextOptions = {}): Promise<BrowserContext> => {
		const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', ...o });
		await ctx.addInitScript((kept) => {
			Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
			if (kept === 'refused') { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); return; }
			if (location.protocol === 'about:') return;
			// once per visitor, not per page
			if (kept && !document.cookie.includes('set=1')) { document.cookie = 'set=1; path=/'; for (const [a, b] of Object.entries(kept)) localStorage.setItem(a, b); }
		}, kept);
		ctx.on('page', (p) => p.on('pageerror', (e) => say(false, at('page error'), String(e.stack).slice(0, 300))));
		return ctx;
	};
	/** a returning visitor on a page, the box shown and past the moment in which it ignores what was under way */
	const ready = async (route = '/', o: BrowserContextOptions = {}, kept: Record<string, string> = KNOWN) => { const c = await visitor(kept, o), p = await c.newPage(); await p.goto(origin + route); if (!(await shows(p))) say(false, at(`${route}: the box comes`)); await p.waitForTimeout(600); return p; };
	const press = (p: Page, q: string) => (touch ? p.locator(q).first().tap() : p.locator(q).first().click());
	const shot = async (p: Page, name: string) => { if (out) await p.screenshot({ path: `${out}/news-${w}-${name}.png` }); };
	/** a finger from y to y2 in small steps */
	const swipe = async (p: Page, x: number, y: number, y2: number) => { const s = await p.context().newCDPSession(p), steps = 10; await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let j = 1; j <= steps; j++) { await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + ((y2 - y) * j) / steps }] }); await p.waitForTimeout(16); } await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await s.detach(); };
	const closes = async (what: string, p: Page, worked: boolean, more: unknown = '') => { const g = await gone(p), v = await seen(p); say(g && worked && v === V, at(`${what}: closed, seen, and it did its work`), g && worked && v === V ? '' : { gone: g, worked, seen: v, more }); await p.context().close(); };

	// ---- who gets it, and where
	let p = await ready(); await shot(p, 'box');
	const r = await p.evaluate((q) => { const b = document.querySelector(q)!.getBoundingClientRect(), x = document.querySelector(`${q} .corner button`)!.getBoundingClientRect(), hit = document.elementFromPoint(x.x + x.width / 2, x.y + x.height / 2); return { x: b.x, y: b.y, r: b.right, b: b.bottom, free: !!hit?.closest('.corner'), films: document.querySelectorAll(`${q} video`).length, focus: document.activeElement === document.body }; }, BOX);
	say(r.x >= 0 && r.y >= 0 && r.r <= w && r.b <= h && r.free, at('a returning visitor: whole in the window, its X free'), r);
	say(r.films === FILMS && r.focus, at('at most three films, the focus stays with the page'), r);
	await p.mouse.move(5, h - 5); await p.mouse.move(w / 2, h / 2, { steps: 5 }); await p.keyboard.press('Tab'); await p.keyboard.press('Shift'); await press(p, `${BOX} h3`); await p.waitForTimeout(400);
	say(await open(p), at('moving the pointer, Tab, Shift and a click inside leave it open'));
	await press(p, `${BOX} .corner button`); await closes('X', p, true);
	p = await ready(); await p.keyboard.press('Escape'); await gone(p); await p.reload(); await p.waitForTimeout(3500); say(!(await open(p)) && (await seen(p)) === V, at('Escape closes it, and it does not come again')); await p.context().close();
	for (const route of ['/materials', MODEL]) { p = await ready(route); say(await open(p), at(`it comes on ${route}`)); await p.context().close(); }
	let c = await visitor(KNOWN); p = await c.newPage(); await p.goto(`${origin}/play/cylinder-cavity`); await p.waitForTimeout(5000); say(!(await open(p)) && (await seen(p)) === null, at('not in Play')); await p.goto(`${origin}/materials`); say(await shows(p), at('but on the page after it')); await c.close();
	c = await visitor({ ...KNOWN, 'amp-news': V }); p = await c.newPage(); await p.goto(`${origin}/`); await p.waitForTimeout(4000); say(!(await open(p)), at('who has seen this version gets nothing')); await c.close();
	c = await visitor({ ...KNOWN, 'amp-news': '99.0.0' }); p = await c.newPage(); await p.goto(`${origin}/#whats-new`); await shows(p); await p.keyboard.press('Escape'); await gone(p); say((await seen(p)) === '99.0.0', at('a page kept from before an update does not lower the stored version'), await seen(p)); await c.close();

	// ---- going on closes it, and does its work at the first try
	p = await ready(); const url = p.url(); await press(p, 'input[type=search]'); await closes(touch ? 'a tap in a field' : 'a click in a field', p, await p.evaluate(() => (document.activeElement as HTMLInputElement | null)?.type === 'search'));
	p = await ready(); await p.evaluate(() => document.querySelector('.land .view')!.scrollTo({ top: 1200, behavior: 'instant' })); await p.waitForTimeout(300); say(await open(p), at('scrolling by the page itself does not close it'));
	{ const spot = await p.evaluate((q) => { const b = document.querySelector(q)!.getBoundingClientRect(); for (const a of document.querySelectorAll<HTMLElement>('.land .card a')) { const r = a.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (r.width && y > 90 && y < innerHeight - 10 && x > 0 && x < innerWidth && (y < b.top - 15 || y > b.bottom + 15 || x < b.left - 15 || x > b.right + 15) && document.elementFromPoint(x, y)?.closest('a') === a) return { x, y }; } return null; }, BOX); if (!spot) say(false, at('a card beside the box')); else { if (touch) await p.touchscreen.tap(spot.x, spot.y); else await p.mouse.click(spot.x, spot.y); await p.waitForURL((u) => u.href !== url, { timeout: 8000 }).catch(() => {}); await closes('a card', p, /workbench|play/.test(p.url()), p.url()); } }
	p = await ready(MODEL); await p.waitForFunction(() => document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')?.disabled === false); const before = await p.evaluate(() => /solved/.test(document.querySelector('header')!.innerText)); await press(p, 'header [aria-label="Compute"]'); const solved = await p.waitForFunction(() => /\bsolved \d/.test(document.querySelector('header')!.textContent ?? ''), null, { timeout: 30000 }).then(() => true, () => false); await closes('Compute', p, !before && solved, { before, solved });
	p = await ready(); await p.keyboard.press('/'); await closes('a shortcut key', p, await p.evaluate(() => (document.activeElement as HTMLInputElement | null)?.type === 'search'));
	p = await ready(); await p.keyboard.press('?'); await closes('the key of the help', p, await p.waitForSelector('dialog[open]', { timeout: 4000 }).then(() => true, () => false));
	p = await ready(); await p.evaluate(() => document.querySelector<HTMLInputElement>('input[type=search]')!.focus()); say(await open(p), at('a focus moved by script leaves it open')); await p.keyboard.insertText('horn'); await closes('text put in without keys', p, (await p.evaluate(() => document.querySelector<HTMLInputElement>('input[type=search]')!.value)) === 'horn');
	p = await ready(); await p.evaluate(() => document.querySelector<HTMLAnchorElement>('header nav a[href$="/about"]')!.click()); await p.waitForURL(/about/); await p.waitForTimeout(3500); await closes('another page', p, true);
	p = await ready('/materials'); { const link = p.locator('a[href*="/materials/"]:visible').last(), was = p.url(); await link.evaluate((e: HTMLElement) => e.click()); await p.waitForURL((u) => u.href !== was, { timeout: 5000 }).catch(() => {}); await closes('another page without a reload', p, p.url() !== was); }
	{ const k = entryWith((x) => !!x.to && 'page' in x.to); p = await ready(); for (let j = 0; j < k; j++) await press(p, NEXT); const link = p.locator(`${PAGE} figure a`).first(), to = (await link.getAttribute('href'))!; await (touch ? link.tap() : link.click()); await p.waitForURL(new RegExp(to.split('?')[1]!)).catch(() => {}); await closes('a link in it', p, p.url().includes(to)); }
	{ const k = entryWith((x) => !!x.to && 'open' in x.to && x.to.open === 'settings'); p = await ready(); for (let j = 0; j < k; j++) await press(p, NEXT); await press(p, `${PAGE} .link:has-text("settings")`); await closes('its link to the settings', p, await p.waitForSelector('select[aria-label="Memory for solving"]', { timeout: 4000 }).then(() => true, () => false)); }

	// ---- scrolling, over it and beside it
	for (const [what, over] of [['beside', false], ['over', true]] as const) {
		p = await ready(); const b = (await p.locator(BOX).boundingBox())!, x = w / 2, y = over ? b.y + b.height / 2 : b.y + b.height + 30;
		if (touch) await swipe(p, x, y, y - 200); else { await p.mouse.move(x, y); for (let j = 0; j < 5; j++) { await p.mouse.wheel(0, 60); await p.waitForTimeout(30); } }
		await p.waitForTimeout(touch ? 900 : 200); const s = await top(p); await closes(`${touch ? 'a swipe' : 'the wheel'} ${what} it`, p, touch ? s >= 150 : s === 300, s);
	}
	if (!touch) {
		p = await ready(MODEL); await p.locator('header [aria-label="Compute"]').waitFor(); await p.evaluate(() => { const g = window as unknown as { __w: number }; g.__w = 0; document.querySelector('.graphics')!.addEventListener('wheel', () => { g.__w++; }); });
		const b = (await p.locator(BOX).boundingBox())!; await p.mouse.move(b.x + b.width - 60, b.y + b.height - 60); await p.mouse.wheel(0, -120); await p.waitForTimeout(200); await closes('the wheel over it, above a picture', p, (await p.evaluate(() => (window as unknown as { __w: number }).__w)) === 1);
		p = await ready(MODEL); const ticks = () => p.evaluate(() => [...document.querySelectorAll('.graphics svg text')].map((e) => { const q = e.getBoundingClientRect(); return `${e.textContent} ${Math.round(q.x)} ${Math.round(q.y)}`; }).join()), from = await ticks();
		await p.mouse.move(1250, 600); await p.mouse.down(); await p.mouse.move(1300, 640, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(300); const to = await ticks(); await closes('a drag in the picture', p, from.length > 0 && from !== to, { from: from.slice(0, 80), to: to.slice(0, 80) });
	}
	{ // a low window: the box scrolls first
		p = await ready('/', { viewport: { width: w, height: touch ? 300 : 200 } }); const inner = () => p.evaluate((q) => { const e = document.querySelector(`${q} .in`)!; return [Math.round(e.scrollTop), e.scrollHeight - e.clientHeight]; }, BOX), [, room] = await inner();
		const go = async () => { if (touch) await swipe(p, w / 2, 220, 60); else { await p.mouse.move(w / 2, 100); await p.mouse.wheel(0, 40); } await p.waitForTimeout(700); };
		await go(); const isOpen = await open(p); say(room! > 20 && isOpen && (await inner())[0]! > 0 && (await top(p)) === 0, at('a low window: its own text scrolls, the page does not'), { room, isOpen });
		for (let j = 0; j < 12 && (await open(p)); j++) { const [s, m] = await inner(); if (s! >= m! - 1) break; await go(); }
		const was = await top(p); await go(); await closes('a low window, at the end of its text', p, (await top(p)) > was);
	}

	{ // the same by keys
		p = await ready('/', { viewport: { width: w, height: touch ? 300 : 200 } }); const inner = () => p.evaluate((q) => { const e = document.querySelector(`${q} .in`)!; return e.scrollHeight - e.clientHeight - e.scrollTop; }, BOX), all = await inner(), ways: number[] = [];
		for (const key of ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Space', 'Shift+Space']) { await p.keyboard.press(key); ways.push(Math.round(all - (await inner()))); }
		say((await open(p)) && ways[0]! > 0 && ways[1] === 0 && ways[2]! > 0 && ways[3] === 0 && ways[4]! > 0 && ways[5] === 0 && (await top(p)) === 0, at('a low window: arrows, PageDown, PageUp and Space scroll its text'), ways);
		for (let j = 0; j < 12 && (await inner()) > 1; j++) await p.keyboard.press('PageDown'); await p.keyboard.press('PageDown'); await closes('a low window, PageDown at the end of its text', p, true);
	}
	// but a key belongs to what has the focus: Space presses a button, an arrow moves in the model tree
	p = await ready('/', { viewport: { width: w, height: touch ? 300 : 200 } }); await p.evaluate(() => document.querySelector<HTMLButtonElement>('header [aria-label="Help"]')!.focus()); await p.keyboard.press('Space'); await closes('a low window, Space on a focused button', p, await p.waitForSelector('dialog[open]', { timeout: 4000 }).then(() => true, () => false));
	if (!touch) { p = await ready(MODEL, { viewport: { width: w, height: 200 } }); const row = () => p.evaluate(() => document.activeElement?.closest('[data-row]')?.getAttribute('data-row') ?? document.querySelector('[role=tree] [aria-selected=true]')?.getAttribute('data-row') ?? ''); await p.evaluate(() => { const t = document.querySelector<HTMLElement>('[role=tree]')!; (t.querySelector<HTMLElement>('[tabindex="0"]') ?? t).focus(); }); const was = await row(); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(200); const is = await row(); await closes('a low window, an arrow in the model tree', p, was !== is, { was, is }); }
	// text marked in it can be copied; a modifier key alone is no going on
	p = await ready(); await p.evaluate((q) => { const g = window as unknown as { __c: string }; g.__c = ''; addEventListener('copy', () => { g.__c = String(getSelection()); }); const r = document.createRange(); r.selectNodeContents(document.querySelector(`${q} h3`)!); getSelection()!.removeAllRanges(); getSelection()!.addRange(r); }, BOX);
	for (const key of ['Control', 'Meta', 'Alt']) await p.keyboard.press(key); await p.keyboard.press('ControlOrMeta+c'); await p.waitForTimeout(400); say((await open(p)) && (await p.evaluate(() => (window as unknown as { __c: string }).__c)) === PAGES[0]!.items[0]!.title, at('marked text is copied, and it stays open')); await p.evaluate(() => getSelection()!.removeAllRanges()); await p.keyboard.press('ControlOrMeta+c'); await closes('the same keys with nothing marked', p, true);

	// ---- a question of the page: the half-wave dipole with a mesh that is too large
	for (const asked of [false, true]) {
		c = await visitor(KNOWN); let changed = 0; await c.route('**/*.js', async (x) => { const f = await x.fetch(), t = await f.text(), u = t.replace('hmax: 15 mm, grading: 0.6', () => { changed++; return 'hmax: 0.5 mm, grading: 0.6'; }); await x.fulfill({ response: f, body: u }); });
		p = await c.newPage(); await p.addInitScript((q) => { const g = window as unknown as { __s: string[] }; g.__s = []; new MutationObserver(() => { for (const [name, sel] of [['box', q], ['question', '[data-asks]']] as const) if (!g.__s.includes(name) && document.querySelector(sel)) g.__s.push(name); }).observe(document, { childList: true, subtree: true }); }, BOX);
		await p.goto(`${origin}/workbench?sim=half-wave-dipole${asked ? '#whats-new' : ''}`); await p.waitForFunction(() => document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')?.disabled === false); if (asked) { await shows(p); await p.waitForTimeout(1200); } await p.evaluate(() => document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')!.click()); const q = await p.waitForSelector('[data-asks]', { state: 'attached', timeout: 30000 }).then(() => true, () => false); await p.waitForTimeout(asked ? 800 : 6000);
		const order = await p.evaluate(() => (window as unknown as { __s: string[] }).__s), o = await open(p); say(changed === 1 && q && !o && (asked ? order.join() === 'box,question' : !order.includes('box')), at(asked ? 'the question comes while it is open: it goes' : 'not over the question "Compute anyway"'), { changed, q, o, order }); await shot(p, asked ? 'asked-open' : 'asked'); await c.close();
	}

	// ---- what was under way when it came
	c = await visitor(KNOWN); await c.addInitScript((q) => { new MutationObserver((_, o) => { if (!document.querySelector(q)) return; o.disconnect(); const g = window as unknown as { __n: number }; g.__n = 0; const b = document.querySelector<HTMLElement>('input[type=search]')!; b.addEventListener('pointerdown', () => g.__n++);
		setTimeout(() => { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); dispatchEvent(new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ' })); }, 200); }).observe(document, { childList: true, subtree: true }); }, BOX);
	p = await c.newPage(); await p.goto(`${origin}/`); await shows(p); await p.waitForTimeout(900); say((await open(p)) && (await p.evaluate(() => (window as unknown as { __n: number }).__n)) === 1, at('a press and a key in its first moment do their work and leave it open')); await c.close();
	// a slow computer may leave gaps in the turning, which make it two movements: then once more
	for (let tries = 0, done = touch; !done && tries < 4; tries++) {
		c = await visitor(KNOWN); await c.addInitScript(() => { const g = window as unknown as { __g: number }; let last = 0; g.__g = 0; addEventListener('wheel', () => { const t = performance.now(); if (last) g.__g = Math.max(g.__g, t - last); last = t; }, true); });
		p = await c.newPage(); await p.goto(`${origin}/#whats-new`); await p.mouse.move(w - 100, h - 40);
		for (let j = 0, left = 10; left && j < 200; j++) { await p.mouse.wheel(0, 20); await p.waitForTimeout(40); if (await open(p)) left--; }
		const gap = await p.evaluate(() => (window as unknown as { __g: number }).__g), s = await top(p), o = await open(p);
		if (gap < 290 || tries === 3) {
			done = true;
			if (tries % 2) { await p.waitForTimeout(400); await p.mouse.wheel(0, 20); } else for (let j = 0; j < 60 && (await open(p)); j++) { await p.mouse.wheel(0, 20); await p.waitForTimeout(40); }
			say(o && s > 100 && (await gone(p)), at('a wheel that runs on from its first moment leaves it open, but not for ever'), { s, o, gap: Math.round(gap) });
		}
		await c.close();
	}

	// Compute in its first moment: the run closes it, and it was not read
	c = await visitor({ ...KNOWN, 'amp-news': V }); p = await c.newPage(); await p.goto(origin + MODEL); await p.waitForFunction(() => document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')?.disabled === false); await p.evaluate(() => localStorage.setItem('amp-news', '0.3.14'));
	await p.evaluate((q) => { const g = window as unknown as { __t: number }; g.__t = 0; new MutationObserver((_, o) => { if (!document.querySelector(q)) return; o.disconnect(); setTimeout(() => { g.__t = 1; document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')!.click(); }, 120); }).observe(document, { childList: true, subtree: true }); }, BOX);
	await press(p, 'header [aria-label="Help"]'); await p.locator('dialog button:has-text("What is new")').click(); await p.waitForFunction(() => (window as unknown as { __t: number }).__t === 1); say((await gone(p, 1200)) && (await seen(p)) === '0.3.14', at('Compute in its first moment: the run closes it, and it counts as not read'), await seen(p));
	await p.waitForFunction(() => document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')?.disabled === false); await p.evaluate((q) => { const g = window as unknown as { __t: number }; g.__t = 0; new MutationObserver((_, o) => { if (!document.querySelector(q)) return; o.disconnect(); setTimeout(() => { g.__t = 1; document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')!.click(); }, 120); }).observe(document, { childList: true, subtree: true }); }, BOX);
	await press(p, 'header [aria-label="Help"]'); await p.locator('dialog button:has-text("What is new")').click(); await p.waitForFunction(() => (window as unknown as { __t: number }).__t === 1); say((await gone(p, 1200)) && (await seen(p)) === V, at('the same once more: now it counts as seen'), await seen(p)); await c.close();
	// it opens whole: the stills are there when the box comes, and stay until the films have a picture
	c = await visitor(KNOWN); await c.route(/previews\/new/, async (x) => { await new Promise((z) => setTimeout(z, 700)); await x.continue(); }); await c.addInitScript((q) => { const g = window as unknown as { __o: string[] }; g.__o = []; const f = () => { const b = document.querySelector(q); if (b) g.__o.push([...b.querySelectorAll('.film')].filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => { const i = e.querySelector('img'), v = e.querySelector('video'); /* the still lies behind the film all the time; what a film says of its own state can lag behind what it draws */ return !i?.complete || !i.naturalWidth ? 'empty' : v && getComputedStyle(v).opacity === '1' ? 'film' : 'still'; }).join()); requestAnimationFrame(f); }; f(); }, BOX);
	p = await c.newPage(); await p.goto(`${origin}/`); await shows(p); await p.waitForTimeout(3000); { const o = (await p.evaluate(() => (window as unknown as { __o: string[] }).__o)).filter((x, j, l) => x !== l[j - 1]); say(o[0] === Array(FILMS).fill('still').join() && o.at(-1) === Array(FILMS).fill('film').join() && !o.some((x) => x.includes('empty')), at('opening: stills at once, then the films, never empty'), o); } await c.close();

	// ---- two tabs
	c = await visitor(KNOWN); const a = await c.newPage(); await a.goto(`${origin}/`); await shows(a); const d = await c.newPage(); await d.goto(`${origin}/materials`); const both = await shows(d); await d.waitForTimeout(600); await d.keyboard.press('Escape'); say(both && (await gone(d)) && (await gone(a)), at('closed in one tab, gone in the other')); await c.close();

	// ---- a first visitor
	const step = (q: Page, s: string) => q.waitForFunction((x) => (document.querySelector('[data-guide]') as HTMLElement | null)?.dataset.guide === x, s, { timeout: 30000 }).then(() => q.waitForTimeout(400)).then(() => true, () => false);
	const toEnd = async (q: Page) => { await step(q, 'welcome'); await press(q, '.welcome .next'); await step(q, 'open'); await q.goto(origin + MODEL); await step(q, 'compute'); await press(q, 'header [aria-label="Compute"]'); await step(q, 'result'); await press(q, 'header .line, header .tools'); await step(q, 'change'); await press(q, 'header .line, header .tools'); return step(q, 'own'); };
	for (const kept of [null, 'refused'] as const) {
		const is = (t: string) => at(`first visit${kept ? ', storage refused' : ''}: ${t}`);
		c = await visitor(kept); p = await c.newPage(); await p.goto(`${origin}/`); await step(p, 'welcome');
		say((await p.locator('.welcome .new').innerText()).includes(ENTRIES[0]!.short) && !(await open(p)), is('the line in step 1, no box')); await shot(p, `welcome${kept ? '-refused' : ''}`);
		say((await p.evaluate(() => { const e = document.querySelector('.welcome .in')!; return e.scrollHeight - e.clientHeight; })) === 0, is('the welcome fits'));
		const end = await toEnd(p), early = await open(p); await press(p, '.guide .foot button'); const t = Date.now(), came = await shows(p); say(end && !early && came, is('the box after the last step'), `${Date.now() - t} ms`);
		await p.waitForTimeout(600); await p.keyboard.press('Escape'); await gone(p); await p.goto(`${origin}/`); await p.waitForTimeout(4000); say(!(await open(p)) && !(await p.locator('.welcome').count()), is('then nothing more'));
		if (!kept) { // again from the help
			await press(p, 'header [aria-label="Help"]'); await p.locator('dialog button:has-text("Show the guide again")').click(); const end2 = await toEnd(p); await press(p, '.guide .foot button'); await p.waitForTimeout(4500); say(end2 && !(await open(p)), is('the guide again: no box at its end'));
		}
		await c.close();
	}
	c = await visitor(null); p = await c.newPage(); await p.goto(`${origin}/`); await step(p, 'welcome'); await press(p, '.welcome [aria-label="Skip the guide"]'); await p.waitForTimeout(4000); say(!(await open(p)) && (await seen(p)) === V, at('Skip: no box, the version counts as seen'), await seen(p));
	await press(p, 'header [aria-label="Help"]'); await p.locator('dialog button:has-text("What is new")').click(); say(await shows(p), at('the help opens it')); await c.close();
	c = await visitor(null); p = await c.newPage(); await p.goto(`${origin}/`); await step(p, 'welcome'); await p.keyboard.press('Escape'); await p.waitForTimeout(4000); say(!(await open(p)) && (await seen(p)) === V, at('Escape at the welcome: the same')); await c.close();
	c = await visitor(null); p = await c.newPage(); await p.goto(`${origin}/#whats-new`); await shows(p); await p.waitForTimeout(600); await p.keyboard.press('Escape'); await gone(p); say(await step(p, 'welcome') && !(await p.evaluate(() => localStorage.getItem('amp-guide') ?? '')).includes('done'), at('a first visitor with its address: one Escape closes it and leaves the guide')); await c.close();
	// the last step by what it says: another page
	c = await visitor({ 'amp-guide': '{"at":"own"}' }); p = await c.newPage(); await p.goto(origin + MODEL); await step(p, 'own'); await press(p, 'header [aria-label="New model"]'); say(await shows(p), at('the last step by New: the box comes after it'), p.url().replace(origin, '')); await c.close();
	// it does not come over a run: one that lasts
	c = await visitor(KNOWN); p = await c.newPage(); await p.route('**/*', async (x) => { if (/News[^/]*\.js/.test(x.request().url())) await new Promise((z) => setTimeout(z, 300)); await x.continue(); }); await p.goto(`${origin}/workbench?sim=half-wave-dipole`);
	await p.waitForFunction(() => document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')?.disabled === false); await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')!.click());
	{ let over = 0, looks = 0; for (let j = 0; j < 100; j++) { const s = await p.evaluate((q) => [/\bsolved \d/.test(document.querySelector('header')!.textContent ?? ''), !!document.querySelector(q)], BOX); if (s[0]) break; looks++; if (s[1]) over++; await p.waitForTimeout(100); } say(looks > 5 && !over, at('not over a run'), { looks, over }); } await c.close();

	// ---- pages: one for each missed version
	const look = (p: Page) => p.evaluate(([q, page]) => { const b = document.querySelector(q!)?.getBoundingClientRect(), o = document.querySelector(`${q} [aria-label="Older version"]`)?.getBoundingClientRect(); return { version: document.querySelector('[data-news]')?.getAttribute('data-news') ?? '', place: document.querySelector(`${q} .turn > span`)?.textContent ?? '', title: document.querySelector(`${page} b`)?.textContent ?? '', box: [b?.x, b?.y, b?.width, b?.height, o?.x, o?.y].join(), newest: !!document.querySelector(`${q} .turn .link:not(.off)`), off: [...document.querySelectorAll(`${q} .turn [aria-disabled]`)].map((e) => e.getAttribute('aria-disabled')).join() }; }, [BOX, PAGE]);
	const two = ENTRIES[2]!.version, N = ENTRIES.length;
	c = await visitor({ ...KNOWN, 'amp-news': ENTRIES[1]!.version }); p = await c.newPage(); await p.goto(`${origin}/`); await shows(p); say((await p.locator(`${BOX} .turn`).count()) === 0, at('one missed version: no buttons')); await c.close();
	p = await ready('/', {}, { ...KNOWN, 'amp-news': two }); let l = await look(p); const first = l.box;
	say(l.version === ENTRIES[1]!.version && l.place === '1 of 2' && l.newest && l.off === 'true,false', at('two missed: opens at the older one, 1 of 2'), l); await shot(p, 'pages-1');
	await press(p, NEXT); await p.waitForTimeout(300); l = await look(p); say(l.version === V && l.title === ENTRIES[0]!.title && l.place === '2 of 2' && !l.newest && l.off === 'false,true' && l.box === first, at('the right button: the newer one, box and buttons in their place'), l); await shot(p, 'pages-2');
	await p.locator(NEXT).click({ force: true }); await p.waitForTimeout(200); say((await look(p)).place === '2 of 2', at('nothing after the last one, and it stays open')); await press(p, BACK); await p.waitForTimeout(200); say((await look(p)).place === '1 of 2', at('the left button: back'));
	await p.locator(NEWEST).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(200); l = await look(p); say(l.version === V && !l.newest && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Older version', at('Newest by key: the last page, the focus stays in the box'), l); await press(p, BACK); await p.keyboard.press('Escape'); await closes('closed on the first page', p, true);
	for (const [had, place, version] of [['0.3.13', `1 of ${N}`, PAGES[0]!.version], ['0.3.16', null, '0.3.17'], ['0.3.17', null, '0.3.18']] as const) { const m = PAGES.findIndex((e) => e.version === version); p = await ready('/', {}, { ...KNOWN, 'amp-news': had }); l = await look(p); const want = place ?? (N - m > 1 ? `1 of ${N - m}` : ''); const opened = l.version === version && l.place === want; if (N - m > 1) { await press(p, NEWEST); await p.waitForTimeout(200); l = await look(p); } say(opened && l.version === V && (N - m < 2 || (l.place === `${N - m} of ${N - m}` && !l.newest && l.off === 'false,true')), at(`last seen ${had}: opens at ${version}, Newest goes to ${V}`), l); await p.context().close(); }
	// from the help: all of them; what is fetched
	c = await visitor({ ...KNOWN, 'amp-news': V }); p = await c.newPage(); const films: string[] = []; p.on('request', (x) => { const m = /previews\/new\/(\w+)\.mp4/.exec(x.url()); if (m) films.push(m[1]!); }); await p.goto(`${origin}/`); await p.waitForTimeout(1500); const before0 = films.length; await press(p, 'header [aria-label="Help"]'); await p.locator('dialog button:has-text("What is new")').click(); await shows(p); await p.waitForTimeout(900);
	const of = (k: number) => PAGES[k]!.items.flatMap((x) => (x.film ? [x.film] : [])).sort().join(); say(before0 === 0 && films.sort().join() === of(0) && (await look(p)).place === `1 of ${N}` && (await look(p)).version === PAGES[0]!.version, at('from the help: every version from the oldest, films of the first page only'), films);
	let fine = true; const boxes = new Set<string>(); for (let k = 1; k < N; k++) { films.length = 0; await press(p, NEXT); await p.waitForTimeout(900); l = await look(p); boxes.add(l.box); const shown = await p.evaluate((page) => [...document.querySelectorAll<HTMLVideoElement>(`${page} video`)].every((v) => !v.paused && v.readyState >= 2) ? document.querySelectorAll(`${page} video`).length : -1, PAGE); if (films.sort().join() !== of(k) || l.version !== PAGES[k]!.version || l.place !== `${k + 1} of ${N}` || shown !== PAGES[k]!.items.filter((x) => x.film).length) { fine = false; console.log(k, films, l, shown); } await shot(p, `all-${k + 1}`); }
	say(fine && boxes.size === 1, at('each page: its own films, fetched when it is opened, running; the box keeps its size'), [...boxes]); await c.close();
	if (touch) {
		const side = async (p: Page, dx: number, dy = 0) => { const b = (await p.locator(BOX).boundingBox())!, s = await p.context().newCDPSession(p), x = b.x + b.width / 2 - dx / 2, y = b.y + 80; await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let j = 1; j <= 10; j++) { await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * j) / 10, y: y + (dy * j) / 10 }] }); await p.waitForTimeout(16); } await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(300); };
		p = await ready('/', {}, { ...KNOWN, 'amp-news': two }); await side(p, -160, 20); const s1 = (await look(p)).place; await side(p, 160); const s2 = (await look(p)).place; await side(p, 25); say(s1 === '2 of 2' && s2 === '1 of 2' && (await look(p)).place === '1 of 2', at('a swipe to the left goes on, to the right goes back, a short one does nothing'), { s1, s2 }); await p.context().close();
	} else {
		p = await ready('/', {}, { ...KNOWN, 'amp-news': two }); const b = (await p.locator(BOX).boundingBox())!; await p.mouse.move(b.x + 200, b.y + 100); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150); const k1 = (await look(p)).place; await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(150); say(k1 === '2 of 2' && (await look(p)).place === '1 of 2', at('arrow keys with the pointer in the box'), k1);
		await p.locator(NEXT).focus(); await p.mouse.move(5, h - 5); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150); say((await look(p)).place === '2 of 2', at('arrow keys with the focus in the box')); await p.keyboard.press('Enter'); say(await open(p), at('Enter on a button leaves it open')); await p.context().close();
	}
	{ // pointer and focus outside: the two arrow keys turn all the same; the ends; other keys; what uses them itself
		const place = async () => ((await open(p)) ? (await look(p)).place : 'closed'), key = async (k: string) => { await p.keyboard.press(k); await p.waitForTimeout(300); return place(); };
		p = await ready('/', {}, { ...KNOWN, 'amp-news': two }); await p.mouse.move(5, h - 5); await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
		const went: string[] = []; for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft']) went.push(await key(k));
		say(went[0] === '1 of 2', at('at the first page the left arrow does nothing'), went[0]); say(went[1] === '2 of 2', at('an arrow key with pointer and focus outside turns the page'), went[1]); say(went[2] === '2 of 2', at('at the last page the right arrow does nothing'), went[2]); say(went[3] === '1 of 2' && went[4] === '1 of 2', at('and back to the first'), went.slice(3)); say((await seen(p)) === two, at('nothing counts as seen by turning'), await seen(p)); await p.context().close();
		p = await ready('/', {}, { ...KNOWN, 'amp-news': two }); await p.evaluate(() => document.querySelector<HTMLElement>('header [aria-label="Help"]')!.focus()); const k2 = await key('ArrowRight'); say(k2 === '2 of 2', at('also from a button of the page'), k2); await p.context().close();
		p = await ready('/', {}, { ...KNOWN, 'amp-news': two }); await p.evaluate(() => { const f = document.querySelector<HTMLInputElement>('input[type=search]')!; f.focus(); f.setSelectionRange(0, 0); }); await p.evaluate(() => { const f = document.querySelector<HTMLInputElement>('input[type=search]')!; f.value = 'ab'; f.setSelectionRange(1, 1); }); await p.keyboard.press('ArrowRight'); await closes('an arrow key in a text field', p, (await p.evaluate(() => document.querySelector<HTMLInputElement>('input[type=search]')!.selectionStart)) === 2);
		if (!touch) { p = await ready('/', {}, { ...KNOWN, 'amp-news': two }); const fold = () => p.evaluate(() => document.activeElement?.getAttribute('aria-expanded')); await p.evaluate(() => document.querySelector<HTMLElement>('nav.tree a.node[aria-expanded]')!.focus()); const f0 = await fold(); await p.keyboard.press(f0 === 'true' ? 'ArrowLeft' : 'ArrowRight'); await p.waitForTimeout(200); const f1 = await fold(); await closes('an arrow key in the tree of examples', p, f0 !== f1, { f0, f1 }); }
		p = await ready('/', {}, { ...KNOWN, 'amp-news': ENTRIES[1]!.version }); await p.keyboard.press('ArrowRight'); await closes('one version: an arrow key as before', p, true);
	}

	// ---- the About page: the same pages as a part of it
	{
		const PANEL = '.panel', IN = `${PANEL} .stack > div:not(.off)`, next = `${PANEL} [aria-label="Newer version"]`, back = `${PANEL} [aria-label="Older version"]`, newest = `${PANEL} .turn .link`;
		const now = (p: Page) => p.evaluate(([q, page]) => { const b = document.querySelector(q!)!.getBoundingClientRect(), v = [...document.querySelectorAll<HTMLVideoElement>(`${page} video`)]; return { place: document.querySelector(`${q} .turn > span`)?.textContent ?? '', version: /version (\S+),/.exec(document.querySelector(`${page} .dim`)?.textContent ?? '')?.[1] ?? '', size: [Math.round(b.width), Math.round(b.height)].join(), runs: v.filter((x) => !x.paused && x.readyState >= 2).length, newest: !!document.querySelector(`${q} .turn .link:not(.off)`) }; }, [PANEL, IN]);
		const at4 = (t: string) => at(`About: ${t}`), c = await visitor({ ...KNOWN, 'amp-news': '0.3.13' }), p = await c.newPage(), films: string[] = []; p.on('request', (x) => { const m = /previews\/new\/(\w+)\.mp4/.exec(x.url()); if (m) films.push(m[1]!); });
		await p.goto(`${origin}/about`); const shift = await p.evaluate(() => new Promise<number>((r) => { let s = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) s += (e as unknown as { value: number }).value; }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => r(s), 4500); }));
		const order = await p.evaluate(() => [...document.querySelectorAll('main h2')].map((e) => e.textContent)); say(order.indexOf('What is new') >= 0 && order[order.indexOf('What is new') + 1] === 'Pages', at4('stands above the section Pages'), order);
		say(!(await open(p)) && (await seen(p)) === '0.3.13', at4('the box does not come, and nothing counts as seen'), await seen(p)); say(shift < 0.01, at4('nothing moves while it loads'), shift);
		await p.evaluate(() => document.getElementById('whats-new')!.scrollIntoView({ block: 'start' })); await p.waitForTimeout(900); let l = await now(p); say(l.place === `1 of ${N}` && l.version === PAGES[0]!.version && l.runs === FILMS, at4('starts at the oldest, its films run'), l); const size = l.size;
		const own = new Set(films); say([...own].sort().join() === PAGES[0]!.items.flatMap((x) => (x.film ? [x.film] : [])).sort().join(), at4('only the films of its first page are fetched'), [...own]);
		let fine = true; for (let k = 0; k < N; k++) { if (k) { await press(p, next); await p.waitForTimeout(900); } l = await now(p); if (l.place !== `${k + 1} of ${N}` || l.version !== PAGES[k]!.version || l.size !== size || l.newest !== (k < N - 1)) { fine = false; console.log(k, l); } if (out) await p.locator(PANEL).screenshot({ path: `${out}/about-${w}-${k + 1}.png` }); } say(fine, at4('every page in its place, one size'), size);
		for (let k = 1; k < N; k++) await press(p, back); await p.locator(newest).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(200); l = await now(p); say(l.place === `${N} of ${N}` && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Older version', at4('Newest by key: the last page, the focus goes to the button beside it'), l);
		await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(150); l = await now(p); say(l.place === `${N - 1} of ${N}`, at4('arrow keys with the focus in it'), l.place);
		await p.evaluate(() => (document.activeElement as HTMLElement).blur()); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); say((await now(p)).place === `${N - 1} of ${N}`, at4('no key without the focus, and nothing closes it'));
		const view = () => p.evaluate(() => document.querySelector('.page')!.scrollTop), was = await view(); { const b = (await p.locator(PANEL).boundingBox())!, x = b.x + b.width / 2, y = b.y + 60; if (touch) { const s = await c.newCDPSession(p), draw = async (dx: number, dy: number) => { await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: Math.min(h - 20, y + 80) }] }); for (let j = 1; j <= 10; j++) { await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * j) / 10, y: Math.min(h - 20, y + 80) + (dy * j) / 10 }] }); await p.waitForTimeout(16); } await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(400); }; await draw(160, 10); const one = (await now(p)).place; await draw(-160, 10); say(one === `${N - 2} of ${N}` && (await now(p)).place === `${N - 1} of ${N}`, at4('a swipe turns it, both ways'), one); await draw(0, -120); } else { await p.mouse.move(x, y); await p.mouse.wheel(0, 200); await p.waitForTimeout(500); } } say((await view()) > was && (await now(p)).place === `${N - 1} of ${N}`, at4('the page scrolls over it as everywhere'), [was, await view()]);
		await p.evaluate(() => document.querySelector('.page')!.scrollTo(0, 0)); await press(p, 'header [aria-label="Help"]'); await p.locator('dialog button:has-text("What is new")').click(); await p.waitForTimeout(1200); const head = await p.evaluate(() => document.getElementById('whats-new')!.getBoundingClientRect().top); say(!(await open(p)) && head > -2 && head < 60, at4('the help leads to it, without the box'), head); if (out) await p.screenshot({ path: `${out}/about-${w}-help.png` });
		say((await seen(p)) === '0.3.13', at4('still nothing counts as seen')); await p.goto(`${origin}/about#whats-new`); await p.waitForTimeout(2500); say(!(await open(p)), at4('its address: no box')); await p.goto(`${origin}/materials`); say(await shows(p), at4('the box comes on the page after it')); await c.close();
		const r = await visitor({ ...KNOWN, 'amp-news': V }, { reducedMotion: 'reduce' }), q = await r.newPage(), got: string[] = []; q.on('request', (x) => { if (/previews\/new\/.*mp4/.test(x.url())) got.push(x.url()); }); await q.goto(`${origin}/about#whats-new`); await q.waitForTimeout(2000); say(!got.length && (await q.evaluate((i) => [...document.querySelectorAll<HTMLImageElement>(`${i} img`)].filter((e) => e.naturalWidth).length, IN)) === FILMS, at4('less motion: stills only')); await r.close();
		const s = await visitor(null, { javaScriptEnabled: false }), z = await s.newPage(); await z.goto(`${origin}/about`); say(await z.locator(`${IN} h3`).first().isVisible() && (await z.locator(`${PANEL} h3:visible`).count()) === PAGES[0]!.items.length, at4('without scripts: the texts of one page')); await s.close();
	}

	// ---- less motion, a script, nothing fetched for others
	p = await ready('/', { reducedMotion: 'reduce' }); say(await p.evaluate((q) => !document.querySelector(`${q} video`) && document.querySelectorAll(`${q} img`).length > 0 && document.querySelector(`${q} .pulse`)!.getAnimations().length === 0, BOX), at('less motion: stills, a still frame')); const t1 = Date.now(); await p.keyboard.press('Escape'); await gone(p); say(Date.now() - t1 < 150, at('less motion: gone at once'), `${Date.now() - t1} ms`); await p.context().close();
	c = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); await c.addInitScript(() => localStorage.setItem('amp.play.conditions', '1')); p = await c.newPage(); const asked: string[] = []; p.on('request', (x) => asked.push(x.url())); await p.goto(`${origin}/`); await p.waitForTimeout(4000); say(!(await open(p)) && !asked.some((x) => x.includes('previews/new')), at('a script as it comes: no box, no film fetched')); await c.close();
}
await browser.close();
console.log(`${n - bad} of ${n} passed`);
process.exit(bad ? 1 : 0);
