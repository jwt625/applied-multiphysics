// SPDX-License-Identifier: GPL-3.0-or-later
// Picking in the workbench under edits from elsewhere: Undo while a field is filled, a click still under way when picking
// ends or goes to another entry, the keys for hide and show only, and a repeated name. Run by hand:
//   node scripts/pick-faults-check.ts <origin> [--width 1440] [--out <dir for pictures>]
// <origin>: a dev server, or a build made with VITE_AMP_HOOKS=1.
import { mkdirSync, readdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';

const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? '' : args.splice(i, 2)[1]!; };
const width = Number(opt('width') || 1440), out = opt('out'), origin = args[0]!, phone = width < 600;
if (out) mkdirSync(out, { recursive: true });
const root = `${process.env.HOME}/Library/Caches/ms-playwright`, v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!;
const d = readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome-headless'))!;
const browser = await chromium.launch({ executablePath: process.env.AMP_CHROMIUM || `${root}/${v}/${d}/chrome-headless-shell`, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
const say = (ok: boolean, what: string, more: unknown = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: ${JSON.stringify(more)}`}`); if (!ok) bad++; };
const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, ...(phone ? { hasTouch: true } : {}) });
const bcs = (p: Page) => p.evaluate(() => Object.fromEntries((window as any).__ampWorkbench.session.model.data.physics[0].bcs.map((b: any) => [b.id, b.select.join()]))) as Promise<Record<string, string>>;
async function open(): Promise<Page> {
	const p = await ctx.newPage();
	p.on('pageerror', (e) => say(false, 'no error on the page', String(e)));
	await p.goto(`${origin}/workbench?sim=hot-arm-actuator`);
	await p.waitForFunction(() => { const w = (window as any).__ampWorkbench; return w?.session?.mesh && w.missing?.items; }, null, { timeout: 120000 });
	return p;
}
const go = async (p: Page, at: string) => {
	await p.evaluate((x) => (window as any).__ampWorkbench.select(x), at); await p.waitForTimeout(200);
	if (phone) await p.locator('.mob button').filter({ hasText: 'Settings' }).click();
	await p.locator(`.settings [data-pointer="${at}/select"]`).getByRole('button', { name: /^Pick in the picture/ }).click();
	await p.waitForFunction(() => { const k = (window as any).__ampWorkbench.picking; return k.at && k.view?.ents; }); await p.waitForTimeout(400);
};
const label = (p: Page) => p.evaluate(() => (window as any).__ampWorkbench.picking.at?.label ?? null);
/** a place in the picture where a click meets a face */
const face = async (p: Page): Promise<[number, number]> => {
	const c = (await p.locator('.gfx canvas').first().boundingBox())!;
	for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
		const x = c.x + (c.width * i) / 12, y = c.y + (c.height * j) / 12;
		await p.mouse.move(x, y); await p.waitForTimeout(40);
		if (await p.evaluate(() => !!(window as any).__ampWorkbench.picking.view.hover)) return [x, y];
	}
	throw new Error('no face under the pointer');
};

{ // Undo while a field is filled
	const p = await open(), i = (await p.evaluate(() => (window as any).__ampWorkbench.session.model.data.physics[0].bcs.findIndex((b: any) => b.id === 'pad_g'))) as number, was = await bcs(p);
	await p.evaluate(async (i) => { const w = (window as any).__ampWorkbench, L = structuredClone(w.session.model.data.physics[0].bcs); [L[i - 1], L[i]] = [L[i], L[i - 1]]; await w.session.model.apply([{ op: 'replace', path: '/physics/0/bcs', value: L }], 'move up'); }, i);
	await go(p, `/physics/0/bcs/${i - 1}`);
	const at = await face(p);
	await p.keyboard.press('Control+z'); await p.waitForTimeout(500);
	say((await label(p)) === 'pad_g', 'after Undo the bar still names the entry', await label(p));
	await p.mouse.click(...at); await p.waitForTimeout(500);
	const now = await bcs(p);
	say(now.pad_v === was.pad_v && now.pad_g !== was.pad_g, 'and the click goes into it, not into the one that took its place', { was, now });
	if (out) await p.screenshot({ path: `${out}/undo-${width}.png` });
	await p.close();
}
{ // clicks under way
	const p = await open();
	await go(p, '/physics/0/bcs/0');
	const at = await face(p), was = await bcs(p);
	// the answer of the worker to a click comes after Esc, then after the start of another entry
	await p.evaluate(() => { const post = (window as any).__ampWorkbench.session.post, call = post.call.bind(post); post.call = async (m: any, ...r: any[]) => { const x = await call(m, ...r); if (m.type === 'pick') await new Promise((f) => setTimeout(f, 400)); return x; }; });
	await p.waitForTimeout(900);
	await p.mouse.click(...at); await p.waitForTimeout(60); await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
	say(JSON.stringify(await bcs(p)) === JSON.stringify(was) && (await p.evaluate(() => (window as any).__ampWorkbench.picking.view.selected.length)) === 0, 'a click under way at Esc goes nowhere', await bcs(p));
	await go(p, '/physics/0/bcs/0'); await p.waitForTimeout(900);
	await p.mouse.click(...at); await p.waitForTimeout(60);
	await p.evaluate(() => { (window as any).__ampWorkbench.select('/physics/0/bcs/1'); (window as any).__ampWorkbench.picking.start({ pointer: '/physics/0/bcs/1/select', kinds: ['bnd'], label: 'next' }); });
	await p.waitForTimeout(1500);
	say(JSON.stringify(await bcs(p)) === JSON.stringify(was), 'a click under way goes into no other entry', await bcs(p));
	await p.close();
}
{ // the keys for hide and show only, and a repeated name
	const p = await open(), views = () => p.evaluate(() => JSON.stringify((window as any).__ampWorkbench.session.model.data.views ?? null));
	await go(p, '/physics/0/bcs/0');
	await p.keyboard.press('Escape'); await p.waitForTimeout(200);
	await p.evaluate(() => { (window as any).__ampWorkbench.picking.view.selected = ['dom:hot']; });
	await go(p, '/physics/0/bcs/0');
	const before = await views();
	await p.keyboard.press('h'); await p.waitForTimeout(300); await p.keyboard.press('o'); await p.waitForTimeout(400);
	say((await views()) === before, 'H and O do nothing to a body selected earlier', await views());
	await p.evaluate(() => (window as any).__ampWorkbench.session.model.apply([{ op: 'replace', path: '/physics/0/bcs/0/select', value: ['bnd:anc_t.zmin', 'bnd:anc_t.zmin'] }], 'twice'));
	await p.evaluate(() => (window as any).__ampWorkbench.select('/physics/0/bcs/0')); await p.waitForTimeout(400);
	const tags = await p.locator('.settings [data-pointer="/physics/0/bcs/0/select"] .part').count();
	await p.evaluate(() => (window as any).__ampWorkbench.select('/materials/0')); await p.waitForTimeout(400);
	say(tags === 1 && (await p.locator('.settings [data-pointer="/materials/0/select"] .part').count()) > 0, 'a repeated name shows once, and the next entry has its form', tags);
	await p.close();
}
await browser.close();
console.log(bad ? `${bad} failed` : `PASS at ${width} px`);
process.exit(bad ? 1 : 0);
