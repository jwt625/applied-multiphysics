// SPDX-License-Identifier: GPL-3.0-or-later
// Browser icons from the one mark (src/lib/ui/mark.svg): static/favicon.svg, favicon-32.png (no background),
// apple-touch-icon.png (180), icon-192.png and icon-512.png (page background). Squares stay on whole pixels: integer
// scale, centred. To change the mark: replace mark.svg (16 x 16 box, whole numbers), run this, commit the files.
// Usage: node scripts/brand-icons.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const SHELL = `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const svg = readFileSync(new URL('../src/lib/ui/mark.svg', import.meta.url), 'utf8').trim();
const out = (f: string) => new URL(`../static/${f}`, import.meta.url);
writeFileSync(out('favicon.svg'), svg + '\n');
const browser = await chromium.launch({ executablePath: SHELL });
try {
	const page = await browser.newPage();
	await page.setContent(`<style>*{margin:0}svg{display:block;position:absolute}</style>${svg}`);
	/** extent of the drawing in the 16 px box */
	const box = await page.evaluate(() => { const b = document.querySelector('svg')!.getBBox(); return [b.x, b.y, b.width, b.height] as const; });
	if (box.some((v) => !Number.isInteger(v))) throw new Error(`mark.svg: extent ${box} is not on whole pixels`);
	for (const [file, size, span, bg] of [['favicon-32.png', 32, 32, ''], ['apple-touch-icon.png', 180, 150, '#0d0d0d'], ['icon-192.png', 192, 150, '#0d0d0d'], ['icon-512.png', 512, 400, '#0d0d0d']] as const) {
		const k = Math.floor(span / Math.max(box[2], box[3])), at = (i: 0 | 1) => (bg ? Math.floor((size - k * box[(i + 2) as 2 | 3]) / 2) - k * box[i] : 0);
		await page.setViewportSize({ width: size, height: size });
		await page.evaluate(([k, x, y, bg]) => {
			const s = document.querySelector('svg')!;
			document.documentElement.style.background = bg || 'transparent';
			Object.assign(s.style, { width: `${16 * k}px`, height: `${16 * k}px`, left: `${x}px`, top: `${y}px`, overflow: 'visible' });
		}, [k, at(0), at(1), bg] as const);
		await page.screenshot({ path: out(file).pathname, omitBackground: true });
		console.log(file, size, `scale ${k}`);
	}
} finally {
	await browser.close();
}
