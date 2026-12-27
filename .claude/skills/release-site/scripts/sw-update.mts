// What a returning visitor sees after a deploy: the old build, then the new one at the same address, service worker on.
// Usage, from the repo root: node .claude/skills/release-site/scripts/sw-update.mts <old build> <new build> <free port> "<text only the new version shows>"
// Both are build folders made with BASE_PATH=/applied-multiphysics. One visit with the old page is by design; ok = new on the second visit, with the new icon.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [oldDir, newDir, port, marker] = process.argv.slice(2);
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
	const p = await browser.newPage();
	const icon = readFileSync(resolve(newDir, `.${BASE}favicon.svg`), 'utf8');
	const look = async (what: string) => {
		const r = { text: (await p.content()).includes(marker), icon: (await p.evaluate(async (u: string) => (await fetch(u)).text(), `${url}favicon.svg`)) === icon };
		console.log(`${what}: new text ${r.text}, new icon ${r.icon}`);
		return r;
	};
	await p.goto(url);
	await p.evaluate(async () => { await navigator.serviceWorker.ready; });
	await p.waitForTimeout(2000);
	await p.reload();
	const before = await look('old version');
	if (before.text) throw new Error('the marker is in the old version too');
	now = neu;
	await p.reload();
	await look('first visit after the deploy');
	await p.waitForTimeout(8000);
	await p.reload();
	const r = await look('second visit');
	ok = r.text && r.icon;
} finally { await browser.close(); server.closeAllConnections(); server.close(); }
console.log(ok ? 'ok' : 'FAIL: the second visit still shows the old version');
process.exit(ok ? 0 : 1);
