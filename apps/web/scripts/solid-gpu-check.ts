// SPDX-License-Identifier: GPL-3.0-or-later
// 3D solids in the installed Chrome without a window, through the real page: one click on Compute, where it was solved, seconds per
// stage, the longest gap between two pictures of the page, memory of the whole browser, and a picture. Run by hand, not in CI.
//   node scripts/solid-gpu-check.ts [--port 43917] [--out <dir for pictures>] [--gpu real|imitated] [--limit-gb 7] <sim>[:mesh factor] ...
// --cold: kernels that this computer has not compiled before (a value without use is added), as on a first visit.
// --replace <ms>: the same run is started again that long after the click, while the first one is solved.
// A mesh factor (0.5: half the element size) runs through the session of the page in place of the button.
import { execFile, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { parseArgs, promisify } from 'node:util';
import { chromium, type Page } from 'playwright-core';

const { values: A, positionals: sims } = parseArgs({ allowPositionals: true, options: { cold: { type: 'boolean' }, replace: { type: 'string' }, port: { type: 'string', default: '43917' }, out: { type: 'string', default: '' }, gpu: { type: 'string', default: 'real' }, 'limit-gb': { type: 'string', default: '7' } } });
const PORT = Number(A.port), origin = `http://127.0.0.1:${PORT}`, WEB = new URL('..', import.meta.url).pathname, LIMIT = Number(A['limit-gb']) * 1024;
if (A.out) mkdirSync(A.out, { recursive: true });
await new Promise<void>((ok, no) => { const s = createServer().once('error', no).listen(PORT, '127.0.0.1', () => s.close(() => ok())); });
const vite = spawn(process.execPath, ['--max-old-space-size=1200', 'scripts/e2e-vite.ts', 'dev', '--port', String(PORT)], { cwd: WEB, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise<void>((ok, no) => { vite.stdout!.on('data', (d) => { if (/ready/.test(String(d))) ok(); }); vite.once('exit', () => no(new Error('the page server stopped'))); });

const args = ['--enable-unsafe-webgpu', '--use-angle=metal', ...(A.gpu === 'imitated' ? ['--use-webgpu-adapter=swiftshader'] : [])];
const browser = await chromium.launch({ executablePath: process.env.AMP_CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args });
/** resident memory of the browser, all its processes, MB */
const pexec = promisify(execFile), memory = async (): Promise<number> => {
	const { stdout } = await pexec('ps', ['-A', '-o', 'pid=,ppid=,rss='], { maxBuffer: 2 ** 26 }), rows = stdout.trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number) as [number, number, number]), ids = new Set([process.pid]); let n = 0, s = 0;
	while (n !== ids.size) { n = ids.size; for (const [p, pp] of rows) if (ids.has(pp) && p !== vite.pid) ids.add(p); }
	for (const [p, , kb] of rows) if (ids.has(p) && p !== process.pid) s += kb; return s / 1024;
};
let bad = 0;
async function one(p: Page, sim: string, h: number): Promise<void> {
	const errors: string[] = []; p.on('pageerror', (e) => errors.push(String(e).slice(0, 200))); p.on('crash', () => errors.push('the page stopped'));
	let changed = 0; if (A.cold) await p.context().route(/solid-kernels\.ts/, async (r) => { const a = await r.fetch(), t = await a.text(), b = t.replace(/(MAIN = [^;]*;[^;]*return; \})/, `$1 var cold = ${Date.now() % 1e9}u; cold += i; if (cold == 1u) { return; }`); if (b !== t) changed++; await r.fulfill({ response: a, body: b }); });
	await p.goto(`${origin}/workbench?sim=${sim}`, { waitUntil: 'load', timeout: 120000 });
	await p.waitForFunction(() => !!(window as any).__ampWorkbench?.session?.meshInfo, null, { timeout: 120000 }); await p.waitForTimeout(1500);
	const gaps = () => p.evaluate(() => { const w = window as any; w.__gap = [0, 0]; let l = performance.now(); const f = () => { const t = performance.now(); w.__gap[0] = Math.max(w.__gap[0], t - l); w.__gap[1]++; l = t; w.__gapOn && requestAnimationFrame(f); }; w.__gapOn = true; requestAnimationFrame(f); });
	let most = 0, over = false; const t = setInterval(() => void memory().then((m) => { most = Math.max(most, m); if (m > LIMIT && !over) { over = true; void p.close(); } }).catch(() => {}), 400);
	const before = await memory(); await gaps(); const t0 = Date.now();
	try {
		if (A.replace) await p.evaluate((ms) => { const q = (window as any).__ampWorkbench.session; void q.compute(); setTimeout(() => void q.compute().finally(() => { (window as any).__done = true; }), ms); }, Number(A.replace));
		else if (h === 1) await p.getByRole('button', { name: /^Compute/ }).first().click();
		else await p.evaluate((s) => { const w = (window as any).__ampWorkbench.session; void w.compute(s).finally(() => { (window as any).__done = true; }); }, h);
		await p.waitForFunction((replaced) => { const s = (window as any).__ampWorkbench.session; return (!replaced || (window as any).__done) && (s.solution && (s.solvedSeq > 0 || (window as any).__done) && !['meshing', 'solving'].includes(s.status)) || s.error; }, !!A.replace, { timeout: 300000, polling: 200 });
		const s = (Date.now() - t0) / 1000, r = await p.evaluate(() => { const w = window as any, q = w.__ampWorkbench.session, o = q.solution; w.__gapOn = false; return { error: q.error ?? '', stats: o?.stats, record: o?.run?.solver ?? null, curves: o?.convergence?.length ?? 0, notes: (o?.notes ?? []).filter((n: string) => /graphics/.test(n)), timing: o?.timing, u: o?.scalars?.u_max?.value, mises: o?.scalars?.mises_max?.value, gap: w.__gap, lost: [...document.querySelectorAll('canvas')].filter((c) => (c.getContext('webgl2') as WebGL2RenderingContext | null)?.isContextLost()).length }; });
		await p.waitForTimeout(2500); if (A.out) await p.screenshot({ path: `${A.out}/${sim}-${h}-${A.gpu}.png` });
		const st = Object.fromEntries(Object.entries(r.timing ?? {}).map(([k, v]) => [k, Math.round(v as number)])); if (r.error || errors.length || r.lost) bad++;
		console.log(JSON.stringify({ sim, h, gpu: A.gpu, ...(A.cold ? { changedKernelFiles: changed } : {}), seconds: s, unknowns: r.stats?.dof, solver: r.stats?.solver, iterations: r.stats?.iterations, record: r.record, curves: r.curves, notes: r.notes, timing: st, u_max: r.u, mises_max: r.mises, longestPictureGapMs: Math.round(r.gap[0]), pictures: r.gap[1], lostPictures: r.lost, browserMB: { before: Math.round(before), most: Math.round(most) }, error: r.error, errors }));
	} catch (e) { bad++; console.log(JSON.stringify({ sim, h, gpu: A.gpu, seconds: (Date.now() - t0) / 1000, over, browserMB: { before: Math.round(before), most: Math.round(most) }, error: String(e).slice(0, 300), errors })); }
	finally { clearInterval(t); }
}
try { for (const s of sims) { const [sim, h] = s.split(':'), ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(); await one(p, sim!, Number(h || 1)).catch((e) => { bad++; console.log(String(e)); }); await ctx.close(); } }
finally { await browser.close(); vite.kill('SIGTERM'); }
process.exit(bad ? 1 : 0);
