// SPDX-License-Identifier: GPL-3.0-or-later
// Never lose a visitor's model: the page is closed, reloaded and killed in the middle of a drag, a solve and a rename, and
// the model opened again; also two tabs, a full and a blocked storage, records that cannot be read, files and links.
// Run by hand, not in CI.
//   node scripts/keep-check.ts <origin> [--cdp <address of a running browser>] [--out <dir for pictures>]
// <origin>: a dev server, or a build made with VITE_AMP_HOOKS=1.
import { readdirSync, readFileSync, mkdirSync } from 'node:fs';
import { chromium, type BrowserContext, type Page } from 'playwright-core';

const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? '' : args.splice(i, 2)[1]!; };
const cdp = opt('cdp'), out = opt('out'), origin = args[0]!;
if (out) mkdirSync(out, { recursive: true });
function shell(): string {
	const root = `${process.env.HOME}/Library/Caches/ms-playwright`, v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!;
	return `${root}/${v}/${readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome-headless'))!}/chrome-headless-shell`;
}
const browser = cdp ? await chromium.connectOverCDP(cdp) : await chromium.launch({ executablePath: process.env.AMP_CHROMIUM || shell(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
const say = (ok: boolean, what: string, more = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more ? `: ${more}` : ''}`); };

const ready = (p: Page) => p.waitForFunction(() => (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 90000 });
const text = (p: Page): Promise<string> => p.evaluate(() => (window as any).__ampWorkbench.session.model.text);
const val = (t: string, name: string) => new RegExp(`${name}: ([^,}\\n]+)`).exec(t)?.[1] ?? 'N/A';
const idOf = (p: Page) => new URL(p.url()).searchParams.get('own') ?? '';
const shot = (p: Page, n: string) => (out ? p.screenshot({ path: `${out}/keep-${n}.png` }) : null);
const asked: string[] = [];
async function page(ctx: BrowserContext, path: string, wait = true): Promise<Page> {
	const p = await ctx.newPage();
	p.on('dialog', (d) => { asked.push(d.type()); void d.accept().catch(() => {}); });
	p.on('pageerror', (e) => say(false, 'page error', String(e.stack).slice(0, 300)));
	await p.goto(`${origin}/workbench${path}`);
	if (wait) await ready(p);
	return p;
}
/** a small model with one parameter, made through New */
async function fresh(ctx: BrowserContext, name = 'Bar'): Promise<Page> {
	const p = await page(ctx, '?sim=kirsch-plate');
	await p.getByRole('button', { name: /^New model/ }).first().click();
	const d = p.locator('[role=dialog][aria-label="New model"]');
	await d.locator('input').first().fill(name);
	await d.locator('button', { hasText: /^\s*Heat\s*$/ }).click();
	await d.locator('button.go').click();
	await p.waitForFunction(() => location.search.startsWith('?own='));
	await ready(p);
	await p.locator('[role=tree] [data-row="/params"] .lab').click();
	await param(p, 'L', '10 mm');
	return p;
}
async function param(p: Page, name: string, v: string) {
	const i = p.locator('.set [aria-label="New parameter"] input');
	await i.nth(0).fill(name); await i.nth(0).press('Enter'); await i.nth(1).fill(v); await i.nth(1).press('Enter');
	await p.locator(`[data-param="${name}"]`).waitFor();
}
/** open the model again in a new page of the same browser */
async function again(ctx: BrowserContext, id: string): Promise<string> { const q = await page(ctx, `?own=${id}`), t = await text(q); await q.close(); return t; }
const context = () => browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });

{
	const ctx = await context(), p = await fresh(ctx), id = idOf(p);
	// ---- drag
	const drag = async (q: Page) => {
		await q.locator('[role=tree] [data-row="/params"] .lab').click();
		await q.locator('[data-param="L"]').hover();
		const b = (await q.locator('[data-param="L"] input[type=range]').boundingBox())!;
		await q.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await q.mouse.down();
		for (let i = 1; i <= 12; i++) { await q.mouse.move(b.x + b.width * (0.5 + i / 30), b.y + b.height / 2); await q.waitForTimeout(25); }
		return val(await text(q), 'L');
	};
	const v0 = val(await text(p), 'L'), v1 = await drag(p);
	say(parseFloat(v1.slice(1)) > 10 && parseFloat(v1.slice(1)) <= 20, 'a drag stays in the range the slider had');
	await p.close({ runBeforeUnload: true });
	await new Promise<void>((r) => (p.isClosed() ? r() : p.on('close', () => r())));
	const t1 = await again(ctx, id);
	say(v1 !== v0 && val(t1, 'L') === v1, 'page closed in the middle of a drag', `${v0} -> ${v1}, opened again with ${val(t1, 'L')}`);
	const q = await page(ctx, `?own=${id}`), v2 = await drag(q);
	await q.waitForTimeout(1200);
	// the browser itself goes away: no event of the page runs
	const c = await ctx.newCDPSession(q); void c.send('Page.crash').catch(() => {}); await q.waitForEvent('crash').catch(() => {}); await q.close().catch(() => {});
	say(val(await again(ctx, id), 'L') === v2, 'page killed 1.2 s after the last step of a drag', v2);

	// ---- a value still being typed, and a rename in the tree
	const r = await page(ctx, `?own=${id}`);
	await r.locator('[role=tree] [data-row="/params"] .lab').click();
	const box = r.locator('[data-param="L"] input').nth(1); await box.click(); await box.fill('33 mm');
	await r.reload(); await ready(r);
	say(/33/.test(val(await text(r), 'L')), 'reload with a value typed but not entered', val(await text(r), 'L'));
	await r.locator('[role=tree] [data-row="/physics/0"] .lab').dblclick();
	await r.locator('input.ren').fill('warm');
	await r.close({ runBeforeUnload: true });
	await new Promise<void>((z) => (r.isClosed() ? z() : r.on('close', () => z())));
	const t2 = await again(ctx, id), ids = /id: (\w+), type: heat/.exec(t2)?.[1], refs = /studies:[\s\S]*physics: \[(\w+)\]/.exec(t2)?.[1];
	say((ids === 'warm' || ids === 'heat1') && ids === refs, 'page closed while a name is typed in the tree', `the physics is ${ids}, the study solves ${refs}`);
	for (const wait of [0, 5, 20, 60]) {
		const a = await page(ctx, `?own=${id}`), name = `h${wait}x`;
		await a.locator('[role=tree] [data-row="/physics/0"] .lab').dblclick();
		await a.locator('input.ren').fill(name); await a.locator('input.ren').press('Enter');
		await a.waitForTimeout(wait);
		await a.close({ runBeforeUnload: true });
		await new Promise<void>((z) => (a.isClosed() ? z() : a.on('close', () => z())));
		const t = await again(ctx, id), n = /id: (\w+), type: heat/.exec(t)?.[1], m = /studies:[\s\S]*physics: \[(\w+)\]/.exec(t)?.[1];
		say(n === name && m === name, `page closed ${wait} ms after a rename`, `${n}, ${m}`);
	}

	// ---- undo after a reload
	const u = await page(ctx, `?own=${id}`), now = await text(u);
	await u.getByRole('button', { name: /^Undo/ }).first().click(); await u.waitForTimeout(300);
	say((await text(u)) !== now, 'Undo goes on after the model was opened again');
	await u.getByRole('button', { name: /^Redo/ }).first().click(); await u.waitForTimeout(500);
	say((await text(u)) === now, 'Redo gives it back');

	// ---- two tabs
	const w = await page(ctx, `?own=${id}`);
	await w.locator('[role=tree] [data-row="/params"] .lab').click(); await param(w, 'fromB', '1 mm'); await u.locator('.bar[role]').waitFor({ timeout: 4000 }).catch(() => {});
	const note = await u.locator('.bar[role]').innerText().catch(() => '');
	say(/another tab/.test(note), 'the other tab says that the model was changed', note.split('\n')[0]); await shot(u, 'two-tabs');
	await u.locator('[role=tree] [data-row="/params"] .lab').click(); await param(u, 'fromA', '2 mm'); await u.waitForTimeout(500);
	const ia = idOf(u), ta = await again(ctx, ia), tb = await again(ctx, id);
	say(ia !== id && /fromA/.test(ta) && !/fromA/.test(tb) && /fromB/.test(tb), 'both states are kept, the later one as a copy');

	// ---- list, rename, download, delete
	await u.locator('button').filter({ hasText: /^\s*Bar/ }).first().click(); await u.waitForTimeout(500); await shot(u, 'list');
	const rows = u.locator('.own .r');
	say((await rows.count()) === 2, 'the picker lists both under Yours', (await u.locator('.own').innerText()).replace(/\n+/g, ' | '));
	const cur = u.locator('.own .r.cur');
	const [file] = await Promise.all([u.waitForEvent('download'), cur.getByRole('button', { name: /^Download/ }).click()]);
	const saved = readFileSync((await file.path())!, 'utf8');
	say(saved === (await text(u)), 'the file is the text of the model', file.suggestedFilename());
	await u.waitForTimeout(200); say(/\bfile\b/.test(await cur.innerText()) && !/no file/.test(await cur.innerText()), 'the list says that there is a file');
	await cur.getByRole('button', { name: /^Rename/ }).click(); await u.locator('.own input').fill('Second bar'); await u.keyboard.press('Enter'); await u.waitForTimeout(400);
	say(/Second bar/.test(await u.locator('.own').innerText()) && /title: "?Second bar/.test(await text(u)), 'renamed in the list and in the model');
	await cur.getByRole('button', { name: /^Delete/ }).click(); await shot(u, 'delete');
	say(!!(await u.evaluate((k) => localStorage.getItem(`amp-own:${k}`), ia)), 'Delete asks first', await cur.innerText().then((x) => x.replace(/\n+/g, ' | ')));
	await cur.getByRole('button', { name: 'Delete', exact: true }).click(); await u.waitForTimeout(1500);
	say(!(await u.evaluate((k) => localStorage.getItem(`amp-own:${k}`), ia)) && !!(await u.evaluate((k) => localStorage.getItem(`amp-own:${k}`), id)), 'deleted, and only that one');

	// ---- open a file, a link
	const f = await page(ctx, '?sim=kirsch-plate');
	const put = async (name: string, body: string) => { if (!(await f.locator('[role=dialog][aria-label="New model"]').count())) await f.getByRole('button', { name: /^New model/ }).first().click(); await f.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/yaml', buffer: Buffer.from(body) }); await f.waitForTimeout(700); };
	await put('x.yaml', 'a: 1'); const why = await f.locator('[role=dialog] [role=alert]').innerText().catch(() => ''); say(/not a model file/.test(why), 'a file that is no model is refused with the reason', why); await shot(f, 'bad-file');
	await put('mine.yaml', saved); await ready(f);
	say(idOf(f) !== '' && (await text(f)) === saved, 'a downloaded file opens as a model of its own');
	await f.close();
	const g = await page(ctx, `?own=${id}`);
	const link = await g.evaluate(async () => { let u = ''; navigator.clipboard.writeText = async (x: string) => { u = x; }; (document.querySelector('button[aria-label^="Share"]') as HTMLElement).click(); await new Promise((r) => setTimeout(r, 300)); return u; });
	const other = await context(), h = await page(other, link.slice(link.indexOf('?')));
	say((await text(h)) === (await text(g)) && idOf(h) === '', 'a link opens the model in another browser and is not kept yet', `${link.length} characters`);
	await h.locator('[role=tree] [data-row="/params"] .lab').click(); await param(h, 'mine', '1 mm'); await h.waitForTimeout(400);
	say(idOf(h) !== '' && /mine/.test(await again(other, idOf(h))), 'from the first change on it is kept');
	await other.close(); await ctx.close();
}

{ // ---- solve
	const ctx = await context(), p = await page(ctx, '?sim=kirsch-plate');
	await p.getByRole('button', { name: /^New model/ }).first().click();
	await p.locator('button', { hasText: 'Copy of this one' }).click();
	await p.waitForFunction(() => location.search.startsWith('?own=')); await ready(p);
	const id = idOf(p);
	await p.locator('[role=tree] [data-row="/params"] .lab').click(); await param(p, 'extra', '7 mm');
	const t = await text(p);
	await p.getByRole('button', { name: 'Compute', exact: true }).click();
	const st = await p.waitForFunction(() => { const s = (window as any).__ampWorkbench.session.status; return ['meshing', 'solving'].includes(s) && s; }, null, { timeout: 5000, polling: 5 }).then((x) => x.jsonValue()).catch(() => 'over already');
	await p.close();
	say((await again(ctx, id)) === t, 'page closed in the middle of a solve', String(st));
	await ctx.close();
}

{ // ---- storage full, blocked, records of other sites
	const ctx = await context(), p = await fresh(ctx, 'Full'), id = idOf(p);
	await p.evaluate(() => { let s = 'x'.repeat(1 << 20); for (let k = 0; s.length; k++) { try { localStorage.setItem(`pad${k}`, s); } catch { s = s.slice(0, s.length >> 1); } } });
	await param(p, 'big', '1 mm'); await p.locator('.bar.bad[role]').waitFor({ timeout: 5000 }).catch(() => {});
	const m = await p.locator('.bar[role]').innerText().catch(() => ''); await shot(p, 'full');
	say(/^Not saved/.test(m) || /big/.test((await p.evaluate((k) => localStorage.getItem(`amp-own:${k}`), id)) ?? ''), 'storage full: saved without the operations, or said', m.replace(/\n+/g, ' | '));
	await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('pad')) localStorage.removeItem(k); });
	await param(p, 'after', '1 mm'); await p.waitForTimeout(500);
	const t = await again(ctx, id); say(/big/.test(t) && /after/.test(t), 'space again: everything is saved');
	await p.evaluate(() => { localStorage.setItem('amp-own:newer', JSON.stringify({ schema: 'amp-own/9', id: 'newer', site: '99.0.0', text: 'schema: amp-spec/0\n' })); localStorage.setItem('amp-own:broken', '{"schema":"amp-own/1","te'); });
	for (const k of ['newer', 'broken', 'gone']) {
		const q = await page(ctx, `?own=${k}`, false); await q.locator('h1').waitFor({ timeout: 30000 });
		const s = (await q.locator('main').innerText()).replace(/\n+/g, ' | '); await shot(q, k);
		say(/cannot be opened/.test(s) && /Download/.test(s) === (k !== 'gone'), `record "${k}"`, s); await q.close();
	}
	say((await p.evaluate(() => localStorage.getItem('amp-own:broken'))) === '{"schema":"amp-own/1","te', 'a record that cannot be read is left as it is');
	await ctx.close();
	const no = await context(); await no.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); });
	const q = await page(no, '?sim=kirsch-plate');
	await q.getByRole('button', { name: /^New model/ }).first().click(); await q.locator('[role=dialog] button.go').click(); await q.waitForTimeout(1500);
	const s = await q.locator('.bar[role]').innerText().catch(() => ''); await shot(q, 'blocked');
	say(/^Not saved/.test(s) && (await q.locator('[role=tree]').count()) > 0, 'storage blocked: the new model opens and the page says it is not saved', s.replace(/\n+/g, ' | '));
	await no.close();
}
console.log(asked.length ? `the browser asked before leaving ${asked.length} times` : 'the browser never had to ask before leaving');
if (!cdp) await browser.close();
console.log(bad ? `${bad} FAILED` : 'PASS');
process.exit(bad ? 1 : 0);
