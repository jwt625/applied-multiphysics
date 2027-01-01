// SPDX-License-Identifier: GPL-3.0-or-later
// The entries of a model, each made from the "+" of its row: parameters, shapes, materials, physics with conditions,
// couplings, mesh, studies with sweeps, results. No branch knows a model; each knows the form of its kind of entry.
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { DATASET_LABEL } from '../../src/lib/results/chains.ts';
import { EVAL_LABEL, GROUP_LABEL, ITEM_LABEL } from '../../src/lib/results/plot-ops.ts';
import { clear, fill, set, typed } from './controls.ts';
import { same } from './meaning.ts';
import { select, endPicking } from './picture.ts';
import { short, type Bench, type O } from './page.ts';

const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x: unknown): O[] => (Array.isArray(x) ? x : []);

// ---------- start: New, then everything that the start page brought is deleted
export async function begin(b: Bench, dim: number, axisym: boolean): Promise<void> {
	const { p } = b;
	await p.goto(`${b.origin}/workbench`);
	const start = p.locator('main.start');
	await start.locator('.tile').first().waitFor({ timeout: 60000 });
	const tile = (n: string) => start.locator('.tile', { hasText: new RegExp(`^\\s*${n}\\s*$`) });
	await b.act('click', 'space', () => tile(dim === 3 ? '3D' : axisym ? 'Axisymmetric' : '2D').click());
	for (let i = 0; i < 3; i++) await b.act('click', 'Next', () => start.locator('.foot .go').click());
	await b.act('click', 'Create model', () => start.locator('.foot .go').click());
	await p.waitForFunction(() => location.search.startsWith('?own=') && (window as any).__ampWorkbench?.session?.model.parsed, null, { timeout: 90000 });
	await p.waitForTimeout(800);
	const before = b.steps.click;
	for (let guard = 0; guard < 60; guard++) {
		const d = await b.data(), R = d.results ?? {}, last = (k: string, l: unknown) => (arr(l).length ? `${k}/${arr(l).length - 1}` : '');
		const next = last('/results/plots', R.plots) || last('/results/tables', R.tables) || last('/results/evaluations', R.evaluations) || last('/results/datasets', R.datasets) || last('/studies', d.studies) || last('/couplings', d.couplings) || last('/physics', d.physics) || last('/materials', d.materials) || last('/mesh/refine', d.mesh?.refine) || (d.mesh?.size ? '/mesh/size' : '') || last('/geometry/features', d.geometry.features) || (Object.keys(d.params ?? {}).length ? `/params/${Object.keys(d.params).at(-1)}` : '');
		if (!next) break;
		const no = await b.menu(next, /^Delete/);
		if (no || (await b.get(next)) !== undefined && JSON.stringify(await b.data()) === JSON.stringify(d)) { await b.gap({ at: next, kind: 'refused', tried: 'to empty the model of the start page with Delete', said: no || (await b.said(next)) }); break; }
	}
	b.notes.push(`${b.steps.click - before} clicks to empty the model that the start page makes`);
}

// ---------- one more entry of a list
const LABEL = (parent: string, type: string): string => (parent === '/results/datasets' ? DATASET_LABEL[type] : parent === '/results/evaluations' ? 'Evaluation Group' : parent === '/results/tables' ? 'Table' : parent === '/results/plots' ? GROUP_LABEL[type] : parent.startsWith('/results/evaluations/') ? EVAL_LABEL[type] : parent.startsWith('/results/plots/') ? ITEM_LABEL[type] : parent === '/materials' ? 'Material' : type) ?? type;
/** adds and returns its place; null = a gap was recorded */
async function more(b: Bench, parent: string, list: string, want: O): Promise<string | null> {
	const old = arr(await b.get(list)), label = LABEL(parent, String(want.type ?? '')), no = await b.add(parent, (l) => l === label);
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
		if (!same((await b.get(ptr))?.range, o.range)) await b.gap({ at: `${ptr}/range`, kind: 'other value', want: o.range, tried: 'the two boxes of the range', said: `the model has ${short((await b.get(ptr))?.range)}` });
	}
}

async function material(b: Bench, ptr: string, m: O): Promise<void> {
	await fill(b, ptr, m, await b.get(ptr), ['ref', 'override']);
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
	for (const [k, v] of Object.entries((m.override ?? {}) as O)) {
		const row = b.p.locator(`.set [data-prop="${k}"]`).first(), at = `${ptr}/override/${k}`;
		if (!(await row.count())) {
			const add = b.p.getByRole('combobox', { name: 'Add a value' });
			if (!(await add.locator(`option[value="${k}"]`).count())) { await b.gap({ at, kind: 'no entry', want: v, tried: 'the list "add a value"', said: 'the property is not in the list' }); continue; }
			await b.choose(add, k, `add ${k}`);
			await row.waitFor({ timeout: 4000 }).catch(() => {});
		}
		const deep = Array.isArray(v) || (isObj(v) && !('expr' in v) && !(['number', 'string'].includes(typeof v.value)));
		const text = deep ? flow(v) : typed(v);
		await b.type(row.locator('input').first(), text, `${m.id}.${k}`, deep);
		await b.p.waitForTimeout(80);
		const got = await b.get(at);
		if (!same(got, v)) await b.gap({ at, kind: 'other value', want: v, tried: `typed ${short(text, 80)}`, said: `${await b.said(at)}; the model has ${short(got)}` });
		else if (deep) await b.gap({ at, kind: 'typed as code', want: v, tried: 'the field is one line of text', said: (await row.locator('input').first().getAttribute('placeholder')) ?? '', detour: 'code in the line' });
	}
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
	const entry = async (parent: string, list: string, want: O, skip: string[] = []) => { const ptr = (await place(b, list, want.id)) ?? (await more(b, parent, list, want)); if (ptr) { await b.node(ptr); await fill(b, ptr, want, await b.get(ptr), skip); } return ptr; };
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
/** results: after a first solve, because menus and lists follow from what was solved */
export function resultJobs(b: Bench, t: O): Job[] {
	const out: Job[] = [], R = (t.results ?? {}) as O;
	const entry = async (parent: string, list: string, want: O, skip: string[]) => { const ptr = (await place(b, list, want.id)) ?? (await more(b, parent, list, want)); if (ptr) { await b.node(ptr); await fill(b, ptr, want, await b.get(ptr), skip); } return ptr; };
	for (const k of ['datasets', 'evaluations', 'tables', 'plots']) for (const x of arr(R[k])) {
		const list = `/results/${k}`;
		out.push({ key: `results/${k}/${x.id}`, run: async () => {
			const old = arr(await b.get(list)).length, ptr = await entry(list, list, x, ['items', 'view', 'enabled']);
			// an entry of the template that the original does not have
			if (ptr && arr(await b.get(list)).length > old) { const mine = arr(await b.get(`${ptr}/items`)), want = arr(x.items); for (let i = mine.length - 1; i >= 0; i--) if (!want.some((w) => w.id === mine[i]!.id)) await b.menu(`${ptr}/items/${i}`, /^Delete/); }
			if (x.view) await b.gap({ at: `${list}/${x.id}/view`, kind: 'no control', want: x.view, tried: 'not tried: the view is set in the picture with the mouse, and no number can be typed', said: '' });
		} });
		for (const it of arr(x.items)) out.push({ key: `results/${k}/${x.id}/${it.id}`, run: async () => { const at = await place(b, list, x.id); if (at) await entry(at, `${at}/items`, it, ['enabled']); } });
	}
	if (t.views) out.push({ key: 'views', run: () => b.gap({ at: '/views', kind: 'no control', want: t.views, tried: 'not tried: views are set in the picture with the mouse', said: '' }) });
	return out;
}
export { clear, select, endPicking };
