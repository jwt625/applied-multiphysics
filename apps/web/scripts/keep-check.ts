// SPDX-License-Identifier: GPL-3.0-or-later
// Never lose a visitor's model: the page is closed, reloaded and killed in the middle of a drag, a solve and a rename, and
// the model opened again; also two tabs, a full and a blocked storage, records that cannot be read, files and links.
// Run by hand, not in CI.
//   node scripts/keep-check.ts <origin> [--cdp <address of a running browser>] [--out <dir for pictures>]
// <origin>: a dev server, or a build made with VITE_AMP_HOOKS=1.
import { readdirSync, readFileSync, mkdirSync } from 'node:fs';
import { chromium, type BrowserContext, type Page } from 'playwright-core';
import { createOpLog } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { newModelPatch, newModelText } from '../src/lib/state/new-model.ts';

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
/** answer the next questions with no */
let stay = false;
const bar = (p: Page) => p.locator('.bar[role]').innerText({ timeout: 4000 }).then((x) => x.replace(/\n+/g, ' | '), () => '');
const link = (t: string) => `?shared#m=${Buffer.from(t).toString('base64url')}`;
async function page(ctx: BrowserContext, path: string, wait = true): Promise<Page> {
	const p = await ctx.newPage();
	p.on('dialog', (d) => { asked.push(d.type()); void (stay ? d.dismiss() : d.accept()).catch(() => {}); });
	p.on('pageerror', (e) => say(false, 'page error', String(e.stack).slice(0, 300)));
	await p.goto(`${origin}/workbench${path}`);
	if (wait) await ready(p);
	return p;
}
/** the start page as New opens it, or straight from the address */
const start = (p: Page) => p.locator('main.start .tile').first().waitFor({ timeout: 30000 });
const bare = async (title: string) => { const reg = physicsRegistry(), log = await createOpLog(newModelText('3d', title), { registry: reg }); await log.apply(newModelPatch(log.data, reg, { physics: ['heat'], couplings: [], study: 'stationary' }), { actor: 'user', reason: 'new model' }); return log.text; };
/** a small model with one parameter: no shape, heat, opened as a file on the start page */
async function fresh(ctx: BrowserContext, name = 'Bar'): Promise<Page> {
	const p = await page(ctx, '?sim=kirsch-plate');
	await p.getByRole('button', { name: /^New model/ }).first().click();
	await start(p);
	await p.locator('main.start input[type=file]').setInputFiles({ name: 'bar.yaml', mimeType: 'application/yaml', buffer: Buffer.from(await bare(name)) });
	await p.waitForFunction(() => location.search.startsWith('?own='));
	await ready(p);
	await p.locator('[role=tree]').waitFor();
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
	const put = async (name: string, body: string) => { if (!(await f.locator('main.start').count())) { await f.getByRole('button', { name: /^New model/ }).first().click(); await start(f); } await f.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/yaml', buffer: Buffer.from(body) }); await f.waitForTimeout(700); };
	await put('x.yaml', 'a: 1'); const why = await f.locator('main.start [role=alert]').innerText().catch(() => ''); say(/not a model file/.test(why), 'a file that is no model is refused with the reason', why); await shot(f, 'bad-file');
	await put('mine.yaml', saved); await ready(f);
	say(idOf(f) !== '' && (await text(f)) === saved, 'a downloaded file opens as a model of its own');
	await f.close();
	const g = await page(ctx, `?own=${id}`);
	const shared = await g.evaluate(async () => { let u = ''; navigator.clipboard.writeText = async (x: string) => { u = x; }; (document.querySelector('button[aria-label^="Share"]') as HTMLElement).click(); await new Promise((r) => setTimeout(r, 300)); return u; });
	const other = await context(), h = await page(other, shared.slice(shared.indexOf('?')));
	say((await text(h)) === (await text(g)) && idOf(h) === '', 'a link opens the model in another browser and is not kept yet', `${shared.length} characters`);
	await h.locator('[role=tree] [data-row="/params"] .lab').click(); await param(h, 'mine', '1 mm'); await h.waitForTimeout(400);
	say(idOf(h) !== '' && /mine/.test(await again(other, idOf(h))), 'from the first change on it is kept');
	await other.close(); await ctx.close();
}

{ // ---- solve
	const ctx = await context(), p = await page(ctx, '?sim=kirsch-plate');
	await p.getByRole('button', { name: /^Copy/ }).first().click();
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
	await q.getByRole('button', { name: /^New model/ }).first().click(); await start(q); await q.locator('main.start').getByRole('button', { name: /Study/ }).click(); await q.locator('main.start .go').click(); await q.waitForTimeout(1500);
	const s = await q.locator('.bar[role]').innerText().catch(() => ''); await shot(q, 'blocked');
	say(/^Not saved/.test(s) && (await q.locator('[role=tree]').count()) > 0, 'storage blocked: the new model opens and the page says it is not saved', s.replace(/\n+/g, ' | '));
	await no.close();
}
{ // ---- deleted in another tab: what is open is the last copy
	const ctx = await context(), p = await fresh(ctx, 'Last'), id = idOf(p), t = await text(p), q = await page(ctx, '?sim=kirsch-plate');
	await q.locator('button').filter({ hasText: /Kirsch|hole/i }).first().click(); await q.waitForTimeout(400);
	const r = q.locator('.own .r').first(); await r.getByRole('button', { name: /^Delete/ }).click(); await r.getByRole('button', { name: 'Delete', exact: true }).click(); await p.waitForTimeout(400);
	const m = await bar(p); await shot(p, 'deleted-elsewhere');
	say(/deleted in another tab/.test(m) && /Keep it/.test(m), 'deleted in another tab: said, and offered to keep', m);
	const n = asked.length; stay = true;
	await p.evaluate(() => location.reload()); await p.waitForTimeout(1000); stay = false;
	say(asked.length > n && (await text(p)) === t, 'a reload of the last copy asks first, and No keeps it');
	await p.getByRole('button', { name: 'Keep it' }).click(); await p.waitForTimeout(300);
	say(idOf(p) !== '' && idOf(p) !== id && (await again(ctx, idOf(p))) === t, 'kept again', await bar(p));
	// changed in one tab, deleted right before the other state is asked for
	const w = await page(ctx, `?own=${idOf(p)}`); await w.locator('[role=tree] [data-row="/params"] .lab').click(); await param(w, 'two', '1 mm'); await p.waitForTimeout(300);
	await p.evaluate((k) => localStorage.removeItem(`amp-own:${k}`), idOf(p));
	await p.getByRole('button', { name: 'Show the other state' }).click(); await p.waitForTimeout(500);
	say((await text(p)) === t && /last copy/.test(await bar(p)), 'the open state is never replaced by nothing', await bar(p));
	await ctx.close();
}

{ // ---- a second link in the same tab
	const T = (id: string, k = '') => `schema: amp-spec/0\nid: ${id}\ntitle: ${id}\n${k}geometry:\n  dim: 2\n  features: []\nmaterials: []\nphysics: []\n`;
	const ctx = await context(), p = await page(ctx, link(T('one')));
	const go = async (h: string, title: string, q = p) => { await q.evaluate((x) => { location.href = x; }, h); await q.waitForFunction((x) => (window as any).__ampWorkbench?.session?.model.data?.title === x, title, { timeout: 15000 }).catch(() => {}); return q.evaluate(() => (window as any).__ampWorkbench.session.model.data.title); };
	say((await go(link(T('two')), 'two')) === 'two', 'a second link in the same tab opens its model');
	await p.locator('[role=tree] [data-row="/params"] .lab').click(); await param(p, 'mine', '1 mm'); await p.waitForTimeout(300);
	const id = idOf(p); say((await go(link(T('three')), 'three')) === 'three' && /mine/.test(await again(ctx, id)), 'an edited model stays under Yours when the next link opens');
	await ctx.close();
	const no = await context(); await no.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); });
	const q = await page(no, link(T('one'))); await q.locator('[role=tree] [data-row="/params"] .lab').click(); await param(q, 'mine', '1 mm');
	const n = asked.length; stay = true; await go(link(T('two')), 'two', q); stay = false;
	say(asked.length === n + 1 && /mine/.test(await text(q)) && q.url().endsWith(link(T('one'))), 'edits that are kept nowhere: asked, No keeps the model and its address');
	say((await go(link(T('two')), 'two', q)) === 'two', 'and Yes opens the link');
	await no.close();
}

{ // ---- a typed YAML text and the edits of a library model over a reload
	const ctx = await context(), p = await page(ctx, '?sim=kirsch-plate'), yaml = p.locator('.settings button', { hasText: 'YAML' });
	await yaml.click(); const area = p.locator('.y textarea'), was = await area.inputValue(); await area.fill(`${was}# typed\n`);
	await p.reload(); await ready(p); say(/draft/.test(await yaml.innerText()), 'the YAML tab says that it holds a draft after a reload', await yaml.innerText());
	await yaml.click(); say((await area.inputValue()) === `${was}# typed\n`, 'a text typed in the YAML tab and not applied is there after a reload'); await shot(p, 'yaml-draft');
	await p.getByRole('button', { name: 'Revert draft' }).click();
	await p.locator('.settings button', { hasText: 'Settings' }).click(); await p.locator('[role=tree] [data-row="/params"] .lab').click(); await param(p, 'mine', '1 mm');
	await p.reload(); await ready(p); await p.waitForTimeout(300);
	say(/mine/.test(await text(p)), 'edits of a library model are there after a reload', await bar(p)); await shot(p, 'library-edits');
	await p.getByRole('button', { name: 'Show the original' }).click(); await p.waitForTimeout(300); say(!/mine/.test(await text(p)), 'and the original one click away');
	await p.getByRole('button', { name: /^Undo/ }).first().click(); await p.waitForTimeout(300);
	await p.goto(`${origin}/workbench?sim=kirsch-plate`); await ready(p); await p.waitForTimeout(300);
	const b = await bar(p); say(!/mine/.test(await text(p)) && /Bring/.test(b), 'opened anew the original shows, the edits are offered', b);
	await p.getByRole('button', { name: 'Bring the changes back' }).click(); await p.waitForTimeout(300); say(/mine/.test(await text(p)), 'brought back');
	await ctx.close();
}

{ // ---- edits of an example that is another one after the reload: kept until the visitor decides
	const ctx = await context(), p = await page(ctx, '?sim=kirsch-plate'), at = 'amp-draft-edits:kirsch-plate', left = () => p.evaluate(() => JSON.parse(localStorage.getItem('amp-left:kirsch-plate') ?? '[]').length);
	await p.locator('[role=tree] [data-row="/params"] .lab').click(); await param(p, 'mine', '1 mm'); await p.waitForTimeout(300);
	// as if the example had lost the entry that was changed
	const spoil = (whole: boolean) => p.evaluate(([k, w]) => {
		const code = sessionStorage.getItem(k as string)!, l = JSON.parse(atob(code.replace(/-/g, '+').replace(/_/g, '/')));
		l.base = 'aaaaaaaaaaaa'; l.edits.push({ op: 'remove', path: '/physics/@gone' });
		const now = btoa(JSON.stringify(l)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), t = 'amp-draft-text:kirsch-plate';
		sessionStorage.setItem(k as string, now); if (w) sessionStorage.setItem(t, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(t)!), code: now })); else sessionStorage.removeItem(t);
	}, [at, whole] as const);
	await spoil(true); await p.reload(); await ready(p); await p.waitForTimeout(500);
	say(!/mine/.test(await text(p)) && /kept in this browser/.test(await bar(p)) && (await left()) === 1, 'changes that do not fit after a reload: said, and kept', await bar(p)); await shot(p, 'left');
	await p.locator('[role=tree] [data-row="/params"] .lab').click(); await param(p, 'later', '2 mm'); await p.waitForTimeout(300); await p.reload(); await ready(p); await p.waitForTimeout(500);
	say(/later/.test(await text(p)) && /kept in this browser/.test(await bar(p)) && (await left()) === 1, 'an edit and a second reload: both the new and the old changes are there', await bar(p));
	await spoil(false); await p.reload(); await ready(p); await p.waitForTimeout(500); say((await left()) === 2 && /2 sets/.test(await bar(p)) && /Save them as a file/.test(await bar(p)), 'a second set beside the first', await bar(p));
	await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); await shot(p, 'left-390'); await p.setViewportSize({ width: 1440, height: 900 });
	await p.getByRole('button', { name: 'Throw them away' }).click(); say((await left()) === 2, 'one click does not throw them away'); await p.getByRole('button', { name: 'Throw them away for good' }).click(); await p.waitForTimeout(200); say((await left()) === 1, 'the second does');
	await p.getByRole('button', { name: 'Open them as your own model' }).click(); await p.waitForFunction(() => location.search.startsWith('?own=')); await ready(p);
	say(/mine/.test(await text(p)) && (await left()) === 0, 'opened as a model of the visitor: everything is in it');
	await ctx.close();
}

{ // ---- a bar between two fixed temperatures: names offered, bare numbers, one of them switched off
	const ctx = await context(), p = await page(ctx, link(`schema: amp-spec/0
id: bar
title: Bar
geometry:
  dim: 2
  features:
    - {id: wall, type: rect, settings: {center: [5 mm, 0 mm], size: [10 mm, 1 mm]}}
materials:
  - {id: m, select: ["dom:wall"], override: {k: 1 W/(m*K)}}
physics:
  - id: ht
    type: heat
    select: ["dom:wall"]
    bcs:
      - {id: warm, type: temperature, select: ["bnd:wall.left"], settings: {T: 400 K}}
      - {id: cold, type: temperature, select: ["bnd:wall.right"], settings: {T: 250 K}}
mesh: {size: {hmax: 0.5 mm}}
studies:
  - {id: s, type: stationary, physics: [ht]}
`));
	const row = (x: string) => p.locator(`[role=tree] [data-row="${x}"] .lab`), box = (x: string) => p.locator(`.settings [data-pointer="${x}"]`);
	await row('/geometry').click().catch(() => {}); await p.locator('[role=tree] [data-row="/geometry"] button.tw').click().catch(() => {});
	const mean = async () => { await p.getByRole('button', { name: 'Compute', exact: true }).click(); await p.waitForFunction(() => { const s = (window as any).__ampWorkbench.session; return s.status === 'solved' && !s.staleSolution; }, null, { timeout: 60000 }); return p.evaluate(() => { const f = (window as any).__ampWorkbench.session.solution.fields.find((x: any) => x.name === 'T').data as Float64Array; let a = Infinity, b = -Infinity; for (const v of f) { a = Math.min(a, v); b = Math.max(b, v); } return (a + b) / 2; }); };
	const said = async () => { await p.locator('.bottom [role=tab]', { hasText: /^Messages/ }).click(); return (await p.locator('.bottom .body').innerText()).replace(/\n+/g, ' | '); };
	say(Math.abs((await mean()) - 325) < 1e-6 && !/switched off/.test(await said()), 'both temperatures: 325 K in the middle, nothing to say');
	await p.evaluate(() => (window as any).__ampWorkbench.session.model.apply([{ op: 'add', path: '/physics/0/bcs/1/enabled', value: false }], 'off'));
	const t = await mean(), m = await said(); await shot(p, 'switched-off');
	say(Math.abs(t - 400) < 1e-6 && /switched off in this result: condition cold of ht/.test(m), 'one switched off: 400 K, and the messages name it', m);
	await p.evaluate(() => (window as any).__ampWorkbench.select('/physics/0/bcs/0')); await p.waitForTimeout(300);
	const sel = box('/physics/0/bcs/0/select').locator('input').first(); await sel.fill('wall'); await sel.press('Enter'); await p.waitForTimeout(500);
	const near = (await box('/physics/0/bcs/0/select').innerText()).replace(/\n+/g, ' '); await shot(p, 'names');
	say(/wall\.left/.test(near) && /wall\.top/.test(near), '"wall" in a selection: the names that fit are offered', near);
	await box('/physics/0/bcs/0/select').getByRole('button', { name: 'wall.left', exact: true }).click(); await p.waitForTimeout(300);
	say(/select: \["?bnd:wall\.left"?\]/.test(await text(p)), 'one click takes a name');
	await p.evaluate(() => (window as any).__ampWorkbench.select('/geometry/features/0')); await p.waitForTimeout(300);
	const size = box('/geometry/features/0/settings/size').locator('input'); await size.nth(0).fill('0'); await size.nth(0).press('Enter'); await p.waitForTimeout(300);
	say(!(await p.locator('.set .iss').innerText().catch(() => '')).match(/unit/i), 'a bare 0 in a length box', await p.evaluate(() => JSON.stringify((window as any).__ampWorkbench.session.model.data.geometry.features[0].settings.size)));
	await ctx.close();
}
console.log(asked.length ? `the browser asked before leaving ${asked.length} times` : 'the browser never had to ask before leaving');
if (!cdp) await browser.close();
console.log(bad ? `${bad} FAILED` : 'PASS');
process.exit(bad ? 1 : 0);
