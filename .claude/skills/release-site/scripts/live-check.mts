// Check a deployed (or locally served) build in headless Chromium: page errors, failed requests, expected text, and solves.
// Usage: node .claude/skills/release-site/scripts/live-check.mts <base url with final slash> <folder for screenshots> <model id,...> [text that only the new version shows]
// Run from the repo root. playwright-core comes from apps/web, the browser from the Playwright cache (or AMP_CHROME).
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const [base, out, ids, marker] = process.argv.slice(2);
if (!base?.endsWith('/') || !out || !ids) { console.error('usage: live-check.mts <base url/> <out dir> <id,id> [marker text]'); process.exit(2); }
const { chromium } = createRequire(resolve('apps/web/package.json'))('playwright-core');
mkdirSync(out, { recursive: true });

function shell(): string {
	if (process.env.AMP_CHROME) return process.env.AMP_CHROME;
	const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? `${process.env.HOME}/Library/Caches/ms-playwright`;
	const v = readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().at(-1)!;
	const sub = readdirSync(`${root}/${v}`).find((x) => x.startsWith('chrome'))!;
	return `${root}/${v}/${sub}/${readdirSync(`${root}/${v}/${sub}`).find((x) => /^(chrome-)?headless.shell$/.test(x))}`;
}

let bad = 0;
const fail = (what: string) => { bad++; console.log('FAIL', what); };
const browser = await chromium.launch({ executablePath: shell(), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = async (width: number, height: number) => {
	// no service worker: it could serve the previous version
	const p = await (await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' })).newPage();
	p.on('pageerror', (e: Error) => fail(`page error: ${e.message.slice(0, 200)}`));
	p.on('console', (m: any) => { if (m.type() === 'error') fail(`console: ${m.text().slice(0, 200)}`); });
	p.on('response', (r: any) => { if (r.status() >= 400) fail(`${r.status()} ${r.url()}`); });
	return p;
};
const body = (p: any): Promise<string> => p.locator('body').innerText();

for (const [w, h] of [[1440, 900], [390, 844]]) {
	const p = await page(w, h);
	let fresh = !marker;
	for (let i = 0; i < 12; i++) { // up to about 2 minutes for the host to publish
		await p.goto(base, { waitUntil: 'load' });
		await p.waitForTimeout(1500);
		if (!marker || (await p.content()).includes(marker)) { fresh = true; break; }
		await p.waitForTimeout(8000);
	}
	if (!fresh) fail(`"${marker}" not found: the new version is not live`);
	const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
	if (wide > 0) fail(`landing scrolls ${wide} px sideways at ${w} px`);
	console.log(`landing ${w} px:`, (await body(p)).match(/\d+ \/ \d+/)?.[0] ?? 'no count found');
	await p.screenshot({ path: `${out}/landing-${w}.png` });
	await p.context().close();
}
for (const id of ids.split(',')) {
	const p = await page(1440, 900);
	try {
		await p.goto(`${base}workbench?sim=${id}`, { waitUntil: 'load' });
		await p.waitForFunction(() => /\d+ nodes/.test(document.body.innerText), null, { timeout: 60000 });
		await p.getByRole('button', { name: 'Compute', exact: true }).click();
		// wait for the words "solved in ...", not for the Cancel button to go: that button is always on the page
		await p.waitForFunction(() => /solved [\d.]+ m?s/.test(document.body.innerText), null, { timeout: 120000 });
		const t = await body(p);
		console.log(id, t.match(/solved [\d.]+ m?s/)?.[0], t.match(/\d+\/\d+ within limit/)?.[0] ?? '');
	} catch (e) { fail(`${id}: ${(e as Error).message.split('\n')[0]}`); }
	await p.waitForTimeout(2000);   // slices are drawn after the word "solved"
	await p.screenshot({ path: `${out}/model-${id}.png` });
	await p.context().close();
}
await browser.close();
console.log(bad ? `${bad} problem(s)` : 'ok');
process.exit(bad ? 1 : 0);
