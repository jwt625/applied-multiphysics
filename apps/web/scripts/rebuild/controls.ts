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

export type Kind = 'selection' | 'table' | 'rows' | 'steps' | 'names' | 'choice' | 'vector' | 'text';
export async function kindOf(f: Locator): Promise<Kind> {
	return f.evaluate((el): Kind => {
		const has = (s: string) => !!el.querySelector(s);
		if (has('.sf')) return 'selection';
		if (has('.cells')) return 'table';
		if (el.classList.contains('rows')) return 'rows';
		if (has('select option[value="several"]')) return 'steps';
		if (has('.nb')) return 'names';
		const n = el.querySelectorAll('input').length;
		if (!n && has('select')) return 'choice';
		return [...el.querySelectorAll('input')].some((i) => /\ncomponent \d/.test(i.dataset.tip ?? '')) ? 'vector' : 'text';
	});
}

const at = (b: Bench, ptr: string) => b.p.locator(`.set [data-pointer="${ptr}"]`).first();
/** the field, after opening the groups that can hold it; null = the form has none */
export async function reach(b: Bench, ptr: string): Promise<Locator | null> {
	const f = at(b, ptr);
	if (await f.count()) return f;
	const shut = b.p.locator('.set .gh[aria-expanded=false]').filter({ hasNotText: /^\s*(In use|All library values|Add |New parametric|Parametric)/ });
	const key = ptr.split('/').at(-1)!;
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

const good = async (b: Bench, ptr: string, want: unknown) => { await b.idle(); await b.p.waitForTimeout(40); await b.idle(); return same(await b.get(ptr), want); };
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
export async function set(b: Bench, ptr: string, want: unknown): Promise<void> {
	if (await good(b, ptr, want)) return;
	const f = await reach(b, ptr);
	if (!f) {
		if (isObj(want) && !leaf(want) && (await b.p.locator(`.set [data-pointer^="${ptr}/"]`).count())) { await fill(b, ptr, want, (await b.get(ptr)) ?? {}); return; }
		await b.gap({ at: ptr, kind: 'no control', want, tried: 'all groups of the form opened', said: '' });
		return;
	}
	const kind = await kindOf(f), what = ptr.split('/').slice(-2).join('.');
	if (kind === 'selection') { await select(b, ptr, () => reach(b, ptr), want as string[]); return; }
	if (kind === 'table') { await table(b, ptr, f, want as unknown[]); return; }
	if (kind === 'rows') {
		const list = want as O[];
		for (let n = ((await b.get(ptr)) ?? []).length; n > list.length; n--) await b.click(f.getByRole('button', { name: /^Delete / }).last(), `drop a row of ${what}`);
		for (const [i, e] of list.entries()) {
			if (((await b.get(ptr)) ?? []).length <= i) await b.click(f.getByRole('button', { name: /^Add / }), `add to ${what}`);
			await fill(b, `${ptr}/${i}`, e, (await b.get(`${ptr}/${i}`)) ?? {});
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
		if (had.length && !names.slice(0, had.length).every((x, i) => x === had[i])) await b.type(box, '', `${what} emptied`);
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
		const box = (i: number) => at(b, ptr).locator('input').filter({ hasNot: b.p.locator('never') }).nth(i);
		for (const [i, x] of v.entries()) {
			if (same(((await b.get(ptr)) as unknown[] | undefined)?.[i], x)) continue;
			if ((await at(b, ptr).locator('input').count()) <= i) { await b.gap({ at: ptr, kind: 'no control', want, tried: `a box for component ${i + 1}`, said: `the field has ${i}` }); return; }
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
	if (Array.isArray(want) ? want.every((x) => leaf(x) && !Array.isArray(x)) : leaf(want)) {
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
	else if (kind === 'vector') for (let i = 0; i < 3 && (await b.get(ptr)) !== undefined; i++) await b.type(at(b, ptr).locator('input').nth(i), '', `${ptr}[${i}] emptied`);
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
	const keys = Object.keys(v), inner = keys.length ? await reach(b, `${ptr}/${esc(keys[0]!)}`) : null;
	if (!inner && (await at(b, ptr).count())) { await set(b, ptr, v); return; }
	await fill(b, ptr, v, ((await b.get(ptr)) ?? {}) as O);
}
