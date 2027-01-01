// SPDX-License-Identifier: GPL-3.0-or-later
// The start page in a browser at 1440 (mouse) and 390 px (touch): four clicks make a model that solves, the same with the
// keys alone; each step fits; the three spaces by mouse, touch and key; couplings, material search, reload, Back; the model that was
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

/** the choices of the page as the tab keeps them */
const S0 = (p: Page) => p.evaluate(() => JSON.parse(sessionStorage.getItem('amp-start') ?? '{}') as { main: string; material: string });

for (const [w, h] of [[1440, 900], [390, 844]] as const) {
	const touch = w < 500, ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }), p = await ctx.newPage(), at = (t: string) => `${w} ${t}`;
	p.on('pageerror', (e) => say(false, at('page error'), String(e.stack).slice(0, 300)));
	p.on('dialog', (d) => void d.accept());
	const pane = p.locator('main.start'), query = () => new URL(p.url()).search, shot = async (n: string) => { if (out) await p.screenshot({ path: `${out}/start-${w}-${n}.png` }); };
	// forced: what is grey (aria-disabled) answers a press too
	const press = (l: ReturnType<typeof p.locator>) => (touch ? l.tap({ force: true }) : l.click({ force: true }));
	const tile = (n: string) => pane.locator('.tile', { hasText: new RegExp(`^\\s*${n}\\s*$`) }), on = async (n: string) => (await tile(n).getAttribute('aria-pressed')) === 'true';
	const chosen = () => pane.locator('.tile.on, .row.on').allInnerTexts().then((l) => l.map((x) => x.split('\n')[0]!.trim()));
	const go = pane.locator('.foot .go'), step = (n: string) => press(pane.locator('.steps').getByRole('button', { name: new RegExp(n) }));
	const open = async (q = '') => { await p.goto(`${origin}/workbench${q}`); await pane.locator('.tile, .row').first().waitFor({ timeout: 60000 }); };
	const made = async () => { await p.waitForFunction(() => location.search.startsWith('?own=') && (window as any).__ampWorkbench?.session?.model?.parsed, null, { timeout: 60000 }); };
	const solve = async () => { await p.waitForFunction(() => !!(window as any).__ampWorkbench.session.meshInfo, null, { timeout: 60000 }); await press(p.getByRole('button', { name: /^Compute/ }).first()); await p.waitForFunction(() => { const s = (window as any).__ampWorkbench.session; return (s.solution && s.solvedSeq > 0 && !['meshing', 'solving'].includes(s.status)) || s.error; }, null, { timeout: 90000 }).catch(() => {}); return S(p, (s) => ({ status: s.status, error: s.error ?? '', finite: !!s.solution?.fields.some((f) => Array.from(f.data).some((x) => Number.isFinite(x) && x !== 0)) })); };

	// ---- Next, Next, Next, Create model
	await open();
	say(query() === '' && !(await p.getByRole('button', { name: /^(Compute|Undo|Build mesh)/ }).count()) && !(await p.locator('.gfx, [role=tree]').count()), at('/workbench opens the start page, without tools of the workbench'));
	for (let k = 1; k <= 4; k++) {
		await pane.locator('.tile, .row').first().waitFor(); if (k === 3) await pane.locator('.row.on').waitFor(); await shot(`step-${k}`);
		const o = await p.evaluate(() => { const m = document.querySelector('main.start')!, f = m.querySelector('.go')!.getBoundingClientRect(); return { down: m.scrollHeight - m.clientHeight, right: document.documentElement.scrollWidth - innerWidth, foot: Math.round(f.bottom) }; });
		say(o.right <= 0 && o.foot <= h && (touch || o.down <= 0), at(`step ${k} fits`), o);
		say((await chosen()).length === 1, at(`step ${k} has a choice made`), await chosen());
		await press(go);
	}
	await made(); await p.waitForTimeout(1500); await shot('created');
	say((await pane.count()) === 0 && (await S(p, (s) => s.solvedSeq)) === 0, at('Create model opens the workbench, not solved'), query());
	const a = await solve(); say(a.finite && !a.error, at('Compute there solves it'), a);
	await p.waitForTimeout(1000); await shot('solved');
	const one = new URL(p.url()).searchParams.get('own')!;

	// ---- New: the open model stays, and is offered
	await press(p.getByRole('button', { name: /^New model/ }).first()); await tile('3D').waitFor({ timeout: 60000 });
	say(query() === '' && (await pane.getByLabel('Your models').locator('option').count()) === 2, at('New opens the same page, the other model is in the list'));
	await pane.getByLabel('Your models').selectOption(one); await made();
	say(new URL(p.url()).searchParams.get('own') === one, at('a model of the list opens in the workbench'));

	// ---- three spaces and nothing else: mouse or touch, then the keys
	await open(); say((await pane.locator('.tile').allInnerTexts()).map((x) => x.trim()).join() === '2D,Axisymmetric,3D', at('step 1 has three tiles'));
	await press(tile('2D')); say((await chosen()).join() === '2D', at(`2D is chosen by ${touch ? 'touch' : 'mouse'}`), await chosen());
	await tile('Axisymmetric').focus(); await p.keyboard.press(touch ? 'Enter' : 'Space'); say((await chosen()).join() === 'Axisymmetric', at('Axisymmetric by a key'));
	for (let k = 0; k < 4; k++) await press(go);
	await made(); say((await S(p, (s) => s.model.data.geometry.features.length)) === 1, at('it opens with one shape'), await S(p, (s) => s.model.data.title));

	// ---- choices, the way back, a reload
	await open(); await step('Physics');
	const said2 = () => pane.locator('[role=status]').innerText({ timeout: 2000 }).catch(() => '');
	say((await tile('Moisture').count()) === 1 && !(await pane.locator('[aria-disabled=true]').count()), at('moisture can be chosen, nothing is grey')); await shot('physics');
	await press(pane.getByLabel(/^Joule heating/)); await press(pane.getByLabel(/^Thermal expansion/)); await shot('coupled');
	await p.reload(); await tile('Heat').waitFor();
	say(await pane.getByLabel(/^Joule heating/).isChecked(), at('a reload keeps step and choices'), query());
	await step('Geometry'); await press(tile('Axisymmetric')); await p.goBack(); await tile('Heat').waitFor();
	say((await pane.getByLabel(/^Joule heating/).isChecked()) && /setup=physics/.test(query()), at('Back leads to the step before, choices that fit stay'));
	await step('Material'); await pane.locator('.row.on').waitFor();
	const find = pane.getByLabel('Search materials'); await find.fill('copp'); await p.waitForTimeout(200); await shot('search');
	const hits = await pane.locator('.row').allInnerTexts(); say(hits.length > 0 && hits.every((x) => /copper/i.test(x)), at('the search finds copper'), hits.map((x) => x.replace(/\n/g, ' | ')));
	await press(pane.locator('.row').first()); await find.fill('');
	say((await chosen()).join().match(/copper/i) !== null, at('the chosen material stays in sight without the search'), await chosen());
	await step('Study'); await press(go); await made();
	say((await S(p, (s) => `${s.model.data.materials.map((m: any) => m.ref)} ${s.model.data.couplings.length}`)).startsWith('materials/copper') , at('the model has what was chosen'), await S(p, (s) => `${s.model.data.title}; ${s.model.data.materials.map((m: any) => m.ref)}`));

	// ---- a material without all values: chosen all the same, no study is taken away, the missing list leads to the fields
	const material = async (t: string) => { await step('Material'); await find.waitFor(); await find.fill(t); await p.waitForTimeout(150); };
	await open(); await material('sil'); await shot('sil');
	await material('unobtainium'); say(/No material found/.test(await pane.innerText()) && !(await pane.locator('.row').count()), at('nothing found is said'));
	const list = p.locator('.ot button').first(), lines = p.locator('.ol .stops, .ol .rows > .r');
	/** a model of these choices; the study step is pictured */
	const make = async (physics: string, mat: string, study: string, whole = false) => {
		await open(); await step('Physics'); await press(tile(physics)); await material(mat); await press(pane.locator('.row').first()); await step('Study');
		const all = await pane.locator('.tile').allInnerTexts(); await press(tile(study)); await shot(`study-${physics}`.toLowerCase().replaceAll(' ', '-'));
		say((await on(study)) && !(await pane.locator('[aria-disabled=true]').count()), at(`${physics} with ${mat}: ${study} is chosen`), `${all.map((x) => x.trim()).join(', ')}; ${await said2()}`);
		await press(go); await made();
		if (whole) { await p.waitForFunction(() => /^Nothing/.test(document.querySelector('.ot button')?.getAttribute('aria-label') ?? ''), null, { timeout: 30000 }).catch(() => {}); return []; }
		await p.waitForFunction(() => /still missing/.test(document.querySelector('.ot button')?.getAttribute('aria-label') ?? ''), null, { timeout: 30000 }).catch(() => {});
		await press(list); await lines.first().waitFor({ timeout: 10000 }); await shot(`missing-${physics}`.toLowerCase().replaceAll(' ', '-'));
		return lines.allInnerTexts();
	};
	const focused = () => p.evaluate(() => document.activeElement?.closest('[data-pointer]')?.getAttribute('data-pointer') ?? '');
	const settle = async (values: string[]) => { for (const [n, v] of values.entries()) {
		if (n) await press(list);
		await press(lines.first()); await p.waitForFunction(() => document.activeElement instanceof HTMLInputElement, null, { timeout: 5000 }).catch(() => {});
		say(/override|settings/.test(await focused()), at('the line leads into the field'), await focused()); if (!n) await shot('led');
		const left = Number(/\d+/.exec((await list.getAttribute('aria-label')) ?? '')?.[0] ?? 0);
		await p.keyboard.type(v); await p.keyboard.press('Enter');
		await p.waitForFunction((k) => { const t = document.querySelector('.ot button')?.getAttribute('aria-label') ?? ''; return /^Nothing/.test(t) || Number(/\d+/.exec(t)?.[0] ?? 99) < k; }, left, { timeout: 10000 }).catch(() => say(false, at(`${v} settles its line`)));
	} };
	const hot = await make('Heat', 'titanium', 'Transient'); say(/density missing \(rho, in/.test(hot[0] ?? '') && hot.length === 2, at('before Compute the list has what titanium lacks'), hot);
	await settle(['4500', '520']); const b1 = await solve(); say(b1.finite && !b1.error, at('with the two values typed it solves'), b1);
	await make('Solid', 'niobate', 'Steady state', true); say(/^Nothing/.test((await list.getAttribute('aria-label')) ?? ''), at('a crystal is solved with its stiffness'), await list.getAttribute('aria-label')); const b2 = await solve(); say(b2.finite && !b2.error, at('and the crystal solves'), b2);
	const waves = await make('EM waves 3D', 'gold', 'Eigenmodes'); say(waves.length === 2 && /permeability/.test(waves[1]!), at('EM waves: permittivity and permeability'), waves);
	await settle(['4', '1']); say(/^Nothing/.test((await list.getAttribute('aria-label')) ?? ''), at('nothing is missing any more'), await list.getAttribute('aria-label'));
	// a direction comes with the material: nothing is missing, and the form of the material says it
	await make('Electrostatics', 'niobate', 'Steady state', true); say(/^Nothing/.test((await list.getAttribute('aria-label')) ?? ''), at('the crystal axes are set'), await list.getAttribute('aria-label'));
	await p.evaluate(() => document.querySelector<HTMLElement>('[role=tree] [data-row="/materials/0"] .lab')?.click()); if (touch) await press(p.locator('.mob').getByRole('button', { name: 'Settings' }));
	const lies = p.locator('[data-prop="axes"] select'); await lies.waitFor({ timeout: 10000 }).catch(() => {}); say(/c axis along z/i.test(await lies.evaluate((e) => (e as HTMLSelectElement).selectedOptions[0]?.textContent ?? '').catch(() => '')), at('the form says the direction')); await shot('axes');
	const b3 = await solve(); say(b3.finite && !b3.error, at('and it solves'), b3);

	// ---- a 2D band structure of a library material: its low-frequency permittivity, shown in the form, nothing to type
	await open(); await press(tile('2D')); await step('Physics'); await press(tile('Driven EM')); await material('silicon'); await press(pane.locator('.row', { hasText: /^\s*Silicon, single crystal/ }).first()); const note = await pane.locator('.row.on').innerText();
	await step('Study'); await press(tile('Band structure')); await press(go); await made();
	say((await S(p, (s) => s.model.data.physics[0].settings.permittivity)) === 'low-frequency' && !/permittivity/.test(note), at('a 2D band structure takes the low-frequency permittivity'), note.replace(/\n+/g, ' | '));
	await p.waitForFunction(() => /^Nothing/.test(document.querySelector('.ot button')?.getAttribute('aria-label') ?? ''), null, { timeout: 30000 }).catch(() => {}); say(/^Nothing/.test((await list.getAttribute('aria-label')) ?? ''), at('nothing is left to type'), await list.getAttribute('aria-label'));
	await p.evaluate(() => document.querySelector<HTMLElement>('[role=tree] [data-row="/physics/0"] .lab')?.click()); if (touch) await press(p.locator('.mob').getByRole('button', { name: 'Settings' }));
	const eps = p.locator('.set [data-pointer$="/settings/permittivity"]').first(); await eps.waitFor({ timeout: 10000 }).catch(() => {}); say((await eps.locator('select').first().inputValue().catch(() => '')) === 'low-frequency', at('the form of the physics shows it'), await eps.innerText().catch(() => 'no field')); await shot('bands-2d');
	const b4 = await solve(); say(b4.finite && !b4.error, at('and it solves'), b4);

	// ---- the choices of an earlier model never come back; the same model is made once
	await open(); await step('Physics'); await p.reload(); await tile('Heat').waitFor();
	say((await S0(p)).material === '' && (await S0(p)).main === 'heat', at('New, one step and a reload: the choices are new ones'));
	const count = () => p.evaluate(() => Object.keys(localStorage).length), stay = await (async () => { await step('Study'); await press(go); await made(); const id = new URL(p.url()).searchParams.get('own'), n = await count(); await p.goBack(); await pane.locator('.tile').first().waitFor({ timeout: 30000 }); await press(go); await made(); return { same: new URL(p.url()).searchParams.get('own') === id, more: (await count()) - n }; })();
	say(stay.same && stay.more === 0, at('Create model, Back, Create model leaves one model'), stay);

	// ---- the search field of the workbench
	await p.evaluate(() => document.querySelector<HTMLElement>('[role=tree] [data-row="/materials/0"] .lab')?.click());
	if (touch) await press(p.locator('.mob').getByRole('button', { name: 'Settings' }));
	const box = p.getByRole('combobox', { name: 'Library material' }), opts = p.locator('.popbox.list [role=option]'), ref = () => S(p, (s) => String(s.model.data.materials[0].ref ?? ''));
	await p.waitForFunction(() => !(document.querySelector('.mb input') as HTMLInputElement | null)?.disabled && !!document.querySelector('.mb input'), null, { timeout: 30000 }); say(/Aluminum/.test(await box.inputValue()) && (await opts.count()) === 0, at('the material of the workbench is a text field without a list'), await box.inputValue());
	await press(box); say((await opts.count()) === 0, at('no list before typing'));
	await box.fill('sil'); await opts.first().waitFor(); await shot('workbench-sil');
	say((await opts.count()) <= 8 && (await opts.allInnerTexts()).slice(0, 3).every((x) => /sil/i.test(x)), at('typing opens at most eight matches'), (await opts.allInnerTexts()).map((x) => x.replace(/\n+/g, ' | ')));
	await p.keyboard.press('Escape'); say((await opts.count()) === 0 && /Aluminum/.test(await box.inputValue()), at('Escape takes none'));
	await box.fill('cu'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
	say((await ref()) === 'materials/copper', at('Enter takes the first match'), await ref());
	await box.fill('LiNbO3'); await opts.first().waitFor(); await press(opts.first()); await p.waitForTimeout(400);
	say((await ref()) === 'materials/linbo3-congruent', at(`a ${touch ? 'tap' : 'click'} takes a match`), await ref());
	await box.fill('unobtainium'); say(/^No material found$/.test((await p.locator('.popbox.list').innerText()).trim()), at('no match: said, nothing else')); await p.keyboard.press('Escape');
	await press(p.getByRole('button', { name: 'No library material' })); await p.waitForTimeout(400); say((await ref()) === '' && (await box.inputValue()) === '', at('the cross leaves own values only'));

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
