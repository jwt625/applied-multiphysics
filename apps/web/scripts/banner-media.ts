// SPDX-License-Identifier: GPL-3.0-or-later
// Pictures and loops of the banner and of the sections of the examples page (DevLog-090, DevLog-095). A picture is what the
// workbench shows after a visitor opened its link and pressed Compute once: this script does the same (landing-view.ts),
// hides everything but the drawing, and moves the slider of the animation. What is drawn stands in the model file.
// Needs a root build with hooks in build/ (`VITE_AMP_HOOKS=1 pnpm exec vite build`, no BASE_PATH) and ffmpeg (libx264).
// Output: static/previews/banner/<id>-<key>.webp and .mp4 (H.264, yuv420p, faststart), mesh-<id>.bin (lines) and .svg (still),
// and src/lib/landing/banner.json with the numbers of the same runs (unknowns, cells, solve time, result values).
// A loop is one whole period: frame i stands at the phase 2 pi i / n, so the last frame leads into the first. The points of a
// sweep are shown one after the other and back.
//   mesh: the outer surface of the mesh a model was solved on, as lines (src/lib/landing/mesh-lines.ts).
// Usage: nice -n 10 node --max-old-space-size=1536 scripts/banner-media.ts [--only id1,id2] [--part values,mode,...,mesh] [--port 47873] [--build dir]
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, stat, unlink, writeFile, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Page } from 'playwright-core';
import { BACK_MESHES, BANNER_MODELS, type BackMesh, type BannerMedia, type BannerModel, type BannerValue } from '../src/lib/landing/banner-models.ts';
import { HERO_MODELS } from '../src/lib/landing/hero-models.ts';
import { decode, encode as encodeLines, outer } from '../src/lib/landing/mesh-lines.ts';
import { ARGS, FRONT as FRONT0, HERO as HERO0, HOLD, SHELL, barOf, compute, differ, linkOf, openLink, phaseTo, points, pointTo, seen, shoot, still, uri, type Size as Css } from './landing-view.ts';
import { svg } from './mesh-svg.ts';
import { simHash } from './preview-inputs.ts';

const app = new URL('..', import.meta.url).pathname, repo = join(app, '../..');
const out = join(app, 'static/previews/banner'), manifestFile = join(app, 'src/lib/landing/banner.json');
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const list = (k: string) => (arg(k) ?? '').split(',').filter(Boolean);
const only = list('--only'), parts = list('--part'), port = Number(arg('--port') ?? 47873);
const want = (part: string) => !parts.length || parts.includes(part);
const ts = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15), log: string[] = [];
const say = (s: string) => { log.push(`${new Date().toLocaleTimeString('en-GB')} ${s}`); console.log(s); };

/** frames of a loop, their rate and the quality of the encoder; a swing and the points of a sweep have their own number of frames */
interface Size extends Css { n: number; fps: number; crf: number }
const FRONT: Size = { ...FRONT0, n: 72, fps: 24, crf: 21 }, HERO: Size = { ...HERO0, n: 72, fps: 24, crf: 27 };

// ---- in the page
type Mesh = { dim: number; nodes: Float64Array; cells: { type: string; conn: Int32Array } };
type Sess = { status: string; error: string; reasons: string[]; study: string | null; readonly runStudy: string | null; lastOutcomeMs: number; mesh: Mesh; meshInfo: { cells: number };
	solution: { scalars: Record<string, { value: number; unit: string }>; steps?: { kind: string; values: number[] }; stats: { dof: number } }; model: { apply(p: unknown[], why: string): Promise<unknown> }; requestCompute(): void };
type Win = { __ampWorkbench: { session: Sess } };

const browser = await chromium.launch({ executablePath: SHELL, args: ARGS });
const server = spawn(process.execPath, [join(app, 'scripts/serve.ts'), arg('--build') ?? join(app, 'build'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => server.stdout.once('data', r));

// WebP is written by the browser: not every ffmpeg has it
const encoder = await browser.newPage();
async function webp(png: Buffer, file: string, q: number) {
	const b = await encoder.evaluate(async ([d, q]) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.drawImage(i, 0, 0); return c.toDataURL('image/webp', q).split(',')[1]!; }, [png.toString('base64'), q] as const);
	await writeFile(file, Buffer.from(b, 'base64'));
}

const base = `http://127.0.0.1:${port}`, error = (x: string) => say(`page error: ${x}`);
async function open(id: string, size: Size): Promise<Page> {
	const p = await openLink(browser, base, `/workbench?sim=${id}`, size, { bare: true, error });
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
const nearest = (steps: number[], ghz: number) => steps.reduce((b, x, i) => (Math.abs(x - ghz * 1e9) < Math.abs(steps[b]! - ghz * 1e9) ? i : b), 0);

interface Made { /** what each part of the loop shows, all of one length */ marks?: string[]; poster: string; video?: string; seconds?: number; scale?: { label: string; unit: string; min: number; max: number; stops: string }; /** colour range of a picture that is shown without a scale, for scripts/landing-links.ts */ range?: { unit: string; min: number; max: number } }
async function capture(m: BannerModel, x: BannerMedia, name: string, base0: Size): Promise<Made> {
	const t0 = Date.now(), seq = !!x.anim?.includes(':'), size: Size = { ...base0, ...(x.anim === 'turn' ? { n: 180 } : seq ? { fps: 4 } : {}), ...(x.crf ? { crf: x.crf } : {}) };
	const p = await openLink(browser, base, linkOf(m, x), size, { bare: true, error });
	const solved = await compute(p, x), first = await still(p, x), marks: string[] = [];
	let shots = [first];
	if (seq) {
		const one: Buffer[] = [], names: string[] = [];
		for (let i = 0; i < (await points(p)); i++) { names.push(await pointTo(p, i)); one.push(await shoot(p, one.at(-1) ?? null)); }
		// the way back shows the same pictures
		const order = [...one.keys(), ...[...one.keys()].slice(1, -1).reverse()];
		shots = order.flatMap((k) => Array<Buffer>(HOLD).fill(one[k]!));
		marks.push(...order.map((k) => `${x.mark ?? ''} ${names[k]!.replace(/^.*=\s*/, '')}`.trim()));
	} else if (x.anim) {
		for (let i = 1; i < size.n; i++) { await phaseTo(p, (360 * i) / size.n + (x.start ?? 0)); shots.push(await shoot(p)); }
		const moved = await differ(encoder, uri(shots[0]!, 'png'), uri(shots[size.n / 4]!, 'png'));
		say(`${name}: a quarter of the loop changes the picture by ${moved.toFixed(1)} of 255`);
		if (moved < 0.5) throw new Error(`${name}: nothing moves`);
	}
	const b = await barOf(p), ends = { unit: b.unit, min: b.min, max: b.max }, scale: Made['scale'] = x.scale ? { label: x.scale, ...ends, stops: b.stops } : undefined;
	const s = await seen(p);
	await p.close();
	return { ...(await encode(name, shots, size, t0, scale, `${solved}, ${s.plot}, ${s.step}`)), ...(scale ? {} : { range: ends }), ...(marks.length ? { marks } : {}) };
}

/** poster and loop */
async function encode(name: string, shots: Buffer[], size: Size, t0: number, scale: Made['scale'], what: string): Promise<Made> {
	const n = shots.length, dir = await mkdtemp(join(tmpdir(), 'amp-banner-'));
	const made: Made = { poster: `${name}.webp`, ...(scale ? { scale } : {}) }, files: string[] = [];
	for (let i = 0; i < n; i++) { const f = join(dir, `${String(i).padStart(3, '0')}.png`); await writeFile(f, shots[i]!); files.push(f); }
	const ff = (...a: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
	await webp(shots[0]!, join(out, made.poster), 0.84);
	if (n > 1) {
		made.video = `${name}.mp4`; made.seconds = n / size.fps;
		ff('-framerate', String(size.fps), '-i', join(dir, '%03d.png'), '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(size.crf), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', join(out, made.video));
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
interface File0 { format: string; models: Record<string, Record0>; back: Record<string, Back> }
const load = async () => (await readFile(manifestFile, 'utf8').then((t) => JSON.parse(t), () => ({ format: 'amp-banner/0', models: {}, back: {} }))) as File0;
/** the file as it stands now, changed: another run may have written its own models in the meantime */
const put = async (change: (J: File0) => void): Promise<File0> => { const J = await load(); change(J); await writeFile(manifestFile, JSON.stringify(J, null, 1) + '\n'); return J; };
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
		const rec: Record0 = (await load()).models[m.id] ?? { hash: '', date: '', run: { study: '', cells: 0, unknowns: 0, ms: 0 }, values: [], media: {} };
		if (want('values')) {
			const p = await open(m.id, FRONT);
			rec.values = [];
			const main = m.study, by = new Map<string, Awaited<ReturnType<typeof solve>>>();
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
		for (const x of m.media) if (want(x.key)) rec.media[x.key] = await capture(m, x, `${m.id}-${x.key}`, size);
		for (const k of Object.keys(rec.media)) if (!m.media.some((x) => x.key === k)) delete rec.media[k];
		rec.hash = simHash(text); rec.date = new Date().toLocaleDateString('en-CA');
		await put((J) => { J.models[m.id] = rec; });
	}
	for (const B of BACK_MESHES.filter((x) => want('mesh') && (!only.length || only.includes(x.id)))) {
		const made: Back = { hash: simHash(await readFile(join(repo, 'sims', `${B.id}.yaml`), 'utf8')), date: new Date().toLocaleDateString('en-CA'), ...(await lines(B)) };
		await put((J) => { J.back[B.id] = made; });
	}
	const J = await put((J) => { for (const id of Object.keys(J.back)) if (!BACK_MESHES.some((B) => B.id === id)) delete J.back[id]; });
	const known = new Set([...Object.values(J.models).flatMap((r) => Object.values(r.media)), ...BACK_MESHES.flatMap((B) => J.back[B.id] ?? [])].flatMap((x) => [x.poster, 'lines' in x ? x.lines : (x as Made).video]));
	for (const f of await readdir(out)) if (!known.has(f)) say(`not in banner.json: ${f}`);
} finally {
	await browser.close(); server.kill();
	await writeFile(join(repo, 'logs', `banner-media-${ts}.log`), log.join('\n') + '\n');
}
