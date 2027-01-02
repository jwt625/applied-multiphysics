// SPDX-License-Identifier: GPL-3.0-or-later
// Selections: by the menu of the field (all, rest, same as) or by clicks in the picture, with zoom for small parts and a
// turn for those on the far side. Where to click is found by trying the middle of the elements of a part while the clicks
// are caught before they reach the model: what a visitor sees by looking. Names are typed only after a gap was recorded.
import type { Locator } from 'playwright-core';
import { meaning } from '../../src/lib/state/pick.ts';
import { Bench, type O } from './page.ts';

type Level = 'dom' | 'bnd' | 'edg' | 'pnt';
interface Spot { x: number; y: number; depth: number }
const LEVEL_NAME: Record<Level, RegExp> = { dom: /^Bodies/, bnd: /^(Faces|Edges)(?! of)/, edg: /^Edges(?! of)/, pnt: /^Points/ };

/** ids of the drawn parts that names stand for */
export async function partsOf(b: Bench, names: readonly string[]): Promise<string[]> {
	const t = await b.look((w) => { const E = w.session.mesh?.entities; return E ? JSON.parse(JSON.stringify(E)) : null; });
	return [...new Set([...meaning(t as never, names).values()].flat())];
}

/** catches the clicks (true) or lets them through again */
const caught = (b: Bench, on: boolean) => b.p.evaluate((on) => {
	const w = window as any, v = w.__ampWorkbench.picking.view;
	if (!on) { if (w.__look && v) { delete v.click; v.pointer2 = w.__look.q; } return; }
	w.__look = { got: null, px: 0 };
	v.click = (ids: string[], e: any) => { w.__look.got = { ids, e }; };
	const q = v.pointer2; w.__look.q = q; v.pointer2 = (e: any) => { if (e.px) w.__look.px = e.px; q(e); };
}, on);

async function look(b: Bench, x: number, y: number): Promise<{ ids: string[]; at: [number, number] } | null> {
	const free = await b.p.evaluate(([a, c]) => { const el = document.elementFromPoint(a!, c!); return !!el?.closest('.gfx') && !el.closest('button, .pick, select, .foot, .first'); }, [x, y]);
	if (!free) return null;
	await b.p.evaluate(() => { (window as any).__look.got = null; });
	await b.p.mouse.click(x, y);
	await b.p.waitForFunction(() => (window as any).__look.got, null, { timeout: 700 }).catch(() => {});
	return b.p.evaluate(() => { const g = (window as any).__look.got; return g && { ids: g.ids, at: [g.e.x, g.e.y] }; }) as Promise<{ ids: string[]; at: [number, number] } | null>;
}

/** places of a part on the screen, up to 24 */
async function places(b: Bench, id: string, level: Level, first: { at: [number, number] }, x0: number, y0: number): Promise<number[][]> {
	return (await b.p.evaluate(({ id, level, at, x0, y0 }) => {
		const w = window as any, m = w.__ampWorkbench.session.mesh, dim = m.dim, v = w.__ampWorkbench.picking.view, g = w.__look.first;
		const sets: number[][] = [];
		if (level === 'pnt') { for (const q of v.ents.pnt) if (q.id === id) sets.push([q.node]); }
		else {
			const E = level === 'dom' ? m.entities.domains : m.entities.boundaries, S = level === 'dom' ? m.cells : m.facets, of = level === 'dom' ? S.domain : S.boundary, k = E.findIndex((e: any) => e.id === id), per = S.conn.length / of.length, n = Math.min(per, level === 'dom' ? dim + 1 : dim);
			for (let i = 0; i < of.length; i++) if (of[i] === k) sets.push(Array.from({ length: n }, (_, j) => S.conn[per * i + j]));
		}
		// the largest elements first: the easiest to hit
		const mean = (q: number[], d: number) => q.reduce((t, a) => t + m.nodes[dim * a + d], 0) / q.length;
		const size = (q: number[]) => Math.max(...Array.from({ length: dim }, (_, d) => Math.max(...q.map((a) => m.nodes[dim * a + d])) - Math.min(...q.map((a) => m.nodes[dim * a + d]))));
		sets.sort((p, q) => size(q) - size(p));
		const some = [...sets.slice(0, 6), ...sets.slice(6).filter((_, i) => i % Math.max(1, Math.floor(sets.length / 18)) === 0)];
		if (dim === 2) return some.map((q) => [x0 + (mean(q, 0) / w.__look.px - at[0]!), y0 - (mean(q, 1) / w.__look.px - at[1]!)]);
		return some.map((q) => { const P = g.project(v.placed(q, { a: 1, b: 0, rot: null, off: [0, 0, 0] })) as Float32Array, c = (k: number) => q.reduce((t, _, j) => t + P[3 * j + k]! / q.length, 0); return [x0 + c(0) - at[0]!, y0 + c(1) - at[1]!]; });
	}, { id, level, at: first.at, x0, y0 })) as number[][];
}

const canvas = async (b: Bench) => (await b.p.locator('.gfx .host canvas, .gfx canvas').first().boundingBox())!;
/** how the picture stands now */
async function anchor(b: Bench): Promise<{ at: [number, number]; x0: number; y0: number } | null> {
	const c = await canvas(b);
	for (const [u, v] of [[0.5, 0.5], [0.4, 0.45], [0.6, 0.6], [0.3, 0.7]]) {
		const x0 = c.x + c.width * u!, y0 = c.y + c.height * v!, r = await look(b, x0, y0);
		if (r) { await b.p.evaluate(() => { const w = (window as any).__look; w.first = w.got.e; }); return { at: r.at, x0, y0 }; }
	}
	return null;
}
async function spot(b: Bench, id: string, level: Level, a: { at: [number, number]; x0: number; y0: number }, tries = 24): Promise<Spot | null> {
	let best: Spot | null = null;
	for (const [x, y] of (await places(b, id, level, a, a.x0, a.y0)).slice(0, tries)) {
		const r = await look(b, x!, y!), d = r ? r.ids.indexOf(id) : -1;
		if (d >= 0 && (!best || d < best.depth)) best = { x: x!, y: y!, depth: d };
		if (best?.depth === 0) break;
	}
	// the middle of a curved element lies beside its drawn face: on a narrow strip a few pixels away
	if (!best || best.depth > 1) for (const [x, y] of (await places(b, id, level, a, a.x0, a.y0)).slice(0, Math.min(tries, 10))) for (const [u, v] of [[0, -3], [0, 3], [0, -7], [0, 7], [-4, 0], [4, 0]]) {
		const r = await look(b, x! + u!, y! + v!), d = r ? r.ids.indexOf(id) : -1;
		if (d >= 0 && (!best || d < best.depth)) best = { x: x! + u!, y: y! + v!, depth: d };
		if (best?.depth === 0) return best;
	}
	return best;
}
/** the spot of one part, after a zoom or a turn of the picture when that helps */
export async function find(b: Bench, id: string, level: Level): Promise<Spot | null> {
	await caught(b, true);
	try {
		let a = await anchor(b);
		if (!a) return null;
		const flat = await b.look((w) => w.session.mesh.dim === 2);
		const settle = () => b.p.waitForTimeout(500);
		if (flat) {
			for (let i = 0; i < 36; i++) {
				const P = await places(b, id, level, a, a.x0, a.y0), c = await canvas(b);
				if (!P.length) return null;
				const xs = P.map((q) => q[0]!), ys = P.map((q) => q[1]!), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), x = xs[0]!, y = ys[0]!;
				const seen = P.some(([u, v]) => u! > c.x && u! < c.x + c.width && v! > c.y && v! < c.y + c.height);
				if (!seen) { await fit(b); await settle(); a = await anchor(b); if (!a) return null; continue; }
				const s = await spot(b, id, level, a, i < 2 ? 24 : 5);
				if (s && s.depth === 0) return s;
				// a long thin body is as wide as its elements, which are met only after more zoom
				if (Math.max(w, h) > 400 && (s || level !== 'dom')) return s;
				if (!i) b.steps.click++; // zooming is one step, however long the wheel turns
				await b.p.mouse.move(x, y); await b.p.mouse.wheel(0, -400); await settle();
				a = await anchor(b); if (!a) return s;
			}
			return null;
		}
		let s = await spot(b, id, level, a);
		if (s && s.depth <= 1) return s;
		const c = await canvas(b), x = c.x + 60, y = c.y + c.height / 2;
		for (const [dx, dy] of [[0, -260], [320, 0], [320, 0], [0, 420]]) {
			b.steps.click++; b.trail.push('turn the picture');
			await b.p.mouse.move(x, y); await b.p.mouse.down(); await b.p.mouse.move(x + dx! / 2, y + dy! / 2, { steps: 4 }); await b.p.mouse.move(x + dx!, y + dy!, { steps: 4 }); await b.p.mouse.up();
			await b.p.waitForTimeout(900);
			a = await anchor(b); if (!a) continue;
			const t = await spot(b, id, level, a);
			if (t && t.depth <= 1) return t;
			s = t; // in the picture as it stands now; an older spot is not valid any more. Parts behind are reached by more clicks
			// a strip of few pixels: closer to where it stands, and back when that did not help
			if (!t && a) {
				b.steps.click++; b.trail.push('zoom the picture');
				for (let i = 0; i < 6; i++) {
					const c = await canvas(b), q = (await places(b, id, level, a, a.x0, a.y0)).find(([u, v]) => u! > c.x + 20 && u! < c.x + c.width - 20 && v! > c.y + 90 && v! < c.y + c.height - 60);
					if (!q) break;
					await b.p.mouse.move(q[0]!, q[1]!); await b.p.mouse.wheel(0, -300); await b.p.waitForTimeout(400);
					const n = await anchor(b); if (!n) break;
					a = n;
					const z = await spot(b, id, level, a);
					if (z && z.depth <= 1) return z;
				}
				await fit(b); await b.p.waitForTimeout(500);
			}
		}
		return s;
	} finally { await caught(b, false); }
}
async function fit(b: Bench): Promise<void> { const f = b.p.locator('.gfx').getByRole('button', { name: /^(Fit|Zoom to fit)/ }).first(); if (await f.count()) { b.steps.click++; await f.click().catch(() => {}); } }

/** Fills the selection field `f` at `ptr`. Returns how it went on when the picture failed, '' = as a visitor would. */
export async function select(b: Bench, ptr: string, f: () => Promise<Locator | null>, names: string[]): Promise<void> {
	const count = (how: string) => { b.by[how] = (b.by[how] ?? 0) + 1; };
	if (!(await b.drawn())) { await b.gap({ at: ptr, kind: 'not clickable', want: names, tried: 'the picture of the geometry is not drawn', said: await b.look((w) => String(w.session.error ?? w.session.status)) }); return; }
	const want = await partsOf(b, names), gone = []; for (const n of names) if (!(await partsOf(b, [n])).length) gone.push(n);
	const box = async () => (await f())?.locator('.box input'), type = async (list: string[]) => { const x = await box(); if (!x || !(await x.count())) return; await b.type(x, list.join(' '), `names of ${ptr}`); await b.p.waitForTimeout(100); };
	if (gone.length) {
		// a shape that is not drawn is known by its name in the tree: it can be typed
		await type(names);
		await b.idle();
		const now = ((await b.get(ptr)) ?? []) as string[], lost = names.filter((n) => !now.includes(n));
		if (!lost.length && now.length === names.length) { count('typed, not drawn'); return; }
		await b.gap({ at: ptr, kind: 'not clickable', want: gone, tried: 'these names stand for no drawn part, and were typed', said: `${await b.said(ptr)}; the model has ${now.join(' ')}` });
		return;
	}
	if (!want.length) return;
	if (Bench.names) { await type(names); await b.idle(); if (JSON.stringify(await b.get(ptr)) === JSON.stringify(names)) { count('typed names'); return; } }
	const same = (a: readonly string[]) => a.length === want.length && a.every((x) => want.includes(x));
	const now = async () => partsOf(b, ((await b.get(ptr)) ?? []) as string[]);
	const ok = async () => { await b.idle(); await b.p.waitForTimeout(80); await b.idle(); return same(await now()); };
	if (await ok()) return;
	const more = async (v: string, what: string) => { const l = await f(); if (!l) return false; const sel = l.locator('select.more'); if (!(await sel.locator(`option[value="${v}"]`).count())) return false; await b.choose(sel, v, `${what} for ${ptr}`); return ok(); };
	const kinds = [...new Set(names.map((n) => n.slice(0, n.indexOf(':'))))];
	const every = (rest: boolean) => b.look((w, a) => w.picking.every(a.ptr, a.kinds, a.rest), { ptr, kinds, rest }) as Promise<string[]>;
	if (((await b.get(ptr)) ?? []).length === 0 || (await b.picking())) {
		if (same(await partsOf(b, await every(false))) && (await more('all', 'all'))) { count('all'); return; }
		if (same(await partsOf(b, await every(true))) && (await more('rest', 'rest'))) { count('rest'); return; }
	}
	// the same parts as another entry has: quicker for several, and for one that is too small to hit
	const alike = async (): Promise<boolean> => {
		const l = await f(), opts = l ? await l.locator('select.more option').evaluateAll((L) => L.map((o) => [(o as HTMLOptionElement).value, (o as HTMLOptionElement).textContent ?? ''])) : [];
		const d = await b.data(), lists = [...(d.materials ?? []).map((m: O) => [`material ${m.id}`, m.select]), ...(d.physics ?? []).flatMap((x: O) => [[x.id, x.select], ...(x.bcs ?? []).map((c: O) => [`${c.id} of ${x.id}`, c.select])])] as Array<[string, string[] | undefined]>;
		for (const [n, s] of lists) if (s?.length && same(await partsOf(b, s))) { const o = opts.find((q) => q[1]!.startsWith(`Same as ${n} (`)); if (o && (await more(o[0]!, `same as ${n}`))) return true; }
		return false;
	};
	if (want.length > 1 && (await alike())) { count('same as'); return; }
	// the lists of the field: names as a visitor reads them in the picture
	const listed = async (): Promise<boolean> => {
		const l = await f(); if (!l) return false;
		if (((await now()) ?? []).length) { if (same(await now())) return true; await more('none', 'none'); }
		const sel = l.locator('select.more'), values = new Set(await sel.locator('option').evaluateAll((L) => L.map((o) => (o as HTMLOptionElement).value)));
		const take = names.every((n) => values.has(`=${n}`)) ? names : want.every((n) => values.has(`=${n}`)) ? want : null;
		if (take && take.length <= 6) { for (const n of take) { await b.choose((await f())!.locator('select.more'), `=${n}`, `${n} for ${ptr}`); await b.p.waitForTimeout(60); await b.idle(); } if (await ok()) { count('list of names'); return true; } await more('none', 'none'); }
		await type(names);
		if (await ok()) { count('typed names'); return true; }
		return false;
	};
	if (b.clicked <= 0 || want.length > 6) { if (await listed()) return; } else b.clicked--;
	// part by part in the picture
	const start = async () => { if (!(await b.picking())) { const l = await f(); if (!l) return; await b.click(l.getByRole('button', { name: /^Pick in the picture/ }), `pick for ${ptr}`); await b.p.waitForTimeout(200); } };
	await start();
	if (((await now()) ?? []).length && !(await b.look((w) => !!w.picking.at?.fresh))) await more('none', 'none');
	await start();
	const bad: string[] = [];
	for (const level of ['dom', 'bnd', 'edg', 'pnt'] as const) {
		const mine = want.filter((x) => x.startsWith(`${level}:`));
		if (!mine.length) continue;
		if ((await b.look((w) => w.picking.kind)) !== level) { const t = b.p.locator('.pick').getByRole('button', { name: LEVEL_NAME[level] }).first(); if (await t.count()) await b.click(t, `pick ${level}`); }
		for (const id of mine) {
			if ((await now()).includes(id)) continue; // came along with another one
			const s = await find(b, id, level).catch(() => null);
			if (!s) { bad.push(id); break; }
			for (let i = 0; i <= s.depth; i++) { await b.act('click', `click ${id}${i ? ` (behind, ${i})` : ''}`, () => b.p.mouse.click(s.x, s.y)); await b.p.waitForTimeout(120); await b.p.waitForFunction(() => (window as any).__ampWorkbench.picking.view?.ents, null, { timeout: 8000 }).catch(() => {}); }
			await b.idle();
			if (!(await now()).includes(id)) bad.push(id);
		}
	}
	if (await ok()) { count('picture'); return; }
	const got = await now(), note = await b.said(ptr);
	b.notes.push(`${ptr}: not met by clicks: ${bad.join(' ')}`);
	if (await alike()) { count('same as'); return; }
	if (await listed()) return;
	await b.gap({ at: ptr, kind: 'not clickable', want: names, tried: `clicks in the picture; not found: ${bad.join(' ') || 'none'}; taken: ${got.filter((x) => !want.includes(x)).join(' ') || 'nothing else'}, missing: ${want.filter((x) => !got.includes(x)).join(' ')}`, said: note });
}
export async function endPicking(b: Bench): Promise<void> { if (await b.picking()) { const g = b.p.locator('.pick button.go'); if (await g.isVisible().catch(() => false)) await b.click(g, 'Done'); } }
