// SPDX-License-Identifier: GPL-3.0-or-later
// GPU study (DevLog-100, job 0D): runs tasks of page.mjs in headless Chrome with a new profile and prints JSON lines.
// node run.ts --data <folder of prep.ts outputs> --profile <new empty folder> [--software] [--out <jsonl>] '<task>:<json options>' ...
import { createServer } from 'node:http';
import { appendFileSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../../../../', import.meta.url)), args = process.argv.slice(2), tasks: string[] = [];
const opt: Record<string, string> = {}; for (let i = 0; i < args.length; i++) { const a = args[i]!; if (a === '--software') opt.software = '1'; else if (a.startsWith('--')) opt[a.slice(2)] = args[++i]!; else tasks.push(a); }
const MIME: Record<string, string> = { '.html': 'text/html', '.mjs': 'text/javascript', '.json': 'application/json', '.bin': 'application/octet-stream' };
const server = createServer((req, res) => {
  const u = new URL(req.url ?? '/', 'http://x'), p = normalize(decodeURIComponent(u.pathname)), file = p.startsWith('/data/') ? join(opt.data!, p.slice(6)) : join(root, p);
  try {
    if (p.includes('..') || !(p.startsWith('/data/') || p.startsWith('/packages/'))) throw new Error('not served');
    let body: Buffer | string = readFileSync(file);
    // the multigrid levels of the engine are private; for the copy on the GPU this page gets a module that also hands them out
    if (u.search === '?open') { const s = body.toString(), t = s.replace('    cycle: (b, x) => vcycle(0, b, x),', '    raw: levels,\n    cycle: (b, x) => vcycle(0, b, x),'); if (t === s) throw new Error('amg-sa.mjs has changed'); body = t; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'text/plain', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cache-control': 'no-store' }); res.end(body);
  } catch (e) { res.writeHead(404); res.end(String(e)); }
});
await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
const port = (server.address() as { port: number }).port;
const ctx = await chromium.launchPersistentContext(opt.profile!, { executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', ...(opt.software ? ['--use-webgpu-adapter=swiftshader'] : ['--use-angle=metal'])] });
let bad = 0;
try {
  const page = await ctx.newPage(); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error(`page: ${m.text().slice(0, 600)}`); }); page.on('pageerror', (e) => console.error('page:', e.message));
  await page.goto(`http://127.0.0.1:${port}/packages/rt/bench/fem/page.html`); await page.waitForFunction('window.ready === true', null, { timeout: 20000 });
  for (const t of tasks) {
    const c = t.indexOf(':'), name = c < 0 ? t : t.slice(0, c), o = c < 0 ? {} : JSON.parse(t.slice(c + 1)), t0 = performance.now();
    const r = await page.evaluate(([n, x]) => (window as any).task(n, x), [name, o] as const) as { ok: boolean };
    const line = JSON.stringify({ at: new Date().toISOString(), task: name, options: o, software: !!opt.software, s: Number(((performance.now() - t0) / 1000).toFixed(2)), ...r });
    if (opt.out) appendFileSync(opt.out, `${line}\n`); console.log(opt.quiet ? `${name} ${r.ok ? 'ok' : line}` : line); if (!r.ok) bad++;
  }
} finally { await ctx.close(); server.close(); }
process.exit(bad ? 1 : 0);
