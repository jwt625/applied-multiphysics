// SPDX-License-Identifier: GPL-3.0-or-later
// The start page in a browser at 1440 (mouse) and 390 px (touch): four clicks make a model that solves, the same with the
// keys alone; each step fits; Empty by mouse, touch and key; couplings, material search, reload, Back; the model that was
// open stays; a file that is no model; links to models open as before. Run by hand, not in CI.
//   node scripts/start-check.ts <origin> [--out <dir for pictures>]
// <origin>: a dev server, or a build made with VITE_AMP_HOOKS=1.
import { mkdirSync, readdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';

const args = process.argv.slice(2), i = args.indexOf('--out'), out = i < 0 ? '' : args.splice(i, 2)[1]!, origin = args[0]!;
if (out) mkdirSync(out, { recursive: true });
const root = `${process.env.HOME}/Library/Caches/ms-playwright`;
const shell = () => { const v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!; return `${root}/${v}/${readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome-headless'))!}/chrome-headless-shell`; };
const browser = await chromium.launch({ executablePath: process.env.AMP_CHROMIUM || shell(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
const say = (ok: boolean, what: string, more: unknown = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : `: ${typeof more === 'string' ? more : JSON.stringify(more)}`}`); };
type S = { session: { status: string; solvedSeq: number; model: { data: any; text: string; parsed: unknown }; solution: { fields: Array<{ data: ArrayLike<number> }> } | null; meshInfo: unknown; error?: string } };
const S = <T>(p: Page, f: (s: S['session']) => T) => p.evaluate((src) => new Function('s', `return (${src})(s)`)((window as unknown as { __ampWorkbench: S }).__ampWorkbench.session), f.toString()) as Promise<T>;

for (const [w, h] of [[1440, 900], [390, 844]] as const) {
	const touch = w < 500, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }), p = await ctx.newPage(), at = (t: string) => `${w} ${t}`;
	p.on('pageerror', (e) => say(false, at('page error'), String(e.stack).slice(0, 300)));
	p.on('dialog', (d) => void d.accept());
	const pane = p.locator('main.start'), query = () => new URL(p.url()).search, shot = async (n: string) => { if (out) await p.screenshot({ path: `${out}/start-${w}-${n}.png` }); };
	const press = (l: ReturnType<typeof p.locator>) => (touch ? l.tap() : l.click());
	const tile = (n: string) => pane.locator('.tile', { hasText: new RegExp(`^\\s*${n}\\s*$`) }), on = async (n: string) => (await tile(n).getAttribute('aria-pressed')) === 'true';
	const chosen = () => pane.locator('.tile.on, .row.on').allInnerTexts().then((l) => l.map((x) => x.split('\n')[0]!.trim()));
	const go = pane.locator('.foot .go'), step = (n: string) => press(pane.getByRole('tab', { name: new RegExp(n) }));
	const open = async (q = '') => { await p.goto(`${origin}/workbench${q}`); await pane.locator('.tile, .row').first().waitFor({ timeout: 60000 }); };
	const made = async () => { await p.waitForFunction(() => location.search.startsWith('?own=') && (window as any).__ampWorkbench?.session?.model?.parsed, null, { timeout: 60000 }); };
	const solve = async () => { await p.waitForFunction(() => !!(window as any).__ampWorkbench.session.meshInfo, null, { timeout: 60000 }); await press(p.getByRole('button', { name: /^Compute/ }).first()); await p.waitForFunction(() => { const s = (window as any).__ampWorkbench.session; return (s.solution && s.solvedSeq > 0 && !['meshing', 'solving'].includes(s.status)) || s.error; }, null, { timeout: 90000 }).catch(() => {}); return S(p, (s) => ({ status: s.status, error: s.error ?? '', finite: !!s.solution?.fields.some((f) => Array.from(f.data).some((x) => Number.isFinite(x) && x !== 0)) })); };

	// ---- Next, Next, Next, Create model
	await open();
	say(query() === '' && !(await p.getByRole('button', { name: /^(Compute|Undo|Build mesh)/ }).count()) && !(await p.locator('.gfx, [role=tree]').count()), at('/workbench opens the start page, without tools of the workbench'));
	for (let k = 1; k <= 4; k++) {
		await pane.locator('.tile, .row').first().waitFor(); if (k === 3) await pane.getByText('has all values').first().waitFor(); await shot(`step-${k}`);
		const o = await p.evaluate(() => { const m = document.querySelector('main.start')!, f = m.querySelector('.go')!.getBoundingClientRect(); return { down: m.scrollHeight - m.clientHeight, right: document.documentElement.scrollWidth - innerWidth, foot: Math.round(f.bottom) }; });
		say(o.right <= 0 && o.foot <= h && (touch || o.down <= 0), at(`step ${k} fits`), o);
		say((await chosen()).length === (k === 1 ? 2 : 1), at(`step ${k} has a choice made`), await chosen());
		await press(go);
	}
	await made(); await p.waitForTimeout(1500); await shot('created');
	say((await pane.count()) === 0 && (await S(p, (s) => s.solvedSeq)) === 0, at('Create model opens the workbench, not solved'), query());
	const a = await solve(); say(a.finite && !a.error, at('Compute there solves it'), a);
	await p.waitForTimeout(1000); await shot('solved');
	const one = new URL(p.url()).searchParams.get('own')!;

	// ---- New: the open model stays, and is offered
	await press(p.getByRole('button', { name: /^New model/ }).first()); await tile('Block').waitFor({ timeout: 60000 });
	say(query() === '' && (await pane.getByLabel('Your models').locator('option').count()) === 2, at('New opens the same page, the other model is in the list'));
	await pane.getByLabel('Your models').selectOption(one); await made();
	say(new URL(p.url()).searchParams.get('own') === one, at('a model of the list opens in the workbench'));

	// ---- Empty: mouse or touch, then the keys
	await open(); await press(tile('Empty')); say((await on('Empty')) && !(await on('Block')), at(`Empty is chosen by ${touch ? 'touch' : 'mouse'}`), await chosen()); await shot('empty');
	await press(tile('Block')); say(await on('Block'), at('and left again'));
	await tile('Empty').focus(); await p.keyboard.press(touch ? 'Enter' : 'Space'); say(await on('Empty'), at('Empty is chosen by a key'));
	for (let k = 0; k < 3; k++) await press(go);
	say((await chosen()).length === 1, at('the later steps work without a shape'), await chosen());
	await press(go); await made(); await p.waitForTimeout(1500); await shot('empty-created');
	if (touch) await press(p.getByRole('button', { name: 'Messages', exact: true }).or(p.getByRole('tab', { name: 'Messages', exact: true })).first());
	const said = await p.locator('body').innerText();
	say((await S(p, (s) => s.model.data.geometry.features.length)) === 0 && /missing\s+geometry: no shape yet/.test(said), at('the workbench opens and lists the shape as missing'));

	// ---- choices, the way back, a reload
	await open(); await step('Physics');
	say((await tile('Moisture').isDisabled()) && /no example/.test((await tile('Moisture').locator('xpath=..').getAttribute('data-tip')) ?? ''), at('a physics without an example is grey, with the reason'));
	await press(pane.getByLabel(/^Joule heating/)); await press(pane.getByLabel(/^Thermal expansion/)); await shot('coupled');
	await p.reload(); await tile('Heat').waitFor();
	say(await pane.getByLabel(/^Joule heating/).isChecked(), at('a reload keeps step and choices'), query());
	await step('Geometry'); await press(tile('Axisymmetric')); await p.goBack(); await tile('Heat').waitFor();
	say((await pane.getByLabel(/^Joule heating/).isChecked()) && /setup=physics/.test(query()), at('Back leads to the step before, choices that fit stay'));
	await step('Material'); await pane.getByText('has all values').first().waitFor();
	const find = pane.getByLabel('Search materials'); await find.fill('copp'); await p.waitForTimeout(200); await shot('search');
	const hits = await pane.locator('.row').allInnerTexts(); say(hits.length > 0 && hits.every((x) => /copper/i.test(x)), at('the search finds copper'), hits.map((x) => x.replace(/\n/g, ' | ')));
	await press(pane.locator('.row').first()); await find.fill('');
	say((await chosen()).join().match(/copper/i) !== null, at('the chosen material stays in sight without the search'), await chosen());
	await step('Study'); await press(go); await made();
	say((await S(p, (s) => `${s.model.data.materials.map((m: any) => m.ref)} ${s.model.data.couplings.length}`)).startsWith('materials/copper') , at('the model has what was chosen'), await S(p, (s) => `${s.model.data.title}; ${s.model.data.materials.map((m: any) => m.ref)}`));

	// ---- files and links
	await open();
	await pane.locator('input[type=file]').setInputFiles({ name: 'x.yaml', mimeType: 'application/yaml', buffer: Buffer.from('a: 1') }); await p.waitForTimeout(500);
	say((await pane.locator('[role=alert]').count()) === 1, at('a file that is no model is refused'), await pane.locator('[role=alert]').innerText().catch(() => ''));
	await p.goto(`${origin}/workbench?sim=heat-plate-fin`); await p.waitForFunction(() => (window as any).__ampWorkbench?.session?.model?.parsed, null, { timeout: 60000 });
	say((await pane.count()) === 0 && (await S(p, (s) => s.model.data.id)) === 'heat-plate-fin', at('a link to a model opens the model'));

	// ---- keys alone
	if (!touch) {
		await open(); let n = 0;
		const focus = () => p.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
		while ((await focus()) !== 'Next' && n++ < 40) await p.keyboard.press('Tab');
		for (let k = 0; k < 4; k++) { await p.keyboard.press('Enter'); await p.waitForTimeout(300); }
		await made(); say(true, at('the keys alone make a model'), `${n} times Tab, 4 times Enter`);
	}
	await ctx.close();
}
await browser.close();
console.log(bad ? `${bad} failed` : 'all passed');
process.exitCode = bad ? 1 : 0;
