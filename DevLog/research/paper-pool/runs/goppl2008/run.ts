// Blind run of goppl2008 with the repo engine. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/goppl2008/run.ts <stage>
// stages: known | freeze | line | fingers | convergence | sensitivity | formulas
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, registry } from '../../../../../packages/physics/src/index.ts';
import { combTest, fingers } from './fingers.ts';
type Any = any;
const HERE = fileURLToPath(new URL('.', import.meta.url));
const C0 = 299792458, EPS0 = 8.8541878128e-12, LEN = [28.449, 18.97, 14.22, 11.38, 9.48, 8.13], PAIRS = [8, 6, 4, 2], QINT = 2.3e5, RL = 50;
const save = (f: string, d: Any) => { d = { run_at: new Date().toISOString(), max_rss_MB: Math.round(process.resourceUsage().maxRSS / 1024), seconds: Math.round(performance.now() / 1000), ...d }; writeFileSync(HERE + f, JSON.stringify(d, null, 1) + '\n'); console.log(f, d.max_rss_MB, 'MB', d.seconds, 's'); };
const load = (f: string): Any => JSON.parse(readFileSync(HERE + f, 'utf8'));

export async function line(params: Record<string, number> = {}, level = 0) {
  const s: Any = parseYaml(readFileSync(HERE + 'setup-line.yaml', 'utf8')).data;
  for (const [k, v] of Object.entries(params)) s.params[k] = { ...s.params[k], value: v };
  const ctx: Any = await prepareRun({ spec: s, hFactor: 2 ** -level } as Any);
  const r: Any = await (registry as Any)['electrostatics'].run(ctx);
  const C = 2 * r.scalars.C_per_m.value, L = r.scalars.L_per_m.value / 2, eps = C * L * C0 * C0; // half model
  return { C_pF_per_m: C * 1e12, L_nH_per_m: L * 1e9, Z0: Math.sqrt(L / C), eps_eff: eps, f_GHz: LEN.map((l) => C0 / (2 * l * 1e-3 * Math.sqrt(eps)) / 1e9), dof: r.stats.dof };
}
/** Loaded quality factor, lumped parallel resonator at the half-wave resonance (derivation in RESULT.md). */
export function loadedQ(Cc: number, ln: Any, Cg = 0) {
  const l = 28.449e-3, C = ln.C_pF_per_m * 1e-12 * l / 2 + 2 * Cg, L = 2 * ln.L_nH_per_m * 1e-9 * l / Math.PI ** 2, w0 = 1 / Math.sqrt(L * C);
  let w = w0, Q = 0;
  for (let i = 0; i < 50; i++) { const x = (w * Cc * RL) ** 2, Cs = Cc / (1 + x), Gs = w * w * Cc * Cc * RL / (1 + x), Ct = C + 2 * Cs; w = 1 / Math.sqrt(L * Ct); Q = w * Ct / (w0 * C / QINT + 2 * Gs); }
  return { Q, f_GHz: w / 2 / Math.PI / 1e9 };
}
/** Check: transmission of the distributed line with series Cc (and shunt Cg) at both ends; full width at half maximum. */
export function lineQ(Cc: number, ln: Any, Cg = 0) {
  const l = 28.449e-3, Z = ln.Z0, tau = l * Math.sqrt(ln.eps_eff) / C0;
  const T = (f: number) => { // |S21|^2 by impedance recursion with complex numbers [re, im]
    const w = 2 * Math.PI * f, mul = (a: Any, b: Any) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], add = (a: Any, b: Any) => [a[0] + b[0], a[1] + b[1]];
    const al = Math.PI / (2 * QINT), th = w * tau; // al: attenuation over the length, Q_int = pi / (2 al)
    const ch = [Math.cosh(al) * Math.cos(th), Math.sinh(al) * Math.sin(th)], sh = [Math.sinh(al) * Math.cos(th), Math.cosh(al) * Math.sin(th)];
    const mm = (P: Any, Q: Any) => [[add(mul(P[0][0], Q[0][0]), mul(P[0][1], Q[1][0])), add(mul(P[0][0], Q[0][1]), mul(P[0][1], Q[1][1]))], [add(mul(P[1][0], Q[0][0]), mul(P[1][1], Q[1][0])), add(mul(P[1][0], Q[0][1]), mul(P[1][1], Q[1][1]))]];
    const I = [1, 0], O = [0, 0], S = [[I, [0, -1 / (w * Cc)]], [O, I]], Y = [[I, O], [[0, w * Cg], I]], M = [[ch, sh.map((v) => v * Z)], [sh.map((v) => v / Z), ch]];
    const A = mm(mm(mm(mm(S, Y), M), Y), S), d = [0, 1].map((i) => A[0][0][i] + A[0][1][i] / RL + A[1][0][i] * RL + A[1][1][i]) as [number, number];
    return 4 / (d[0] ** 2 + d[1] ** 2);
  };
  let a = 0.8 / (2 * tau), b = 1.02 / (2 * tau), f0 = 0;
  for (let it = 0; it < 12; it++) { const n = 4000; let best = -1; for (let i = 0; i <= n; i++) { const f = a + (b - a) * i / n, v = T(f); if (v > best) { best = v; f0 = f; } } const d = (b - a) / 100; a = f0 - d; b = f0 + d; }
  const half = T(f0) / 2, edge = (s: number) => { let st = f0 * 1e-7, x = 0; while (T(f0 + s * st) > half) { x = st; st *= 2; } for (let i = 0; i < 60; i++) { const m = (x + st) / 2; if (T(f0 + s * m) > half) x = m; else st = m; } return st; };
  return { Q: f0 / (edge(1) + edge(-1)), f_GHz: f0 / 1e9 };
}
/** Accepted capacitance: 3D value times (converged section / section on the same x-z grid). */
async function coupler(N: number, level: number, o: Any = {}) {
  const f = await fingers(N, level, 'full', o), s = await fingers(N, level, 'section', o), r = await fingers(N, 4, 'section', o);
  const k = r.Cm / s.Cm;
  return { pairs: N, level, C_raw_fF: f.Cm * 1e15, section_factor: k, Cc_fF: f.Cm * k * 1e15, Cg_fF: f.Cg! * 1e15, section_fF_per_um: r.Cm * 1e15, matrix_fF: f.C.map((x) => x * 1e15), dof: f.dof, grid: f.grid, ms: f.ms };
}
const say = (x: Any) => { console.log(JSON.stringify(x)); return x; };
// complete elliptic integral ratio K(k)/K(k') by the arithmetic-geometric mean
const agm = (a: number, b: number) => { for (let i = 0; i < 40; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)]; return a; };
const KK = (k: number) => agm(1, k) / agm(1, Math.sqrt(1 - k * k)); // K(k) = pi / (2 agm(1, k'))

const stage = process.argv[2];
if (stage === 'known') {
  const s: Any[] = [];
  const spec: Any = parseYaml(readFileSync(HERE + 'setup-line.yaml', 'utf8')).data;
  // zero-thickness line on a uniform half space: same mesh rules, metal as sheets, oxide permittivity = silicon, no air below
  spec.geometry.features = [
    { id: 'as', type: 'rect', settings: { size: ['w/2', 'R'], center: ['w/4', 'R/2'] } }, { id: 'ag', type: 'rect', settings: { size: ['s', 'R'], center: ['w/2 + s/2', 'R/2'] } },
    { id: 'gg', type: 'rect', settings: { size: ['R - w/2 - s', 'R'], center: ['(R + w/2 + s)/2', 'R/2'] } }, { id: 'sub', type: 'rect', settings: { size: ['R', 'R'], center: ['R/2', '-R/2'] } }];
  spec.materials = [{ id: 'air', override: { eps_r: 1 }, select: ['dom:as', 'dom:ag', 'dom:gg'] }, { id: 'silicon', override: { eps_r: 'eps_si' }, select: ['dom:sub'] }];
  spec.physics[0].select = ['dom:as', 'dom:ag', 'dom:gg', 'dom:sub'];
  spec.physics[0].bcs = [{ id: 'signal', type: 'terminal', select: ['bnd:as.bottom'] }, { id: 'grounds', type: 'ground', select: ['bnd:gg.bottom'] }];
  spec.mesh.refine = [{ select: ['bnd:as.bottom', 'bnd:ag.bottom'], h: '0.05 um' }];
  const exact = 2 * EPS0 * 12.6 * KK(10 / 23.2);
  for (const level of [0, 1]) { const r: Any = await (registry as Any).electrostatics.run(await prepareRun({ spec, hFactor: 2 ** -level } as Any)); const C = 2 * r.scalars.C_per_m.value; s.push(say({ test: 'line on half space', level, C_pF_per_m: C * 1e12, exact_pF_per_m: exact * 1e12, error: C / exact - 1, dof: r.stats.dof })); }
  for (const level of [0, 1, 2, 3, 4]) s.push(say({ test: 'infinite comb, sheets, half space 11.6', level, error: await combTest(level, 11.6) }));
  save('results-known.json', { rows: s });
} else if (stage === 'freeze') {
  if (existsSync(HERE + 'frozen.json')) throw new Error('already frozen');
  const R = (f: string) => createHash('sha256').update(readFileSync(HERE + f)).digest('hex');
  writeFileSync(HERE + 'frozen.json', JSON.stringify({ frozen_at: new Date().toISOString(), sha256: Object.fromEntries(['setup-line.yaml', 'fingers.ts', 'run.ts', 'RULES.md', '../blind/goppl2008-cpw-resonator-frequency.yaml', '../blind/goppl2008-finger-capacitor-q.yaml'].map((f) => [f, R(f)])) }, null, 1) + '\n');
} else if (stage === 'line') {
  save('results-line.json', { lengths_mm: LEN, base: say(await line()) });
} else if (stage === 'fingers') {
  const ln = load('results-line.json').base, rows: Any[] = [];
  for (const N of PAIRS) { const c = await coupler(N, 1); rows.push(say({ ...c, Q: loadedQ(c.Cc_fF * 1e-15, ln), Q_distributed: lineQ(c.Cc_fF * 1e-15, ln), Q_distributed_with_Cg: lineQ(c.Cc_fF * 1e-15, ln, c.Cg_fF * 1e-15) })); }
  save('results-fingers.json', { rows });
} else if (stage === 'convergence') {
  const rows: Any[] = [];
  for (const [n, p, l] of [['base', {}, 0], ['half h', {}, 1], ['quarter h', {}, 2], ['window 4 mm', { R: 4 }, 0]] as Any[]) rows.push(say({ part: 'line', case: n, ...await line(p, l) }));
  for (const [N, l] of [[2, 0], [2, 2], [8, 0]] as Array<[number, number]>) rows.push(say({ part: 'fingers', ...await coupler(N, l) }));
  for (const N of [2, 8]) rows.push(say({ part: 'fingers', case: 'window and side ground doubled, stub 200 um', ...await coupler(N, 0, { zwin: 500, side: 200, stub: 200 }) }));
  save('results-convergence.json', { rows });
} else if (stage === 'sensitivity') {
  const rows: Any[] = [];
  const L: Any = { base: {}, 'oxide -50 nm': { tox: 500 }, 'oxide +50 nm': { tox: 600 }, 'w -0.1 um': { w: 9.9 }, 'w +0.1 um': { w: 10.1 }, 's -0.1 um': { s: 6.5 }, 's +0.1 um': { s: 6.7 }, 'silicon 11.45': { eps_si: 11.45 }, 'silicon 11.7': { eps_si: 11.7 }, 'metal 43 nm recessed on all faces (penetration depth, use L only)': { w: 9.914, s: 6.686, tm: 114 }, 'metal 1 nm thick': { tm: 1 } };
  for (const [n, p] of Object.entries(L)) rows.push(say({ part: 'line', case: n, ...await line(p as Any) }));
  const F: Any = { base: {}, 'oxide -50 nm': { tox: 0.5 }, 'oxide +50 nm': { tox: 0.6 }, 'finger -0.1 um, gap +0.1 um': { finger: 3.2, gap: 3.4 }, 'finger +0.1 um, gap -0.1 um': { finger: 3.4, gap: 3.2 }, 'silicon 11.45': { eps_si: 11.45 }, 'silicon 11.7': { eps_si: 11.7 }, 'ground distance -30 %': { kGround: 0.462 }, 'ground distance +30 %': { kGround: 0.858 }, 'end gap 2 um': { end: 2 }, 'end gap 5 um': { end: 5 }, 'spine 20 um': { spine: 20 } };
  const ln = load('results-line.json').base;
  for (const N of [2, 8]) { let b = 0, q = 0; for (const [n, o] of Object.entries(F)) { const f = await fingers(N, 0, 'full', o as Any), c = f.Cm * 1e15; if (n === 'base') { b = c; q = loadedQ(c * 1e-15, ln).Q; } rows.push(say({ part: 'fingers', pairs: N, case: n, dCc: c / b - 1, dQ: loadedQ(c * 1e-15, ln).Q / q - 1, Cg_fF: f.Cg! * 1e15 })); } }
  save('results-sensitivity.json', { rows });
} else if (stage === 'formulas') {
  const w = 10e-6, s = 6.6e-6, k0 = w / (w + 2 * s), q = (h: number) => KK(Math.sinh(Math.PI * w / 4 / h) / Math.sinh(Math.PI * (w + 2 * s) / 4 / h)) / KK(k0) / 2;
  const h = 500.55e-6, ox = 0.55e-6, eps = (e: number) => ({ eps_eff: e, f_GHz: LEN.map((l) => C0 / (2 * l * 1e-3 * Math.sqrt(e)) / 1e9) });
  const line_ = { half_space_no_oxide: eps(6.3), partial_capacitance_with_oxide: eps(1 + q(h) * 10.6 + q(ox) * (3.78 - 11.6)) };
  // Igreja and Dias 2004 interdigital capacitor, half spaces 1 and eps_s, equal width and gap; end-to-end length = overlap
  const ln = load('results-line.json').base, eta = 0.5, kI = Math.sin(Math.PI * eta / 2), kE = 2 * Math.sqrt(eta) / (1 + eta), L = 96.7e-6;
  const idc = (e: number, N: number) => { const n = 2 * N, CI = EPS0 * (1 + e) * L * KK(kI), CE = EPS0 * (1 + e) * L * KK(kE); return n > 3 ? (n - 3) * CI / 2 + 2 * CI * CE / (CI + CE) : NaN; };
  const f = PAIRS.map((N) => ({ pairs: N, silicon_half_space_fF: idc(11.6, N) * 1e15, Q: loadedQ(idc(11.6, N), ln).Q }));
  save('results-formulas.json', { line: line_, fingers: f }); console.log(JSON.stringify({ line_, f }));
} else throw new Error('stage?');
