// SPDX-License-Identifier: GPL-3.0-or-later
// Checks of the list of modes above a saved plot, its arrows and keys, and the locked controls beside it that lead to
// their setting (part of e2e-smoke.ts). On the lithium niobate drum: ten modes, plots of mode 7 and others.
import type { Page } from 'playwright-core';
import { drawn } from './landing-view.ts';

export interface StepKit {
	on(w: number, what: string, f: (p: Page) => Promise<void>): Promise<void>; need(ok: boolean, text: string): void;
	open(p: Page, id: string): Promise<void>; compute(p: Page): Promise<void>;
}
interface Look { shown: string; at: string; first: boolean; last: boolean; bar: string; moved: string; text: string; undo: boolean; led: string; focus: string; settings: boolean }

const LIST = '.gfx select[data-list=step]';
export async function checkSteps(k: StepKit): Promise<void> {
	const { on, need, open, compute } = k;
	const still = async (p: Page) => { await p.waitForTimeout(80); await drawn(p); await p.waitForTimeout(150); };
	const look = (p: Page): Promise<Look> => p.evaluate((sel) => {
		const w = (window as unknown as { __ampWorkbench: { plots: { shown: string }; session: { model: { text: string; canUndo: boolean } } } }).__ampWorkbench, s = document.querySelector<HTMLSelectElement>(sel)!;
		const b = (n: string) => (document.querySelector(`.gfx .steps button[aria-label="${n}"]`) as HTMLButtonElement).disabled, a = document.activeElement, box = document.querySelector<HTMLElement>('.settings');
		return { shown: w.plots.shown, at: s.value, first: b('Previous mode'), last: b('Next mode'), bar: document.querySelector<HTMLElement>('.gfx .cb')?.dataset.tip ?? '', moved: document.querySelector('.gfx .saved > span')?.textContent ?? '', text: w.session.model.text, undo: w.session.model.canUndo,
			led: document.querySelector<HTMLElement>('.settings .led')?.dataset.key ?? '', focus: a?.closest<HTMLElement>('.settings [data-key]')?.dataset.key ?? a?.tagName ?? '', settings: !!box && box.getBoundingClientRect().width > 100 };
	}, LIST);
	const shot = async (p: Page) => (await p.locator('.gfx .stage').screenshot()).toString('base64');
	const press = (p: Page, name: string) => p.locator('.gfx .steps').getByRole('button', { name, exact: true }).click({ timeout: 5000 });
	const blur = (p: Page) => p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

	await on(1440, 'modes', async (p) => {
		await open(p, 'clamped-ln-drum'); await compute(p); await still(p);
		const own = await look(p), pic = await shot(p);
		need(own.at === '6' && !own.moved, `the saved plot opens at mode ${Number(own.at) + 1}, note "${own.moved}"`);
		// the list
		await p.locator(LIST).selectOption('0'); await still(p);
		const a = await look(p);
		need(a.at === '0' && a.first && !a.last && a.moved === 'Mode 1 shown, 7 saved', `mode 1 chosen: ${a.at}, ends ${a.first} ${a.last}, "${a.moved}"`);
		need(a.bar !== own.bar && (await shot(p)) !== pic, 'mode 1 chosen: the picture or its values stay');
		need(a.text === own.text && !a.undo, 'a chosen mode changed the model');
		// arrows and keys; no key while a list or a field has the focus
		await press(p, 'Next mode'); await still(p); need((await look(p)).at === '1', 'the arrow does not show the next mode');
		await blur(p); await p.keyboard.press(']'); await still(p); need((await look(p)).at === '2', '"]" does not show the next mode');
		await p.keyboard.press('['); await still(p); need((await look(p)).at === '1', '"[" does not show the mode before');
		await p.locator(LIST).focus(); await p.keyboard.press(']'); await still(p); need((await look(p)).at === '1', '"]" acts while a list has the focus');
		// a key held down: no turn past the end, and the last one is drawn
		await blur(p); for (let i = 0; i < 14; i++) await p.keyboard.press(']');
		await p.waitForTimeout(600); await still(p);
		const end = await look(p); need(end.at === '9' && end.last, `"]" held down ends at mode ${Number(end.at) + 1}`);
		await p.keyboard.press(']'); await still(p); need((await look(p)).at === '9', '"]" at the last mode turns over');
		// back to the plot's own, then a mode saved in it and taken back
		await p.getByRole('button', { name: 'Go back', exact: true }).click(); await still(p);
		const back = await look(p); need(back.at === '6' && !back.moved && back.bar === own.bar, `Go back shows mode ${Number(back.at) + 1}`);
		await press(p, 'Previous mode'); await still(p); await p.getByRole('button', { name: 'Save in plot', exact: true }).click();
		await p.waitForFunction(() => !document.querySelector('.gfx .saved'), null, { timeout: 5000 });
		const kept = await look(p); need(kept.at === '5' && kept.undo && kept.text !== own.text, 'Save in plot: the plot does not have mode 6');
		await p.getByRole('button', { name: 'Undo', exact: true }).click(); await still(p);
		const undone = await look(p); need(undone.at === '6' && undone.text === own.text, 'Undo does not bring the saved mode back');
		// another plot has its own mode
		await press(p, 'Next mode'); await still(p); await p.locator('.gfx select[aria-label="Plot"]').selectOption('tone_1'); await still(p);
		const other = await look(p); need(other.at === '0' && !other.moved, `another plot opens at mode ${Number(other.at) + 1}`);
		// a click on the picture reads the plotted formula there (the clicks select bodies until that is switched off)
		const bodies = p.locator('.gfx button[aria-label^="Select"]').first(), pane = (await p.locator('.gfx .stage canvas').first().boundingBox())!;
		await bodies.click(); await bodies.click();
		await p.mouse.click(pane.x + 0.5 * pane.width, pane.y + 0.5 * pane.height); await p.waitForTimeout(500);
		const row = await p.evaluate(() => (window as unknown as { __ampWorkbench: { probes: Array<{ field: string; value: number | null }> } }).__ampWorkbench.probes.at(-1));
		need(!!row && /^sqrt/.test(row.field) && row.value !== null && row.value >= 0 && row.value <= 1.001, `a click on the plotted formula reads ${row ? `${row.field} = ${row.value}` : 'nothing'}`);
		// the settings: a mode with its frequency, and opening them changes nothing
		need(/^1: \d/.test((await p.locator('.settings [data-key="steps"] select').evaluate((e) => (e as HTMLSelectElement).selectedOptions[0]?.textContent)) ?? ''), 'the settings do not list the mode with its value');
		// the locked field leads to its setting, also when the panel is hidden
		await p.locator('.settings').getByRole('button', { name: 'Hide Settings' }).click().catch(() => need(false, 'no button hides the settings'));
		need(!(await look(p)).settings, 'the settings are not hidden');
		await p.getByRole('button', { name: /^Field: / }).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
		const led = await look(p); need(led.settings && led.focus === 'expr' && led.led === 'expr', `Field leads to ${led.focus}, marked ${led.led || 'nothing'}, panel ${led.settings}`);
		await p.keyboard.press(']'); need((await look(p)).at === '0', '"]" acts while a field is typed in');
		await p.keyboard.press('Escape'); await p.waitForTimeout(2200); const after = await look(p); need(!after.led, 'the mark stays'); need(after.text === own.text, 'the way to the setting changed the model');
	});
	// a plot of three modes at once: no single mode is saved over them, the button leads to where they are set
	await on(1440, 'modes of several curves', async (p) => {
		await open(p, 'slow-strip-guided-waves'); await compute(p);
		const show = (id: string) => p.evaluate((x) => (window as unknown as { __ampWorkbench: { showPlot(id: string): void } }).__ampWorkbench.showPlot(x), id);
		const model = () => p.evaluate(() => { const m = (window as unknown as { __ampWorkbench: { session: { model: { text: string; canUndo: boolean } } } }).__ampWorkbench.session.model; return { text: m.text, undo: m.canUndo }; });
		await show('profile'); const was = await model();
		await p.locator('.g1h select[data-list=step]').selectOption('3', { timeout: 10000 }); await p.waitForTimeout(600);
		need((await p.getByRole('button', { name: 'Save in plot', exact: true }).count()) === 0, 'one mode can be saved over three');
		await p.getByRole('button', { name: /^Save in plot: several modes/ }).click(); await p.waitForTimeout(250);
		const led = await p.evaluate(() => { const e = document.querySelector<HTMLElement>('.settings .led'); return e ? `${e.dataset.key} ${e.dataset.pointer}` : ''; }), now = await model();
		need(/^steps .*\/items\/0\/steps$/.test(led), `Save in plot leads to ${led || 'nothing'}`); need(now.text === was.text && !now.undo, 'the way to the setting changed the model');
		// a name that tells the mode goes with it, in one operation
		await show('shape_1'); await still(p); await press(p, 'Next mode'); await still(p); await p.getByRole('button', { name: 'Save and rename', exact: true }).click();
		await p.waitForFunction(() => !document.querySelector('.gfx .saved'), null, { timeout: 5000 });
		const named = await p.locator('.gfx select[aria-label="Plot"]').evaluate((e) => (e as HTMLSelectElement).selectedOptions[0]?.textContent ?? '');
		need(/^Mode 2, /.test(named) && !/movement/.test(named), `mode 2 saved in "Mode 1, movement": the name is "${named}"`);
		await p.getByRole('button', { name: 'Undo', exact: true }).click(); await still(p); const undone = await model(); need(undone.text === was.text && !undone.undo, 'one Undo does not bring step and name back');
	});
	await on(390, 'modes', async (p) => {
		await open(p, 'clamped-ln-drum'); await compute(p); await still(p);
		const s = await p.locator('.gfx .steps button').first().boundingBox(); need(!!s && s.width >= 40 && s.height >= 32, `arrow of ${s?.width} by ${s?.height} px`);
		await press(p, 'Next mode'); await still(p); need((await look(p)).at === '7', 'the arrow does not show the next mode');
		await p.getByRole('button', { name: /^Field: / }).click(); await p.waitForTimeout(250);
		const led = await look(p); need(led.settings && led.focus === 'expr' && led.led === 'expr', `Field leads to ${led.focus}, marked ${led.led || 'nothing'}, panel ${led.settings}`);
		// a line plot with its list: nothing of it is wider than the screen
		await open(p, 'slow-strip-guided-waves'); await compute(p);
		await p.evaluate(() => (window as unknown as { __ampWorkbench: { showPlot(id: string): void } }).__ampWorkbench.showPlot('profile'));
		const list = p.locator('.g1h select[data-list=step]'); await list.selectOption('3', { timeout: 10000 }); await p.waitForTimeout(600);
		const box = await list.boundingBox(), out = await p.locator('.g1').evaluate((e) => [...e.querySelectorAll('*')].reduce((m, x) => Math.max(m, x.getBoundingClientRect().right), 0));
		need(!!box && box.width >= 100 && out <= 391, `line plot: list of ${box?.width} px, content up to ${out} px`);
	});
}
