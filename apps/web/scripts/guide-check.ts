// SPDX-License-Identifier: GPL-3.0-or-later
// The guide of a first visit, the help and the settings of the whole app, at 1440 (mouse) and 390 px (touch): all steps by
// doing what they say, scrolling away, a click elsewhere, Skip, the guide again from the help, links to a model, storage
// that is refused, a visitor with settings, reduced motion. On phones (390, 360) also Compute to Done with a 3D, a 2D and
// an axially symmetric model, whose texts differ in length. Run by hand, not in CI. Any build will do.
//   node scripts/guide-check.ts <origin with base path> [--out <dir for pictures>] [--width 1440|390|360]
// Scripts get no guide, because navigator.webdriver is true in their browsers. This one says false, as a visitor's does.
import { mkdirSync, readdirSync } from 'node:fs';
import { chromium, type BrowserContextOptions, type Page } from 'playwright-core';
import { PICKED } from '../src/lib/guide/steps.ts';

const args = process.argv.slice(2), i = args.indexOf('--out'), out = i < 0 ? '' : args.splice(i, 2)[1]!, k = args.indexOf('--width'), only = k < 0 ? 0 : Number(args.splice(k, 2)[1]), origin = args[0]!.replace(/\/$/, '');
if (out) mkdirSync(out, { recursive: true });
const root = `${process.env.HOME}/Library/Caches/ms-playwright`;
const shell = () => { const v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!; return `${root}/${v}/${readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome-headless'))!}/chrome-headless-shell`; };
const browser = await chromium.launch({ executablePath: process.env.AMP_CHROMIUM || shell(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0;
const say = (ok: boolean, what: string, more: unknown = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : `: ${typeof more === 'string' ? more : JSON.stringify(more)}`}`); };
const step = (p: Page) => p.evaluate(() => (document.querySelector('[data-guide]') as HTMLElement | null)?.dataset.guide ?? '');
const waitStep = async (p: Page, s: string, ms = 30000) => { try { await p.waitForFunction((x) => ((document.querySelector('[data-guide]') as HTMLElement | null)?.dataset.guide ?? '') === x, s, { timeout: ms }); return true; } catch { return false; } };
const box = (p: Page, q: string) => p.evaluate((x) => { const r = document.querySelector(x)?.getBoundingClientRect(); return r && { x: r.x, y: r.y, r: r.right, b: r.bottom }; }, q);
const apart = (a: Awaited<ReturnType<typeof box>>, b: Awaited<ReturnType<typeof box>>) => !!a && !!b && (a.r <= b.x + 1 || b.r <= a.x + 1 || a.b <= b.y + 1 || b.b <= a.y + 1);

for (const [w, h] of [[1440, 900], [390, 844], [360, 800]] as const) {
	if (only && only !== w) continue;
	const touch = w < 500, at = (t: string) => `${w} ${t}`;
	const fresh = async (o: BrowserContextOptions = {}, before?: () => void) => {
		const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, ...o });
		await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
		if (before) await ctx.addInitScript(before);
		const p = await ctx.newPage();
		p.on('pageerror', (e) => say(false, at('page error'), String(e.stack).slice(0, 300)));
		return p;
	};
	const shot = async (p: Page, name: string) => { if (out) { await p.waitForTimeout(900); await p.screenshot({ path: `${out}/guide-${w}-${name}.png` }); } };
	/** from the welcome to the example */
	const toOpen = async (p: Page) => { await waitStep(p, 'welcome'); await p.waitForTimeout(350); await press(p, '.welcome .next'); return waitStep(p, 'open'); };
	const press = (p: Page, q: string) => (touch ? p.locator(q).first().tap() : p.locator(q).first().click());
	const tapAt = (p: Page, x: number, y: number) => (touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
	const inside = async (p: Page, what: string) => {
		const b = await box(p, '.guide .bubble'); say(!!b && b.x >= 0 && b.r <= w && b.y >= 0 && b.b <= h, at(`${what}: the bubble is whole in the window`), b);
		// texts and controls that would be seen without the guide
		const hidden = await p.evaluate(() => {
			const g = document.querySelector<HTMLElement>('.guide')!, me = g.querySelector('.bubble')!.getBoundingClientRect(), out: string[] = [];
			g.style.display = 'none';
			const look = (r: DOMRect, e: Element, name: string) => {
				if (!r.width || !r.height || r.left >= me.right || r.right <= me.left || r.top >= me.bottom || r.bottom <= me.top || !e.checkVisibility({ visibilityProperty: true })) return;
				const x = (Math.max(r.left, me.left) + Math.min(r.right, me.right)) / 2, y = (Math.max(r.top, me.top) + Math.min(r.bottom, me.bottom)) / 2, top = document.elementFromPoint(x, y);
				if (top && (top.contains(e) || e.contains(top))) out.push(name);
			};
			const t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
			for (let k = t.nextNode(); k; k = t.nextNode()) if (k.nodeValue?.trim() && k.parentElement && !/^(SCRIPT|STYLE|OPTION)$/.test(k.parentElement.tagName)) { range.selectNodeContents(k); for (const r of range.getClientRects()) look(r, k.parentElement, k.nodeValue.trim().slice(0, 40)); }
			for (const e of document.querySelectorAll('button, input, select, a.btn')) look(e.getBoundingClientRect(), e, e.getAttribute('aria-label') ?? e.tagName);
			g.style.display = '';
			return [...new Set(out)];
		});
		say(!hidden.length, at(`${what}: it hides no text and no control`), hidden);
		return b;
	};
	const compute = 'header [aria-label="Compute"]';

	// ---- a first visit, doing what the steps say
	let p = await fresh();
	await p.goto(`${origin}/`);
	say(await waitStep(p, 'welcome'), at('first visit: the welcome on the examples page'));
	await p.waitForFunction(() => { const v = [...document.querySelectorAll<HTMLVideoElement>('.welcome video')]; return v.length === 3 && v.every((x) => x.currentTime > 0.3 && !x.paused && x.muted && x.loop); }, null, { timeout: 15000 }).then(() => say(true, at('three silent loops play')), () => say(false, at('three silent loops play')));
	const wb = (await box(p, '.welcome'))!;
	say(wb.x >= 0 && wb.r <= w && wb.y >= 0 && wb.b <= h, at('the welcome is whole in the window'), wb);
	say(Math.abs((wb.x + wb.r) / 2 - w / 2) < 2 && Math.abs((wb.y + wb.b) / 2 - h / 2) < 2, at('the welcome is in the middle of the window'), wb);
	say(wb.x >= 12 && wb.r <= w - 12 && (await p.locator('.welcome .pulse').count()) === 1, at('a frame around the welcome, with room to grow'));
	await shot(p, '0-welcome');
	await p.evaluate(() => document.querySelector('.view')!.scrollBy({ top: 300, behavior: 'instant' })); await p.waitForTimeout(300);
	say((await box(p, '.welcome'))!.y === wb.y && (await step(p)) === 'welcome', at('the page scrolls behind it'));
	await p.evaluate(() => document.querySelector('.view')!.scrollTo({ top: 0, behavior: 'instant' }));
	await press(p, '.welcome .next');
	say(await waitStep(p, 'open'), at('Next: step 2 at an example'));
	await p.waitForTimeout(2200);
	await p.waitForTimeout(4000); say((await p.evaluate(() => [...document.querySelectorAll('.guide .mark *')].flatMap((e) => e.getAnimations()).filter((a) => a.playState === 'running').length)) === 3, at('the pointer goes on clicking'));
	say((await p.evaluate(() => { const t = (s: string) => document.querySelector(s)!.getAnimations().map((x) => [x.playState, x.startTime, x.effect!.getTiming().duration, x.effect!.getTiming().iterations].join()); const a = t('.guide .pulse'), b = t('.guide .ring'); return a.length === 2 && a[0]!.startsWith('running') && a[0]!.endsWith('Infinity') && new Set([...a, ...b]).size === 1; })), at('the frame of the bubble and the ring of the pointer on one clock, without end'));
	await inside(p, 'step 2'); await shot(p, '1-open');
	const thing = (await box(p, `#example-${PICKED}`))!.y < h - 70 ? `#example-${PICKED}` : '.banner .facts:not(.off) h2 a';
	say(apart(await box(p, '.guide .bubble'), await box(p, thing)), at('step 2 does not cover its example'), thing);
	say(await p.evaluate(() => document.activeElement === document.body && !document.querySelector('dialog')), at('focus stays where it was'));
	// it goes away with the page, and comes back with it
	const gap = async () => (await box(p, '.guide .bubble'))!.y - (await box(p, thing))!.y, g0 = await gap(), y0 = (await box(p, '.guide .bubble'))!.y;
	await p.evaluate(() => document.querySelector('.view')!.scrollBy({ top: 900, behavior: 'instant' }));
	await p.waitForTimeout(400);
	const moved = y0 - (await box(p, '.guide .bubble'))!.y;
	say(Math.abs(moved - 900) < 2 && Math.abs((await gap()) - g0) < 2 && (await step(p)) === 'open', at('it scrolls away with its example, by the same way'), { moved, gap: [g0, await gap()] });
	await shot(p, '1-scrolled');
	await p.evaluate(() => document.querySelector('.view')!.scrollTo({ top: 0, behavior: 'instant' }));
	await p.waitForTimeout(300);
	await press(p, thing.startsWith('#') ? `${thing} .hit` : thing);
	say(await waitStep(p, 'compute'), at('the example opens, step 3 at Compute'), new URL(p.url()).search);
	await p.waitForFunction((q) => (document.querySelector(q) as HTMLButtonElement | null)?.disabled === false, compute, { timeout: 60000 });
	await p.waitForTimeout(2500);
	await inside(p, 'step 3'); await shot(p, '2-compute');
	say(apart(await box(p, '.guide .bubble'), await box(p, compute)), at('step 3 does not cover Compute'));
	await press(p, compute);
	await p.waitForTimeout(150);
	say((await step(p)) === '', at('silent while it is solved'));
	say(await waitStep(p, 'result', 120000), at('solved: step 4 at the result'), await p.locator('.guide .words').first().innerText().catch(() => ''));
	await p.waitForTimeout(2000); await inside(p, 'step 4'); await shot(p, '3-result');
	const gv = (await box(p, '.graphics .gv'))!, cx = (gv.x + gv.r) / 2, cy = (gv.y + gv.b) / 2;
	if (touch) await tapAt(p, cx, cy);
	else { await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 60, cy + 20, { steps: 5 }); await p.mouse.up(); say((await step(p)) === 'result', at('step 4 stays for a moment after a drag')); }
	say(await waitStep(p, 'change', 5000), at('the picture was used: step 5'));
	await p.waitForTimeout(2000); await inside(p, 'step 5'); await shot(p, '4-change');
	await tapAt(p, cx, cy);
	say(await waitStep(p, 'own', 5000), at('a click elsewhere: step 6'));
	await p.waitForTimeout(2000); await inside(p, 'step 6'); await shot(p, '5-own');
	await press(p, '.guide .foot button');
	say((await step(p)) === '', at('Done ends it'));
	await p.goto(`${origin}/`); await p.waitForTimeout(4000);
	say((await step(p)) === '' && !(await p.locator('.guide').count()), at('the next visit has no guide'));

	// ---- every kind of model on a phone: no step without its bubble
	if (touch) for (const sim of ['ln-block-two-strips', PICKED, 'gaas-microdisk-om']) {
		const q = await fresh(), is = (t: string) => at(`${sim}: ${t}`), whole = async (t: string) => { await q.waitForTimeout(1500); const b = await box(q, '.guide .bubble:not(.off)'); say(!!b && b.x >= 12 && b.r <= w - 12 && b.y >= 0 && b.b <= h, is(`${t} is shown, whole in the window`), b); };
		await q.goto(`${origin}/`);
		say(await toOpen(q), is('welcome, then step 2')); await whole('step 2');
		await q.goto(`${origin}/workbench?sim=${sim}`);
		say(await waitStep(q, 'compute'), is('step 3')); await whole('step 3');
		await q.waitForFunction((c) => (document.querySelector(c) as HTMLButtonElement | null)?.disabled === false, compute, { timeout: 60000 });
		await press(q, compute);
		say(await waitStep(q, 'result', 180000), is('step 4')); await whole('step 4');
		if (out) await q.screenshot({ path: `${out}/guide-${w}-${sim}-result.png` });
		const g = (await box(q, '.graphics .gv, .graphics .g1b'))!, tap = () => tapAt(q, (g.x + g.r) / 2, (g.y + g.b) / 2);
		await tap(); say(await waitStep(q, 'change', 8000), is('step 5')); await whole('step 5');
		await tap(); say(await waitStep(q, 'own', 8000), is('step 6')); await whole('step 6');
		if ((await step(q)) === 'own') await press(q, '.guide .foot button');
		say((await step(q)) === '' && (await q.evaluate(() => localStorage.getItem('amp-guide') ?? '')).includes('done'), is('Done'));
		await q.context().close();
	}

	// ---- a low window, as in a phone browser with its bars: nothing lies over the welcome, all of it can be reached
	for (const [vw, vh] of (w === 390 ? [[390, 664], [375, 667], [844, 390]] : w === 360 ? [[360, 640]] : [[1440, 480]]) as Array<[number, number]>) {
		const q = await fresh({ viewport: { width: vw, height: vh } }), is = (t: string) => at(`window ${vw} x ${vh}: ${t}`); await q.goto(`${origin}/`); await waitStep(q, 'welcome'); await q.waitForTimeout(600);
		const under = (sel: string[]) => q.evaluate((sel) => sel.filter((s) => { const e = document.querySelector(s)!, text = document.createRange(); text.selectNodeContents(e); /* line by line */ return [...text.getClientRects()].some((r) => [0.02, 0.5, 0.98].some((f) => !e.contains(document.elementFromPoint(r.x + r.width * f, r.y + r.height / 2)))); }), sel);
		const c = await under(['.welcome b', '.welcome .line']); say(!c.length, is('title and text of the welcome are free'), c);
		if (out) await q.screenshot({ path: `${out}/guide-low-${vw}x${vh}.png` });
		await q.evaluate(() => { const e = document.querySelector('.welcome .in')!; e.scrollTop = e.scrollHeight; }); await q.waitForTimeout(100);
		const d = await under(['.welcome .next', '.welcome [aria-label="Skip the guide"]']), r = (await box(q, '.welcome'))!; say(!d.length && r.y >= 0 && r.b <= vh, is('Skip and Next in reach'), { d, r });
		await press(q, '.welcome .next'); say(await waitStep(q, 'open'), is('Next works')); await q.context().close();
	}

	// ---- two tabs, Escape, nothing left after the end
	{
		const left = (q: Page) => q.evaluate(() => document.querySelectorAll('.guide').length);
		const a = await fresh(), model = `${origin}/workbench?sim=steel-bar-rectangular`; await a.goto(model); await waitStep(a, 'compute');
		const b = await a.context().newPage(); await b.goto(model); await waitStep(b, 'compute'); await b.waitForTimeout(400);
		await press(b, '.guide .foot button'); await a.waitForTimeout(500);
		say((await left(a)) === 0 && (await left(b)) === 0, at('Skip in one tab ends it in the other, and nothing of it is left'));
		await tapAt(a, w / 2, h / 2); await a.waitForTimeout(300);
		say((await a.evaluate(() => localStorage.getItem('amp-guide'))) === '{"at":"done"}', at('a click in the other tab does not bring it back'));
		await press(a, 'header [aria-label="Help"]'); await a.getByRole('button', { name: 'Show the guide again' }).click();
		say(await waitStep(a, 'welcome'), at('two tabs: "Show the guide again" works'));
		// Escape: first what is open, then a field, then the guide
		await a.waitForTimeout(400); await a.evaluate(() => { (document.querySelector('.dd .f') as HTMLElement).click(); }); await a.waitForTimeout(150);
		const list = await a.locator('.dd .menu').count(); await a.locator('.dd .f').first().focus(); await a.keyboard.press('Escape'); await a.waitForTimeout(150);
		say(list === 1 && !(await a.locator('.dd .menu').count()) && (await step(a)) === 'welcome', at('Escape closes an open list, the welcome stays'));
		await a.locator('input[type=search]').focus(); await a.keyboard.press('Escape'); await a.waitForTimeout(100);
		say((await step(a)) === 'welcome', at('Escape in the search field is the field\'s'));
		await a.evaluate(() => (document.activeElement as HTMLElement).blur()); await a.keyboard.press('Escape'); await a.waitForTimeout(200);
		say((await left(a)) === 0 && (await a.evaluate(() => localStorage.getItem('amp-guide'))) === '{"at":"done"}', at('Escape at the welcome ends it'));
		await a.context().close();
	}

	// ---- a run that is stopped does not leave it stuck; "?" in a text is a letter
	{
		const q = await fresh(); await q.goto(`${origin}/workbench?sim=steel-bar-rectangular`); await waitStep(q, 'compute');
		await q.waitForFunction((c) => (document.querySelector(c) as HTMLButtonElement | null)?.disabled === false, compute, { timeout: 60000 }); await q.waitForTimeout(400);
		await press(q, compute); await press(q, 'header [aria-label="Cancel"]'); await q.waitForTimeout(2500);
		const quiet = await step(q), kept = await q.evaluate(() => localStorage.getItem('amp-guide'));
		await q.waitForFunction((c) => (document.querySelector(c) as HTMLButtonElement | null)?.disabled === false, compute, { timeout: 60000 }); await press(q, compute);
		say(await waitStep(q, 'result', 120000), at('a stopped Compute: silent, and back with the next solution'), { quiet, kept });
		if (touch) await q.locator('.mob button', { hasText: 'Settings' }).tap();
		await q.getByRole('button', { name: 'YAML' }).first().click(); await q.locator('textarea').first().focus(); await q.keyboard.type('?'); await q.waitForTimeout(400);
		say(!(await q.locator('dialog[open]').count()) && (await q.locator('textarea').first().inputValue()).includes('?'), at('"?" typed in the YAML text opens no help'));
		await q.context().close();
	}

	// ---- help: the guide again, from another page
	await p.goto(`${origin}/workbench?sim=steel-bar-rectangular`);
	await p.waitForFunction((q) => (document.querySelector(q) as HTMLButtonElement | null)?.disabled === false, compute, { timeout: 60000 });
	if (touch) await press(p, 'header [aria-label="Help"]'); else await p.keyboard.press('?');
	await p.locator('dialog[open]').waitFor({ timeout: 10000 });
	await shot(p, 'help');
	const d = await p.evaluate(() => { const e = document.querySelector('dialog')!, r = e.getBoundingClientRect(); return { x: r.x, r: r.right, b: r.bottom, wide: [...e.querySelectorAll('*')].filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.className || x.tagName) }; });
	say(d.x >= 0 && d.r <= w && d.b <= h && !d.wide.length, at('the help fits'), d);
	await p.keyboard.press('Escape');
	say((await p.locator('dialog[open]').count()) === 0, at('Escape closes the help'));
	await press(p, 'header [aria-label="Help"]');
	await p.getByRole('button', { name: 'Show the guide again' }).click();
	say(await waitStep(p, 'welcome') && new URL(p.url()).pathname.replace(/\/$/, '') === new URL(origin).pathname.replace(/\/$/, ''), at('"Show the guide again" goes to the welcome on the examples page'), p.url());
	// Skip, then again on the page itself
	await p.waitForTimeout(350); await press(p, '.welcome [aria-label="Skip the guide"]');
	say((await step(p)) === '', at('Skip ends it at once'));
	await p.reload(); await p.waitForTimeout(3500);
	say((await step(p)) === '', at('and it stays away after a reload'));
	await press(p, 'header [aria-label="Help"]'); await p.getByRole('button', { name: 'Show the guide again' }).click();
	say(await waitStep(p, 'welcome'), at('again on the examples page itself'));

	// ---- settings of the whole app
	await press(p, 'header [aria-label="Settings"]');
	await p.getByRole('dialog', { name: 'Settings of the whole app' }).waitFor({ timeout: 10000 });
	await shot(p, 'settings');
	await p.evaluate(() => localStorage.setItem('amp-web-panes', '{"tree":300}'));
	await p.getByRole('button', { name: 'Reset', exact: true }).click();
	await p.getByRole('checkbox', { name: 'Conditions in Play' }).uncheck();
	say(await p.evaluate(() => localStorage.getItem('amp-web-panes') === null && localStorage.getItem('amp.play.conditions') === '0'), at('settings: panels reset, conditions in Play off'));
	await p.keyboard.press('Escape');
	say((await p.getByRole('dialog', { name: 'Settings of the whole app' }).count()) === 0, at('Escape closes the settings'));
	await p.context().close();

	// ---- a click elsewhere does its own work
	p = await fresh(); await p.goto(`${origin}/`); await waitStep(p, 'welcome'); await p.waitForTimeout(350);
	const other = await p.evaluate((me) => [...document.querySelectorAll<HTMLElement>('main section .card:not([hidden])')].map((e) => e.id).find((x) => x !== `example-${me}`)!, PICKED);
	await p.locator(`#${other}`).scrollIntoViewIfNeeded();
	await press(p, `#${other} .hit`);
	say(await waitStep(p, 'compute') && p.url().includes(`sim=${other.replace('example-', '')}`), at('from the welcome, another card opens its own model'), p.url());
	await p.context().close();
	p = await fresh(); await p.goto(`${origin}/`); await waitStep(p, 'welcome'); await p.waitForTimeout(400); await press(p, 'input[type=search]');
	say(await waitStep(p, 'open') && await p.evaluate(() => (document.activeElement as HTMLInputElement).type === 'search'), at('a click elsewhere passes the welcome and does its own work'));
	await p.waitForTimeout(400); await press(p, 'input[type=search]'); await p.waitForTimeout(100);
	say((await step(p)) === '' && await p.evaluate(() => (document.activeElement as HTMLInputElement).type === 'search'), at('a click into the search goes there, the guide is silent'));
	await p.keyboard.type('joule');
	say((await p.locator('input[type=search]').inputValue()) === 'joule', at('typing works'));
	await p.context().close();

	// ---- tooltips rest while the bubble is in sight
	if (!touch) {
		const tips = () => p.locator('#amp-tip, .hc, .pop').count(), off = () => p.mouse.move(5, 500);
		const hover = async (q: string) => { await off(); await p.waitForTimeout(350); const r = (await p.locator(q).first().boundingBox())!; await p.mouse.move(r.x + r.width / 2, r.y + Math.min(r.height / 2, 60)); await p.mouse.move(r.x + r.width / 2 + 2, r.y + Math.min(r.height / 2, 60) + 1); await p.waitForTimeout(1400); return tips(); };
		const tool = 'header [aria-label="Help"]', info = '.view .bar button.i';
		p = await fresh(); await p.goto(`${origin}/`);
		await p.mouse.move(5, 500); await waitStep(p, 'welcome');
		say((await hover(tool)) === 0, at('welcome: no tooltip on a button'));
		await toOpen(p); await p.waitForTimeout(400);
		say((await hover(`#${other} .hit`)) === 0, at('bubble in sight: no card of details over an example'));
		say((await hover(tool)) === 0, at('bubble in sight: no tooltip on a button'));
		say((await hover(info)) === 0, at('bubble in sight: the "i" does not open by hovering'));
		await p.locator(info).first().click(); say((await tips()) === 1, at('but it does by a click'));
		// that click moved the guide on
		await p.keyboard.press('Escape'); await press(p, tool); await p.getByRole('button', { name: 'Show the guide again' }).click(); await toOpen(p); await p.waitForTimeout(400);
		await p.evaluate(() => document.querySelector('.view')!.scrollBy({ top: 1100, behavior: 'instant' })); await p.waitForTimeout(300);
		say((await hover(tool)) === 1 && (await step(p)) === 'open', at('scrolled past it: the tooltip is back'));
		const low = await p.evaluate(() => `#${[...document.querySelectorAll<HTMLElement>('main section .card:not([hidden]):not(.hero)')].find((e) => { const r = e.getBoundingClientRect(); return r.top > 150 && r.bottom < innerHeight; })!.id} .hit`);
		say((await hover(low)) === 1, at('scrolled past it: the card of details is back'), low);
		await p.evaluate(() => document.querySelector('.view')!.scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(300);
		say((await tips()) === 0 && (await hover(tool)) === 0, at('scrolled back to it: an open one closes, none opens'));
		await press(p, '.guide .foot button');
		say((await hover(tool)) === 1, at('after Skip: the tooltip is back'));
		say((await hover(`#${other} .hit`)) === 1, at('after Skip: the card of details is back'));
		await p.context().close();
	}

	// ---- links to other pages, visitors who know the site, no storage, less motion
	p = await fresh(); await p.goto(`${origin}/workbench?sim=steel-bar-rectangular`);
	say(await waitStep(p, 'compute'), at('a link to a model starts at Compute')); await p.context().close();
	for (const route of ['/workbench', '/play/cylinder-cavity', '/materials', '/about']) { p = await fresh(); await p.goto(`${origin}${route}`); await p.waitForTimeout(3500); say(!(await p.locator('.guide').count()), at(`nothing on ${route}`)); await p.context().close(); }
	p = await fresh({}, () => { if (!localStorage.getItem('amp-web-panes')) localStorage.setItem('amp-web-panes', '{"tree":300}'); }); await p.goto(`${origin}/`); await p.waitForTimeout(3500);
	say(!(await p.locator('.guide').count()), at('nothing for a visitor with stored settings')); await p.context().close();
	p = await fresh({}, () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } })); await p.goto(`${origin}/`);
	say(await waitStep(p, 'welcome'), at('without storage it starts'));
	await p.waitForTimeout(350); await press(p, '.welcome [aria-label="Skip the guide"]'); await p.goto(`${origin}/workbench?sim=steel-bar-rectangular`); await p.waitForTimeout(4000);
	say((await step(p)) === '', at('and Skip holds on the next page')); await p.context().close();
	p = await fresh({ reducedMotion: 'reduce' }); await p.goto(`${origin}/`); await waitStep(p, 'welcome'); await p.waitForTimeout(1500);
	say(!(await p.locator('.welcome video').count()) && (await p.locator('.welcome img').count()) === 3, at('reduced motion: stills')); await toOpen(p);
	say((await p.evaluate(() => document.querySelector('.guide .mark svg')!.getAnimations().length)) === 0, at('reduced motion: the pointer stands still'));
	say((await p.evaluate(() => { const e = document.querySelector('.guide .pulse')!; return e.getAnimations().length === 0 && getComputedStyle(e).opacity === '1'; })), at('reduced motion: the frame stands still'));

	// ---- a script as it comes: no guide
	const ctx = await browser.newContext({ viewport: { width: w, height: h } }); p = await ctx.newPage(); const asked: string[] = []; p.on('request', (r) => asked.push(r.url()));
	await p.goto(`${origin}/`); await p.waitForTimeout(3500);
	say(!(await p.locator('.guide').count()) && !asked.some((u) => /previews\/guide|Welcome/.test(u)), at('no guide for a script, and nothing of it is fetched'));
	// the header on a narrow phone
	if (touch) { await p.setViewportSize({ width: 360, height: 800 }); const a = await p.evaluate(() => { const r = [...document.querySelectorAll('header nav > *, header nav button')].map((e) => e.getBoundingClientRect()); return { right: Math.max(...r.map((x) => x.right)), rows: new Set([...document.querySelectorAll('header nav > a')].map((e) => e.getBoundingClientRect().top)).size }; }); say(a.right <= 360 && a.rows === 1, at('the header fits in 360 px'), a); }
	await ctx.close();
}
await browser.close();
console.log(`${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
