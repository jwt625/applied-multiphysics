// SPDX-License-Identifier: GPL-3.0-or-later
// Pictures and loops of the banner on the examples page (DevLog-090), drawn by the workbench view from our own solved
// models. What is drawn stands in src/lib/landing/banner-models.ts: model, field, camera, movement.
// Needs a root build with hooks in build/ (`VITE_AMP_HOOKS=1 pnpm exec vite build`, no BASE_PATH) and ffmpeg (libx264).
// Output: static/previews/banner/<id>-<key>.webp and .mp4 (H.264, yuv420p, faststart), mesh-<id>.bin (lines) and .svg (still),
// and src/lib/landing/banner.json with the numbers of the same runs (unknowns, cells, solve time, result values).
// A loop is one whole period: frame i stands at the phase 2 pi i / n, so the last frame leads into the first.
//   period: a real mode times cos(phi). A signed field: the drawn value. A movement: the shape, with the amplitude of the
//     movement at that instant as its colour, zero when the body passes its rest shape
//   drive: a steady model whose equations are linear and whose sources go with V^2 (constant properties, no radiation): the
//     solution at V = V0 sqrt(k) is T0 + k (T - T0), k u, sqrt(k) J. The script solves the model at half the power and
//     stops when that is not so (1e-6); then each frame is the exact solution at k = (1 + cos phi) / 2.
//   phase: one period of a complex field, by the phase slider of the view; points: solved points of a sweep; turn: a steady
//     field, the camera swings and comes back.
//   mesh: the outer surface of the mesh a model was solved on, as lines (src/lib/landing/mesh-lines.ts).
// Usage: nice -n 10 node --max-old-space-size=1536 scripts/banner-media.ts [--only id1,id2] [--part values,mode,...,mesh] [--port 47873] [--build dir]
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, stat, unlink, writeFile, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Page } from 'playwright-core';
import { BACK_MESHES, BANNER_MODELS, type BackMesh, type BannerModel, type BannerValue, type Shot } from '../src/lib/landing/banner-models.ts';
import { HERO_MODELS } from '../src/lib/landing/hero-models.ts';
import { decode, encode as encodeLines, outer } from '../src/lib/landing/mesh-lines.ts';
import { svg } from './mesh-svg.ts';
import { simHash } from './preview-inputs.ts';

const app = new URL('..', import.meta.url).pathname, repo = join(app, '../..');
const out = join(app, 'static/previews/banner'), manifestFile = join(app, 'src/lib/landing/banner.json');
const SHELL = `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const list = (k: string) => (arg(k) ?? '').split(',').filter(Boolean);
const only = list('--only'), parts = list('--part'), port = Number(arg('--port') ?? 47873);
const want = (part: string) => !parts.length || parts.includes(part);
const ts = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15), log: string[] = [];
const say = (s: string) => { log.push(`${new Date().toLocaleTimeString('en-GB')} ${s}`); console.log(s); };

/** size of a front picture, px of the file; frames of a loop and their rate; quality of the encoder */
const FRONT = { css: [800, 600], dpr: 1.4, n: 72, fps: 24, crf: 21 } as const;
/** a picture of a section; `turn` and `points` have their own number of frames */
const HERO = { css: [780, 520], dpr: 1.2, n: 72, fps: 24, crf: 27 } as const, TURN = { ...HERO, n: 192, fps: 24 } as const, POINTS = { ...HERO, n: 24, fps: 4 } as const;
type Size = typeof FRONT | typeof HERO | typeof TURN | typeof POINTS;

const BG = '#0d0d0d';
// the drawing alone
// (the view paints a clear colour a little darker than it is given: with #0f0f0f the file has the grey of the page)
const CSS = `:root { --bg: #0f0f0f; }
.gfx { position: fixed !important; inset: 0 !important; z-index: 2147483000 !important; }
.gfx .stage { inset: 0 !important; background: ${BG} !important; }
/* without height, because the view frames a model below its toolbar */
.gfx > :not(.stage) { visibility: hidden !important; height: 0 !important; min-height: 0 !important; padding: 0 !important; border: 0 !important; overflow: hidden !important; }
.gfx .stage svg, .gfx .stage .triad { display: none !important; }`;

// ---- in the page
type FieldData = { name: string; space?: string; physics?: string; step?: number; components: number; data: Float64Array; elementNodal?: unknown };
type Mesh = { dim: number; nodes: Float64Array; cells: { type: string; conn: Int32Array; domain: Int32Array }; facets: { type: string; conn: Int32Array; boundary: Int32Array }; entities: { domains: Array<{ id: string }> } };
type Sess = { status: string; error: string; reasons: string[]; study: string | null; readonly runStudy: string | null; lastOutcomeMs: number; mesh: Mesh; quality: Float64Array; meshSpec: string; meshInfo: { cells: number; ms: unknown; source: string };
	solution: { fields: FieldData[]; scalars: Record<string, { value: number; unit: string }>; steps?: { kind: string; values: number[] }; stats: { dof: number } }; post: { call(m: unknown): Promise<unknown> }; model: { apply(p: unknown[], why: string): Promise<unknown> }; requestCompute(): void; setMesh(...a: unknown[]): void };
type Win = { __ampWorkbench: { session: Sess; showPlot(id: string): { ok: boolean; message?: string }; setMode(m: string): void }; keep: { mesh: Mesh; quality: Float64Array; sol: Sess['solution'] } };

type Results = { __ampWorkbench: { session: { model: { data: { results: { plots: unknown[] } } } } } };

const browser = await chromium.launch({ executablePath: SHELL, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const server = spawn(process.execPath, [join(app, 'scripts/serve.ts'), arg('--build') ?? join(app, 'build'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => server.stdout.once('data', r));

// WebP is written by the browser: not every ffmpeg has it
const encoder = await browser.newPage();
async function webp(png: Buffer, file: string, q: number) {
	const b = await encoder.evaluate(async ([d, q]) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.drawImage(i, 0, 0); return c.toDataURL('image/webp', q).split(',')[1]!; }, [png.toString('base64'), q] as const);
	await writeFile(file, Buffer.from(b, 'base64'));
}

async function open(id: string, size: Size, hash = ''): Promise<Page> {
	const p = await browser.newPage({ viewport: { width: size.css[0], height: size.css[1] }, deviceScaleFactor: size.dpr, serviceWorkers: 'block' });
	p.on('pageerror', (e) => say(`page error: ${e.message.slice(0, 200)}`));
	await p.addInitScript((css) => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }), CSS);
	await p.goto(`http://127.0.0.1:${port}/workbench?sim=${id}${hash}`);
	await p.waitForFunction(() => !!(window as unknown as Win).__ampWorkbench?.session?.meshInfo, null, { timeout: 60000 });
	return p;
}
async function solve(p: Page, study: string) {
	await p.evaluate((x) => { const s = (window as unknown as Win).__ampWorkbench.session; if (s.runStudy !== x) s.study = x; s.requestCompute(); }, study);
	await p.waitForTimeout(300);
	await p.waitForFunction(() => ['solved', 'unavailable', 'error'].includes((window as unknown as Win).__ampWorkbench.session.status), null, { timeout: 300000, polling: 200 });
	const r = await p.evaluate(() => { const s = (window as unknown as Win).__ampWorkbench.session, S = s.solution; return S ? { status: s.status, ms: s.lastOutcomeMs, cells: s.meshInfo.cells, dof: S.stats.dof, steps: S.steps ? Array.from(S.steps.values) : [], scalars: Object.fromEntries(Object.entries(S.scalars).map(([k, v]) => [k, v.value])) } : { status: s.status, why: s.error || s.reasons.join('; ') }; });
	if (!('dof' in r)) throw new Error(`${study}: ${r.status} ${r.why}`);
	await p.waitForTimeout(600);
	return r as { ms: number; cells: number; dof: number; steps: number[]; scalars: Record<string, number> };
}
const apply = async (p: Page, patch: unknown[]) => { await p.evaluate((x) => (window as unknown as Win).__ampWorkbench.session.model.apply(x, 'capture, not saved') as Promise<never>, patch); const bad = await p.evaluate(() => document.querySelector('.gfx .unav')?.textContent ?? ''); if (/invalid/.test(bad)) throw new Error(bad.slice(0, 300)); };
const click = (p: Page, name: string) => p.evaluate((n) => { const e = [...document.querySelectorAll<HTMLButtonElement>('.gfx button')].find((x) => x.ariaLabel === n); e?.click(); return !!e; }, name);
const frames2 = (p: Page) => p.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r())))));
const nearest = (steps: number[], ghz: number) => steps.reduce((b, x, i) => (Math.abs(x - ghz * 1e9) < Math.abs(steps[b]! - ghz * 1e9) ? i : b), 0);

/** the parts of a body: its cells and the facets around them; every node stays, so that nodal fields still fit */
const bodyOf = (p: Page, body: string | readonly string[] | null) => p.evaluate((name) => {
	const w = window as unknown as Win, s = w.__ampWorkbench.session, m = s.mesh;
	let mesh = m, quality = s.quality, sol = s.solution;
	if (name) {
		const want = typeof name === 'string' ? [name] : name, d = new Set(want.map((w) => m.entities.domains.findIndex((x) => x.id.replace(/^dom:/, '') === w))), nc = m.cells.domain.length, npc = m.cells.conn.length / nc, npf = m.facets.conn.length / m.facets.boundary.length;
		if (d.has(-1)) throw new Error(`no body ${name}`);
		const on = Array.from({ length: nc }, (_, e) => e).filter((e) => d.has(m.cells.domain[e]!)), pick = <T extends Int32Array | Float64Array>(a: T, k: number, L: number[]): T => (a.constructor as unknown as { from(x: number[]): T }).from(L.flatMap((e) => Array.from(a.subarray(k * e, k * e + k))));
		const edge = new Set(on.flatMap((e) => [[0, 1], [1, 2], [2, 0]].map(([i, j]) => [m.cells.conn[npc * e + i!]!, m.cells.conn[npc * e + j!]!].sort((a, b) => a - b).join())));
		const fs = Array.from(m.facets.boundary, (_, f) => f).filter((f) => edge.has([m.facets.conn[npf * f]!, m.facets.conn[npf * f + 1]!].sort((a, b) => a - b).join()));
		mesh = { ...m, cells: { ...m.cells, conn: pick(m.cells.conn, npc, on), domain: pick(m.cells.domain, 1, on) }, facets: { ...m.facets, conn: pick(m.facets.conn, npf, fs), boundary: pick(m.facets.boundary, 1, fs) } };
		quality = pick(quality, 1, on);
		// values per element: those of the cells that stay
		if (sol) sol = { ...sol, fields: sol.fields.map((f) => { const g = f as typeof f & { elementNodal?: Float64Array; cellGroup?: Int32Array }, one = (a: Float64Array) => pick(a, a.length / nc, on); return { ...g, ...(f.space === 'DG0' ? { data: one(f.data) } : {}), ...(g.elementNodal ? { elementNodal: one(g.elementNodal) } : {}), ...(g.cellGroup ? { cellGroup: pick(g.cellGroup, 1, on) } : {}) }; }) };
	}
	const used = new Set(mesh.cells.conn);
	// the view fits its camera to all nodes: those of the bodies left out go to a node of the body
	if (name) { const at = mesh.cells.conn[0]!, nodes = Float64Array.from(m.nodes); for (let n = 0; n < nodes.length / m.dim; n++) if (!used.has(n)) for (let k = 0; k < m.dim; k++) nodes[m.dim * n + k] = m.nodes[m.dim * at + k]!; mesh = { ...mesh, nodes }; }
	w.keep = { mesh, quality, sol };
	const lo = Array(m.dim).fill(Infinity) as number[], hi = Array(m.dim).fill(-Infinity) as number[];
	for (const n of used) for (let k = 0; k < m.dim; k++) { const x = m.nodes[m.dim * n + k]!; lo[k] = Math.min(lo[k]!, x); hi[k] = Math.max(hi[k]!, x); }
	return { lo, hi };
}, body);
/** gives the view the mesh of `keep` */
const setMesh = (p: Page) => p.evaluate(async () => {
	const { mesh, quality, sol } = (window as unknown as Win).keep, s = (window as unknown as Win).__ampWorkbench.session;
	s.setMesh(mesh, quality, s.meshInfo.ms, s.meshInfo.source, performance.now(), s.meshSpec);
	// in the same moment: values per element fit the cells of their mesh only
	s.solution = sol;
	// the worker answers in order: when this one is back, the surface of the new mesh is there
	await new Promise((r) => setTimeout(r, 30));
	await s.post.call({ type: 'exterior', on: null }).catch(() => null);
});
const peak = (p: Page, step: number) => p.evaluate((st) => { const S = (window as unknown as Win).__ampWorkbench.session, u = S.solution.fields.find((f) => f.name === 'u' && (f.step ?? 0) === st)!; let m = 0; for (let i = 0; i < u.data.length; i += u.components) { let q = 0; for (let k = 0; k < u.components; k++) q += u.data[i + k]! ** 2; if (q > m) m = q; } const N = S.mesh.nodes, d = S.mesh.dim; let r = 0; for (let k = 0; k < d; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < N.length; i += d) { lo = Math.min(lo, N[i]!); hi = Math.max(hi, N[i]!); } r += (hi - lo) ** 2; } return { u: Math.sqrt(m), diag: Math.sqrt(r) }; }, step);
/** the solution at the power k (see the head of this file) */
const power = (p: Page, k: number, T0: number) => p.evaluate(([k, T0]) => {
	const { sol } = (window as unknown as Win).keep, q = Math.sqrt(k);
	(window as unknown as Win).__ampWorkbench.session.solution = { ...sol, fields: sol.fields.map((f) => { const { elementNodal: _e, ...g } = f; return { ...g, data: f.name === 'T' ? f.data.map((x) => T0 + k * (x - T0)) : f.data.map((x) => (f.name === 'V' || f.name === 'E' || f.name === 'J' ? q : k) * x) }; }) };
}, [k, T0] as const);
/** a real mode at the instant cos(phi) = c: every field goes with it, and the view evaluates its expressions anew, because each
 *  instant counts as a run of its own. Given as a frequency solution: the view draws a mode with
 *  its largest value at 1, in each frame anew. The potential has no values inside a metal: in the mode drawn here (shorted
 *  strips) the metal is at zero */
const instant = (p: Page, c: number, step: number) => p.evaluate(([c, step]) => {
	const { sol } = (window as unknown as Win).keep as unknown as { sol: Sess['solution'] & { run: { startedAt: number } } };
	(window as unknown as Win).__ampWorkbench.session.solution = { ...sol, run: { ...sol.run, startedAt: performance.now() }, steps: { ...sol.steps!, kind: 'freq' }, fields: sol.fields.map((f) => { const { elementNodal: _e, ...g } = f; return (f.step ?? 0) === step ? { ...g, data: f.data.map((x) => (f.name === 'V' && !Number.isFinite(x) ? 0 : c * x)) } : f; }) } as Sess['solution'];
}, [c, step] as const);
/** largest value of the drawn field: |u|, or the size of a scalar on the drawn part */
const size0 = (p: Page, name: string, step: number) => p.evaluate(([name, step]) => { const f = (window as unknown as Win).__ampWorkbench.session.solution.fields.find((x) => `${x.physics}.${x.name}` === name && (x.step ?? 0) === step)!; let m = 0; for (let i = 0; i < f.data.length; i += f.components) { const v = Math.hypot(...Array.from({ length: f.components }, (_, k) => f.data[i + k]!)); if (v > m) m = v; } return m; }, [name, step] as const);
const phase = (p: Page, deg: number) => p.evaluate((d) => { const r = document.querySelector<HTMLInputElement>('.gfx .anim input[type=range]')!; r.value = String(d); r.dispatchEvent(new Event('input', { bubbles: true })); }, deg);
/** a picture that has stopped changing, and that is not the last one when `other` is given */
async function shoot(p: Page, other: Buffer | null): Promise<Buffer> {
	let a = await p.screenshot();
	for (let i = 0; i < 60; i++) { await frames2(p); const b = await p.screenshot(); if (a.equals(b) && (!other || !b.equals(other))) return b; a = b; }
	return a;
}

/** the linear law of `drive`, checked against a second solve at half the power */
async function linear(m: BannerModel, study: string): Promise<number> {
	const p = await open(m.id, FRONT), a = await solve(p, study), T0 = a.scalars['ht.T_min']!;
	const v = await p.evaluate(() => (window as unknown as { __ampWorkbench: { session: { model: { data: { params: Record<string, { value: number }> } } } } }).__ampWorkbench.session.model.data.params.VLT?.value);
	if (!v) throw new Error(`${m.id}: no voltage parameter`);
	await apply(p, [{ op: 'replace', path: '/params/VLT/value', value: v * Math.SQRT1_2 }]);
	const b = await solve(p, study), err = [(b.scalars['ht.T_max']! - T0) / (a.scalars['ht.T_max']! - T0) - 0.5, b.scalars['solid.u_max']! / a.scalars['solid.u_max']! - 0.5, b.scalars['ec.P']! / a.scalars['ec.P']! - 0.5].map(Math.abs);
	await p.close();
	say(`${m.id}: temperature rise, movement and power at half the power differ from half by ${err.map((x) => x.toExponential(1)).join(', ')}`);
	if (Math.max(...err) > 1e-6) throw new Error('not linear in the power: solve each frame instead');
	return T0;
}

/** swing of the camera around a steady field, to both sides */
const SWING = (22 * Math.PI) / 180;
interface Made { /** what each part of the loop shows, all of one length */ marks?: string[]; poster: string; video?: string; seconds?: number; scale?: { label: string; unit: string; min: number; max: number; stops: string } }
async function capture(m: BannerModel, S: Shot, name: string, base: Size): Promise<Made> {
	const t0 = Date.now(), size: Size = base === FRONT ? FRONT : S.motion === 'turn' ? TURN : S.motion === 'points' ? POINTS : HERO, R = S.revolve, n = S.motion ? size.n : 1;
	let p = await open(m.id, size), plotAt = '';
	if (R) {
		// the camera of a revolved view comes with the link
		const { lo, hi } = await bodyOf(p, R.body ?? null), mid = (lo[1]! + hi[1]!) / 2, r = Math.hypot(hi[0]!, hi[0]!, hi[1]! - mid), d = Math.hypot(...S.camera.from), dist = (1.08 * r) / Math.sin((17.5 * Math.PI) / 180) / S.camera.zoom;
		await p.close();
		p = await open(m.id, size, `#v=${encodeURIComponent(`m:results~f:${R.mode ? 'part' : R.field}~s:${R.step}${R.part ? `~p:${R.part}` : ''}${R.comp === undefined || R.mode ? '' : `~c:${R.comp}`}~cam:${[...S.camera.from.map((x, k) => (x / d) * dist + (k === 2 ? mid : 0)), 0, 0, mid].map((x) => x.toPrecision(6)).join('_')}`)}`);
	}
	if (S.quick) { await p.close(); p = await open(m.id, size, `#v=${encodeURIComponent(`m:results~${S.quick}${S.pose ? `~cam:${S.pose.map((x) => x.toPrecision(6)).join('_')}` : ''}`)}`); }
	const run = await solve(p, S.study), step = R ? R.step : S.near ? nearest(run.steps, S.near) : 0;
	let { u, diag } = S.bend ? await peak(p, R ? R.step : step) : { u: 1, diag: 1 };
	const camera = { from: S.camera.from, zoom: S.camera.zoom, ...(S.camera.at ? { at: S.camera.at } : {}) };
	const at = (az: number): Shot['camera'] => { const [x, y, z] = S.camera.from, c = Math.cos(az), q = Math.sin(az); return { ...S.camera, from: [c * x - q * y, q * x + c * y, z] }; };
	const box = await bodyOf(p, R?.body ?? null);
	if (R?.body) diag = Math.hypot(...box.hi.map((x, k) => x - box.lo[k]!));
	const factor = !S.bend ? 0 : 'factor' in S.bend ? S.bend.factor : (S.bend.part * diag) / u;
	const flat = await p.evaluate(() => (window as unknown as Win).__ampWorkbench.session.mesh.dim === 2);
	const T0 = S.motion === 'drive' ? run.scalars['ht.T_min']! : 0;
	if (R) {
		// a real mode as the complex field that it is: the view then draws its period, with one symmetric scale
		if (R.mode) await p.evaluate(([name, st, k]) => { const w = window as unknown as Win, S = w.keep.sol, f = S.fields.find((x) => x.name === name && (x.step ?? 0) === st)!, one = f.data.filter((_, i) => i % f.components === k); w.keep.sol = { ...S, steps: { ...S.steps!, kind: 'freq', values: [S.steps!.values[st]!] }, fields: [{ ...f, step: 0, components: 1, name: 'part_re', data: one }, { ...f, step: 0, components: 1, name: 'part_im', data: one.map(() => 0) }] }; }, [R.field, R.step, R.comp ?? 0] as const);
		await setMesh(p);
		await frames2(p);
		// the study shows its own plot: from there to the field given above
		if (S.motion === 'phase') for (const [name, value] of [['Plot', ''], ['Field', R.mode ? 'part' : R.field]] as const) { await p.evaluate(([n, v]) => { const e = [...document.querySelectorAll<HTMLSelectElement>('.gfx select')].find((x) => x.ariaLabel === n)!; e.value = v || [...e.options].find((o) => o.textContent === 'Quick view')!.value; e.dispatchEvent(new Event('change', { bubbles: true })); }, [name, value] as const); await p.waitForTimeout(500); }
		if (!(await click(p, 'Revolve'))) { await click(p, 'Copies and full body'); await frames2(p); if (!(await click(p, 'Revolve'))) throw new Error('no button to revolve'); }
		await p.keyboard.press('Escape');
		// the shape follows the mode at the phase of the view, as its colour does
		if (S.bend) { await frames2(p); const k = await p.evaluate(() => (window as unknown as Results).__ampWorkbench.session.model.data.results.plots.length) - 1; await apply(p, [{ op: 'add', path: `/results/plots/${k}/items/-`, value: { id: 'banner_bend', type: 'deformation', expr: R.field, scale: factor } }]); await frames2(p); }
	} else if (!S.quick) {
		const span: { range?: { rule: string; min: string; max: string } } = S.motion === 'drive' && S.unit === 'K' ? { range: { rule: 'manual', min: `${T0} K`, max: `${run.scalars['ht.T_max']} K` } } : {};
		if (S.span) span.range = { rule: 'manual', min: `${S.span[0]} ${S.unit}`, max: `${S.span[1]} ${S.unit}` };
		// one colour range over the period: symmetric for a signed field, 0 to the largest amplitude for the size of a movement
		if (S.motion === 'period') { const signed = !/sqrt/.test(S.expr!), top = await size0(p, /[a-z]+\.[A-Za-z]+/.exec(S.expr!.replace('sqrt', ''))![0], step); span.range = { rule: 'manual', min: `${signed ? -top : 0} ${S.unit}`, max: `${top} ${S.unit}` }; }
		plotAt = `/results/plots/${await p.evaluate(() => (window as unknown as Results).__ampWorkbench.session.model.data.results.plots.length)}`;
		await apply(p, [{ op: 'add', path: '/results/plots/-', value: { id: 'banner_plot', type: flat ? 'plot2d' : 'plot3d', data: S.data, ...(S.near ? { steps: { values: [run.steps[step]! / 1e9], unit: 'GHz' } } : {}), view: { camera: flat ? { zoom: S.camera.zoom, ...(S.camera.at ? { at: S.camera.at } : {}) } : S.motion === 'turn' ? at(SWING) : camera, axes: false, ...(S.where ? { elements: { where: S.where } } : {}), ...(S.show ? { base: 'none', show: S.show } : {}) },
			items: [{ id: 'banner_field', type: 'surface', expr: S.expr, unit: S.unit, ...span, ...(S.map ? { colormap: S.map } : {}) }, ...(S.bend ? [{ id: 'banner_bend', type: 'deformation', expr: 'solid.u', scale: factor }] : [])] } }]);
		if (S.motion === 'period') await instant(p, 1, step);
		const ok = await p.evaluate(() => (window as unknown as Win).__ampWorkbench.showPlot('banner_plot'));
		if (!ok.ok) throw new Error(ok.message);
		await p.evaluate(() => (window as unknown as Win).__ampWorkbench.setMode('results'));
	}
	await p.waitForTimeout(1500);
	if ((S.motion === 'phase' || (R && S.motion)) && !(await click(p, 'Animate'))) throw new Error('no button to animate');
	await p.waitForTimeout(300);
	const shots: Buffer[] = [];
	// cos(phi) is even: the second half of the period shows the frames of the first one backwards
	const marks: string[] = [];
	for (let i = 0; i <= (S.motion === 'phase' ? n - 1 : S.motion === 'points' ? -1 : n / 2); i++) {
		const phi = (2 * Math.PI * i) / n, c = Math.cos(phi);
		if (S.motion === 'turn' && i) await apply(p, [{ op: 'replace', path: `${plotAt}/view/camera`, value: at(SWING * c) }]);
		if (S.motion === 'phase') await phase(p, (Math.round((360 * i) / n) + (S.start ?? 0)) % 360);
		else if (R && S.motion) await phase(p, Math.round((360 * i) / n));
		else if (S.motion === 'period') await instant(p, c, step);
		if (S.motion === 'drive') await power(p, (1 + c) / 2, T0);
		shots.push(await shoot(p, !R && S.motion && S.motion !== 'phase' && i ? shots.at(-1)! : null));
		if (n === 1) break;
	}
	if (S.motion === 'period' || S.motion === 'phase') await alive(name, S.motion === 'period' || !!R?.mode, shots[0]!, shots[n / 4]!);
	if (S.points) {
		// each point is solved, as the sweep of the model does; the way back shows the same pictures
		const P = S.points, one: Buffer[] = [];
		for (const x of P.values) {
			await apply(p, [{ op: 'replace', path: `/params/${P.param}/value`, value: x }]);
			await solve(p, S.study);
			await p.evaluate(() => (window as unknown as Win).__ampWorkbench.showPlot('banner_plot'));
			await p.waitForTimeout(800);
			one.push(await shoot(p, one.at(-1) ?? null));
		}
		const order = [...P.values.keys(), ...[...P.values.keys()].slice(1, -1).reverse()], hold = n / order.length;
		if (!Number.isInteger(hold)) throw new Error(`${order.length} pictures do not fit ${n} frames`);
		for (const k of order) { marks.push(`${P.label} ${P.values[k]} ${P.unit}`); for (let h = 0; h < hold; h++) shots.push(one[k]!); }
	}
	let scale: Made['scale'];
	if (S.scale) {
		const cb = await p.evaluate(() => { const t = document.querySelector<HTMLElement>('.gfx .cb')?.dataset.tip ?? '', b = document.querySelector<HTMLElement>('.gfx .cb .bar.h'); return { t, stops: b?.style.background ?? '' }; });
		const r = /range (\S+) to (\S+)(?: ([^\s,;]+))?/.exec(cb.t);
		if (!r) throw new Error('no colour scale');
		const mode = S.motion === 'period' || R?.mode || S.relative, zero = (x: number) => (Math.abs(x) < 1e-9 * Math.abs(Number(r[2])) ? 0 : x);
		scale = { label: S.scale, unit: mode ? '' : S.scaleUnit ?? (S.unit ?? r[3] ?? '').replace('^2', '²'), min: mode ? (S.relative ? 0 : -1) : zero(Number(r[1])) * (S.scaleBy ?? 1), max: mode ? 1 : Number(r[2]) * (S.scaleBy ?? 1), stops: cb.stops.replace(/^linear-gradient\(to right,\s*|\)$/g, '') };
	}
	await p.close();
	return { ...(await encode(name, shots, size, t0, scale, `step ${step}, shape factor ${factor.toPrecision(3)}`, S.crf)), ...(marks.length ? { marks } : {}) };
}

/** colours of a picture without their light: share of red and green in each drawn pixel, the background and thin lines left out */
const colours = (png: Buffer) => encoder.evaluate(async ([d, bg]) => {
	const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode();
	const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!; g.drawImage(i, 0, 0);
	const a = g.getImageData(0, 0, c.width, c.height).data, R: number[] = [], G: number[] = [];
	for (let k = 0; k < a.length; k += 4 * 7) { const s = a[k]! + a[k + 1]! + a[k + 2]!; if (Math.abs(a[k]! - bg) + Math.abs(a[k + 1]! - bg) + Math.abs(a[k + 2]! - bg) > 24) { R.push(a[k]! / s); G.push(a[k + 1]! / s); } }
	R.sort((x, y) => x - y); G.sort((x, y) => x - y);
	const at = (x: number[], q: number) => x[Math.floor(q * (x.length - 1))] ?? 0;
	return { n: R.length, spread: Math.max(at(R, 0.95) - at(R, 0.05), at(G, 0.95) - at(G, 0.05)), low: [at(R, 0.05), at(G, 0.05)], mid: [at(R, 0.5), at(G, 0.5)], high: [at(R, 0.95), at(G, 0.95)] };
}, [png.toString('base64'), 13] as const);
/** the colour of a period goes with the field: a quarter of a period after the largest value a real mode is zero everywhere, so
 *  the body has one colour; the colours of a wave have at least moved */
async function alive(name: string, mode: boolean, a: Buffer, b: Buffer): Promise<void> {
	const A = await colours(a), B = await colours(b), moved = Math.max(...(['low', 'mid', 'high'] as const).flatMap((k) => A[k].map((x, i) => Math.abs(x - B[k][i]!))));
	say(`${name}: spread of the colours ${A.spread.toFixed(3)}, a quarter of a period later ${B.spread.toFixed(3)}, change ${moved.toFixed(3)}`);
	if (mode ? B.spread > 0.15 * A.spread : a.equals(b)) throw new Error(`${name}: the colour does not follow the field`);
}

/** poster and loop; of a period with n / 2 + 1 pictures the second half shows those of the first one backwards */
async function encode(name: string, shots: Buffer[], size: Size, t0: number, scale: Made['scale'], what: string, crf: number = size.crf): Promise<Made> {
	const n = shots.length === 1 ? 1 : size.n, dir = await mkdtemp(join(tmpdir(), 'amp-banner-'));
	const made: Made = { poster: `${name}.webp`, ...(scale ? { scale } : {}) }, files: string[] = [];
	for (let i = 0; i < n; i++) { const f = join(dir, `${String(i).padStart(3, '0')}.png`); await writeFile(f, shots[shots.length === n || i <= n / 2 ? i : n - i]!); files.push(f); }
	const ff = (...a: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
	await webp(shots[0]!, join(out, made.poster), 0.84);
	if (n > 1) {
		made.video = `${name}.mp4`; made.seconds = n / size.fps;
		ff('-framerate', String(size.fps), '-i', join(dir, '%03d.png'), '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(crf), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', join(out, made.video));
	}
	for (const f of files) await unlink(f);
	await rmdir(dir);
	const kb = async (f?: string) => (f ? `${f} ${Math.round((await stat(join(out, f))).size / 1000)} kB` : '');
	say(`${name}: ${what}, ${await kb(made.poster)} ${await kb(made.video)}, ${Math.round((Date.now() - t0) / 1000)} s`);
	return made;
}

interface BackMade { /** still */ poster: string; /** surface, for the page to draw */ lines: string }
/** the mesh of a solved model as lines: its outer surface for the page to draw, and a still picture */
async function lines(B: BackMesh): Promise<BackMade & { cells: number }> {
	const t0 = Date.now(), p = await open(B.id, HERO);
	const study = await p.evaluate(() => (window as unknown as Win).__ampWorkbench.session.runStudy), run = await solve(p, study!);
	const m = await p.evaluate(() => { const M = (window as unknown as Win).__ampWorkbench.session.mesh; return { type: M.cells.type, nodes: Array.from(M.nodes), conn: Array.from(M.cells.conn) }; });
	await p.close();
	if (m.type !== 'tet10') throw new Error(`${B.id}: elements ${m.type}`);
	const bytes = encodeLines(outer(m.nodes, m.conn)), L = decode(bytes), made = { poster: `mesh-${B.id}.svg`, lines: `mesh-${B.id}.bin` }, ink = /--mesh-line: (#\w+)/.exec(await readFile(join(app, 'src/app.css'), 'utf8'))![1]!;
	const still = svg(L, B, ink), packed = gzipSync(bytes, { level: 9 }), cells = m.conn.length / 10, kb = (n: number) => `${(n / 1000).toFixed(1)} kB`;
	await writeFile(join(out, made.lines), packed); await writeFile(join(out, made.poster), still.text);
	say(`mesh-${B.id}: study ${study}, ${cells} cells, solved in ${Math.round(run.ms)} ms; ${L.tri.length / 3} triangles, ${still.edges} lines, ${made.lines} ${kb(packed.length)} (${kb(bytes.length)} unpacked); ${made.poster} ${still.pieces} pieces, ${kb(still.text.length)} (${kb(gzipSync(still.text).length)} packed); ${Math.round((Date.now() - t0) / 1000)} s`);
	return { ...made, cells };
}

interface Record0 { hash: string; date: string; run: { study: string; cells: number; unknowns: number; ms: number }; values: Array<{ label: string; value: number; unit: string }>; media: Record<string, Made>}
type Back = BackMade & { hash: string; date: string; cells: number };
const J = (await readFile(manifestFile, 'utf8').then((t) => JSON.parse(t), () => ({ format: 'amp-banner/0', models: {}, back: {} }))) as { format: string; models: Record<string, Record0>; back: Record<string, Back> };
const SHOWN: Record<string, string> = { um: 'µm', mohm: 'mΩ', uH: 'µH' };
const UNIT: Record<string, number> = { GHz: 1e-9, THz: 1e-12, kHz: 1e-3, um: 1e6, K: 1, W: 1, MPa: 1e-6, Hz: 1, mohm: 1e3, uH: 1e6, 'nF/m': 1e9, 'kV/cm': 1e-5 };
/** a table of the model, as the workbench shows it: column name with its unit, cells as text */
async function table(p: Page, id: string): Promise<{ head: string[]; rows: string[][] }> {
	return p.evaluate(async (id) => {
		const w = window as unknown as { __ampWorkbench: { session: unknown; table(id: string): Promise<{ columns: Array<{ name: string; unit: string }>; rows: Array<{ cells: Array<number | string | null> }>; errors: string[] }> } };
		const t = await w.__ampWorkbench.table(id);
		if (t.errors.length) throw new Error(t.errors.join('; '));
		return { head: t.columns.map((c) => `${c.name} (${c.unit})`), rows: t.rows.map((r) => r.cells.map(String)) };
	}, id);
}
/** a value of a table, in the unit asked for */
async function cell(p: Page, of: { table: string; col: string; per?: string }, unit: string): Promise<number> {
	const t = await table(p, of.table), find = (n: string) => { const k = t.head.findIndex((h) => h.startsWith(`${n} (`)); if (k < 0) throw new Error(`${of.table}: no column ${n} in ${t.head.join(' | ')}`); return k; };
	const k = find(of.col), row = t.rows[0]!, u = /\(([^()]*)\)$/.exec(t.head[k]!)![1]!, x = Number(row[k]);
	if (of.per) return (100 * x) / Number(row[find(of.per)]);
	if (u === unit || u === '1' || u === '') return x;
	if (u === 'Hz' && unit === 'kHz') return x * 1e-3;
	throw new Error(`${of.table}: ${of.col} is in ${u}, not ${unit}`);
}
await mkdir(out, { recursive: true }); await mkdir(join(repo, 'logs'), { recursive: true });
try {
	for (const m of [...BANNER_MODELS, ...HERO_MODELS].filter((x) => !only.length || only.includes(x.id))) {
		const size = BANNER_MODELS.includes(m) ? FRONT : HERO;
		const text = await readFile(join(repo, 'sims', `${m.id}.yaml`), 'utf8');
		const rec: Record0 = J.models[m.id] ?? { hash: '', date: '', run: { study: '', cells: 0, unknowns: 0, ms: 0 }, values: [], media: {} };
		if (want('values')) {
			const p = await open(m.id, FRONT);
			rec.values = [];
			const main = m.media[0]!.shot.study, by = new Map<string, Awaited<ReturnType<typeof solve>>>();
			const cells = new Map<BannerValue, number>();
			for (const st of new Set([main, ...m.values.map((v) => v.study)])) {
				by.set(st, await solve(p, st));
				for (const v of m.values.filter((x) => x.study === st && x.set)) {
					await apply(p, [{ op: 'replace', path: `/params/${v.set!.param}/value`, value: v.set!.value }]);
					cells.set(v, (await solve(p, st)).scalars[v.of as string]! * UNIT[v.unit]!);
				}
				for (const v of m.values) if (v.study === st && typeof v.of === 'object' && 'table' in v.of) cells.set(v, await cell(p, v.of, v.unit));
			}
			const r = by.get(main)!;
			rec.run = { study: main, cells: r.cells, unknowns: r.dof, ms: Math.round(r.ms) };
			for (const v of m.values) {
				const s = by.get(v.study)!, x = cells.get(v) ?? (typeof v.of === 'string' ? s.scalars[v.of] : 'near' in v.of ? s.steps[nearest(s.steps, v.of.near)] : undefined);
				if (x === undefined || !Number.isFinite(x)) { say(`${m.id}: no value for ${v.label}, left out`); continue; }
				rec.values.push({ label: v.label, value: Number(((v.abs ? Math.abs(x) : x) * (cells.has(v) ? 1 : UNIT[v.unit]!)).toPrecision(4)), unit: SHOWN[v.unit] ?? v.unit });
			}
			await p.close();
			say(`${m.id}: ${JSON.stringify(rec.run)} ${rec.values.map((v) => `${v.label} ${v.value} ${v.unit}`).join(', ')}`);
		}
		for (const S of new Set(m.media.map((x) => x.shot).filter((x) => x.motion === 'drive').map((x) => x.study))) if (m.media.some((x) => want(x.key))) await linear(m, S);
		for (const x of m.media) if (want(x.key)) rec.media[x.key] = await capture(m, x.shot, `${m.id}-${x.key}`, size);
		for (const k of Object.keys(rec.media)) if (!m.media.some((x) => x.key === k)) delete rec.media[k];
		rec.hash = simHash(text); rec.date = new Date().toLocaleDateString('en-CA');
		J.models[m.id] = rec;
		await writeFile(manifestFile, JSON.stringify(J, null, 1) + '\n');
	}
	for (const B of BACK_MESHES.filter((x) => want('mesh') && (!only.length || only.includes(x.id)))) {
		J.back[B.id] = { hash: simHash(await readFile(join(repo, 'sims', `${B.id}.yaml`), 'utf8')), date: new Date().toLocaleDateString('en-CA'), ...(await lines(B)) };
		await writeFile(manifestFile, JSON.stringify(J, null, 1) + '\n');
	}
	for (const id of Object.keys(J.back)) if (!BACK_MESHES.some((B) => B.id === id)) delete J.back[id];
	await writeFile(manifestFile, JSON.stringify(J, null, 1) + '\n');
	const known = new Set([...Object.values(J.models).flatMap((r) => Object.values(r.media)), ...BACK_MESHES.flatMap((B) => J.back[B.id] ?? [])].flatMap((x) => [x.poster, 'lines' in x ? x.lines : (x as Made).video]));
	for (const f of await readdir(out)) if (!known.has(f)) say(`not in banner.json: ${f}`);
} finally {
	await browser.close(); server.kill();
	await writeFile(join(repo, 'logs', `banner-media-${ts}.log`), log.join('\n') + '\n');
}
