// What a returning visitor sees after a deploy: the old build, then the new one at the same address, service worker on.
// Usage, from the repo root: node .claude/skills/release-site/scripts/sw-update.mts <old build> <new build> <free port> "<text only the new version shows>"
// Both are build folders made with BASE_PATH=/applied-multiphysics. ok = the first visit after the deploy shows the new page and it works,
// for somebody who was here once and for somebody who was here twice, and the page opens without a connection. Until 0.3.15 the worker showed the
// stored page first: with such an old build give --old-worker, which judges the second visit only.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const lastly = process.argv.includes('--old-worker');
const [oldDir, newDir, port, marker] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
if (!oldDir || !newDir || !port || !marker) { console.error('usage: sw-update.mts <old build> <new build> <port> "<marker text>"'); process.exit(2); }
const { chromium } = createRequire(resolve('apps/web/package.json'))('playwright-core');
const { createPagesServer } = await import(pathToFileURL(resolve('deploy/serve.mjs')).href);
const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? `${process.env.HOME}/Library/Caches/ms-playwright`;
const shell = () => { const v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!, s = readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome'))!; return `${root}/${v}/${s}/${readdirSync(`${root}/${v}/${s}`).find((x) => /^(chrome-)?headless.shell$/.test(x))}`; };
const BASE = '/applied-multiphysics/', url = `http://127.0.0.1:${port}${BASE}`;
const old = createPagesServer(resolve(oldDir)), neu = createPagesServer(resolve(newDir));
let now = old;
const server = createServer((q, r) => { now.emit('request', q, r); });
await new Promise<void>((r, no) => { server.once('error', no); server.listen(Number(port), '127.0.0.1', r); });
const browser = await chromium.launch({ executablePath: process.env.AMP_CHROME ?? shell() });
let ok = false;
try {
	const icon = readFileSync(resolve(newDir, `.${BASE}favicon.svg`), 'utf8');
	const visitor = async () => {
		const c = await browser.newContext(), p = await c.newPage(), lost: string[] = [];
		p.on('response', (r) => { if (r.url().includes('/_app/') && (r.status() >= 400 || r.headers()['content-type']?.startsWith('text/html'))) lost.push(r.url().split('/').at(-1)!); });
		/** new text and icon, and a page that answers: its settings open */
		const look = async (what: string) => {
			const box = p.getByRole('dialog', { name: 'Settings of the whole app' });
			let works = false;
			for (let i = 0; i < 8 && !works; i++) { await p.locator('header [aria-label="Settings"]').click({ timeout: 3000 }).catch(() => {}); works = await box.waitFor({ timeout: 1000 }).then(() => true, () => false); }
			const r = { text: (await p.content()).includes(marker), icon: (await p.evaluate(async (u: string) => (await fetch(u)).text(), `${url}favicon.svg`)) === icon, works, lost: lost.splice(0).length };
			console.log(`${what}: new text ${r.text}, new icon ${r.icon}, page works ${r.works}, code files missing ${r.lost}`);
			return r;
		};
		await p.goto(url);
		await p.evaluate(async () => { await navigator.serviceWorker.ready; });
		await p.waitForTimeout(2000);
		return { c, p, look };
	};
	const all: boolean[] = [];
	for (const visits of [1, 2]) {
		now = old;
		const { c, p, look } = await visitor(), who = `${visits} ${visits === 1 ? 'visit' : 'visits'} before`;
		if (visits === 2) { await p.reload(); if ((await look(`${who}, old version`)).text) throw new Error('the marker is in the old version too'); }
		now = neu;
		await p.goto(url);
		const first = await look(`${who}, first visit after the deploy`);
		await p.waitForTimeout(6000);
		await p.goto(url);
		const second = await look(`${who}, second visit`);
		all.push(second.text && second.icon && second.works, lastly || (first.text && first.works));
		if (visits === 2) {
			await c.setOffline(true); await p.goto(url).catch(() => {});
			all.push((await look('without a connection')).text); await c.setOffline(false);
		}
		await c.close();
	}
	ok = all.every(Boolean);
} finally { await browser.close(); server.closeAllConnections(); server.close(); }
console.log(ok ? 'ok' : 'FAIL: see the lines above');
process.exit(ok ? 0 : 1);
