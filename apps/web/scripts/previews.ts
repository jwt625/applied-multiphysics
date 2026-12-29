// SPDX-License-Identifier: GPL-3.0-or-later
// Landing previews (DevLog-030): per sims file, three 4:3 images from the REAL engine in headless Chromium: geometry,
// mesh and the solved default result, drawn by the workbench graphics pane, no axes, no colorbar, dark background.
// Needs a root build with hooks in build/ (`VITE_AMP_HOOKS=1 pnpm build`, no BASE_PATH). Serves build/ with the
// _headers rules on a free port in 47431-47439, opens /workbench?sim=<id> per sim in a fresh context (800 x 600 CSS px,
// deviceScaleFactor 2), hides everything but the graphics stage with an injected stylesheet (no app change), shoots
// geometry / mesh, runs Compute (retry with the paired case filling N/A properties when the first run is unavailable),
// shoots what is then in view: the first plot of the model, as for a visitor. The three shots of a sim are cropped to the union of their content boxes (4:3, margin) and
// encoded 480 x 360 WebP in the browser (PNG when the browser gives no WebP).
// Output: static/previews/<id>-{geom,mesh,result}.<webp|png>, manifest src/lib/landing/previews.json (sha256 of the
// sims file + generator version, hash of the material values used and engine version per sim (preview-inputs.ts): a sim
// with unchanged file and materials is skipped), log logs/previews-<ts>.json.
// Usage: nice -n 10 node --max-old-space-size=1536 scripts/previews.ts [--force] [--only id1,id2] [--measured] [--port 47431]
//   --check   writes no picture: is the one on the card what one Compute opens? Exit 1 when one differs
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFile, readdir, stat, mkdir, writeFile, rm } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { MEASURED_MODELS } from '../src/lib/library/measured-facts.ts';
import { GEN, engineNow, materialsHash, readMaterial, simHash, staleReason } from './preview-inputs.ts';
import { differ, uri } from './landing-view.ts';
import { chromium, type Browser, type Page } from 'playwright-core';

const W = 480, H = 360;
const VW = 800, VH = 600, DPR = 2;
const SOLVE_MS = 240000;
const app = new URL('..', import.meta.url).pathname;
const repo = new URL('../../..', import.meta.url).pathname;
const root = join(app, 'build');
const outDir = join(app, 'static/previews');
const manifestFile = join(app, 'src/lib/landing/previews.json');
const ts = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
const logFile = join(repo, 'logs', `previews-${ts}.json`);
const SHELL = `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell`;

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const CHECK = process.argv.includes('--check'), FORCE = CHECK || process.argv.includes('--force');
const ONLY = (arg('--only') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const portFree = (p: number) => { try { execSync(`lsof -iTCP:${p} -sTCP:LISTEN -n -P`, { stdio: 'pipe' }); return false; } catch { return true; } };
const port = arg('--port') ? Number(arg('--port')) : [47431, 47432, 47433, 47434, 47435, 47436, 47437, 47438, 47439].find(portFree);
if (!port || !portFree(port)) { console.error('no free port in 47431-47439'); process.exit(2); }
for (const f of ['index.html', 'workbench.html', '_headers']) {
	try { await stat(join(root, f)); } catch { console.error(`build/${f} missing: run VITE_AMP_HOOKS=1 pnpm build (no BASE_PATH) first`); process.exit(2); }
}

// ---- static server with the build/_headers rules (as scripts/shots.ts)
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png' };
const rules: Array<{ re: RegExp; h: Array<[string, string]> }> = [];
for (const line of (await readFile(join(root, '_headers'), 'utf8')).split('\n')) {
	if (!line.trim() || line.trim().startsWith('#')) continue;
	if (!/^\s/.test(line)) rules.push({ re: new RegExp('^' + line.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'), h: [] });
	else { const i = line.indexOf(':'); rules.at(-1)?.h.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
}
const headersFor = (path: string) => {
	const o: Record<string, string> = {};
	for (const r of rules) if (r.re.test(path)) for (const [k, v] of r.h) o[k] = o[k] ? `${o[k]}, ${v}` : v;
	return o;
};
const isFile = async (p: string) => { try { return (await stat(p)).isFile() ? p : null; } catch { return null; } };
const server = createServer(async (req, res) => {
	const url = new URL(req.url ?? '/', 'http://x');
	const base = join(root, normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, ''));
	const hit = (await isFile(base)) ?? (await isFile(base + '.html')) ?? (await isFile(join(base, 'index.html')));
	if (!hit) { res.writeHead(404, headersFor('/404')); res.end(); return; }
	res.writeHead(200, { ...headersFor(url.pathname), 'Content-Type': TYPES[extname(hit)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
	res.end(await readFile(hit));
});
await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
const origin = `http://127.0.0.1:${port}`;

// ---- capture state: the graphics stage fills the window; toolbar, footer, colorbar, badges, notes, progress hidden;
// the overlay text of the canvases (probe / peak markers and labels, cut-line guides, drag handles; SVG in Canvas2D and
// Canvas3D) and the 3D axis triad hidden. A shown 1D plot group (.g1) fills the window instead, without its header and legend bar,
// below a 50 px top inset (the landing card's G / M / R tabs sit there, not on the y-axis ticks).
const CSS = `
.gfx { position: fixed !important; inset: 0 !important; z-index: 2147483000 !important; }
.gfx .stage { inset: 0 !important; }
.gfx > :not(.stage) { display: none !important; }
.gfx .stage .mk, .gfx .stage .gd, .gfx .stage .hd, .gfx .stage .ring, .gfx .stage svg text, .gfx .stage .triad { display: none !important; }
.g1 { position: fixed !important; inset: 0 !important; z-index: 2147483001 !important; display: block !important; }
.g1 .g1h, .g1 .lp .bar, .g1 .p1 .badge, .g1 .p1 .errs, .g1 [data-tip^="Compute study"] { display: none !important; }
.g1 .g1b { position: absolute !important; inset: 50px 0 0 0 !important; }
`;
type View = 'geom' | 'mesh' | 'result';
type Hook = {
	session: { status: string; fresh: boolean; reasons: string[]; error: string; useCase: boolean; caseInfo: { id: string } | null; meshInfo: { cells: number } | null; lastOutcomeMs: number; requestCompute(): void };
	setMode(m: string): void; plots: { plot2d: string | null; plot1d: string | null; pane: string; shown: string; node: string };
};
interface Entry { hash: string; materials: string; engine: string; date: string; files: Record<View, string | null>; missing?: Partial<Record<View, string>>; status?: string; cells?: number; solveMs?: number; caseFilled?: string; plot?: string; line?: boolean }
interface Manifest { format: 'amp-previews/0'; size: [number, number]; sims: Record<string, Entry> }

const manifest: Manifest = await readFile(manifestFile, 'utf8').then((t) => JSON.parse(t) as Manifest, () => ({ format: 'amp-previews/0', size: [W, H], sims: {} }));
manifest.format = 'amp-previews/0';
manifest.size = [W, H];
const simIds = (await readdir(join(repo, 'sims'))).filter((f) => f.endsWith('.yaml')).map((f) => f.slice(0, -5)).sort();
const MEASURED = process.argv.includes('--measured') ? new Set(MEASURED_MODELS.map((m) => m.id)) : null;
const todo = simIds.filter((id) => (!ONLY.length || ONLY.includes(id)) && (!MEASURED || MEASURED.has(id)));
const unknown = ONLY.filter((id) => !simIds.includes(id));
if (unknown.length) console.error(`unknown sims: ${unknown.join(', ')}`);
await mkdir(outDir, { recursive: true });
await mkdir(join(repo, 'logs'), { recursive: true });

const browser: Browser = await chromium.launch({ executablePath: SHELL, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
// encoder page: crop, downscale, WebP (no CSP, nothing loaded)
const enc = await (await browser.newContext()).newPage();
const log: Record<string, unknown> = { ts, origin, gen: GEN, browser: browser.version(), force: FORCE, only: ONLY, sims: {} as Record<string, unknown> };
const today = new Date().toLocaleDateString('en-CA');

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function settle(p: Page) {
	await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
	await wait(700);
}
const hook = (p: Page) => p.evaluate(() => { const h = (window as unknown as { __ampWorkbench?: Hook }).__ampWorkbench; const s = h?.session; return s ? { status: s.status, fresh: s.fresh, reasons: [...s.reasons], error: s.error, cells: s.meshInfo?.cells ?? null, ms: s.lastOutcomeMs, caseId: s.caseInfo?.id ?? null } : null; });

/** union content box (device px) of the shots, expanded to 4:3 with a margin; then each shot cropped and encoded */
async function encode(shots: Partial<Record<View, Buffer>>, crop = true): Promise<{ ext: string; data: Partial<Record<View, Buffer>>; box: number[] }> {
	const input = Object.fromEntries(Object.entries(shots).map(([k, b]) => [k, b!.toString('base64')]));
	if (!Object.keys(input).length) return { ext: 'webp', data: {}, box: [] };
	const r = await enc.evaluate(async ({ input, W, H, crop }) => {
		const load = (b64: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `data:image/png;base64,${b64}`; });
		const imgs: Record<string, HTMLImageElement> = {};
		for (const [k, v] of Object.entries(input)) imgs[k] = await load(v);
		let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, iw = 0, ih = 0;
		for (const img of Object.values(imgs)) {
			iw = img.width; ih = img.height;
			const c = new OffscreenCanvas(iw, ih), g = c.getContext('2d')!;
			g.drawImage(img, 0, 0);
			const d = g.getImageData(0, 0, iw, ih).data;
			// background: #0d0d0d (2D) or the 3D radial gradient (up to #1d1e20): content differs by more than 28 per channel
			for (let y = 0; y < ih; y += 2) for (let x = 0; x < iw; x += 2) {
				const o = 4 * (y * iw + x);
				if (Math.max(d[o]!, d[o + 1]!, d[o + 2]!) - 13 > 28) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
			}
		}
		if (!Number.isFinite(x0) || !crop) { x0 = 0; y0 = 0; x1 = iw; y1 = ih; }
		const m = crop ? 0.06 : 0;
		let w = (x1 - x0) * (1 + 2 * m), h = (y1 - y0) * (1 + 2 * m);
		const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
		if (w / h > W / H) h = (w * H) / W; else w = (h * W) / H;
		w = Math.max(w, 64); h = (w * H) / W;
		const box = [cx - w / 2, cy - h / 2, w, h];
		const out: Record<string, string> = {};
		let ext = 'webp';
		for (const [k, img] of Object.entries(imgs)) {
			const c = document.createElement('canvas');
			c.width = W; c.height = H;
			const g = c.getContext('2d')!;
			g.fillStyle = '#0d0d0d';
			g.fillRect(0, 0, W, H);
			g.imageSmoothingEnabled = true;
			g.imageSmoothingQuality = 'high';
			// two-step downscale (at most 2x per step) keeps thin mesh lines
			let src: CanvasImageSource = img, sx = box[0]!, sy = box[1]!, sw = box[2]!, sh = box[3]!;
			while (sw > 2 * W) {
				const t = document.createElement('canvas');
				t.width = Math.round(sw / 2); t.height = Math.round(sh / 2);
				const tg = t.getContext('2d')!;
				tg.fillStyle = '#0d0d0d'; tg.fillRect(0, 0, t.width, t.height);
				tg.imageSmoothingQuality = 'high';
				tg.drawImage(src, sx, sy, sw, sh, 0, 0, t.width, t.height);
				src = t; sx = 0; sy = 0; sw = t.width; sh = t.height;
			}
			g.drawImage(src, sx, sy, sw, sh, 0, 0, W, H);
			let url = c.toDataURL('image/webp', 0.86);
			if (!url.startsWith('data:image/webp')) { url = c.toDataURL('image/png'); ext = 'png'; }
			out[k] = url.slice(url.indexOf(',') + 1);
		}
		return { ext, out, box };
	}, { input, W, H, crop });
	return { ext: r.ext, data: Object.fromEntries(Object.entries(r.out).map(([k, v]) => [k, Buffer.from(v, 'base64')])), box: r.box };
}

/** The view that Compute opened: the plot group in view (none: the quick view of a model without plots). */
const opened = (p: Page): Promise<{ plot: string | null; line: boolean; tree: string }> => p.evaluate(() => { const v = (window as unknown as { __ampWorkbench: Hook }).__ampWorkbench.plots, line = v.pane === '1d' && !!v.plot1d; return { plot: line ? v.plot1d : v.plot2d, line, tree: v.node === v.shown && !!document.querySelector('.tree [aria-selected=true]') ? '' : `the tree selects ${v.node}, in view is ${v.shown}` }; });
/** the open 1D plot group alone; larger type at the card size: it is shot at the output size */
async function linePlot(p: Page): Promise<{ png: Buffer } | { error: string }> {
	// a graph over a sweep needs every point solved and evaluated, not only the first
	try {
		await p.waitForFunction(() => { const w = ((window as unknown as { __ampWorkbench: Hook }).__ampWorkbench.session as unknown as { sweep: { done: number; points: Array<{ status: string; evals?: unknown }> } | null }).sweep; return !w || (w.done >= w.points.length && w.points.every((x) => x.evals || x.status !== 'solved')); }, null, { timeout: SOLVE_MS, polling: 250 });
	} catch { return { error: 'the sweep did not finish' }; }
	await p.setViewportSize({ width: W, height: H });
	try {
		await p.waitForFunction(() => !!document.querySelector('.g1 .p1 canvas, .g1 .p1 .sm') || /^(?!evaluating)./.test(document.querySelector('.g1 .p1 .msg')?.textContent?.trim() ?? ''), null, { timeout: 30000 });
	} catch { return { error: '1D plot did not render' }; }
	await settle(p);
	const msg = await p.evaluate(() => document.querySelector('.g1 .p1 .msg')?.textContent?.trim() ?? '');
	return msg ? { error: `1D plot: ${msg.slice(0, 160)}` } : { png: await p.screenshot() };
}

let done = 0, skipped = 0, failed = 0;
const engine = engineNow();
for (const id of todo) {
	const text = await readFile(join(repo, 'sims', `${id}.yaml`), 'utf8');
	const hash = simHash(text), materials = materialsHash(text, readMaterial);
	const prev = manifest.sims[id];
	const have = prev && (await Promise.all(Object.values(prev.files).filter(Boolean).map((f) => isFile(join(outDir, f!))))).every(Boolean);
	if (!FORCE && !staleReason(prev, text) && have) { skipped++; (log.sims as Record<string, unknown>)[id] = { skipped: true }; continue; }
	const t0 = Date.now();
	const rec: Record<string, unknown> = { id, hash };
	const errors: string[] = [];
	const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR, serviceWorkers: 'block' });
	await ctx.addInitScript((css) => { addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }); }, CSS);
	const p = await ctx.newPage();
	p.on('pageerror', (e) => errors.push(e.message));
	p.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
	const shots: Partial<Record<View, Buffer>> = {};
	const missing: Partial<Record<View, string>> = {};
	let caseFilled: string | undefined;
	let line1d: Buffer | null = null;
	let resultView: Pick<Entry, 'plot' | 'line'> = {};
	try {
		await p.goto(`${origin}/workbench?sim=${encodeURIComponent(id)}`, { waitUntil: 'load' });
		await p.waitForFunction(() => { const s = (window as unknown as { __ampWorkbench?: Hook }).__ampWorkbench?.session; return !!s?.meshInfo || s?.status === 'error'; }, null, { timeout: 60000 });
		const st0 = await hook(p);
		if (!st0?.cells) throw new Error(`no mesh: ${st0?.error ?? 'unknown'}`);
		rec.cells = st0.cells;
		for (const [v, mode] of [['geom', 'geometry'], ['mesh', 'mesh']] as const) {
			await p.evaluate((m) => (window as unknown as { __ampWorkbench: Hook }).__ampWorkbench.setMode(m), mode);
			await settle(p);
			shots[v] = await p.screenshot();
		}
		const solve = async () => {
			const t = Date.now();
			await p.evaluate(() => (window as unknown as { __ampWorkbench: Hook }).__ampWorkbench.session.requestCompute());
			await wait(200);
			await p.waitForFunction(() => { const s = (window as unknown as { __ampWorkbench: Hook }).__ampWorkbench.session; return ['solved', 'unavailable', 'error'].includes(s.status) && (s.status !== 'solved' || s.fresh); }, null, { timeout: SOLVE_MS, polling: 250 });
			return { ...(await hook(p))!, wall: Date.now() - t };
		};
		let st = await solve();
		if (st.status === 'unavailable' && st.caseId) {
			// the workbench offers "N/A from <case>": fill N/A properties from the paired eval case and run again
			rec.firstRun = { status: st.status, reasons: st.reasons };
			await p.evaluate(() => { (window as unknown as { __ampWorkbench: Hook }).__ampWorkbench.session.useCase = true; });
			st = await solve();
			if (st.status === 'solved' && st.caseId) caseFilled = st.caseId;
		}
		rec.status = st.status; rec.solveMs = st.ms; rec.wallMs = st.wall;
		if (st.status === 'solved') {
			// the picture is what a visitor sees after one Compute: the first plot of the model (state/study-results.ts openingPlot)
			await settle(p);
			await wait(500);
			// a repeated or mirrored shape is put together after the solve: wait for it, not for a time
			await p.waitForFunction(() => ![...document.querySelectorAll('.gfx .empty')].some((e) => e.textContent?.includes('Reading the dataset')), null, { timeout: 60000 });
			await settle(p);
			const view = await opened(p); rec.tree = view.tree;
			const line = view.line ? await linePlot(p) : null;
			// a field the viewer cannot draw shows a notice instead of a plot (hidden by the capture CSS): no result image
			const notice = line ? ('error' in line ? line.error : '') : await p.evaluate(() => document.querySelector('.gfx .unav')?.textContent?.trim().replace(/\s+/g, ' ') ?? '');
			if (notice) missing.result = `not drawable: ${notice.slice(0, 160)}`;
			else {
				if (line && 'png' in line) line1d = line.png; else shots.result = await p.screenshot();
				if (view.plot) resultView = { plot: view.plot, ...(line ? { line: true } : {}) };
			}
		} else missing.result = st.status === 'unavailable' ? `unavailable: ${st.reasons.join('; ').slice(0, 300)}` : `error: ${(st.error || '').slice(0, 300)}`;
	} catch (e) {
		const msg = (e as Error).message.split('\n')[0]!.slice(0, 300);
		rec.error = msg;
		for (const v of ['geom', 'mesh', 'result'] as const) if (!shots[v]) missing[v] ??= `capture failed: ${msg}`;
	}
	await ctx.close();
	const files: Record<View, string | null> = { geom: null, mesh: null, result: null };
	if (Object.keys(shots).length || line1d) {
		const { ext, data, box } = await encode(shots);
		// the 1D plot is a full 4:3 window shot: scaled, not cropped to the geometry
		if (line1d) data.result = (await encode({ result: line1d }, false)).data.result;
		if (CHECK) {
			// nothing is written: the picture of this run against the one on the card
			const old = await readFile(join(outDir, prev?.files.result ?? '')).catch(() => null), d = old && data.result ? await differ(enc, uri(old, 'webp'), uri(data.result, 'webp')) : 255;
			const no = [missing.result, String(rec.tree ?? ''), resultView.plot !== prev?.plot ? `plot ${resultView.plot}, on the card ${prev?.plot}` : '', d > 5 ? `the drawing differs by ${d.toFixed(1)} of 255, limit 5` : ''].filter(Boolean);
			console.log(`${no.length ? 'DIFFERS' : 'same'} ${id}: ${resultView.plot}, drawing ${d.toFixed(1)}${no.map((x) => `\n  ${x}`).join('')}`);
			if (no.length) { failed++; process.exitCode = 1; } else done++;
			continue;
		}
		rec.cropBox = box.map((x) => Math.round(x));
		for (const v of ['geom', 'mesh', 'result'] as const) {
			// remove only this generator's own earlier image of the view (other format or a view that is now missing)
			for (const e of ['webp', 'png']) if (e !== ext || !data[v]) await rm(join(outDir, `${id}-${v}.${e}`), { force: true });
			if (!data[v]) continue;
			files[v] = `${id}-${v}.${ext}`;
			await writeFile(join(outDir, files[v]!), data[v]!);
		}
	}
	for (const v of ['geom', 'mesh', 'result'] as const) if (!files[v] && !missing[v]) missing[v] = 'not captured';
	const entry: Entry = { hash, materials, engine, date: today, files, status: String(rec.status ?? 'error') };
	if (Object.keys(missing).length) entry.missing = missing;
	if (typeof rec.cells === 'number') entry.cells = rec.cells;
	if (typeof rec.solveMs === 'number') entry.solveMs = Math.round(rec.solveMs);
	if (caseFilled) entry.caseFilled = caseFilled;
	if (files.result) Object.assign(entry, resultView);
	manifest.sims[id] = entry;
	rec.files = files; rec.missing = missing; rec.caseFilled = caseFilled ?? null; rec.ms = Date.now() - t0; rec.pageErrors = errors.slice(0, 8);
	(log.sims as Record<string, unknown>)[id] = rec;
	if (files.geom || files.mesh) done++; else failed++;
	console.log(`${id}: ${Object.entries(files).filter(([, f]) => f).map(([k]) => k).join(' ') || 'none'}${missing.result ? ` (result missing: ${missing.result.slice(0, 100)})` : ''} ${rec.ms} ms`);
	// manifest after every sim: an interrupted run keeps what it made (resumable)
	manifest.sims = Object.fromEntries(Object.entries(manifest.sims).sort(([a], [b]) => a.localeCompare(b)));
	await writeFile(manifestFile, JSON.stringify(manifest, null, 1) + '\n');
}

await browser.close();
server.close();
log.summary = { captured: done, skipped, failed, total: todo.length };
await writeFile(logFile, JSON.stringify(log, null, 1));
console.log(`${CHECK ? 'same' : 'captured'} ${done}, skipped ${skipped}, failed ${failed} of ${todo.length}; log ${logFile.slice(repo.length)}`);
