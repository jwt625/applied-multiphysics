// SPDX-License-Identifier: GPL-3.0-or-later
// Incomplete models in the workbench: the number beside Compute opens the list, and one click on the line leads to the
// place that settles it, marked and in focus. Run by hand:
//   node scripts/open-items-check.ts <origin> [--width 1440] [--out <dir for pictures>]
// <origin>: a dev server, or a build made with VITE_AMP_HOOKS=1.
import { mkdirSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? '' : args.splice(i, 2)[1]!; };
const width = Number(opt('width') || 1440), out = opt('out'), origin = args[0]!;
if (out) mkdirSync(out, { recursive: true });
const root = `${process.env.HOME}/Library/Caches/ms-playwright`, v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!;
const d = readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome-headless'))!;
const browser = await chromium.launch({ executablePath: process.env.AMP_CHROMIUM || `${root}/${v}/${d}/chrome-headless-shell`, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/** what is taken out of a finished model, the line that then stands in the list, and where the focus or the mark must be */
const CASES: Array<{ name: string; sim: string; patch: unknown[]; line: RegExp; at: string; picks?: boolean }> = [
	{ name: 'a value of a condition', sim: 'hot-arm-actuator', patch: [{ op: 'remove', path: '/physics/0/bcs/0/settings/V' }], line: /pad_v of ec: V missing/, at: '[data-pointer="/physics/0/bcs/0/settings/V"]' },
	{ name: 'an empty selection', sim: 'hot-arm-actuator', patch: [{ op: 'replace', path: '/physics/1/bcs/0/select', value: [] }], line: /sink of ht: no face or point selected yet/, at: '[data-pointer="/physics/1/bcs/0/select"]', picks: true },
	{ name: 'a material value the physics needs', sim: 'hot-arm-actuator', patch: [{ op: 'remove', path: '/materials/0/override/k' }], line: /si: thermal conductivity missing \(k/, at: '[data-prop="k"]' },
	{ name: 'a body without a material', sim: 'hot-arm-actuator', patch: [{ op: 'remove', path: '/materials/0/select/5' }], line: /no material for anc_b/, at: '[data-pointer="/materials/0/select"]' },
	{ name: 'no mesh size', sim: 'kirsch-plate', patch: [{ op: 'remove', path: '/mesh/size/hmax' }], line: /mesh size: hmax missing/, at: '[data-pointer="/mesh/size/hmax"]' },
	{ name: 'one of two values', sim: 'si-grating-coupler-2d', patch: [{ op: 'replace', path: '/studies/0/settings', value: {} }], line: /s: give exactly one of values/, at: '[data-pointer="/studies/0/settings/values"]' },
	{ name: 'nothing holds the solid', sim: 'hot-arm-actuator', patch: [{ op: 'remove', path: '/physics/2/bcs/0' }], line: /nothing holds the solid/, at: '.adds' },
];
let bad = 0;
for (const c of CASES) {
	const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, ...(width < 600 ? { hasTouch: true } : {}) }), p = await ctx.newPage(), errors: string[] = [];
	p.on('pageerror', (e) => errors.push(String(e)));
	await p.goto(`${origin}/workbench?sim=${c.sim}`);
	await p.waitForFunction(() => { const w = (window as any).__ampWorkbench; return w?.session?.mesh && w.missing?.items; }, null, { timeout: 120000 });
	const calm = (await p.locator('.ot button').getAttribute('aria-label'))!;
	await p.evaluate((patch) => (window as any).__ampWorkbench.session.model.apply(patch, 'take something out'), c.patch as never);
	await p.waitForFunction(() => (window as any).__ampWorkbench.missing.stops.length > 0, null, { timeout: 20000 }).catch(() => {});
	await p.waitForTimeout(500);
	await p.locator('.ot button').click();
	const lines = await p.locator('.ol .r').allInnerTexts(), line = p.locator('.ol .r').filter({ hasText: c.line });
	if (out) await p.screenshot({ path: `${out}/open-${CASES.indexOf(c) + 1}-list-${width}.png` });
	let why = !/^Nothing is missing/.test(calm) ? `before: ${calm}` : !(await line.count()) ? `no such line in: ${lines.join(' | ')}` : '';
	if (!why) {
		await line.first().click();
		await p.waitForTimeout(900);
		const f = p.locator(`.settings ${c.at}`).first(), seen = (await f.isVisible()) && (await f.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
		const focus = await f.evaluate((el) => el.contains(document.activeElement)).catch(() => false), pick = await p.evaluate(() => !!(window as any).__ampWorkbench.picking.at);
		if (!seen) why = 'the field is not in view'; else if (!focus) why = 'the field has not the focus'; else if (c.picks && width >= 600 && !pick) why = 'picking did not start';
		if (out) await p.screenshot({ path: `${out}/open-${CASES.indexOf(c) + 1}-led-${width}.png` });
	}
	if (errors.length) why ||= errors[0]!;
	console.log(`${why ? 'FAIL' : 'ok  '} ${c.name}${why ? `: ${why}` : ''}`);
	if (why) bad++;
	await ctx.close();
}
await browser.close();
console.log(bad ? `${bad} of ${CASES.length} failed` : `PASS: ${CASES.length} incomplete models at ${width} px, one click each`);
process.exit(bad ? 1 : 0);
