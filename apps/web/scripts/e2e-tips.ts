// SPDX-License-Identifier: GPL-3.0-or-later
// Checks of the texts behind the "i" icons and of the tips on plain text (src/lib/ui/popover.ts): real touch events on a
// phone profile, the mouse and the keyboard on a wide window. Every state is read again after a wait longer than any
// delay of the components, because the fault these checks were written for closed a text 200 ms after the tap.
// Usage: node scripts/e2e-tips.ts <origin of a running dev server> [chromium|webkit] [folder for screenshots]
// Browser: AMP_CHROME or AMP_WEBKIT (path of the program), else playwright-core's own default. The finger scrolls are
// checked in Chromium only. Exit code: 0 no fault, 1 at least one.
import { mkdirSync } from 'node:fs';
import { chromium, webkit, type Browser, type BrowserContext, type Page } from 'playwright-core';

/** longer than the 200 ms and 250 ms delays of InfoPop.svelte and Tip.svelte */
const WAIT = 700;
const MATERIAL = '/materials/silicon', MEASURED = 'si-strip-ng-dispersion', LINE_PLOT = 'dispersion-reactor';

async function tipFaults(b: Browser, origin: string, touchScroll: boolean, shots?: string): Promise<string[]> {
	const fails: string[] = [];
	const need = (ok: boolean, text: string) => { if (!ok) fails.push(text); };
	const wait = (p: Page) => p.waitForTimeout(WAIT);
	const pops = (p: Page) => p.locator('.pop[role=dialog]').count();
	const tip = async (p: Page) => ((await p.locator('#amp-tip').count()) ? p.locator('#amp-tip').textContent() : null);
	const whole = (p: Page, sel: string) => p.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && e.scrollWidth <= e.clientWidth; });
	const shot = async (p: Page, name: string) => { if (shots) await p.screenshot({ path: `${shots}/${name}.png` }); };
	const on = async (what: string, ctx: BrowserContext, path: string, f: (p: Page) => Promise<void>) => {
		const p = await ctx.newPage();
		p.setDefaultTimeout(15000);
		p.on('pageerror', (e) => fails.push(`${what}: uncaught: ${e.message.slice(0, 200)}`));
		try {
			await p.goto(origin + path, { waitUntil: 'load', timeout: 60000 });
			await f(p);
		} catch (e) { fails.push(`${what}: ${(e as Error).message.split('\n').slice(0, 3).join(' ')}`); await shot(p, `error-${what.replace(/\W+/g, '-')}`); }
		await p.close();
	};
	const material = (p: Page) => p.locator('.opts .st[data-tip]').first().waitFor({ timeout: 60000 });
	const measured = async (p: Page) => {
		const icon = p.locator('.box .hd button.i').first(), tab = p.locator('button').filter({ hasText: /^\s*Measured/ }).locator('visible=true').first();
		await tab.waitFor({ timeout: 60000 });
		if (!(await icon.isVisible())) await tab.click();
		await icon.waitFor();
		return icon;
	};
	/** a finger that moves by dy, in steps, from (x, y); Chromium only */
	const swipe = async (p: Page, x: number, y: number, dy: number) => {
		const cdp = await p.context().newCDPSession(p);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
		for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + (dy * i) / 10 }] }); await p.waitForTimeout(16); }
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await wait(p);
	};

	// ---- finger
	const phone = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
	await on('finger, material', phone, MATERIAL, async (p) => {
		await material(p);
		const i = p.locator('button.i'), about = i.first(), models = i.nth(1), pop = p.locator('.pop[role=dialog]');
		await about.tap();
		await wait(p);
		need((await pops(p)) === 1, 'finger: the text behind "i" does not stay after the tap');
		if (!(await pops(p))) return;
		need(await whole(p, '.pop[role=dialog]'), 'finger: the text behind "i" is cut off at 390');
		await shot(p, 'material-390');
		await about.tap();
		await wait(p);
		need(!(await pops(p)), 'finger: a second tap on "i" does not close');
		// without a pointer: the first text may cover the second icon
		await about.focus();
		await p.keyboard.press('Enter');
		await models.dispatchEvent('click');
		await wait(p);
		need((await pops(p)) === 1 && (await pop.getAttribute('aria-label')) === (await models.getAttribute('aria-label')), 'finger: opening another text does not close the first');
		if (touchScroll) {
			await pop.evaluate((e) => { const x = document.createElement('div'); x.style.height = '2000px'; e.append(x); });
			await wait(p);
			need(await whole(p, '.pop[role=dialog]'), 'finger: a long text runs off the screen');
			const r = (await pop.boundingBox())!;
			await swipe(p, r.x + 40, r.y + 200, -100);
			need((await pops(p)) === 1 && (await pop.evaluate((e) => e.scrollTop)) > 0, 'finger: scrolling inside the text closes it or does not scroll');
			await pop.evaluate((e) => e.lastElementChild!.remove());
			await swipe(p, 200, 780, -200);
			need((await pops(p)) === 1, 'finger: scrolling the page closes the text');
		}
		await p.touchscreen.tap(200, 820);
		await wait(p);
		need(!(await pops(p)), 'finger: a tap elsewhere does not close');
	});
	await on('finger, plain text', phone, MATERIAL, async (p) => {
		await material(p);
		const st = p.locator('.opts .st[data-tip]'), last = st.last();
		const want = await last.getAttribute('data-tip');
		await last.tap();
		await wait(p);
		need((await tip(p)) === want, 'finger: a tap on a text with a tip does not keep the tip open');
		if (!(await tip(p))) return;
		need(await whole(p, '#amp-tip'), 'finger: the tip is cut off at 390');
		await shot(p, 'tip-390');
		await st.first().tap();
		await wait(p);
		need((await tip(p)) === (await st.first().getAttribute('data-tip')), 'finger: a tap on another text does not show its tip');
		await st.first().tap();
		await wait(p);
		need((await tip(p)) === null, 'finger: a second tap does not close the tip');
		await last.tap();
		await p.locator('button.i').first().tap();
		await wait(p);
		need((await tip(p)) === null && (await pops(p)) === 1, 'finger: "i" does not take the place of an open tip');
	});
	await on('finger, list of materials', phone, '/materials', async (p) => {
		// a row opens its material; the tip of the cell under the finger must not come along to the next page
		// the rows are in the page before its scripts run
		await p.waitForLoadState('networkidle', { timeout: 60000 });
		await p.locator('td.props[data-tip]').first().tap();
		await p.waitForURL(/\/materials\/./, { timeout: 60000 });
		await wait(p);
		need((await tip(p)) === null, 'finger: a tap on a row that opens a page leaves a tip behind');
	});
	await on('finger, workbench', phone, `/workbench?sim=${MEASURED}`, async (p) => {
		await (await measured(p)).tap();
		await wait(p);
		need((await pops(p)) === 1, 'finger: the text of the measured values does not stay');
		if (!(await pops(p))) return;
		need(await whole(p, '.pop[role=dialog]'), 'finger: the text of the measured values is cut off at 390');
		await shot(p, 'measured-390');
		// the page is drawn anew under the open text: a click by script on a row changes the model, no finger is involved
		await p.locator('.box tbody tr[tabindex]').nth(1).evaluate((e) => (e as HTMLElement).click());
		await wait(p);
		need((await pops(p)) === 1, 'finger: a change of the page closes the text');
		await p.setViewportSize({ width: 390, height: 700 });
		await wait(p);
		need((await pops(p)) === 1 && (await whole(p, '.pop[role=dialog]')), 'finger: the text closes or is cut off when the page changes its height');
		await p.locator('.pop[role=dialog] h4').first().tap();
		await wait(p);
		need((await pops(p)) === 1, 'finger: a tap inside the text closes it');
	});
	await on('finger, line plot', phone, `/workbench?sim=${LINE_PLOT}`, async (p) => {
		const press = p.locator('header .tools button').filter({ hasText: /^\s*Compute\s*$/ }), canvas = p.locator('.lp canvas').locator('visible=true').first(), readout = p.locator('.lp .cv .tip');
		await p.waitForFunction(() => { const e = [...document.querySelectorAll('header .tools button')].find((x) => x.textContent?.trim() === 'Compute') as HTMLButtonElement | undefined; return !!e && !e.disabled; }, null, { timeout: 60000 });
		await press.tap();
		const pane = (name: string) => p.locator('button').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).locator('visible=true').first().tap();
		await pane('Model');
		await p.locator('[role=treeitem]').filter({ hasText: /1D|plot1d/ }).first().tap();
		await pane('Graphics');
		await canvas.waitFor({ timeout: 60000 });
		await wait(p);
		await canvas.tap();
		await wait(p);
		need((await readout.count()) === 1, 'finger: the values of a line plot do not stay after the tap');
		await shot(p, 'plot-390');
		await p.locator('header').first().tap({ position: { x: 200, y: 4 } });
		await wait(p);
		need(!(await readout.count()), 'finger: a tap elsewhere does not close the values of a line plot');
	});
	await phone.close();

	// ---- mouse and keyboard
	const wide = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
	await on('mouse', wide, MATERIAL, async (p) => {
		await material(p);
		const i = p.locator('button.i').first(), pop = p.locator('.pop[role=dialog]');
		await i.hover();
		await wait(p);
		need((await pops(p)) === 1, 'mouse: "i" does not show its text under the pointer');
		await shot(p, 'material-1440');
		await pop.hover();
		await wait(p);
		need((await pops(p)) === 1, 'mouse: the text closes under the pointer');
		await p.mouse.move(700, 880);
		await wait(p);
		need(!(await pops(p)), 'mouse: the text stays after the pointer left');
		await i.click();
		await p.mouse.move(700, 880);
		await wait(p);
		need((await pops(p)) === 1, 'mouse: a click does not pin the text');
		await p.mouse.click(700, 880);
		need(!(await pops(p)), 'mouse: a click elsewhere does not close');
		const st = p.locator('.opts .st[data-tip]').first(), want = await st.getAttribute('data-tip');
		await st.hover();
		await wait(p);
		need((await tip(p)) === want, 'mouse: no tip under the pointer');
		await p.mouse.move(700, 880);
		await wait(p);
		need((await tip(p)) !== want, 'mouse: the tip stays after the pointer left');
		await st.click();
		await p.mouse.move(700, 880);
		await wait(p);
		need((await tip(p)) === want, 'mouse: a click does not pin the tip');
		await p.keyboard.press('Escape');
		need((await tip(p)) === null, 'mouse: Escape does not close the tip');
	});
	await on('keyboard', wide, MATERIAL, async (p) => {
		await material(p);
		const i = p.locator('button.i');
		await i.first().focus();
		await p.keyboard.press('Enter');
		await wait(p);
		need((await pops(p)) === 1, 'keyboard: Enter does not open the text');
		await p.keyboard.press('Escape');
		need(!(await pops(p)), 'keyboard: Escape does not close');
		await p.keyboard.press('Enter');
		await i.nth(1).focus();
		await p.keyboard.press('Enter');
		await wait(p);
		const n = await pops(p);
		need(n === 1, `keyboard: ${n} texts open after Enter on a second "i"`);
		await p.locator('.pop[role=dialog] a').last().focus();
		await p.keyboard.press('Escape');
		need(!(await pops(p)) && (await i.nth(1).evaluate((e) => e === document.activeElement)), 'keyboard: the focus is lost when Escape closes the text');
	});
	await on('mouse, workbench', wide, `/workbench?sim=${MEASURED}`, async (p) => {
		await (await measured(p)).click();
		await wait(p);
		need((await pops(p)) === 1 && (await whole(p, '.pop[role=dialog]')), 'mouse: the text of the measured values is cut off or closed');
		await shot(p, 'measured-1440');
	});
	await wide.close();
	return fails;
}

const [origin, name = 'chromium', shots] = process.argv.slice(2);
if (!origin || !['chromium', 'webkit'].includes(name)) { console.error('usage: node scripts/e2e-tips.ts <origin> [chromium|webkit] [folder for screenshots]'); process.exit(2); }
if (shots) mkdirSync(shots, { recursive: true });
const exe = name === 'webkit' ? process.env.AMP_WEBKIT : process.env.AMP_CHROME;
const browser = await (name === 'webkit' ? webkit : chromium).launch(exe ? { executablePath: exe } : {});
const fails = await tipFaults(browser, origin.replace(/\/$/, ''), name === 'chromium', shots);
console.log(`tips in ${name} ${browser.version()}: ${fails.length ? `${fails.length} faults` : 'no fault'}`);
for (const f of fails) console.log(`  ${f}`);
await browser.close();
process.exitCode = fails.length ? 1 : 0;
