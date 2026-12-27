// Repeats the run. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/guo1990/run.ts <stage>
// stages: constants | exact | freeze | base | convergence | sens-rod | sens-disc
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { boxMesh, makeMesh } from '../../../../../packages/physics/src/common/mesh.ts';
import { solvePiezo } from '../../../../../packages/physics/src/coupled/piezo.ts';
import { piezoMatrix, stiffnessMatrix } from '../../../../../packages/physics/src/coupled/tensors.ts';
import { setEigenCheckDefault, setEigenCheckListener, type EigenCheck } from '../../../../../packages/physics/src/common/eigen.ts';
import { defaultRule, gatherX, physGrad, shapeTable } from '../../../../../packages/physics/src/common/lagrange.ts';

type Any = any;
const here = new URL('./', import.meta.url), root = new URL('../../../../../', import.meta.url);
const save = (f: string, d: unknown) => writeFileSync(new URL(f, here), JSON.stringify(d, null, 1) + '\n');
const setup = JSON.parse(readFileSync(new URL('setup.json', here), 'utf8')) as Any;
const EPS0 = 8.8541878128e-12, TAU = 2 * Math.PI, t00 = performance.now();
const rss = () => Math.round(process.resourceUsage().maxRSS / 1024);   // peak resident memory of the whole process, MiB
export type K = Record<'C11' | 'C12' | 'C13' | 'C33' | 'C44' | 'e31' | 'e33' | 'e15' | 'eps11r' | 'eps33r' | 'rho' | 'Qm', number>;
const base = setup.constants as K;
const material = (k: K) => ({ rho: k.rho, C: stiffnessMatrix('hexagonal-6mm', k), e: piezoMatrix('hexagonal-6mm', k), eps: [[k.eps11r * EPS0, 0, 0], [0, k.eps11r * EPS0, 0], [0, 0, k.eps33r * EPS0]] });

// ---------------------------------------------------------------- formulas
function solve(A: number[][], b: number[]): number[] {
  const n = b.length, M = A.map((r, i) => [...r, b[i]!]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i; j < n; j++) if (Math.abs(M[j]![i]!) > Math.abs(M[p]![i]!)) p = j; [M[i], M[p]] = [M[p]!, M[i]!]; for (let j = 0; j < n; j++) if (j !== i) { const f = M[j]![i]! / M[i]![i]!; for (let c = i; c <= n; c++) M[j]![c]! -= f * M[i]![c]!; } }
  return M.map((r, i) => r[n]! / r[i]!);
}
function derived(k: K) {
  const C = [[k.C11, k.C12, k.C13], [k.C12, k.C11, k.C13], [k.C13, k.C13, k.C33]], s1 = solve(C, [1, 0, 0]), s3 = solve(C, [0, 0, 1]);
  const s11 = s1[0]!, s12 = s1[1]!, s33 = s3[2]!, d = solve(C, [k.e31, k.e31, k.e33]), d31 = d[0]!, d33 = d[2]!, d15 = k.e15 / k.C44;
  const eS = k.eps33r * EPS0, eT = eS + 2 * d31 * k.e31 + d33 * k.e33, cD = k.C33 + k.e33 ** 2 / eS;
  return { s11E: s11, s33E: s33, d31, d33, d15, eps33T_r: eT / EPS0, eps11T_r: k.eps11r + (d15 * k.e15) / EPS0, kp: Math.sqrt((2 * d31 ** 2) / (eT * (s11 + s12))), k31: Math.abs(d31) / Math.sqrt(eT * s11), k33: d33 / Math.sqrt(eT * s33), kt: Math.sqrt(k.e33 ** 2 / (eS * cD)), vD_thickness: Math.sqrt(cD / k.rho), s33D: s33 - d33 ** 2 / eT };
}
const bisect = (f: (x: number) => number, a: number, b: number) => { const s = Math.sign(f(a)); for (let i = 0; i < 100; i++) { const m = (a + b) / 2; if (Math.sign(f(m)) === s) a = m; else b = m; } return (a + b) / 2; };
/** X cos X-type short-circuit roots: tan X = X / k^2, X = w t / (2 v) */
const tanRoot = (k2: number, j: number) => bisect((x) => k2 * Math.sin(x) - x * Math.cos(x), j * Math.PI + (j === 0 ? 1e-6 : 0), (j + 0.5) * Math.PI);
const J = (n: number, x: number) => { let s = 0; const N = 400; for (let i = 0; i < N; i++) { const t = (Math.PI * (i + 0.5)) / N; s += Math.cos(n * t - x * Math.sin(t)); } return s / N; };
/** exact plane-stress radial modes of a thin disc, electrodes short-circuited: frequency and kappa */
function thinDisc(k: K, R: number, t: number, n: number) {
  const c11 = k.C11 - k.C13 ** 2 / k.C33, c12 = k.C12 - k.C13 ** 2 / k.C33, nu = c12 / c11, e = k.e31 - (k.C13 * k.e33) / k.C33, v = Math.sqrt(c11 / k.rho), g = (x: number) => x * J(0, x) - (1 - nu) * J(1, x), out: Array<{ f: number; kappa: number }> = [];
  for (let x = 0.5; out.length < n; x += 0.1) if (g(x) * g(x + 0.1) < 0) {
    const X = bisect(g, x, x + 0.1), w = (X * v) / R, I = 0.5 * (J(1, X) ** 2 - J(0, X) * J(2, X));   // integral_0^1 J1^2(X s) s ds
    const A2 = 1 / (TAU * k.rho * t * R * R * I), Q2 = (TAU * R * e * J(1, X)) ** 2 * A2, CS = (k.eps33r * EPS0 * Math.PI * R * R) / t;
    out.push({ f: w / TAU, kappa: Q2 / (w * w * CS) });
  }
  return out;
}
const plateShort = (k: K, t: number, j = 0) => { const d = derived(k); return (tanRoot(d.kt ** 2, j) * d.vD_thickness) / (Math.PI * t); };
/** bar with end electrodes, field along the length: odd modes from tan X = X / k33^2, even modes n vD / 2L */
function bar(k: K, L: number, n: number) { const d = derived(k), v = 1 / Math.sqrt(k.rho * d.s33D); return Array.from({ length: n }, (_, i) => (i % 2 ? ((i + 1) * v) / (2 * L) : (tanRoot(d.k33 ** 2, i / 2) * v) / (Math.PI * L))); }
/** smallest kappa for which one resonance of quality factor Q gives a local minimum of |Z| */
function kappaMin(Q: number) {
  const has = (ka: number) => { let prev = Infinity; for (let x = 0.9; x < 1.1; x += 2e-5) { const a = 1 - x * x, b = x / Q, m = a * a + b * b, re = 1 + (ka * a) / m, im = (-ka * b) / m, z = 1 / (x * Math.hypot(re, im)); if (z > prev) return true; prev = z; } return false; };
  let a = 1e-7, b = 0.1; for (let i = 0; i < 50; i++) { const m = Math.sqrt(a * b); if (has(m)) b = m; else a = m; } return b;
}
const KMIN = kappaMin(base.Qm);

// ---------------------------------------------------------------- mesh: quarter cylinder from the engine's box mesh
interface Msh { nr: number; nt: number; nz: number }
function quarter(R: number, z0: number, z1: number, q: Msh): Any {
  const b = boxMesh({ x: [0, q.nr], y: [0, q.nt], z: [0, q.nz], nx: q.nr, ny: q.nt, nz: q.nz, cell: 'tet10' }) as Any, n0 = b.nodes.length / 3;
  const rep = (v: number) => (b.nodes[3 * v] === 0 ? v - Math.round(2 * b.nodes[3 * v + 1]) * (2 * q.nr + 1) : v);   // axis nodes merged onto the angle-0 node
  const E = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]], F = [[0, 1], [1, 2], [2, 0]];
  const fix = (c: number[], nc: number, ed: number[][]): number[] | null => {
    const r = c.map(rep); if (new Set(r.slice(0, nc)).size < nc) return null;
    ed.forEach(([i, j], m) => {   // an edge from the axis is a straight radius at the angle of its outer end
      const a = c[i!]!, d = c[j!]!, ra = b.nodes[3 * a] === 0, rd = b.nodes[3 * d] === 0; if (ra === rd) return;
      const mid = c[nc + m]!, dy = Math.round(2 * (b.nodes[3 * (ra ? d : a) + 1] - b.nodes[3 * mid + 1])); r[nc + m] = mid + dy * (2 * q.nr + 1);
    });
    return r;
  };
  const cells: number[] = [], fc: number[] = [], fb: number[] = [];
  for (let e = 0; e < b.cells.conn.length; e += 10) { const c = fix(Array.from(b.cells.conn.slice(e, e + 10)), 4, E); if (c) cells.push(...c); }
  for (let e = 0; e < b.facets.conn.length; e += 6) { const s = b.facets.boundary[e / 6]; if (s === 0) continue; const c = fix(Array.from(b.facets.conn.slice(e, e + 6)), 3, F); if (c) { fc.push(...c); fb.push(s); } }
  const id = new Int32Array(n0).fill(-1); let n = 0; for (const v of cells) if (id[v]! < 0) id[v] = n++;
  const nodes = new Float64Array(3 * n), pol: Array<{ r: number; th: number; key: string; wt: number }> = new Array(n);
  for (let v = 0; v < n0; v++) { const i = id[v]!; if (i < 0) continue; const ir = b.nodes[3 * v], it = b.nodes[3 * v + 1], iz = b.nodes[3 * v + 2], r = (R * ir) / q.nr, th = (Math.PI / 2 * it) / q.nt; nodes[3 * i] = it === q.nt ? 0 : r * Math.cos(th); nodes[3 * i + 1] = it === 0 ? 0 : r * Math.sin(th); nodes[3 * i + 2] = z0 + ((z1 - z0) * iz) / q.nz; pol[i] = { r, th, key: `${ir},${iz}`, wt: it === 0 || it === q.nt ? 0.5 : 1 }; }
  const ids = Int32Array.from(cells, (v) => id[v]!);
  const m = makeMesh({ dim: 3, nodes, cells: { type: 'tet10', conn: ids, domain: new Int32Array(ids.length / 10) }, facets: { type: 'tri6', conn: Int32Array.from(fc, (v) => id[v]!), boundary: Int32Array.from(fb) }, entities: { domains: [{ id: 'dom:b' }], boundaries: ['axis', 'side', 'y0', 'x0', 'bottom', 'top'].map((s) => ({ id: `bnd:${s}` })) } } as Any) as Any;
  m.pol = pol; return m;
}
/** the engine's roller fixes the normal displacement of a coordinate plane */
type Parity = 'ext' | 'flex' | 'full';
function problem(m: Any, k: K, par: Parity, study: Any): Any {
  const nc = m.cells.conn.length / 10, one = () => new Uint8Array(nc).fill(1), roll = (s: string) => ({ type: 'roller', select: [`bnd:${s}`] });
  return { mesh: m, model: '3d', solid: one(), dielectric: one(), matOf: new Int32Array(nc), mats: [material(k)], solidBcs: [roll('y0'), roll('x0'), ...(par === 'ext' ? [roll('bottom')] : par === 'flex' ? [0, 1].map((c) => ({ type: 'displacement', select: ['bnd:bottom'], component: c, value: 0 })) : [])], ground: par === 'flex' ? ['bnd:top'] : ['bnd:bottom', 'bnd:top'], potentials: [], floating: [], study };
}
/** integral over the model of e31 (Sxx + Syy) + e33 Szz */
function chargeRow(m: Any, k: K): Float64Array {
  const w = new Float64Array(m.nodes.length), r = defaultRule('tet10', 4), t = shapeTable('tet10', r), X = new Float64Array(30), G = new Float64Array(30);
  for (let e = 0; e < m.cells.conn.length / 10; e++) { gatherX(m.nodes, 3, m.cells.conn, e, 10, X); for (let q = 0; q < r.n; q++) { const d = physGrad(t, q, X, 3, G) * r.wts[q]!; for (let a = 0; a < 10; a++) { const v = 3 * m.cells.conn[10 * e + a]; w[v]! += k.e31 * G[3 * a]! * d; w[v + 1]! += k.e31 * G[3 * a + 1]! * d; w[v + 2]! += k.e33 * G[3 * a + 2]! * d; } } }
  return w;
}
function axiShare(m: Any, u: Float64Array): number {
  const g = new Map<string, [number, number, number, number, number]>(); 
  m.pol.forEach((p: Any, i: number) => { const x = u[3 * i]!, y = u[3 * i + 1]!, z = u[3 * i + 2]!, c = Math.cos(p.th), s = Math.sin(p.th), ur = c * x + s * y; let a = g.get(p.key); if (!a) { a = [0, 0, 0, 0, p.r]; g.set(p.key, a); } a[0] += p.wt; a[1] += p.wt * ur; a[2] += p.wt * z; a[3] += p.wt * (x * x + y * y + z * z); });
  let num = 0, den = 0; for (const [w, a, b, c, r] of g.values()) { num += (r * (a * a + b * b)) / (w * w); den += (r * c) / w; } return num / den;
}
interface Mode { f: number; kappa: number; keff: number; Q2: number; axi: number; parity: Parity }
interface Run { modes: Mode[]; total: number; dof: number; checks: string[]; residual: number; s: number; rssMiB: number }
setEigenCheckDefault('inertia');
/** every eigenfrequency from 0 to fmax; windows overlap and each window must pass the solver's inertia count */
async function spectrum(R: number, L: number, fmax: number, q: Msh, k: K, par: Parity, want = 30): Promise<Run> {
  const t0 = performance.now(), m = quarter(R, par === 'full' ? 0 : 0, par === 'full' ? L : L / 2, q), w = chargeRow(m, k), CS = (k.eps33r * EPS0 * Math.PI * R * R) / L, scale = (par === 'full' ? 4 : 8);
  const modes: Mode[] = [], checks: string[] = [], end = (TAU * fmax) ** 2; let reach = -1, total = 0, dof = 0, residual = 0, sigma = (TAU * fmax * 0.12) ** 2, half = 0;
  while (reach < end) {
    let ck: EigenCheck | null = null as Any; setEigenCheckListener((c) => { ck = c; });
    const s = await solvePiezo(problem(m, k, par, { kind: 'eigen', nModes: want, shiftHz: Math.sqrt(sigma) / TAU })) as Any, iv = ck!.intervals, lo = Math.min(...iv.map((v) => v.lo), sigma), hi = Math.max(...iv.map((v) => v.hi), sigma);
    half = hi - sigma;
    if (ck!.status !== 'pass' && ck!.status !== 'retried') throw new Error(`window ${Math.sqrt(sigma) / TAU}: ${ck!.status} ${ck!.reason}`);
    if (reach >= 0 ? lo > reach : lo > 0) { sigma = reach >= 0 ? (reach + sigma) / 2 : sigma / 2; continue; }   // gap: closer shift
    checks.push(ck!.status); dof = s.stats.dof;
    const us = s.fields.filter((x: Any) => x.name === 'u'), fs = s.steps.values as Float64Array;
    fs.forEach((f, i) => { const l = (TAU * f) ** 2 * Math.sign(f || 1); if (l <= reach || l > hi || f > fmax) return; total++; if (f > 1) residual = Math.max(residual, s.detail.eigResidual[i]); const axi = axiShare(m, us[i].data); if (axi < 0.01) return; let c = 0; const u = us[i].data; for (let j = 0; j < u.length; j++) c += w[j]! * u[j]!; const Q2 = par === 'flex' ? 0 : scale * (c / L) ** 2, kappa = f > 1 ? Q2 / ((TAU * f) ** 2 * CS) : 0; modes.push({ f, kappa, keff: Math.sqrt(kappa / (1 + kappa)), Q2, axi, parity: par }); });
    reach = hi; sigma = hi + 0.8 * half;
  }
  return { modes, total, dof, checks, residual, s: +((performance.now() - t0) / 1000).toFixed(1), rssMiB: rss() };
}
const info = (r: Run) => ({ dof: r.dof, modes_in_model: r.total, windows: r.checks.length, inertia_checks: [...new Set(r.checks)].join(' '), max_residual: r.residual, seconds: r.s, peak_rss_MiB: r.rssMiB });
const excited = (r: Mode[], kmin = KMIN) => r.filter((m) => m.axi > 0.5 && m.kappa >= kmin).sort((a, b) => a.f - b.f);
const thick = (r: Mode[], k: K, t: number, key: 'kappa' | 'Q2' = 'kappa') => excited(r).filter((m) => m.f > 0.5 * plateShort(k, t)).reduce((a, b) => (b[key] > a[key] ? b : a));
const kHz = (m: Mode) => +(m.f / 1e3).toFixed(3);

const stage = process.argv[2], rod = setup.rod, disc = setup.disc;
if (stage === 'constants') {
  const d = derived(base), out = { ...d, kappa_min: KMIN, keff_min: Math.sqrt(KMIN / (1 + KMIN)), listed_eps33T_r: 1700, listed_eps11T_r: 1730, listed_vD: 4350, C66_isotropy: (base.C11 - base.C12) / 2, C66_listed: 22.6e9 };
  save('results-constants.json', out); console.log(out);
} else if (stage === 'exact') {
  const out: Any = { run_at: new Date().toISOString() };
  // thin disc, same radius and in-plane mesh as the real disc, thickness 0.1 mm and 0.05 mm
  for (const t of [1e-4, 5e-5]) { const ex = thinDisc(base, disc.radius, t, 11), r = await spectrum(disc.radius, t, ex[10]!.f * 1.02, { ...disc.mesh, nz: 1 }, base, 'ext'), e = excited(r.modes, 0); const rows = ex.map((x, i) => { const m = e.reduce((a, b) => (Math.abs(b.f - x.f) < Math.abs(a.f - x.f) ? b : a)); return { n: i + 1, exact_kHz: x.f / 1e3, engine_kHz: m.f / 1e3, rel: m.f / x.f - 1, kappa_exact: x.kappa, kappa_engine: m.kappa, kappa_rel: m.kappa / x.kappa - 1, axi: m.axi }; }); out[`thin_disc_${t * 1e3}mm`] = { axisymmetric_modes_found: e.length, max_rel_frequency: Math.max(...rows.map((x) => Math.abs(x.rel))), max_rel_kappa: Math.max(...rows.map((x) => Math.abs(x.kappa_rel))), rows, ...info(r) }; console.log(t, out[`thin_disc_${t * 1e3}mm`]); }
  // laterally clamped plate, short circuit: column with zero normal displacement on its four sides
  const t = disc.length, d = derived(base), b = boxMesh({ x: [0, 1e-4], y: [0, 1e-4], z: [0, t], nx: 1, ny: 1, nz: 16, cell: 'tet10' }) as Any, nc = b.cells.conn.length / 10, one = () => new Uint8Array(nc).fill(1);
  const s = await solvePiezo({ mesh: b, model: '3d', solid: one(), dielectric: one(), matOf: new Int32Array(nc), mats: [material(base)], solidBcs: ['xmin', 'xmax', 'ymin', 'ymax'].flatMap((x) => [0, 1].map((component) => ({ type: 'displacement', select: [`bnd:box.${x}`], component, value: 0 }))), ground: ['bnd:box.zmin', 'bnd:box.zmax'], potentials: [], floating: [], study: { kind: 'eigen', nModes: 5 } } as Any) as Any;
  const exact = [0, plateShort(base, t), (2 * d.vD_thickness) / (2 * t), plateShort(base, t, 1)], got = Array.from(s.steps.values as Float64Array).slice(0, 4);
  out.plate_short = { exact_kHz: exact.map((x) => x / 1e3), engine_kHz: got.map((x) => x / 1e3), rel: got.slice(1).map((x, i) => x / exact[i + 1]! - 1) }; console.log(out.plate_short);
  save('results-exact.json', out);
} else if (stage === 'freeze') {
  if (existsSync(new URL('frozen.json', here))) throw new Error('frozen.json exists');
  const h = (u: URL) => createHash('sha256').update(readFileSync(u)).digest('hex'), o: Any = {};
  for (const f of ['setup.json', 'run.ts']) o[f] = h(new URL(f, here));
  for (const f of ['runs/blind/guo1990-pzt5a-rod-modes.yaml', 'runs/blind/guo1990-pzt5a-disc-radial-modes.yaml', 'M3/observations/pzt-5a.csv']) o[f] = h(new URL(`DevLog/research/paper-pool/${f}`, root));
  save('frozen.json', { frozen_at: new Date().toISOString(), sha256: o }); console.log(o);
} else if (stage === 'base') {
  const out: Any = { run_at: new Date().toISOString(), kappa_min: KMIN, keff_min: Math.sqrt(KMIN / (1 + KMIN)) };
  for (const [name, g] of [['rod', rod], ['disc', disc]] as Array<[string, Any]>) {
    const e = await spectrum(g.radius, g.length, g.fmax, g.mesh, base, 'ext'), x = await spectrum(g.radius, g.length, g.fmax, g.mesh, base, 'flex'), ex = excited(e.modes), num = new Map(ex.map((m, i) => [m, i + 1]));
    const all = [...e.modes, ...x.modes].sort((a, b) => a.f - b.f);
    writeFileSync(new URL(`modes-${name}.csv`, here), 'number_excited,f_kHz,keff,kappa,Qm2,axisymmetric_share,parity,flag\n' + all.map((m) => [num.get(m) ?? '', (m.f / 1e3).toFixed(3), m.keff.toFixed(5), m.kappa.toExponential(3), m.Q2.toExponential(4), m.axi.toFixed(4), m.parity === 'ext' ? 'extensional' : 'flexural', m.f < 1 ? 'rigid' : m.axi < 0.99 ? 'mixed' : ''].join(',')).join('\n') + '\n');
    const at = (c: number) => excited(e.modes, KMIN * c).map(kHz);
    out[name] = { excited: ex.map((m, i) => ({ n: i + 1, f_kHz: kHz(m), keff: +m.keff.toFixed(4), Qm2: m.Q2, axi: +m.axi.toFixed(3) })), numbering_threshold_div10_kHz: at(0.1), numbering_threshold_x10_kHz: at(10), sum_kappa: ex.reduce((s, m) => s + m.kappa, 0), extensional: info(e), flexural: info(x) };
    if (name === 'disc') { const a = thick(e.modes, base, g.length), b = thick(e.modes, base, g.length, 'Q2'); out.disc.thickness_mode = { largest_keff_kHz: kHz(a), keff: a.keff, largest_Qm2_kHz: kHz(b) }; out.disc.formula_thin_disc_kHz = thinDisc(base, g.radius, g.length, 11).map((m) => +(m.f / 1e3).toFixed(3)); out.disc.formula_plate_short_kHz = plateShort(base, g.length) / 1e3; } else out.rod.formula_bar_kHz = bar(base, g.length, 5).map((f) => +(f / 1e3).toFixed(3));
    console.log(name, JSON.stringify(out[name], null, 1));
  }
  save(existsSync(new URL('first-result.json', here)) ? 'results-base.json' : 'first-result.json', out);
} else if (stage === 'convergence' || stage === 'sens-rod' || stage === 'sens-disc') {
  // resumable: finished rows are kept, one new row per process (fresh memory); guard.py repeats the command until it prints "complete"
  const file = `results-${stage}.json`, rows: Any[] = existsSync(new URL(file, here)) ? JSON.parse(readFileSync(new URL(file, here), 'utf8')).rows : [];
  let open = 0, did = false;
  const skip = process.argv.slice(3);   // rows stopped by the memory guard
  const one = async (label: string, g: Any, fmax: number, q: Msh, k: K, par: Parity) => {
    if (rows.some((r) => r.case === label)) return;
    if (skip.includes(label)) return;
    if (did) { open++; return; }
    did = true;
    const r = await spectrum(g.radius, g.length, fmax, q, k, par), ex = excited(r.modes);
    rows.push({ case: label, mesh: q, excited_kHz: ex.map(kHz), keff: ex.map((m) => +m.keff.toFixed(4)), axi: ex.map((m) => +m.axi.toFixed(3)), ...(g === disc ? { thickness_mode_kHz: kHz(thick(r.modes, k, g.length)) } : {}), ...info(r) });
    save(file, { run_at: new Date().toISOString(), rows }); console.log(label, r.s, 's', r.rssMiB, 'MiB');
  };
  if (stage === 'convergence') {
    for (const q of [{ nr: 3, nt: 6, nz: 6 }, { nr: 6, nt: 6, nz: 12 }, { nr: 10, nt: 10, nz: 20 }]) await one(`rod ${q.nr} x ${q.nt} x ${q.nz}`, rod, rod.fmax, q, base, 'ext');
    await one('rod full height 6 x 6 x 24', rod, rod.fmax, { nr: 6, nt: 6, nz: 24 }, base, 'full');
    for (const q of [{ nr: 32, nt: 6, nz: 2 }, { nr: 48, nt: 4, nz: 2 }, { nr: 48, nt: 6, nz: 2 }, { nr: 48, nt: 10, nz: 2 }, { nr: 72, nt: 6, nz: 3 }]) await one(`disc ${q.nr} x ${q.nt} x ${q.nz}`, disc, disc.fmax, q, base, 'ext');
  } else {
    const g = stage === 'sens-rod' ? rod : disc, q = stage === 'sens-rod' ? rod.mesh : { nr: 32, nt: 6, nz: 2 }, fm = stage === 'sens-rod' ? 700e3 : 1050e3;
    await one('base', g, fm, q, base, 'ext');
    for (const p of ['C11', 'C12', 'C13', 'C33', 'C44', 'e31', 'e33', 'e15', 'eps11r', 'eps33r', 'rho'] as const) for (const f of [0.95, 1.05]) await one(`${p} ${f < 1 ? '-5' : '+5'} %`, g, fm, q, { ...base, [p]: base[p] * f }, 'ext');
  }
  console.log(open ? `${open} rows left: repeat the command` : 'complete');
} else throw new Error('stage: constants | exact | freeze | base | convergence | sens-rod | sens-disc');
console.log(`total ${((performance.now() - t00) / 1000).toFixed(1)} s, peak resident memory ${rss()} MiB`);
