// SPDX-License-Identifier: GPL-3.0-or-later
// Pictures and loops of the banner on the examples page (DevLog-090), drawn by the workbench view from our own solved
// models. What is drawn stands in src/lib/landing/banner-models.ts: model, field, camera, movement.
// Needs a root build with hooks in build/ (`VITE_AMP_HOOKS=1 pnpm exec vite build`, no BASE_PATH) and ffmpeg (libx264).
// Output: static/previews/banner/<id>-<key>.webp and .mp4 (H.264, yuv420p, faststart), back-<id>-<kind>.*, back-mosaic.webp,
// and src/lib/landing/banner.json with the numbers of the same runs (unknowns, cells, solve time, result values).
// A loop is one whole period: frame i stands at the phase 2 pi i / n, so the last frame leads into the first.
//   period: a real mode times cos(phi). A signed field: the drawn value. A movement: the shape, with the amplitude of the
//     movement as its colour; where the view does not move the shape (a mesh, a cross-section turned about the axis) the
//     nodes themselves are moved
//   drive: a steady model whose equations are linear and whose sources go with V^2 (constant properties, no radiation): the
//     solution at V = V0 sqrt(k) is T0 + k (T - T0), k u, sqrt(k) J. The script solves the model at half the power and
//     stops when that is not so (1e-6); then each frame is the exact solution at k = (1 + cos phi) / 2.
// Usage: nice -n 10 node --max-old-space-size=1536 scripts/banner-media.ts [--only id1,id2] [--part mode,back-field,...] [--mosaic] [--port 47873]
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, stat, unlink, writeFile, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { BANNER_MODELS, type BannerModel, type Shot } from '../src/lib/landing/banner-models.ts';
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

/** size of a front picture and of a background, px of the file; frames of a loop and their rate; quality of the encoder */
const FRONT = { css: [800, 600], dpr: 1.4, n: 72, fps: 24, crf: 21 } as const;
const BACK = { css: [1120, 480], dpr: 0.75, n: 120, fps: 12, crf: 36 } as const;
type Size = typeof FRONT | typeof BACK;

const BG = '#0d0d0d';
// the drawing alone; the bodies of a mesh background are black, so that only its lines show
// (the view paints a clear colour a little darker than it is given: with #0f0f0f the file has the grey of the page)
const CSS = `:root { --bg: #0f0f0f; }
.gfx { position: fixed !important; inset: 0 !important; z-index: 2147483000 !important; }
.gfx .stage { inset: 0 !important; background: ${BG} !important; }
.gfx > :not(.stage) { visibility: hidden !important; }
.gfx .stage svg, .gfx .stage .triad { display: none !important; }`;
const LINES = `:root { ${Array.from({ length: 10 }, (_, i) => `--body-${i + 1}: ${BG};`).join(' ')} }`;

// ---- in the page
type FieldData = { name: string; physics?: string; step?: number; components: number; data: Float64Array; elementNodal?: unknown };
type Mesh = { dim: number; nodes: Float64Array; cells: { type: string; conn: Int32Array; domain: Int32Array }; facets: { type: string; conn: Int32Array; boundary: Int32Array }; entities: { domains: Array<{ id: string }> } };
type Sess = { status: string; error: string; reasons: string[]; study: string | null; readonly runStudy: string | null; lastOutcomeMs: number; mesh: Mesh; quality: Float64Array; meshSpec: string; meshInfo: { cells: number; ms: unknown; source: string };
	solution: { fields: FieldData[]; scalars: Record<string, { value: number; unit: string }>; steps?: { kind: string; values: number[] }; stats: { dof: number } }; post: { call(m: unknown): Promise<unknown> }; model: { apply(p: unknown[], why: string): Promise<unknown> }; requestCompute(): void; setMesh(...a: unknown[]): void };
type Win = { __ampWorkbench: { session: Sess; showPlot(id: string): { ok: boolean; message?: string }; setMode(m: string): void }; keep: { mesh: Mesh; quality: Float64Array; sol: Sess['solution'] } };

const browser = await chromium.launch({ executablePath: SHELL, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const server = spawn(process.execPath, [join(app, 'scripts/serve.ts'), join(app, 'build'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => server.stdout.once('data', r));

// WebP is written by the browser: not every ffmpeg has it
const encoder = await browser.newPage();
async function webp(png: Buffer, file: string, q: number) {
	const b = await encoder.evaluate(async ([d, q]) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.drawImage(i, 0, 0); return c.toDataURL('image/webp', q).split(',')[1]!; }, [png.toString('base64'), q] as const);
	await writeFile(file, Buffer.from(b, 'base64'));
}

async function open(id: string, size: Size, hash = '', lines = false): Promise<Page> {
	const p = await browser.newPage({ viewport: { width: size.css[0], height: size.css[1] }, deviceScaleFactor: size.dpr, serviceWorkers: 'block' });
	p.on('pageerror', (e) => say(`page error: ${e.message.slice(0, 200)}`));
	await p.addInitScript((css) => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }), CSS + (lines ? LINES : ''));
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
const bodyOf = (p: Page, body: string | null, tight = true) => p.evaluate(([name, tight]) => {
	const w = window as unknown as Win, s = w.__ampWorkbench.session, m = s.mesh;
	let mesh = m, quality = s.quality;
	if (name) {
		const d = m.entities.domains.findIndex((x) => x.id.replace(/^dom:/, '') === name), nc = m.cells.domain.length, npc = m.cells.conn.length / nc, npf = m.facets.conn.length / m.facets.boundary.length;
		if (d < 0) throw new Error(`no body ${name}`);
		const on = Array.from({ length: nc }, (_, e) => e).filter((e) => m.cells.domain[e] === d), pick = <T extends Int32Array | Float64Array>(a: T, k: number, L: number[]): T => (a.constructor as unknown as { from(x: number[]): T }).from(L.flatMap((e) => Array.from(a.subarray(k * e, k * e + k))));
		const edge = new Set(on.flatMap((e) => [[0, 1], [1, 2], [2, 0]].map(([i, j]) => [m.cells.conn[npc * e + i!]!, m.cells.conn[npc * e + j!]!].sort((a, b) => a - b).join())));
		const fs = Array.from(m.facets.boundary, (_, f) => f).filter((f) => edge.has([m.facets.conn[npf * f]!, m.facets.conn[npf * f + 1]!].sort((a, b) => a - b).join()));
		mesh = { ...m, cells: { ...m.cells, conn: pick(m.cells.conn, npc, on), domain: pick(m.cells.domain, 1, on) }, facets: { ...m.facets, conn: pick(m.facets.conn, npf, fs), boundary: pick(m.facets.boundary, 1, fs) } };
		quality = pick(quality, 1, on);
	}
	const used = new Set(mesh.cells.conn);
	// the view fits its camera to all nodes: those of the bodies left out go to a node of the body
	if (name && tight) { const at = mesh.cells.conn[0]!, nodes = Float64Array.from(m.nodes); for (let n = 0; n < nodes.length / m.dim; n++) if (!used.has(n)) for (let k = 0; k < m.dim; k++) nodes[m.dim * n + k] = m.nodes[m.dim * at + k]!; mesh = { ...mesh, nodes }; }
	w.keep = { mesh, quality, sol: s.solution };
	const lo = Array(m.dim).fill(Infinity) as number[], hi = Array(m.dim).fill(-Infinity) as number[];
	for (const n of used) for (let k = 0; k < m.dim; k++) { const x = m.nodes[m.dim * n + k]!; lo[k] = Math.min(lo[k]!, x); hi[k] = Math.max(hi[k]!, x); }
	return { lo, hi };
}, [body, tight] as const);
/** the mesh of `keep` with its nodes moved by a u; a null field: not moved */
const moveMesh = (p: Page, a: number, physics: string | null, step: number) => p.evaluate(async ([a, physics, step]) => {
	const { mesh, quality, sol } = (window as unknown as Win).keep, s = (window as unknown as Win).__ampWorkbench.session, nodes = Float64Array.from(mesh.nodes);
	const u = physics === null ? null : sol.fields.find((f) => f.name === 'u' && (f.step ?? 0) === step)!;
	if (u) for (let i = 0; i < nodes.length; i++) if (Number.isFinite(u.data[i]!)) nodes[i]! += a * u.data[i]!;
	s.setMesh({ ...mesh, nodes }, quality, s.meshInfo.ms, s.meshInfo.source, performance.now(), s.meshSpec);
	// the worker answers in order: when this one is back, the surface of the new mesh is there
	await new Promise((r) => setTimeout(r, 30));
	await s.post.call({ type: 'exterior', on: null }).catch(() => null);
}, [a, physics, step] as const);
/** a revolved view does not move the shape: its vertices (kept when the worker sends them) are moved here, each by the
 *  displacement of its node turned to its angle; the same solution given again makes the view draw them */
const keepRevolved = (p: Page) => p.evaluate(() => {
	const w = window as unknown as Win & { rev: unknown }, post = w.__ampWorkbench.session.post, call = post.call.bind(post);
	post.call = (m) => call(m).then((r) => { if ((m as { type: string }).type === 'revolve') { const q = r as { pos: Float32Array; rings: Float32Array }; w.rev = { r, pos: q.pos.slice(), rings: q.rings.slice() }; } return r; });
});
const bendRevolved = (p: Page, a: number, step: number) => p.evaluate(([a, step]) => {
	const w = window as unknown as Win & { rev: { r: { pos: Float32Array; rings: Float32Array; node: Int32Array; phi: Float32Array }; pos: Float32Array; rings: Float32Array } }, { r, pos, rings } = w.rev;
	const u = w.keep.sol.fields.find((f) => f.name === 'u' && (f.step ?? 0) === step)!.data, at = new Map<string, number>(), key = (x: number, y: number, z: number) => `${Math.round(Math.hypot(x, y) * 1e10)},${Math.round(z * 1e10)}`;
	const move = (P: Float32Array, Q: Float32Array, i: number, n: number, phi: number) => { P[3 * i] = Q[3 * i]! + a * u[2 * n]! * Math.cos(phi); P[3 * i + 1] = Q[3 * i + 1]! + a * u[2 * n]! * Math.sin(phi); P[3 * i + 2] = Q[3 * i + 2]! + a * u[2 * n + 1]!; };
	for (let i = 0; i < r.node.length; i++) { at.set(key(pos[3 * i]!, pos[3 * i + 1]!, pos[3 * i + 2]!), r.node[i]!); move(r.pos, pos, i, r.node[i]!, r.phi[i]!); }
	for (let i = 0; i < rings.length / 3; i++) { const n = at.get(key(rings[3 * i]!, rings[3 * i + 1]!, rings[3 * i + 2]!)); if (n !== undefined) move(r.rings, rings, i, n, Math.atan2(rings[3 * i + 1]!, rings[3 * i]!)); }
	w.__ampWorkbench.session.solution = { ...w.keep.sol };
}, [a, step] as const);
const peak = (p: Page, step: number) => p.evaluate((st) => { const S = (window as unknown as Win).__ampWorkbench.session, u = S.solution.fields.find((f) => f.name === 'u' && (f.step ?? 0) === st)!; let m = 0; for (let i = 0; i < u.data.length; i += u.components) { let q = 0; for (let k = 0; k < u.components; k++) q += u.data[i + k]! ** 2; if (q > m) m = q; } const N = S.mesh.nodes, d = S.mesh.dim; let r = 0; for (let k = 0; k < d; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < N.length; i += d) { lo = Math.min(lo, N[i]!); hi = Math.max(hi, N[i]!); } r += (hi - lo) ** 2; } return { u: Math.sqrt(m), diag: Math.sqrt(r) }; }, step);
/** the solution at the power k (see the head of this file) */
const power = (p: Page, k: number, T0: number) => p.evaluate(([k, T0]) => {
	const { sol } = (window as unknown as Win).keep, q = Math.sqrt(k);
	(window as unknown as Win).__ampWorkbench.session.solution = { ...sol, fields: sol.fields.map((f) => { const { elementNodal: _e, ...g } = f; return { ...g, data: f.name === 'T' ? f.data.map((x) => T0 + k * (x - T0)) : f.data.map((x) => (f.name === 'V' || f.name === 'E' || f.name === 'J' ? q : k) * x) }; }) };
}, [k, T0] as const);
/** a real mode at the instant cos(phi) = c: every field goes with it. Given as a frequency solution: the view draws a mode with
 *  its largest value at 1, in each frame anew. The potential has no values inside a metal: in the mode drawn here (shorted
 *  strips) the metal is at zero */
const instant = (p: Page, c: number, step: number) => p.evaluate(([c, step]) => {
	const { sol } = (window as unknown as Win).keep;
	(window as unknown as Win).__ampWorkbench.session.solution = { ...sol, steps: { ...sol.steps!, kind: 'freq' }, fields: sol.fields.map((f) => { const { elementNodal: _e, ...g } = f; return (f.step ?? 0) === step ? { ...g, data: f.data.map((x) => (f.name === 'V' && !Number.isFinite(x) ? 0 : c * x)) } : f; }) };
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

interface Made { poster: string; video?: string; seconds?: number; scale?: { label: string; unit: string; min: number; max: number; stops: string } }
async function capture(m: BannerModel, S: Shot, name: string, size: Size, lines = false): Promise<Made> {
	const t0 = Date.now(), R = S.revolve, n = S.motion ? size.n : 1;
	let p = await open(m.id, size, '', lines);
	if (R) {
		// the camera of a revolved view comes with the link
		const { hi } = await bodyOf(p, R.body ?? null), r = Math.hypot(hi[0]!, hi[0]!, hi[1]!), d = Math.hypot(...S.camera.from), dist = (1.08 * r) / Math.sin((17.5 * Math.PI) / 180) / S.camera.zoom;
		await p.close();
		p = await open(m.id, size, `#v=${encodeURIComponent(`m:results~f:${R.field}~s:${R.step}${R.comp === undefined ? '' : `~c:${R.comp}`}~cam:${[...S.camera.from.map((x) => (x / d) * dist), 0, 0, 0].map((x) => x.toPrecision(6)).join('_')}`)}`);
	}
	const run = await solve(p, S.study), step = R ? R.step : S.near ? nearest(run.steps, S.near) : 0;
	let { u, diag } = S.bend ? await peak(p, R ? R.step : S.mode ?? step) : { u: 1, diag: 1 };
	const camera = { from: S.camera.from, zoom: S.camera.zoom, ...(S.camera.at ? { at: S.camera.at } : {}) };
	const box = await bodyOf(p, R?.body ?? (lines && !R ? await p.evaluate(() => ((window as unknown as Win).__ampWorkbench.session.mesh.dim === 2 ? 'disk' : null)) : null), !lines);
	if (R?.body) diag = Math.hypot(...box.hi.map((x, k) => x - box.lo[k]!));
	const factor = !S.bend ? 0 : 'factor' in S.bend ? S.bend.factor : (S.bend.part * diag) / u;
	const flat = await p.evaluate(() => (window as unknown as Win).__ampWorkbench.session.mesh.dim === 2);
	const T0 = S.motion === 'drive' ? run.scalars['ht.T_min']! : 0;
	if (lines) {
		const view = { color: 'domain', axes: false, camera: flat ? { zoom: S.camera.zoom, ...(S.camera.at ? { at: S.camera.at.slice(0, 2) } : {}) } : camera, ...(S.where ? { elements: { where: S.where } } : {}), ...(S.show ? { base: 'none', show: S.show } : {}) };
		const has = await p.evaluate(() => { const v = (window as unknown as { __ampWorkbench: { session: { model: { data: { views?: { mesh?: unknown } } } } } }).__ampWorkbench.session.model.data.views; return v ? (v.mesh ? 2 : 1) : 0; });
		await apply(p, [has === 0 ? { op: 'add', path: '/views', value: { mesh: view } } : { op: has === 2 ? 'replace' : 'add', path: '/views/mesh', value: view }]);
		await p.evaluate(() => (window as unknown as Win).__ampWorkbench.setMode('mesh'));
	} else if (R) {
		await keepRevolved(p);
		await moveMesh(p, 0, null, 0);
		await frames2(p);
		if (!(await click(p, 'Revolve'))) { await click(p, 'Copies and full body'); await frames2(p); if (!(await click(p, 'Revolve'))) throw new Error('no button to revolve'); }
		await p.keyboard.press('Escape');
	} else {
		const span: { range?: { rule: string; min: string; max: string } } = S.motion === 'drive' && S.unit === 'K' ? { range: { rule: 'manual', min: `${T0} K`, max: `${run.scalars['ht.T_max']} K` } } : {};
		// one colour range over the period: symmetric for a signed field, 0 to the largest amplitude of a movement (the view
		// evaluates an expression once per run, so the amplitude stays while the shape moves)
		if (S.motion === 'period') { const signed = !/sqrt/.test(S.expr!), top = await size0(p, /[a-z]+\.[A-Za-z]+/.exec(S.expr!.replace('sqrt', ''))![0], step); span.range = { rule: 'manual', min: `${signed ? -top : 0} ${S.unit}`, max: `${top} ${S.unit}` }; }
		await apply(p, [{ op: 'add', path: '/results/plots/-', value: { id: 'banner_plot', type: 'plot3d', data: S.data, ...(S.near ? { steps: { values: [run.steps[step]! / 1e9], unit: 'GHz' } } : {}), view: { camera, axes: false, ...(S.where ? { elements: { where: S.where } } : {}), ...(S.show ? { base: 'none', show: S.show } : {}) },
			items: [{ id: 'banner_field', type: 'surface', expr: S.expr, unit: S.unit, ...span, ...(S.map ? { colormap: S.map } : {}) }, ...(S.bend ? [{ id: 'banner_bend', type: 'deformation', expr: 'solid.u', scale: factor }] : [])] } }]);
		if (S.motion === 'period') await instant(p, 1, step);
		const ok = await p.evaluate(() => (window as unknown as Win).__ampWorkbench.showPlot('banner_plot'));
		if (!ok.ok) throw new Error(ok.message);
		await p.evaluate(() => (window as unknown as Win).__ampWorkbench.setMode('results'));
	}
	await p.waitForTimeout(1500);
	if (R && S.motion && !S.bend && !(await click(p, 'Animate'))) throw new Error('no button to animate');
	await p.waitForTimeout(300);
	const dir = await mkdtemp(join(tmpdir(), 'amp-banner-')), shots: Buffer[] = [];
	// cos(phi) is even: the second half of the period shows the frames of the first one backwards
	for (let i = 0; i <= n / 2; i++) {
		const phi = (2 * Math.PI * i) / n, c = Math.cos(phi);
		if (R && S.bend) await bendRevolved(p, factor * c, R.step);
		else if (R && S.motion) await phase(p, Math.round((360 * i) / n));
		else if (S.motion === 'period' && !lines) await instant(p, c, step);
		if (S.motion === 'drive' && !lines) await power(p, (1 + c) / 2, T0);
		if (lines) await moveMesh(p, factor * (S.motion === 'drive' ? (1 + c) / 2 : c), 'u', S.mode ?? step);
		shots.push(await shoot(p, (!R || S.bend) && S.motion && !lines && i ? shots.at(-1)! : null));
		if (n === 1) break;
	}
	let scale: Made['scale'];
	if (S.scale) {
		const cb = await p.evaluate(() => { const t = document.querySelector<HTMLElement>('.gfx .cb')?.dataset.tip ?? '', b = document.querySelector<HTMLElement>('.gfx .cb .bar.h'); return { t, stops: b?.style.background ?? '' }; });
		const r = /range (\S+) to (\S+)/.exec(cb.t);
		if (!r) throw new Error('no colour scale');
		const mode = S.motion === 'period';
		scale = { label: S.scale, unit: mode ? '' : S.unit!.replace('^2', '²'), min: mode ? -1 : Number(r[1]), max: mode ? 1 : Number(r[2]), stops: cb.stops.replace(/^linear-gradient\(to right,\s*|\)$/g, '') };
	}
	await p.close();
	const made: Made = { poster: `${name}.webp`, ...(scale ? { scale } : {}) }, files: string[] = [];
	for (let i = 0; i < n; i++) { const f = join(dir, `${String(i).padStart(3, '0')}.png`); await writeFile(f, shots[i <= n / 2 ? i : n - i]!); files.push(f); }
	const ff = (...a: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
	// lines behind text: none brighter than this grey, so that dense and sparse meshes are equally faint (contrast, DevLog-090)
	const dim = lines ? `lutrgb=${['r', 'g', 'b'].map((c) => `${c}='min(val,90)'`).join(':')},` : '';
	const first = lines ? execFileSync('ffmpeg', ['-v', 'error', '-i', files[0]!, '-vf', dim.slice(0, -1), '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-'], { maxBuffer: 1 << 26 }) : shots[0]!;
	await webp(first, join(out, made.poster), size === BACK ? 0.6 : 0.84);
	if (n > 1) {
		made.video = `${name}.mp4`; made.seconds = n / size.fps;
		ff('-framerate', String(size.fps), '-i', join(dir, '%03d.png'), '-vf', dim + 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(size.crf), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', join(out, made.video));
	}
	for (const f of files) await unlink(f);
	await rmdir(dir);
	const kb = async (f?: string) => (f ? `${f} ${Math.round((await stat(join(out, f))).size / 1000)} kB` : '');
	say(`${name}: step ${step}, shape factor ${factor.toPrecision(3)}, ${await kb(made.poster)} ${await kb(made.video)}, ${Math.round((Date.now() - t0) / 1000)} s`);
	return made;
}

/** results of the library in one grey picture, as they stand in the previews (no line plots) */
async function mosaic(): Promise<string> {
	const M = JSON.parse(await readFile(join(app, 'src/lib/landing/previews.json'), 'utf8')) as { sims: Record<string, { files: { result: string | null }; resultView?: string }> };
	const all = Object.values(M.sims).filter((e) => e.files.result && !/^1D/.test(e.resultView ?? '')).map((e) => join(app, 'static/previews', e.files.result!));
	const [cols, rows, w, h] = [12, 5, 160, 120], N = cols * rows, pick = Array.from({ length: N }, (_, i) => all[Math.floor((i * all.length) / N)]!);
	// neighbours in the alphabet are often alike: spread them
	const L = pick.map((_, i) => pick[(i * 23) % N]!);
	const png = execFileSync('ffmpeg', ['-v', 'error', ...L.flatMap((f) => ['-i', f]), '-filter_complex', `${L.map((_, i) => `[${i}]scale=${w}:${h},format=gray[a${i}]`).join(';')};${L.map((_, i) => `[a${i}]`).join('')}xstack=inputs=${N}:layout=${L.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|')}`, '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-'], { maxBuffer: 1 << 26 });
	await webp(png, join(out, 'back-mosaic.webp'), 0.45);
	say(`mosaic of ${N} results out of ${all.length}: ${Math.round((await stat(join(out, 'back-mosaic.webp'))).size / 1000)} kB`);
	return 'back-mosaic.webp';
}

interface Record0 { hash: string; date: string; run: { study: string; cells: number; unknowns: number; ms: number }; values: Array<{ label: string; value: number; unit: string }>; media: Record<string, Made>; back: Record<string, Made> }
const J = (await readFile(manifestFile, 'utf8').then((t) => JSON.parse(t), () => ({ format: 'amp-banner/0', mosaic: null, models: {} }))) as { format: string; mosaic: string | null; models: Record<string, Record0> };
const UNIT: Record<string, number> = { GHz: 1e-9, THz: 1e-12, kHz: 1e-3, um: 1e6, K: 1, W: 1, MPa: 1e-6 };
await mkdir(out, { recursive: true }); await mkdir(join(repo, 'logs'), { recursive: true });
try {
	for (const m of BANNER_MODELS.filter((x) => !only.length || only.includes(x.id))) {
		const text = await readFile(join(repo, 'sims', `${m.id}.yaml`), 'utf8');
		const rec: Record0 = J.models[m.id] ?? { hash: '', date: '', run: { study: '', cells: 0, unknowns: 0, ms: 0 }, values: [], media: {}, back: {} };
		if (want('values')) {
			const p = await open(m.id, FRONT);
			rec.values = [];
			const main = m.media[0]!.shot.study, by = new Map<string, Awaited<ReturnType<typeof solve>>>();
			for (const st of new Set([main, ...m.values.map((v) => v.study)])) by.set(st, await solve(p, st));
			const r = by.get(main)!;
			rec.run = { study: main, cells: r.cells, unknowns: r.dof, ms: Math.round(r.ms) };
			for (const v of m.values) {
				const s = by.get(v.study)!, x = typeof v.of === 'string' ? s.scalars[v.of] : s.steps[nearest(s.steps, v.of.near)];
				if (x === undefined || !Number.isFinite(x)) { say(`${m.id}: no value for ${v.label}, left out`); continue; }
				rec.values.push({ label: v.label, value: Number(((v.abs ? Math.abs(x) : x) * UNIT[v.unit]!).toPrecision(4)), unit: v.unit.replace(/^um$/, 'µm') });
			}
			await p.close();
			say(`${m.id}: ${JSON.stringify(rec.run)} ${rec.values.map((v) => `${v.label} ${v.value} ${v.unit}`).join(', ')}`);
		}
		for (const S of new Set([...m.media.map((x) => x.shot), m.back.field, m.back.mesh].filter((x) => x.motion === 'drive').map((x) => x.study))) if (m.media.some((x) => want(x.key)) || want('back-field')) await linear(m, S);
		for (const x of m.media) if (want(x.key)) rec.media[x.key] = await capture(m, x.shot, `${m.id}-${x.key}`, FRONT);
		if (want('back-field')) rec.back.field = await capture(m, m.back.field, `back-${m.id}-field`, BACK);
		if (want('back-mesh')) rec.back.mesh = await capture(m, m.back.mesh, `back-${m.id}-mesh`, BACK, true);
		rec.hash = simHash(text); rec.date = new Date().toLocaleDateString('en-CA');
		J.models[m.id] = rec;
		await writeFile(manifestFile, JSON.stringify(J, null, 1) + '\n');
	}
	if (process.argv.includes('--mosaic') || !J.mosaic) { J.mosaic = await mosaic(); await writeFile(manifestFile, JSON.stringify(J, null, 1) + '\n'); }
	const known = new Set([J.mosaic, ...Object.values(J.models).flatMap((r) => [...Object.values(r.media), ...Object.values(r.back)].flatMap((x) => [x.poster, x.video]))]);
	for (const f of await readdir(out)) if (!known.has(f)) say(`not in banner.json: ${f}`);
} finally {
	await browser.close(); server.kill();
	await writeFile(join(repo, 'logs', `banner-media-${ts}.log`), log.join('\n') + '\n');
}
