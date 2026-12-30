// SPDX-License-Identifier: GPL-3.0-or-later
// A picture of the landing page as its link opens it in the workbench (DevLog-095): scripts/banner-media.ts writes the
// pictures with it, scripts/landing-links.ts compares them with what a visitor sees. Both go the way of a visitor: open the
// link, press Compute once. Everything is read from the page, so any build will do.
import type { Browser, Page } from 'playwright-core';
import { pictureView, type BannerMedia, type BannerModel } from '../src/lib/landing/banner-models.ts';

export const SHELL = `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
export const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
export interface Size { css: readonly [number, number]; dpr: number }
/** a front picture, a picture of a section: px of the page, px of the file per px */
export const FRONT = { css: [800, 600], dpr: 1.4 } as const satisfies Size, HERO = { css: [780, 520], dpr: 1.2 } as const satisfies Size;

export const BG = '#0d0d0d';
// the drawing alone
// (the view paints a clear colour a little darker than it is given: with #0f0f0f the file has the grey of the page)
const PAGE = ':root { --bg: #0f0f0f; }';
export const CSS = `.gfx { position: fixed !important; inset: 0 !important; z-index: 2147483000 !important; }
.gfx .stage { inset: 0 !important; background: ${BG} !important; }
/* without height, because the view frames a model below its toolbar */
.gfx > :not(.stage) { visibility: hidden !important; height: 0 !important; min-height: 0 !important; padding: 0 !important; border: 0 !important; overflow: hidden !important; }
.gfx .stage svg, .gfx .stage .triad { display: none !important; }`;

export const linkOf = (m: Pick<BannerModel, 'id'>, x: BannerMedia): string => `/workbench?sim=${m.id}#v=${pictureView(x)}`;

/** the link in a page of its own; its mesh is there. `bare`: the drawing alone, from the start */
export async function openLink(browser: Browser, base: string, link: string, size: Size, o: { bare?: boolean; error?: (text: string) => void } = {}): Promise<Page> {
	const p = await browser.newPage({ viewport: { width: size.css[0], height: size.css[1] }, deviceScaleFactor: size.dpr, serviceWorkers: 'block' });
	p.on('pageerror', (e) => o.error?.(e.message.slice(0, 200)));
	await p.addInitScript((css) => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }), o.bare ? `${PAGE}\n${CSS}` : PAGE);
	await p.goto(base.replace(/\/$/, '') + link);
	await p.waitForFunction(() => /\d+ nodes/.test(document.querySelector('.gfx .foot')?.textContent ?? ''), null, { timeout: 60000 });
	return p;
}

/** one press on Compute, until the picture stands or moves; the text about the run */
export async function compute(p: Page, x: Pick<BannerMedia, 'anim'>): Promise<string> {
	await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((e) => /^\s*Compute/.test(e.textContent ?? '') && !e.disabled); if (!b) throw new Error('no Compute button'); b.click(); });
	const end = await p.waitForFunction(() => { const t = document.body.textContent ?? '', bad = document.querySelector('.gfx .unav')?.textContent; return /solved in ([\d.]+ m?s)/i.exec(t)?.[0] ?? /(\d+) of \1 points solved/i.exec(t)?.[0] ?? (/not computed|failed|error/i.test(bad ?? '') ? `not solved: ${bad}` : null); }, null, { timeout: 300000, polling: 200 });
	const text = String(await end.jsonValue());
	if (/^not solved/.test(text)) throw new Error(text.slice(0, 300));
	if (x.anim) await p.waitForFunction(() => !!document.querySelector('.gfx .anim'), null, { timeout: 60000 }).catch(() => { throw new Error('nothing moves after the solve'); });
	await p.waitForFunction(() => !!document.querySelector('.gfx .cb'), null, { timeout: 60000 });
	await drawn(p);
	return text;
}
/** the view shows what was asked for. A picture that moves is first drawn as the still it starts from, with the range of that still, until the data of the movement is there */
export const drawn = async (p: Page): Promise<void> => { await p.waitForFunction(() => document.querySelector<HTMLElement>('.gfx')?.dataset.drawn !== 'false', null, { timeout: 60000 }); };

export interface Seen { study: string; plot: string; field: string; step: string; /** colour bar, words of its tooltip */ bar: string; /** what runs */ anim: string }
/** what the workbench says about its picture */
export const seen = (p: Page): Promise<Seen> => p.evaluate(() => {
	const at = (n: string) => { const e = [...document.querySelectorAll<HTMLSelectElement>('.gfx select')].find((x) => x.ariaLabel === n); return e?.selectedOptions[0]?.textContent?.trim() ?? ''; };
	return { study: document.querySelector<HTMLSelectElement>('select.study')?.selectedOptions[0]?.textContent?.trim() ?? '', plot: at('Plot'), field: at('Field') || (document.querySelector('.gfx button.lead')?.textContent?.trim() ?? ''), step: document.querySelector<HTMLSelectElement>('.gfx select[data-list=step]')?.selectedOptions[0]?.textContent?.trim() ?? '', bar: document.querySelector<HTMLElement>('.gfx .cb')?.dataset.tip ?? '', anim: at('What runs') || (document.querySelector('.gfx .anim .k')?.textContent ?? '') };
});

/** colour bar: ends, unit ('' for a mode, whose size is arbitrary) and colours */
export async function barOf(p: Page): Promise<{ min: number; max: number; unit: string; stops: string }> {
	// between two points of a sequence that runs there is no bar for a moment
	const h = await p.waitForFunction(() => { const t = document.querySelector<HTMLElement>('.gfx .cb')?.dataset.tip ?? ''; return /range \S+ to \S+/.test(t) ? { t, stops: document.querySelector<HTMLElement>('.gfx .cb .bar.h')?.style.background ?? '' } : null; }, null, { timeout: 60000 }).catch(() => { throw new Error('no colour scale'); });
	const cb = (await h.jsonValue())!, r = /range (\S+) to (\S+)(?: ([^\s,;]+))?\n/.exec(`${cb.t}\n`)!;
	const max = Number(r[2]), min = Number(r[1]);
	return { min: Math.abs(min) < 1e-9 * Math.abs(max) ? 0 : min, max, unit: r[3] ?? '', stops: cb.stops.replace(/^linear-gradient\(to right,\s*|\)$/g, '') };
}

const slide = (p: Page, v: number) => p.evaluate((v) => { const r = document.querySelector<HTMLInputElement>('.gfx .anim input[type=range]')!; r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); }, v);
/** the instant of a period or of a swing, whole degrees; it stands there */
export const phaseTo = (p: Page, deg: number) => slide(p, ((deg % 360) + 360) % 360);
/** a solved point of a sequence; its name. It is there when the first pass over all points is over and the field of the point is drawn */
export async function pointTo(p: Page, i: number): Promise<string> {
	await p.waitForFunction(() => !/range \d+\/\d+/.test(document.querySelector('.gfx .anim')?.textContent ?? ''), null, { timeout: 60000 });
	await slide(p, i);
	await p.waitForFunction((k) => document.querySelector('.gfx .anim .v')?.textContent?.includes(`(${k}/`), i + 1, { timeout: 60000 });
	await p.waitForTimeout(400);
	await drawn(p);
	await p.waitForFunction(() => !!document.querySelector('.gfx .cb'), null, { timeout: 60000 });
	return p.evaluate(() => (document.querySelector('.gfx .anim .v')?.textContent ?? '').replace(/\s*\(\d+\/\d+\)\s*$/, ''));
}
export const points = (p: Page): Promise<number> => p.evaluate(() => Number(document.querySelector<HTMLInputElement>('.gfx .anim input[type=range]')!.max) + 1);

const frames3 = (p: Page) => p.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r())))));
/** a picture that has stopped changing, and that is not the last one when `other` is given */
export async function shoot(p: Page, other: Buffer | null = null): Promise<Buffer> {
	let a = await p.screenshot();
	for (let i = 0; i < 60; i++) { await frames3(p); const b = await p.screenshot(); if (a.equals(b) && (!other || !b.equals(other))) return b; a = b; }
	return a;
}
/** the still of a picture: the start of its period, or its first point */
export async function still(p: Page, x: BannerMedia): Promise<Buffer> {
	if (x.anim?.includes(':')) await pointTo(p, 0); else if (x.anim) await phaseTo(p, x.start ?? 0);
	await drawn(p);
	return shoot(p);
}

/** pictures of a loop that show one point of a sequence */
export const HOLD = 3;
/** a sixth of the period after the still, or the second point: a mode is then at half its size, a wave has moved on. The first function gives its place in a loop of n pictures */
export const laterFrame = (x: BannerMedia, n: number): number => (x.anim?.includes(':') ? HOLD : n / 6);
export async function later(p: Page, x: BannerMedia): Promise<Buffer> {
	if (x.anim?.includes(':')) await pointTo(p, 1); else await phaseTo(p, 60 + (x.start ?? 0));
	await drawn(p);
	return shoot(p);
}

/** mean difference of two pictures per colour channel, of 255, over the pixels that are drawn in one of them (so a small body
 *  counts as much as a large one); in the tool page `q`. A picture of another size differs */
export const differ = (q: Page, a: string, b: string): Promise<number> => q.evaluate(async ([a, b]) => {
	const px = async (u: string) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!; g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
	const A = await px(a!), B = await px(b!);
	if (A.width !== B.width || A.height !== B.height) return 255;
	const drawn = (d: Uint8ClampedArray, i: number) => Math.max(d[i]!, d[i + 1]!, d[i + 2]!) > 30;
	let s = 0, n = 0;
	for (let i = 0; i < A.data.length; i += 4) if (drawn(A.data, i) || drawn(B.data, i)) { n += 3; for (let k = i; k < i + 3; k++) s += Math.abs(A.data[k]! - B.data[k]!); }
	return n ? s / n : 0;
}, [a, b] as const);
export const uri = (b: Buffer, type: string): string => `data:image/${type};base64,${b.toString('base64')}`;
