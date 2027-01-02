// SPDX-License-Identifier: GPL-3.0-or-later
// A visitor of the former address after the move (DevLog-106): the old build with its service worker, then deploy/worker.js
// at the same address. ok = the next visits lead to the new address, and the old worker and its files are gone.
// Usage, from the repo root: node deploy/moved-check.mts <old build, made with BASE_PATH=/applied-multiphysics> <new build> <free port>
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPagesServer } from './serve.mjs';
import worker from './worker.js';

const [oldDir, newDir, port] = process.argv.slice(2);
if (!oldDir || !newDir || !port) { console.error('usage: moved-check.mts <old build> <new build> <port>'); process.exit(2); }
const { chromium } = createRequire(resolve('apps/web/package.json'))('playwright-core');
const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? `${process.env.HOME}/Library/Caches/ms-playwright`;
const shell = () => { const v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!, s = readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome'))!; return `${root}/${v}/${s}/${readdirSync(`${root}/${v}/${s}`).find((x) => /^(chrome-)?headless.shell$/.test(x))}`; };
const old = createPagesServer(resolve(oldDir)), neu = createPagesServer(resolve(newDir));
await new Promise<void>((r) => neu.listen(0, '127.0.0.1', () => r()));
const files = `http://127.0.0.1:${(neu.address() as AddressInfo).port}`;
const env = { ASSETS: { fetch: (r: Request) => { const u = new URL(r.url); return fetch(files + u.pathname + u.search); } } };
let moved = false;
const server = createServer(async (q, r) => {
	if (!moved) { old.emit('request', q, r); return; }
	const a = await worker.fetch(new Request(`https://outside5sigma.com${q.url}`), env);
	r.writeHead(a.status, Object.fromEntries([...a.headers].filter(([k]) => !/^(content-length|content-encoding|transfer-encoding|connection)$/.test(k))));
	r.end(Buffer.from(await a.arrayBuffer()));
});
await new Promise<void>((r, no) => { server.once('error', no); server.listen(Number(port), '127.0.0.1', () => r()); });
const browser = await chromium.launch({ executablePath: process.env.AMP_CHROME ?? shell() });
const base = `http://127.0.0.1:${port}/applied-multiphysics`;
let bad = 0;
const is = (what: string, ok: boolean, said: unknown = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', what, said); };
try {
	const c = await browser.newContext();
	// the new address is not asked: only that the browser gets there, with its query
	await c.route('https://multiphys.app/**', (r: any) => r.fulfill({ contentType: 'text/html', body: '<title>new address</title>' }));
	const p = await c.newPage();
	// playwright does not answer for a request that a redirect made, so what counts is that the browser asks there
	const asked: string[] = [];
	p.on('request', (r: any) => { if (r.isNavigationRequest() && r.url().startsWith('https://multiphys.app/')) asked.push(r.url().split('#')[0]); });
	for (let i = 0; i < 2; i++) { await p.goto(`${base}/`); await p.evaluate(async () => { await navigator.serviceWorker.ready; }); await p.waitForTimeout(2000); }
	is('old site is served by its worker', await p.evaluate(() => !!navigator.serviceWorker.controller));
	moved = true;
	const open = await p.evaluate(async (u: string) => { const r = await fetch(u, { cache: 'no-store' }); return { status: r.status, v: (await r.json()).version }; }, `${base}/_app/version.json`);
	const now = (await (await fetch(`${files}/_app/version.json`)).json() as { version: string }).version;
	is('an open page gets the new version', open.status === 200 && open.v === now, open);
	const want = 'https://multiphys.app/workbench?sim=kirsch-plate';
	let visits = 0;
	for (; visits < 4 && !asked.length; visits++) { /* the same address with # again would not load */ await p.goto('about:blank'); await p.goto(`${base}/workbench?sim=kirsch-plate#v=1`).catch(() => {}); await p.waitForTimeout(3000); }
	is('a visit leads to the same page of the new address', asked[0] === want, `${visits} visit(s)`);
	// a page of the same origin outside the app, as the blog
	await c.route(`http://127.0.0.1:${port}/blog`, (r: any) => r.fulfill({ contentType: 'text/html', body: 'blog' }));
	let left: unknown = null;
	for (let i = 0; i < 10; i++) {
		await p.goto(`http://127.0.0.1:${port}/blog`);
		left = await p.evaluate(async () => ({ workers: (await navigator.serviceWorker.getRegistrations()).length, stores: (await caches.keys()).length }));
		if (JSON.stringify(left) === '{"workers":0,"stores":0}') break;
		await p.goto(`${base}/`).catch(() => {}); await p.waitForTimeout(1500);
	}
	is('old worker and its files are gone', JSON.stringify(left) === '{"workers":0,"stores":0}', left);
} finally { await browser.close(); for (const s of [server, neu]) { s.closeAllConnections(); s.close(); } }
process.exit(bad ? 1 : 0);
