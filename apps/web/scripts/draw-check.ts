// SPDX-License-Identifier: GPL-3.0-or-later
// Tables of points and layers, drawing, and the handles of a shape, in a browser, with mouse, keys or touch. Run by hand:
//   node scripts/draw-check.ts <origin> [--width 1440] [--out <dir for pictures>] [--only tables|draw|handles|array|import|menu]
// <origin>: a dev server, or a build made with VITE_AMP_HOOKS=1.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { chromium, type Locator, type Page } from 'playwright-core';

type O = Record<string, any>;
const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? '' : args.splice(i, 2)[1]!; };
const width = Number(opt('width') || 1440), out = opt('out'), only = opt('only'), origin = args[0]!, phone = width < 600;
if (out) mkdirSync(out, { recursive: true });
const root = `${process.env.HOME}/Library/Caches/ms-playwright`, v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!;
const dir = readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome-headless'))!;
const browser = await chromium.launch({ executablePath: process.env.AMP_CHROMIUM || `${root}/${v}/${dir}/chrome-headless-shell`, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
const say = (ok: boolean, what: string, more: unknown = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: ${JSON.stringify(more)}`}`); if (!ok) bad++; };
const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, ...(phone ? { hasTouch: true, isMobile: true } : {}) });

const FLAT = (features: string) => `schema: amp-spec/0\nid: by-hand\ntitle: Drawing\nparams:\n  X: { value: 40, unit: um }\n  w: { value: 6, unit: um }\n  h: { value: 5, unit: um }\ngeometry:\n  dim: 2\n  features:${features || ' []'}\nmaterials: []\nphysics: []\nstudies: []\n`;
const PLATE = '\n    - { id: plate, type: rect, settings: { size: [X, 2*h], center: [0 um, 0 um] } }';
const POLY = '\n    - { id: arm, type: polygon, settings: { points: [["-X/2", "0 um"], ["X/2", "0 um"], ["X/2", "h"], ["-X/2", "h"]] } }';
const STACK = `schema: amp-spec/0\nid: by-hand-3d\ntitle: Layers\nparams:\n  X: { value: 40, unit: um }\n  h: { value: 5, unit: um }\ngeometry:\n  dim: 3\n  features:\n    - { id: foot, type: rect, settings: { size: [X, X], center: [0 um, 0 um] } }\n    - { id: post, type: circle, settings: { center: [0 um, 0 um], radius: X/4 } }\n    - { id: body, type: extrude, settings: { layers: [{ id: low, thickness: h, sketch: [foot] }, { thickness: 2*h, sketch: [post] }] } }\nmaterials:\n  - { id: m1, select: ["dom:post.L1"] }\nphysics: []\nstudies: []\n`;

const session = <T = any>(p: Page, f: (s: any) => T): Promise<T> => p.evaluate(`(${f.toString()})(window.__ampWorkbench.session)`) as Promise<T>;
const features = (p: Page) => session(p, (s) => JSON.parse(JSON.stringify(s.model.data.geometry.features))) as Promise<O[]>;
const quiet = async (p: Page) => { await p.waitForTimeout(80); await p.waitForFunction(() => !(window as any).__ampWorkbench.session.model.waiting); await p.waitForTimeout(80); };
const undo = async (p: Page) => { await session(p, (s) => s.model.undo()); await quiet(p); };
const shot = async (p: Page, name: string) => { if (out) await p.screenshot({ path: `${out}/${name}-${width}.png` }); };
const pane = async (p: Page, name: string) => { if (phone) { await p.locator('.mob button').filter({ hasText: name }).click(); await p.waitForTimeout(150); } };
async function open(text: string): Promise<Page> {
	const p = await ctx.newPage();
	p.on('pageerror', (e) => say(false, 'no error on the page', String(e.stack).slice(0, 500)));
	await p.goto(`${origin}/workbench?sim=kirsch-plate`);
	await p.waitForFunction(() => (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 120000 });
	await p.getByRole('button', { name: /^New model/ }).first().click();
	await p.locator('main.start .tile').first().waitFor({ timeout: 30000 });
	await p.locator('main.start input[type=file]').setInputFiles({ name: 'by-hand.yaml', mimeType: 'application/yaml', buffer: Buffer.from(text) });
	await p.waitForFunction(() => location.search.startsWith('?own=') && (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 20000 }).catch(async (e) => { console.log((await p.locator('main').innerText()).slice(0, 900)); throw e; });
	await p.waitForTimeout(1500);
	return p;
}
const select = async (p: Page, at: string) => { await p.evaluate((x) => (window as any).__ampWorkbench.select(x), at); await p.waitForTimeout(250); };
const paste = (l: Locator, text: string) => l.evaluate((el, t) => { const d = new DataTransfer(); d.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

if (!only || only === 'tables') {
	const p = await open(FLAT(POLY)), at = '/geometry/features/0', pts = async () => (await features(p))[0]!.settings.points;
	await select(p, at); await pane(p, 'Settings');
	const t = p.locator(`[data-pointer="${at}/settings/points"]`), cell = (r: number, c: number) => t.locator(`[data-row="${r}"] input[data-col="${c}"]`);
	const was = await pts();
	say((await t.locator('[data-row]').count()) === 5, 'four points and an empty row', await t.locator('[data-row]').count());
	await shot(p, 'table-points');
	// typed as in a spreadsheet: x Tab y Enter, and the focus is at the next x
	await cell(4, 0).click(); await p.keyboard.type('-X/2 - w'); await p.keyboard.press('Tab'); await p.waitForTimeout(150); await p.keyboard.type('h/2'); await p.keyboard.press('Enter'); await quiet(p);
	say(same((await pts()).at(-1), ['-X/2 - w', 'h/2']), 'a point typed with Tab and Enter', await pts());
	const focus = await p.evaluate(() => { const e = document.activeElement as HTMLElement; return [e?.closest('[data-row]')?.getAttribute('data-row'), e?.dataset.col]; });
	say(same(focus, ['5', '0']), 'the cursor stands in the next row', focus);
	await undo(p); await undo(p);
	say(same(await pts(), was), 'two Undo take the two cells back', await pts());
	// a bare number takes the unit of its column
	await cell(0, 1).click(); await cell(0, 1).fill('-2'); await p.keyboard.press('Enter'); await quiet(p);
	say((await pts())[0][1] === '-2 um', 'a bare number takes the unit of the cell', await pts());
	await undo(p);
	// several rows from a spreadsheet are one step
	await cell(4, 0).click(); await paste(cell(4, 0), 'x (um)\ty (um)\n-25\t4\n-30\th/2\n-25\t1\n'); await quiet(p);
	say(same((await pts()).slice(4), [['-25 um', '4 um'], ['-30 um', 'h/2'], ['-25 um', '1 um']]), 'three rows pasted with a head of units', (await pts()).slice(4));
	say(/first line is taken as names/.test(await p.locator('.set .tab .left').innerText().catch(() => '')), 'and the head that was left out is told');
	await p.keyboard.press('Escape'); await shot(p, 'table-pasted');
	await undo(p);
	say(same(await pts(), was), 'one Undo takes the paste back', await pts());
	// rows: put in, moved, deleted
	await cell(1, 0).click(); await p.keyboard.press('ControlOrMeta+Enter'); await quiet(p);
	say(same((await pts())[2], ['X/2', 'h/2']) && (await pts()).length === 5, 'a row put in below is halfway to the next point', await pts());
	await undo(p);
	await cell(1, 0).click(); await p.keyboard.press('Alt+ArrowDown'); await quiet(p);
	say(same((await pts())[2], was[1]), 'Alt and the arrow move the row', await pts());
	await undo(p);
	await cell(1, 0).click(); await t.getByRole('button', { name: 'Delete the point' }).click(); await quiet(p);
	say(same(await pts(), [was[0], was[2], was[3]]), 'the row is deleted', await pts());
	await undo(p);
	await cell(1, 0).click(); await p.keyboard.type('nonsense'); await p.keyboard.press('Escape'); await quiet(p);
	say(same(await pts(), was), 'Esc leaves the cell as it was', await pts());
	await p.close();

	const q = await open(STACK), lay = '/geometry/features/2', L = async () => (await features(q))[2]!.settings.layers;
	await select(q, lay); await pane(q, 'Settings');
	const tl = q.locator(`[data-pointer="${lay}/settings/layers"]`), cl = (r: number, c: number) => tl.locator(`[data-row="${r}"] input[data-col="${c}"]`);
	const was3 = await L();
	await shot(q, 'table-layers');
	await cl(1, 0).click(); await cl(1, 0).fill('top'); await q.keyboard.press('Enter'); await quiet(q);
	const mat = await session(q, (s) => s.model.data.materials[0].select);
	say((await L())[1].id === 'top' && same(mat, ['dom:post.top']), 'a named layer keeps its material', { L: await L(), mat });
	await undo(q);
	await cl(2, 1).click(); await q.keyboard.type('3'); await q.keyboard.press('Tab'); await q.waitForTimeout(200); await q.keyboard.type('foot post'); await q.keyboard.press('Tab'); await q.waitForTimeout(200); await q.keyboard.type('2'); await q.keyboard.press('Enter'); await quiet(q);
	say(same((await L())[2], { thickness: { value: 3, unit: 'um' }, sketch: ['foot', 'post'], nz: 2 }) || same((await L())[2], { thickness: '3 um', sketch: ['foot', 'post'], nz: 2 }), 'a layer typed into the empty row', (await L())[2]);
	await undo(q); await undo(q); await undo(q);
	say(same(await L(), was3), 'and taken back', await L());
	await cl(0, 0).click(); await tl.getByRole('button', { name: 'More of this layer' }).click(); await q.waitForTimeout(200);
	say((await tl.locator('.det [data-key]').count()) >= 3, 'the other settings of a layer open below it', await tl.locator('.det').count());
	await shot(q, 'table-layer-more');
	await q.close();
}
// ---------- drawing
const D = <T = any>(p: Page, f: (d: any) => T): Promise<T> => p.evaluate(`(${f.toString()})(window.__ampWorkbench.drawing)`) as Promise<T>;
/** place in the page of a point given in um; the picture says where two points are */
async function spot(p: Page): Promise<(x: number, y: number) => [number, number]> {
	await p.waitForTimeout(500); // the picture makes room first
	const c = (await p.locator('.gfx .host').first().boundingBox())!, ask = async (x: number, y: number) => { await p.mouse.move(x, y); await p.waitForTimeout(60); return D(p, (d) => [d.at?.x ?? null, d.at?.y ?? null, d.px]) as Promise<number[]>; };
	await D(p, (d) => { d.snaps = false; });
	const X = c.x + c.width / 2, Y = c.y + c.height / 2, [x0, y0, px] = await ask(X, Y);
	await D(p, (d) => { d.snaps = true; });
	return (x, y) => [X + (x * 1e-6 - x0!) / px!, Y - (y * 1e-6 - y0!) / px!];
}
const press = async (p: Page, name: string) => {
	const b = p.locator('.gfx .bars').getByRole('button', { name, exact: true });
	if (!(await b.count())) await p.locator('.gfx .bars').getByRole('button', { name: 'Draw', exact: true }).click();
	await b.click(); await p.waitForTimeout(150);
};
const tap = async (p: Page, at: [number, number]) => { if (phone) await p.touchscreen.tap(...at); else { await p.mouse.move(...at); await p.waitForTimeout(40); await p.mouse.click(...at); } await p.waitForTimeout(120); };
if (!only || only === 'draw') {
	const p = await open(FLAT(PLATE)), ops = () => session(p, (s) => s.model.ops.length) as Promise<number>;
	await pane(p, 'Graphics');
	const n0 = await ops();
	await press(p, 'Draw a rectangle');
	const at = await spot(p);
	if (!phone) await p.mouse.move(...at(19.6, 5.3)); await p.waitForTimeout(150);
	await shot(p, 'draw-snap');
	await tap(p, at(20.3, 5.2)); if (!phone) { await p.mouse.move(...at(14, 11)); await p.waitForTimeout(150); await shot(p, 'draw-rect'); }
	// height typed, width from the click
	if (phone) { await p.locator('.draw').getByLabel('height').fill('w'); await tap(p, at(14, 11)); } else { await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.type('w'); await shot(p, 'draw-typed'); await tap(p, at(14, 11)); }
	await quiet(p);
	let f = await features(p);
	say(f.length === 2 && f[1]!.type === 'rect' && f[1]!.settings.size[1] === 'w' && f[1]!.settings.center[1] === 'h + w/2', 'a rectangle from a corner that a click snapped to, with a typed height', f[1]);
	say((await ops()) === n0 + 1, 'it is one step', await ops());
	// an outline: clicks, a typed length and angle, closed on the first point
	await press(p, 'Draw an outline');
	await tap(p, at(-20, -5));
	if (phone) { await p.locator('.draw').getByLabel('length').fill('w'); await p.locator('.draw').getByLabel('angle').fill('-90'); await p.locator('.draw').getByRole('button', { name: 'Set' }).click(); }
	else { await p.mouse.move(...at(-19, -11)); await p.keyboard.type('w'); await p.keyboard.press('Tab'); await p.keyboard.type('-90'); await p.waitForTimeout(100); await shot(p, 'draw-angle'); await p.keyboard.press('Enter'); }
	await p.waitForTimeout(150);
	await tap(p, at(-10, -11));
	await shot(p, 'draw-outline');
	await tap(p, at(-20, -5)); await quiet(p);
	f = await features(p);
	say(f.length === 3 && f[2]!.type === 'polygon' && JSON.stringify(f[2]!.settings.points[1]) === JSON.stringify(['-X/2', '-h - w']) && f[2]!.settings.points.length === 3, 'an outline with a typed length and angle keeps the formulas', f[2]);
	// Esc leaves without a trace
	const before = await session(p, (s) => s.model.text), n1 = await ops();
	await press(p, 'Draw a circle'); await tap(p, at(0, 0)); if (phone) await p.locator('.draw').getByRole('button', { name: 'Done' }).click(); else await p.keyboard.press('Escape'); await quiet(p);
	say(before === (await session(p, (s) => s.model.text)) && n1 === (await ops()) && !(await D(p, (d) => d.tool)), 'Esc leaves without a trace');
	await press(p, 'Draw a circle'); await tap(p, at(0, 0)); await tap(p, at(10, 0)); await quiet(p); f = await features(p);
	say(f[3]?.type === 'circle' && f[3].settings.radius === '10 um', 'a circle from two clicks', f[3]);
	await undo(p);
	say((await features(p)).length === 3 && before === (await session(p, (s) => s.model.text)), 'one Undo takes one shape back', (await features(p)).length);
	if (await D(p, (d) => !!d.tool)) { if (phone) await p.locator('.draw').getByRole('button', { name: 'Done' }).click(); else await p.keyboard.press('Escape'); }
	await p.waitForTimeout(600); await shot(p, 'draw-done');
	await p.close();

	// a model without any shape has a drawing area
	const e = await open(FLAT(''));
	await pane(e, 'Graphics'); await press(e, 'Draw an outline');
	const to = await spot(e);
	for (const [x, y] of [[0, 0], [20, 0], [20, 10], [0, 10]] as const) await tap(e, to(x, y));
	await shot(e, 'draw-empty');
	if (phone) await e.locator('.draw').getByRole('button', { name: 'Close to an area' }).click(); else await e.keyboard.press('Enter'); await quiet(e);
	say(same((await features(e))[0]?.settings.points, [['0 um', '0 um'], ['20 um', '0 um'], ['20 um', '10 um'], ['0 um', '10 um']]), 'the first shape of an empty model', await features(e));
	await e.close();

	// a sketch of a 3D model, before the stack that takes it
	const k = await open(STACK);
	await pane(k, 'Graphics'); await press(k, 'Draw a circle');
	const at3 = await spot(k);
	await tap(k, at3(20, 20)); await tap(k, at3(15, 20)); await quiet(k); await shot(k, 'draw-sketch');
	const F = await features(k);
	say(same(F.map((x) => x.type), ['rect', 'circle', 'circle', 'extrude']) && same(F[2]!.settings.center, ['X/2', 'X/2']), 'a sketch is drawn flat and stands before the extrusion', F);
	const loose = `${F[2]!.id}: not a part of the model`, line = k.locator('.m', { hasText: loose });
	if (phone) await k.locator('.draw').getByRole('button', { name: 'Done' }).click(); else await k.keyboard.press('Escape');
	await pane(k, 'Messages'); await line.waitFor({ timeout: 5000 }).catch(() => {});
	say((await line.count()) === 1, 'a sketch that no layer uses is told', await k.locator('.m').allInnerTexts()); await shot(k, 'sketch-loose');
	await line.click(); await k.waitForTimeout(400);
	const lay = k.locator('.set [data-pointer="/geometry/features/3/settings/layers"]');
	say(await lay.isVisible().catch(() => false), 'the line leads to the layers', await k.locator('.set .hdr').innerText().catch(() => ''));
	await k.close();
}
if (!only || only === 'handles') {
	const p = await open(FLAT(`${PLATE}\n    - { id: arm, type: polygon, settings: { points: [["X/2", "-w/2"], ["30 um", "0 um"], ["X/2", "w/2"]] } }`)), pars = () => session(p, (s) => s.model.data.params), ops = () => session(p, (s) => s.model.ops.length) as Promise<number>;
	await select(p, '/geometry/features/0'); await pane(p, 'Graphics'); await p.waitForTimeout(400);
	const hd = (i: number) => p.locator('.gfx rect.hd').nth(i), mid = async (l: Locator) => { const b = (await l.boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as [number, number]; };
	say((await p.locator('.gfx rect.hd').count()) === 5 && (await p.locator('.gfx rect.hd.off').count()) === 2, 'a rectangle has five handles, those of a formula are grey', [await p.locator('.gfx rect.hd').count(), await p.locator('.gfx rect.hd.off').count()]);
	say(/height follows 2\*h/.test((await hd(1).getAttribute('data-tip')) ?? ''), 'and say why', await hd(1).getAttribute('data-tip'));
	await shot(p, 'handles');
	const n = await ops(), a = await mid(hd(2));
	await p.mouse.move(...a); await p.mouse.down(); for (let i = 1; i <= 6; i++) { await p.mouse.move(a[0] - 8 * i, a[1]); await p.waitForTimeout(60); }
	// a pause in the middle does not cut the drag in two
	await p.waitForTimeout(1900); await p.mouse.move(a[0] - 60, a[1]); await p.waitForTimeout(200); await shot(p, 'handle-drag'); await p.mouse.up(); await quiet(p);
	const X = (await pars()).X.value;
	say(X < 40 && X > 5 && (await features(p))[0]!.settings.size[0] === 'X' && (await ops()) === n + 1, 'a drag on a parameter changes the parameter, in one step', { X, ops: (await ops()) - n });
	await undo(p);
	say((await pars()).X.value === 40, 'one Undo takes the drag back', await pars());
	const g = await mid(hd(3)); await p.mouse.move(...g); await p.mouse.down(); await p.mouse.move(g[0], g[1] - 40, { steps: 4 }); await p.mouse.up(); await quiet(p);
	say((await ops()) === n + 2 || (await pars()).h.value === 5, 'a grey handle does nothing', await pars());
	// a point of an outline: a plain number changes itself and snaps
	await select(p, '/geometry/features/1'); await pane(p, 'Graphics'); await p.waitForTimeout(400);
	const q = await mid(hd(1)); await p.mouse.move(...q); await p.mouse.down(); await p.mouse.move(q[0] - 40, q[1] - 30, { steps: 5 }); await p.mouse.up(); await quiet(p);
	const pt = (await features(p))[1]!.settings.points[1] as string[];
	say(pt.every((x) => /^-?\d+(\.\d)? um$/.test(x)) && pt[0] !== '30 um', 'a point is dragged to the grid', pt);
	await undo(p);
	// Esc while a handle is held: nothing of the drag is left, and what could be redone still can be
	const rec = () => session(p, (s) => [s.model.jsonl(), s.model.text, s.model.canRedo]), was = await rec(), at = await mid(hd(1));
	await p.mouse.move(...at); await p.mouse.down(); await p.mouse.move(at[0] - 40, at[1] - 30, { steps: 5 }); await p.waitForTimeout(200);
	const moved = !same(await rec(), was); await p.keyboard.press('Escape'); await quiet(p); await p.mouse.move(at[0] - 60, at[1] - 50, { steps: 3 }); await p.mouse.up(); await quiet(p);
	say(moved && same(await rec(), was), 'Esc breaks a drag off without a trace', [moved, (await rec())[2]]);
	await p.waitForTimeout(400); const again = await mid(hd(1)); await p.mouse.move(...again); await p.mouse.down(); await p.mouse.move(again[0] - 40, again[1] - 30, { steps: 5 }); await p.mouse.up(); await quiet(p);
	say(!same((await rec())[1], was[1]), 'the next drag works as before'); await undo(p);
	// a row and its point light up together
	if (!phone) {
		const row = p.locator('[data-pointer="/geometry/features/1/settings/points"] [data-row="1"]');
		await row.hover(); await p.waitForTimeout(250);
		say((await p.locator('.gfx .dl .lp').count()) === 1, 'the row under the pointer lights its point'); await shot(p, 'light-table');
		await p.mouse.move(...(await mid(hd(2)))); await p.waitForTimeout(250);
		say(await p.locator('[data-pointer="/geometry/features/1/settings/points"] [data-row="2"]').evaluate((e) => e.classList.contains('lit')), 'and the point under the pointer its row'); await shot(p, 'light-picture');
	}
	await p.close();
}
if (!only || only === 'array') {
	const tooth = `${PLATE}\n    - { id: tooth, type: rect, settings: { size: [w, h], center: ["-X/2 + w", "1.5*h"] } }`;
	const p = await open(FLAT(tooth)), hi = '/geometry/features/2', ops = () => session(p, (s) => s.model.ops.length) as Promise<number>, bodies = () => session(p, (s) => s.mesh.entities.domains.map((d: any) => d.id)) as Promise<string[]>, one = async () => (await features(p))[2]!.settings;
	const field = (k: string) => p.locator(`[data-pointer="${hi}/settings/${k}"]`), type = async (l: Locator, t: string) => { await l.click(); await l.fill(t); await l.press('Enter'); await quiet(p); };
	await select(p, '/geometry/features/1'); await pane(p, 'Settings');
	const n = await ops();
	await p.locator('.set .acts').getByRole('button', { name: 'Repeat', exact: true }).click(); await quiet(p);
	say(same(await one(), { count: 2, step: ['2*w', '0 um'], input: 'tooth' }) && (await ops()) === n + 1, 'Repeat makes two copies in one step', await one());
	await pane(p, 'Settings');
	say((await field('step').locator('input').count()) === 2 && (await field('input').count()) === 1, 'the form asks for the shape, the count and two components', await field('step').locator('input').count());
	await type(field('count').locator('input').first(), '5'); await type(field('step').locator('input').first(), 'w + 1 um'); await p.waitForTimeout(500);
	say((await bodies()).filter((x) => x.startsWith('dom:array1.')).length === 5, 'five copies are drawn', await bodies());
	await shot(p, 'array-form');
	await pane(p, 'Graphics'); await p.waitForTimeout(500);
	const hd = p.locator('.gfx rect.hd');
	say((await hd.count()) === 1, 'the array has one handle, on its second copy', await hd.count());
	say(/x follows/.test((await hd.getAttribute('data-tip')) ?? ''), 'a formula in the step is not dragged, and it says so', await hd.getAttribute('data-tip'));
	await pane(p, 'Settings'); await type(field('step').locator('input').first(), '7 um'); await pane(p, 'Graphics'); await p.waitForTimeout(500);
	const b = (await hd.boundingBox())!, k = await ops(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2 + 9, b.y + b.height / 2, { steps: 4 }); await p.waitForTimeout(150); await shot(p, 'array-handle'); await p.mouse.up(); await quiet(p);
	say((await ops()) === k + 1 && Number(/^[\d.]+/.exec((await one()).step[0])![0]) > 7 && /^0 /.test((await one()).step[1]), 'the handle changes the step in one step', (await one()).step);
	// a selection of one copy, then of all
	await session(p, (s) => s.model.apply([{ op: 'add', path: '/materials/-', value: { id: 'm9', select: ['dom:array1.3'] } }], 'a material')); await quiet(p);
	await select(p, '/materials/' + ((await session(p, (s) => s.model.data.materials.length)) as number - 1)); await pane(p, 'Settings');
	const tags = () => p.locator('.sf .part .nm').allInnerTexts();
	say(same(await tags(), ['array1, copy 3']), 'one copy reads as a copy', await tags()); await shot(p, 'array-one');
	await p.locator('.sf select.more').selectOption({ label: 'All copies of array1' }); await quiet(p);
	say(same(await tags(), ['array1, all copies']), 'and all copies are one choice away', await tags());
	await p.close();
}
if (!only || only === 'import') {
	const p = await open(FLAT(PLATE)), ops = () => session(p, (s) => s.model.ops.length) as Promise<number>, dlg = p.getByRole('dialog', { name: 'Import outline' }), file = (n: string) => ({ name: n, mimeType: 'text/plain', buffer: readFileSync(new URL(`../test/outline-files/${n}`, import.meta.url)) });
	const start = async () => { await select(p, '/geometry'); await pane(p, 'Settings'); await p.locator('.set .adds').getByRole('button', { name: 'Import outline' }).click(); await dlg.waitFor(); }, go = dlg.getByRole('button', { name: /^Import/ }).last(), unit = dlg.getByLabel('Unit of the numbers'), n = await ops();
	await start();
	await dlg.locator('textarea').fill('0\t0\n10\t0\n10\t<img src=x onerror=alert(1)>'); await p.waitForTimeout(250);
	say((await go.isDisabled()) && (await unit.inputValue()) === '', 'without a unit nothing is taken', await unit.inputValue());
	await unit.selectOption('um'); await p.waitForTimeout(300);
	say((await dlg.locator('img').count()) === 0 && /Line 3.*<img/s.test(await dlg.innerText()) && (await go.isDisabled()), 'a faulty line is cited as text, not as markup', await dlg.innerText());
	await shot(p, 'import-fault');
	await dlg.locator('textarea').fill('x;y\n0;0\n10,5;0\n10,5;2\n0;2'); await p.waitForTimeout(300);
	say((await dlg.locator('svg[role=img] path').count()) === 1, 'the preview shows the outline', await dlg.innerText());
	await p.keyboard.press('Escape'); await p.waitForTimeout(100);
	say((await dlg.count()) === 0 && (await ops()) === n, 'Esc leaves without a trace');
	// many outlines: a short list with a count, too many are refused
	const squares = (m: number) => Array.from({ length: m }, (_, i) => `M${3 * (i % 25)} ${3 * Math.floor(i / 25)}h2v2h-2z`).join('');
	await start(); await dlg.locator('textarea').fill(squares(500)); await unit.selectOption('um'); await p.waitForTimeout(900);
	say((await dlg.locator('.o').count()) === 30 && /and 470 more/.test(await dlg.innerText()) && (await go.isEnabled()), '500 outlines: a short list and the rest counted', await dlg.locator('.o').count());
	await dlg.locator('textarea').fill(squares(501)); await p.waitForTimeout(500);
	say(/501 outlines, at most 500/.test(await dlg.innerText()) && (await go.isDisabled()), 'more are refused with the reason', (await dlg.innerText()).slice(0, 300)); await shot(p, 'import-many');
	await p.keyboard.press('Escape');
	for (const [name, shapes, note] of [['drawing-program.svg', 3, /text: 1 not read/], ['cad-program.dxf', 5, /its unit is mm/], ['layout-program.dxf', 2, /DXF, /]] as const) {
		const was = await ops(), had = (await features(p)).length;
		await start(); await dlg.locator('input[type=file]').setInputFiles(file(name));
		say((await unit.inputValue()) === '' && (await go.isDisabled()), `${name}: the unit is asked`);
		await unit.selectOption('um'); await p.waitForTimeout(350);
		say(note.test(await dlg.innerText()), `${name}: says what was left and noted`, await dlg.innerText());
		await shot(p, `import-${name.split('-')[0]}`);
		await go.click(); await dlg.waitFor({ state: 'detached' }); await quiet(p);
		say((await features(p)).length === had + shapes && (await ops()) === was + 1, `${name}: ${shapes} shapes in one step`, [(await features(p)).length - had, (await ops()) - was]);
		await p.waitForTimeout(400); await shot(p, `imported-${name.split('-')[0]}`); await undo(p);
		say((await features(p)).length === had, `${name}: one Undo takes it back`);
	}
	await p.close();
}
if (!only || only === 'menu') {
	const row = (p: Page, at: string) => p.locator(`[role=tree] [data-row="${at}"]`), menu = (p: Page) => p.locator('.menu[role=menu]').first(), item = (p: Page, name: string) => menu(p).getByRole('menuitem', { name, exact: true });
	const TOOLS = [['Outline', 'line'], ['Rectangle', 'rect'], ['Circle', 'circle']] as const;
	const inside = (p: Page) => menu(p).evaluate((m) => { const q = m.getBoundingClientRect(); return q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight; });
	const mode = (p: Page) => p.evaluate(() => (window as any).__ampWorkbench.mode), setMode = (p: Page, m: string) => p.evaluate((x) => (window as any).__ampWorkbench.setMode(x), m);
	const p = await open(FLAT(PLATE));
	for (const from of ['+ of the tree', 'right-click menu', 'settings'] as const) for (const [name, tool] of TOOLS) {
		await setMode(p, 'mesh');
		if (from === 'settings') { await select(p, '/geometry'); await pane(p, 'Settings'); await p.locator('.set .adds').getByRole('button', { name, exact: true }).click(); }
		else {
			await pane(p, 'Model');
			const r = row(p, '/geometry');
			if (from === '+ of the tree') await r.locator('button.add').click(); else if (phone) { await r.locator('.lab').click(); await pane(p, 'Model'); await r.locator('button.dots').click(); } else await r.click({ button: 'right' });
			if (tool === 'line') { say(await inside(p), `${from}: the menu is inside the window`); await shot(p, from === '+ of the tree' ? 'menu-add' : 'menu-right'); }
			await item(p, name).click();
		}
		await p.waitForTimeout(250);
		say((await D(p, (d) => d.tool)) === tool && (await mode(p)) === 'geometry' && (await p.locator('.gfx .host').first().isVisible()), `${name} from ${from}: the tool is on, in the geometry`, [await D(p, (d) => d.tool), await mode(p)]);
		if (from === '+ of the tree' && tool === 'line') await shot(p, 'menu-tool');
		const n = (await features(p)).length, at = await spot(p);
		for (const q of tool === 'line' ? [[-15, 8], [-9, 8], [-9, 11], [-15, 8]] : [[4, 7.5], [9, 11]]) await tap(p, at(q[0]!, q[1]!));
		await quiet(p);
		const f = await features(p);
		say(f.length === n + 1 && f.at(-1)!.type === { line: 'polygon', rect: 'rect', circle: 'circle' }[tool], `${name} from ${from}: a shape is drawn`, f.slice(n));
		await D(p, (d) => d.stop()); await undo(p);
	}
	// every way to open it, and its end within reach
	await pane(p, 'Model');
	const g = row(p, '/geometry'), first = async () => (await menu(p).locator('[role=menuitem]').first().innerText()).trim();
	const ways: Array<[string, () => Promise<void>]> = [['key', async () => { await select(p, '/geometry'); await pane(p, 'Model'); await p.locator('[role=tree]').focus(); await p.keyboard.press('Shift+F10'); }]];
	if (phone) ways.push(['long press', async () => { const q = (await g.locator('.lab').boundingBox())!, o = { pointerType: 'touch', bubbles: true, clientX: q.x + 5, clientY: q.y + 5 }; await g.dispatchEvent('pointerdown', o); await p.waitForTimeout(650); await g.dispatchEvent('pointerup', o); }]);
	for (const [name, go] of ways) {
		await go(); await p.waitForTimeout(150);
		if (!(await menu(p).count())) { say(false, `by ${name}: no menu`, await p.evaluate(() => [document.activeElement?.outerHTML.slice(0, 160), document.querySelector('[role=treeitem][aria-selected=true]')?.getAttribute('data-row'), document.querySelector('.mob button.on')?.textContent])); await shot(p, 'menu-none'); continue; }
		say((await first()) === 'Outline' && (await inside(p)), `by ${name}: the entries stand in the menu itself`, await menu(p).innerText().catch(() => 'no menu'));
		await p.keyboard.press('End'); await p.waitForTimeout(80);
		say(await p.evaluate(() => { const e = document.activeElement!, q = e.getBoundingClientRect(), m = e.closest('.menu')?.getBoundingClientRect(); return !!m && q.top >= m.top - 1 && q.bottom <= m.bottom + 1 && e.textContent!.includes('Delete'); }), `by ${name}: its last entry is reached`);
		await p.keyboard.press('Escape'); await p.waitForTimeout(80);
	}
	// the longest one scrolls
	await pane(p, 'Model'); await row(p, '/results').scrollIntoViewIfNeeded(); await select(p, '/results'); await pane(p, 'Model'); await p.locator('[role=tree]').focus(); await p.keyboard.press('Shift+F10'); await p.waitForTimeout(150);
	const long = await menu(p).evaluate((m) => ({ all: m.scrollHeight, seen: m.clientHeight, end: ((m.scrollTop = 1e6), m.scrollTop + m.clientHeight >= m.scrollHeight - 1) }));
	say((await inside(p)) && long.end && /^Datasets/.test(await menu(p).innerText()) && long.all > 700, 'the menu of Results is inside the window to its end', long); await menu(p).evaluate((m) => { m.scrollTop = 0; }); await shot(p, 'menu-results');
	await p.keyboard.press('Escape'); await p.close();
	// a body of boxes takes no drawn shape
	const b = await open(FLAT('\n    - { id: b1, type: box, settings: { size: [X, X, h], center: [0 um, 0 um, 0 um] } }').replace('dim: 2', 'dim: 3'));
	await pane(b, 'Model'); await row(b, '/geometry').locator('button.add').click();
	for (const [name] of TOOLS) say((await item(b, name).getAttribute('aria-disabled')) === 'true', `${name} is grey for a model of boxes`);
	await item(b, 'Outline').hover(); await b.waitForTimeout(500); await shot(b, 'menu-boxes'); await b.keyboard.press('Escape');
	await pane(b, 'Graphics');
	const db = b.locator('.gfx .bars').getByRole('button', { name: 'Draw', exact: true }); if (await db.count()) await db.click();
	say(await b.locator('.gfx .bars, .popbox').getByRole('button', { name: 'Draw a rectangle', exact: true }).first().isDisabled(), 'and so is the button of the toolbar');
	await b.close();
	// tools at the results and at the studies
	const k = await ctx.newPage(); k.on('pageerror', (e) => say(false, 'no error on the page', String(e.stack).slice(0, 500)));
	await k.goto(`${origin}/workbench?sim=kirsch-plate`); await k.waitForFunction(() => (window as any).__ampWorkbench?.session?.mesh, null, { timeout: 120000 }); await k.waitForTimeout(800);
	const count = (sec: string) => k.evaluate((x) => ((window as any).__ampWorkbench.session.model.data.results?.[x] ?? []).length, sec) as Promise<number>;
	const pick = async (at: string, name: string) => { await pane(k, 'Model'); const r = row(k, at); await r.scrollIntoViewIfNeeded(); if (phone) { await r.locator('.lab').click(); await pane(k, 'Model'); await r.locator('button.dots').click(); } else await r.click({ button: 'right' }); await k.waitForTimeout(100); const no = await item(k, name).getAttribute('aria-disabled'); if (no === 'true') { const t = await item(k, name).getAttribute('data-tip'); await k.keyboard.press('Escape'); return t ?? 'grey'; } await item(k, name).click(); await k.waitForTimeout(300); return ''; };
	say(/not computed/.test(await pick('/results/plots', 'Save the quick view')) && /not computed/.test(await pick('/results/evaluations', 'Pin the clicked points')), 'before the solve they say why they do nothing');
	for (const [name, ends] of [['Draw a cut line', 2], ['Click a cut point', 1]] as const) {
		const n = await count('datasets'), no = await pick('/results/datasets', name), c = (await k.locator('.gfx .host').first().boundingBox())!, X = c.x + c.width * (ends === 2 ? 0.7 : 0.3), Y = c.y + c.height * 0.4;
		if (ends === 2) { await k.mouse.move(X, Y); await k.mouse.down(); await k.mouse.move(X + 40, Y - 30, { steps: 4 }); await k.mouse.up(); } else await k.mouse.click(X, Y);
		await quiet(k);
		say(!no && (await count('datasets')) > n, `${name}: a dataset from the menu of Datasets`, [no, n, await count('datasets')]);
	}
	const swept = await pick('/studies', 'parametric');
	say(/first/.test(swept) || (await k.locator('.sweepbox .ax select').first().evaluate((e) => e === document.activeElement).catch(() => false)), 'parametric opens the form of the sweep', swept);
	await shot(k, 'menu-sweep');
	await k.evaluate(() => (window as any).__ampWorkbench.session.compute()); await k.waitForFunction(() => { const s = (window as any).__ampWorkbench.session; return s.solution && !s.staleSolution && !s.busy; }, null, { timeout: 120000 }); await k.waitForTimeout(800);
	await setMode(k, 'results');
	let no = await pick('/results/plots', 'Save the quick view');
	if (/saved already/.test(no)) { say(true, 'a shown plot group is not saved twice'); await pane(k, 'Graphics'); await k.getByLabel('Plot', { exact: true }).selectOption(''); await k.waitForTimeout(400); }
	const plots = await count('plots'); await setMode(k, 'geometry'); await k.waitForTimeout(200); no = await pick('/results/plots', 'Save the quick view'); await quiet(k);
	say(!no && (await count('plots')) === plots + 1, 'the quick view is saved from the menu of Plots', [no, plots, await count('plots')]);
	await setMode(k, 'results'); await k.waitForTimeout(400); await pane(k, 'Graphics');
	const c = (await k.locator('.gfx .host').first().boundingBox())!; await k.mouse.click(c.x + c.width * 0.3, c.y + c.height * 0.6); await k.waitForTimeout(500);
	const ev = await count('evaluations'); no = await pick('/results/evaluations', 'Pin the clicked points'); await quiet(k);
	say(!no && (await count('evaluations')) === ev + 1, 'clicked points are pinned from the menu of Evaluations', [no, ev, await count('evaluations')]);
	await k.close();
}
console.log(bad ? `${bad} failed` : 'PASS');
await browser.close();
process.exit(bad ? 1 : 0);
