// SPDX-License-Identifier: GPL-3.0-or-later
// The workbench as the builder sees it: clicks and typed values on visible controls, counted one by one; gaps with a
// picture; and looks at the model that never change it. Used by build.ts.
import { readdirSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from 'playwright-core';

export type O = Record<string, any>;
/** `detour`: how the script went on all the same; without it the part is missing in the rebuilt model */
export interface Gap { at: string; kind: 'no control' | 'no entry' | 'refused' | 'other value' | 'typed as code' | 'not clickable' | 'grey' | 'error'; want?: string; tried: string; said: string; detour?: string; picture?: string }
export class TimeUp extends Error {}

function shell(): string {
	const root = `${process.env.HOME}/Library/Caches/ms-playwright`, v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!;
	return `${root}/${v}/${readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome-headless'))!}/chrome-headless-shell`;
}
export const launch = (): Promise<Browser> => chromium.launch({ executablePath: process.env.AMP_CHROMIUM || shell(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disk-cache-size=1'] });
export const short = (v: unknown, n = 160): string => { const s = typeof v === 'string' ? v : (JSON.stringify(v) ?? ''); return s.length > n ? `${s.slice(0, n)}...` : s; };

export class Bench {
	steps = { click: 0, typed: 0, code: 0 };
	/** GB of memory that the browser reports to the page */
	static memory = 2;
	/** GB of the setting "Memory for solving"; '' = as the page has it */
	static limit = '';
	/** selections as the names of the file, typed: the detour where the page confuses several names of one part */
	static names = false;
	trail: string[] = [];
	gaps: Gap[] = [];
	notes: string[] = [];
	errors: string[] = [];
	/** how the parts of selections were given */
	by: Record<string, number> = {};
	/** selections that are still clicked part by part in the picture; the others take the lists of the field */
	clicked = 2;
	private shots = 0;
	readonly ctx: BrowserContext; readonly p: Page; readonly origin: string; readonly dir: string; readonly id: string; until: number;
	private constructor(ctx: BrowserContext, p: Page, origin: string, dir: string, id: string, until: number) {
		this.ctx = ctx; this.p = p; this.origin = origin; this.dir = dir; this.id = id; this.until = until;
		p.on('pageerror', (e) => this.errors.push(String(e.stack).slice(0, 400)));
	}
	/** a page of its own, without anything kept from another model; `dir`: folder of this run */
	static async open(browser: Browser, origin: string, dir: string, id: string, seconds: number): Promise<Bench> {
		const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
		// the page sizes its solver pool by what the computer reports: two workers at 4 GB, one at 2
		await ctx.addInitScript((gb) => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => gb }); }, Bench.memory);
		if (Bench.limit) await ctx.addInitScript((gb) => { localStorage.setItem('amp.memory-limit', gb); }, Bench.limit);
		const b = new Bench(ctx, await ctx.newPage(), origin, dir, id, Date.now() + seconds * 1000);
		b.p.setDefaultTimeout(8000);
		return b;
	}
	/** between two entries: stop in time, the next run goes on here */
	check(): void { if (Date.now() > this.until) throw new TimeUp('time is up'); }

	async shot(name: string): Promise<string> {
		if (this.shots >= 6) return ''; // enough to see what is wrong with one model
		const f = `${this.id}-${String(Date.now() % 1e8)}-${++this.shots}-${name.replace(/[^\w-]+/g, '_').slice(0, 60)}.png`;
		await this.p.screenshot({ path: `${this.dir}/pics/${f}` }).catch(() => {});
		return f;
	}
	async gap(g: Omit<Gap, 'picture' | 'want'> & { want?: unknown }): Promise<void> {
		const { want, ...rest } = g;
		if (this.gaps.some((x) => x.at === g.at && x.kind === g.kind)) return;
		this.gaps.push({ ...rest, ...(want === undefined ? {} : { want: short(want) }), picture: await this.shot(`gap-${g.at}`) });
		console.log(`GAP ${g.at}: ${g.kind}; wanted ${short(want, 90)}; ${g.tried}; page says: ${short(g.said, 200)}${g.detour ? `; went on with ${g.detour}` : ''}`);
	}

	// ---------- steps
	idle = () => this.p.waitForFunction(() => !(window as any).__ampWorkbench?.session?.model.waiting, null, { timeout: 20000 });
	async act(kind: 'click' | 'typed' | 'code', what: string, f: () => Promise<unknown>): Promise<void> {
		this.steps[kind]++;
		this.trail.push(what);
		await f();
		await this.idle();
	}
	click(l: Locator, what: string): Promise<void> { return this.act('click', what, () => l.click()); }
	type(l: Locator, v: string, what: string, code = false): Promise<void> { return this.act(code ? 'code' : 'typed', `${what} = ${short(v, 40)}`, async () => { await l.click(); await l.fill(v); await l.press('Enter'); }); }
	choose(l: Locator, v: string, what: string): Promise<void> { return this.act('click', `${what} -> ${v}`, () => l.selectOption({ value: v })); }

	// ---------- looks: read only
	look<T>(f: (w: any, a: any) => T, a?: unknown): Promise<T> { return this.p.evaluate(`(${f.toString()})(window.__ampWorkbench, ${JSON.stringify(a ?? null)})`) as Promise<T>; }
	data(): Promise<O> { return this.look((w) => JSON.parse(JSON.stringify(w.session.model.data))); }
	async get(ptr: string): Promise<any> { let d: any = await this.data(); for (const k of ptr.split('/').slice(1)) d = d?.[k.replaceAll('~1', '/').replaceAll('~0', '~')]; return d; }
	/** what the page says about a place of the model: its messages, and what stands in red at the field */
	async said(ptr: string): Promise<string> {
		const issues = await this.look((w, p) => w.session.model.parsed.issues.filter((i: any) => i.pointer === p || i.pointer.startsWith(`${p}/`)).map((i: any) => i.message), ptr);
		const near = await this.p.locator(`.set [data-pointer="${ptr}"] .near, .set [data-pointer="${ptr}"] [role=alert], .pick .u.warn`).allInnerTexts().catch(() => []);
		return [...new Set([...(issues as string[]), ...near.map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean)])].join('; ');
	}
	picking(): Promise<boolean> { return this.look((w) => !!w?.picking?.at); }
	/** the picture is that of the model as it is now */
	async drawn(): Promise<boolean> {
		await this.idle();
		await this.p.waitForTimeout(250);
		// a shape that lacks a value is not drawn at all: no use in waiting
		return this.p.waitForFunction((t0) => { const w = (window as any).__ampWorkbench, s = w?.session; if (!s || s.status === 'meshing' || s.model.waiting) return null; return s.mesh ? 'yes' : Date.now() - t0 > 6000 ? 'no' : null; }, Date.now(), { timeout: 60000 }).then(async (h) => (await h.jsonValue()) === 'yes', () => false);
	}

	// ---------- the tree
	row(ptr: string): Locator { return this.p.locator(`[role=tree].tree [data-row="${ptr || '/'}"]`); }
	async show(ptr: string): Promise<Locator> {
		const parts = ptr.split('/').slice(1);
		for (let i = 1; i < parts.length; i++) {
			const r = this.row(`/${parts.slice(0, i).join('/')}`);
			if ((await r.count()) && (await r.getAttribute('aria-expanded')) === 'false') await this.click(r.locator('button.tw'), `unfold ${parts[i - 1]}`);
		}
		return this.row(ptr);
	}
	/** the entry whose settings show */
	at(): Promise<string> { return this.p.evaluate(() => { const h = document.querySelector('.set .hdr'); return h?.getAttribute('data-at') ?? h?.querySelector('.ptr')?.textContent?.trim() ?? ''; }); }
	async node(ptr: string): Promise<void> {
		if ((await this.at()) === (ptr || '/')) return;
		const r = await this.show(ptr);
		await this.click(r.locator('.lab'), `node ${ptr}`);
		await this.p.waitForFunction((x) => { const h = document.querySelector('.set .hdr'); return (h?.getAttribute('data-at') ?? h?.querySelector('.ptr')?.textContent?.trim()) === x; }, ptr || '/', { timeout: 5000 }).catch(() => {});
	}
	/** an entry of the open menu, by what it says; '' = done, else why not */
	async pick(says: (label: string) => boolean): Promise<string> {
		const items = this.p.locator('[role=menuitem]');
		await items.first().waitFor({ timeout: 4000 }).catch(() => {});
		const all = (await items.allInnerTexts()).map((x) => x.split('\n')[0]!.trim()), raw = await items.evaluateAll((els) => els.map((el) => el.getAttribute('data-raw') ?? '')), i = all.findIndex((x, k) => says(x) || (!!raw[k] && says(raw[k]!)));
		if (i < 0) { await this.p.keyboard.press('Escape'); return `the menu has: ${all.join(', ')}`; }
		const no = await items.nth(i).evaluate((el) => (el.getAttribute('aria-disabled') === 'true' || (el as HTMLButtonElement).disabled ? ((el as HTMLElement).innerText.replace(/\s+/g, ' ') + ' ' + (el.getAttribute('data-tip') ?? '')) : ''));
		if (no) { await this.p.keyboard.press('Escape'); return `grey: ${no}`; }
		await this.click(items.nth(i), `menu ${all[i]}`);
		await this.p.waitForTimeout(120);
		await this.idle();
		return '';
	}
	async add(parent: string, says: (label: string) => boolean): Promise<string> {
		const r = await this.show(parent), plus = r.locator('button.add');
		if (!(await plus.count())) return 'the row has no "+"';
		await this.click(plus, `+ of ${parent}`);
		return this.pick(says);
	}
	async menu(ptr: string, name: RegExp): Promise<string> {
		const r = await this.show(ptr);
		await this.act('click', `menu of ${ptr}`, () => r.locator('.lab').click({ button: 'right' }));
		return this.pick((l) => name.test(l));
	}
}
