// SPDX-License-Identifier: GPL-3.0-or-later
// A new version comes out while a page is open (shell/NewVersion.svelte): the old build, then the new one at the same address
// under the open page, service worker on. Who is asked, when nobody is, that Refresh makes page, worker and stored files new
// and leaves models, settings and other sites alone, and that nothing asks for ever. Run by hand, not in CI.
//   node scripts/version-check.ts <old build> <new build> <free port> [--out <dir for pictures>]
// Both are builds of this state or later, made one after the other without BASE_PATH.
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright-core';
import { createPagesServer } from '../../../deploy/serve.mjs';

const args = process.argv.slice(2), i = args.indexOf('--out'), out = i < 0 ? '' : args.splice(i, 2)[1]!, [oldDir, newDir, port] = args as [string, string, string];
if (out) mkdirSync(out, { recursive: true });
const root = `${process.env.HOME}/Library/Caches/ms-playwright`;
const shell = () => { const v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!; return `${root}/${v}/${readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome-headless'))!}/chrome-headless-shell`; };
const num = (d: string) => (JSON.parse(readFileSync(resolve(d, '_app/version.json'), 'utf8')) as { version: string }).version;
const OLD = num(oldDir), NEW = num(newDir);
if (!(Number(NEW) > Number(OLD))) throw new Error('the second build must be the later one');
const servers = { old: createPagesServer(oldDir), new: createPagesServer(newDir) };
/** what the server gives out, and single files it gives in another way */
let now: 'old' | 'new' = 'old', said = '', worker: 'as it is' | 'old' | 'gone' = 'as it is', asked = 0;
const server = createServer((q, r) => {
	const path = q.url!.split('?')[0]!;
	if (path === '/_app/version.json') { asked++; if (said) { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify({ version: said })); return; } }
	if (path === '/service-worker.js' && worker !== 'as it is') { if (worker === 'gone') { r.writeHead(500); r.end(); } else servers.old.emit('request', q, r); return; }
	servers[now].emit('request', q, r);
});
await new Promise<void>((ok, no) => { server.once('error', no); server.listen(Number(port), '127.0.0.1', ok); });
const origin = `http://127.0.0.1:${port}`, browser = await chromium.launch({ executablePath: process.env.AMP_CHROMIUM || shell(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0;
const say = (ok: boolean, what: string, more: unknown = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : `: ${typeof more === 'string' ? more : JSON.stringify(more)}`}`); };
const BOX = '[data-new-version]';
const shows = (p: Page, ms = 5000) => p.waitForSelector(BOX, { timeout: ms }).then(() => true, () => false);
const words = (p: Page) => p.locator(`${BOX} span`).textContent();
/** the connection comes back: one of the moments in which the page asks */
const back = (p: Page) => p.evaluate(() => { dispatchEvent(new Event('online')); });
const quiet = async (p: Page) => { await back(p); return !(await shows(p, 1500)); };
/** version of the page, of its worker, names of the stores */
const state = (p: Page) => p.evaluate(async () => {
	const w = (await navigator.serviceWorker.getRegistration())?.active ?? null, c = new MessageChannel();
	const v = await new Promise((r) => { c.port1.onmessage = (e) => r(e.data); setTimeout(() => r(null), 1500); w?.postMessage('amp:version', [c.port2]); });
	return { page: /"?version"?: ?"(\d+)"/.exec([...document.scripts].map((x) => x.textContent).join())?.[1], worker: v as string | null, stores: (await caches.keys()).sort() };
});
const allNew = (s: Awaited<ReturnType<typeof state>>) => s.page === NEW && s.worker === NEW && s.stores.filter((k) => k.startsWith('amp-web-')).join() === `amp-web-${NEW}`;
async function visitor(route = '/', o: { kept?: Record<string, string>; width?: number } = {}): Promise<{ c: BrowserContext; p: Page }> {
	now = 'old'; said = ''; worker = 'as it is';
	const c = await browser.newContext({ viewport: { width: o.width ?? 1440, height: o.width ? 844 : 900 }, deviceScaleFactor: 2 });
	// known here, and nothing new to tell unless a check wants it
	await c.addInitScript((kept) => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); if (location.protocol !== 'about:') for (const [a, b] of Object.entries(kept)) if (localStorage.getItem(a) === null) localStorage.setItem(a, b); }, { 'amp.play.conditions': '1', 'amp-news': '99.0.0', ...o.kept });
	const p = await c.newPage();
	// a worker that cannot be fetched ends in an error of the browser that nobody can catch
	p.on('pageerror', (e) => { if (worker !== 'gone') say(false, 'page error', `${e.message} ${String(e.stack).slice(0, 300)}`); });
	await p.goto(origin + route); await p.evaluate(async () => { await navigator.serviceWorker.ready; });
	await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 }); await p.waitForTimeout(300);
	return { c, p };
}
const refresh = async (p: Page) => { await Promise.all([p.waitForEvent('load', { timeout: 30000 }), p.locator(`${BOX} button`).first().click()]); await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(500); };
const shot = async (p: Page, name: string) => { if (out) await p.screenshot({ path: `${out}/version-${name}.png` }); };

try {
	for (const width of [1440, 390]) {
		const { c, p } = await visitor('/', { width }), at = (t: string) => `${width} ${t}`;
		say(await quiet(p), at('no new version: nothing'));
		await p.evaluate(async () => { localStorage.setItem('amp-own:check', 'a model'); await (await caches.open('another-site-v1')).put('/x', new Response('x')); await caches.open('amp-web-1000'); await new Promise((ok) => { const q = indexedDB.open('check', 1); q.onupgradeneeded = () => q.result.createObjectStore('a'); q.onsuccess = () => { q.result.close(); ok(null); }; }); });
		now = 'new'; await back(p);
		say(await shows(p), at('a new version: it asks'), await words(p)); await shot(p, `${width}-ask`);
		say((await state(p)).page === OLD, at('it does not reload by itself'));
		await refresh(p); const s = await state(p);
		say(allNew(s), at('Refresh: page, worker and stored files are new'), s);
		const kept = await p.evaluate(async () => [localStorage.getItem('amp-own:check'), await caches.has('another-site-v1'), (await indexedDB.databases()).some((d) => d.name === 'check'), sessionStorage.getItem('amp-version')]);
		say(kept.join() === 'a model,true,true,', at('models, settings and the files of other sites stay, and nothing is left to remember'), kept);
		say(await quiet(p), at('it does not ask again')); await c.close();
	}
	{ // Later, an even newer one, and a page that stays old
		const { c, p } = await visitor(); now = 'new'; await back(p); await shows(p); await p.locator(`${BOX} button:text("Later")`).click();
		say(await quiet(p), 'Later: quiet for this version'); await p.goto(`${origin}/about`); await p.waitForTimeout(500);
		await p.goto('about:blank'); now = 'old'; said = String(Number(NEW) + 5); await p.goto(origin); await p.waitForTimeout(500); await back(p); say(await shows(p), 'an even newer one is offered');
		await refresh(p); say(await shows(p), 'still old after a refresh: says what to do', await words(p)); await shot(p, 'still'); await p.locator(`${BOX} button`).first().click(); await p.reload(); await p.waitForTimeout(500);
		say(await quiet(p), 'and does not ask for that version again'); await c.close();
	}
	{ // when the server is asked
		const { c, p } = await visitor(); await p.clock.install(); await p.reload(); await p.waitForTimeout(500);
		const hide = (h: boolean) => p.evaluate((h) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, h);
		asked = 0; await hide(true); await p.clock.runFor(3600_000); say(asked === 0, 'hidden for an hour: no request', asked);
		await hide(false); await p.waitForTimeout(300); say(asked === 1, 'back in front: one request', asked); await hide(true); await hide(false); await p.waitForTimeout(300); say(asked === 1, 'back again at once: none', asked);
		await p.clock.runFor(46 * 60_000); await p.waitForTimeout(300); say(asked >= 3 && asked <= 5, 'in front for 46 minutes: three more', asked); await c.close();
	}
	{ // no connection
		const { c, p } = await visitor(); await p.waitForLoadState('networkidle'); now = 'new'; await c.setOffline(true); await back(p); say(!(await shows(p, 1500)), 'without a connection: silent');
		await c.setOffline(false); say(await shows(p), 'the connection returns: it asks'); await c.setOffline(true); await p.locator(`${BOX} button`).first().click(); await p.waitForTimeout(500);
		say(/cannot be reached/.test((await words(p)) ?? '') && (await state(p)).stores.length > 0, 'Refresh without a connection: says so and deletes nothing', await words(p)); await c.setOffline(false); await refresh(p); say(allNew(await state(p)), 'and works once it is there'); await c.close();
	}
	{ // page and worker of different versions
		const { c, p } = await visitor(); now = 'new'; worker = 'old'; await p.goto(origin); await p.waitForTimeout(1500); let s = await state(p);
		say(s.page === NEW && s.worker === OLD, 'page new, worker old', s); worker = 'as it is'; const silent = await quiet(p); await p.waitForTimeout(2500); s = await state(p); say(silent && s.worker === NEW, 'the worker is renewed without a question', s.worker); await c.close();
		const v = await visitor(), q = await v.c.newPage(); await q.goto(origin); now = 'new'; await q.reload(); say(await shows(v.p, 15000), 'page old, worker new by another tab: it asks at once'); await refresh(v.p); say(allNew(await state(v.p)), 'and becomes new'); await v.c.close();
		const w = await visitor(); now = 'new'; worker = 'gone'; await back(w.p); await shows(w.p); await refresh(w.p); s = await state(w.p); say(s.page === NEW && !s.stores.includes(`amp-web-${OLD}`), 'the new worker cannot be had: the page is new all the same, the old files are gone', s); await w.c.close();
	}
	{ // results and a run
		const { c, p } = await visitor('/workbench?sim=steel-bar-rectangular'); const go = () => p.evaluate(() => document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')!.click()), free = () => p.waitForFunction(() => document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')?.disabled === false, null, { timeout: 60000 });
		await free(); await go(); await p.waitForFunction(() => /\bsolved \d/.test(document.querySelector('header')!.textContent ?? ''), null, { timeout: 60000 });
		now = 'new'; await back(p); await shows(p); say(/results have to be computed again/.test((await words(p)) ?? ''), 'with results: says that they have to be computed again', await words(p)); await shot(p, 'results'); await c.close();
		const v = await visitor('/workbench?sim=half-wave-dipole'); await v.p.waitForFunction(() => document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')?.disabled === false, null, { timeout: 60000 });
		await v.p.evaluate((q) => { const g = window as unknown as { __over: number; __looks: number }; g.__over = 0; g.__looks = 0; setInterval(() => { if (!document.querySelector('header [aria-label="Cancel"]:not([disabled])')) return; g.__looks++; if (document.querySelector(q)) g.__over++; }, 20); document.querySelector<HTMLButtonElement>('header [aria-label="Compute"]')!.click(); }, BOX);
		await v.p.waitForFunction(() => (window as unknown as { __looks: number }).__looks > 0, null, { timeout: 30000 }); now = 'new'; await back(v.p); const came = await shows(v.p, 90000), r = await v.p.evaluate(() => { const g = window as unknown as { __over: number; __looks: number }; return { over: g.__over, looks: g.__looks }; });
		say(came && r.over === 0 && r.looks > 10, 'during a run: waits for its end', r); await v.c.close();
	}
	{ // the guide of a first visit: an answer to the question is no step of it
		const step = (p: Page) => p.evaluate(() => (JSON.parse(localStorage.getItem('amp-guide') ?? 'null') as { at?: string } | null)?.at ?? ''), guide = (p: Page, at: string) => p.waitForSelector(`[data-guide="${at}"]`, { state: 'attached', timeout: 8000 }).then(() => true, () => false);
		for (const [name, at, route] of [['the welcome', 'welcome', '/'], ['step 2', 'open', '/'], ['the last step', 'own', '/workbench?sim=steel-bar-rectangular']] as const) for (const how of ['Refresh', 'Later', 'Enter on Later', 'Space on Later', 'Escape in the question'] as const) {
			const { c, p } = await visitor(route, { kept: { 'amp-guide': JSON.stringify({ at }) } }); const was = await guide(p, at); await p.waitForTimeout(600); now = 'new'; await back(p); const came = await shows(p), later = p.locator(`${BOX} button:text("Later")`);
			if (how === 'Refresh') await refresh(p); else if (how === 'Later') await later.click(); else { await later.focus(); await p.keyboard.press(how.split(' ')[0]!); }
			await p.waitForTimeout(600); const s = await step(p), is = await guide(p, at), left = await p.locator(BOX).count(); say(was && came && s === at && is && (left > 0) === (how === 'Escape in the question'), `the guide at ${name}, ${how}: same step, still shown`, { was, came, step: s, is, left }); await c.close();
		}
	}
	{ // one after the other with "What is new"
		const { c, p } = await visitor('/#whats-new', { kept: { 'amp-news': '0.3.13' } }); await p.waitForSelector('.whatsnew'); now = 'new'; await back(p); const both = await shows(p, 1500); await p.keyboard.press('Escape'); say(!both && (await shows(p)), 'it waits until "What is new" is closed');
		await p.evaluate(() => localStorage.setItem('amp-news', '0.3.14')); await refresh(p); say(await p.waitForSelector('.whatsnew', { timeout: 12000 }).then(() => true, () => false), 'after the refresh the notes come'); say((await p.locator(BOX).count()) === 0, 'and no question beside them'); await c.close();
		const v = await visitor('/', { kept: { 'amp-news': '99.0.0' } }); now = 'new'; await back(v.p); await shows(v.p); await v.p.evaluate(() => localStorage.setItem('amp-news', '0.3.14')); await v.p.goto(`${origin}/#whats-new`); await v.p.waitForSelector('.whatsnew'); say((await v.p.locator(BOX).count()) === 0, 'opened from the address: the question steps back'); await v.c.close();
	}
} catch (e) { say(false, 'stopped', String((e as Error).stack).slice(0, 600)); } finally { await browser.close(); server.closeAllConnections(); server.close(); }
console.log(`${n - bad} of ${n} passed`);
process.exit(bad ? 1 : 0);
