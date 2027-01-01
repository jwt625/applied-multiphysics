// SPDX-License-Identifier: GPL-3.0-or-later
// Builds a model of sims/ in the workbench from a model without shapes and values, only by clicks and typing in the visible controls, the way
// a visitor does: a file, parameter table, + in the tree, the fields of Settings, Compute. No YAML tab. Then solves it,
// compares with the original solved in the same page, and prints the number of steps (one click, one choice or one typed
// value each; a list typed as code is counted apart). Run by hand, not in CI: it takes minutes.
// Bodies, faces and edges are clicked in the picture (or taken with "All" or "Same as"); no name of one is typed. A part
// behind others takes one more click per part in front of it.
//   node scripts/build-by-hand.ts <origin> <hot-arm-actuator|si-grating-coupler-2d|beam-with-blocks-bands|grating-array>
//        [--trail] [--made-names] [--width 1440] [--out <dir for pictures>] [--cdp <address of a running browser>]
// After the first solve "Keep as plot and table" makes the first plots and the table; they are changed into those of the
// original, and what it makes beyond them stays. --made-names: their names and labels stay too, instead of being typed.
// grating-array is the grating coupler from one groove that is repeated; at the end its 30 periods become 60 in one edit.
// <origin>: a dev server, or a build made with VITE_AMP_HOOKS=1. Halfway the page is reloaded; nothing may be lost.
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { chromium, type Locator } from 'playwright-core';
import { createOpLog, parseYaml, resolveQuantity } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { newModelPatch, newModelText, type Space } from '../src/lib/state/new-model.ts';
import { meaning } from '../src/lib/state/pick.ts';

type O = Record<string, any>;
const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? '' : args.splice(i, 2)[1]!; };
const width = Number(opt('width') || 1440), out = opt('out'), cdp = opt('cdp');
const madeNames = args.includes('--made-names') && args.splice(args.indexOf('--made-names'), 1).length > 0;
const list = args.includes('--trail') && args.splice(args.indexOf('--trail'), 1).length > 0;
const [origin, id] = args as [string, string];

/** what the model starts with, and how many steps the build may take; the choices of the start page are not among them */
const CASES: Record<string, { space: Space; physics: string[]; study: string; max: number; basis: [string, string]; /** not a model of sims/ */ file?: string }> = {
	'hot-arm-actuator': { space: '3d', physics: ['currents', 'heat', 'elastic'], study: 'stationary', max: 230, basis: ['benchmark', 'VM223 input listing'] },
	'si-grating-coupler-2d': { space: '2d', physics: ['emw-2d'], study: 'frequency', max: 340, basis: ['paper', 'Taillaert 2006, Fig. 2'] },
	'grating-array': { space: '2d', physics: ['emw-2d'], study: 'frequency', max: 340, basis: ['paper', 'Taillaert 2006, Fig. 2'], file: '../../../packages/geom/test/fixtures/grating-array.yaml' },
	'beam-with-blocks-bands': { space: '3d', physics: ['elastic'], study: 'eigen', max: 240, basis: ['user', ''] }
};
const RESULT: Record<string, string> = { solution: 'Solution', cutpoint: 'Cut Point', cutline: 'Cut Line', cutplane: 'Cut Plane', edge: 'Edge', revolve: 'Revolution', mirror: 'Mirror', array: 'Array', join: 'Join', group: 'Evaluation Group', table: 'Table', point: 'Point Evaluation', global: 'Global Evaluation', integral: 'Integration', plot3d: '3D Plot Group', plot2d: '2D Plot Group', plot1d: '1D Plot Group', surface: 'Surface', deformation: 'Deformation', tablegraph: 'Table Graph', linegraph: 'Line Graph', pointgraph: 'Point Graph', slice: 'Slice', contour: 'Contour' };
const c = CASES[id];
if (!c) { console.error(`usage: build-by-hand.ts <origin> <${Object.keys(CASES).join('|')}>`); process.exit(2); }
const source = readFileSync(new URL(c.file ?? `../../../sims/${id}.yaml`, import.meta.url), 'utf8'), target = parseYaml(source).data as O;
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
const session = <T = any>(f: (s: any) => T): Promise<T> => p.evaluate(`(${f.toString()})(window.__ampWorkbench.session)`) as Promise<T>;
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
	const it = p.locator('[role=menuitem]').filter({ hasText: new RegExp(`^\\s*${entry}\\s*$`) }).or(p.locator(`[role=menuitem][data-raw="${entry}"]`)).first();
	await it.waitFor({ timeout: 4000 }).catch(async () => { throw new Error(`no entry "${entry}" among ${(await p.locator('[role=menuitem]').allInnerTexts()).join(', ')}`); });
	await click(it, `menu ${entry}`);
	// a new or copied entry with a selection starts with it, in the picture
	await p.waitForTimeout(150);
	if (!(await picking())) await pane('Settings');
}
async function add(parent: string, entry: string) { const r = await show(parent); await click(r.locator('button.add'), `+ of ${parent}`); await pick(entry); }
/** the entry just filled in has its Duplicate button in Settings; another one is reached through its menu in the tree */
async function duplicate(ptr: string) {
	if ((await p.locator('.set .hdr').getAttribute('data-at')) === ptr) { await pane('Settings'); await click(p.locator('.set .acts').getByRole('button', { name: /^Duplicate/ }), `duplicate ${ptr}`); await p.waitForTimeout(150); return; }
	const r = await show(ptr); await act('click', `menu of ${ptr}`, () => (width < 600 ? r.locator('button.dots').click() : r.locator('.lab').click({ button: 'right' }))); await pick('Duplicate');
}

// ---------- the fields of Settings
const field = (ptr: string) => p.locator(`.settings [data-pointer="${ptr}"]`).first();
async function reach(ptr: string): Promise<Locator> {
	const f = field(ptr);
	if (await f.count()) return f;
	const shut = p.locator('.set .gh[aria-expanded=false]').filter({ hasNotText: /In use|library values|sweep/ });
	const key = ptr.split('/').at(-1)!, says = shut.filter({ hasText: new RegExp(`\\b${key}\\b`) });
	for (let i = 0; i < 6 && (await shut.count()); i++) { const g = (await says.count()) ? says.first() : shut.first(); await click(g, `open ${(await g.innerText()).split('\n')[0]}`); if (await f.count()) return f; }
	throw new Error(`no field ${ptr}`);
}
const plain = (v: unknown): string => (v && typeof v === 'object' && 'value' in v ? `${Array.isArray((v as O).value) ? (v as O).value.join(', ') : (v as O).value} ${(v as O).unit ?? ''}`.trim() : String(v));
async function set(ptr: string, v: unknown, was?: unknown): Promise<void> {
	if (JSON.stringify(v) === JSON.stringify(was)) return;
	if (ptr.endsWith('/select')) { await choose(ptr, v as string[]); return; }
	const f = await reach(ptr), what = ptr.split('/').slice(-2).join('.');
	if (!Array.isArray(v) && (await f.locator('select').count())) { await act('click', `${what} -> ${v}`, () => f.locator('select').first().selectOption({ value: String(v) })); return; }
	if (Array.isArray(v) && (await f.locator('.cells').count())) { await cells(f, v, what); return; }
	const boxes = f.locator('input'), n = await boxes.count(), deep = JSON.stringify(v).includes('[[') || (Array.isArray(v) ? v.some((x) => typeof x === 'object') : typeof v === 'object' && !('value' in (v as O)));
	if (Array.isArray(v) && !deep && n >= v.length && n > 1) { for (const [i, x] of v.entries()) if (JSON.stringify(x) !== JSON.stringify((was as unknown[] | undefined)?.[i])) await type(boxes.nth(i), plain(x), `${what}[${i}]`); return; }
	await type(boxes.first(), deep ? JSON.stringify(v) : Array.isArray(v) ? v.join(' ') : plain(v), what, deep);
}
/** A list in a table: up to four rows typed cell by cell (one step each), a longer one pasted as from a spreadsheet (one step). */
async function cells(f: Locator, rows: unknown[], what: string): Promise<void> {
	const keys = what.endsWith('layers') ? ['id', 'thickness', 'sketch', 'nz'] : what.endsWith('kPath') ? ['label', 'k'] : null;
	const text = rows.map((r) => (keys ? keys.map((k) => { const x = (r as O)[k]; return x === undefined ? '' : Array.isArray(x) ? x.join(' ') : plain(x); }) : (r as unknown[]).map(plain)));
	const at = (r: number, c: number) => f.locator(`[data-row="${r}"] input[data-col="${c}"]`);
	if (rows.length > 4) {
		await act('typed', `${what}: paste ${rows.length} rows`, async () => {
			await at(0, 0).click({ timeout: 8000 });
			await at(0, 0).evaluate((el, t) => { const d = new DataTransfer(); d.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text.map((l) => l.join('\t')).join('\n'));
		});
		return;
	}
	for (const [r, l] of text.entries()) for (const [c, t] of l.entries()) if (t) { await at(r, c).waitFor({ timeout: 4000 }); await type(at(r, c), t, `${what}[${r}].${keys?.[c] ?? c}`); }
	for (const [r, x] of rows.entries()) if (keys) for (const k of Object.keys(x as O)) if (!keys.includes(k)) throw new Error(`${what}[${r}].${k} has no column`);
}
/** all fields of an entry but its type, lists of entries and the look of a plot (`view`, set in the picture); `was`: what they hold already */
async function fill(ptr: string, want: O, was: O): Promise<void> {
	// the picture first when it asks for the parts
	if (Array.isArray(want.select) && (await picking())) { if (JSON.stringify(want.select) !== JSON.stringify(was.select)) { await set(`${ptr}/select`, want.select, was.select); was = { ...was, select: want.select }; } await done(); }
	if (want.id !== undefined && want.id !== was.id) await set(`${ptr}/id`, want.id);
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
	if (list.startsWith('/geometry/') && want.type === 'array' && prev && prev.id === want.settings.input && (await p.locator('.set .hdr').getAttribute('data-at')) === `${list}/${now.length - 1}`) { await click(p.locator('.set .acts').getByRole('button', { name: 'Repeat', exact: true }), `repeat ${prev.id}`); await p.waitForTimeout(150); await pane('Settings'); }
	else if (prev && now.length && now.at(-1)!.type === want.type && prev.id === now.at(-1)!.id) await duplicate(`${list}/${now.length - 1}`); else await add(list.replace(/\/(features|bcs|items)$/, ''), label);
	const after = (await get(list)) as unknown as O[], i = after.findIndex((x) => !now.some((y) => y.id === x.id));
	const ptr = `${list}/${i}`;
	await fill(ptr, want, after[i]!);
	return ptr;
}

// ---------- bodies, faces and edges in the picture
const picking = () => p.evaluate(() => !!(window as any).__ampWorkbench?.picking?.at) as Promise<boolean>;
/** on a phone the picture gives way to the settings again */
async function done(): Promise<void> { if (width < 600 && (await p.locator('.pick button.go').isVisible())) await click(p.locator('.pick button.go'), 'Done'); }
interface Spot { x: number; y: number; depth: number }
/** Where to click for a part, and how many others lie in front of it there: what a visitor sees by looking, found here by
 *  trying the middle of its elements. These tries do not reach the model. */
async function spots(level: 'dom' | 'bnd', ids: string[]): Promise<Record<string, Spot | null>> {
	await p.evaluate(() => {
		const w = window as any, v = w.__ampWorkbench.picking.view;
		w.__look = { got: null, px: 0 };
		v.click = (ids: string[], e: any) => { w.__look.got = { ids, e }; };
		const q = v.pointer2; w.__look.q = q; v.pointer2 = (e: any) => { if (e.px) w.__look.px = e.px; q(e); };
	});
	const canvas = (await p.locator('.gfx .host canvas, .gfx canvas').first().boundingBox())!;
	const look = async (x: number, y: number): Promise<{ ids: string[]; at: [number, number] } | null> => {
		if (!(await p.evaluate(([a, b]) => !!document.elementFromPoint(a!, b!)?.closest('.gfx') && !document.elementFromPoint(a!, b!)!.closest('button, .pick, select, .foot span'), [x, y]))) return null;
		await p.evaluate(() => { (window as any).__look.got = null; });
		await p.mouse.click(x, y);
		await p.waitForFunction(() => (window as any).__look.got, null, { timeout: 1500 }).catch(() => {});
		return p.evaluate(() => { const g = (window as any).__look.got; return g && { ids: g.ids, at: [g.e.x, g.e.y] }; }) as Promise<{ ids: string[]; at: [number, number] } | null>;
	};
	const x0 = canvas.x + canvas.width / 2, y0 = canvas.y + canvas.height / 2, first = await look(x0, y0);
	if (!first) throw new Error('the picture does not answer');
	await p.evaluate(() => { const w = (window as any).__look; w.first = w.got.e; });
	const out: Record<string, Spot | null> = {};
	for (const id of ids) {
		const pts = (await p.evaluate(({ id, level, at, x0, y0 }) => {
			const w = window as any, m = w.__ampWorkbench.session.mesh, dim = m.dim, g = w.__look.first, E = level === 'dom' ? m.entities.domains : m.entities.boundaries;
			const S = level === 'dom' ? m.cells : m.facets, of = level === 'dom' ? S.domain ?? S.dom ?? S.of : S.boundary, k = E.findIndex((e: any) => e.id === id), per = S.conn.length / of.length, mid: number[][] = [], ns: number[][] = [], view = w.__ampWorkbench.picking.view;
			for (let i = 0; i < of.length; i++) if (of[i] === k) { const c = [0, 0, 0], n = Math.min(per, level === 'dom' ? dim + 1 : dim); for (let j = 0; j < n; j++) for (let d = 0; d < dim; d++) c[d]! += m.nodes[dim * S.conn[per * i + j] + d] / n; mid.push(c); ns.push(Array.from({ length: n }, (_, j) => S.conn[per * i + j])); }
			const some = mid.filter((_, i) => i % Math.max(1, Math.floor(mid.length / 24)) === 0);
			if (dim === 2) return some.map((c) => [x0 + (c[0]! / w.__look.px - at[0]!), y0 - (c[1]! / w.__look.px - at[1]!)]);
			return ns.filter((_, i) => i % Math.max(1, Math.floor(mid.length / 24)) === 0).map((q) => { const P = g.project(view.placed(q, { a: 1, b: 0, rot: null, off: [0, 0, 0] })) as Float32Array, mean = (k: number) => q.reduce((t, _, j) => t + P[3 * j + k]! / q.length, 0); return [x0 + mean(0) - at[0]!, y0 + mean(1) - at[1]!]; });
		}, { id, level, at: first.at, x0, y0 })) as number[][];
		let best: Spot | null = null;
		for (const [x, y] of pts) { const r = await look(x!, y!), d = r ? r.ids.indexOf(id) : -1; if (d >= 0 && (!best || d < best.depth)) best = { x: x!, y: y!, depth: d }; if (best?.depth === 0) break; }
		out[id] = best;
	}
	await p.evaluate(() => { const w = window as any, v = w.__ampWorkbench.picking.view; delete v.click; v.pointer2 = w.__look.q; });
	return out;
}
/** fill a selection: all, the same as another entry, all free faces of a body, or part by part */
async function choose(ptr: string, names: string[]): Promise<void> {
	// a name of a shape can stand for several drawn parts, and the picture stores the shortest one that lasts
	const table = await session((s) => s.mesh.entities), parts = (a: readonly string[]) => [...new Set([...meaning(table as never, a).values()].flat())];
	const want = parts(names), at = ptr.slice(0, -'/select'.length), same = (a: readonly string[]) => { const b = parts(a); return b.length === want.length && b.every((x) => want.includes(x)); };
	const all = (await session((s) => s.mesh.entities.domains.map((d: any) => d.id))) as string[];
	const check = async () => { await p.waitForTimeout(100); await p.waitForFunction(() => !(window as any).__ampWorkbench?.session?.model.waiting); const got = ((await get(at)).select ?? []) as string[]; if (!same(got)) throw new Error(`${at}: picked ${got.join(' ')} instead of ${want.join(" ")}\nbefore it: ${trail.slice(-14).join(" > ")}`); };
	const menu = async (o: RegExp, what: string) => {
		await pane('Settings');
		const sel = (await reach(ptr)).locator('select.more'), v = await sel.locator('option').filter({ hasText: o }).first().getAttribute('value');
		await act('click', what, () => sel.selectOption(v!));
		await check();
	};
	if (same(all)) return menu(/^All /, `all bodies for ${at}`);
	// "Same as" replaces the list in one choice; worth it from two clicks on
	const d = await data(), others = [...(d.materials ?? []), ...((d.physics ?? []) as O[]).flatMap((x) => (x.bcs ?? []).map((b: O) => ({ id: `${b.id} of ${x.id}`, select: b.select })))] as O[];
	const twin = others.find((x) => Array.isArray(x.select) && x.select.length && same(x.select));
	if (twin && want.length > 1) return menu(new RegExp(`Same as (material )?${twin.id} `), `same as ${twin.id} for ${at}`);
	if (!(await picking())) { await pane('Settings'); await click((await reach(ptr)).getByRole('button', { name: /^Pick in the picture/ }), `pick for ${at}`); }
	const level = want[0]!.startsWith('dom:') ? 'dom' : 'bnd', left = new Set(want);
	// a refinement takes bodies, faces, edges or points
	if ((await p.evaluate(() => (window as any).__ampWorkbench.picking.kind)) !== level) await click(p.locator('.pick').getByRole('button', { name: level === 'dom' ? /^Bod/ : /^(Faces|Edges)(?! of)/ }).first(), level === 'dom' ? 'bodies' : 'faces');
	const tap = async (s: Spot, what: string) => { for (let i = 0; i <= s.depth; i++) { await act('click', `${what}${i ? ` (behind, ${i})` : ''}`, () => p.mouse.click(s.x, s.y)); await p.waitForTimeout(60); await p.waitForFunction(() => { const w = (window as any).__ampWorkbench; return !w.session.model.waiting && w.picking.view.ents; }); } };
	// a new place for every part: the same place twice means the part behind
	if (level === 'bnd') {
		const of = (await p.evaluate(() => { const k = (window as any).__ampWorkbench.picking, m = (window as any).__ampWorkbench.session.mesh, b = k.byBody, r = {} as Record<string, string[]>; if (m.dim === 2) return r; k.byBody = true; for (const x of m.entities.domains) r[x.id] = k.parts(x.id); k.byBody = b; k.note = ''; return r; })) as Record<string, string[]>;
		const whole = Object.entries(of).filter(([, f]) => f.length > 1 && f.every((x) => left.has(x)));
		if (whole.reduce((n, [, f]) => n + f.length - 1, 0) > 2) {
			await click(p.locator('.pick').getByRole('button', { name: /of a body/ }), 'faces of a body');
			const S = await spots('dom', whole.map(([b]) => b));
			for (const [b, f] of whole) if (S[b]) { await tap(S[b]!, `faces of ${b}`); f.forEach((x) => left.delete(x)); }
			if (left.size) await click(p.locator('.pick').getByRole('button', { name: /^(Faces|Edges)(?! of)/ }), 'single faces');
		}
	}
	let S = await spots(level, [...left]);
	// parts on the far side: turning the picture is one step, a second click on each of them is one each
	const behind = Object.values(S).reduce((n, x) => n + (x?.depth ?? 9), 0);
	if (behind > 1) {
		const c = (await p.locator('.gfx canvas').first().boundingBox())!, x = c.x + 60, y = c.y + c.height / 2, turn = async (dy: number) => { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + dy / 2, { steps: 4 }); await p.mouse.move(x, y + dy, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(1500); };
		await turn(-260);
		const T = await spots(level, [...left]), b = Object.values(T).reduce((n, q) => n + (q?.depth ?? 9), 0);
		if (b + 1 < behind) { await act('click', 'turn the picture', async () => {}); S = T; } else { await turn(260); S = await spots(level, [...left]); }
	}
	for (const x of left) { if (!S[x]) throw new Error(`${x} is nowhere to be clicked`); await tap(S[x]!, `click ${x}`); }
	await check();
}

// ---------- the build
await p.goto(`${origin}/workbench?sim=kirsch-plate`);
await p.waitForFunction(() => (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 120000 });
await click(p.getByRole('button', { name: /^New model/ }).first(), 'New model');
await p.locator('main.start .tile').first().waitFor({ timeout: 30000 });
// the start page gives every model a shape and values; here all of them are made by hand, so a model without any is opened
const reg = physicsRegistry(), bare = await createOpLog(newModelText(c.space, 'By hand'), { registry: reg });
await bare.apply(newModelPatch(bare.data, reg, { physics: c.physics, couplings: ((target.couplings ?? []) as O[]).map((x) => String(x.type)), study: c.study }), { actor: 'user', reason: 'new model' });
await act('click', 'open a file', () => p.locator('main.start input[type=file]').setInputFiles({ name: 'by-hand.yaml', mimeType: 'application/yaml', buffer: Buffer.from(bare.text) }));
await p.waitForFunction(() => location.search.startsWith('?own=') && (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 60000 });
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
await p.waitForFunction(() => { const s = (window as any).__ampWorkbench?.session; return s?.model.parsed && s.mesh; }, null, { timeout: 120000 });
const kept = before === (await session((s) => s.model.text));
// bodies and faces are picked in the picture: it is drawn again first
await p.waitForFunction(() => (window as any).__ampWorkbench?.session?.mesh, null, { timeout: 60000 });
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

/** a value as SI text, so that "40 um" and {value: 40, unit: um} are the same */
const si = (v0: any): string => {
	const v = v0 && typeof v0 === 'object' && !v0.unit ? v0.value : v0;
	 try { const q = resolveQuantity(v, new Map()); if (!q.na) return String(q.si); } catch { /* a formula, a name */ } return String(v).replace(/\s+/g, ''); };
const untilSolve = steps.click + steps.typed + steps.code, R = target.results as O, SECTIONS = ['datasets', 'evaluations', 'tables', 'plots'] as const;
await pane('Graphics').catch(() => {});
if (await p.locator('.first').count()) { await click(p.locator('.first').getByRole('button', { name: 'Keep as plot and table', exact: true }), 'Keep as plot and table'); await p.waitForFunction(() => !document.querySelector('.first'), null, { timeout: 60000 }); await p.waitForTimeout(500); } else console.log('no offer after the solve');
await shot('kept');
/** entry of the original -> where it stands here; its name there -> its name here */
const claimed = new Map<O, string>(), nameHere = new Map<string, string>(), taken = new Set<string>();
/** the original with the names it has here */
const here = (x: any, k = ''): any => (Array.isArray(x) ? x.map((y) => here(y, k)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([q]) => !(madeNames && (q === 'id' || q === 'label'))).map(([q, v]) => [q, here(v, q)])) : typeof x === 'string' && ['data', 'from', 'table', 'columns'].includes(k) ? (nameHere.get(x) ?? x) : x);
const text = (x: unknown) => String(x ?? '').replace(/\s+/g, '');
const claim = async (x: O, ptr: string) => { claimed.set(x, ptr); taken.add(ptr); nameHere.set(String(x.id), String((await get(ptr)).id)); };
const firstSurface = (x: O) => text((x.items ?? []).find((i: O) => i.type === 'surface' || i.type === 'volume')?.expr);
for (const k of SECTIONS) {
	// what was made already takes the place of the entry that it is, first the same, then the nearest of its kind
	const made = (((await get(`/results/${k}`)) ?? []) as unknown as O[]).map((m, i) => ({ m, ptr: `/results/${k}/${i}` })), find = new Map<O, string>();
	const like = (rule: (x: O, m: O) => boolean) => { for (const x of (R[k] ?? []) as O[]) { const q = find.has(x) ? undefined : made.find(({ m, ptr }) => ![...find.values()].includes(ptr) && m.type === x.type && rule(here(x), m)); if (q) find.set(x, q.ptr); } };
	if (k === 'datasets') like((x, m) => x.type === 'solution' && m.data === x.data && text(m.steps) === text(x.steps));
	if (k === 'evaluations') like((x, m) => m.data === x.data);
	if (k === 'tables') like((x, m) => m.from === x.from);
	if (k === 'plots') { like((x, m) => x.type !== 'plot1d' && m.data === x.data && firstSurface(m) === firstSurface(x)); like((x, m) => x.type !== 'plot1d' && m.data === x.data); }
	for (const [i, x] of ((R[k] ?? []) as O[]).entries()) {
		const t = k === 'evaluations' ? 'group' : k === 'tables' ? 'table' : x.type, want = here(x), ready = find.get(x);
		if (ready) { const was = await get(ready); if (differ(Object.fromEntries(Object.keys(want).filter((q) => q !== 'items').map((q) => [q, was[q]])), { ...want, items: undefined }, '').length) { await node(ready); await fill(ready, want, was); } }
		const ptr = ready ?? (await entry(`/results/${k}`, want, i && k === 'datasets' && !find.has(R[k][i - 1]) ? R[k][i - 1] : undefined, RESULT[t] ?? t));
		await claim(x, ptr);
		for (const it of (x.items ?? []) as O[]) {
			const w = here(it), has = ((await get(`${ptr}/items`)) ?? []) as unknown as O[], free = (rule: (m: O) => boolean) => has.findIndex((m, j) => !taken.has(`${ptr}/items/${j}`) && m.type === w.type && rule(m));
			// a plot has one surface: its expression is changed; a number with another expression is a number of its own
			let j = free((m) => text(m.expr) === text(w.expr)); if (j < 0 && (k === 'plots' || !ready)) j = free(() => true);
			if (j >= 0) { const at = `${ptr}/items/${j}`; if (differ(Object.fromEntries(Object.keys(w).map((q) => [q, has[j]![q]])), w, '').length) { await node(at); await fill(at, w, has[j]!); } await claim(it, at); continue; }
			const at = `${ptr}/items/${has.length}`;
			if (has.at(-1)?.type === it.type) await duplicate(`${ptr}/items/${has.length - 1}`); else await add(ptr, RESULT[it.type] ?? it.type);
			await fill(at, w, await get(at));
			await claim(it, at);
		}
	}
}
console.log(`from the first solve to all plots and tables: ${steps.click + steps.typed + steps.code - untilSolve} steps${madeNames ? ' with the names and labels that were made' : ''}`);
await shot('results');

// ---------- what came out
const left = (await session((s) => s.model.parsed.issues.map((i: any) => `${i.dotted}: ${i.message}`))) as string[];
if (left.length) console.log('still open:', left);
function differ(a: any, b: any, at: string): string[] {
	// the order of clicks
	if (at.endsWith('/select') && Array.isArray(a) && Array.isArray(b)) { const say = (l: string[]) => [...new Set([...meaning(drawn as never, l).values()].flat())].sort().join(' '); return say(a) === say(b) ? [] : [`${at}: ${a} instead of ${b}`]; }
	if (a && b && typeof b === 'object' && !('value' in b) && typeof a === 'object' && !('value' in a)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !['view', 'description', 'range', ...(b[k]?.length > 2 && at.includes('/sweep/') ? ['values'] : [])].includes(k) && !(Array.isArray(a[k] ?? b[k]) && !(a[k] ?? b[k]).length)).flatMap((k) => differ(a[k], b[k], `${at}/${k}`));
	const plainA = Array.isArray(a?.value) ? a.value.map((x: number) => si({ value: x, unit: a.unit })).join() : Array.isArray(a) ? a.map(si).join() : si(a), plainB = Array.isArray(b?.value) ? b.value.map((x: number) => si({ value: x, unit: b.unit })).join() : Array.isArray(b) ? b.map(si).join() : si(b);
	return plainA === plainB ? [] : [`${at}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`];
}
const drawn = await session((s) => s.mesh.entities), built = await data(), other = ['params', 'geometry', 'materials', 'physics', 'couplings', 'mesh', 'studies'].flatMap((k) => (k === 'geometry' || k === 'params' ? differ({ ...built[k], features: 0 }, { ...target[k], features: 0 }, k) : differ(built[k], target[k], k)));
const only = (x: O, m: O): O => Object.fromEntries(Object.entries(m).filter(([k]) => k !== 'items' && !(madeNames && (k === 'id' || k === 'label'))));
for (const [x, ptr] of claimed) other.push(...differ(only(x, await get(ptr)), { ...here(x), items: undefined }, ptr));
const beyond = SECTIONS.flatMap((k) => ((built.results?.[k] ?? []) as O[]).flatMap((m, i) => (taken.has(`/results/${k}/${i}`) ? ((m.items ?? []) as O[]).filter((_, j) => !taken.has(`/results/${k}/${i}/items/${j}`)) : [m])).map((m) => String(m.id)));
if (beyond.length) console.log(`made beyond the original: ${beyond.join(', ')}`);
if (other.length) console.log('other than the original:', other.slice(0, 12));
if (list) console.log(trail.map((t, i) => `${i + 1} ${t}`).join('\n'));
// a phone shows one pane at a time: going between them is part of the count, with more room for it
const max = c.max + (width < 600 ? 40 : 0), total = steps.click + steps.typed + steps.code;
console.log(`${id} at ${width} px: ${total} steps (at most ${max}): ${steps.click} clicks and choices, ${steps.typed} typed values, ${steps.code} lists typed as code (${steps.chars} characters)`);
/** every study solved in turn, and the numbers of every table as the Table tab shows them */
async function tables(name: (id: string) => string): Promise<Record<string, number[]>> {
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
			await p.locator('.bottom [role=tab]').filter({ hasText: new RegExp(`^(${name(t.id)}|${((((await data()).results.tables ?? []) as O[]).find((x) => x.id === name(t.id))?.label ?? name(t.id)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})$`) }).first().click();
			await p.waitForTimeout(1500);
			// the numbers that the original has, by the heads of their columns
			const items = ((target.results.evaluations as O[]).find((g) => g.id === t.from)?.items ?? []) as O[], heads = await p.locator('.bottom table.pt thead th').allInnerTexts();
			const col = items.flatMap((i) => heads.flatMap((h, k) => (h === name(i.id) || h.startsWith(`${name(i.id)} (`) || h.startsWith(`${name(i.id)}[`) ? [k] : [])));
			const rows = await p.locator('.bottom table.pt tbody tr').evaluateAll((L) => L.map((l) => [...l.querySelectorAll('td')].map((d) => (d as HTMLElement).innerText))), cells = heads.length ? rows.flatMap((l) => col.map((k) => l[k] ?? '')) : await p.locator('.bottom table.pt tbody td').allInnerTexts();
			got[`${x.id} ${t.id}`] = cells.filter((y) => /^\s*[-\u2212]?\d/.test(y)).map((y) => Number(y.replace('\u2212', '-')));
		}
	}
	return got;
}
const mine = await tables((n) => nameHere.get(n) ?? n);
await shot('solved');
if (id === 'grating-array') {
	const count = () => session((s) => ({ bodies: s.mesh.entities.domains.length, edges: s.mesh.entities.boundaries.length })), a = await count();
	await p.evaluate(() => (window as any).__ampWorkbench.select('/params'));
	await pane('Settings').catch(() => {});
	const v = p.locator('.set [data-pointer="/params/N"] input').nth(1);
	await v.fill('60'); await v.press('Enter'); await p.waitForTimeout(3000);
	const st = p.locator('select.study'); if (await st.count()) await st.selectOption('s');
	await p.getByRole('button', { name: 'Compute', exact: true }).click();
	const r = await solved();
	console.log(`one edit, N = 30 to 60: ${JSON.stringify(a)} to ${JSON.stringify(await count())}; ${r.status} ${r.error ?? ''}`);
	await shot('60-periods');
	if (r.status !== 'solved') errors.push('60 periods are not solved');
}
if (c.file) {
	await p.goto(`${origin}/workbench?sim=kirsch-plate`);
	await p.waitForFunction(() => (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 120000 });
	await p.getByRole('button', { name: /^New model/ }).first().click();
	await p.locator('main.start .tile').first().waitFor({ timeout: 30000 });
	const was = p.url();
	await p.locator('main.start input[type=file]').setInputFiles({ name: `${id}.yaml`, mimeType: 'application/yaml', buffer: Buffer.from(source) });
	await p.waitForFunction((u) => location.href !== u && location.search.startsWith('?own='), was, { timeout: 60000 }); await p.waitForTimeout(1500);
} else await p.goto(`${origin}/workbench?sim=${id}`);
await p.waitForFunction(() => (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 120000 });
const orig = await tables((n) => n);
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
const ok = kept && same && !left.length && !errors.length && total <= max;
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
