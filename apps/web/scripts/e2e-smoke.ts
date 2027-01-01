// SPDX-License-Identifier: GPL-3.0-or-later
// E2E assertion smoke (lane T1, DevLog-038; DevLog-037 C1). Starts `vite dev` (scripts/e2e-vite.ts, HMR off) on a free
// port and drives headless Chromium (playwright-core) through the dev hooks (window.__ampWorkbench / __ampPlay,
// src/lib/shell/hooks.ts):
//   landing   card count = the library count of the app's own catalog.ts and sims.ts modules (hidden analogs left out);
//             a search narrows the cards to the catalog matches; no console errors. Text typed into the search of the
//             landing and of the materials list while the page's scripts are held back counts once they run.
//   gone      the files of the banner are gone while the page is open: its mesh and its picture stay.
//   controls  the headers of the landing, Materials and About fit with their About link; About shows version and GitHub link; Compute opens the Progress
//             tab at once (on a phone the panel too, on a wide screen also a hidden one), a tab picked or a panel hidden
//             while it runs stays so, nothing switches at the end, and every step then reads done.
//   panels    an unknown model id says so; the Agent button and a close button of the materials list on a phone; edits
//             survive Workbench > Play > Workbench > Back; Settings starts hidden below 1000 px unless the visitor chose
//             otherwise; the keyboard way to the measured rows and the note before a click on one; the result row covers
//             no axis text; the status text is whole and no button lies under the page links
//             from 761 to 1200 px, also with wider letters; the numbers of a comparison with a calculation in card
//             and workbench; a sweep names its points with µm, says how many
//             have no result, and one that cannot start leaves no finished steps.
//   view      the model is drawn as large as after Fit when the graphics pane was hidden by the phone tabs, after a turn of the
//             phone and beside a hidden panel, before and after a solve; a zoom of the visitor stays.
//   opens     the first Compute opens the plot of the card, and the tree selects its node, in view; the plot in view stays at the next;
//             a plot or a row that the visitor picked, and text being typed, stay; on a phone no panel covers the picture.
//   toolbar   no control of the view toolbar moves, comes or goes with the mode, a solve or the model (2D, axisymmetric, 3D);
//             in a long tree no add button stands at the scroll bar; the row menu adds, deletes and one Undo takes it back.
//   steps     the list of modes above a saved plot, its arrows and the keys [ and ] change the picture and not the model; Go back, Save in plot and
//             Undo; a locked control leads to its setting, in focus and marked, also from a phone (e2e-steps.ts).
//   strip     hidden panels share one strip in every mix; the model list folds and does not load the open model again
//   menus     the panel stays as the visitor left it, sections of a page fold in place; one row of cards per section with Expand and Collapse; the examples tree beside the cards: a click scrolls and stays on the page, the section in view is marked,
//             the filter applies to both; folded in the workbench, as left on return, with the old scroll position. The
//             click sequence (open, fold, open) at every level of the examples tree and of the materials menu.
//   play      every HEROES route loads and settles; the graphics canvas is not blank; no console errors.
//   sims      every sims file (SIM_IDS, sorted; hidden analogs through /workbench?sim=<id>): page loads, no console
//             errors or uncaught exceptions, the mesh builds, Compute ends `solved` within the per-sim timeout, the
//             graphics canvas is not blank (a line plot: a curve is drawn), headlines evaluated in the page (post/headline.ts), and the numeric
//             references of the paired eval cases (scalar, eigen, result and probe extracts) compared with the
//             browser solution when the case's spec names this sims file.
//             Then every plot is opened in turn (e2e-plots.ts): one that reads the solved study and has an expression, a step or a
//             curve that cannot be evaluated fails, the first plot (the picture on the card) and the others alike; what
//             reads a study that was not solved may be empty; an item that the view does not draw is a warning.
// Verdicts: fail = a hard check failed (load, errors, mesh, compute, canvas) or a gated reference is outside a tolerance
// that is not `after: richardson` or `after: finest`, unless compared.json records this miss with the same value: a new
// miss, a recorded one that moves and a recorded one that passes now all fail; warn = a gated reference outside such a tolerance (one browser
// level: no extrapolation, not necessarily the finest level) or of a case whose spec is still pending. A reference the solution does not provide (no
// such scalar, item or field) is recorded as `pending`, as the harness does, without a warning. Canvas "not blank": at
// least 0.05 % of the canvas pixels differ from its dominant colour (5-bit bins); strip models (aspect 200:1) draw on
// under 1 % of the canvas. A test threshold, not a physical number.
// Output: logs/<tag>-e2e-<ts>.jsonl (one line per check), logs/<tag>-e2e-<ts>-summary.md, logs/<tag>-e2e-<ts>-vite.log.
// Usage: node --max-old-space-size=1536 scripts/e2e-smoke.ts [--port 41731] [--only id,id] [--skip-ui]
//        [--skip-play] [--skip-sims] [--skip-3d] [--timeout-scale 1] [--rss-limit-mb 2048] [--reuse] [--tag T1]
//        [--part 2/3] [--cpu 4]
// --part i/n runs one of n parts (e2e-parts.ts): the sims files left by --only and --skip-3d are dealt out in turn, and
// so are the interface checks (landing, controls, panels, strip, menus per window width); the Play checks run in part 1.
// The n parts together are the full run. --skip-ui leaves out the interface checks, --skip-play --skip-sims all others.
// --quick (CI job, 2 min on a slow machine) runs only landing, controls and the steady convergence plot of one time study.
// Left to the full run: the view toolbar and tree, the examples tree and materials menu at every width, 390 px included, files that are gone
// after a release, the steady plot of a sweep, panels, view and strip.
// --cpu 4 slows the page down four times (Chromium's throttling), for faults that only slow machines show.
// --skip-3d leaves out the sims files and Play routes whose catalog dimension is 3D.
// Browser: AMP_CHROME, else the newest chromium_headless_shell-* under PLAYWRIGHT_BROWSERS_PATH or the ms-playwright
// cache in HOME, else playwright-core's own default. Exit code: 0 no fail, 1 at least one fail, 2 setup error.
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, createWriteStream } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, platform } from 'node:os';
import { join } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright-core';
import { parseYaml, units } from '@amp/spec';
import { inPart, parsePart, type Part } from './e2e-parts.ts';
import { judgePlots, readPlots } from './e2e-plots.ts';
import { checkSteps } from './e2e-steps.ts';
import { comparedOf, diffOf, judgeMiss, missesNotSeen, shownRow } from '../src/lib/library/compared.ts';
import { collect, errorText, gradesOfCompared, levelMoved } from '../src/lib/library/grades.ts';
import { selectEigen } from '../../../packages/eval/src/metrics.ts';

const WEB = new URL('..', import.meta.url).pathname;
const REPO = new URL('../../..', import.meta.url).pathname;
const { values: A } = parseArgs({
	options: {
		port: { type: 'string', default: '41731' }, only: { type: 'string' }, quick: { type: 'boolean' }, 'skip-ui': { type: 'boolean' }, 'skip-play': { type: 'boolean' }, 'skip-sims': { type: 'boolean' }, 'skip-3d': { type: 'boolean' },
		'timeout-scale': { type: 'string', default: '1' }, 'rss-limit-mb': { type: 'string', default: '2048' }, reuse: { type: 'boolean' }, part: { type: 'string' }, cpu: { type: 'string', default: '1' }, tag: { type: 'string', default: 'T1' }
	}
});
let PART: Part;
try { PART = parsePart(A.part); } catch (e) { console.error(`e2e setup error: ${(e as Error).message}`); process.exit(2); }
const PORT = Number(A.port), TS = Number(A['timeout-scale']), CPU = Number(A.cpu), RSS_LIMIT = Number(A['rss-limit-mb']);
const ONLY = A.only ? A.only.split(',').map((x) => x.trim()).filter(Boolean) : null;
const origin = `http://127.0.0.1:${PORT}`;
const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
const LOGS = join(REPO, 'logs');
mkdirSync(LOGS, { recursive: true });
const base = join(LOGS, `${A.tag}-e2e${A.part ? `-part${PART.i}of${PART.n}` : ''}-${stamp}`);
const JSONL = `${base}.jsonl`;
const rel = (p: string) => p.slice(REPO.length);
const say = (m: string) => console.log(`${new Date().toISOString()} ${m}`);
const emit = (o: Record<string, unknown>) => appendFileSync(JSONL, JSON.stringify({ ts: new Date().toISOString(), ...o }) + '\n');

// ---------------------------------------------------------------------------------------------------- browser path
function findShell(): string | undefined {
	if (process.env.AMP_CHROME) return process.env.AMP_CHROME;
	const h = homedir();
	const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, platform() === 'darwin' ? join(h, 'Library/Caches/ms-playwright') : platform() === 'win32' ? join(process.env.LOCALAPPDATA ?? h, 'ms-playwright') : join(h, '.cache/ms-playwright')].filter((x): x is string => !!x && x !== '0');
	for (const r of roots) {
		if (!existsSync(r)) continue;
		const revs = readdirSync(r).map((d) => /^chromium_headless_shell-(\d+)$/.exec(d)).filter((m): m is RegExpExecArray => !!m).sort((a, b) => Number(b[1]) - Number(a[1]));
		for (const m of revs) {
			const dir = join(r, m[0]);
			for (const sub of readdirSync(dir).filter((d) => d.startsWith('chrome-headless-shell-'))) {
				const exe = join(dir, sub, platform() === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell');
				if (existsSync(exe)) return exe;
			}
		}
	}
	return undefined;
}

// ---------------------------------------------------------------------------------------------------- dev server
const portFree = (p: number) => new Promise<boolean>((res) => { const s = createServer(); s.once('error', () => res(false)); s.listen(p, '127.0.0.1', () => s.close(() => res(true))); });
async function waitHttp(url: string, ms: number): Promise<boolean> {
	const t0 = Date.now();
	while (Date.now() - t0 < ms) {
		try { const r = await fetch(url); if (r.ok) return true; } catch { /* not up yet */ }
		await new Promise((r) => setTimeout(r, 500));
	}
	return false;
}
let vite: ChildProcess | null = null;
async function startServer(): Promise<void> {
	if (A.reuse) { if (!(await waitHttp(origin + '/', 5000))) throw new Error(`--reuse: nothing answers at ${origin}`); return; }
	if (!(await portFree(PORT))) throw new Error(`port ${PORT} is busy (use --port, or --reuse to attach to a running dev server)`);
	const out = createWriteStream(`${base}-vite.log`);
	vite = spawn(process.execPath, ['--max-old-space-size=1536', 'scripts/e2e-vite.ts', 'dev', '--port', String(PORT)], { cwd: WEB, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NODE_NO_WARNINGS: '1' } });
	vite.stdout!.pipe(out);
	vite.stderr!.pipe(out);
	if (!(await waitHttp(origin + '/', 120000))) throw new Error(`dev server did not answer within 120 s (see ${rel(base)}-vite.log)`);
}
function stopServer() { if (vite && vite.exitCode === null) vite.kill('SIGTERM'); }

// ---------------------------------------------------------------------------------------------------- RSS sampling
const pexec = promisify(execFile);
/** `pageMb`: the largest page process (renderer), which the limit is meant for; `browserMb`: all browser processes together. */
async function rssTrees(): Promise<{ pageMb: number; browserMb: number; viteMb: number }> {
	const { stdout } = await pexec('ps', ['-A', '-o', 'pid=,ppid=,rss=,command='], { maxBuffer: 2 ** 26 });
	const kids = new Map<number, number[]>(), rss = new Map<number, number>(), pages = new Set<number>();
	for (const l of stdout.split('\n')) {
		const [pid, ppid, kb] = l.trim().split(/\s+/, 3).map(Number);
		if (!pid) continue;
		if (l.includes('--type=renderer')) pages.add(pid);
		rss.set(pid, kb ?? 0);
		(kids.get(ppid!) ?? kids.set(ppid!, []).get(ppid!)!).push(pid);
	}
	const sum = (root: number, skip: number | undefined): number => { let s = 0; const st = [root]; while (st.length) { const p = st.pop()!; if (p === skip) continue; if (p !== root) s += rss.get(p) ?? 0; st.push(...(kids.get(p) ?? [])); } return s; };
	const vp = vite?.pid;
	const viteKb = vp ? (rss.get(vp) ?? 0) + sum(vp, undefined) : 0;
	const browserMb = sum(process.pid, vp) / 1024;
	let pageKb = 0;
	const st = [process.pid];
	while (st.length) { const p = st.pop()!; if (p === vp) continue; if (pages.has(p)) pageKb = Math.max(pageKb, rss.get(p) ?? 0); st.push(...(kids.get(p) ?? [])); }
	// no page process found by its name: the sum is judged
	return { pageMb: pageKb ? pageKb / 1024 : browserMb, browserMb, viteMb: viteKb / 1024 };
}
class Sampler {
	max = { pageMb: 0, browserMb: 0, viteMb: 0 };
	over: number | null = null;
	private t: ReturnType<typeof setInterval> | null = null;
	start(onOver: () => void) {
		this.max = { pageMb: 0, browserMb: 0, viteMb: 0 };
		this.over = null;
		this.t = setInterval(() => {
			void rssTrees().then((r) => {
				this.max.pageMb = Math.max(this.max.pageMb, r.pageMb);
				this.max.browserMb = Math.max(this.max.browserMb, r.browserMb);
				this.max.viteMb = Math.max(this.max.viteMb, r.viteMb);
				if (r.pageMb > RSS_LIMIT && this.over === null) { this.over = r.pageMb; onOver(); }
			}).catch(() => { /* ps unavailable */ });
		}, 1000);
	}
	stop() { if (this.t) clearInterval(this.t); this.t = null; return { pageMb: Math.round(this.max.pageMb), browserMb: Math.round(this.max.browserMb), viteMb: Math.round(this.max.viteMb) }; }
}

// ---------------------------------------------------------------------------------------------------- page helpers
type Errors = { console: string[]; page: string[] };
async function newPage(b: Browser): Promise<{ page: Page; errs: Errors }> {
	const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
	// the memory rule (2 GB) applies to the page process here: report 2 GB device memory so the sweep worker pool
	// (engine/pool.ts, floor(deviceMemory / 2) workers) runs one worker; the pool itself is checked outside this smoke
	await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 2, configurable: true }); });
	// a device that reports 2 GB gets half of it as its limit; the limit checked here is the 2 GB of the rule, as a visitor sets it
	await ctx.addInitScript(() => { try { localStorage.setItem('amp.memory-limit', '2'); } catch { /* blank page */ } });
	await ctx.addInitScript(() => {
		const w = window as unknown as { __ends?: number };
		addEventListener('scrollend', (e) => { if (e.target instanceof Element && e.target.matches('.view')) w.__ends = (w.__ends ?? 0) + 1; }, true);
	});
	const page = await ctx.newPage();
	if (CPU > 1) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: CPU });
	const errs: Errors = { console: [], page: [] };
	page.on('pageerror', (e) => errs.page.push(e.message.slice(0, 500)));
	page.on('console', (m) => { if (m.type() === 'error') { const at = m.location().url; errs.console.push(`${m.text().slice(0, 400)}${at ? ` [${at.replace(origin, '')}]` : ''}`); } });
	return { page, errs };
}
/** The open-failure banner: a div whose first class is `fail` (result tags such as `tag fail` are not failures to open). */
const BANNER = 'div[class^="fail"]';
/** Text of the app's open-failure banner, without waiting for it (a missing locator would wait for the default timeout). */
const failText = async (p: Page) => ((await p.locator(BANNER).count()) ? await p.locator(BANNER).first().textContent({ timeout: 2000 }) : null);
/** the page has drawn what the last action changed */
const drawn = (p: Page) => p.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
/** as `drawn`, and time for a move that begins later (an animation, a late layout): before a check that something stayed in place */
const settled = async (p: Page) => { await drawn(p); await p.waitForTimeout(250); };
/** scrolls of the page that came to their end so far (counted in newPage; those of the panels do not count) */
const scrollEnds = (p: Page) => p.evaluate(() => (window as unknown as { __ends?: number }).__ends ?? 0);
/** a scroll that began after `n` was read has come to its end. Two equal positions say nothing: where painting is slow,
 *  a smooth scroll moves the page only some 100 ms after the click */
const scrolled = (p: Page, n: number) => p.waitForFunction((k) => ((window as unknown as { __ends?: number }).__ends ?? 0) > k, n, { timeout: 10000 * TS });
const closePage = async (p: Page) => { try { await p.context().close(); } catch { /* already closed */ } };

/** A model that opens on a line plot has no graphics canvas on screen: the curve pixels of the largest visible line plot
 *  instead (curves are coloured, axes and text are grey), or the cells of a colour map. No plot, no curve or an empty map is an error. */
async function lineStats(page: Page): Promise<{ w: number; h: number; fracNonBg: number; lumStd: number; colours: number; curvePixels: number } | { error: string }> {
	const r = await page.evaluate(() => {
		let best: HTMLCanvasElement | null = null, area = 0;
		for (const c of document.querySelectorAll<HTMLCanvasElement>('.g1 .p1 canvas')) { const r = c.getBoundingClientRect(); if (r.width * r.height > area && getComputedStyle(c).visibility !== 'hidden') { area = r.width * r.height; best = c; } }
		if (!best || area < 4) {
			// a colour map of two swept values (results/SweepMap.svelte) is an SVG of cells
			const svg = document.querySelector<SVGSVGElement>('.g1 .p1 .sm svg'), b = svg?.getBoundingClientRect();
			if (!svg || !b || b.width * b.height < 4) return null;
			const fills = [...svg.querySelectorAll('rect[data-tip]')].map((c) => c.getAttribute('fill')).filter((f) => f && f !== 'transparent');
			return { w: Math.round(b.width), h: Math.round(b.height), n: fills.length, colours: new Set(fills).size };
		}
		const w = best.width, h = best.height, d = best.getContext('2d')!.getImageData(0, 0, w, h).data;
		let n = 0;
		for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 100 && Math.max(d[i]!, d[i + 1]!, d[i + 2]!) - Math.min(d[i]!, d[i + 1]!, d[i + 2]!) > 60) n++;
		return { w, h, n };
	});
	if (!r) return { error: 'no graphics canvas and no line plot' };
	if ('colours' in r) return r.n >= 4 && r.colours! >= 3 ? { w: r.w, h: r.h, fracNonBg: 1, lumStd: 0, colours: r.colours!, curvePixels: r.n } : { error: `colour map without values (${r.n} cells, ${r.colours} colours)` };
	// a curve is at least as many pixels long as a tenth of the plot width
	if (r.n < r.w / 10) return { error: `line plot without a curve (${r.n} curve pixels)` };
	return { w: r.w, h: r.h, fracNonBg: r.n / (r.w * r.h), lumStd: 0, colours: 0, curvePixels: r.n };
}
/** Pixel statistics of the largest visible graphics canvas, everything else hidden (overlays do not count). */
async function canvasStats(page: Page): Promise<{ w: number; h: number; fracNonBg: number; lumStd: number; colours: number } | { error: string }> {
	const box = await page.evaluate(() => {
		let best: HTMLCanvasElement | null = null, area = 0;
		for (const c of document.querySelectorAll<HTMLCanvasElement>('.host canvas')) { const r = c.getBoundingClientRect(); if (r.width * r.height > area && getComputedStyle(c).visibility !== 'hidden') { area = r.width * r.height; best = c; } }
		if (!best) return null;
		best.setAttribute('data-e2e', '1');
		const st = document.createElement('style');
		st.id = 'e2e-hide';
		st.textContent = 'body * { visibility: hidden !important; } canvas[data-e2e] { visibility: visible !important; }';
		document.head.appendChild(st);
		const r = best.getBoundingClientRect();
		return { x: r.x, y: r.y, width: r.width, height: r.height };
	});
	if (!box || box.width < 2 || box.height < 2) { await page.evaluate(() => { document.getElementById('e2e-hide')?.remove(); document.querySelector('canvas[data-e2e]')?.removeAttribute('data-e2e'); }); return lineStats(page); }
	let png: Buffer;
	try { png = await page.screenshot({ clip: box, timeout: 15000 }); }
	finally { await page.evaluate(() => { document.getElementById('e2e-hide')?.remove(); document.querySelector('canvas[data-e2e]')?.removeAttribute('data-e2e'); }).catch(() => undefined); }
	return page.evaluate(async (b64) => {
		const img = new Image();
		img.src = `data:image/png;base64,${b64}`;
		await img.decode();
		const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d')!;
		g.drawImage(img, 0, 0);
		const d = g.getImageData(0, 0, img.width, img.height).data, n = img.width * img.height;
		const bins = new Map<number, number>();
		let s = 0, s2 = 0;
		for (let i = 0; i < d.length; i += 4) {
			const k = ((d[i]! >> 3) << 10) | ((d[i + 1]! >> 3) << 5) | (d[i + 2]! >> 3);
			bins.set(k, (bins.get(k) ?? 0) + 1);
			const L = 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;
			s += L; s2 += L * L;
		}
		const top = Math.max(...bins.values());
		return { w: img.width, h: img.height, fracNonBg: 1 - top / n, lumStd: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)), colours: bins.size };
	}, png.toString('base64'));
}
const NOT_BLANK = 0.0005;

// ---------------------------------------------------------------------------------------------------- references
type Tol = { rel?: number; abs?: number; after?: string };
type Extract = { kind: string; name?: string; index?: number; floor?: number; offset?: number; node?: string; step?: unknown; field?: string; component?: number; point?: number[] };
type Ref = { metric_id?: string; value?: unknown; unit?: string; tolerance?: Tol; gate?: boolean; extract?: Extract; spec?: unknown };
type Case = { id: string; spec?: unknown; status?: string; references?: Ref[]; targets?: Ref[] };
const caseFiles = new Map<string, string>();
for (const cls of ['a', 'b', 'c']) {
	const d = join(REPO, 'eval/cases', cls);
	if (existsSync(d)) for (const f of readdirSync(d)) if (f.endsWith('.yaml')) caseFiles.set(f.slice(0, -5), join(d, f));
}
function loadCase(id: string): Case | null {
	const f = caseFiles.get(id);
	if (!f) return null;
	try { const y = parseYaml(readFileSync(f, 'utf8')) as { data?: unknown }; return y.data && typeof y.data === 'object' ? (y.data as Case) : null; } catch { return null; }
}
/** Does a case (or reference) spec name this sims file as its model, unchanged? */
function specNames(spec: unknown, simPath: string): { match: boolean; pending: boolean; why: string } {
	if (typeof spec === 'string') return spec === simPath ? { match: true, pending: false, why: 'case spec' } : { match: false, pending: false, why: `case spec is ${spec}` };
	if (spec && typeof spec === 'object') {
		const o = spec as Record<string, unknown>;
		if (typeof o.sim === 'string') {
			if (o.sim !== simPath) return { match: false, pending: false, why: `case spec is ${o.sim}` };
			return o.params || o.study ? { match: false, pending: false, why: 'case spec overrides params or study of this sims file' } : { match: true, pending: false, why: 'case spec (sim)' };
		}
		if (o.status === 'pending') return o.ref === simPath ? { match: true, pending: true, why: 'case spec pending, ref names this sims file' } : { match: false, pending: true, why: `case spec pending${typeof o.ref === 'string' ? `, ref ${o.ref}` : ''}` };
		if (o.schema) return { match: false, pending: false, why: 'case carries an inline spec' };
	}
	return { match: false, pending: false, why: 'case has no spec' };
}
const DIMLESS = new Set(['', '1', '-', 'dimensionless']);
const unitCore = (u: string | undefined) => { const s = (u ?? '').trim(); const m = /^(\S*)\s+\([^()]*\)$/.exec(s); return m && DIMLESS.has(m[1]!) ? m[1]! : s; };
/** Same rule as the harness (packages/eval/src/registry.ts convertUnit): equal strings, dimensionless aliases, @amp/spec units. */
function convert(v: number, from: string | undefined, to: string | undefined): number | string {
	const a = unitCore(from), b = unitCore(to);
	if (a === b || (DIMLESS.has(a) && DIMLESS.has(b))) return v;
	try {
		const ua = units.parseUnit(DIMLESS.has(a) ? '1' : a), ub = units.parseUnit(DIMLESS.has(b) ? '1' : b);
		if (ua.dim.length !== ub.dim.length || ua.dim.some((x, i) => Math.abs(x - ub.dim[i]!) > 1e-12)) return `unit mismatch '${a}' vs '${b}'`;
		return (v * ua.factor + ua.offset - ub.offset) / ub.factor;
	} catch (e) { return `unit '${a}' -> '${b}': ${(e as Error).message}`; }
}
type ProbeQ = { key: string; field: string; component?: number; point: number[] };
type Planned = { case: string; metric: string; ref: number; unit: string; tol: Tol | null; gate: boolean; pending: boolean; extract: Extract; probe?: string; skip?: string };
/** Numeric references of the sim's paired cases, with the reason a reference is not compared. */
function planRefs(simId: string, evalCases: string[]): Planned[] {
	const simPath = `sims/${simId}.yaml`, out: Planned[] = [];
	for (const cid of evalCases) {
		const c = loadCase(cid);
		if (!c) { out.push({ case: cid, metric: '', ref: NaN, unit: '', tol: null, gate: false, pending: false, extract: { kind: '' }, skip: 'case file not found' }); continue; }
		for (const r of [...(c.references ?? []), ...(c.targets ?? [])]) {
			if (typeof r.value !== 'number') continue;
			const sp = specNames(r.spec ?? c.spec, simPath);
			const ex = r.extract ?? { kind: 'scalar' };
			const p: Planned = { case: cid, metric: r.metric_id ?? '', ref: r.value, unit: r.unit ?? '1', tol: r.tolerance ?? null, gate: r.gate !== false, pending: sp.pending, extract: ex };
			if (!sp.match) p.skip = sp.why;
			else if (ex.kind === 'probe') {
				if (!ex.point || !(ex.field ?? ex.name)) p.skip = 'probe extract without point or field';
				else p.probe = `${ex.field ?? ex.name}|${ex.component ?? ''}|${ex.point.join(',')}`;
			} else if (ex.kind === 'eigen' && typeof ex.index !== 'number') p.skip = 'eigen extract without index (array target)';
			else if (ex.kind === 'result' && ex.step !== undefined && ex.step !== 'last') p.skip = `result extract at step ${String(ex.step)} (headlines show the last step)`;
			else if (!['scalar', 'eigen', 'result', 'probe'].includes(ex.kind)) p.skip = `extract kind '${ex.kind}' not evaluated by the e2e smoke`;
			out.push(p);
		}
	}
	return out;
}
type BrowserSol = { scalars: Record<string, { value: number; unit?: string }>; steps: { kind: string; unit: string; values: number[] } | null; results: Record<string, { value: number; unit: string } | { error: string }>; probes: Record<string, { value: number | null; unit: string } | { error: string }> };
function compare(p: Planned, b: BrowserSol) {
	const base = { case: p.case, metric: p.metric, extract: p.extract.kind, ref: p.ref, unit: p.unit, tol: p.tol, gate: p.gate, casePending: p.pending };
	if (p.skip) return { ...base, status: 'skipped', reason: p.skip };
	let v: number | string;
	const ex = p.extract;
	if (ex.kind === 'scalar') {
		const s = b.scalars[ex.name ?? p.metric];
		v = s ? convert(s.value, s.unit, p.unit) : `no scalar '${ex.name ?? p.metric}' (has ${Object.keys(b.scalars).join(', ') || 'none'})`;
	} else if (ex.kind === 'eigen') {
		if (!b.steps || b.steps.kind !== 'eigen') v = `solution has no eigen steps (${b.steps?.kind ?? 'none'})`;
		else {
			const conv = b.steps.values.map((x) => convert(x, b.steps!.unit, p.unit));
			const bad = conv.find((x) => typeof x === 'string');
			if (bad !== undefined) v = bad as string;
			else { const sel = selectEigen(conv as number[], ex.index!, { ...(ex.floor !== undefined ? { floor: ex.floor } : {}), ...(ex.offset !== undefined ? { offset: ex.offset } : {}) }); v = sel.reason ?? sel.value; }
		}
	} else if (ex.kind === 'result') {
		const r = b.results[ex.node ?? ''];
		v = !r ? `result '${ex.node}' not evaluated` : 'error' in r ? r.error : convert(r.value, r.unit, p.unit);
	} else {
		const r = b.probes[p.probe!];
		v = !r ? 'probe not evaluated' : 'error' in r ? r.error : r.value === null ? 'probe point outside the mesh' : convert(r.value, r.unit, p.unit);
	}
	if (typeof v === 'string' || !Number.isFinite(v)) return { ...base, status: 'pending', reason: String(v) };
	const absErr = Math.abs(v - p.ref), relErr = p.ref !== 0 ? absErr / Math.abs(p.ref) : Infinity;
	const within = !p.tol || (p.tol.rel === undefined && p.tol.abs === undefined) ? null : (p.tol.rel !== undefined && relErr <= p.tol.rel) || (p.tol.abs !== undefined && absErr <= p.tol.abs);
	return { ...base, value: v, absErr, relErr, status: within === null ? 'no-tolerance' : within ? 'within' : 'outside' };
}

// ---------------------------------------------------------------------------------------------------- checks
type W = Window & Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Verdict = 'pass' | 'warn' | 'fail';
const results: Array<{ kind: string; id: string; verdict: Verdict; failures: string[]; warns: string[]; info: Record<string, unknown> }> = [];
function record(kind: string, id: string, failures: string[], warns: string[], info: Record<string, unknown>) {
	const verdict: Verdict = failures.length ? 'fail' : warns.length ? 'warn' : 'pass';
	results.push({ kind, id, verdict, failures, warns, info });
	emit({ kind, id, verdict, failures, warns, ...info });
	say(`${kind} ${id}: ${verdict}${failures.length ? ` (${failures.join('; ').slice(0, 300)})` : ''}`);
}
/** Known app issues (DevLog-038 s.5): console errors they cause are counted in `known`, not failed; remove once fixed. */
// B1: preload.server.ts names build-manifest chunks whenever .svelte-kit/output exists, also under vite dev -> 404s.
// Checked: a 404 counts as B1 only when its path is one of the page's own <link rel=modulepreload> hrefs.
const KNOWN: Array<{ re: RegExp; id: string; check?: (m: string, preloads: readonly string[]) => boolean }> = [
	{ re: /status of 404 \(Not Found\) \[\/_app\/immutable\//, id: 'B1 dev modulepreload of stale build chunks', check: (m, pl) => pl.includes(/\[([^\]]+)\]$/.exec(m)?.[1] ?? '') }
];
/** Paths of the page's modulepreload links (B1 check); collected before the page closes. */
const preloadsOf = (p: Page) => p.evaluate(() => [...document.querySelectorAll<HTMLLinkElement>('link[rel=modulepreload]')].map((l) => new URL(l.href).pathname)).catch(() => [] as string[]);
function errorFailures(e: Errors, info: Record<string, unknown>, preloads: readonly string[] = []): string[] {
	const known: Record<string, number> = {};
	const con = e.console.filter((m) => { const k = KNOWN.find((x) => x.re.test(m) && (!x.check || x.check(m, preloads))); if (k) known[k.id] = (known[k.id] ?? 0) + 1; return !k; });
	if (Object.keys(known).length) info.known = known;
	return [...e.page.map((m) => `uncaught: ${m}`), ...con.map((m) => `console error: ${m}`)];
}
const TRANSIENT = /Outdated Optimize Dep|Failed to fetch dynamically imported module|Execution context was destroyed|net::ERR_ABORTED/;

type AppMods = { simIds: string[]; heroes: string[]; catalog: Array<{ id: string; title: string; dimension: string; physics: string[]; evalCases: string[]; analog?: string; category: string; ref: { status: string } }>; hidden: string[]; listed: string[]; hiddenSource: string };
async function appModules(b: Browser): Promise<AppMods> {
	const { page } = await newPage(b);
	try {
		await page.goto(origin + '/', { waitUntil: 'load', timeout: 120000 * TS });
		return await page.evaluate(async () => {
			const c = (await import(/* @vite-ignore */ '/src/lib/library/catalog.ts' as string)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
			const s = (await import(/* @vite-ignore */ '/src/lib/sims.ts' as string)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
			const cat = c.CATALOG as Array<{ id: string; title: string; dimension: string; physics: string[]; evalCases: string[]; analog?: string; category: string; ref: { status: string } }>;
			// the app's listing rule (catalog.ts HIDDEN_ANALOGS / listedIds / LISTED_ENTRIES / libraryFor, DevLog-040): the
			// landing shows libraryFor(listedIds(SIM_IDS), LISTED_ENTRIES), i.e. every listed sims file once
			const hidden: string[] = [...(c.HIDDEN_ANALOGS as Set<string>)];
			const lib = c.libraryFor(c.listedIds(s.SIM_IDS), c.LISTED_ENTRIES) as { entries: Array<{ id: string }>; uncatalogued: string[] };
			const listed = [...lib.entries.map((e) => e.id), ...lib.uncatalogued].sort();
			return { simIds: s.SIM_IDS as string[], heroes: s.HEROES as string[], catalog: cat.map((e) => ({ id: e.id, title: e.title, dimension: e.dimension, physics: e.physics, evalCases: e.evalCases, ...(e.analog ? { analog: e.analog } : {}), category: e.category, ref: { status: e.ref.status } })), hidden, listed, hiddenSource: 'catalog.ts HIDDEN_ANALOGS, listedIds, LISTED_ENTRIES, libraryFor' };
		});
	} finally { await closePage(page); }
}

async function checkLanding(b: Browser, mods: AppMods) {
	const { page, errs } = await newPage(b);
	const fails: string[] = [], info: Record<string, unknown> = {};
	try {
		await page.goto(origin + '/', { waitUntil: 'load', timeout: 60000 * TS });
		await page.waitForSelector('.card', { timeout: 60000 * TS });
		await page.waitForTimeout(300);
		const listed = mods.listed;
		const n = await page.locator('.card').count();
		const cnt = ((await page.locator('.cnt').count()) ? await page.locator('.cnt').first().textContent({ timeout: 2000 }) : null)?.trim() ?? null;
		info.cards = n; info.expected = listed.length; info.counter = cnt; info.hidden = mods.hidden; info.hiddenSource = mods.hiddenSource;
		if (n !== listed.length) fails.push(`landing shows ${n} cards, library has ${listed.length} (libraryFor(listedIds(SIM_IDS), LISTED_ENTRIES))`);
		const ids = (await page.locator('.card a.hit').evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).searchParams.get('sim') ?? ''))).sort();
		if (JSON.stringify(ids) !== JSON.stringify(listed)) fails.push(`landing cards [${ids.filter((x) => !listed.includes(x)).join(', ')}] not listed / [${listed.filter((x) => !ids.includes(x)).join(', ')}] missing`);
		if (cnt && cnt !== `${n} / ${n}`) fails.push(`counter reads '${cnt}', expected '${n} / ${n}'`);
		// search: expected hits from the app's own matches() over the listed catalog entries, plus uncatalogued ids containing every word
		const q = 'acoustics';
		const expect = await page.evaluate(async ({ q, ids }) => {
			const c = (await import(/* @vite-ignore */ '/src/lib/library/catalog.ts' as string)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
			const lib = c.libraryFor(c.listedIds(ids), c.LISTED_ENTRIES) as { entries: Array<{ id: string }>; uncatalogued: string[] };
			const hits = lib.entries.filter((e) => c.matches(e, q)).map((e) => e.id);
			const others = lib.uncatalogued.filter((id) => q.split(/\s+/).every((w) => id.toLowerCase().includes(w)));
			return [...hits, ...others].sort();
		}, { q, ids: mods.simIds });
		// typed once: the wait ends when the list is right, and the comparison below decides
		const typed = async () => {
			await page.waitForFunction((want) => { const as = [...document.querySelectorAll<HTMLAnchorElement>('.card a.hit')]; return as.length === want.length && as.every((a) => want.includes(new URL(a.href).searchParams.get('sim') ?? '')); }, expect, { timeout: 15000 * TS }).catch(() => undefined);
			return (await page.locator('.card a.hit').evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).searchParams.get('sim') ?? ''))).sort();
		};
		await page.locator('input[type=search]').fill(q);
		const shown = await typed();
		info.search = { q, shown: shown.length, expected: expect.length };
		if (JSON.stringify(shown) !== JSON.stringify(expect)) fails.push(`search '${q}' shows [${shown.join(', ')}], expected [${expect.join(', ')}]`);
		if (!(expect.length > 0 && expect.length < n)) fails.push(`search '${q}' does not narrow the list (${expect.length} of ${n})`);
		await page.locator('input[type=search]').fill('');
		await page.waitForFunction((k) => document.querySelectorAll('.card').length === k, n, { timeout: 15000 * TS }).catch(() => undefined);
		const back = await page.locator('.card').count();
		if (back !== n) fails.push(`clearing the search shows ${back} cards, expected ${n}`);
		// a slow connection: the page is there, its scripts are not
		const slow = async (path: string, text: string, rows: string) => {
			let release = () => {};
			const held = new Promise<void>((r) => { release = r; });
			await page.route('**/*', async (r) => { if (r.request().resourceType() === 'script') await held; await r.continue().catch(() => undefined); });
			await page.goto(origin + path, { waitUntil: 'commit', timeout: 60000 * TS });
			await page.waitForSelector(rows, { timeout: 60000 * TS });
			const before = await page.locator(rows).count();
			await page.locator('input[type=search]').fill(text);
			if ((await page.locator(rows).count()) !== before) fails.push(`${path}: the scripts were not held back`);
			release();
			return before;
		};
		await slow('/', q, '.card');
		const early = await typed();
		if (JSON.stringify(early) !== JSON.stringify(expect)) fails.push(`'${q}' typed before the page started shows ${early.length} cards, expected ${expect.length}`);
		await page.unroute('**/*');
		const rows = await slow('/materials', 'silicon', '.page tbody tr');
		await page.waitForFunction((k) => { const m = document.querySelectorAll('.page tbody tr').length; return m > 0 && m < k; }, rows, { timeout: 15000 * TS }).catch(() => undefined);
		const left = await page.locator('.page tbody tr').count(), kept = await page.locator('input[type=search]').inputValue();
		if (!(left > 0 && left < rows) || kept !== 'silicon') fails.push(`'silicon' typed before the materials list started: ${left} of ${rows} rows, the field holds '${kept}'`);
		await page.unroute('**/*');
	} catch (e) { fails.push(`landing: ${(e as Error).message.split('\n')[0]}`); }
	fails.push(...errorFailures(errs, info, await preloadsOf(page)));
	await closePage(page);
	record('landing', '/', fails, [], info);
}

/** a page open since before a release names files that are gone: the mesh behind the banner and the large picture stay */
async function checkGone(b: Browser) {
	const { page } = await newPage(b);
	const fails: string[] = [], info: Record<string, unknown> = {};
	try {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.clock.install();
		await page.goto(origin + '/', { waitUntil: 'load', timeout: 60000 * TS });
		const seen = () => page.evaluate(() => {
			const good = (q: string) => [...document.querySelectorAll<HTMLImageElement>(q)].map((x) => x.complete && x.naturalWidth > 0);
			return { meshes: good('.banner .back img'), pictures: good('.banner .shot img') };
		});
		const good = (x: Awaited<ReturnType<typeof seen>>) => x.meshes.some(Boolean) && x.pictures.some(Boolean);
		for (let k = 0; k < 50 && !good(await seen()); k++) { await page.clock.runFor(100); await page.waitForTimeout(100); }
		if (!good(await seen())) fails.push('no mesh or no picture at the start');
		let blocked = 0;
		await page.route('**/previews/banner/**', (r) => { blocked++; return r.abort(); });
		for (let k = 0; k < 3; k++) {
			await page.clock.runFor(17000); await page.waitForTimeout(150); await page.clock.runFor(1500);
			const x = await seen();
			if (!good(x)) fails.push(`after ${k + 1} changes without files: meshes ${x.meshes.join(', ')}, pictures ${x.pictures.join(', ')}`);
		}
		info.blocked = blocked;
		// every mesh and picture is asked for once per turn, not again and again
		if (!blocked || blocked > 120) fails.push(`${blocked} requests for files that are gone`);
	} catch (e) { fails.push(`gone: ${(e as Error).message.split('\n')[0]}`); }
	await closePage(page);
	record('gone', '/', fails, [], info);
}

/** /workbench without a model: four steps, then a finished model in the workbench (more in start-check.ts) */
async function checkStart(b: Browser) {
	const { page } = await newPage(b);
	const fails: string[] = [], info: Record<string, unknown> = {};
	try {
		await page.goto(`${origin}/workbench`, { waitUntil: 'load', timeout: 60000 * TS });
		const go = page.locator('main.start .go');
		await page.locator('main.start .tile', { hasText: '2D' }).click({ timeout: 60000 * TS });
		if ((await page.locator('main.start .tile', { hasText: '2D' }).getAttribute('aria-pressed')) !== 'true') fails.push('2D is not chosen');
		for (let i = 0; i < 4; i++) await go.click();
		type W = { __ampWorkbench?: { session?: { meshInfo?: unknown; model: { data: { title: string } } } } };
		await page.waitForFunction(() => location.search.startsWith('?own=') && !!(window as unknown as W).__ampWorkbench?.session?.meshInfo, null, { timeout: 60000 * TS });
		info.title = await page.evaluate(() => (window as unknown as W).__ampWorkbench!.session!.model.data.title);
	} catch (e) { fails.push(`start: ${(e as Error).message.split('\n')[0]}`); }
	await closePage(page);
	record('start page', '/workbench', fails, [], info);
}

/** a script of the open page is gone, as after a release: a plain message, and the page loaded again has the changes of the model */
async function checkNewVersion(b: Browser) {
	const { page } = await newPage(b);
	const fails: string[] = [], info: Record<string, unknown> = {};
	type W = { __ampWorkbench?: { session?: { meshInfo?: unknown; model: { data: { params: Record<string, unknown> }; edit(f: () => unknown, why: string): Promise<unknown> } } } };
	const ready = () => page.waitForFunction(() => !!(window as unknown as W).__ampWorkbench?.session?.meshInfo, null, { timeout: 60000 * TS });
	const has = () => page.evaluate(() => 'kept_over_the_release' in (window as unknown as W).__ampWorkbench!.session!.model.data.params);
	const box = page.locator('[data-new-version]');
	try {
		await page.goto(`${origin}/workbench?sim=kirsch-plate`, { waitUntil: 'load', timeout: 60000 * TS });
		await ready();
		await page.evaluate(() => (window as unknown as W).__ampWorkbench!.session!.model.edit(() => [{ op: 'add', path: '/params/kept_over_the_release', value: { value: 1, unit: 'mm' } }], 'a parameter'));
		if (!(await has())) fails.push('the model was not changed');
		if (await box.count()) fails.push('the message shows although nothing is missing');
		// the dev server does not send the event of a built page whose script is gone, and has no version to ask for
		await page.evaluate(() => dispatchEvent(new Event('vite:preloadError', { cancelable: true })));
		await box.waitFor({ timeout: 15000 * TS });
		info.text = await box.locator('span').textContent();
		await Promise.all([page.waitForEvent('load', { timeout: 30000 * TS }), box.getByRole('button', { name: 'Load the page again' }).click()]);
		await ready();
		if (!(await has())) fails.push('the change of the model is lost after loading the page again');
		if (await box.count()) fails.push('the message is still there after loading the page again');
	} catch (e) { fails.push(`new version: ${(e as Error).message.split('\n')[0]}`); }
	await closePage(page);
	record('new version', '/workbench', fails, [], info);
}

/** the convergence plot during a sweep and a time study: once drawn, only curves, axes, ticks and the title of the point change; an x axis only grows */
async function checkSteady(b: Browser, sims = ['silicon-diode', 'graphene-heater-ring-step']) {
	const { page, errs } = await newPage(b);
	const fails: string[] = [], info: Record<string, unknown> = {};
	try {
		for (const sim of sims) {
			await page.setViewportSize({ width: 1440, height: 900 });
			await page.goto(`${origin}/workbench?sim=${sim}`, { waitUntil: 'load', timeout: 60000 * TS });
			await page.waitForFunction(() => (window as unknown as W).__ampWorkbench?.session?.status === 'meshed', null, { timeout: 60000 * TS });
			await page.evaluate(() => {
				const root = document.querySelector('.graphics .cvp') as HTMLElement, seen = { on: false, changed: [] as string[], moved: 0, titles: [] as string[], box: '', ends: new Map<string, number>(), grew: 0, back: 0 };
				(window as unknown as { __steady: typeof seen }).__steady = seen;
				new MutationObserver((ms) => { if (seen.on && root.offsetWidth) for (const m of ms) for (const n of [...m.addedNodes, ...m.removedNodes]) if (n instanceof Element) seen.changed.push(`${n.tagName.toLowerCase()} ${n.textContent?.slice(0, 30)}`); }).observe(root, { subtree: true, childList: true });
				const look = () => {
					if (root.offsetWidth && root.querySelector('canvas')) {
						const box = [...root.querySelectorAll('section, canvas, .bar > *')].filter((x) => !x.classList.contains('of')).map((x) => { const r = x.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }).join(' ');
						if (seen.on && box !== seen.box) seen.moved++;
						// the first frame gives the plots their size
						seen.on = seen.box !== ''; seen.box = box;
						for (const q of root.querySelectorAll('section')) {
							const name = q.getAttribute('aria-label') ?? '', end = Number(q.querySelector('canvas')?.dataset.x?.split(' ')[1] || NaN), was = seen.ends.get(name);
							if (was !== undefined && end > was) seen.grew++;
							if (was !== undefined && end < was) seen.back++;
							if (Number.isFinite(end)) seen.ends.set(name, end);
						}
						const t = root.querySelector('.of')?.textContent ?? '';
						if (t !== seen.titles.at(-1)) seen.titles.push(t);
					}
					requestAnimationFrame(look);
				};
				look();
			});
			await page.locator('header .tools button').filter({ hasText: /^\s*Compute\s*$/ }).click({ timeout: 10000 });
			await page.waitForFunction(() => { const s = (window as unknown as W).__ampWorkbench.session; return s.status === 'solved' && s.fresh; }, null, { timeout: 120000 * TS });
			const r = await page.evaluate(() => (window as unknown as { __steady: { on: boolean; changed: string[]; moved: number; titles: string[]; grew: number; back: number } }).__steady);
			info[sim] = { changed: r.changed.length, moved: r.moved, titles: r.titles.length, grew: r.grew, back: r.back };
			if (!r.on) fails.push(`${sim}: the plot did not show during the run`);
			if (r.changed.length) fails.push(`${sim}: ${r.changed.length} elements came or went while the plot was drawn: ${r.changed.slice(0, 4).join('; ')}`);
			if (r.moved) fails.push(`${sim}: the plots moved ${r.moved} times`);
			if (!r.grew || r.back) fails.push(`${sim}: the x axes grew ${r.grew} times and went back ${r.back} times`);
			if (new Set(r.titles).size !== r.titles.length) fails.push(`${sim}: a sweep point came back: ${r.titles.join(' | ')}`);
			await page.waitForTimeout(300);
			if ((await page.locator('.gtabs [aria-selected=true]').textContent()) !== 'Result') fails.push(`${sim}: the result did not come to the front`);
		}
	} catch (e) { fails.push(`steady: ${(e as Error).message.split('\n')[0]}`); }
	fails.push(...errorFailures(errs, info, await preloadsOf(page)));
	await closePage(page);
	record('steady', sims.join(', '), fails, [], info);
}

/** what a solve opens: the plot of the card with its node in the tree; what the visitor picked, solved again or types stays */
async function checkOpens(b: Browser) {
	const sim = 'hot-arm-actuator', plots = ['/results/plots/0', '/results/plots/1'] as const;
	const { page, errs } = await newPage(b);
	const fails: string[] = [], info: Record<string, unknown> = {};
	const open = async (hash = '', size = { width: 1440, height: 900 }) => {
		await page.setViewportSize(size);
		await page.goto('about:blank');
		await page.goto(`${origin}/workbench?sim=${sim}${hash}`, { waitUntil: 'load', timeout: 60000 * TS });
		await page.waitForFunction(() => (window as unknown as W).__ampWorkbench?.session?.status === 'meshed', null, { timeout: 60000 * TS });
	};
	const solve = async (during?: () => Promise<unknown>) => {
		const n = await page.evaluate(() => (window as unknown as W).__ampWorkbench.session.solvedSeq as number);
		await page.locator('header .tools button').filter({ hasText: /^\s*Compute\s*$/ }).click({ timeout: 10000 });
		if (during) { await during(); if (await page.evaluate((k) => (window as unknown as W).__ampWorkbench.session.solvedSeq !== k, n)) fails.push('the solve was over before the visitor acted'); }
		await page.waitForFunction((k) => (window as unknown as W).__ampWorkbench.session.solvedSeq > k, n, { timeout: 120000 * TS });
		await page.waitForTimeout(400);
	};
	const row = (p: string) => page.evaluate((q) => { const e = [...document.querySelectorAll<HTMLElement>('.tree [role=treeitem]')].find((x) => x.dataset.tip?.split('\n')[0] === q); e?.click(); return !!e; }, p);
	const at = () => page.evaluate(() => {
		const w = (window as unknown as W).__ampWorkbench.plots, e = document.querySelector<HTMLElement>('.tree [aria-selected=true]'), box = e?.closest('.pb')?.getBoundingClientRect(), y = e?.getBoundingClientRect();
		return { view: w.shown as string, node: e?.dataset.tip?.split('\n')[0] ?? '', seen: !!box && !!y && y.top >= box.top - 1 && y.bottom <= box.bottom + 1, page: scrollY, fill: e ? getComputedStyle(e).backgroundColor : '', pane: [...document.querySelectorAll('.mshow')].map((x) => x.className).join('; ') };
	});
	const want = async (what: string, view: string, node: string, scrolled = true) => {
		const a = await at(); info[what] = a;
		if (a.view !== view || a.node !== node) fails.push(`${what}: in view is ${a.view}, the tree selects ${a.node}; wanted ${view} and ${node}`);
		if (scrolled && !a.seen) fails.push(`${what}: the selected row is out of view`);
		if (a.page) fails.push(`${what}: the page scrolled by ${a.page}`);
	};
	try {
		// a low window: the plots are below the edge of the tree
		await open('', { width: 1440, height: 560 });
		await solve(); await want('first Compute', plots[0], plots[0]);
		await row(plots[1]); await row('/params');
		await solve(); await want('Compute again', plots[1], plots[1]);
		await solve(() => row('/params')); await want('a row picked during the run', plots[1], '/params', false);
		await page.locator('.settings input').first().click();
		await solve(async () => { await page.locator('.settings input').first().click(); await page.keyboard.type('7'); });
		await want('typing during the run', plots[1], '/params', false);
		if (!(await page.evaluate(() => !!document.activeElement?.matches('.settings input') && (document.activeElement as HTMLInputElement).value.includes('7')))) fails.push('typing during the run: the field lost the focus or its text');
		await open(); await row(plots[1]); await row('/params');
		await solve(); await want('a plot picked before', plots[1], plots[1]);
		await open('', { width: 390, height: 780 });
		await solve(); await want('phone', plots[0], plots[0], false);
		if (!/graphics/.test((await at()).pane) || /settings|tree/.test((await at()).pane)) fails.push(`phone: open is ${(await at()).pane}`);
	} catch (e) { fails.push(`opens: ${(e as Error).message.split('\n')[0]}`); }
	fails.push(...errorFailures(errs, info, await preloadsOf(page)));
	await closePage(page);
	record('opens', sim, fails, [], info);
}

const statusOf = (page: Page, hook: string) => page.evaluate((h) => { const s = (window as unknown as W)[h]?.session; return s ? { status: s.status as string, fresh: !!s.fresh, error: String(s.error ?? '').slice(0, 500), reasons: (s.reasons ?? []) as string[], ms: s.lastOutcomeMs as number, stats: s.solution?.stats ?? null, mesh: s.meshInfo ? { cells: s.meshInfo.cells, nodes: s.meshInfo.nodes, type: s.meshInfo.type, qmin: s.meshInfo.qmin } : null, sweep: s.sweep ? { points: s.sweep.points.length, done: s.sweep.points.filter((p: { status: string }) => p.status === 'solved').length } : null } : null; }, hook);

async function checkControls(b: Browser) {
	const { page, errs } = await newPage(b);
	const fails: string[] = [], info: Record<string, unknown> = {};
	const tab = () => page.locator('.bottom [role=tab][aria-selected=true]').first().textContent({ timeout: 5000 });
	const solved = () => page.waitForFunction(() => { const s = (window as unknown as W).__ampWorkbench.session; return s.status === 'solved' && s.fresh; }, null, { timeout: 60000 * TS });
	const compute = () => page.locator('header .tools button').filter({ hasText: /^\s*Compute\s*$/ }).click({ timeout: 10000 });
	/** the page gets the answers of the solver only when they are let go: a run lasts as long as its check, on any machine */
	const hold = (on: boolean) => page.evaluate((x) => (window as unknown as { __hold(x: boolean): void }).__hold(x), on);
	await page.addInitScript(() => {
		let held = false, kept: Array<() => void> = [];
		(window as unknown as { __hold(x: boolean): void }).__hold = (x) => { held = x; if (!x) { const k = kept; kept = []; for (const f of k) f(); } };
		const own = Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage')!;
		window.Worker = class extends Worker {
			constructor(url: string | URL, o?: WorkerOptions) {
				super(url, o);
				if (o?.name === 'amp-runner') Object.defineProperty(this, 'onmessage', { configurable: true, get: () => own.get!.call(this), set: (f: ((e: MessageEvent) => void) | null) => own.set!.call(this, f && ((e: MessageEvent) => { if (held) kept.push(() => f(e)); else f(e); })) });
			}
		};
	});
	try {
		// one start per page; the header follows the width of the window by its styles alone
		for (const route of ['/', '/materials', '/about']) for (const w of [1440, 390, 360]) {
			await page.setViewportSize({ width: w, height: 900 });
			if (w === 1440) await page.goto(origin + route, { waitUntil: 'load', timeout: 60000 * TS });
			await drawn(page);
			const nav = page.locator('header nav a'), box = await nav.filter({ hasText: /^About$/ }).boundingBox(), next = await nav.first().boundingBox();
			if (!box || !next || box.y !== next.y || box.x + box.width > w) fails.push(`${route} at ${w}: About link ${JSON.stringify(box)}, first link ${JSON.stringify(next)}`);
			if (route !== '/about') continue;
			const link = page.getByRole('link', { name: 'GitHub', exact: true });
			if (!(await link.isVisible()) || !(await link.locator('svg').count())) fails.push(`${route} at ${w}: no GitHub link with its mark`);
			if (!/^Version \d+\.\d+\.\d+/.test((await page.locator('main .meta').textContent())?.trim() ?? '')) fails.push(`${route} at ${w}: no version`);
		}
		// the short run of CI solves at the wide window only; the full run before a release also at phone width
		for (const w of A.quick ? [1440] : [1440, 390]) {
			await page.setViewportSize({ width: w, height: 900 });
			await page.goto(`${origin}/workbench?sim=steel-bar-rectangular`, { waitUntil: 'load', timeout: 60000 * TS });
			await page.waitForFunction(() => (window as unknown as W).__ampWorkbench?.session?.status === 'meshed', null, { timeout: 60000 * TS });
			await compute();
			await page.waitForTimeout(100);
			if ((await tab()) !== 'Progress' || !(await page.locator('.bottom').isVisible())) fails.push(`${w}: Compute shows '${await tab()}', not Progress`);
			await solved();
			await page.waitForTimeout(500);
			if ((await tab()) !== 'Progress') fails.push(`${w}: '${await tab()}' at the end of the run, not Progress`);
			const steps = await page.locator('.bottom .pg .tag').allTextContents();
			if (steps.length < 3 || steps.some((x) => x !== 'done')) fails.push(`${w}: steps after a solve: ${steps.join(', ')}`);
			if (w === 1440) {
				const h = () => page.locator('.bottom').evaluate((e) => Math.round(e.getBoundingClientRect().height));
				const open = await h();
				await page.getByRole('button', { name: 'Hide bottom panel' }).click();
				if ((await h()) >= open) fails.push('the bottom panel did not hide');
				await hold(true);
				await compute();
				await page.waitForTimeout(100);
				if ((await h()) !== open || (await tab()) !== 'Progress') fails.push(`Compute with a hidden panel: ${await h()} px, '${await tab()}'; before ${open} px`);
				await page.getByRole('button', { name: 'Hide bottom panel' }).click();
				if ((await page.evaluate(() => (window as unknown as W).__ampWorkbench.session.status)) !== 'solving') fails.push('the run ended before the panel was hidden');
				await hold(false);
				await solved();
				await page.waitForTimeout(500);
				if ((await h()) >= open) fails.push('the panel hidden during the run came back');
			}
			await hold(true);
			await compute();
			await page.waitForTimeout(100);
			await page.locator('.bottom [role=tab]').filter({ hasText: /^Log$/ }).click();
			const running = await page.evaluate(() => (window as unknown as W).__ampWorkbench.session.status);
			if (running !== 'solving') fails.push(`${w}: the run ended before the tab was picked (${running})`);
			await hold(false);
			await solved();
			await page.waitForTimeout(500);
			if ((await tab()) !== 'Log') fails.push(`${w}: the picked tab did not stay: '${await tab()}'`);
		}
	} catch (e) { fails.push(`controls: ${(e as Error).message.split('\n')[0]}`); }
	fails.push(...errorFailures(errs, info, await preloadsOf(page)));
	await closePage(page);
	record('controls', 'header link, Compute', fails, [], info);
}

/** pages of one check: its own visitor per step, faults gathered under the name of the step */
function panelKit(b: Browser) {
	const fails: string[] = [], info: Record<string, unknown> = {};
	const on = async (w: number, what: string, f: (p: Page) => Promise<void>) => {
		const { page, errs } = await newPage(b);
		await page.setViewportSize({ width: w, height: 900 });
		try { await f(page); } catch (e) { fails.push(`${what} at ${w}: ${(e as Error).message.split('\n')[0]}`); }
		fails.push(...errorFailures(errs, info, await preloadsOf(page)).map((x) => `${what} at ${w}: ${x}`));
		await closePage(page);
	};
	const need = (ok: boolean, text: string) => { if (!ok) fails.push(text); };
	const open = async (p: Page, id: string) => { await p.goto(`${origin}/workbench?sim=${id}`, { waitUntil: 'load', timeout: 60000 * TS }); await ready(p); };
	const ready = (p: Page, hook: '__ampWorkbench' | '__ampPlay' = '__ampWorkbench') => p.waitForFunction((h) => !!(window as unknown as W)[h]?.session?.meshInfo, hook, { timeout: 60000 * TS });
	const compute = async (p: Page) => {
		await p.locator('header .tools button').filter({ hasText: /^\s*Compute\s*$/ }).click({ timeout: 10000 });
		await drawn(p);
		await p.waitForFunction(() => { const s = (window as unknown as W).__ampWorkbench.session; return s.status === 'solved' && s.fresh; }, null, { timeout: 60000 * TS });
		await drawn(p);
	};
	return { fails, info, on, need, open, ready, compute };
}

/** The drawing survives a hidden graphics pane: on a phone the tabs hide it, on a wide screen a panel changes its width.
 *  What is drawn when it comes back is compared with what the Fit button gives; a zoom of the visitor stays. */
async function checkView(b: Browser) {
	const { fails, info, on, need, open, compute } = panelKit(b);
	/** share of the canvas that is drawn on, once an eased fit (380 ms) is over */
	const share = async (p: Page) => { await p.waitForTimeout(900); await drawn(p); const c = await canvasStats(p); if ('error' in c) throw new Error(c.error); return c.fracNonBg; };
	const press = (p: Page, name: string) => p.locator(`section.graphics button[aria-label="${name}"]`).first().click({ timeout: 10000 });
	const tab = (p: Page, name: string) => p.locator('.mob button').filter({ hasText: name }).click({ timeout: 10000 });
	const away = async (p: Page) => { await tab(p, 'Settings'); await drawn(p); await p.waitForTimeout(500); await tab(p, 'Graphics'); };
	const turn = async (p: Page) => { await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(1300); await p.setViewportSize({ width: 390, height: 844 }); };
	const near = (x: number, y: number) => Math.abs(x - y) <= 0.05 * Math.max(x, y);
	const seen: Record<string, number[]> = {};
	/** the share now, and after Fit */
	const asFitted = async (p: Page, what: string) => {
		const got = await share(p);
		await press(p, 'Zoom to fit');
		const want = await share(p);
		(seen[what] = [got, want]).forEach((x, i, a) => (a[i] = Number(x.toFixed(4))));
		need(want > 0.01 && near(got, want), `${what}: ${(100 * got).toFixed(2)} % of the canvas is drawn on, after Fit ${(100 * want).toFixed(2)} %`);
	};
	for (const id of ['kirsch-plate', 'cylinder-cavity-axisym', 'steel-bar-rectangular']) await on(390, `view of ${id}`, async (p) => {
		await open(p, id);
		await share(p);
		await away(p); await away(p);
		await asFitted(p, `${id}, tabs at 390`);
		await turn(p);
		await asFitted(p, `${id}, phone turned`);
		await compute(p); // opens the Progress tab
		await tab(p, 'Graphics');
		await asFitted(p, `${id}, solved at 390`);
		await away(p); await away(p);
		await asFitted(p, `${id}, solved and tabs at 390`);
		await turn(p);
		await asFitted(p, `${id}, solved and turned`);
		// zoomed out by the visitor: it stays so, also after the tabs
		const box = (await p.locator('section.graphics canvas:visible').first().boundingBox())!;   // the convergence plot has canvases as well, out of sight
		const fit = await share(p);
		await p.mouse.move(box.x + box.width / 2, box.y + 0.6 * box.height);
		for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, 240); await p.waitForTimeout(60); }
		const own = await share(p);
		need(!near(own, fit), `${id}: the wheel does not zoom (${own} and ${fit} of the canvas)`);
		await away(p); await away(p);
		const kept = await share(p);
		seen[`${id}, own zoom`] = [own, kept].map((x) => Number(x.toFixed(4)));
		need(near(kept, own), `${id}: the zoom of the visitor is lost by the tabs (${(100 * own).toFixed(2)} % of the canvas, then ${(100 * kept).toFixed(2)} %)`);
	});
	await on(1440, 'view beside a hidden panel', async (p) => {
		await open(p, 'kirsch-plate');
		await compute(p);
		await p.getByRole('button', { name: 'Hide Settings' }).click();
		await asFitted(p, 'kirsch-plate, Settings hidden at 1440');
		await p.getByRole('button', { name: 'Show Settings' }).click();
		await asFitted(p, 'kirsch-plate, Settings shown at 1440');
	});
	record('view', 'graphics pane hidden and shown', fails, [], { ...info, seen });
}

/** The toolbar of the view is the same everywhere, and the tree can be worked by hand (DevLog-088). */
async function checkToolbar(b: Browser) {
	const { fails, info, on, need, open, compute } = panelKit(b);
	const places = (p: Page) => p.locator('.bars').evaluate((bar) => [...bar.querySelectorAll('button, select, input')].map((e, i) => { const q = e.getBoundingClientRect(); return `${i} ${(e.getAttribute('aria-label') ?? e.tagName).split(':')[0]!.replace(/^(Heat flux|Magnetic field) lines$/, 'Field lines').replace(/(Mode|Frequency|Time|Angle|Step)$/i, 'step')} ${[q.x, q.y, q.width, q.height].map(Math.round)}`; }));
	/** the tree, on the page of the last model: one start less */
	const tree = async (p: Page) => {
		const g = await p.locator('[role=tree]').evaluate((tree) => { const box = tree.parentElement!, q = box.getBoundingClientRect(); return { long: box.scrollHeight > box.clientHeight + 40, left: q.right - Math.max(...[...tree.querySelectorAll('button.add')].map((e) => e.getBoundingClientRect().right)), small: Math.min(...[...tree.querySelectorAll('button.add')].map((e) => Math.min(e.clientWidth, e.clientHeight))) }; });
		need(g.long && g.left >= 15 && g.small >= 20, `tree: ${JSON.stringify(g)} (an add button is at the scroll bar or under 20 px)`);
		const row = (x: string) => p.locator(`[role=treeitem][data-row="${x}"]`), n = () => p.locator('[role=treeitem][data-row^="/geometry/features/"]').count(), was = await n();
		await row('/geometry').click({ button: 'right' });
		await p.getByRole('menuitem', { name: 'rect', exact: true }).click();
		await p.waitForFunction((k) => document.querySelectorAll('[role=treeitem][data-row^="/geometry/features/"]').length === k, was + 1, { timeout: 5000 });
		await p.locator('[role=tree]').focus();
		await p.keyboard.press('Shift+F10'); await p.keyboard.press('End'); await p.keyboard.press('Enter');
		await p.waitForFunction((k) => document.querySelectorAll('[role=treeitem][data-row^="/geometry/features/"]').length === k, was, { timeout: 5000 });
		await p.getByRole('button', { name: 'Undo', exact: true }).click();
		await p.waitForFunction((k) => document.querySelectorAll('[role=treeitem][data-row^="/geometry/features/"]').length === k, was + 1, { timeout: 5000 });
	};
	let first: string[] | null = null;
	const same = async (p: Page, what: string) => {
		await drawn(p); await p.waitForTimeout(150);
		const now = await places(p), was = (first ??= now);
		const moved = now.length === was.length ? now.filter((x, i) => x !== was[i]) : [`${was.length} controls, now ${now.length}`];
		need(now.length > 20 && !moved.length, `toolbar of ${what}: ${moved.slice(0, 3).join('; ')}`);
	};
	/** a plot on a derived dataset is on the screen */
	const derived = async (p: Page, id: string, dataset: string) => {
		await p.waitForFunction((d) => { const w = (window as unknown as { __ampWorkbench: { session: { model: { data: { results: { plots: Array<{ id: string; data: string }> } } } } } }).__ampWorkbench; const shown = (document.querySelector('.bars select[aria-label="Plot"]') as HTMLSelectElement | null)?.value; return w.session.model.data.results.plots.find((g) => g.id === shown)?.data === d && !!document.querySelector('.gfx canvas') && !document.querySelector('.gfx .err'); }, dataset, { timeout: 15000 * TS }).catch(() => need(false, `toolbar of ${id}: no plot on the dataset ${dataset}`));
		await same(p, `${id}, plot on ${dataset}`);
	};
	const button = (p: Page, name: string) => p.locator('.bars').getByRole('button', { name, exact: true });
	/** a button of the group for copies, which is folded into one button where the toolbar has no room for it */
	const copies = async <T>(p: Page, name: string, use: (b: ReturnType<typeof button>) => Promise<T>): Promise<T> => {
		const b = button(p, name), folded = !(await b.count());
		if (folded) await button(p, 'Copies and full body').click();
		const got = await use(b);
		if (folded) await p.keyboard.press('Escape');
		return got;
	};
	// one visitor for the three models: the scripts of the page come from its cache. A low window: the tree is longer than
	// its panel, and the picture, drawn without a graphics card here, is small
	await on(1440, 'toolbar', async (p) => { await p.setViewportSize({ width: 1440, height: 560 }); for (const id of ['kirsch-plate', 'cylinder-cavity-axisym', 'layered-cantilever-bending']) {
		await open(p, id);
		for (const solved of [false, true]) {
			if (solved) await compute(p);
			for (const m of ['geometry', 'mesh', 'results']) {
				await p.evaluate((x) => (window as unknown as W).__ampWorkbench.setMode(x), m);
				await same(p, `${id}, ${m}${solved ? ', solved' : ''}`);
			}
		}
		// plots on datasets of the model: a revolved body made by its button, a mirrored and a repeated one
		if (id === 'cylinder-cavity-axisym') {
			const press = async () => { await copies(p, 'Revolve', (b) => b.click()); await p.keyboard.press('Escape'); }, pressed = () => copies(p, 'Revolve', (b) => b.getAttribute('aria-pressed')), sets = () => p.evaluate(() => JSON.stringify((window as unknown as W).__ampWorkbench.session.model.data.results));
			const was = await sets();
			await press();
			await derived(p, id, 'rev1');
			need((await pressed()) === 'true', `${id}: Revolve is not shown as pressed`);
			await press();
			await same(p, `${id}, Revolve off`);
			need((await pressed()) === 'false' && (await sets()) === was, `${id}: Revolve off does not bring the results back`);
		}
		if (id === 'kirsch-plate') {
			await p.evaluate(() => { const m = (window as unknown as W).__ampWorkbench.session.model, data = m.data.results.datasets[0].id, plot = (n: string) => ({ op: 'add', path: '/results/plots/-', value: { id: `${n}_map`, type: 'plot2d', data: n, items: [{ id: `s_${n}`, type: 'surface', expr: 'solid.mises' }] } }); return m.apply([{ op: 'add', path: '/results/datasets/-', value: { id: 'all', type: 'mirror', data, planes: [{ normal: [1, 0] }, { normal: [0, 1] }] } }, plot('all'), { op: 'add', path: '/results/datasets/-', value: { id: 'row', type: 'array', data, copies: [2], offsets: [['1 m', '0 m']] } }, plot('row')], 'test'); });
			for (const n of ['all', 'row']) { await p.locator('.bars select[aria-label="Plot"]').selectOption(`${n}_map`); await derived(p, id, n); }
			need((await copies(p, 'Repeat cells', (b) => b.getAttribute('aria-pressed'))) === 'true', `${id}: Repeat cells is not shown as pressed`);
		}
		if (id === 'layered-cantilever-bending') await tree(p);
	} });
	record('toolbar', 'view toolbar and tree', fails, [], info);
}

async function checkStepList(b: Browser) {
	const { fails, info, on, need, open, compute } = panelKit(b);
	await checkSteps({ on, need, open, compute });
	record('steps', 'list of modes above a saved plot', fails, [], info);
}

async function checkPanels(b: Browser) {
	const { fails, info, on, need, open, ready, compute } = panelKit(b);
	const D = (p: Page) => p.evaluate(() => { const w = window as unknown as W; return (w.__ampWorkbench ?? w.__ampPlay).session.model.data.params.D as unknown; });
	const setD = (p: Page, value: string) => p.evaluate((v) => { const w = window as unknown as W; (w.__ampWorkbench ?? w.__ampPlay).session.model.apply([{ op: 'replace', path: '/params/D', value: v }], 'test'); }, value);
	const settingsShut = (p: Page) => p.getByRole('button', { name: 'Show Settings' }).isVisible();
	for (const w of [1440, 820, 390]) {
		/** a click on the link of the open page: nothing loads, the changes and the address stay */
		const same = async (p: Page, name: string, D0: string) => {
			const url = p.url(), whole = await p.locator('header.top').evaluate((e) => e.getBoundingClientRect().height);
			need(whole % 1 === 0, `edits at ${w}: the header of ${name} is ${whole} px high`);
			await p.evaluate(() => { (window as unknown as { __same?: boolean }).__same = true; });
			await p.locator('header nav a').filter({ hasText: name }).click();
			await settled(p);
			await p.waitForLoadState('load');
			const kept = await p.evaluate(() => (window as unknown as { __same?: boolean }).__same === true);
			need(kept && p.url() === url && (await D(p)) === D0, `edits at ${w}: a click on the open page ${name} ${kept ? `gives D = ${JSON.stringify(await D(p))} at ${p.url()}` : 'loads it again'}`);
		};
		await on(w, 'unknown model', async (p) => {
			await p.goto(`${origin}/workbench?sim=no-such-model`, { waitUntil: 'load', timeout: 60000 * TS });
			await p.getByRole('heading', { name: 'No model named "no-such-model"' }).waitFor({ timeout: 10000 * TS });
			need(await p.getByRole('link', { name: 'All examples' }).isVisible(), `unknown model at ${w}: no link to the examples`);
		});
		await on(w, 'edits', async (p) => {
			await open(p, 'kirsch-plate');
			await setD(p, '8 mm');
			await same(p, 'Workbench', '8 mm');
			await p.locator('header nav a').filter({ hasText: 'Play' }).click();
			await ready(p, '__ampPlay');
			need((await D(p)) === '8 mm', `edits at ${w}: Play has D = ${JSON.stringify(await D(p))}`);
			await setD(p, '6 mm');
			await same(p, 'Play', '6 mm');
			await p.locator('header nav a').filter({ hasText: 'Workbench' }).click();
			await ready(p);
			need((await D(p)) === '6 mm', `edits at ${w}: the workbench has D = ${JSON.stringify(await D(p))}`);
			await p.goBack();
			await ready(p, '__ampPlay');
			need((await D(p)) === '6 mm', `edits at ${w}: Back shows D = ${JSON.stringify(await D(p))}`);
		});
		await on(w, 'result row', async (p) => {
			await open(p, 'kirsch-plate');
			await compute(p);
			if (w === 390) { await p.locator('.mob button').filter({ hasText: 'Graphics' }).click(); }
			await p.waitForFunction(() => !!document.querySelector('.hl')?.getBoundingClientRect().width && document.querySelector('.graphics svg text') !== null, null, { timeout: 10000 * TS }).catch(() => undefined);
			await drawn(p);
			const under = await p.evaluate(() => {
				const B = document.querySelector('.hl')?.getBoundingClientRect();
				if (!B?.width) return null;
				return [...document.querySelectorAll('.graphics svg text')].filter((t) => { const q = t.getBoundingClientRect(); return q.width > 0 && q.left < B.right && q.right > B.left && q.top < B.bottom && q.bottom > B.top; }).map((t) => t.textContent);
			});
			need(under !== null && !under.length, `result row at ${w}: ${under ? `covers ${under.join(', ')}` : 'not shown'}`);
		});
		await on(w, 'measured rows', async (p) => {
			await open(p, 'steel-bar-rectangular');
			const note = p.getByText('Before you click a row');
			need(!(await note.count()), `measured rows at ${w}: note without a result`);
			await compute(p);
			await p.locator('header .tools button').filter({ hasText: /^\s*Compute\s*$/ }).focus();
			await p.keyboard.press('Tab');
			await p.keyboard.press('Enter');
			await drawn(p);
			need(await p.evaluate(() => document.activeElement?.tagName === 'TR'), `measured rows at ${w}: Tab and Enter after Compute do not reach the first row`);
			need(await note.isVisible(), `measured rows at ${w}: no note before the click`);
			await p.keyboard.press('Enter');
			await drawn(p);
			need(!(await p.evaluate(() => (window as unknown as W).__ampWorkbench.session.fresh)) && !(await note.count()), `measured rows at ${w}: note still shown after the result went out of date`);
		});
	}
	for (const [w, shut] of [[1440, false], [1000, false], [999, true], [820, true]] as const) await on(w, 'Settings', async (p) => {
		await open(p, 'kirsch-plate');
		need((await settingsShut(p)) === shut, `Settings at ${w}: ${shut ? 'open' : 'hidden'} on a first visit`);
		await p.getByRole('button', { name: shut ? 'Show Settings' : 'Hide Settings' }).click();
		await p.reload({ waitUntil: 'load' });
		await ready(p);
		need((await settingsShut(p)) === !shut, `Settings at ${w}: the visitor's choice did not stay`);
	});
	for (const w of [390, 360]) {
		await on(w, 'Agent', async (p) => {
			await open(p, 'kirsch-plate');
			const btn = p.getByRole('button', { name: 'Agent', exact: true }), box = await btn.boundingBox();
			need(!!box && box.x >= 0 && box.x + box.width <= w, `Agent at ${w}: button ${JSON.stringify(box)}`);
			await btn.click();
			need(await p.locator('section.agent').isVisible(), `Agent at ${w}: the panel did not open`);
			await p.locator('.mob button').filter({ hasText: 'Settings' }).click();
			need(!(await p.locator('section.agent').isVisible()) && (await p.locator('section.settings').isVisible()), `Agent at ${w}: a panel button does not leave it`);
		});
		await on(w, 'materials list', async (p) => {
			await p.goto(`${origin}/materials`, { waitUntil: 'load', timeout: 60000 * TS });
			const list = p.locator('#materials-list-button');
			// the button works once the page has started
			for (let i = 0; i < 40 && (await list.getAttribute('aria-expanded')) !== 'true'; i++) { await list.click(); await p.waitForTimeout(250); }
			await p.getByRole('button', { name: /^Hide Materials/ }).click();
			await drawn(p);
			need(!(await p.locator('section.side').isVisible()), `materials list at ${w}: still open`);
			need(await p.evaluate(() => document.activeElement?.id === 'materials-list-button'), `materials list at ${w}: the focus is lost`);
		});
	}
	for (const w of [1200, 1101, 1100, 820, 768, 761]) await on(w, 'status text', async (p) => {
		for (const id of ['kirsch-plate', 'steel-bar-rectangular']) {
			await open(p, id);
			// also with wider letters, as other fonts have them; a new run writes its own text again
			const own = await p.locator('header .st').textContent();
			for (const wide of [false, true]) for (const text of [own, 'results unavailable']) {
				if (wide && text === own) await p.addStyleTag({ content: 'header, header * { letter-spacing: 0.8px !important; }' });
				const r = await p.locator('header .st').evaluate((e, t) => { e.textContent = t; return { text: t, cut: e.scrollWidth > e.clientWidth, right: e.getBoundingClientRect().right }; }, text);
				need(!!r.text && !r.cut && r.right <= w, `status text at ${w}, ${id}${wide ? ', wider letters' : ''}: ${JSON.stringify(r)}`);
				const under = await p.evaluate(() => { const n = document.querySelector('header nav')!.getBoundingClientRect(); return [...document.querySelector('header .tools')!.children].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 1 && q.right > n.left + 0.5 && q.left < n.right && q.top < n.bottom && q.bottom > n.top; }).map((e) => (e.textContent ?? '').trim().slice(0, 30)); });
				need(!under.length, `buttons at ${w}, ${id}${wide ? ', wider letters' : ''}: under the page links: ${under.join(', ')}`);
			}
			const gap = await p.locator('header .tools').evaluate((e) => { const l = e.querySelector('.lib')!, n = l.nextElementSibling!; return Math.round(n.getBoundingClientRect().left - l.querySelector('button')!.getBoundingClientRect().right); });
			need(gap <= 8, `status text at ${w}, ${id}: ${gap} px between the model name and the next control`);
		}
	});
	// compared with something else than a measurement: every number in the workbench, those furthest off in the card too
	for (const w of [1440, 390]) await on(w, 'compared', async (p) => {
		const id = 'tfln-mzm-eo', rows = comparedOf(id)!.rows;
		await open(p, id);
		if (w === 390) await p.locator('.mob button').filter({ hasText: 'Compared' }).click();
		const text = async (sel: string) => (await p.locator(sel).first().innerText({ timeout: 10000 * TS })).replace(/\s+/g, ' ');
		const tab = await text('table[aria-label="Reference and computed values"]');
		for (const v of rows.map((r) => ({ ...shownRow(r), shown: diffOf(r) ? errorText({ error: 0, diff: diffOf(r)! }) : shownRow(r).error, limit: r.gated ? shownRow(r).limit : '' }))) for (const x of [v.label, v.reference, v.computed, v.shown, v.limit]) need(tab.includes(x), `compared at ${w}: ${x} (${v.label}) is not in the table`);
		const wide = await p.locator('table[aria-label="Reference and computed values"]').evaluate((e) => e.getBoundingClientRect().right - innerWidth);
		need(wide <= 0.5, `compared at ${w}: the table is ${wide} px wider than the window`);
		if (w !== 1440) return;
		// the link to a card expands its section when the card is beyond the one row
		await p.goto(`${origin}/#example-${id}`, { waitUntil: 'load', timeout: 60000 * TS });
		const card = p.locator(`#example-${id}`);
		await card.scrollIntoViewIfNeeded();
		await p.waitForSelector('.slot:not(.wait)', { state: 'attached', timeout: 60000 * TS });
		await card.locator('[data-model]').first().hover();
		const pop = await text('.hc');
		for (const g of collect(gradesOfCompared(id))!.worst) { for (const t of [g.label, `${g.reference} ${g.unit}`, `${g.simulated} ${g.unit}`, errorText(g)]) need(pop.includes(t), `compared: ${t} is not in the card`); }
	});
	await on(1440, 'sweep', async (p) => {
		await open(p, 'kirsch-plate');
		const run = async (values: string[]) => {
			await p.evaluate((v) => {
				const m = (window as unknown as W).__ampWorkbench.session.model, k = m.data.studies.findIndex((x: { id: string }) => x.id === 'sw');
				const one = m.data.studies.find((x: { type: string }) => x.type === 'stationary');
				const study = { id: 'sw', type: 'parametric', physics: one.physics, settings: { study: one.id, sweep: [{ param: 'D', values: v }] } };
				return m.apply([{ op: k < 0 ? 'add' : 'replace', path: k < 0 ? '/studies/-' : `/studies/${k}`, value: study }], 'test');
			}, values);
			await drawn(p);
			await p.locator('header .tools button').filter({ hasText: /^\s*Compute\s*$/ }).click();
			await drawn(p);
			await p.waitForFunction(() => !['solving', 'meshing'].includes((window as unknown as W).__ampWorkbench.session.status), null, { timeout: 120000 * TS });
			await drawn(p);
			return p.locator('.bottom .pg').evaluateAll((l) => l.map((e) => [e.querySelector('.nm')?.textContent, e.querySelector('.tag')?.textContent]));
		};
		await p.evaluate(() => (window as unknown as W).__ampWorkbench.session.model.apply([{ op: 'replace', path: '/params/D', value: { value: 5000, unit: 'um' } }], 'test'));
		// a hole of no size has no geometry
		const some = await run(['4000 um', '0 um']);
		need(JSON.stringify(some) === JSON.stringify([['Sweep', '1 failed'], ['Point 1: D = 4000 µm', 'done'], ['Point 2: D = 0 µm', 'failed']]), `sweep with a failing point: ${JSON.stringify(some)}`);
		const none = await run(['4000 K']);
		need(none.length === 3 && none[0]![1] === 'failed' && none.every((x) => x[1] !== 'done'), `sweep that cannot start: ${JSON.stringify(none)}`);
	});
	record('panels', 'links, edits, narrow screens', fails, [], info);
}

async function checkStrip(b: Browser) {
	const { fails, info, on, need, open } = panelKit(b);
	// one strip for all hidden panels, in every mix; the graphics take the room; entries of an earlier version count
	for (const w of [1440, 1100, 1000, 820, 768]) for (const mask of w === 1000 || w === 768 ? [6, 7] : [0, 1, 2, 3, 4, 5, 6, 7]) await on(w, `strip ${mask}`, async (p) => {
		const NAMES = ['Examples', 'Model Builder', 'Settings'], hid = NAMES.filter((_, i) => mask & (1 << i));
		await p.addInitScript((shut) => { if (!localStorage.getItem('amp-web-panes')) localStorage.setItem('amp-web-panes', JSON.stringify({ tree: 220, settings: 340, agent: 300, bottom: 170, shut, open: ['tree', 'settings'].filter((k) => !shut.includes(k)) })); }, [...(mask & 2 ? ['tree'] : []), ...(mask & 4 ? ['settings'] : [])]);
		await open(p, 'kirsch-plate');
		if (!(mask & 1)) await p.getByRole('button', { name: 'Show Examples' }).click();
		await drawn(p);
		const at = `strip at ${w}, hidden ${hid.join(', ') || 'none'}`;
		const look = () => p.evaluate(() => {
			const r = (q: string) => { const e = document.querySelector(q)?.getBoundingClientRect(); return e ? [e.left, e.right, e.top, e.bottom] : null; };
			return { strips: [...document.querySelectorAll('.main > .folded')].map((e) => Math.round(e.getBoundingClientRect().width)), entries: [...document.querySelectorAll('.main > .folded button')].map((e) => { const b = e.getBoundingClientRect(); return { n: e.querySelector('.nm')!.textContent, x: b.left, top: b.top, bottom: b.bottom }; }), main: r('.main')!, graphics: r('.graphics')!, wide: document.documentElement.scrollWidth };
		});
		const a = await look();
		need(JSON.stringify(a.strips) === JSON.stringify(hid.length ? [24] : []) && JSON.stringify(a.entries.map((e) => e.n)) === JSON.stringify(hid), `${at}: ${JSON.stringify(a.strips)} ${a.entries.map((e) => e.n).join(', ')}`);
		need(a.entries.every((e, i) => e.x === a.entries[0]!.x && (i === 0 || e.top >= a.entries[i - 1]!.bottom)), `${at}: not below each other`);
		need(a.graphics[1]! - a.graphics[0]! >= 239 && a.graphics[1]! <= w && a.wide <= w, `${at}: graphics ${JSON.stringify(a.graphics)}`);
		if (mask === 7) need(a.graphics[0] === 24, `${at}: the graphics start at ${a.graphics[0]}`);
		// a low window: every entry in reach
		await p.setViewportSize({ width: w, height: 600 });
		await drawn(p);
		const b = await look();
		need(b.entries.every((e) => e.bottom - e.top >= 24 && e.bottom <= b.main[3]! + 0.5), `${at} at 600 px height: ${JSON.stringify(b.entries)}`);
		for (const [i, n] of hid.entries()) {
			await p.getByRole('button', { name: `Show ${n}` }).click();
			await drawn(p);
			need(await p.getByRole('button', { name: `Hide ${n}` }).isVisible() && (await p.evaluate((x) => (document.activeElement as HTMLElement).dataset.panel === x, n)), `${at}: ${n} does not open, or the focus is lost`);
			need((await p.locator('.main > .folded button').count()) === hid.length - i - 1, `${at}: the other entries did not stay`);
		}
		if (mask === 7) need(!(await p.locator('.main > .folded').count()), `${at}: a strip without entries`);
	});
	// the model list: categories fold, the one of the open model is open
	for (const w of [1440, 820, 390]) await on(w, 'model list', async (p) => {
		await open(p, 'kirsch-plate');
		const trig = p.locator('.lib .trig'), gh = p.locator('.lib .gh'), rows = p.locator('.lib .it'), list = p.locator('.lib .list'), at = `model list at ${w}`;
		const states = () => gh.evaluateAll((l) => l.filter((e) => e.getAttribute('aria-expanded') === 'true').map((e) => (e as HTMLElement).dataset.category));
		await trig.click();
		await drawn(p);
		const first = await states(), n = await gh.count();
		need(first.length === 1 && n > 5, `${at}: open at the start: ${first.join(', ')} of ${n}`);
		const inView = () => p.evaluate(() => { const c = document.querySelector('.lib .it.cur')?.getBoundingClientRect(), l = document.querySelector('.lib .list')!.getBoundingClientRect(); return !!c && c.top >= l.top + 20 && c.bottom <= l.bottom; });
		need(await inView(), `${at}: the open model is not in view`);
		// the row of a long category stays under the pointer, also while it stands at the top of the list
		const wave = p.locator('.lib .gh').filter({ hasText: 'Wave optics' }), top = () => wave.evaluate((e) => Math.round(e.getBoundingClientRect().top));
		await wave.scrollIntoViewIfNeeded();
		const y0 = await top();
		await wave.click();
		await settled(p);
		need((await wave.getAttribute('aria-expanded')) === 'true' && (await top()) === y0, `${at}: opening moves the row from ${y0} to ${await top()}`);
		await list.evaluate((e) => { const g = [...document.querySelectorAll('.lib .gh')].find((x) => x.textContent!.includes('Wave optics'))!.parentElement!; e.scrollTop += g.getBoundingClientRect().top - e.getBoundingClientRect().top + 300; });
		await drawn(p);
		const y1 = await top();
		need(Math.abs(y1 - (await list.evaluate((e) => Math.round(e.getBoundingClientRect().top)))) <= 1, `${at}: the category row does not stay at the top`);
		await wave.click();
		await settled(p);
		need((await wave.getAttribute('aria-expanded')) === 'false' && Math.abs((await top()) - y1) <= 1, `${at}: folding moves the row from ${y1} to ${await top()}`);
		need((await rows.count()) > 0 && p.url().includes('kirsch-plate'), `${at}: folding closed the list or left the model`);
		// keyboard: Enter and Space on a category, arrows through the open categories only
		await wave.focus();
		await p.keyboard.press('Enter');
		need((await wave.getAttribute('aria-expanded')) === 'true', `${at}: Enter does not open a category`);
		await p.keyboard.press('Space');
		need((await wave.getAttribute('aria-expanded')) === 'false', `${at}: Space does not fold a category`);
		const search = p.locator('.lib .row1 input');
		await search.focus();
		const ids = await rows.evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.id));
		const seen = new Set<string | null | undefined>();
		for (let i = 0; i < ids.length; i++) { await p.keyboard.press('ArrowDown'); seen.add(await p.locator('.lib .it.act').getAttribute('data-id')); }
		need(seen.size === ids.length && [...seen].every((x) => ids.includes(x ?? '')), `${at}: the arrow keys reach ${seen.size} of ${ids.length} rows`);
		// a search opens every category with a match and gives the folds back
		await search.fill('silicon');
		await drawn(p);
		need((await states()).length > 1 && (await gh.count()) === (await states()).length, `${at}: a search leaves categories folded`);
		await search.fill('');
		await drawn(p);
		need(JSON.stringify(await states()) === JSON.stringify(first), `${at}: the folds are lost after a search: ${(await states()).join(', ')}`);
		// folds stay while the page is open; the category of the model opens again
		await p.locator('.lib .gh[data-category=heat]').click();
		await p.locator(`.lib .gh[data-category=${first[0]}]`).click();
		await p.keyboard.press('Escape');
		await trig.click();
		await drawn(p);
		const again = await states(), seen2 = await inView();
		// the open model: a click, Space and Enter on its row close the list and keep the visitor's changes
		await p.evaluate(() => { (window as unknown as { __same?: boolean }).__same = true; (window as unknown as W).__ampWorkbench.session.model.apply([{ op: 'replace', path: '/params/D', value: '8 mm' }], 'test'); });
		for (const how of ['click', 'Space', 'Enter']) {
			if (!(await p.locator('.lib .panel').count())) await trig.click();
			const cur = p.locator('.lib .it.cur');
			if (how === 'click') await cur.click(); else { await cur.focus(); await p.keyboard.press(how); }
			await drawn(p);
			await p.waitForLoadState('load');
			const kept = await p.evaluate(() => (window as unknown as { __same?: boolean }).__same === true && (window as unknown as W).__ampWorkbench?.session?.model.data.params.D === '8 mm');
			need(kept && !(await p.locator('.lib .panel').count()), `${at}: ${how} on the open model ${kept ? 'leaves the list open' : 'loads it again'}`);
			if (!kept) break;
		}
		need(again.length === 2 && again.includes('heat') && again.includes(first[0]) && seen2, `${at}: opened again with ${again.join(', ')}`);
	});
	record('strip', 'hidden panels, model list', fails, [], info);
}

async function checkMenus(b: Browser, w: number) {
	const fails: string[] = [], info: Record<string, unknown> = {};
	const need = (ok: boolean, text: string) => { if (!ok) fails.push(text); };
	/** name of an item with children; the state is on the name and on the sign beside it */
	const state = async (p: Page, name: string) => p.locator(name).getAttribute('aria-expanded');
	const until = (p: Page, name: string, v: string) => p.waitForFunction(([n, x]) => document.querySelector(n!)?.getAttribute('aria-expanded') === x, [name, v], { timeout: 10000 * TS }).then(() => true, () => false);
	{
		/** below 600 px the panel covers the page; from there on it is beside it, at first hidden below 1000 px */
		const phone = w < 600, hidden = w < 1000;
		const { page: p, errs } = await newPage(b);
		await p.setViewportSize({ width: w, height: 900 });
		const at = (t: string) => `menus at ${w}: ${t}`;
		const isOpen = async () => !(await p.locator('.slot .side').evaluate((e) => e.classList.contains('shut')));
		/** opens the panel once the page has started */
		const drawer = async (id: string) => {
			await p.waitForSelector('.slot:not(.wait)', { state: 'attached', timeout: 60000 * TS });
			if (await isOpen()) return;
			await (phone ? p.locator(id) : p.locator('.slot button.hide')).click();
			await drawn(p);
		};
		const examples = () => drawer('#examples-list-button');
		const top = () => p.locator('.view').evaluate((e) => Math.round(e.scrollTop));
		/** waits for the end of the way: the heading under the bar */
		const arrived = (sel: string) => p.waitForFunction((q) => { const s = document.querySelector(q), k = document.querySelector('.view .bar'); return !!s && !!k && Math.abs(s.getBoundingClientRect().top - k.getBoundingClientRect().bottom - 8) < 4; }, sel, { timeout: 10000 * TS }).then(() => true, () => false);
		const barEnd = () => p.locator('.view .bar').evaluate((e) => e.getBoundingClientRect().bottom);
		try {
			await p.goto(origin + '/', { waitUntil: 'load', timeout: 60000 * TS });
			await p.waitForFunction(() => document.querySelector('.slot:not(.wait)') !== null && document.querySelector('nav.tree a.on') !== null, null, { timeout: 60000 * TS });
			need((await isOpen()) === !hidden, at('the panel starts in the wrong state'));
			await examples();
			const name = 'nav.tree a.node[data-section=heat]:not(.sub)', first = 'nav.tree a.sub[data-section=heat]';
			need((await state(p, name)) === 'false', at('a section out of view starts open'));
			// closed: opens and scrolls to the heading, under the bar
			let n = await scrollEnds(p);
			await p.locator(name).click();
			need(await until(p, name, 'true'), at('the first click does not open the section'));
			await scrolled(p, n);
			const there = await arrived('#section-heat');
			const t1 = await top(), head = await p.locator('#section-heat').evaluate((e) => e.getBoundingClientRect().top), under = await barEnd();
			need(there && t1 > 0, at(`the heading is at ${head}, the bar ends at ${under}`));
			need(new URL(p.url()).pathname === '/' && !p.url().includes('#'), at(`the click left the page: ${p.url()}`));
			need(await isOpen(), at('a click on a section closed the panel'));
			need((await state(p, name)) === 'true' && (await p.locator(name).getAttribute('aria-current')) === 'location', at('the section in view is not open and marked'));
			// open and in view: folds, opens again; the page stays; Enter does the same
			await p.locator(name).click();
			need(await until(p, name, 'false') && !(await p.locator(first).count()), at('the second click does not fold the section'));
			await p.locator(name).focus();
			await p.keyboard.press('Enter');
			need(await until(p, name, 'true'), at('Enter does not open it again'));
			await settled(p);
			need((await top()) === t1, at('folding moved the page'));
			// open and out of view: scrolls only
			await p.locator('.view').evaluate((e) => { e.dispatchEvent(new WheelEvent('wheel')); e.scrollTop = 0; });
			await drawn(p);
			need((await p.locator(name).getAttribute('aria-current')) === null, at('the mark does not follow the page'));
			n = await scrollEnds(p);
			await p.locator(name).click();
			await scrolled(p, n);
			need(await arrived('#section-heat') && Math.abs((await top()) - t1) <= 2, at('an open section out of view is not scrolled to'));
			need(await isOpen() && (await state(p, name)) === 'true', at('an open section out of view was folded'));
			// an example: its card, marked
			const id = await p.locator(first).nth(4).getAttribute('data-example');
			n = await scrollEnds(p);
			await p.locator(first).nth(4).click();
			need((await p.locator(`#example-${id}.marked`).count()) === 1, at('the card is not marked'));
			await p.waitForFunction((x) => { const r = document.getElementById(`example-${x}`)!.getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight + 1; }, id, { timeout: 10000 * TS }).catch(() => undefined);
			await scrolled(p, n);
			const t2 = await top(), box = await p.locator(`#example-${id}`).evaluate((e) => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; });
			need(box[0]! >= (await barEnd()) - 1 && box[1]! <= 901, at(`the card is at ${box.join(' to ')}`));
			need(new URL(p.url()).pathname === '/', at('a click on an example opened it'));
			// opening the card: folded in the workbench, the Model Builder as wide as before; back: as left
			await p.locator(`#example-${id} a.hit`).click();
			await p.waitForFunction(() => !!(window as unknown as W).__ampWorkbench?.session?.meshInfo, null, { timeout: 60000 * TS });
			const panel = p.locator('section[aria-label="Examples panel"]');
			need(await panel.evaluate((e) => e.classList.contains('shut')) && !(await p.locator('nav.tree[aria-label=Examples]').count()), at('the panel is open in the workbench'));
			if (!phone) {
				const wide = () => p.locator('section.pane.tree').evaluate((e) => e.clientWidth), before = await wide();
				await p.getByRole('button', { name: 'Show Examples' }).click();
				const box = async (sel: string) => (await p.locator(sel).boundingBox())!;
				const lies = (await box('section.pane.tree')).x < (await box('section.pane.side')).width;
				need((await wide()) === before && before === 220 && lies === w < 1200, at(`the Model Builder is ${await wide()} px, ${before} before, ${lies ? 'covered' : 'moved'}`));
				need((await p.locator('nav.tree a.sub.on').getAttribute('data-example')) === id, at('the open model is not marked in the tree'));
				await p.keyboard.press('Escape');
				await p.locator('header .tools .st').click();
				await p.mouse.click(w - 40, 300);
				need(await isOpen(), at('Escape or a click beside it closed the panel of the workbench'));
			}
			await p.goBack({ waitUntil: 'load' });
			await p.waitForFunction((t) => Math.abs((document.querySelector('.view')?.scrollTop ?? -9) - t) <= 2, t2, { timeout: 15000 * TS }).catch(() => undefined);
			need(Math.abs((await top()) - t2) <= 2, at(`back at ${await top()}, left at ${t2}`));
			need((await isOpen()) === !phone, at('the panel is not as the visitor left it'));
			// from the workbench to a section
			if (!phone) {
				await p.locator('.slot button.hide').click();
				await p.goto(`${origin}/workbench?sim=kirsch-plate`, { waitUntil: 'load', timeout: 60000 * TS });
				await p.waitForFunction(() => !!(window as unknown as W).__ampWorkbench?.session?.meshInfo, null, { timeout: 60000 * TS });
				await p.getByRole('button', { name: 'Show Examples' }).click();
				await p.locator('nav.tree a.node[data-section=rf]:not(.sub)').click();
				await p.waitForFunction(() => { const s = document.querySelector('#section-rf'), k = document.querySelector('.view .bar'); return !!s && !!k && location.pathname === '/' && Math.abs(s.getBoundingClientRect().top - k.getBoundingClientRect().bottom) < 60; }, null, { timeout: 20000 * TS }).catch(() => fails.push(at('the tree of the workbench does not lead to the section')));
				need(await isOpen(), at('the panel is not open after a click in the workbench'));
			}
			// the filter applies to the tree
			await p.goto(`${origin}/?q=acoustics`, { waitUntil: 'load', timeout: 60000 * TS });
			await examples();
			await p.waitForFunction(() => { const n = document.querySelectorAll('nav.tree a.sub').length; return n > 0 && n === document.querySelectorAll('.card').length; }, null, { timeout: 15000 * TS }).catch(() => fails.push(at('the tree and the cards differ under a filter')));
			const sum = (await p.locator('nav.tree .num').allTextContents()).reduce((a, x) => a + Number(x), 0);
			need(sum === (await p.locator('.card').count()), at(`the tree counts ${sum} examples`));

			// one row of cards per section, or the large model with up to two rows beside it that end with it; Expand shows all, is kept over a reload, Collapse leads back to the title
			// the count in the button appears once the page's script runs
			const started = () => p.waitForFunction(() => [...document.querySelectorAll('.more')].some((e) => /\d more\)$/.test(e.textContent ?? '')), null, { timeout: 15000 * TS });
			await p.evaluate(() => localStorage.removeItem('amp-examples-all'));
			await p.goto(origin + '/', { waitUntil: 'load', timeout: 60000 * TS });
			await started();
			const sections = () => p.evaluate(() => [...document.querySelectorAll('main > section')].map((s) => { const c = [...s.querySelectorAll<HTMLElement>('.card')], on = c.filter((x) => x.offsetHeight > 0); const h = s.querySelector<HTMLElement>('.hero'), w = s.querySelector<HTMLElement>('.grid')!.clientWidth, end = (x: HTMLElement) => x.offsetTop + x.offsetHeight, last = on.at(-1), even = !h || h.offsetWidth >= w - 2 || (!!last && Math.abs(end(h) - end(last)) <= 1 && last.offsetLeft + last.offsetWidth - h.offsetLeft >= w - 12); const fade = !!last && getComputedStyle(last, '::after').content !== 'none'; return { id: s.id, fade, most: h ? 2 : 1, even, rows: new Set(on.map((x) => x.offsetTop)).size, all: on.length === c.length, more: s.querySelector('.more')?.textContent ?? '', left: c.length - on.length }; }));
			for (const r of await sections()) need(r.rows <= r.most && r.even && r.more === (r.all ? '' : `Expand (${r.left} more)`), at(`${r.id} starts with ${r.rows} rows, ${r.left} cards left out, button '${r.more}'${r.even ? '' : ', the cards do not end with the large model'}`));
			for (const r of await sections()) need(r.fade === !r.all, at(`${r.id}: the foot of its last row ${r.fade ? 'fades, but no card is left out' : 'does not fade, but cards are left out'}`));
			const more = p.locator('#section-heat .more'), heat = async () => (await sections()).find((r) => r.id === 'section-heat')!;
			await more.click();
			need((await heat()).all && (await heat()).rows > 2, at('Expand does not show all cards'));
			need(!(await heat()).fade, at('an expanded section still fades'));
			await p.reload({ waitUntil: 'load' });
			await started();
			need((await heat()).all, at('the expanded section is not kept'));
			await more.scrollIntoViewIfNeeded();
			await more.click();
			await settled(p);
			const headAt = await p.locator('#section-heat h2').evaluate((e) => e.getBoundingClientRect().top);
			need((await heat()).rows <= 2 && headAt >= (await barEnd()) - 1 && headAt < 900, at(`after Collapse: ${(await heat()).rows} rows, title at ${headAt}`));

			// folding a section of the page: its title stays under the pointer
			const card = '#section-heat .grid', sec = '#section-heat .ft';
			await p.goto(origin + '/', { waitUntil: 'load', timeout: 60000 * TS });
			await examples();
			if (phone) await p.keyboard.press('Escape');
			const place = () => p.locator(sec).evaluate((e) => Math.round(e.getBoundingClientRect().top));
			const visible = (sel: string) => p.locator(sel).isVisible();
			await p.locator(sec).evaluate((e) => { const v = document.querySelector('.view')!; v.scrollTop += e.getBoundingClientRect().top - 400; });
			await drawn(p);
			const y = await place();
			await p.mouse.click(w - 60, y + 10);
			await settled(p);
			need(!(await visible(card)) && (await state(p, sec)) === 'false' && (await visible(sec)), at('a click on the title row does not fold the section'));
			need(Math.abs((await place()) - y) <= 1, at(`the title moved from ${y} to ${await place()} on folding`));
			await p.mouse.click(w - 60, y + 10);
			await settled(p);
			need(await visible(card) && Math.abs((await place()) - y) <= 1, at('the second click does not open the section in place'));
			// the last sections: nothing below holds the title
			const lastTitle = p.locator('main > section .ft').last();
			await lastTitle.scrollIntoViewIfNeeded();
			const y2 = (await lastTitle.boundingBox())!.y;
			await lastTitle.click();
			await settled(p);
			need(Math.abs((await lastTitle.boundingBox())!.y - y2) <= 1, at('the last title moved on folding'));
			await lastTitle.click();
			// kept over a reload; a search shows the matches and gives the fold back; the tree opens it
			await p.locator(sec).click();
			await p.reload({ waitUntil: 'load' });
			need(await until(p, sec, 'false') && !(await visible(card)), at('the fold is not kept'));
			need(phone || (await isOpen()), at('the panel is not kept open over a reload'));
			await p.locator('input[type=search]').fill('heater');
			await drawn(p);
			need(await visible(card) && (await state(p, sec)) === 'true', at('a search does not show the matches of a folded section'));
			await p.locator('input[type=search]').fill('');
			await drawn(p);
			need(!(await visible(card)), at('the fold is lost after a search'));
			need(phone || (await isOpen()), at('a search closed the panel'));
			await examples();
			await p.locator(name).click();
			need(await arrived('#section-heat') && (await visible(card)), at('the tree does not open a folded section'));
			if (phone) await p.keyboard.press('Escape');
			await p.locator(sec).click();
			const y3 = await place();
			need(!(await visible(card)) && y3 > 0, at('a section in view does not fold'));
			await examples();
			if ((await state(p, name)) !== 'true') await p.locator(`${name} >> xpath=../button`).click();
			await p.locator(first).nth(2).click();
			await drawn(p);
			need(await visible(card), at('an example in the tree does not open its folded section'));
			// ten clicks, a click beside it, scrolling, a narrower window and Escape leave the panel open
			if (!phone) {
				for (let i = 0; i < 10; i++) {
					await p.locator('nav.tree a.node:not(.sub)').nth(i % 4).click();
					await drawn(p);
					if (!(await isOpen())) { need(false, at(`the panel closed at click ${i + 1}`)); break; }
				}
				await p.mouse.click(w - 4, 600);
				await p.mouse.wheel(0, 400);
				await p.setViewportSize({ width: w - 60, height: 900 });
				await p.keyboard.press('Escape');
				await drawn(p);
				need(await isOpen(), at('the panel closed without its hide button'));
				await p.setViewportSize({ width: w, height: 900 });
			}

			// materials: group, material, kind of property
			await p.goto(`${origin}/materials`, { waitUntil: 'load', timeout: 60000 * TS });
			const list = () => drawer('#materials-list-button');
			await list();
			const G = 'nav.tree a[href$="group=semiconductors"]', M = 'nav.tree a.sub[href$="/materials/silicon"]', K = 'nav.tree button.lab';
			const rows = () => p.locator('.page tbody tr').count(), all = await rows();
			for (let i = 0; i < 40 && !p.url().includes('group='); i++) { await p.locator(G).click(); await p.waitForTimeout(200); await list(); }
			need(await until(p, G, 'true'), at('group: the first click does not open it'));
			const some = await rows(), url = p.url();
			need(some > 0 && some < all, at(`group: ${some} of ${all} rows`));
			const fold = async (what: string, sel: string, child: string) => {
				const was = p.url();
				await p.locator(sel).first().click();
				need(await until(p, sel, 'false') && !(await p.locator(child).count()), at(`${what}: the second click does not fold it`));
				await p.waitForTimeout(300);
				need((await state(p, sel)) === 'false', at(`${what}: it opened again by itself`));
				need(await isOpen(), at(`${what}: folding closed the panel`));
				await p.locator(sel).first().focus();
				await p.keyboard.press('Enter');
				need(await until(p, sel, 'true') && (await p.locator(child).count()) > 0, at(`${what}: Enter does not open it again`));
				need(p.url() === was, at(`${what}: folding changed the page to ${p.url()}`));
			};
			await fold('group', G, M);
			need((await rows()) === some && p.url() === url, at('group: folding changed the table'));
			await p.locator(M).click();
			await p.waitForURL(/\/materials\/silicon$/, { timeout: 30000 * TS });
			await list();
			need(await until(p, M, 'true'), at('material: the first click does not open it'));
			await fold('material', M, K);
			const leaf = 'nav.tree a[href="#p-n"], nav.tree a.leaf';
			const leaves = await p.locator(leaf).count();
			await p.locator(K).first().click();
			need(await until(p, K, 'false') && (await p.locator(leaf).count()) < leaves, at('kind of property: a click does not fold it'));
			// a folded parent keeps the state of its children
			await p.locator(M).click();
			await p.locator(M).click();
			need(await until(p, K, 'false'), at('kind of property: its fold is lost with the material'));
			await p.locator(K).first().click();
			need(await until(p, K, 'true') && (await p.locator(leaf).count()) === leaves, at('kind of property: a click does not open it again'));
			// a folded property: the title stays, the plot has its size again, the menu opens it
			if (phone) await p.keyboard.press('Escape');
			const prop = 'section[id^="p-"]:has(.cv)', ft = `${prop} .ft`, plot = p.locator(`${prop} canvas`).first();
			await p.locator(ft).first().scrollIntoViewIfNeeded();
			const id0 = await p.locator(prop).first().getAttribute('id'), size0 = await plot.boundingBox(), y4 = (await p.locator(ft).first().boundingBox())!.y;
			await p.locator(ft).first().click();
			await settled(p);
			need(!(await plot.isVisible()) && Math.abs((await p.locator(ft).first().boundingBox())!.y - y4) <= 1, at('a property does not fold in place'));
			await list();
			await p.locator(`nav.tree a.leaf[href="#${id0}"]`).click();
			await drawn(p);
			const size1 = await plot.boundingBox();
			need(!!size0 && !!size1 && size0.width === size1.width && size0.height === size1.height, at(`the plot is ${JSON.stringify(size1)} after opening, ${JSON.stringify(size0)} before`));
			need(phone || (await isOpen()), at('a click on a property closed the panel'));
			await list();
			// an open group that is not the selection: selected, stays open
			await p.locator(G).click();
			await p.waitForURL(/group=semiconductors/, { timeout: 30000 * TS });
			await list();
			need((await state(p, G)) === 'true', at('group: an open one was folded on its first click'));
		} catch (e) { fails.push(at((e as Error).message.split('\n')[0]!)); }
		fails.push(...errorFailures(errs, info, await preloadsOf(p)).map(at));
		await closePage(p);
	}
	record('menus', `examples tree, materials menu at ${w}`, fails, [], info);
}

async function checkPlay(b: Browser, id: string, sampler: Sampler) {
	let attempt = 0, retried = '';
	for (;;) {
		attempt++;
		const { page, errs } = await newPage(b);
		const fails: string[] = [], info: Record<string, unknown> = { route: `/play/${id}` };
		sampler.start(() => void closePage(page));
		const t0 = Date.now();
		try {
			await page.goto(`${origin}/play/${id}`, { waitUntil: 'load', timeout: 60000 * TS });
			await page.waitForFunction(() => {
				if (document.querySelector('div[class^="fail"]')) return true;
				const s = (window as unknown as W).__ampPlay?.session;
				return !!s && ['solved', 'unavailable', 'error'].includes(s.status) && (s.status !== 'solved' || s.fresh);
			}, null, { timeout: 300000 * TS, polling: 250 });
			info.ms = Date.now() - t0;
			const fail = await failText(page);
			if (fail) fails.push(fail.trim());
			const st = await statusOf(page, '__ampPlay');
			info.status = st;
			if (st?.status !== 'solved') fails.push(`status ${st?.status}: ${st?.error || st?.reasons.join('; ')}`);
			await page.waitForTimeout(1000);
			const cv = await canvasStats(page);
			info.canvas = cv;
			if ('error' in cv) fails.push(cv.error);
			else if (cv.fracNonBg < NOT_BLANK && !('curvePixels' in cv)) fails.push(`canvas blank (${(100 * cv.fracNonBg).toFixed(2)} % non-background pixels)`);
		} catch (e) { fails.push(sampler.over !== null ? `page process ${Math.round(sampler.over)} MB over the ${RSS_LIMIT} MB limit` : (e as Error).message.split('\n')[0]!); }
		fails.push(...errorFailures(errs, info, await preloadsOf(page)));
		info.rss = sampler.stop();
		await closePage(page);
		if (fails.length && attempt === 1 && sampler.over === null && fails.some((f) => TRANSIENT.test(f))) { retried = fails.find((f) => TRANSIENT.test(f))!; say(`play ${id}: retry after: ${retried}`); continue; }
		if (retried) info.retriedAfter = retried;
		record('play', id, fails, [], info);
		return;
	}
}

function timeouts(dim: string | undefined) {
	const big = dim === '3D';
	return { load: 60000 * TS, mesh: (big ? 180000 : 90000) * TS, compute: (big ? 600000 : 180000) * TS };
}

async function checkSim(b: Browser, id: string, mods: AppMods, sampler: Sampler) {
	const e = mods.catalog.find((x) => x.id === id) ?? null;
	const hidden = mods.hidden.includes(id);
	const T = timeouts(e?.dimension);
	const plan = planRefs(id, e?.evalCases ?? []);
	const resultNodes = [...new Set(plan.filter((p) => p.extract.kind === 'result' && !p.skip && p.extract.node).map((p) => p.extract.node!))];
	const probes: ProbeQ[] = [...new Map(plan.filter((p) => p.probe && !p.skip).map((p) => [p.probe!, { key: p.probe!, field: (p.extract.field ?? p.extract.name)!, ...(p.extract.component !== undefined ? { component: p.extract.component } : {}), point: p.extract.point! }])).values()];
	let attempt = 0, retried = '';
	for (;;) {
		attempt++;
		const { page, errs } = await newPage(b);
		const fails: string[] = [], warns: string[] = [];
		const info: Record<string, unknown> = { route: `/workbench?sim=${id}`, hidden, catalog: e ? { dimension: e.dimension, physics: e.physics, evalCases: e.evalCases, refStatus: e.ref.status } : null };
		sampler.start(() => void closePage(page));
		const t0 = Date.now();
		try {
			await page.goto(`${origin}/workbench?sim=${encodeURIComponent(id)}`, { waitUntil: 'load', timeout: T.load });
			info.loadMs = Date.now() - t0;
			await page.waitForFunction(() => {
				if (document.querySelector('div[class^="fail"]')) return true;
				const s = (window as unknown as W).__ampWorkbench?.session;
				return !!s && ['meshed', 'error', 'unavailable'].includes(s.status);
			}, null, { timeout: T.mesh, polling: 100 });
			const fail = await failText(page);
			if (fail) throw new Error(fail.trim());
			const m = await statusOf(page, '__ampWorkbench');
			info.mesh = { ms: Date.now() - t0, status: m?.status, ...(m?.mesh ?? {}) };
			if (m?.status !== 'meshed' || !m.mesh) throw new Error(`mesh: status ${m?.status}: ${m?.error}`);
			// studies of the model (study picker, DevLog-040): the smoke computes the default study only and records the others
			info.studies = await page.evaluate(() => { const d = (window as unknown as W).__ampWorkbench.session.model.data; return ((d?.studies ?? []) as Array<{ id?: string; type?: string }>).map((x) => `${x.id}:${x.type}`); });
			const seq = await page.evaluate(() => (window as unknown as W).__ampWorkbench.session.solvedSeq as number);
			const t1 = Date.now();
			await page.locator('header .tools button').filter({ hasText: /^\s*Compute\s*$/ }).click({ timeout: 10000 });
			const settled = (left: string[]) => page.waitForFunction(({ q, left }) => {
				const s = (window as unknown as W).__ampWorkbench.session;
				return left.includes(s.status) || (s.status === 'solved' && s.fresh && s.solvedSeq > q);
			}, { q: seq, left }, { timeout: T.compute, polling: 250 });
			await settled(['unavailable', 'error']);
			let c = await statusOf(page, '__ampWorkbench');
			// asked because of its estimated memory: go on as a visitor can; the memory it really takes is sampled all the same
			if (c?.status === 'unavailable' && c.reasons.some((x) => /more than the limit of .* in Settings/.test(x))) {
				warns.push(`asked first: ${c.reasons[0]}`);
				await page.getByRole('button', { name: 'Compute anyway' }).first().click({ timeout: 10000 });
				await page.waitForFunction(() => (window as unknown as W).__ampWorkbench.session.status !== 'unavailable', null, { timeout: 30000 * TS });
				await settled(['unavailable', 'error']);
				c = await statusOf(page, '__ampWorkbench');
			}
			info.compute = { ms: Date.now() - t1, engineMs: c?.ms, solvedStudy: await page.evaluate(() => (window as unknown as W).__ampWorkbench.session.solvedStudy ?? null), status: c?.status, stats: c?.stats, sweep: c?.sweep, ...(c?.status !== 'solved' ? { error: c?.error, reasons: c?.reasons } : {}) };
			if (c?.status !== 'solved') throw new Error(`compute: status ${c?.status}: ${c?.error || c?.reasons.join('; ')}`);
			// results view drawn: give the post worker time for the field, then the canvas check (one retry after 3 s)
			await page.waitForTimeout(1500);
			// a mirrored dataset of a large 3D model takes some seconds to read, and the page says so meanwhile
			await page.getByText('Reading the dataset').waitFor({ state: 'hidden', timeout: 30000 * TS });
			let cv = await canvasStats(page);
			if ('error' in cv || (cv.fracNonBg < NOT_BLANK && !('curvePixels' in cv))) { await page.waitForTimeout(3000); cv = await canvasStats(page); }
			info.canvas = { ...cv, mode: await page.evaluate(() => (window as unknown as W).__ampWorkbench.mode as string) };
			if ('error' in cv) fails.push(cv.error);
			else if (cv.fracNonBg < NOT_BLANK && !('curvePixels' in cv)) fails.push(`canvas blank (${(100 * cv.fracNonBg).toFixed(2)} % non-background pixels)`);
			// browser values: scalars, eigen steps, headlines (post/headline.ts in the page), probes (post/probe.ts)
			const bs = await page.evaluate(async ({ pq, rn }) => {
				const s = (window as unknown as W).__ampWorkbench.session;
				const sol = s.solution;
				const scalars: Record<string, { value: number; unit?: string }> = {};
				for (const [k, v] of Object.entries((sol.scalars ?? {}) as Record<string, { value: number; unit?: string }>)) if (typeof v?.value === 'number') scalars[k] = { value: v.value, ...(v.unit ? { unit: v.unit } : {}) };
				const steps = sol.steps ? { kind: String(sol.steps.kind), unit: String(sol.steps.unit ?? ''), values: Array.from(sol.steps.values as ArrayLike<number>) } : null;
				let headlines: Array<{ id: string; value: number | null; unit: string }> = [];
				let hlError = '';
				try {
					const H = (await import(/* @vite-ignore */ '/src/lib/post/headline.ts' as string)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
					const data = s.model.data;
					headlines = ((await H.headlines(data?.results, sol, s.mesh, s.activeParams, s.post, { spec: data, label: s.activeLabel, study: s.answers })) as Array<{ id: string; value: number | null; unit: string; tip: string }>).map((h) => ({ id: h.id, value: h.value, unit: h.unit, ...(h.value === null ? { why: h.tip.slice(0, 200) } : {}) }));
				} catch (e) { hlError = (e as Error).message; }
				const probes: Record<string, { value: number | null; unit: string } | { error: string }> = {};
				if (pq.length) {
					const P = (await import(/* @vite-ignore */ '/src/lib/post/probe.ts' as string)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
					// centre and size of a 3D mesh, for points that lie on its surface
					const box = { c: [0, 0, 0], size: 0 };
					if (s.mesh.dim === 3) for (let d = 0; d < 3; d++) {
						let lo = Infinity, hi = -Infinity;
						for (let i = d; i < s.mesh.nodes.length; i += 3) { lo = Math.min(lo, s.mesh.nodes[i]); hi = Math.max(hi, s.mesh.nodes[i]); }
						box.c[d] = (lo + hi) / 2; box.size = Math.max(box.size, hi - lo);
					}
					for (const q of pq) {
						const f = (sol.fields ?? []).find((x: { name: string }) => x.name === q.field);
						if (!f) { probes[q.key] = { error: `no field '${q.field}' (has ${(sol.fields ?? []).map((x: { name: string }) => x.name).join(', ')})` }; continue; }
						const comp = q.component ?? (f.components === 1 ? 0 : null);
						if (comp === null) { probes[q.key] = { error: `field '${q.field}' has ${f.components} components and the extract names none` }; continue; }
						try { probes[q.key] = { value: s.mesh.dim === 2 ? await P.probe2d(s.post, f, comp, q.point[0], q.point[1]) : await P.probe3d(sol, s.mesh, f, comp, q.point, [0, 0, 1], box.c, box.size), unit: String(f.unit ?? '') }; } catch (e) { probes[q.key] = { error: (e as Error).message }; }
					}
				}
				// result extracts: the evaluation item's value from its group's table (results/api.ts, as the Table tab)
				const results: Record<string, { value: number; unit: string } | { error: string }> = {};
				if (rn.length) {
					const R = (await import(/* @vite-ignore */ '/src/lib/results/api.ts' as string)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
					const data = s.model.data, run = await R.runOf(s), rc = R.resultsClient(s.post);
					const groups = ((data?.results?.evaluations ?? []) as Array<{ id: string; items?: Array<{ id: string }> }>);
					for (const node of rn) {
						const g = groups.find((x) => (x.items ?? []).some((i) => i.id === node));
						if (!g || !run) { results[node] = { error: g ? 'no run for the displayed solution' : `no evaluation item '${node}' in the sims file` }; continue; }
						try {
							const t = await rc.table(data, g.id, [run]);
							const cols = (t.columns as Array<{ item?: string; unit: string }>).map((c, i) => [c, i] as const).filter(([c]) => c.item === node);
							if (cols.length !== 1) { results[node] = { error: `${cols.length} table columns for '${node}'` }; continue; }
							const [col, ci] = cols[0]!;
							const row = (t.rows as Array<{ cells: unknown[]; errors: Array<string | null> }>).filter((r) => r.errors[ci] !== R.NOT_SELECTED).at(-1);
							const v = row?.cells[ci];
							results[node] = typeof v === 'number' && !row?.errors[ci] ? { value: v, unit: col.unit } : { error: `'${node}': ${row?.errors[ci] || t.errors.join('; ') || 'not evaluated'}` };
						} catch (e) { results[node] = { error: (e as Error).message }; }
					}
				}
				return { scalars, steps, headlines, hlError, probes, results };
			}, { pq: probes, rn: resultNodes });
			info.headlines = bs.headlines;
			if (bs.hlError) fails.push(`headlines: ${bs.hlError}`);
			const misses: string[] = [];
			const refs = plan.map((p) => compare(p, bs));
			info.refs = refs;
			for (const r of refs) {
				const level = 'value' in r ? levelMoved(id, { case: r.case, metric: r.metric, reference: r.ref, value: r.value }) : null;
				if (level) fails.push(level);
				if (!r.gate || r.status === 'skipped') continue;
				const tag = `${r.case} ${r.metric}`;
				const oneMesh = r.tol?.after === 'richardson' || r.tol?.after === 'finest' || r.casePending;
				if (!oneMesh && 'value' in r && (r.status === 'outside' || r.status === 'within')) {
					const j = judgeMiss(id, { case: r.case, metric: r.metric, reference: r.ref, unit: r.unit, within: r.status === 'within', value: r.value });
					if (j?.known) misses.push(j.text); else if (j) fails.push(j.text);
				} else if (r.status === 'outside') {
					const msg = `${tag}: ${'value' in r ? r.value : ''} vs ${r.ref} ${r.unit} (rel ${'relErr' in r ? r.relErr.toExponential(2) : ''}, tol ${JSON.stringify(r.tol)})`;
					warns.push(`${msg}; single browser level${r.casePending ? ', case spec pending' : ''}`);
				}
			}
			fails.push(...missesNotSeen(id, refs.filter((r) => 'value' in r)));
			if (misses.length) { info.recordedMisses = misses; say(`sim ${id}: recorded miss, not a failure: ${misses.join('; ')}`); }
			// every plot of the model, opened in turn (e2e-plots.ts)
			const plots = await readPlots(page, 20000 * TS), pj = judgePlots(plots);
			info.plots = { evaluated: pj.checked, ofOtherStudies: pj.other, faults: pj.bad };
			fails.push(...pj.fails); warns.push(...pj.warns);
		} catch (err) {
			fails.push(sampler.over !== null ? `page process ${Math.round(sampler.over)} MB over the ${RSS_LIMIT} MB limit` : (err as Error).message.split('\n')[0]!);
		}
		fails.push(...errorFailures(errs, info, await preloadsOf(page)));
		info.ms = Date.now() - t0;
		info.rss = sampler.stop();
		await closePage(page);
		if (fails.length && attempt === 1 && sampler.over === null && fails.some((f) => TRANSIENT.test(f))) { retried = fails.find((f) => TRANSIENT.test(f))!; say(`sim ${id}: retry after: ${retried}`); continue; }
		if (retried) info.retriedAfter = retried;
		record('sim', id, fails, warns, info);
		return;
	}
}

// ---------------------------------------------------------------------------------------------------- main
/** values outside their limit that agree with the recorded ones (src/lib/library/compared.json) */
const recorded = () => results.reduce((n, r) => n + ((r.info.recordedMisses as string[] | undefined)?.length ?? 0), 0);
function summary(meta: Record<string, unknown>) {
	const n = (v: Verdict) => results.filter((r) => r.verdict === v).length;
	const L: string[] = [`# e2e smoke ${stamp}`, '', `- origin ${origin}; browser ${meta.browser}; ${meta.ms} ms total`, `- checks ${results.length}: pass ${n('pass')}, warn ${n('warn')}, fail ${n('fail')}; recorded misses ${recorded()}`, `- JSONL: ${rel(JSONL)}`, ''];
	L.push('| kind | id | verdict | mesh cells | compute | canvas non-bg | refs (within / outside / skipped / pending) | page MB | all browser processes MB | notes |', '|---|---|---|---|---|---|---|---|---|---|');
	for (const r of results) {
		const i = r.info as { mesh?: { cells?: number }; compute?: { status?: string; ms?: number; stats?: { dof?: number }; solvedStudy?: string | null }; canvas?: { fracNonBg?: number }; refs?: Array<{ status: string }>; rss?: { pageMb: number; browserMb: number }; hidden?: boolean; retriedAfter?: string; recordedMisses?: string[]; studies?: string[]; known?: Record<string, number>; cards?: number; expected?: number };
		const rc = (s: string) => (i.refs ?? []).filter((x) => x.status === s).length;
		const notes = [...r.failures, ...r.warns.map((w) => `warn: ${w}`), ...(i.recordedMisses ?? []).map((m) => `recorded miss: ${m}`), ...(i.hidden === true ? ['hidden analog'] : []), ...(i.known ? [`known: ${Object.entries(i.known).map(([k, v]) => `${k.split(' ')[0]} x${v}`).join(', ')}`] : []), ...(i.retriedAfter ? [`retried after: ${i.retriedAfter}`] : []), ...(i.studies && i.studies.length > 1 ? [`${i.studies.length} studies (${i.studies.join(', ')}); default computed${i.compute?.solvedStudy ? `: ${i.compute.solvedStudy}` : ''}`] : []), ...(r.kind === 'landing' ? [`${i.cards} cards / ${i.expected} expected`] : [])].join('; ').replace(/\|/g, '/').slice(0, 400);
		L.push(`| ${r.kind} | ${r.id} | ${r.verdict} | ${i.mesh?.cells ?? ''} | ${i.compute ? `${i.compute.status} ${i.compute.ms} ms${i.compute.stats?.dof ? `, ${i.compute.stats.dof} DOF` : ''}` : ''} | ${i.canvas?.fracNonBg !== undefined ? `${(100 * i.canvas.fracNonBg).toFixed(1)} %` : ''} | ${i.refs ? `${rc('within')} / ${rc('outside')} / ${rc('skipped')} / ${rc('pending')}` : ''} | ${i.rss?.pageMb ?? ''} | ${i.rss?.browserMb ?? ''} | ${notes} |`);
	}
	writeFileSync(`${base}-summary.md`, L.join('\n') + '\n');
}

let code = 0;
const T0 = Date.now();
let browser: Browser | null = null;
try {
	await startServer();
	const exe = findShell();
	browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
	const meta = { origin, browser: `${exe ? 'headless shell' : 'playwright default'} ${browser.version()}`, node: process.version, only: ONLY, skip3d: !!A['skip-3d'], timeoutScale: TS, rssLimitMb: RSS_LIMIT, part: A.part ?? null };
	emit({ kind: 'meta', ...meta });
	say(`e2e: ${meta.browser} at ${origin}${A.part ? `, part ${PART.i} of ${PART.n}` : ''}; log ${rel(JSONL)}`);
	const mods = await appModules(browser);
	emit({ kind: 'library', sims: mods.simIds.length, heroes: mods.heroes, hidden: mods.hidden, hiddenSource: mods.hiddenSource, uncatalogued: mods.simIds.filter((id) => !mods.catalog.some((e) => e.id === id)) });
	const sampler = new Sampler();
	const first = PART.i === 1;
	// the interface checks, dealt out over the parts like the models; in this order two parts take about the same time
	const ui: Array<(b: Browser) => Promise<void>> = [(b) => checkLanding(b, mods), checkControls, checkToolbar, checkPanels, checkView, checkOpens, checkStepList, checkStrip, checkGone, checkStart, checkNewVersion, (b) => checkSteady(b), ...[1440, 900, 820, 390].map((w) => (b: Browser) => checkMenus(b, w))];
	// the short run of CI: two at a time, each check has pages of its own; the slowest machine sets the time
	const rows = A.quick ? [[(b: Browser) => checkSteady(b, ['graphene-heater-ring-step']), ui[0]!], [checkControls]] : [inPart(ui, PART)];
	const b = browser;
	if (!A['skip-ui'] && !ONLY) await Promise.all(rows.map(async (row) => { for (const f of row) await f(b); }));
	const is3d = (id: string) => mods.catalog.find((e) => e.id === id)?.dimension === '3D';
	const keep = (id: string) => (!ONLY || ONLY.includes(id)) && !(A['skip-3d'] && is3d(id));
	if (first && !A['skip-play'] && !A.quick) for (const id of [...mods.heroes].sort()) if (keep(id)) await checkPlay(browser, id, sampler);
	if (!A['skip-sims'] && !A.quick) {
		const ids = inPart([...mods.simIds].sort().filter(keep), PART);
		emit({ kind: 'part', part: PART, sims: ids });
		if (first) for (const x of ONLY ?? []) if (!mods.simIds.includes(x)) record('sim', x, [`--only names '${x}', which is not a sims file`], [], {});
		for (const id of ids) await checkSim(browser, id, mods, sampler);
	}
	summary({ ...meta, ms: Date.now() - T0 });
	code = results.some((r) => r.verdict === 'fail') ? 1 : 0;
	const n = (v: Verdict) => results.filter((r) => r.verdict === v).length;
	say(`e2e${A.part ? ` part ${PART.i} of ${PART.n}` : ''} done: ${results.length} checks, pass ${n('pass')}, warn ${n('warn')}, fail ${n('fail')}; recorded misses ${recorded()}; ${rel(base)}-summary.md`);
} catch (e) {
	console.error(`e2e setup error: ${(e as Error).message}`);
	emit({ kind: 'setup-error', message: (e as Error).message });
	code = 2;
} finally {
	await browser?.close().catch(() => undefined);
	stopServer();
}
process.exit(code);
