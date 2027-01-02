// SPDX-License-Identifier: GPL-3.0-or-later
// Builds models of sims/ from "Empty model" in the workbench, by clicks, typing and pasting in visible controls only,
// compares each with its file entry by entry, and solves those whose numbers do not follow from that (DevLog-101, D4).
// Run by hand, not in CI, against a build made with VITE_AMP_HOOKS=1 (the hooks are used to read, never to write).
//   node --no-warnings scripts/rebuild/build.ts <model ...|all|first|class:4> --dir <work folder> [--port 47981: serves build/]
//        [--origin http://127.0.0.1:47981: of a running server] [--minutes 25: no new model after that] [--seconds 900: for one model]
//        [--names: selections typed with the names of the file, the detour for a page that confuses several names of one part]
//        [--page <folder of another build>] [--limit 4: GB in the setting "Memory for solving", from 0.3.15 on]
//        [--solve auto|all|none] [--again: also those that have a result] [--died: only those that a run ended with] [--dry: lists, no browser]
//   node --no-warnings scripts/rebuild/build.ts summary --dir <work folder>
// A fresh browser for each model, one line of JSON per model in results.jsonl; what has a line is skipped. A
// model that a run ended with (memory, time of the guard) has a line in begun.jsonl only, and is passed over afterwards.
// States, judged in `summary` with causes.ts: "passed": the same model, and equal numbers where it was solved; "passed
// with gaps": the same, but by typing code or by a detour; "blocked": the page lacks something, named by its cause;
// "script cannot": a limit of this script, which says nothing about the page; "open": nobody has looked at it yet.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFile, spawn } from 'node:child_process';
import { parseYaml } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { Bench, launch, short, TimeUp, type Gap, type O } from './page.ts';
import { begin, resultJobs, setupJobs, type Job } from './entries.ts';
import { canon, compareModels, solveKey } from './meaning.ts';
import { causeOf, type Cause } from './causes.ts';

const args = process.argv.slice(2), opt = (n: string, d = '') => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args.splice(i, 2)[1]!; }, flag = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 && args.splice(i, 1).length > 0; };
const dir = opt('dir'), port = opt('port'), origin = opt('origin', `http://127.0.0.1:${port || '47981'}`), minutes = Number(opt('minutes', '25')), seconds = Number(opt('seconds', '900')), solving = opt('solve', 'auto'), again = flag('again'), died = flag('died'), dry = flag('dry'), names = flag('names'), limit = opt('limit'), page = opt('page', 'build');
Bench.limit = limit;
Bench.names = names;
if (!dir || !args.length) { console.error('usage: build.ts <model ...|all|first|class:4|summary> --dir <work folder>'); process.exit(2); }
mkdirSync(`${dir}/pics`, { recursive: true }); mkdirSync(`${dir}/built`, { recursive: true });

const SIMS = new URL('../../../../sims/', import.meta.url), reg = physicsRegistry();
const arr = (x: unknown): O[] => (Array.isArray(x) ? x : []);
const source = (id: string) => readFileSync(new URL(`${id}.yaml`, SIMS), 'utf8');
const lines = (f: string): O[] => (existsSync(`${dir}/${f}`) ? readFileSync(`${dir}/${f}`, 'utf8') : '').split('\n').filter(Boolean).map((l) => JSON.parse(l) as O);
const note = (f: string, x: O) => appendFileSync(`${dir}/${f}`, `${JSON.stringify(x)}\n`);

// ---------- which models
const ids = readdirSync(SIMS).filter((f) => f.endsWith('.yaml')).map((f) => f.slice(0, -5)).sort();
const classes = new Map<string, number>((JSON.parse(readFileSync(new URL('../../../../DevLog/research/interface-coverage.json', import.meta.url), 'utf8')).classes as O[]).flatMap((c) => [...c.listedIds, ...c.unlistedIds].map((id: string) => [id, c.class] as const)));
/** one in five of each class, the third of each five by name: solved also when nothing differs */
const sample = new Set([...new Set(classes.values())].flatMap((c) => { const L = ids.filter((id) => classes.get(id) === c); return L.filter((_, i) => i % 5 === 2 || (L.length < 3 && !i)); }));
/** kinds of entry and settings that a model uses */
function parts(id: string): Set<string> {
	const out = new Set<string>(), walk = (v: unknown, at: string): void => { if (Array.isArray(v)) v.forEach((x) => walk(x, at)); else if (v && typeof v === 'object') { const t = (v as O).type; const here = typeof t === 'string' ? `${at}:${t}` : at; for (const [k, x] of Object.entries(v)) { out.add(`${here}.${k}`); if (!['params', 'provenance', 'assumptions', 'missing'].includes(k)) walk(x, at.length > 60 ? here : `${here}.${k}`); } } };
	walk(parseYaml(source(id)).data, '');
	return out;
}
/** three of each class that bring the most kinds of entry for their length */
function first(): string[] {
	const seen = new Set<string>(), out: string[] = [], all = new Map(ids.map((id) => [id, { p: parts(id), n: source(id).length }]));
	for (let round = 0; round < 3; round++) for (let c = 1; c <= 12; c++) {
		const best = ids.filter((id) => classes.get(id) === c && !out.includes(id)).map((id) => { const a = all.get(id)!; return { id, s: [...a.p].filter((x) => !seen.has(x)).length / Math.sqrt(a.n) }; }).sort((a, b) => b.s - a.s)[0];
		if (best) { out.push(best.id); for (const x of all.get(best.id)!.p) seen.add(x); }
	}
	return out;
}
const wanted = [...new Set(args.flatMap((a) => (a === 'all' ? [...first(), ...ids] : a === 'first' ? first() : a.startsWith('class:') ? ids.filter((id) => classes.get(id) === Number(a.slice(6))) : [a])))];

// ---------- one model
type Numbers = Record<string, { columns: string[]; rows: Array<Array<number | string | null>>; errors: string[] }>;
interface Solved { why: Record<string, string>; numbers: Record<string, Numbers>; plots: Record<string, string>; seconds: Record<string, number> }

const ready = (b: Bench) => b.p.waitForFunction(() => { const s = (window as any).__ampWorkbench?.session; return !!s?.model.parsed; }, null, { timeout: 90000 }).then(() => b.p.waitForTimeout(700));
/** the study that a plot shows in the end */
function studyOf(d: O, plot: O): string | null {
	const R = d.results ?? {}, set = (id: unknown): string | null => { const x = arr(R.datasets).find((q) => q.id === id); return !x ? null : x.type === 'solution' ? x.data : set(x.data ?? x.a); };
	for (const ref of [plot.data, ...arr(plot.items).map((i) => i.data)]) { const s = ref && set(ref); if (s) return s; }
	for (const i of arr(plot.items)) if (i.table) { const t = arr(R.tables).find((q) => q.id === i.table), e = arr(R.evaluations).find((q) => q.id === (t?.from ?? i.table)), s = e && set(e.data ?? arr(e.items)[0]?.data); if (s) return s; }
	return null;
}
async function compute(b: Bench, study: string): Promise<string> {
	await b.p.keyboard.press('Escape');
	const sel = b.p.locator('select.study');
	if (await sel.count()) { if (!(await sel.locator(`option[value="${study}"]`).count())) return 'the study is not in the list'; await b.choose(sel, study, 'study'); }
	const go = b.p.getByRole('button', { name: 'Compute', exact: true }).first();
	if (await go.isDisabled()) return 'Compute is grey';
	const seq = await b.look((w) => w.session.solvedSeq);
	await b.click(go, `Compute ${study}`);
	const left = Math.max(5000, b.until - Date.now());
	const end = await b.p.waitForFunction(({ seq, t0 }) => {
		const w = (window as any).__ampWorkbench, s = w.session;
		if (['solving', 'meshing'].includes(s.status)) return null;
		if (s.solvedSeq !== seq || s.error) return { status: s.status, error: String(s.error ?? '') };
		// nothing began: what the page names as missing
		return Date.now() - t0 > 5000 && w.missing.stops.length ? { status: 'not started', error: w.missing.stops.map((i: any) => i.text).join('; ') } : null;
	}, { seq, t0: Date.now() }, { timeout: left, polling: 300 }).then((h) => h.jsonValue(), () => null) as { status: string; error: string } | null;
	if (!end) { const now = await b.look((w) => ({ status: w.session.status, notes: w.session.notes })) as O; return ['solving', 'meshing'].includes(now.status) ? `not solved in the time of this script (${Math.round(left / 1000)} s)` : `nothing was solved: ${short(now)}; ${short(await b.look((w) => w.missing.stops.map((i: any) => i.text).join('; ')))}`; }
	await b.p.waitForTimeout(500);
	return end.status === 'solved' ? '' : `${end.status}: ${end.error}`;
}
/** all evaluation groups on what is solved now, in full digits */
const numbers = (b: Bench): Promise<Numbers> => b.p.evaluate(async () => {
	const w = (window as any).__ampWorkbench, out: any = {};
	for (const g of w.session.model.data.results?.evaluations ?? []) try { const t = await w.table(g.id); out[g.id] = { columns: t.columns.map((c: any) => `${c.kind} ${c.name} ${c.unit}`), rows: t.rows.map((r: any) => r.cells), errors: [...t.errors, ...t.rows.flatMap((r: any) => r.errors.filter(Boolean))].slice(0, 5) }; } catch (e) { out[g.id] = { columns: [], rows: [], errors: [String(e)] }; }
	return out;
});
/** solves every study and keeps numbers and pictures; `who` names the pictures */
async function solveAll(b: Bench, who: 'built' | 'original'): Promise<Solved> {
	const s: Solved = { why: {}, numbers: {}, plots: {}, seconds: {} }, d = await b.data();
	for (const st of arr(d.studies)) {
		const t0 = Date.now(), why = Date.now() > b.until ? 'not solved in the time of this script' : await compute(b, st.id);
		s.why[st.id] = why; s.seconds[st.id] = Math.round((Date.now() - t0) / 1000);
		if (why) { if (/time of this script/.test(why)) break; continue; }
		s.numbers[st.id] = await numbers(b);
		for (const pl of arr(d.results?.plots)) if (studyOf(d, pl) === st.id) {
			const i = arr(d.results.plots).findIndex((q) => q.id === pl.id), r = await b.show(`/results/plots/${i}`);
			await r.locator('.lab').click(); await b.p.waitForTimeout(1200);
			const f = `${b.id}-${pl.id}-${who}.png`, graph = b.p.locator('.g1b').first(); // a 1D plot has its own pane beside or above the field
			await ((await graph.isVisible()) ? graph : b.p.locator('.gfx').first()).screenshot({ path: `${dir}/pics/${f}` }).then(() => { s.plots[pl.id] = f; }, () => {});
		}
	}
	return s;
}
/** Largest difference of two pictures in any colour of any pixel (0 to 255), without the strips at the top and the bottom with the tools, the time of the solve and the button of another plot; null = not the same size */
const apart = (b: Bench, one: string, two: string): Promise<number | null> => b.p.evaluate(async (L) => {
	const [p, q] = await Promise.all(L.map(async (x) => { const m = await createImageBitmap(new Blob([Uint8Array.from(atob(x), (k) => k.charCodeAt(0))], { type: 'image/png' })), c = new OffscreenCanvas(m.width, m.height).getContext('2d')!; c.drawImage(m, 0, 0); return { w: m.width, h: m.height, d: c.getImageData(0, 60, m.width, m.height - 120).data }; }));
	if (p!.w !== q!.w || p!.h !== q!.h) return null;
	let far = 0;
	for (let i = 0; i < p!.d.length; i++) far = Math.max(far, Math.abs(p!.d[i]! - q!.d[i]!));
	return far;
}, [one, two].map((f) => readFileSync(`${dir}/pics/${f}`).toString('base64')));

/** relative difference allowed between the two solved in the same page */
const LIMIT = 1e-6;
function judge(studies: string[], a: Solved, o: Solved): { compared: number; largest: number; off: string[] } {
	const off: string[] = []; let count = 0, far = 0;
	for (const st of studies) {
		if (o.why[st]) { off.push(`${st}: the original is not solved: ${o.why[st]}`); continue; }
		if (!a.numbers[st]) { off.push(`${st}: not solved: ${a.why[st] ?? 'not tried'}`); continue; }
		for (const [g, t] of Object.entries(o.numbers[st] ?? {})) for (const [c, col] of t.columns.entries()) if (col.startsWith('item ')) {
			const A = a.numbers[st]![g], k = A?.columns.indexOf(col) ?? -1, size = Math.max(0, ...t.rows.map((r) => Math.abs(Number(r[c]) || 0)));
			for (const [i, r] of t.rows.entries()) {
				const y = r[c], x = k < 0 ? undefined : A!.rows[i]?.[k];
				if (typeof y !== 'number' || !Number.isFinite(y)) continue;
				count++;
				const e = typeof x === 'number' ? (x === y ? 0 : Math.abs(x - y) / Math.abs(y || size || 1)) : Infinity;
				if (Number.isFinite(e)) far = Math.max(far, e);
				if (e > LIMIT) off.push(`${st} ${g} ${col} row ${i}: ${x ?? 'nothing'} instead of ${y} (${e.toExponential(1)})`);
			}
		}
	}
	return { compared: count, largest: far, off };
}

/** Where the memory goes, written as it grows, so that it is known also when the guard ends the run: MB of the page with its
 *  workers, of the drawing process, of the rest of the browser and of this script; and what the page was doing */
function memory(b: Bench): () => void {
	let most = 0;
	const t = setInterval(() => execFile('ps', ['-axo', 'pid=,ppid=,rss=,command='], { maxBuffer: 1 << 25 }, (e, out) => {
		if (e) return;
		const P = out.split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter((m) => !!m).map((m) => ({ id: +m[1]!, of: +m[2]!, mb: +m[3]! / 1024, c: m[4]! })), mine = new Set([process.pid]);
		for (let n = 0; n !== mine.size;) { n = mine.size; for (const p of P) if (mine.has(p.of)) mine.add(p.id); }
		const q = P.filter((p) => mine.has(p.id)), sum = (f: (c: string, id: number) => boolean) => Math.round(q.filter((p) => f(p.c, p.id)).reduce((s, p) => s + p.mb, 0)), all = sum(() => true);
		if (all < most * 1.05) return;
		most = all;
		note('memory.jsonl', { id: b.id, all, page: sum((c) => c.includes('--type=renderer')), drawing: sum((c) => c.includes('--type=gpu-process')), script: sum((_, id) => id === process.pid), at: b.trail.at(-1) ?? '', steps: b.trail.length });
	}), 1000);
	return () => clearInterval(t);
}
/** the job that makes the entry of a difference; null = an entry that the original does not have, or none */
const jobOf = (x: string, jobs: Job[]): Job | undefined => {
	const w = x.split(':')[0]!.split('/').map((k) => k.replace('geometry/features', 'geometry')), k = x.startsWith('geometry/features/') ? `geometry/${w[2]}` : x.startsWith('physics/') && w[2] === 'bcs' ? `physics/${w[1]}/${w[3]}` : x.startsWith('results/') ? (w[3] === 'items' ? w.slice(0, 3).concat(w[4]!).join('/') : w[3]?.startsWith('view') ? `view/${w[2]}` : w.slice(0, 3).join('/')) : x.startsWith('views/') ? w.slice(0, 2).join('/') : x.startsWith('mesh/size') ? 'mesh/size' : x.startsWith('mesh/refine/') ? w.slice(0, 3).join('/') : w.slice(0, 2).join('/');
	return jobs.find((j) => j.key === k.split(':')[0]);
};
async function build(id: string): Promise<O> {
	// a browser of its own for each model, and one more for the original: one that lives on keeps memory of the models before
	let browser = await launch();
	const text = source(id), target = canon(parseYaml(text).data as O), t0 = Date.now(), took: Record<string, number> = {};
	const b = await Bench.open(browser, origin, dir, id, seconds);
	const quiet = memory(b); let kept: boolean | null = null, early = '', stop = '', built = '', entities: unknown = null, went = 0;
	const lap = (n: string) => { took[n] = Math.round((Date.now() - t0) / 1000) - Object.values(took).reduce((p, q) => p + q, 0); };
	const run = async (list: Job[]) => { for (const j of list) { b.check(); try { await b.p.keyboard.press('Escape'); await j.run(); went++; } catch (e) { if (e instanceof TimeUp) throw e; await b.gap({ at: `/${j.key}`, kind: 'error', tried: b.trail.slice(-4).join(' > '), said: (e as Error).message.split('\n').slice(0, 3).join(' ') }); await b.p.keyboard.press('Escape'); } } };
	const look = async () => { built = await b.look((w) => w.session.model.text); await b.drawn(); entities = await b.look((w) => (w.session.mesh ? JSON.parse(JSON.stringify(w.session.mesh.entities)) : null)); return compareModels(built, text, reg, entities); };
	/** Compute for what is greyed until there is a solution: the study that the entry shows; 0.3.9 holds the solution of one at a time */
	let now = '';
	const solve = async (group: O) => { const S = arr(target.studies), own = S.find((x) => x.id === studyOf(target, group)), st = own?.type === 'parametric' ? S.find((x) => x.id === own.settings?.study) : own ?? S.find((x) => x.type !== 'parametric'); if (!st || st.id === now) return false; now = st.id; early = (await compute(b, st.id)) || 'solved'; if (early !== 'solved') await b.gap({ at: '/studies', kind: 'error', tried: `Compute ${st.id}`, said: early }); return early === 'solved'; };
	let m = { differ: ['not built'], left: [] as string[], valid: false }, sameKey = false, extra: string[] = [];
	const settled: string[] = [];
	try {
		await begin(b, target); lap('start');
		const { first, then } = setupJobs(b, target), last = resultJobs(b, target, solve), all = [...first, ...then, ...last];
		await run(first);
		const before = await b.look((w) => w.session.model.text);
		await b.p.reload(); await ready(b); await b.drawn();
		kept = before === (await b.look((w) => w.session.model.text));
		if (!kept) await b.gap({ at: '', kind: 'error', tried: 'a reload in the middle', said: 'the model is not the same after it' });
		lap('shapes and materials');
		await run(then); lap('physics, mesh, studies');
		await run(last); lap('results');
		// what differs in the end is gone over once more, as a visitor does who reads the model through: some fields need another one first
		m = await look();
		if (m.differ.length) {
			extra = m.differ.filter((x) => x.endsWith(': not in the original'));
			const redo = [...new Set(m.differ.map((x) => jobOf(x, all)).filter((j): j is Job => !!j))], was = b.gaps.filter((g) => !g.detour);
			b.gaps = b.gaps.filter((g) => g.detour);
			for (const x of extra) { const w = x.split(':')[0]!.split('/'), ptr = await pointerOf(b, w); if (ptr) await b.menu(ptr, /^Delete/); }
			await run(redo);
			m = await look();
			for (const g of was) if (!b.gaps.some((h) => h.at === g.at)) settled.push(`${g.at}: ${g.kind}, ${g.said}`);
			lap('second look');
		}
		for (const g of b.gaps.filter((g) => !g.detour)) if (!m.differ.length) settled.push(`${g.at}: ${g.kind}, ${g.said}`);
		if (!m.differ.length) b.gaps = b.gaps.filter((g) => g.detour);
		sameKey = (await solveKey(built, reg, entities)) === (await solveKey(text, reg, entities));
		if (m.differ.length) await b.shot('differs');
	} catch (e) { stop = e instanceof TimeUp ? `not finished in ${seconds} s` : (e as Error).message.split('\n').slice(0, 2).join(' '); await b.shot('stopped'); try { m = await look(); } catch { /* the page is gone */ } }
	writeFileSync(`${dir}/built/${id}.yaml`, built);
	const why = solving === 'none' || stop || (m.differ.length && !sameKey && !m.valid) ? '' : solving === 'all' ? 'asked' : sample.has(id) ? 'sample' : !sameKey ? 'other key' : '';
	let num: O | null = null, pictures: O | null = null;
	if (why) try {
		b.until = Math.max(b.until, Date.now() + 300_000);
		const mine = await solveAll(b, 'built'); lap('solve');
		const errors = [...b.errors];
		await browser.close(); browser = await launch();
		const o = await Bench.open(browser, origin, dir, id, Math.max(300, seconds / 2));
		try {
			// the file itself is opened, with "a file" on the start page: this works for models without a card too
			await o.p.goto(`${origin}/workbench`);
			await o.p.locator('main.start input[type=file]').setInputFiles({ name: `${id}.yaml`, mimeType: 'text/yaml', buffer: Buffer.from(text) });
			await o.p.waitForURL(/[?&]own=|#m=/, { timeout: 60000 }); await ready(o);
			const theirs = await solveAll(o, 'original'); lap('solve the original');
			num = { ...judge(arr(target.studies).map((x) => x.id), mine, theirs), seconds: mine.seconds };
			const px: O = {}; for (const [k, f] of Object.entries(mine.plots)) if (theirs.plots[k]) px[k] = await apart(o, f, theirs.plots[k]!);
			pictures = { of: arr(target.results?.plots).length, made: Object.keys(mine.plots).length, alike: Object.values(px).filter((x) => x !== null && Number(x) <= 2).length, toLookAt: Object.keys(px).filter((k) => px[k] === null || px[k] > 2), pixels: px };
			b.errors = errors;
		} finally { await browser.close().catch(() => {}); }
	} catch (e) { num = { compared: 0, largest: 0, off: [`the script stopped: ${(e as Error).message.split('\n')[0]}`] }; }
	quiet();
	await browser.close().catch(() => {});
	return { id, class: classes.get(id), ...(names ? { names: true } : {}), date: new Date().toISOString(), built: !stop, ...(stop ? { stop } : {}), same: !m.differ.length, valid: m.valid, sameKey, kept, jobs: went, steps: b.steps, seconds: { all: Math.round((Date.now() - t0) / 1000), ...took }, selections: b.by, ...(early ? { early } : {}), differ: m.differ.slice(0, 60), gaps: b.gaps, settled, extra, notRebuilt: m.left, solved: why, ...(num ? { numbers: num } : {}), ...(pictures ? { plots: pictures } : {}), errors: b.errors, notes: b.notes };
}
/** place of an entry that is named by ids: results/plots/p1/items/s1 */
async function pointerOf(b: Bench, names: string[]): Promise<string | null> {
	let d: any = await b.data(), at = '';
	for (const n of names) { if (Array.isArray(d)) { const i = d.findIndex((x) => x?.id === n); const k = i >= 0 ? i : Number(n); if (!d[k]) return null; at += `/${k}`; d = d[k]; } else { if (d?.[n] === undefined) return null; at += `/${n}`; d = d[n]; } }
	return at;
}

// ---------- the states
export type State = 'passed' | 'passed with gaps' | 'blocked' | 'script cannot' | 'open';
function stateOf(x: O): { state: State; causes: Array<{ cause: Cause | null; of: string }> } {
	const facts = [...(x.differ as string[]), ...(x.gaps as Gap[]).map((g) => `GAP ${g.at}: ${g.kind}; ${g.tried}; ${g.said}${g.detour ? `; detour: ${g.detour}` : ''}`), ...(x.numbers?.off ?? []).map((t: string) => `NUMBER ${t}`), ...(x.stop ? [`STOP ${x.stop}`] : []), ...(x.names ? ['DETOUR names typed as in the file'] : []), ...(x.kept === false ? ['LOST after a reload'] : []), ...(x.errors as string[]).map((e) => `PAGE ERROR ${e}`), ...((x.settled ?? []) as string[]).map((s) => `LATER ${s}`)]; // LATER: refused at first, taken when the model was gone over once more
	const causes = facts.map((of) => ({ cause: causeOf(x.id, of), of })).filter((c) => c.cause?.owner !== 'none');
	const whole = (x.differ as string[]).every((d) => causeOf(x.id, d)?.owner === 'none') && !x.stop && !(x.numbers?.off ?? []).length && x.kept !== false;
	if (!causes.length && whole) return { state: 'passed', causes };
	if (causes.some((c) => c.cause?.owner === 'page')) return { state: whole ? 'passed with gaps' : 'blocked', causes };
	if (causes.some((c) => !c.cause)) return { state: 'open', causes };
	return { state: whole ? 'passed' : 'script cannot', causes };
}
function summary(): void {
	const last = new Map<string, O>(); for (const x of lines('results.jsonl')) last.set(x.id, x);
	const S = ['passed', 'passed with gaps', 'blocked', 'script cannot', 'open'] as const, out = new Map([...last.values()].map((x) => [x.id as string, { x, ...stateOf(x) }]));
	for (const b of lines('begun.jsonl')) if (!out.has(b.id)) out.set(b.id, { x: { id: b.id, class: classes.get(b.id), steps: { click: 0, typed: 0, code: 0 }, seconds: { all: 0 } }, state: 'script cannot', causes: [{ cause: null, of: 'the run ended with it' }] });
	const L = [...out.values()];
	console.log(`class | models | ${S.join(' | ')} | not run | solved and equal`);
	for (let c = 0; c <= 12; c++) { const of = ids.filter((id) => !c || classes.get(id) === c), q = L.filter((l) => of.includes(l.x.id)); console.log([c || 'all', of.length, ...S.map((s) => q.filter((l) => l.state === s).length), of.length - q.length, `${q.filter((l) => l.x.numbers && !l.x.numbers.off.length).length} of ${q.filter((l) => l.x.numbers).length}`].join(' | ')); }
	const by = new Map<string, { c: Cause | null; ids: Set<string>; of: string }>();
	for (const l of L) for (const { cause, of } of l.causes) { const k = cause?.id ?? of.replace(/\d+/g, '#').slice(0, 110), e = by.get(k) ?? { c: cause, ids: new Set<string>(), of }; e.ids.add(l.x.id); by.set(k, e); }
	console.log('\ncause | owner | models');
	for (const [k, v] of [...by].sort((p, q) => q[1].ids.size - p[1].ids.size)) console.log(`${k} | ${v.c?.owner ?? 'open'} | ${v.ids.size}: ${[...v.ids].slice(0, 8).join(', ')}${v.c ? '' : `\n      ${v.of.slice(0, 300)}`}`);
	const t = L.map((l) => l.x.seconds.all).sort((a, b) => a - b), n = L.map((l) => l.x.steps.click + l.x.steps.typed + l.x.steps.code).sort((a, b) => a - b);
	console.log(`\n${L.length} models; seconds each: median ${t[t.length >> 1]}, largest ${t.at(-1)}, all ${t.reduce((a, b) => a + b, 0)}; steps each: median ${n[n.length >> 1]}, largest ${n.at(-1)}`);
}

if (args[0] === 'summary') summary();
else {
	const had = new Set(lines('results.jsonl').map((x) => x.id as string)), begun = new Set(lines('begun.jsonl').map((x) => x.id as string));
	const todo = wanted.filter((id) => (died ? begun.has(id) && !had.has(id) : again || (!had.has(id) && !begun.has(id))));
	for (const id of todo) if (!ids.includes(id)) { console.error(`no model ${id}`); process.exit(2); }
	if (dry) {
		for (const id of todo) { const d = parseYaml(source(id)).data as O, fake = { notes: [] } as unknown as Bench, { first: f, then: t } = setupJobs(fake, d), r = resultJobs(fake, d, async () => false); console.log(`${id} | class ${classes.get(id)} | ${f.length + t.length} entries to set up, ${r.length} results | ${sample.has(id) ? 'solved' : 'solved only if its key differs'}`); }
		console.log(`${todo.length} models to build, ${todo.filter((id) => sample.has(id)).length} of them solved in any case; ${had.size} have a result, ${[...begun].filter((x) => !had.has(x)).length} ended a run`);
		process.exit(0);
	}
	const server = port ? spawn(process.execPath, ['--no-warnings', new URL('../serve.ts', import.meta.url).pathname, page === 'build' ? new URL('../../build', import.meta.url).pathname : page, port], { stdio: 'ignore' }) : null;
	if (server) for (let i = 0; i < 50 && !(await fetch(origin).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 100));
	const end = Date.now() + minutes * 60000;
	for (const id of todo) {
		if (Date.now() > end) { console.log('the time of this part is used; run it again for the rest'); process.exitCode = 3; break; }
		note('begun.jsonl', { id, at: new Date().toISOString() });
		const x = await build(id);
		note('results.jsonl', x);
		const s = stateOf(x);
		console.log(`${new Date().toTimeString().slice(0, 5)} ${id} (class ${x.class}): ${s.state}; ${x.differ.length} differences, key ${x.sameKey ? 'equal' : 'other'}, ${x.steps.click + x.steps.typed + x.steps.code} steps, ${x.seconds.all} s${x.numbers ? `, ${x.numbers.compared} numbers, largest ${Number(x.numbers.largest).toExponential(1)}, ${x.numbers.off.length} off` : ''}${x.stop ? `; ${x.stop}` : ''}`);
		for (const c of s.causes.slice(0, 6)) console.log(`    ${c.cause?.id ?? '?'}: ${c.of.slice(0, 260)}`);
	}
	server?.kill();
	process.exit();
}
