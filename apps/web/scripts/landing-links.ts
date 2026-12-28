// SPDX-License-Identifier: GPL-3.0-or-later
// Does a picture of the examples page come out of its link? For each picture: open the link in the workbench, press Compute
// once, and compare study, plot, step, colour range, movement and the drawing itself with the picture on the page (DevLog-095).
// The drawing is taken at the size of the picture and at the same instant: the start of the period against the still, and a
// sixth of the period later (the second point of a sequence) against that picture of the loop. Works on any build, also on
// the live site. Needs ffmpeg for the loops.
// Usage: nice -n 10 node --max-old-space-size=1536 scripts/landing-links.ts [--only id1,id2] [--part 1/4] [--base url | --build dir] [--port 47874] [--out dir]
//   --part 1/4   the first of four about equal parts, each about a minute
//   --out dir    writes <id>-<key>.png there: the picture of the page, and beside it the whole workbench after Compute at the
//                same instant; for a loop a second row, a sixth of the period later
// Exit 1 when a picture differs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { parseYaml, resultsOf } from '@amp/spec';
import { BANNER_MODELS } from '../src/lib/landing/banner-models.ts';
import { HERO_MODELS } from '../src/lib/landing/hero-models.ts';
import { ARGS, CSS, FRONT, HERO, SHELL, barOf, compute, differ, later, laterFrame, linkOf, openLink, seen, still, uri } from './landing-view.ts';

const app = new URL('..', import.meta.url).pathname;
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const only = (arg('--only') ?? '').split(',').filter(Boolean), [k, n] = (arg('--part') ?? '1/1').split('/').map(Number) as [number, number], port = Number(arg('--port') ?? 47874), out = arg('--out');
/** largest mean difference of a colour channel over the drawn pixels, of 255. The compression of the pictures alone gives up to 3.2; 10 degrees of a travelling wave or of a swing change more than 11 */
const LIMIT = 5;
/** the same for a picture of a loop, which is compressed more: up to 5.4 at the same instant, more than 7.2 at 5 degrees off (a wave in one long body changes less) */
const LOOP = 6.5;
type Scale = { min: number; max: number; unit: string };
const M = (JSON.parse(readFileSync(join(app, 'src/lib/landing/banner.json'), 'utf8')) as { models: Record<string, { media: Record<string, { poster: string; video?: string; seconds?: number; scale?: Scale; range?: Scale }> }> }).models;

const all = [...BANNER_MODELS, ...HERO_MODELS].flatMap((m) => m.media.map((x) => ({ m, x, size: BANNER_MODELS.includes(m) ? FRONT : HERO })));
const jobs = all.filter((_, i) => i % n === k - 1).filter((j) => !only.length || only.includes(j.m.id));
/** one picture of a loop */
function frame(file: string, seconds: number, at: (n: number) => number): Buffer {
	const rate = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', file]).toString().trim().split('/').map(Number) as [number, number];
	return execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `select=eq(n\\,${at(Math.round((seconds * rate[0]) / rate[1]))}),scale=in_color_matrix=bt709:in_range=tv`, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], { maxBuffer: 1 << 26 });
}
if (out) mkdirSync(out, { recursive: true });

const server = arg('--base') ? null : spawn(process.execPath, [join(app, 'scripts/serve.ts'), arg('--build') ?? join(app, 'build'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
if (server) await new Promise((r) => server.stdout!.once('data', r));
const base = arg('--base') ?? `http://127.0.0.1:${port}`, browser = await chromium.launch({ executablePath: SHELL, args: ARGS }), tool = await browser.newPage();

let bad = 0;
try {
	for (const { m, x, size } of jobs) {
		const t0 = Date.now(), no: string[] = [], errors: string[] = [], made = M[m.id]?.media[x.key], name = `${m.id}-${x.key}`;
		const spec = parseYaml(readFileSync(join(app, '../../sims', `${m.id}.yaml`), 'utf8')).data as { studies: Array<{ id: string }> }, plot = resultsOf(spec).plots.find((p) => p.id === x.plot)!;
		let d = resultsOf(spec).datasets.find((q) => q.id === plot.data) as { type: string; data: string } | undefined;
		while (d && d.type !== 'solution') d = resultsOf(spec).datasets.find((q) => q.id === d!.data) as typeof d;
		const p = await openLink(browser, base, linkOf(m, x), { css: [1440, 900], dpr: size.dpr }, { error: (e) => errors.push(e) });
		try {
			if (!made) throw new Error('no picture');
			await compute(p, x);
			const s = await seen(p);
			if (spec.studies.length > 1 && !s.study.startsWith(`${d!.data}:`) && s.study !== d!.data) no.push(`study ${s.study}, wanted ${d!.data}`);
			if (s.plot !== (plot.label ?? plot.id)) no.push(`plot ${s.plot}, wanted ${plot.label ?? plot.id}`);
			const b = await barOf(p), w = made.scale ?? made.range, near = (a: number, b: number) => Math.abs(a - b) <= 2e-3 * Math.max(Math.abs(a), Math.abs(b), 1e-300);
			const same = (a: Scale, b: Scale) => a.unit === b.unit && near(a.min, b.min) && near(a.max, b.max);
			if (!w) no.push('no colour range is written down for the picture');
			else if (!same(w, b)) no.push(`colours ${b.min} to ${b.max} ${b.unit}, in the picture ${w.min} to ${w.max} ${w.unit}`);
			if (x.anim) { const a = await p.screenshot(); await p.waitForTimeout(700); if (a.equals(await p.screenshot())) no.push('does not move by itself'); }
			else if (s.anim) no.push('moves, the picture does not');
			if (!!x.anim !== !!made.video) no.push('the page has a loop for one and a still for the other');
			const dir = join(app, 'static/previews/banner'), onPage = [uri(readFileSync(join(dir, made.poster)), 'webp')];
			if (x.anim && made.video) onPage.push(uri(frame(join(dir, made.video), made.seconds!, (n) => laterFrame(x, n)), 'png'));
			const at = [still, later].slice(0, onPage.length), whole: Buffer[] = [];
			if (out) for (const f of at) whole.push(await f(p, x));
			await p.addStyleTag({ content: CSS });
			await p.setViewportSize({ width: size.css[0], height: size.css[1] });
			await p.waitForTimeout(400);
			const e: number[] = [];
			for (const [i, f] of at.entries()) {
				e.push(await differ(tool, onPage[i]!, uri(await f(p, x), 'png')));
				// one range for the whole loop
				const c = await barOf(p);
				if (!same(b, c)) no.push(`the colour range changes while it moves: ${b.min} to ${b.max}, then ${c.min} to ${c.max}`);
			}
			e.forEach((d, i) => { const most = i ? LOOP : LIMIT; if (d > most) no.push(`the drawing ${i ? 'later in the loop ' : ''}differs by ${d.toFixed(2)} of 255, limit ${most}`); });
			if (out) {
				await tool.setViewportSize({ width: 1500, height: 24 + 496 * whole.length });
				await tool.setContent(`<body style="margin:0;background:#222;color:#ddd;font:13px sans-serif"><div style="padding:4px 8px;height:16px">${m.id}: ${x.label}</div>${whole.map((w, i) => `<div style="display:flex;gap:8px;padding:0 8px;align-items:center;height:490px"><img style="width:650px" src="${onPage[i]}"><img style="width:776px" src="${uri(w, 'png')}"></div>`).join('')}`);
				await tool.waitForFunction(() => [...document.images].every((i) => i.complete));
				writeFileSync(join(out, `${name}.png`), await tool.screenshot());
			}
			console.log(`${no.length ? 'DIFFERS' : 'same'} ${name}: ${s.study || d!.data}, ${s.plot}, ${s.step}, ${b.min} to ${b.max} ${b.unit}, ${s.anim || 'still'}, drawing ${e.map((d) => d.toFixed(2)).join(' and ')}, ${Math.round((Date.now() - t0) / 1000)} s`);
		} catch (e) { no.push((e as Error).message.slice(0, 300)); console.log(`FAILED ${name}`); if (out) await p.screenshot({ path: join(out, `${name}-failed.png`) }).catch(() => {}); }
		for (const t of [...no, ...new Set(errors.map((q) => `page error: ${q}`))]) console.log(`  ${t}`);
		if (no.length || errors.length) bad++;
		await p.close();
	}
} finally { await browser.close(); server?.kill(); }
console.log(`${jobs.length - bad} of ${jobs.length} pictures come out of their link`);
process.exitCode = bad ? 1 : 0;
