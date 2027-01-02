// SPDX-License-Identifier: GPL-3.0-or-later
// The entries of a model, each made from the "+" of its row: parameters, shapes, materials, physics with conditions,
// couplings, mesh, studies with sweeps, results. No branch knows a model; each knows the form of its kind of entry.
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { physicsInfo } from '../../src/lib/icons/map.ts';
import { DATASET_LABEL } from '../../src/lib/results/chains.ts';
import { EVAL_LABEL, GROUP_LABEL, ITEM_LABEL } from '../../src/lib/results/plot-ops.ts';
import { clear, fill, set, typed } from './controls.ts';
import { differ, same } from './meaning.ts';
import type { Locator } from 'playwright-core';
import { select, endPicking, partsOf } from './picture.ts';
import { short, type Bench, type O } from './page.ts';

const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x: unknown): O[] => (Array.isArray(x) ? x : []);

// ---------- start: the chosen space and physics, without example shapes, materials and values
export async function begin(b: Bench, t: O): Promise<void> {
	const { p } = b;
	await p.goto(`${b.origin}/workbench`);
	const start = p.locator('main.start');
	await start.locator('.tile').first().waitFor({ timeout: 60000 });
	const tile = (n: string) => start.locator('.tile', { hasText: new RegExp(`^\\s*${n.replace(/[^\w ]/g, '.')}\\s*$`) });
	await b.act('click', 'space', () => tile(t.geometry.dim === 3 ? '3D' : t.geometry.axisym ? 'Axisymmetric' : '2D').click());
	await b.act('click', 'Next', () => start.locator('.foot .go').click());
	await start.locator('.many .tile').first().waitFor({ timeout: 30000 });
	const main = arr(t.physics).map((x) => physicsInfo(String(x.type)).short);
	let found = false;
	for (const n of main) if (await tile(n).count()) { if ((await tile(n).first().getAttribute('aria-pressed')) !== 'true') await b.act('click', `physics ${n}`, () => tile(n).first().click()); found = true; break; }
	if (!found) b.notes.push(`the start page has no physics of this model: ${main.join(', ')}`);
	for (const box of await start.locator('.effects input:checked').all()) await b.act('click', 'coupling off', () => box.click());
	await b.act('click', 'Empty model', () => start.getByRole('button', { name: 'Empty model', exact: true }).click());
	await p.waitForFunction(() => location.search.startsWith('?own=') && (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 90000 });
	await p.waitForTimeout(500);
}

// ---------- one more entry of a list
const LABEL = (parent: string, type: string): string => (parent === '/results/datasets' ? DATASET_LABEL[type] : parent === '/results/evaluations' ? 'Evaluation Group' : parent === '/results/tables' ? 'Table' : parent === '/results/plots' ? GROUP_LABEL[type] : parent.startsWith('/results/evaluations/') ? EVAL_LABEL[type] : parent.startsWith('/results/plots/') ? ITEM_LABEL[type] : parent === '/materials' ? 'Material' : type) ?? type;
/** adds and returns its place; null = a gap was recorded */
async function more(b: Bench, parent: string, list: string, want: O, solve?: () => Promise<boolean>): Promise<string | null> {
	const old = arr(await b.get(list)), label = LABEL(parent, String(want.type ?? '')), says = (l: string) => l === label || (parent === '/couplings' && l === `${want.type} ${want.from} to ${want.to}`);
	let no = await b.add(parent, says);
	// greyed until there is a solution: a visitor presses Compute now
	if (/Compute first/.test(no) && solve && (await solve())) no = await b.add(parent, says);
	const now = arr(await b.get(list)), i = now.findIndex((x) => !old.some((y) => (x.id !== undefined ? y.id === x.id : same(y, x))));
	if (i < 0) { await b.gap({ at: `${list}/${want.id ?? '+'}`, kind: no.startsWith('grey') ? 'grey' : no ? 'no entry' : 'refused', want: label, tried: `"+" of ${parent}`, said: no || (await b.said(parent)) }); return null; }
	return `${list}/${i}`;
}
const place = async (b: Bench, list: string, id: string) => { const i = arr(await b.get(list)).findIndex((x) => x.id === id); return i < 0 ? null : `${list}/${i}`; };

async function param(b: Bench, name: string, q: unknown): Promise<void> {
	await b.node('/params');
	const r = b.p.locator('.set [aria-label="New parameter"] input'), ptr = `/params/${name}`, o = isObj(q) ? q : null;
	const v = o ? typed({ value: o.value, unit: o.unit }) : typed(q);
	if ((await b.get(ptr)) === undefined) {
		await b.act('typed', `parameter ${name}`, async () => { await r.nth(0).fill(name); await r.nth(0).press('Enter'); });
		await b.act('typed', `${name} = ${v}`, async () => { await r.nth(1).fill(v); await r.nth(1).press('Enter'); });
	}
	const bare = (x: unknown) => { if (!isObj(x)) return x; const { description: _d, range: _r, ...rest } = x; return Object.keys(rest).join() === 'value' ? rest.value : rest; };
	if (!same(bare(await b.get(ptr)), bare(q))) await b.gap({ at: ptr, kind: 'other value', want: q, tried: 'name and value in the last row of the table', said: `${await b.said(ptr)}; the model has ${short(await b.get(ptr))}` });
	if (o?.range) {
		await b.click(b.p.locator(`.set [data-param="${name}"] input`).first(), `row ${name}`);
		for (const [i, n] of ['Smallest', 'Largest'].entries()) await b.type(b.p.getByLabel(`${n} value of the slider`), String(o.range[i]), `range of ${name}`);
		if (!same((await b.get(ptr))?.range, o.range) && o.value === 0) {
			// with the value 0 there is no range to begin with, and one end alone is dropped: another value first, the range, then 0
			const box = b.p.locator(`.set [data-param="${name}"] input`).nth(1);
			await b.type(box, '1', `${name} for the time being`);
			for (const [i, n] of ['Smallest', 'Largest'].entries()) await b.type(b.p.getByLabel(`${n} value of the slider`), String(o.range[i]), `range of ${name}`);
			await b.type(box, '0', name);
			if (same((await b.get(ptr))?.range, o.range) && (await b.get(ptr))?.value === 0) { await b.gap({ at: `${ptr}/range`, kind: 'refused', want: o.range, tried: 'the two boxes of the range, with the value 0', said: 'nothing', detour: 'another value first, then the range, then 0' }); return; }
		}
		if (!same((await b.get(ptr))?.range, o.range)) await b.gap({ at: `${ptr}/range`, kind: 'other value', want: o.range, tried: 'the two boxes of the range', said: `the model has ${short((await b.get(ptr))?.range)}` });
	}
}

async function material(b: Bench, ptr: string, m: O): Promise<void> {
	await b.node(ptr);
	await fill(b, ptr, m, await b.get(ptr), ['ref', 'override', 'alternative']);
	await b.node(ptr);
	if (m.ref) {
		const id = String(m.ref).replace(/^materials\//, ''), box = b.p.getByRole('combobox', { name: 'Library material' });
		const name = String((parseYaml(readFileSync(new URL(`../../../../materials/${id}.yaml`, import.meta.url), 'utf8')).data as O).name ?? id);
		await b.p.waitForFunction(() => !(document.querySelector('[aria-label="Library material"]') as HTMLInputElement)?.disabled, null, { timeout: 20000 }).catch(() => {});
		await b.act('typed', `search ${name}`, () => box.fill(name));
		const opts = b.p.locator('.popbox.list [role=option]'), all = (await opts.locator('.t').allInnerTexts()).map((x) => x.trim()), i = all.indexOf(name);
		if (i >= 0) await b.click(opts.nth(i), `material ${name}`);
		if ((await b.get(`${ptr}/ref`)) !== m.ref) await b.gap({ at: `${ptr}/ref`, kind: 'no entry', want: m.ref, tried: `the search with "${name}"`, said: `found: ${all.join(', ') || 'nothing'}` });
	}
	else if (await b.get(`${ptr}/ref`)) await b.click(b.p.getByRole('button', { name: 'No library material' }), 'no library material');
	if (m.alternative !== undefined) await set(b, `${ptr}/alternative`, m.alternative);
	for (const k of Object.keys(((await b.get(`${ptr}/override`)) ?? {}) as O)) if (!(k in (m.override ?? {}))) await b.click(b.p.locator(`.set [data-prop="${k}"]`).getByRole('button', { name: 'Remove', exact: true }), `remove ${k}`);
	for (const [k, v] of Object.entries((m.override ?? {}) as O)) {
		if (!differ(await b.get(`${ptr}/override/${k}`), v, `${ptr}/override/${k}`).length) continue;
		const row = b.p.locator(`.set [data-prop="${k}"]`).first(), at = `${ptr}/override/${k}`;
		if (!(await row.count())) {
			const add = b.p.getByRole('combobox', { name: 'Add a value' });
			if (!(await add.locator(`option[value="${k}"]`).count())) { await b.gap({ at, kind: 'no entry', want: v, tried: 'the list "add a value"', said: 'the property is not in the list' }); continue; }
			await b.choose(add, k, `add ${k}`);
			await row.waitFor({ timeout: 4000 }).catch(() => {});
		}
		if (isObj(v) && typeof v.symmetry === 'string' && isObj(v.components)) { await tensor(b, row, at, k, v); continue; }
		const deep = Array.isArray(v) || (isObj(v) && !('expr' in v) && !(['number', 'string'].includes(typeof v.value)));
		const text = deep ? flow(v) : typed(v);
		await b.type(row.locator('input').first(), text, `${m.id}.${k}`, deep);
		await b.p.waitForTimeout(80);
		const got = await b.get(at);
		if (!same(got, v)) await b.gap({ at, kind: 'other value', want: v, tried: `typed ${short(text, 80)}`, said: `${await b.said(at)}; the model has ${short(got)}` });
		else if (deep) await b.gap({ at, kind: 'typed as code', want: v, tried: 'the field is one line of text', said: (await row.locator('input').first().getAttribute('placeholder')) ?? '', detour: 'code in the line' });
	}
}
/** a value by direction: the symmetry, each component, then the unit of the numbers */
async function tensor(b: Bench, row: Locator, at: string, k: string, v: O): Promise<void> {
	const sym = row.locator('select.sym');
	if (!(await sym.count()) || !(await sym.locator(`option[value="${v.symmetry}"]`).count())) { await b.gap({ at, kind: 'no entry', want: v, tried: 'the list of symmetries', said: `the list has: ${(await sym.locator('option').allInnerTexts().catch(() => [])).join(', ') || 'nothing'}` }); return; }
	if ((await sym.inputValue()) !== v.symmetry) await b.choose(sym, v.symmetry, `directions of ${k}`);
	for (const [c, x] of Object.entries(v.components as O)) {
		const box = row.locator(`[data-component="${c}"] input`).first();
		if (!(await box.count())) { await b.gap({ at: `${at}/components/${c}`, kind: 'no control', want: x, tried: 'the boxes of the components', said: '' }); continue; }
		await b.type(box, typed(x), `${k}.${c}`);
	}
	if (v.unit !== undefined && v.unit !== '1' && ((await b.get(`${at}/unit`)) ?? '') !== v.unit) await b.type(row.getByLabel(`Unit of ${k}`, { exact: true }), String(v.unit), `unit of ${k}`);
	await b.p.waitForTimeout(80);
	const got = await b.get(at);
	if (differ(got, v, at).length) await b.gap({ at, kind: 'other value', want: v, tried: 'symmetry, components and unit', said: `${await b.said(at)}; the model has ${short(got)}` });
}
const flow = (v: unknown): string => (Array.isArray(v) ? `[${v.map(flow).join(', ')}]` : isObj(v) ? `{${Object.entries(v).map(([k, x]) => `${k}: ${flow(x)}`).join(', ')}}` : typeof v === 'string' ? JSON.stringify(v) : String(v));

/** a parametric study: the sweep form of Studies */
async function sweep(b: Bench, x: O): Promise<string | null> {
	await b.node('/studies');
	const sw = b.p.locator('.sw');
	if (!(await sw.count())) { const g = b.p.locator('.set .gh').filter({ hasText: /parametric sweep/i }); if (await g.count()) await b.click(g.first(), 'open the sweep form'); }
	if (!(await sw.count())) { await b.gap({ at: `/studies/${x.id}`, kind: 'no control', want: x, tried: 'the sweep form of Studies', said: '' }); return null; }
	const axes = arr(x.settings.sweep), last = (k: string, v: string, f: () => Promise<unknown>) => b.act('typed', `${k} ${v}`, f);
	await last('sweep id', x.id, () => sw.locator('input').first().fill(x.id));
	await b.choose(sw.locator('select').first(), String(x.settings.study), 'study of the sweep');
	for (const [i, a] of axes.entries()) {
		const ax = sw.locator('.ax').nth(i);
		if (!(await ax.count())) await b.click(sw.getByRole('button', { name: '+ Axis' }), 'one more axis');
		await b.choose(ax.locator('select').first(), a.param, 'swept parameter');
		const vals = a.range ? [a.range.start, a.range.stop] : (a.values as unknown[]), parts = vals.map((v) => /^(\S+)(?:\s+(\S.*))?$/.exec(typed(v))!), units = [...new Set(parts.map((q) => q?.[2] ?? ''))];
		const one = units.length === 1 && parts.every((q) => q && Number.isFinite(Number(q[1]))), text = (k: number) => (one ? parts[k]![1]! : typed(vals[k]));
		await b.click(ax.getByRole('button', { name: a.range ? 'Range' : 'List', exact: true }), a.range ? 'Range' : 'List');
		const unit = ax.locator('input.unit'), u = one ? units[0]! : '';
		if ((await unit.inputValue()) !== u) await last('unit', u, () => unit.fill(u));
		if (a.range) for (const [k, v] of [text(0), text(1), String(a.range.n)].entries()) await last('range', v, () => ax.locator('.rng input').nth(k).fill(v));
		else await last('values', vals.map((_, k) => text(k)).join(', '), () => ax.locator('.fx input').first().fill(vals.map((_, k) => text(k)).join(', ')));
	}
	const add = sw.getByRole('button', { name: 'Add sweep', exact: true });
	if (await add.isDisabled()) { await b.gap({ at: `/studies/${x.id}`, kind: 'refused', want: x.settings, tried: 'the sweep form of Studies', said: (await sw.locator('.m').allInnerTexts()).join('; ') }); return null; }
	await b.click(add, 'Add sweep');
	await b.p.waitForTimeout(150);
	return place(b, '/studies', x.id);
}

// ---------- the blocks of a model, as a list of jobs that a later run can go on with
export interface Job { key: string; run: () => Promise<void> }
export function setupJobs(b: Bench, t: O): { first: Job[]; then: Job[] } {
	/** the physics that the start page brought is the first one of its type */
	const brought = async (list: string, want: O): Promise<string | null> => { if (list !== '/physics') return null; const i = arr(await b.get(list)).findIndex((x) => x.type === want.type && !arr(t.physics).some((y) => y.id === x.id)); return i < 0 ? null : `${list}/${i}`; };
	const entry = async (parent: string, list: string, want: O, skip: string[] = []) => { const ptr = (await place(b, list, want.id)) ?? (await brought(list, want)) ?? (await more(b, parent, list, want)); if (ptr) { await b.node(ptr); await fill(b, ptr, want, await b.get(ptr), skip); await enabled(b, ptr, want); } return ptr; };
	const first: Job[] = [], then: Job[] = [];
	if (t.title) first.push({ key: 'title', run: async () => { await b.node(''); await set(b, '/title', t.title); } });
	for (const [k, q] of Object.entries((t.params ?? {}) as O)) first.push({ key: `params/${k}`, run: () => param(b, k, q) });
	for (const f of arr(t.geometry?.features)) first.push({ key: `geometry/${f.id}`, run: async () => { await entry('/geometry', '/geometry/features', f); } });
	for (const k of Object.keys(t.geometry ?? {}).filter((k) => !['dim', 'axisym', 'features'].includes(k))) first.push({ key: `geometry:${k}`, run: async () => { await b.node('/geometry'); await set(b, `/geometry/${k}`, t.geometry[k]); } });
	for (const m of arr(t.materials)) first.push({ key: `materials/${m.id}`, run: async () => { const ptr = (await place(b, '/materials', m.id)) ?? (await more(b, '/materials', '/materials', m)); if (ptr) await material(b, ptr, m); } });
	for (const ph of arr(t.physics)) {
		then.push({ key: `physics/${ph.id}`, run: async () => { await entry('/physics', '/physics', ph, ['bcs']); } });
		for (const c of arr(ph.bcs)) then.push({ key: `physics/${ph.id}/${c.id}`, run: async () => { const at = await place(b, '/physics', ph.id); if (at) await entry(at, `${at}/bcs`, c); } });
	}
	for (const c of arr(t.couplings)) then.push({ key: `couplings/${c.id}`, run: async () => { await entry('/couplings', '/couplings', c); } });
	const { size, refine, ...mesh } = (t.mesh ?? {}) as O;
	if (size) then.push({ key: 'mesh/size', run: async () => {
		if (!(await b.get('/mesh/size'))) { const no = await b.add('/mesh', (l) => /^size$/i.test(l)); if (!(await b.get('/mesh/size'))) { await b.gap({ at: '/mesh/size', kind: 'no entry', want: size, tried: '"+" of Mesh', said: no }); return; } }
		await b.node('/mesh/size'); await fill(b, '/mesh/size', size, await b.get('/mesh/size'));
	} });
	for (const [i, r] of arr(refine).entries()) then.push({ key: `mesh/refine/${i}`, run: async () => {
		if (!(await b.get(`/mesh/refine/${i}`))) { const no = await b.add('/mesh', (l) => /^refine(ment)?$/i.test(l)); if (!(await b.get(`/mesh/refine/${i}`))) { await b.gap({ at: `/mesh/refine/${i}`, kind: 'no entry', want: r, tried: '"+" of Mesh', said: no }); return; } }
		await b.node(`/mesh/refine/${i}`); await fill(b, `/mesh/refine/${i}`, r, await b.get(`/mesh/refine/${i}`));
	} });
	if (Object.keys(mesh).length) then.push({ key: 'mesh', run: async () => { await b.node('/mesh'); for (const [k, v] of Object.entries(mesh)) await set(b, `/mesh/${k}`, v); } });
	for (const s of arr(t.studies)) then.push({ key: `studies/${s.id}`, run: async () => {
		if (s.type !== 'parametric') { await entry('/studies', '/studies', s); return; }
		const ptr = (await place(b, '/studies', s.id)) ?? (await sweep(b, s));
		if (!ptr) return;
		await b.node(ptr);
		await fill(b, ptr, s, await b.get(ptr), ['settings', 'physics']);
	} });
	return { first, then };
}
/** switched off or on with the button of the entry */
async function enabled(b: Bench, ptr: string, want: O): Promise<void> {
	const on = (x: O | undefined) => x?.enabled !== false;
	if (on(await b.get(ptr)) === on(want)) return;
	const no = await b.menu(ptr, on(want) ? /^Enable/ : /^Disable/);
	if (on(await b.get(ptr)) !== on(want)) await b.gap({ at: `${ptr}/enabled`, kind: 'refused', want: on(want), tried: 'Enable or Disable in the menu of the row', said: no || (await b.said(ptr)) });
}
/** the view saved with the picture of a row: camera and looks typed, hidden and shown parts taken from their lists */
async function view(b: Bench, node: string, at: string, want: O): Promise<void> {
	await b.node(node);
	const box = b.p.locator('.set .gh').filter({ hasText: /^\s*Saved view/ });
	if (!(await box.count())) { await b.gap({ at, kind: 'no control', want, tried: 'the settings of the row', said: 'no group "Saved view"' }); return; }
	if ((await box.getAttribute('aria-expanded')) === 'false') await b.click(box, 'open Saved view');
	await b.drawn();
	const E = () => b.look((w) => { const e = w.session.mesh?.entities; return e ? JSON.parse(JSON.stringify(e)) : null; });
	for (const [k, word] of [['hide', 'hidden'], ['show', 'shown'], ['highlight', 'marked']] as const) for (const id of (want[k] ?? []) as string[]) {
		const now = ((await b.get(`${at}/${k}`)) ?? []) as string[];
		if (now.includes(id)) continue;
		const sel = b.p.getByLabel(`Add a part that is ${word}`, { exact: true }), has = async (x: string) => (await sel.locator(`option[value="${x}"]`).count()) > 0;
		const parts = (await has(id)) ? [id] : (await partsOf(b, [id]));
		if (!parts.length) { await b.gap({ at: `${at}/${k}`, kind: 'no entry', want: id, tried: `the list "add..." of ${word}`, said: 'the name stands for no drawn part' }); continue; }
		for (const x of parts) if (!now.includes(x)) { if (await has(x)) { await b.choose(sel, x, `${word}: ${x}`); await b.p.waitForTimeout(60); } else { await b.gap({ at: `${at}/${k}`, kind: 'no entry', want: x, tried: `the list "add..." of ${word}`, said: 'the part is not in the list' }); break; } }
	}
	const flat = (o: O, p: string): Array<[string, unknown]> => Object.entries(o).flatMap(([k, v]): Array<[string, unknown]> => (['hide', 'show', 'highlight'].includes(k) ? [] : isObj(v) && !('value' in v) && !('expr' in v) ? flat(v, `${p}/${k}`) : [[`${p}/${k}`, v]]));
	for (const [p, v] of flat(want, at)) await set(b, p, v);
	const left = differ(await b.get(at), want, at, await E());
	if (left.length && !b.gaps.some((g) => g.at.startsWith(at))) await b.gap({ at, kind: 'other value', want, tried: 'the fields of Saved view', said: left.slice(0, 3).join('; ') });
}
/** results: menus and lists follow from what the model has; what needs a solution is greyed until Compute */
export function resultJobs(b: Bench, t: O, compute: (group: O) => Promise<boolean>): Job[] {
	/** the entry of Results in hand: what is solved for it is its own study */
	let group: O = {};
	const solve = () => compute(group);
	const out: Job[] = [], views: Job[] = [], R = (t.results ?? {}) as O;
	const entry = async (parent: string, list: string, want: O, skip: string[]) => { const ptr = (await place(b, list, want.id)) ?? (await more(b, parent, list, want, solve)); if (ptr) { await b.node(ptr); await fill(b, ptr, want, await b.get(ptr), skip); if (!want.items) await enabled(b, ptr, want); } return ptr; };
	for (const k of ['datasets', 'evaluations', 'tables', 'plots']) for (const x of arr(R[k])) {
		const list = `/results/${k}`;
		out.push({ key: `results/${k}/${x.id}`, run: async () => {
			group = x;
			const old = arr(await b.get(list)).length, ptr = await entry(list, list, x, ['items', 'view', 'enabled']);
			// an entry of the template that the original does not have
			if (ptr && arr(await b.get(list)).length > old) { const mine = arr(await b.get(`${ptr}/items`)), want = arr(x.items); for (let i = mine.length - 1; i >= 0; i--) if (!want.some((w) => w.id === mine[i]!.id)) await b.menu(`${ptr}/items/${i}`, /^Delete/); }
		} });
		if (x.view) views.push({ key: `view/${x.id}`, run: async () => { const at = await place(b, list, x.id); if (at) await view(b, at, `${at}/view`, x.view); } });
		for (const it of arr(x.items)) out.push({ key: `results/${k}/${x.id}/${it.id}`, run: async () => { group = x; const at = await place(b, list, x.id); if (at) await entry(at, `${at}/items`, it, ['enabled']); } });
		// a group is switched off after its items: while it is off, its items offer only "Enable"
		if (arr(x.items).length && x.enabled === false) out.push({ key: `off/${x.id}`, run: async () => { const at = await place(b, list, x.id); if (at) await enabled(b, at, x); } });
	}
	for (const k of ['geometry', 'mesh']) if (t.views?.[k]) views.push({ key: `views/${k}`, run: () => view(b, `/${k}`, `/views/${k}`, t.views[k]) });
	return [...out, ...views];
}
export { clear, select, endPicking };
