// Blind prediction of glass-core warpage. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/godbole2026/run.ts [first|full]
// first: baseline on the 5 mm mesh -> first-result.json. full: meshes and one-at-a-time changes -> results.json, results.csv.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';

const here = new URL('./', import.meta.url);
const read = (f: string) => readFileSync(new URL(f, here), 'utf8');
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const setupText = read('setup.yaml'), asmText = read('assumptions.yaml');
const base = parseYaml(setupText).data as any, asm = parseYaml(asmText).data as any;
const B = asm.baseline, t00 = performance.now();
const log = (s: string) => console.log(`${new Date().toISOString()} ${s}`);
const notes = new Set<string>();
type P = { t_d: number; t_c: number; T_d_C: number; T_c_C: number; T_room_C: number; coverage: number; cu_stress_MPa?: number };
const P0: P = { t_d: base.params.t_d.value, t_c: base.params.t_c.value, T_d_C: B.T_d_C, T_c_C: B.T_c_C, T_room_C: B.T_room_C, coverage: B.coverage };
const N = 5;
// The frozen list also had 2.5 mm; stopped (about 6 GB). Replaced by 20 mm and by a doubled layer count through the thickness.
const LEVELS: [number, number][] = [[20, 1], [10, 1], [5, 1], [10, 2]], H_SENS = 10;

// free strain relative to glass, integrated from 25 C
const rel = (m: 'abf' | 'copper', T: number) => m === 'copper' ? (B.a_cu_ppm - B.a_glass_ppm) * 1e-6 * (T - 25)
  : 1e-6 * ((B.a_abf_low_ppm - B.a_glass_ppm) * (Math.min(T, B.T_break_C) - 25) + (B.a_abf_high_ppm - B.a_glass_ppm) * Math.max(0, T - B.T_break_C));

type Resp = Map<string, number>;           // "x,y" in um -> u_z (m) on the glass bottom
const cache = new Map<string, { r: Resp; dof: number; ms: number }>();
const matOf = (l: string) => l === 'glass' ? 'glass' : l[0] === 'd' ? 'abf' : 'copper';
async function solve(nl: number, alpha: Record<string, number>, p: P, h: number, zf = 1) {
  const key = JSON.stringify([nl, alpha, p.t_d, p.t_c, p.coverage, h, zf]);
  const hit = cache.get(key); if (hit) return hit;
  const s = structuredClone(base);
  s.params.t_d.value = p.t_d; s.params.t_c.value = p.t_c;
  s.mesh.size.hmax = { value: h, unit: 'mm' };
  const ex = s.geometry.features[1].settings; ex.layers = ex.layers.slice(0, 1 + nl).map((l: any) => ({ ...l, nz: l.nz * zf }));
  const ids = ex.layers.map((l: any) => l.id);
  s.materials = s.materials.map((m: any) => ({ ...m, select: m.select.filter((x: string) => ids.includes(x.split('.')[1])) })).filter((m: any) => m.select.length);
  for (const m of s.materials) { m.override.alpha.value = alpha[m.id] ?? 0; if (m.id === 'copper') m.override.E.value *= p.coverage; }
  const t0 = performance.now();
  const pr = await prepareRun({ spec: s, physicsId: 'solid', studyId: 'std1' });
  const sol = await runStudy(pr) as any;
  for (const n of [...pr.notes, ...(sol.notes ?? [])]) notes.add(n);
  const f = sol.fields.find((q: any) => q.name === 'u' && (q.physics ?? 'solid') === 'solid');
  const X = pr.mesh.nodes as Float64Array, r: Resp = new Map();
  for (let i = 0; i < X.length / 3; i++) if (Math.abs(X[3 * i + 2]!) < 1e-9 && Number.isFinite(f.data[3 * i + 2])) r.set(`${Math.round(X[3 * i]! * 1e6)},${Math.round(X[3 * i + 1]! * 1e6)}`, f.data[3 * i + 2]);
  const out = { r, dof: X.length, ms: Math.round(performance.now() - t0) };
  cache.set(key, out);
  return out;
}
const range = (r: Resp) => { let a = Infinity, b = -Infinity; for (const v of r.values()) { a = Math.min(a, v); b = Math.max(b, v); } return (b - a) * 1e6; };
const at = (r: Resp, x: number, y: number) => r.get(`${x},${y}`)! * 1e6;

// Temperature steps of build-up state n: [layers present, from C, to C]
function steps(n: number, p: P): [number, number, number][] {
  const s: [number, number, number][] = [];
  for (let k = 1; k < n; k++) { s.push([2 * k - 1, p.T_d_C, p.T_c_C]); s.push([2 * k, p.T_c_C, p.T_d_C]); }
  s.push([2 * n - 1, p.T_d_C, p.T_room_C]);
  return s;
}
// strain of a unit run: alpha 10 ppm/K over -100 K
const UNIT = -1e-3;
const cuT = (p: P) => { // stress-free temperature of copper that gives a prescribed room-temperature film stress
  if (!p.cu_stress_MPa) return p;
  const M = 121.3e9 / 0.7; return { ...p, T_c_C: p.T_room_C + (p.cu_stress_MPa * 1e6) / M / ((B.a_cu_ppm - B.a_glass_ppm) * 1e-6) };
};
async function engine(p0: P, h: number, zf = 1) {
  const p = cuT(p0), rows = [];
  let dof = 0;
  const add = (t: Resp, r: Resp, c: number) => { for (const [k, v] of r) t.set(k, (t.get(k) ?? 0) + c * v); };
  for (let n = 1; n <= N; n++) {
    const u: Resp = new Map(), v: Resp = new Map(), by: Record<string, number> = {};
    for (const [nl, a, b] of steps(n, p)) for (const m of (nl > 1 ? ['abf', 'copper'] : ['abf']) as ('abf' | 'copper')[]) {
      const s = await solve(nl, { [m]: 10 }, p, h, zf); dof = Math.max(dof, s.dof);
      add(u, s.r, (rel(m, b) - rel(m, a)) / UNIT);
    }
    for (const m of (n > 1 ? ['abf', 'copper'] : ['abf']) as ('abf' | 'copper')[]) { // every layer on the finished stack
      const s = await solve(2 * n - 1, { [m]: 10 }, p, h, zf), c = (rel(m, p.T_room_C) - rel(m, m === 'abf' ? p.T_d_C : p.T_c_C)) / UNIT;
      add(v, s.r, c); by[m] = range(s.r) * Math.abs(c);
    }
    const mid = at(u, 50000, 0), cor = at(u, 50000, 50000);
    rows.push({ n, range_um: range(u), corner_um: cor, edge_mid_um: mid, finished_stack_range_um: range(v), part_abf_um: by.abf, part_cu_um: by.copper ?? 0 });
  }
  return { h_mm: h, z_factor: zf, dof, rows };
}

// ---- closed forms: multilayer plate, biaxial moduli ----
function inv(a: number[]) { const [p, q, r] = a as [number, number, number], d = p * r - q * q; return [r / d, -q / d, p / d]; }
function plate(nl: number, eps: Record<string, number>, p: P, planeStrain = false) {
  const t = (l: string) => l === 'glass' ? 1.1e-3 : (matOf(l) === 'abf' ? p.t_d : p.t_c) * 1e-6;
  const pr = (l: string) => ({ glass: [77e9, 0.22], abf: [13e9, 0.29], copper: [121.3e9 * p.coverage, 0.3] } as any)[matOf(l)] as [number, number];
  const ls = ['glass', 'd1', 'c1', 'd2', 'c2', 'd3', 'c3', 'd4', 'c4', 'd5'].slice(0, nl + 1);
  let z = 0, A = 0, Bm = 0, D = 0, Nt = 0, Mt = 0, D1 = 0, D2 = 0, Eh = 0;
  for (const l of ls) {
    const [E, nu] = pr(l), h = t(l), M = E / (1 - nu), S = planeStrain ? E / (1 - nu * nu) : M, e = eps[matOf(l)] ?? 0;
    const i1 = h, i2 = ((z + h) ** 2 - z * z) / 2, i3 = ((z + h) ** 3 - z ** 3) / 3;
    A += S * i1; Bm += S * i2; D += S * i3; Nt += M * e * i1; Mt += M * e * i2; D1 += (E / (1 - nu * nu)) * i3; D2 += (nu * E / (1 - nu * nu)) * i3; Eh += E * h; z += h;
  }
  const [, b, d] = inv([A, Bm, D]);
  return { k: -(b! * Nt + d! * Mt), Deff: D - Bm * Bm / A, Eh };   // curvature with d2w/dx2 > 0 when the film shrinks
}
function closed(p0: P) {
  const p = cuT(p0), L = 0.1, out = [];
  for (let n = 1; n <= N; n++) {
    let k = 0, kps = 0;
    for (const [nl, a, b] of steps(n, p)) { const e = { abf: rel('abf', b) - rel('abf', a), copper: rel('copper', b) - rel('copper', a) }; k += plate(nl, e, p).k; kps += plate(nl, e, p, true).k; }
    // Stoney: film forces on bare glass
    const Mg = 77e9 / 0.78, F = n * p.t_d * 1e-6 * (13e9 / 0.71) * (rel('abf', p.T_d_C) - rel('abf', p.T_room_C)) + (n - 1) * p.t_c * 1e-6 * p.coverage * (121.3e9 / 0.7) * (rel('copper', p.T_c_C) - rel('copper', p.T_room_C));
    const kS = 6 * F / (Mg * 1.1e-3 ** 2);
    // large deflection, one-parameter spherical cap: Deff k + Eh beta L^4 k^3 = Deff k0
    const pl = plate(2 * n - 1, {}, p), g = pl.Eh * BETA * L ** 4 / pl.Deff; let q = k; for (let i = 0; i < 50; i++) q -= (q + g * q ** 3 - k) / (1 + 3 * g * q * q);
    out.push({ n, plate_um: k * L * L / 4 * 1e6, stoney_um: kS * L * L / 4 * 1e6, plane_strain_section_um: kps * L * L / 8 * 1e6, plate_large_deflection_um: q * L * L / 4 * 1e6 });
  }
  return out;
}
// Mean deflection of a clamped unit square plate under unit load (Airy function of a free square cap), Ritz polynomials
const BETA = (() => {
  const m = 4, g = 64, xs: number[] = [], ws: number[] = [];
  for (let i = 1; i <= g; i++) { let x = Math.cos(Math.PI * (i - 0.25) / (g + 0.5)), d = 0; for (let it = 0; it < 50; it++) { let a = 1, b = 0; for (let j = 1; j <= g; j++) { const c = b; b = a; a = ((2 * j - 1) * x * b - (j - 1) * c) / j; } d = g * (x * a - b) / (x * x - 1); x -= a / d; } xs.push(x); ws.push(2 / ((1 - x * x) * d * d)); }
  const f = (i: number, x: number) => (1 - x * x) ** 2 * x ** (2 * i);
  const f2 = (i: number, x: number) => { const c: [number, number][] = [[1, 2 * i], [-2, 2 * i + 2], [1, 2 * i + 4]]; return c.reduce((s, [a, e]) => s + (e >= 2 ? a * e * (e - 1) * x ** (e - 2) : 0), 0); };
  const I = (u: (x: number) => number) => xs.reduce((s, x, q) => s + ws[q]! * u(x), 0);
  const n = m * m, K: number[][] = [], F: number[] = [];
  for (let a = 0; a < n; a++) { const i = a % m, j = (a / m) | 0; K.push([]); F.push(I((x) => f(i, x)) * I((x) => f(j, x)));
    for (let b = 0; b < n; b++) { const k = b % m, l = (b / m) | 0; K[a]!.push(I((x) => f2(i, x) * f2(k, x)) * I((x) => f(j, x) * f(l, x)) + I((x) => f(i, x) * f(k, x)) * I((x) => f2(j, x) * f2(l, x)) + I((x) => f2(i, x) * f(k, x)) * I((x) => f(j, x) * f2(l, x)) + I((x) => f(i, x) * f2(k, x)) * I((x) => f2(j, x) * f(l, x))); } }
  const M = K.map((r, i) => [...r, F[i]!]);
  for (let i = 0; i < n; i++) { let q = i; for (let r = i; r < n; r++) if (Math.abs(M[r]![i]!) > Math.abs(M[q]![i]!)) q = r; [M[i], M[q]] = [M[q]!, M[i]!]; for (let r = 0; r < n; r++) if (r !== i) { const c = M[r]![i]! / M[i]![i]!; for (let k = i; k <= n; k++) M[r]![k]! -= c * M[i]![k]!; } }
  let s = 0; for (let i = 0; i < n; i++) s += F[i]! * M[i]![n]! / M[i]![i]!;
  return s / 4 / 16;   // mean over the side-2 square, scaled to a side-1 square
})();

const hashes = { setup_sha256: sha(setupText), assumptions_sha256: sha(asmText) };
const f1 = (x: number) => x.toFixed(2);
const show = (t: string, e: any) => log(`${t} dof ${e.dof}: ${e.rows.map((r: any) => f1(r.range_um)).join(' ')} um`);
const mode = process.argv[2] ?? 'full';
log(`mode ${mode} beta ${BETA.toExponential(5)} setup ${hashes.setup_sha256.slice(0, 16)} assumptions ${hashes.assumptions_sha256.slice(0, 16)}`);
const cf = closed(P0);
log(`plate ${cf.map((c) => f1(c.plate_um)).join(' ')} | Stoney ${cf.map((c) => f1(c.stoney_um)).join(' ')} | large deflection ${cf.map((c) => f1(c.plate_large_deflection_um)).join(' ')}`);
if (mode === 'first') {
  const e = await engine(P0, 5); show('baseline 5 mm', e);
  const target = new URL('first-result.json', here);
  if (existsSync(target)) throw new Error('first-result.json exists: kept, not overwritten');
  writeFileSync(target, JSON.stringify({ saved: new Date().toISOString(), ...hashes, runtime_s: (performance.now() - t00) / 1e3, engine: e, closed_form: cf, notes: [...notes] }, null, 1) + '\n');
} else {
  const conv = [];
  for (const [h, zf] of LEVELS) { const e = await engine(P0, h, zf); conv.push(e); show(`baseline ${h} mm, z cells x${zf}`, e); }
  // identity check: five-layer stack with all real expansions at once, 100 K cooling below 150 C
  const real = await solve(9, { glass: 3.8, abf: 20, copper: 17.1 }, P0, H_SENS), a = await solve(9, { abf: 10 }, P0, H_SENS), c = await solve(9, { copper: 10 }, P0, H_SENS);
  const sum: Resp = new Map(); for (const [k, v] of a.r) sum.set(k, 1.62 * v + 1.33 * c.r.get(k)!);
  const identity = { all_at_once_um: range(real.r), superposed_um: range(sum) };
  log(`identity ${JSON.stringify(identity)}`);
  const sens = [];
  for (const s of asm.sensitivity) { const { id, ...ch } = s, p = { ...P0, ...ch }, e = await engine(p, H_SENS), q = closed(p); show(id, e); sens.push({ id, range_um: e.rows.map((r: any) => r.range_um), plate_um: q.map((x) => x.plate_um) }); }
  const out = { finished: new Date().toISOString(), node: process.version, ...hashes, runtime_s: (performance.now() - t00) / 1e3, beta: BETA, convergence: conv, closed_form: cf, identity, sensitivity: sens, notes: [...notes] };
  writeFileSync(new URL('results.json', here), JSON.stringify(out, null, 1) + '\n');
  const lines = ['case,mesh_mm,z_factor,n1_um,n2_um,n3_um,n4_um,n5_um', ...conv.map((e: any) => ['baseline', e.h_mm, e.z_factor, ...e.rows.map((r: any) => r.range_um.toFixed(3))].join(',')),
    ...(['plate_um', 'stoney_um', 'plate_large_deflection_um', 'plane_strain_section_um'] as const).map((k) => [`closed form ${k}`, '', '', ...cf.map((c) => c[k].toFixed(3))].join(',')),
    ...sens.map((s) => [s.id, H_SENS, 1, ...s.range_um.map((x: number) => x.toFixed(3))].join(','))];
  writeFileSync(new URL('results.csv', here), lines.join('\n') + '\n');
}
log(`done in ${((performance.now() - t00) / 1e3).toFixed(1)} s`);
