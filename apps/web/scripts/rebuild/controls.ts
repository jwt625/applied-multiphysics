// SPDX-License-Identifier: GPL-3.0-or-later
// One handler per kind of control of the Settings form. The kind is read from the field on the page, never from a list of
// names. After each value the model is read back: what stands there must mean what was wanted, else it is a gap.
import type { Locator } from 'playwright-core';
import { endPicking, select } from './picture.ts';
import { asText, same } from './meaning.ts';
import { short, type Bench, type O } from './page.ts';

const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const esc = (k: string) => k.replace(/~/g, '~0').replace(/\//g, '~1');
/** a value as a visitor types it */
export const typed = (v: unknown): string => {
	if (isObj(v) && typeof v.expr === 'string') return asText(v);
	if (isObj(v) && 'value' in v) return `${Array.isArray(v.value) ? v.value.join(', ') : v.value}${v.unit && v.unit !== '1' ? ` ${v.unit}` : ''}`;
	return String(v);
};
const leaf = (v: unknown) => !isObj(v) || ((typeof v.expr === 'string' || 'value' in v) && Object.keys(v).every((k) => ['value', 'unit', 'expr'].includes(k)) && !isObj(v.value));
/** as the model file writes it, in one line */
const code = (v: unknown): string => (Array.isArray(v) ? `[${v.map(code).join(', ')}]` : isObj(v) ? `{${Object.entries(v).map(([k, x]) => `${k}: ${code(x)}`).join(', ')}}` : typeof v === 'string' && /[,:{}[\]#]/.test(v) ? JSON.stringify(v) : String(v));

export type Kind = 'selection' | 'table' | 'rows' | 'steps' | 'names' | 'choice' | 'vector' | 'words' | 'each' | 'either' | 'map' | 'group' | 'text';
export async function kindOf(f: Locator): Promise<Kind> {
	return f.evaluate((el): Kind => {
		const has = (s: string) => !!el.querySelector(s);
		if (el.classList.contains('rows')) return 'rows';
		if (el.classList.contains('form')) return el.querySelector(':scope > .line > select[aria-label^="Form of "]') ? 'either' : el.querySelector(':scope > .line select[aria-label^="Add to "], :scope > .line input[aria-label^="Add a name to "]') ? 'map' : 'group';
		if (has('.sf')) return 'selection';
		if (has('.cells')) return 'table';
		if (has('select option[value="several"]')) return 'steps';
		if (has('.nb')) return 'names';
		const n = el.querySelectorAll('input').length;
		const lists = [...el.querySelectorAll('select')];
		if (!n && lists.length && / \d$/.test(lists[0]!.getAttribute('aria-label') ?? '')) return 'each';
		if (!n && lists.length) return 'choice';
		if ([...el.querySelectorAll('input')].every((i) => /\n\d of \d/.test(i.dataset.tip ?? '')) && n) return 'words';
		return [...el.querySelectorAll('input')].some((i) => /\ncomponent \d/.test(i.dataset.tip ?? '')) ? 'vector' : 'text';
	});
}

const at = (b: Bench, ptr: string) => b.p.locator(`.set [data-pointer="${ptr}"]`).first();
/** the field, after opening the groups that can hold it; null = the form has none */
export async function reach(b: Bench, ptr: string): Promise<Locator | null> {
	const f = at(b, ptr);
	if (await f.count()) return f;
	const shut = b.p.locator('.set .gh[aria-expanded=false]').filter({ hasNotText: ptr.startsWith('/views/') || /\/view(\/|$)/.test(ptr) ? /^\s*(Add |New parametric)/ : /^\s*(In use|All library values|Add |New parametric|Parametric|Saved view|Run state)/ });
	const key = ptr.split('/').at(-1)!;
	// an entry with many fields shows those that are set; its list "add..." brings the others
	const row = /^(.*)\/(\d+)\/([^/]+)$/.exec(ptr);
	if (row) { const box = at(b, row[1]!), adder = box.locator('select.add').nth(Number(row[2])); if ((await box.count()) && (await adder.count()) && (await adder.locator(`option[value="${key}"]`).count())) { await b.choose(adder, key, `add ${key}`); await f.waitFor({ timeout: 3000 }).catch(() => {}); if (await f.count()) return f; } }
	for (let i = 0; i < 16; i++) {
		const n = await shut.count();
		if (!n) break;
		const tips = await shut.evaluateAll((L) => L.map((e) => `${(e as HTMLElement).innerText} ${(e as HTMLElement).dataset.tip ?? ''}`));
		const k = Math.max(0, tips.findIndex((t) => new RegExp(`\\b${key.replace(/[^\w]/g, '.')}\\b`).test(t)));
		await b.click(shut.nth(k), `open ${tips[k]!.split('\n')[0]}`);
		if (await f.count()) return f;
	}
	return null;
}

const good = async (b: Bench, ptr: string, want: unknown) => { await b.idle(); await b.p.waitForTimeout(40); await b.idle(); const v = await b.get(ptr); if (same(v, want)) return true; const s = JSON.stringify(want); return !!s && /"(dom|bnd|edg|pnt):/.test(s) && same(v, want, await b.look((w) => { const e = w.session.mesh?.entities; return e ? JSON.parse(JSON.stringify(e)) : undefined; }) ?? undefined); };
async function check(b: Bench, ptr: string, want: unknown, tried: string): Promise<boolean> {
	if (await good(b, ptr, want)) return true;
	const got = await b.get(ptr), said = await b.said(ptr);
	await b.gap({ at: ptr, kind: got === undefined || said ? 'refused' : 'other value', want, tried, said: `${said || 'nothing'}; the model has ${short(got)}` });
	return false;
}
async function option(b: Bench, ptr: string, sel: Locator, v: string, want: unknown): Promise<void> {
	await sel.hover().catch(() => {}); await sel.focus(); await b.p.waitForTimeout(60);
	const o = await sel.locator('option').evaluateAll((L, v) => { const x = L.find((e) => (e as HTMLOptionElement).value === v) as HTMLOptionElement | undefined; return { all: L.map((e) => (e as HTMLOptionElement).value), no: x ? (x.disabled ? x.title || x.textContent || 'grey' : '') : null }; }, v);
	if (o.no === null) { await b.gap({ at: ptr, kind: 'no entry', want, tried: 'the list of the field', said: `the list has: ${o.all.join(', ')}` }); return; }
	if (o.no) { await b.gap({ at: ptr, kind: 'grey', want, tried: 'the list of the field', said: o.no }); return; }
	await b.choose(sel, v, ptr);
	await check(b, ptr, want, 'chosen in the list');
}

/** one field, whatever it is */
/** `inside`: the line within a field of several forms, which has the same place */
export async function set(b: Bench, ptr: string, want: unknown, inside?: Locator): Promise<void> {
	if (await good(b, ptr, want)) return;
	const f = inside ?? (await reach(b, ptr));
	if (!f) {
		if (isObj(want) && !leaf(want) && (await b.p.locator(`.set [data-pointer^="${ptr}/"]`).count())) { await fill(b, ptr, want, (await b.get(ptr)) ?? {}); return; }
		await b.gap({ at: ptr, kind: 'no control', want, tried: 'all groups of the form opened', said: '' });
		return;
	}
	const here = () => inside ?? at(b, ptr);
	const kind = await kindOf(f), what = ptr.split('/').slice(-2).join('.');
	if (kind === 'selection') { await select(b, ptr, () => reach(b, ptr), want as string[]); return; }
	if (kind === 'table') { await table(b, ptr, f, want as unknown[]); return; }
	if (kind === 'either') { await either(b, ptr, f, want); return; }
	if (kind === 'map') {
		const v = want as O, was = ((await b.get(ptr)) ?? {}) as O;
		for (const k of Object.keys(was)) if (!(k in v)) await b.click(here().getByRole('button', { name: `Remove ${k}`, exact: true }), `remove ${k}`);
		for (const [k, x] of Object.entries(v)) {
			const p = `${ptr}/${esc(k)}`;
			if (!(await at(b, p).count())) {
				const pick = here().locator('select[aria-label^="Add to "]').first(), box = here().locator('input[aria-label^="Add a name to "]').first();
				if (await box.count()) await b.type(box, k, `name in ${what}`);
				else if (await pick.locator(`option[value="${k}"]`).count()) await b.choose(pick, k, `add to ${what}`);
				else { await b.gap({ at: p, kind: 'no entry', want: x, tried: 'the list "add..." of the field', said: `the list has: ${(await pick.locator('option').allInnerTexts().catch(() => [])).join(', ')}` }); continue; }
				await at(b, p).waitFor({ timeout: 3000 }).catch(() => {});
			}
			await set(b, p, x);
		}
		await check(b, ptr, want, 'name by name');
		return;
	}
	if (kind === 'group') {
		const v = want as O, was = ((await b.get(ptr)) ?? {}) as O;
		for (const [k, x] of Object.entries(v)) if (!same(await b.get(`${ptr}/${esc(k)}`), x) && (await at(b, `${ptr}/${esc(k)}`).count())) await set(b, `${ptr}/${esc(k)}`, x);
		for (const k of Object.keys(was)) if (!(k in v)) await clear(b, `${ptr}/${esc(k)}`);
		await check(b, ptr, want, 'field by field');
		return;
	}
	if (kind === 'words') {
		for (const [i, x] of (want as unknown[]).entries()) await b.type(here().locator('input').nth(i), String(x), `${what}[${i}]`);
		await check(b, ptr, want, 'typed word by word');
		return;
	}
	if (kind === 'each') {
		const list = [want].flat();
		for (const [i, x] of list.entries()) { const s = here().locator('select').nth(i); if (!(await s.count())) { await b.gap({ at: ptr, kind: 'no control', want, tried: `a list for number ${i + 1}`, said: `the field has ${i}` }); return; } await b.choose(s, String(x), `${what}[${i}]`); await b.p.waitForTimeout(60); }
		await check(b, ptr, want, 'chosen one by one');
		return;
	}
	if (kind === 'rows') {
		const list = want as O[];
		for (let n = ((await b.get(ptr)) ?? []).length; n > list.length; n--) await b.click(f.getByRole('button', { name: /^Delete / }).last(), `drop a row of ${what}`);
		for (const [i, e] of list.entries()) {
			if (((await b.get(ptr)) ?? []).length <= i) await b.click(f.getByRole('button', { name: /^Add (?!a point)/ }).last(), `add to ${what}`);
			for (const [k, v] of Object.entries(e)) if (!same(await b.get(`${ptr}/${i}/${esc(k)}`), v)) await set(b, `${ptr}/${i}/${esc(k)}`, v);
			for (const k of Object.keys(((await b.get(`${ptr}/${i}`)) ?? {}) as O)) if (!(k in e)) await clear(b, `${ptr}/${i}/${esc(k)}`);
		}
		await check(b, ptr, want, 'the fields of each row');
		return;
	}
	if (kind === 'choice') { await option(b, ptr, f.locator('select').first(), String(want), want); return; }
	if (kind === 'steps') {
		const sel = f.locator('select').first(), one = Array.isArray(want) && want.length === 1 ? want[0] : want;
		if (typeof one === 'number' || typeof one === 'string') {
			if (await sel.locator(`option[value="${one}"]`).count()) { await b.choose(sel, String(one), what); await check(b, ptr, (await b.get(ptr)) === one && Array.isArray(want) ? one : want, 'chosen in the list'); return; }
		}
		const many = Array.isArray(want) || typeof want === 'number';
		await b.choose(sel, many ? 'several' : 'values', what);
		await b.type(f.locator('input').first(), many ? [want].flat().map((x) => Number(x) + 1).join(', ') : `${((want as O).values as number[]).join(', ')} ${(want as O).unit}`, what);
		await check(b, ptr, want, 'typed beside the list');
		return;
	}
	if (kind === 'names') {
		const names = (Array.isArray(want) ? want : [want]).map(String), box = f.locator('input').first(), had = ((await b.get(ptr)) ?? []) as string[];
		if (had.length > names.length || !had.every((x, i) => x === names[i])) await b.type(box, '', `${what} emptied`);
		for (const n of names) {
			if ((((await b.get(ptr)) ?? []) as string[]).includes(n)) continue;
			const sel = (await reach(b, ptr))!.locator('select.more');
			if (await sel.locator(`option[value="${n}"]`).count()) await b.choose(sel, n, what);
			else { await b.gap({ at: ptr, kind: 'no entry', want: n, tried: 'the list "add..." of the field', said: `the list has: ${(await sel.locator('option').allInnerTexts().catch(() => [])).join(', ')}`, detour: 'typed name' }); await b.type(box, [...(((await b.get(ptr)) ?? []) as string[]), n].join(' '), what); }
			await b.p.waitForTimeout(60);
		}
		await check(b, ptr, want, 'chosen one by one');
		return;
	}
	if (kind === 'vector') {
		const v = isObj(want) && Array.isArray(want.value) ? want.value.map((x: unknown) => ({ value: x, unit: want.unit })) : Array.isArray(want) ? want : [want];
		const box = (i: number) => here().locator('input').nth(i), parts = v.map(typed);
		// a whole vector typed into the first box fills all: one step, as the tooltip of the box says
		if (v.length > 1 && !parts.some((x) => x.includes(','))) { const u = [...new Set(v.map((x) => (isObj(x) && !('expr' in x) ? String(x.unit ?? '1') : '')))], one = u.length === 1 && u[0] && u[0] !== '1' ? `${v.map((x) => (x as O).value).join(', ')} ${u[0]}` : parts.join(', '); await b.type(box(0), one, what); if (await good(b, ptr, want)) return; }
		for (const [i, x] of v.entries()) {
			if (same(((await b.get(ptr)) as unknown[] | undefined)?.[i], x)) continue;
			if ((await here().locator('input').count()) <= i) { await b.gap({ at: ptr, kind: 'no control', want, tried: `a box for component ${i + 1}`, said: `the field has ${i}` }); return; }
			await b.type(box(i), typed(x), `${what}[${i}]`);
		}
		await check(b, ptr, want, 'typed component by component');
		return;
	}
	// one line of text
	const box = f.locator('input').first(), tip = (await box.getAttribute('data-tip')) ?? '';
	if (await box.evaluate((e) => (e as HTMLInputElement).readOnly || (e as HTMLInputElement).disabled)) { await b.gap({ at: ptr, kind: 'grey', want, tried: 'typing', said: tip }); return; }
	if (typeof want === 'boolean') {
		// the tip of a field for some of several names says "all, off"; any other line takes the word of the file
		const words = /\nall, off/.test(tip) ? [want ? 'all' : 'off'] : [want ? 'on' : 'off', String(want)];
		for (const [i, w] of words.entries()) {
			await b.type(box, w, what);
			if (!(await good(b, ptr, want))) continue;
			if (i) await b.gap({ at: ptr, kind: 'typed as code', want, tried: `"${words[0]}" typed; the field is one line of text, no list with on and off`, said: tip.split('\n').slice(0, 2).join('; '), detour: `"${w}" typed` });
			return;
		}
		await check(b, ptr, want, `typed ${words.join(', then ')}`);
		return;
	}
	if (typeof want === 'object' && !leaf(want) && !Array.isArray(want) ? false : Array.isArray(want) ? want.every((x) => leaf(x) && !Array.isArray(x)) : true) {
		await b.type(box, Array.isArray(want) ? want.map(typed).join(/names with spaces/.test(tip) ? ' ' : ', ') : typed(want), what);
		await check(b, ptr, want, 'typed in one line');
		return;
	}
	await b.type(box, code(want), what, true);
	if (await good(b, ptr, want)) await b.gap({ at: ptr, kind: 'typed as code', want, tried: 'the field is one line of text', said: tip.split('\n').slice(0, 3).join('; '), detour: 'code in the line' });
	else await check(b, ptr, want, `typed as code: ${short(code(want), 80)}`);
}

/** column heads of a table -> keys of a row */
const COLUMN: Record<string, string> = { name: 'id', sketches: 'sketch', cells: 'nz' };
async function table(b: Bench, ptr: string, f: Locator, rows: unknown[]): Promise<void> {
	const what = ptr.split('/').at(-1)!, heads = (await f.locator('.line.head > span').allInnerTexts()).slice(1).map((x) => x.trim());
	const words = (x: unknown) => (x === undefined ? '' : Array.isArray(x) ? x.join(' ') : typed(x));
	const flat = rows.map((r) => { const v = isObj(r) && Array.isArray(r.value) ? (r.value as unknown[]).map((x) => ({ value: x, unit: r.unit })) : r; return heads.map((h, i) => (Array.isArray(v) ? words(v[i]) : words((v as O)[COLUMN[h] ?? h]))); });
	const cell = (r: number, c: number) => at(b, ptr).locator(`[data-row="${r}"] input[data-col="${c}"]`);
	for (let n = ((await b.get(ptr)) ?? []).length; n > rows.length; n--) { await b.click(at(b, ptr).locator(`[data-row="${n - 1}"] button.no`), `row ${n - 1}`); await b.click(f.getByRole('button', { name: /^Delete the/ }), 'delete the row'); }
	if (rows.length > 4) await b.act('typed', `${what}: paste ${rows.length} rows`, async () => {
		await cell(0, 0).click();
		await cell(0, 0).evaluate((el, t) => { const d = new DataTransfer(); d.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, flat.map((l) => l.join('\t')).join('\n'));
	});
	else for (const [r, l] of flat.entries()) for (const [c, t] of l.entries()) if (t && (await cell(r, c).inputValue({ timeout: 4000 }).catch(() => '')) !== t) { await cell(r, c).waitFor({ timeout: 4000 }); await b.type(cell(r, c), t, `${what}[${r}].${heads[c]}`); }
	for (const [r, x] of rows.entries()) if (isObj(x) && !Array.isArray(x.value)) for (const k of Object.keys(x).filter((k) => !heads.some((h) => (COLUMN[h] ?? h) === k))) {
		const p = `${ptr}/${r}/${esc(k)}`;
		if (!(await at(b, p).count())) {
			await b.click(at(b, ptr).locator(`[data-row="${r}"] button.no`), `row ${r}`);
			const open = f.getByRole('button', { name: /^More of this/ });
			if (await open.count()) await b.click(open, 'more of the row');
		}
		if (await at(b, p).count()) await set(b, p, x[k]); else await b.gap({ at: p, kind: 'no control', want: x[k], tried: 'the columns and "More of this layer"', said: `columns: ${heads.join(', ')}` });
	}
	await check(b, ptr, rows, rows.length > 4 ? 'pasted rows' : 'typed cells');
}

export async function clear(b: Bench, ptr: string): Promise<void> {
	if ((await b.get(ptr)) === undefined) return;
	const f = await reach(b, ptr);
	if (!f) { const v = await b.get(ptr); if (isObj(v) && !leaf(v)) { for (const k of Object.keys(v)) await clear(b, `${ptr}/${esc(k)}`); return; } await b.gap({ at: ptr, kind: 'no control', tried: 'to take out what a new entry brought', said: '' }); return; }
	const kind = await kindOf(f);
	if (kind === 'selection') { if (await f.locator('select.more option[value=none]').count()) await b.choose(f.locator('select.more'), 'none', `${ptr} none`); }
	else if (['choice', 'steps'].includes(kind) && (await f.locator('select').first().locator('option[value=""]').count())) await b.choose(f.locator('select').first(), '', `${ptr} not set`);
	else if (kind === 'rows') while (await f.getByRole('button', { name: /^Delete / }).count()) await b.click(f.getByRole('button', { name: /^Delete / }).last(), `drop a row of ${ptr}`);
	else if (kind === 'text' || kind === 'names') await b.type(f.locator('input').first(), '', `${ptr} emptied`);
	else if (kind === 'either') { const s = f.locator(':scope > .line > select'); if (await s.locator('option[value="-1"]').count()) await b.choose(s, '-1', `${ptr} not set`); }
	else if (kind === 'map') while (await f.getByRole('button', { name: /^Remove / }).count()) await b.click(f.getByRole('button', { name: /^Remove / }).last(), `drop a name of ${ptr}`);
	else if (kind === 'group') { for (const k of Object.keys(((await b.get(ptr)) ?? {}) as O)) await clear(b, `${ptr}/${esc(k)}`); }
	else if (kind === 'words' || kind === 'vector') for (let i = 0; i < 3 && (await b.get(ptr)) !== undefined; i++) await b.type(at(b, ptr).locator('input').nth(i), '', `${ptr}[${i}] emptied`);
	await b.idle();
	const v = await b.get(ptr);
	if (v !== undefined && !(Array.isArray(v) && !v.length)) await b.gap({ at: ptr, kind: 'refused', tried: `to take out what a new entry brought (${kind})`, said: `${await b.said(ptr)}; the model has ${short(v)}` });
}

/** All fields of an entry. `skip`: what other parts of the script fill. A field that fails is tried once more at the end, because some need another one first. */
export async function fill(b: Bench, ptr: string, want: O, was: O, skip: readonly string[] = []): Promise<void> {
	if (Array.isArray(want.select) && !skip.includes('select')) await set(b, `${ptr}/select`, want.select);
	await endPicking(b);
	if (await b.picking()) await b.p.keyboard.press('Escape');
	if (want.id !== undefined && want.id !== (await b.get(`${ptr}/id`))) await set(b, `${ptr}/id`, want.id);
	const keys = Object.keys(want).filter((k) => !['id', 'type', 'select', ...skip].includes(k) || (k === 'type' && !('id' in want)));
	for (let round = 0; round < 2; round++) for (const k of keys) {
		const p = `${ptr}/${esc(k)}`, v = want[k], before = b.gaps.length;
		if (same(await b.get(p), v)) continue;
		// what an earlier field refused is heard again in the second round only
		if (round) b.gaps = b.gaps.filter((g) => !(g.at === p || g.at.startsWith(`${p}/`)) || g.detour);
		const f = isObj(v) && !leaf(v) ? null : p;
		if (f) await set(b, p, v); else await nested(b, p, v as O);
		if (!round && b.gaps.length > before) await b.idle();
	}
	for (const k of Object.keys(was)) if (!(k in want) && !['id', 'type', ...skip].includes(k)) await clear(b, `${ptr}/${esc(k)}`);
}
/** a block of settings: its fields, or the one line that stands for all of it */
async function nested(b: Bench, ptr: string, v: O): Promise<void> {
	const keys = Object.keys(v);
	if (await at(b, ptr).count()) { await set(b, ptr, v); return; }
	const inner = keys.length ? await reach(b, `${ptr}/${esc(keys[0]!)}`) : null;
	if (!inner && (await at(b, ptr).count())) { await set(b, ptr, v); return; }
	await fill(b, ptr, v, ((await b.get(ptr)) ?? {}) as O);
}

/** a value that can have several forms: the form is chosen in its list by what the value is, then its fields are filled */
async function either(b: Bench, ptr: string, f: Locator, want: unknown): Promise<void> {
	const list = f.locator(':scope > .line > select'), all = (await list.locator('option').evaluateAll((L) => L.map((o) => ({ v: (o as HTMLOptionElement).value, t: (o as HTMLOptionElement).textContent!.trim() })))).filter((o) => o.v !== '-1');
	const parts = (t: string) => t.split(', '), keys = isObj(want) ? Object.keys(want) : [], fixed = isObj(want) ? Object.values(want).filter((x) => typeof x === 'string') : [];
	const words: Array<(t: string) => boolean> = typeof want === 'boolean' ? [(t) => t === (want ? 'on' : 'off')]
		: typeof want === 'number' ? [(t) => t === String(want), (t) => t === 'number', (t) => t === 'one value']
		: typeof want === 'string' ? [(t) => t === want, (t) => t === 'one value', (t) => t === 'one for all']
		: Array.isArray(want) || (isObj(want) && Array.isArray(want.value)) ? [(t) => t === 'vector', (t) => t === 'values']
		: leaf(want) ? [(t) => t === 'one value'] : [(t) => fixed.includes(t), (t) => keys.every((k) => parts(t).includes(k)), (t) => t === 'by name' || t === 'by material', (t) => t === 'across and along the axis' && keys.every((k) => ['perp', 'par'].includes(k)), (t) => t === 'with limits'];
	const o = words.map((w) => all.find((x) => w(x.t))).find(Boolean);
	if (!o) { await b.gap({ at: ptr, kind: 'no entry', want, tried: 'the list of forms of the field', said: `the list has: ${all.map((x) => x.t).join(', ')}` }); return; }
	if ((await list.inputValue()) !== o.v) { await b.choose(list, o.v, `form of ${ptr.split('/').at(-1)}`); await b.p.waitForTimeout(80); }
	if (await good(b, ptr, want)) return;
	const box = at(b, ptr).locator(':scope > .in').first(), line = box.locator(`[data-pointer="${ptr}"]`).first();
	if (isObj(want) && !leaf(want) && !(await line.count())) {
		for (const [k, x] of Object.entries(want)) { const p = `${ptr}/${esc(k)}`; if (fixed.includes(o.t) && x === o.t) continue; if (!same(await b.get(p), x)) await set(b, p, x); }
		const now = await b.get(ptr); if (isObj(now)) for (const k of Object.keys(now)) if (!(k in want)) await clear(b, `${ptr}/${esc(k)}`);
		await check(b, ptr, want, `the form "${o.t}", field by field`);
		return;
	}
	if (!(await line.count())) { await check(b, ptr, want, `the form "${o.t}"`); return; }
	await set(b, ptr, want, line);
}
