// Repeats the run. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/steel-bars/run.ts
// Each case runs in its own child process (memory is freed between cases, 10 min limit each). Writes results.json;
// first-result.json and frozen.txt only if absent. "test" as argument runs the known-answer tests only.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { solve, peakRss, type Shape, type Mode } from './model.ts';
import * as F from './formulas.ts';

const here = new URL('./', import.meta.url);
const read = (f: string) => readFileSync(new URL(f, here), 'utf8');
const S = parseYaml(read('setup.yaml')).data as any, LV = S.levels;
type Mat = { E: number; nu: number; rho: number };
const matE = (b: any, nu = S.nu): Mat => ({ E: S.steels[b.set].E * 1e9, nu, rho: 1000 * (b.rho ?? S.rho_default[b.set]) });
const matG = (nu = S.nu): Mat => { const rho = S.steels.tefft.rho * 1000, G = S.steels.tefft.G_over_rho_cm2_s2 * 1e-4 * rho; return { E: 2 * G * (1 + nu), nu, rho }; };
const G = (m: Mat) => m.E / (2 * (1 + m.nu));
const pct = (a: number, b: number) => 100 * (a / b - 1);
const boxDof = (s: any, n: number) => { const h = Math.min(s.a, s.b) / 2 / n, c = [s.a, s.b, s.L].map((v) => Math.ceil(v / 2 / h - 1e-9)); return 3 * c.reduce((p, v) => p * (2 * v + 1), 1); };
const boxLevels = (s: any) => [...LV.box, ...(boxDof(s, LV.box_extra) < LV.box_extra_max_dof ? [LV.box_extra] : [])] as number[];
const slim = (r: any) => ({ dof: r.dof, residual: r.residual, check: r.check, ms: r.ms });

/** first non-rigid mode with the wanted slice translation */
const firstBending = (ms: Mode[], dir: 'tx' | 'ty') => { const m = ms.find((q) => q.f > 0)!; if (!(m[dir]! > 0.5 && m.cross === 1)) throw new Error(`unexpected first mode ${JSON.stringify(m)}`); return m; };

async function bending(bar: any, shape: any, par: string, dir: 'tx' | 'ty', edge: number | null) {
  const round = shape.kind === 'round', h = (l: number) => (round ? l * shape.D / 2 : Math.min(shape.a, shape.b) / 2 / l);
  const levels: number[] = round ? [...LV.round_h_over_R, ...(bar.bar === 'I-1' ? [LV.round_extra_I1] : [])] : boxLevels(shape);
  const mat = matE(bar), conv: any[] = [];
  const go = async (l: number, m: Mat) => { const r = await solve(shape, par, h(l), m, 3); return { level: l, f: firstBending(r.modes, dir).f, share: firstBending(r.modes, dir)[dir], ...slim(r) }; };
  for (const l of levels) conv.push(await go(l, mat));
  const mid = levels[1]!, sens: any = {};
  for (const nu of S.nu_variants) sens[`nu ${nu}, E held`] = pct((await go(mid, matE(bar, nu))).f, conv[1].f);
  const r2 = round ? shape.D ** 2 / 16 : edge! ** 2 / 12, ks = F.cowper(round ? 'round' : 'rect', mat.nu);
  return { bar: bar.bar, dir: round ? 'any' : edge === shape.a && shape.a === shape.b ? 'any' : dir === 'tx' ? 'edgewise' : 'flatwise', f_Hz: conv.at(-1).f, last_change_pct: pct(conv.at(-1).f, conv.at(-2).f), euler_Hz: F.eulerBernoulli(mat.E, mat.rho, shape.L, r2), timoshenko_Hz: F.timoshenko(mat.E, G(mat), mat.rho, shape.L, r2, ks), shear_factor: ks, material: mat, convergence: conv, sensitivity_pct: sens };
}
async function torsion(b: any) {
  const a = S.torsion.t / 100, L = a / b.tl, shape: any = { kind: 'box', a, b: a, L }, levels = boxLevels(shape), mat = matG();
  const run = async (l: number, m: Mat) => {
    const f: number[] = [], info: any[] = [];
    for (const [par, first] of [['AAA', 1], ['AAS', 2]] as const) {
      const want = Math.floor((b.n - first) / 2) + 1;
      const r = await solve(shape, par, a / 2 / l, m, Math.max(4, 2 * want + 3));
      // Correction after the first run, before any key file was opened: in the cube the first twisting mode is one of a degenerate
      // pair (equivalent axes), the solver returns mixtures; such a pair holds one mode with overlap -1 when the overlaps add up to 0.
      const tw = r.modes.filter((q, i, a) => { const w = a[i + 1]; return q.f > 0 && (q.diag! < -0.9 || (!!w && Math.abs(w.f / q.f - 1) < 1e-6 && Math.abs(q.diag! + w.diag!) < 1e-3 && Math.abs(q.diag!) < 0.9)); });
      for (let i = 0; i < want; i++) { const q = tw[i]; if (!q) continue; const n = first + 2 * i, lab = par === 'AAA' ? 2 * q.cross! + 1 : 2 * q.cross!; f[n - 1] = q.f; info[n - 1] = { n, sign_change_label: lab, twist: q.twist }; }
      info.push({ par, ...slim(r) });
    }
    return { level: l, f, info };
  };
  const conv = []; for (const l of levels) conv.push(await run(l, mat));
  const sens: any = {}; for (const nu of S.nu_variants) { const r = await run(levels[1]!, matG(nu)); sens[`nu ${nu}, G held`] = r.f.map((v, i) => pct(v, conv[1]!.f[i]!)); }
  const last = conv.at(-1)!, prev = conv.at(-2)!, k = Math.sqrt(F.squareTorsionRatio());
  return { bar: b.bar, tl: b.tl, f_Hz: last.f, last_change_pct: last.f.map((v, i) => pct(v, prev.f[i]!)), saint_venant_Hz: last.f.map((_, i) => ((i + 1) / (2 * L)) * Math.sqrt(G(mat) / mat.rho) * k), material: mat, convergence: conv, sensitivity_pct: sens };
}
async function longitudinal(b: any) {
  const shape: Shape = { kind: 'axi', D: b.D / 100, L: b.L / 100 }, mat = matE(b);
  const run = async (l: number, m: Mat) => {
    const all: any[] = [], info: any[] = [];
    for (const par of ['S', 'A']) { const r = await solve(shape, `xx${par}`, b.D / 200 / l, m, 12); info.push({ par, ...slim(r) }); for (const q of r.modes) if (q.f > 0) all.push({ ...q, n: par === 'S' ? 2 * q.cross! + 1 : 2 * q.cross! }); }
    all.sort((p, q) => p.f - q.f);
    const f: number[] = []; for (const q of all) if (q.n >= 1 && q.n <= 12 && f[q.n - 1] === undefined) f[q.n - 1] = q.f;
    return { level: l, f, all, info };
  };
  const conv = []; for (const l of LV.axi) conv.push(await run(l, mat));
  const sens: any = {}; for (const nu of S.nu_variants) { const r = await run(LV.axi[1], matE(b, nu)); sens[`nu ${nu}, E held`] = r.f.map((v, i) => pct(v, conv[1]!.f[i]!)); }
  const last = conv.at(-1)!, prev = conv.at(-2)!;
  return { bar: b.bar, f_Hz: last.f, frequency_order: last.all.slice(0, 14).map((q: any) => ({ f: q.f, n: q.n, ur_over_uz: q.ur_over_uz })), last_change_pct: last.f.map((v, i) => pct(v, prev.f[i]!)),
    plain_Hz: last.f.map((_, i) => F.plainBar(mat.E, mat.rho, b.L / 100, i + 1)), rayleigh_Hz: last.f.map((_, i) => F.rayleigh(mat.E, mat.rho, mat.nu, b.L / 100, b.D / 100, i + 1)), material: mat, convergence: conv.map((c) => ({ level: c.level, f: c.f, info: c.info })), sensitivity_pct: sens };
}
async function known() {
  const mat = matE({ set: 'setII' }), cs = Math.sqrt(G(mat) / mat.rho), out: any[] = [];
  const add = (test: string, exact: number, r: any, f: number) => out.push({ test, exact_Hz: exact, f_Hz: f, error_pct: pct(f, exact), ...slim(r) });
  const D = 0.031252, L = 0.14364;
  for (const h of LV.round_h_over_R) { const r = await solve({ kind: 'round', D, L }, 'AAA', h * D / 2, mat, 3); for (const i of [0, 1, 2]) add(`round bar II-1r twisting n=${2 * i + 1}, h/R=${h}`, ((2 * i + 1) * cs) / (2 * L), r, r.modes[i]!.f); }
  const ax = await solve({ kind: 'axi', D, L }, 'xxS', D / 64, mat, 2), r3 = await solve({ kind: 'round', D, L }, 'SSS', D / 8, mat, 2);
  add('round bar II-1r first lengthwise mode, 3D against axisymmetric model', ax.modes[0]!.f, r3, r3.modes[0]!.f);
  // Lame mode of a square prism: u_x = -sin(pi x/a) cos(pi y/a), u_y = cos sin, exact for any length, f = c_s / (sqrt 2 a)
  const a = 0.03495;
  for (const n of [2, 4, 8]) { const ex = cs / (Math.SQRT2 * a), r = await solve({ kind: 'box', a, b: a, L: a }, 'SSS', a / 2 / n, mat, 6, 1, ex * 0.999); add(`cube Lame mode, ${n} cells per half edge`, ex, r, r.modes.reduce((p, q) => (Math.abs(q.f - ex) < Math.abs(p.f - ex) ? q : p)).f); }
  const R = 0.01, x = F.sphereRoots(mat.nu);
  for (const n of [8, 16]) { const r = await solve({ kind: 'sphere', D: 2 * R }, 'xxS', R / n, mat, 8); for (const [nm, v] of [['l=2 first', x.l2[0]!], ['l=2 second', x.l2[1]!], ['l=0 breathing', x.l0]] as const) { const ex = (v * cs) / (2 * Math.PI * R); add(`sphere ${nm}, ${n} cells per radius`, ex, r, r.modes.reduce((p, q) => (Math.abs(q.f - ex) < Math.abs(p.f - ex) ? q : p)).f); } }
  return out;
}

const cases: Array<[string, () => Promise<any>]> = [['known-answer', known]];
for (const b of S.flexure.round) cases.push([`bend ${b.bar}`, () => bending(b, { kind: 'round', D: b.D / 100, L: b.L / 100 }, 'ASS', 'tx', null)]);
for (const b of S.flexure.rect) { const s = { kind: 'box', a: b.w / 100, b: b.d / 100, L: b.L / 100 }; cases.push([`bend ${b.bar} width`, () => bending(b, s, 'ASS', 'tx', s.a)]); if (b.w !== b.d) cases.push([`bend ${b.bar} depth`, () => bending(b, s, 'SAS', 'ty', s.b)]); }
for (const b of S.longitudinal) cases.push([`long ${b.bar}`, () => longitudinal(b)]);
for (const b of S.torsion.bars) cases.push([`twist ${b.bar}`, () => torsion(b)]);

if (process.argv[2] === 'case') {
  const r = await cases.find((c) => c[0] === process.argv[3])![1]();
  console.log(`RESULT${JSON.stringify({ r, rss_MB: Math.round(peakRss()) })}`);
} else {
  const sha = (f: string) => `${f} sha256 ${createHash('sha256').update(read(f)).digest('hex')}`;
  const hashes = ['setup.yaml', 'model.ts', 'formulas.ts', 'run.ts'].map(sha), t0 = performance.now(), out: any = { started: new Date().toISOString(), node: process.version, hashes, cases: {} };
  const only = process.argv[2] === 'test', redo = process.argv[2] === 'redo' ? process.argv[3] : null;   // redo <case>: replace one case in results.json
  if (redo) Object.assign(out, JSON.parse(read('results.json')), { redone: { case: redo, at: out.started, hashes } });
  if (!only && !existsSync(new URL('frozen.txt', here))) writeFileSync(new URL('frozen.txt', here), [out.started, ...hashes, ''].join('\n'));
  let bad = 0;
  for (const [id] of cases) {
    if ((only && id !== 'known-answer') || (redo && id !== redo)) continue;
    const t = performance.now(), p = spawnSync(process.execPath, ['--no-warnings', '--max-old-space-size=1536', fileURLToPath(import.meta.url), 'case', id], { encoding: 'utf8', timeout: 600000, maxBuffer: 1e8 });
    const line = p.stdout.split('\n').find((l) => l.startsWith('RESULT'));
    if (!line) { bad++; out.cases[id] = { failed: p.stderr.slice(-600) }; console.log(id, 'FAILED', p.stderr.slice(-600)); continue; }
    const c = JSON.parse(line.slice(6)); out.cases[id] = { ...c.r, ...(Array.isArray(c.r) ? { tests: c.r } : {}), rss_MB: c.rss_MB, s: (performance.now() - t) / 1000 };
    if (Array.isArray(c.r)) { out.cases[id] = { tests: c.r, rss_MB: c.rss_MB, s: out.cases[id].s }; for (const q of c.r) console.log(`  ${q.test}: exact ${q.exact_Hz.toFixed(3)} engine ${q.f_Hz.toFixed(3)} error ${q.error_pct.toExponential(2)} %`); }
    else console.log(id, 'f', [c.r.f_Hz].flat().map((v: number) => v?.toFixed(1)).join(' '), '| last change %', [c.r.last_change_pct].flat().map((v: number) => v?.toFixed(4)).join(' '));
    console.log(`  ${id}: ${out.cases[id].s.toFixed(1)} s, ${c.rss_MB} MB`);
  }
  const secs = (performance.now() - t0) / 1000; if (!redo) out.runtime_s = secs;
  if (!only) { const t = JSON.stringify(out, null, 1) + '\n'; writeFileSync(new URL('results.json', here), t); if (!bad && !existsSync(new URL('first-result.json', here))) writeFileSync(new URL('first-result.json', here), t); }
  console.log(`done in ${secs.toFixed(0)} s, failed ${bad}`);
}
