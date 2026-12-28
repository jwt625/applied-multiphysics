// SPDX-License-Identifier: GPL-3.0-or-later
// Builds a model of sims/ in the workbench from an empty page, only by clicks and typing in the visible controls, the way
// a visitor does: New, parameter table, + in the tree, the fields of Settings, Compute. No YAML tab. Then solves it,
// compares with the original solved in the same page, and prints the number of steps (one click, one choice or one typed
// value each; a list typed as code is counted apart). Run by hand, not in CI: it takes minutes.
//   node scripts/build-by-hand.ts <origin> <hot-arm-actuator|si-grating-coupler-2d|beam-with-blocks-bands>
//        [--width 1440] [--out <dir for pictures>] [--cdp <address of a running browser>]
// <origin>: a dev server, or a build made with VITE_AMP_HOOKS=1. Halfway the page is reloaded; nothing may be lost.
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { chromium, type Locator } from 'playwright-core';
import { parseYaml, resolveQuantity } from '@amp/spec';

type O = Record<string, any>;
const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? '' : args.splice(i, 2)[1]!; };
const width = Number(opt('width') || 1440), out = opt('out'), cdp = opt('cdp');
const [origin, id] = args as [string, string];

/** what a visitor picks in New, and how many steps the build may take */
const CASES: Record<string, { space: string; physics: string[]; study: string; max: number; basis: [string, string] }> = {
	'hot-arm-actuator': { space: '3D', physics: ['currents', 'heat', 'elastic'], study: 'Steady state', max: 300, basis: ['benchmark', 'VM223 input listing'] },
	'si-grating-coupler-2d': { space: '2D', physics: ['emw-2d'], study: 'Frequency response', max: 340, basis: ['paper', 'Taillaert 2006, Fig. 2'] },
	'beam-with-blocks-bands': { space: '3D', physics: ['elastic'], study: 'Eigenmodes', max: 210, basis: ['user', ''] }
};
const SHORT: Record<string, string> = { currents: 'Currents', heat: 'Heat', elastic: 'Solid', 'emw-2d': 'Driven EM' };
const RESULT: Record<string, string> = { solution: 'Solution', cutpoint: 'Cut Point', cutline: 'Cut Line', cutplane: 'Cut Plane', edge: 'Edge', revolve: 'Revolution', mirror: 'Mirror', array: 'Array', join: 'Join', group: 'Evaluation Group', table: 'Table', point: 'Point Evaluation', global: 'Global Evaluation', integral: 'Integration', plot3d: '3D Plot Group', plot2d: '2D Plot Group', plot1d: '1D Plot Group', surface: 'Surface', deformation: 'Deformation', tablegraph: 'Table Graph', linegraph: 'Line Graph', pointgraph: 'Point Graph', slice: 'Slice', contour: 'Contour' };
const c = CASES[id];
if (!c) { console.error(`usage: build-by-hand.ts <origin> <${Object.keys(CASES).join('|')}>`); process.exit(2); }
const target = parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')).data as O;
if (out) mkdirSync(out, { recursive: true });

function shell(): string {
	const root = `${process.env.HOME}/Library/Caches/ms-playwright`, v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!;
	const d = readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome-headless'))!;
	return `${root}/${v}/${d}/chrome-headless-shell`;
}
const browser = cdp ? await chromium.connectOverCDP(cdp) : await chromium.launch({ executablePath: process.env.AMP_CHROMIUM || shell(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, ...(width < 600 ? { hasTouch: true } : {}) });
const p = await ctx.newPage();
const errors: string[] = [];
p.on('pageerror', (e) => errors.push(String(e.stack).slice(0, 600)));

const steps = { click: 0, typed: 0, code: 0, chars: 0 };
const trail: string[] = [];
let shots = 0;
const shot = async (name: string) => { if (out) await p.screenshot({ path: `${out}/${id}-${width}-${String(++shots).padStart(2, '0')}-${name}.png` }); };
async function act(kind: 'click' | 'typed' | 'code', what: string, f: () => Promise<unknown>): Promise<void> {
	steps[kind]++;
	trail.push(what);
	try { await f(); } catch (e) { await shot('failed'); throw new Error(`${what}: ${(e as Error).message.split('\n').slice(0, 3).join(' ')}\nbefore it: ${trail.slice(-6).join(' > ')}`); }
	await p.waitForFunction(() => !(window as any).__ampWorkbench?.session?.model.waiting);
}
const click = (l: Locator, what: string) => act('click', what, () => l.click({ timeout: 8000 }));
const type = (l: Locator, v: string, what: string, code = false) => { if (code) steps.chars += v.length; return act(code ? 'code' : 'typed', `${what} = ${v.slice(0, 40)}`, async () => { await l.click({ timeout: 8000 }); await l.fill(v); await l.press('Enter'); }); };
const session = <T>(f: (s: any) => T): Promise<T> => p.evaluate(`(${f.toString()})(window.__ampWorkbench.session)`) as Promise<T>;
const data = () => session((s) => JSON.parse(JSON.stringify(s.model.data))) as Promise<O>;

// ---------- the tree
/** below 600 px one pane shows at a time */
async function pane(name: string): Promise<void> {
	const tab = p.locator('.mob button', { hasText: name });
	if (width < 600 && (await tab.getAttribute('aria-pressed')) !== 'true') await click(tab, `pane ${name}`);
}
const row = (ptr: string) => p.locator(`[role=tree].tree [data-row="${ptr}"]`);
async function show(ptr: string): Promise<Locator> {
	await pane('Model');
	const parts = ptr.split('/').slice(1);
	for (let i = 1; i < parts.length; i++) {
		const r = row(`/${parts.slice(0, i).join('/')}`);
		if ((await r.count()) && (await r.getAttribute('aria-expanded')) === 'false') await click(r.locator('button.tw'), `unfold ${parts[i - 1]}`);
	}
	return row(ptr);
}
const node = async (ptr: string) => { const r = await show(ptr); await click(r.locator('.lab'), `node ${ptr}`); await pane('Settings'); };
async function pick(entry: string) {
	const it = p.locator('[role=menuitem]').filter({ hasText: new RegExp(`^\\s*${entry}\\s*$`) }).first();
	await it.waitFor({ timeout: 4000 }).catch(async () => { throw new Error(`no entry "${entry}" among ${(await p.locator('[role=menuitem]').allInnerTexts()).join(', ')}`); });
	await click(it, `menu ${entry}`);
	await pane('Settings');
}
async function add(parent: string, entry: string) { const r = await show(parent); await click(r.locator('button.add'), `+ of ${parent}`); await pick(entry); }
/** the entry just filled in has its Duplicate button in Settings; another one is reached through its menu in the tree */
async function duplicate(ptr: string) {
	if ((await p.locator('.set .hdr .ptr').innerText()) === ptr) { await pane('Settings'); await click(p.locator('.set .acts').getByRole('button', { name: /^Duplicate/ }), `duplicate ${ptr}`); return; }
	const r = await show(ptr); await act('click', `menu of ${ptr}`, () => (width < 600 ? r.locator('button.dots').click() : r.locator('.lab').click({ button: 'right' }))); await pick('Duplicate');
}

// ---------- the fields of Settings
const field = (ptr: string) => p.locator(`.settings [data-pointer="${ptr}"]`).first();
async function reach(ptr: string): Promise<Locator> {
	const f = field(ptr);
	if (await f.count()) return f;
	const shut = p.locator('.set .gh[aria-expanded=false]').filter({ hasNotText: /In use|library values|sweep/ });
	for (let i = 0; i < 6 && (await shut.count()); i++) { await click(shut.first(), `open ${(await shut.first().innerText()).split('\n')[0]}`); if (await f.count()) return f; }
	throw new Error(`no field ${ptr}`);
}
const plain = (v: unknown): string => (v && typeof v === 'object' && 'value' in v ? `${Array.isArray((v as O).value) ? (v as O).value.join(', ') : (v as O).value} ${(v as O).unit ?? ''}`.trim() : String(v));
async function set(ptr: string, v: unknown, was?: unknown): Promise<void> {
	if (JSON.stringify(v) === JSON.stringify(was)) return;
	const f = await reach(ptr), what = ptr.split('/').slice(-2).join('.');
	if (!Array.isArray(v) && (await f.locator('select').count())) { await act('click', `${what} -> ${v}`, () => f.locator('select').first().selectOption(String(v))); return; }
	const boxes = f.locator('input'), n = await boxes.count(), deep = JSON.stringify(v).includes('[[') || (Array.isArray(v) ? v.some((x) => typeof x === 'object') : typeof v === 'object' && !('value' in (v as O)));
	if (Array.isArray(v) && !deep && n >= v.length && n > 1) { for (const [i, x] of v.entries()) if (JSON.stringify(x) !== JSON.stringify((was as unknown[] | undefined)?.[i])) await type(boxes.nth(i), plain(x), `${what}[${i}]`); return; }
	await type(boxes.first(), deep ? JSON.stringify(v) : Array.isArray(v) ? v.join(' ') : plain(v), what, deep);
}
/** all fields of an entry but its type, lists of entries and the look of a plot (`view`, set in the picture); `was`: what they hold already */
async function fill(ptr: string, want: O, was: O): Promise<void> {
	if (want.id !== was.id) await set(`${ptr}/id`, want.id);
	const leaf = async (at: string, w: O, h: O) => {
		for (const [k, v] of Object.entries(w)) {
			if (['id', 'type', 'bcs', 'items', 'override', 'view'].includes(k)) continue;
			if (k === 'settings') await leaf(`${at}/${k}`, v, (h?.[k] ?? {}) as O); else await set(`${at}/${k}`, v, h?.[k]);
		}
	};
	await leaf(ptr, want, was);
	// a duplicate brings settings this one does not have
	for (const k of Object.keys((was.settings ?? {}) as O)) if (!(k in ((want.settings ?? {}) as O))) await clear(`${ptr}/settings/${k}`);
}
async function clear(ptr: string): Promise<void> {
	const f = await reach(ptr);
	if (await f.locator('select').count()) await act('click', `${ptr} not set`, () => f.locator('select').first().selectOption('')); else await type(f.locator('input').first(), '', ptr);
}
const get = async (ptr: string): Promise<O> => { let d: any = await data(); for (const k of ptr.split('/').slice(1)) d = d?.[k]; return d as O; };
/** one more entry of a list: a duplicate of the last one of its type, or a new one */
async function entry(list: string, want: O, prev: O | undefined, label = want.type as string): Promise<string> {
	const now = ((await get(list)) ?? []) as unknown as O[];
	if (prev && now.length && now.at(-1)!.type === want.type && prev.id === now.at(-1)!.id) await duplicate(`${list}/${now.length - 1}`); else await add(list.replace(/\/(features|bcs|items)$/, ''), label);
	const after = (await get(list)) as unknown as O[], i = after.findIndex((x) => !now.some((y) => y.id === x.id));
	const ptr = `${list}/${i}`;
	await fill(ptr, want, after[i]!);
	return ptr;
}

// ---------- the build
await p.goto(`${origin}/workbench?sim=kirsch-plate`);
await p.waitForFunction(() => (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 120000 });
await click(p.getByRole('button', { name: /^New model/ }).first(), 'New model');
const dlg = p.locator('[role=dialog][aria-label="New model"]');
await act('typed', 'name', () => dlg.locator('input').first().fill(`${id} by hand`));
if (c.space !== '2D') await click(dlg.locator('.seg button', { hasText: c.space }), c.space);
for (const t of c.physics) await click(dlg.locator('button', { hasText: new RegExp(`^\\s*${SHORT[t]}\\s*$`) }).first(), SHORT[t]!);
const st = dlg.locator('button', { hasText: c.study });
if ((await st.getAttribute('aria-pressed')) !== 'true') await click(st, c.study);
await shot('new');
await click(dlg.locator('button.go'), 'Create');
await p.waitForFunction(() => location.search.startsWith('?own='), null, { timeout: 20000 });
await p.waitForTimeout(800);

if (width < 600) { await pane('Model'); await node('/params'); }
for (const [name, q] of Object.entries((target.params ?? {}) as Record<string, O>)) {
	const r = p.locator('.set [aria-label="New parameter"] input');
	await act('typed', `parameter ${name}`, async () => { await r.nth(0).fill(name); await r.nth(0).press('Enter'); });
	await act('typed', `${name} = ${plain(q)}`, async () => { await r.nth(1).fill(q.unit === '1' ? String(q.value) : plain(q)); await r.nth(1).press('Enter'); });
}
await shot('parameters');

let prev: O | undefined;
for (const f of target.geometry.features as O[]) { await entry('/geometry/features', f, prev); prev = f; }
await p.waitForTimeout(600); await shot('geometry');

for (const m of target.materials as O[]) {
	const ptr = await entry('/materials', { ...m }, undefined, 'Material'), at = (k: string) => p.locator(`.settings [data-prop="${k}"]`);
	for (const [k, v] of Object.entries((m.override ?? {}) as O)) {
		if (!(await at(k).count())) await act('click', `add ${k}`, () => p.getByRole('combobox', { name: 'Add a value' }).selectOption(k));
		await type(at(k).locator('input').first(), plain(v), `${ptr}.${k}`);
	}
	const many = Object.keys(m.override ?? {}).length > 1, k0 = Object.keys(m.override ?? {})[0];
	const box = many ? p.locator('.settings .mf .o') : at(k0!).locator('.orig');
	await act('click', `origin ${c.basis[0]}`, () => box.locator('select').selectOption(c.basis[0]));
	if (c.basis[1]) await type((many ? p.locator('.settings .mf .o') : box).locator('input'), c.basis[1], 'source');
	await shot('material');
}

// the page goes away in the middle, and everything is there again
const before = await session((s) => s.model.text);
await p.reload();
await p.waitForFunction(() => (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 120000 });
const kept = before === (await session((s) => s.model.text));
console.log(`after a reload: ${kept ? 'nothing lost' : 'CHANGED'}`);

for (const [i, ph] of (target.physics as O[]).entries()) {
	const ptr = `/physics/${i}`;
	await node(ptr);
	await fill(ptr, ph, await get(ptr));
	prev = undefined;
	for (const b of (ph.bcs ?? []) as O[]) { await entry(`${ptr}/bcs`, b, prev); prev = b; }
}
for (const [i, x] of ((target.couplings ?? []) as O[]).entries()) { await node(`/couplings/${i}`); await fill(`/couplings/${i}`, x, await get(`/couplings/${i}`)); }
await node('/mesh/size');
await fill('/mesh/size', { ...target.mesh.size }, await get('/mesh/size'));
for (const [i, r] of ((target.mesh.refine ?? []) as O[]).entries()) { await add('/mesh', 'Refinement'); await fill(`/mesh/refine/${i}`, r, await get(`/mesh/refine/${i}`)); }
await p.waitForTimeout(1500); await shot('physics');
for (const [i, x] of (target.studies as O[]).entries()) {
	if (x.type === 'parametric') { await sweep(x); continue; }
	if (i) await add('/studies', x.type); else await node('/studies/0');
	await fill(`/studies/${i}`, x, await get(`/studies/${i}`));
}
async function sweep(x: O) {
	const a = x.settings.sweep[0], vals = a.values as string[];
	await node('/studies');
	const sw = p.locator('.sw');
	await act('typed', 'sweep id', () => sw.locator('input').first().fill(x.id));
	await act('click', `sweep ${a.param}`, () => sw.locator('.ax select').first().selectOption(a.param));
	await click(sw.locator('button', { hasText: /^Range$/ }), 'Range');
	for (const [i, v] of [parseFloat(vals[0]!), parseFloat(vals.at(-1)!), vals.length].entries()) await act('typed', `range ${v}`, () => sw.locator('.rng input').nth(i).fill(String(v)));
	await click(sw.locator('button', { hasText: /^Add sweep$/ }), 'Add sweep');
}
await shot('studies');

const solved = async () => { await p.waitForTimeout(600); await p.waitForFunction(() => { const s = (window as any).__ampWorkbench.session; return !['solving', 'meshing'].includes(s.status); }, null, { timeout: 600000 }); await p.waitForTimeout(600); return session((s) => ({ status: s.status, error: s.error, notes: s.notes })) as Promise<O>; };
// the menus of the results follow from what was solved
await click(p.getByRole('button', { name: 'Compute', exact: true }), 'Compute');
await solved();
await shot('first-solve');

const R = target.results as O;
for (const k of ['datasets', 'evaluations', 'tables', 'plots']) for (const [i, x] of ((R[k] ?? []) as O[]).entries()) {
	const t = k === 'evaluations' ? 'group' : k === 'tables' ? 'table' : x.type, list = `/results/${k}`;
	const ptr = await entry(list, x, i && k === 'datasets' ? R[k][i - 1] : undefined, RESULT[t] ?? t);
	for (const [j, it] of ((x.items ?? []) as O[]).entries()) {
		const has = ((await get(`${ptr}/items`)) ?? []) as unknown as O[];
		// a new plot brings its first item
		if (has[j]) { await node(`${ptr}/items/${j}`); await fill(`${ptr}/items/${j}`, it, has[j]!); continue; }
		if (has[j - 1]?.type === it.type) await duplicate(`${ptr}/items/${j - 1}`); else await add(ptr, RESULT[it.type] ?? it.type);
		await fill(`${ptr}/items/${j}`, it, await get(`${ptr}/items/${j}`));
	}
}
await shot('results');

// ---------- what came out
const left = (await session((s) => s.model.parsed.issues.map((i: any) => `${i.dotted}: ${i.message}`))) as string[];
if (left.length) console.log('still open:', left);
/** a value as SI text, so that "40 um" and {value: 40, unit: um} are the same */
const si = (v0: any): string => {
	const v = v0 && typeof v0 === 'object' && !v0.unit ? v0.value : v0;
	 try { const q = resolveQuantity(v, new Map()); if (!q.na) return String(q.si); } catch { /* a formula, a name */ } return String(v).replace(/\s+/g, ''); };
function differ(a: any, b: any, at: string): string[] {
	if (a && b && typeof b === 'object' && !('value' in b) && typeof a === 'object' && !('value' in a)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !['view', 'description', 'range', ...(b[k]?.length > 2 && at.includes('/sweep/') ? ['values'] : [])].includes(k) && !(Array.isArray(a[k] ?? b[k]) && !(a[k] ?? b[k]).length)).flatMap((k) => differ(a[k], b[k], `${at}/${k}`));
	const plainA = Array.isArray(a?.value) ? a.value.map((x: number) => si({ value: x, unit: a.unit })).join() : Array.isArray(a) ? a.map(si).join() : si(a), plainB = Array.isArray(b?.value) ? b.value.map((x: number) => si({ value: x, unit: b.unit })).join() : Array.isArray(b) ? b.map(si).join() : si(b);
	return plainA === plainB ? [] : [`${at}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`];
}
const built = await data(), other = ['params', 'geometry', 'materials', 'physics', 'couplings', 'mesh', 'studies', 'results'].flatMap((k) => (k === 'geometry' || k === 'params' ? differ({ ...built[k], features: 0 }, { ...target[k], features: 0 }, k) : differ(built[k], target[k], k)));
if (other.length) console.log('other than the original:', other.slice(0, 12));
const total = steps.click + steps.typed + steps.code;
console.log(`${id} at ${width} px: ${total} steps (at most ${c.max}): ${steps.click} clicks and choices, ${steps.typed} typed values, ${steps.code} lists typed as code (${steps.chars} characters)`);
/** every study solved in turn, and the numbers of every table as the Table tab shows them */
async function tables(): Promise<Record<string, number[]>> {
	const got: Record<string, number[]> = {};
	for (const x of target.studies as O[]) {
		const sel = p.locator('select.study');
		if (await sel.count()) await sel.selectOption(x.id);
		await p.getByRole('button', { name: 'Compute', exact: true }).click();
		const r = await solved();
		if (r.status !== 'solved') throw new Error(`study ${x.id}: ${r.status} ${r.error ?? ''}`);
		await pane('Messages').catch(() => pane('Progress'));
		await p.locator('.bottom [role=tab]', { hasText: /^Table/ }).click();
		for (const t of (target.results.tables ?? []) as O[]) {
			await p.locator('.bottom [role=tab]').filter({ hasText: new RegExp(`^${t.id}$`) }).click();
			await p.waitForTimeout(1500);
			const cells = await p.locator('.bottom table.pt tbody td').allInnerTexts();
			got[`${x.id} ${t.id}`] = cells.filter((y) => /^\s*[-\u2212]?\d/.test(y)).map((y) => Number(y.replace('\u2212', '-')));
		}
	}
	return got;
}
const mine = await tables();
await shot('solved');
await p.goto(`${origin}/workbench?sim=${id}`);
await p.waitForFunction(() => (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 120000 });
const orig = await tables();
let far = 0, count = 0;
for (const [k, a] of Object.entries(mine)) {
	const b = orig[k] ?? [];
	console.log(`${k}: built ${a.slice(0, 8).join(' ')} | original ${b.slice(0, 8).join(' ')}`);
	if (a.length !== b.length) far = Infinity;
	a.forEach((v, i) => { count++; if (v !== b[i]) far = Math.max(far, Math.abs(v - b[i]!) / Math.abs(b[i]!)); });
}
// the same shapes in another order give another mesh, so the last digits may differ
const same = count > 0 && far < 3e-3;
console.log(`${count} numbers compared, largest difference ${(100 * far).toPrecision(2)} %`);
if (errors.length) console.log('page errors:', errors);
await ctx.close();
if (!cdp) await browser.close();
const ok = kept && same && !left.length && !errors.length && total <= c.max;
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
