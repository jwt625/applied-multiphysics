// SPDX-License-Identifier: GPL-3.0-or-later
// Builds any model of sims/ from New in the workbench, by clicks, typing and pasting in visible controls only, solves it
// and compares it with the original solved in the same page (DevLog-101, job 0B). Run by hand, not in CI.
//   node --no-warnings scripts/rebuild/build.ts <model> [...] --dir <work folder> [--origin http://127.0.0.1:47831]
//        [--minutes 4.5] [--stage setup|results|solve|original|compare] [--from <stage>: repeat from there] [--again]
//        [--by file|library: how the original is opened] [--memory 4: GB that the browser reports to the page]
//   node --no-warnings scripts/rebuild/build.ts summary --dir <work folder>
// The stages follow each other and a stopped run goes on where it was (exit 3: run it again). The browser keeps the model
// in a profile below the work folder. One line of JSON per finished model goes to results.jsonl there.
// States: "passed" means the same entries, equal numbers and every plot made; "passed with gaps": the same, but by a
// detour; "blocked": something is missing or differs. Pictures of the plots are saved in pairs and not judged here.
// <origin> needs the hooks (dev server, or built with VITE_AMP_HOOKS=1); they are used to read, never to write.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { Bench, short, TimeUp, type Gap, type O } from './page.ts';
import { begin, resultJobs, setupJobs, type Job } from './entries.ts';
import { compareModels } from './meaning.ts';

const args = process.argv.slice(2), opt = (n: string, d = '') => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args.splice(i, 2)[1]!; }, flag = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 && args.splice(i, 1).length > 0; };
const origin = opt('origin', 'http://127.0.0.1:47831'), dir = opt('dir'), minutes = Number(opt('minutes', '4.5')), only = opt('stage'), again = flag('again'), from = opt('from'), by = opt('by', 'file');
Bench.memory = Number(opt('memory', '4'));
if (!dir || !args.length) { console.error('usage: build.ts <model> [...] | summary   --dir <work folder>'); process.exit(2); }
for (const d of ['state', 'pics']) mkdirSync(`${dir}/${d}`, { recursive: true });

const STAGES = ['setup', 'results', 'solve', 'original', 'compare'] as const;
type Stage = (typeof STAGES)[number];
type Numbers = Record<string, { columns: string[]; rows: Array<Array<number | string | null>>; errors: string[] }>;
interface State { id: string; by?: string; url: string; done: string[]; stages: Stage[]; gaps: Gap[]; notes: string[]; errors: string[]; steps: { click: number; typed: number; code: number }; seconds: Record<string, number>; kept: boolean | null; text: string; entities: unknown; solved: Record<string, string>; numbers: Record<string, Numbers>; plots: Record<string, Record<string, string>>; pixels?: Record<string, number | null> }
const arr = (x: unknown): O[] => (Array.isArray(x) ? x : []);
const file = (id: string) => `${dir}/state/${id}.json`;
const load = (id: string): State => (existsSync(file(id)) && !again ? JSON.parse(readFileSync(file(id), 'utf8')) : { id, url: '', done: [], stages: [], gaps: [], notes: [], errors: [], steps: { click: 0, typed: 0, code: 0 }, seconds: {}, kept: null, text: '', entities: null, solved: {}, numbers: {}, plots: {} });

const ready = (b: Bench) => b.p.waitForFunction(() => { const s = (window as any).__ampWorkbench?.session; return !!s?.model.parsed; }, null, { timeout: 90000 }).then(() => b.p.waitForTimeout(900));
/** the study that a plot shows in the end */
function studyOf(d: O, plot: O): string | null {
	const R = d.results ?? {}, set = (id: unknown): string | null => { const x = arr(R.datasets).find((q) => q.id === id); return !x ? null : x.type === 'solution' ? x.data : set(x.data ?? x.a); };
	for (const ref of [plot.data, ...arr(plot.items).map((i) => i.data)]) { const s = ref && set(ref); if (s) return s; }
	for (const i of arr(plot.items)) if (i.table) { const t = arr(R.tables).find((q) => q.id === i.table), e = arr(R.evaluations).find((q) => q.id === (t?.from ?? i.table)), s = e && set(e.data ?? arr(e.items)[0]?.data); if (s) return s; }
	return null;
}
async function compute(b: Bench, study: string): Promise<string> {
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
	if (!end) { const now = await b.look((w) => ({ status: w.session.status, notes: w.session.notes })) as O; if (now.status === 'solving' || now.status === 'meshing') throw new TimeUp(`study ${study} was not solved in the time of this run`); return `nothing was solved: ${short(now)}; ${short(await b.look((w) => w.missing.stops.map((i: any) => i.text).join('; ')))}`; }
	await b.p.waitForTimeout(600);
	return end.status === 'solved' ? '' : `${end.status}: ${end.error}`;
}
/** all evaluation groups on what is solved now, in full digits */
const numbers = (b: Bench): Promise<Numbers> => b.p.evaluate(async () => {
	const w = (window as any).__ampWorkbench, out: any = {};
	for (const g of w.session.model.data.results?.evaluations ?? []) try { const t = await w.table(g.id); out[g.id] = { columns: t.columns.map((c: any) => `${c.kind} ${c.name} ${c.unit}`), rows: t.rows.map((r: any) => r.cells), errors: [...t.errors, ...t.rows.flatMap((r: any) => r.errors.filter(Boolean))].slice(0, 5) }; } catch (e) { out[g.id] = { columns: [], rows: [], errors: [String(e)] }; }
	return out;
});
/** solves every study and keeps numbers and pictures; `who` names the pictures */
async function solveAll(b: Bench, s: State, who: 'built' | 'original', save: () => void): Promise<void> {
	const d = await b.data(), todo = arr(d.studies);
	for (const st of todo) {
		const key = `${who} ${st.id}`;
		if (s.solved[key] !== undefined) continue;
		b.check();
		const t0 = Date.now(), why = await compute(b, st.id);
		if (why) { s.solved[key] = why; save(); continue; }
		s.numbers[key] = await numbers(b);
		for (const pl of arr(d.results?.plots)) if (studyOf(d, pl) === st.id) {
			const i = arr(d.results.plots).findIndex((q) => q.id === pl.id), r = await b.show(`/results/plots/${i}`);
			await r.locator('.lab').click(); await b.p.waitForTimeout(1500);
			const f = `${s.id}-${pl.id}-${who}.png`;
			const graph = b.p.locator('.g1b').first(); // a 1D plot has its own pane beside or above the field
			const pane = (await graph.isVisible()) ? graph : b.p.locator('.gfx').first();
			await pane.screenshot({ path: `${dir}/pics/${f}` }).then(() => { (s.plots[pl.id] ??= {})[who] = f; }, () => {});
		}
		s.solved[key] = '';
		s.seconds[key] = Math.round((Date.now() - t0) / 1000);
		save();
	}
}

/** Largest difference of two pictures in any colour of any pixel (0 to 255), without the strips at the top and the bottom where the time of the evaluation stands; null = not the same size */
const apart = (b: Bench, one: string, two: string): Promise<number | null> => b.p.evaluate(async (L) => {
	const [p, q] = await Promise.all(L.map(async (x) => { const m = await createImageBitmap(new Blob([Uint8Array.from(atob(x), (k) => k.charCodeAt(0))], { type: 'image/png' })), c = new OffscreenCanvas(m.width, m.height).getContext('2d')!; c.drawImage(m, 0, 0); return { w: m.width, h: m.height, d: c.getImageData(0, 26, m.width, m.height - 52).data }; }));
	if (p!.w !== q!.w || p!.h !== q!.h) return null;
	let far = 0;
	for (let i = 0; i < p!.d.length; i++) far = Math.max(far, Math.abs(p!.d[i]! - q!.d[i]!));
	return far;
}, [one, two].map((f) => readFileSync(`${dir}/pics/${f}`).toString('base64')));
/** Solves the original in a browser profile of its own, so the built model is never touched. The file itself is opened (start page, "a file"), which works for every file of sims/, listed or not; `--by library` takes ?sim= instead. */
async function original(s: State, source: string, until: number, save: () => void): Promise<void> {
	const o = await Bench.open(origin, dir, `${s.id}-original`, Math.max(0.2, (until - Date.now()) / 60000), false);
	try {
		if (by === 'library') { await o.p.goto(`${origin}/workbench?sim=${s.id}`); await ready(o); }
		else {
			await o.p.goto(`${origin}/workbench`);
			await o.p.locator('main.start input[type=file]').setInputFiles({ name: `${s.id}.yaml`, mimeType: 'text/yaml', buffer: Buffer.from(source) });
			await o.p.waitForURL(/[?&]own=|#m=/, { timeout: 60000 }); await ready(o);
		}
		const t = (await o.look((w) => w.session.model.text)) as string;
		if (t.trim() !== source.trim()) s.notes.push('the page holds the original with another text than the file');
		await solveAll(o, s, 'original', save);
		s.pixels = {};
		for (const [id, p] of Object.entries(s.plots)) if (p.built && p.original) s.pixels[id] = await apart(o, p.built, p.original);
		s.by = by;
	} finally { if (o.errors.length) s.notes.push(...o.errors.map((e) => `page error with the original: ${e}`)); await o.ctx.close().catch(() => {}); }
}

/** the time of `--minutes` is for all models of one call */
const START = Date.now();
async function build(id: string): Promise<number> {
	const source = readFileSync(new URL(`../../../../sims/${id}.yaml`, import.meta.url), 'utf8'), target = parseYaml(source).data as O, s = load(id);
	if (from) { const k = STAGES.indexOf(from as Stage); s.stages = s.stages.filter((x) => STAGES.indexOf(x) < k); for (const [st, who] of [['solve', 'built'], ['original', 'original']] as const) if (STAGES.indexOf(st) >= k) for (const q of Object.keys(s.solved)) if (q.startsWith(`${who} `)) delete s.solved[q]; }
	const todo = STAGES.filter((x) => !s.stages.includes(x) && (!only || x === only));
	if (!todo.length) { console.log(`${id}: done already`); return 0; }
	const t0 = Date.now(), until = START + minutes * 60000;
	if (Date.now() > until - 20000) { console.log(`${id}: not begun, the time of this run is used; run it again`); return 3; }
	let b!: Bench;
	// a new browser for each stage: what it holds grows with every solve
	const open = async () => { b = await Bench.open(origin, dir, id, Math.max(0.1, (until - Date.now()) / 60000)); b.steps = s.steps; b.gaps = s.gaps; b.notes = s.notes; b.errors = s.errors; };
	await open();
	const save = () => { s.steps = b.steps; s.gaps = b.gaps; s.notes = b.notes; s.errors = b.errors; writeFileSync(file(id), JSON.stringify(s)); };
	const jobs = async (list: Job[]) => { for (const j of list) { if (s.done.includes(j.key)) continue; b.check(); try { await b.p.keyboard.press('Escape'); await j.run(); } catch (e) { if (e instanceof TimeUp) throw e; await b.gap({ at: `/${j.key}`, kind: 'error', tried: b.trail.slice(-4).join(' > '), said: (e as Error).message.split('\n').slice(0, 3).join(' ') }); await b.p.keyboard.press('Escape'); } s.done.push(j.key); save(); } };
	const home = async () => { if (!b.p.url().startsWith(s.url) || b.p.url() === 'about:blank') { await b.p.goto(s.url); await ready(b); } };
	const keepModel = async () => { s.text = await b.look((w) => w.session.model.text); await b.drawn(); s.entities = await b.look((w) => (w.session.mesh ? JSON.parse(JSON.stringify(w.session.mesh.entities)) : null)); };
	let code = 0;
	try {
		for (const stage of todo) {
			const t1 = Date.now();
			if (stage !== todo[0] && ['results', 'solve'].includes(stage)) { await b.ctx.close(); await open(); }
			if (stage === 'setup') {
				if (!s.url) { await begin(b, target.geometry.dim, !!target.geometry.axisym); s.url = `${origin}/workbench?own=${new URL(b.p.url()).searchParams.get('own')}`; save(); } else await home();
				const { first, then } = setupJobs(b, target);
				await jobs(first);
				if (s.kept === null) {
					const before = await b.look((w) => w.session.model.text);
					await b.p.reload(); await ready(b); await b.drawn();
					s.kept = before === (await b.look((w) => w.session.model.text));
					if (!s.kept) await b.gap({ at: '', kind: 'error', tried: 'a reload in the middle', said: 'the model is not the same after it' });
					save();
				}
				await jobs(then);
				await b.shot('setup');
			} else if (stage === 'results') {
				await home();
				const st = arr(target.studies).find((x) => x.type !== 'parametric');
				const why = st ? await compute(b, st.id) : 'no study';
				if (why) await b.gap({ at: '/studies', kind: 'error', tried: `Compute ${st?.id}`, said: why });
				await jobs(resultJobs(b, target));
				await keepModel(); // the entries can be compared even when the studies are too large for this run
				await b.shot('results');
			} else if (stage === 'solve') { await home(); await solveAll(b, s, 'built', save); await keepModel(); }
			else if (stage === 'original') { await b.ctx.close(); await original(s, source, b.until, save); }
			else compare(s, source, target);
			s.stages.push(stage);
			s.seconds[stage] = (s.seconds[stage] ?? 0) + Math.round((Date.now() - t1) / 1000);
			save();
			console.log(`${id}: ${stage} done, ${Math.round((Date.now() - t0) / 1000)} s in this run, ${b.gaps.length} gaps`);
		}
	} catch (e) { code = e instanceof TimeUp ? 3 : 1; save(); console.log(`${id}: stopped (${(e as Error).message.split('\n')[0]}), ${s.done.length} entries done, ${b.gaps.length} gaps; run it again`); if (code === 1) { console.log((e as Error).stack); await b.shot('stopped'); } }
	await b.ctx.close().catch(() => {});
	return code;
}

/** relative difference allowed between the two solved in the same page */
const LIMIT = 1e-6;
function compare(s: State, source: string, target: O): void {
	const m = compareModels(s.text, source, physicsRegistry(), s.entities), off: string[] = [];
	let count = 0, far = 0;
	for (const st of arr(target.studies)) {
		const a = s.numbers[`built ${st.id}`], o = s.numbers[`original ${st.id}`];
		if (s.solved[`original ${st.id}`]) { off.push(`${st.id}: the original is not solved: ${s.solved[`original ${st.id}`]}`); continue; }
		if (!a) { off.push(`${st.id}: not solved: ${s.solved[`built ${st.id}`] ?? 'not tried'}`); continue; }
		for (const [g, t] of Object.entries(o ?? {})) for (const [c, col] of t.columns.entries()) if (col.startsWith('item ')) {
			const A = a[g], k = A?.columns.indexOf(col) ?? -1, size = Math.max(0, ...t.rows.map((r) => Math.abs(Number(r[c]) || 0)));
			for (const [i, r] of t.rows.entries()) {
				const y = r[c], x = k < 0 ? undefined : A!.rows[i]?.[k];
				if (typeof y !== 'number' || !Number.isFinite(y)) continue;
				count++;
				const e = typeof x === 'number' ? (x === y ? 0 : Math.abs(x - y) / Math.abs(y || size || 1)) : Infinity;
				if (Number.isFinite(e)) far = Math.max(far, e);
				if (e > LIMIT) off.push(`${st.id} ${g} ${col} row ${i}: ${x ?? 'nothing'} instead of ${y} (${e.toExponential(1)})`);
			}
		}
	}
	const plots = arr(target.results?.plots).map((x) => x.id as string), unmade = plots.filter((x) => !s.plots[x]?.built);
	const pairs = plots.filter((x) => s.plots[x]?.built && s.plots[x]?.original), alike = pairs.filter((x) => typeof s.pixels?.[x] === 'number' && s.pixels[x]! <= 2);
	const worst = s.gaps.filter((g) => !g.detour), clean = !m.differ.length && !off.length && !unmade.length && !s.errors.length && s.kept !== false && m.valid;
	const line = { id: s.id, state: clean ? (s.gaps.length ? 'passed with gaps' : 'passed') : 'blocked', date: new Date().toISOString(), steps: s.steps, seconds: s.seconds, entries: s.done.length, kept: s.kept, gaps: s.gaps, missing: worst.length, differ: m.differ, notRebuilt: m.left, original: s.by ?? 'library', numbers: { compared: count, largest: far, off }, plots: { made: plots.length - unmade.length, of: plots.length, unmade, pairs: pairs.length, alike: alike.length, toLookAt: pairs.filter((x) => !alike.includes(x)), pixels: s.pixels ?? {}, looked: 'no' }, errors: s.errors, notes: s.notes };
	appendFileSync(`${dir}/results.jsonl`, `${JSON.stringify(line)}\n`);
	console.log(`${s.id}: ${line.state}; ${m.differ.length} differences, ${count} numbers compared (largest ${far.toExponential(1)}, ${off.length} off), plots ${line.plots.made} of ${plots.length} (${alike.length} pairs look the same to 2 of 255 in every pixel), ${s.steps.click + s.steps.typed + s.steps.code} steps`);
	for (const x of [...m.differ, ...off].slice(0, 20)) console.log(`  ${x}`);
}

if (args[0] === 'summary') {
	const last = new Map<string, O>();
	for (const l of (existsSync(`${dir}/results.jsonl`) ? readFileSync(`${dir}/results.jsonl`, 'utf8') : '').split('\n').filter(Boolean)) { const x = JSON.parse(l) as O; last.set(x.id, x); }
	console.log('model | state | steps | gaps (by detour) | differences | numbers, largest difference, off | plots | setup, results s');
	for (const x of last.values()) console.log([x.id, x.state, x.steps.click + x.steps.typed + x.steps.code, `${x.gaps.length} (${x.gaps.length - x.missing})`, x.differ.length, `${x.numbers.compared}, ${Number(x.numbers.largest).toExponential(1)}, ${x.numbers.off.length}`, `${x.plots.made}/${x.plots.of}`, `${x.seconds.setup ?? '-'}, ${x.seconds.results ?? '-'}`].join(' | '));
	const by = new Map<string, Set<string>>();
	for (const x of last.values()) for (const g of x.gaps as Gap[]) { const k = `${g.kind}: ${g.at.replace(/\/\d+(?=\/|$)/g, '/*').replace(/(results\/\w+|geometry|studies|materials)\/(?!\*)[^/]+/, '$1/*')}`; by.set(k, (by.get(k) ?? new Set()).add(x.id)); }
	console.log('\ngap | models');
	for (const [k, v] of [...by].sort((p, q) => q[1].size - p[1].size)) console.log(`${k} | ${v.size}: ${[...v].join(', ')}`);
} else { let worst = 0; for (const id of args) worst = Math.max(worst, await build(id)); process.exit(worst); }
