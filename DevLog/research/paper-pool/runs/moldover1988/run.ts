// Repeats the run. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/moldover1988/run.ts
// Reads shell.yaml, argon.yaml, cases.yaml; writes results.json; first-result.json and frozen.txt only if absent.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';

const here = new URL('./', import.meta.url);
const read = (f: string) => readFileSync(new URL(f, here), 'utf8');
const write = (f: string, t: string) => writeFileSync(new URL(f, here), t);
const sha = (f: string) => createHash('sha256').update(read(f)).digest('hex');
const shell0 = parseYaml(read('shell.yaml')).data as any, argon0 = parseYaml(read('argon.yaml')).data as any, cs = parseYaml(read('cases.yaml')).data as any;
const started = new Date().toISOString(), t00 = performance.now(), notes = new Set<string>();
const log = (s: string) => console.log(`${new Date().toISOString()} ${s}`);
const rss = () => Math.round(process.resourceUsage().maxRSS / 1024);   // MB, whole process (node reports kB)
const hashes = Object.fromEntries(['shell.yaml', 'argon.yaml', 'cases.yaml', 'run.ts'].map((f) => [f, sha(f)]));
if (!existsSync(new URL('frozen.txt', here))) write('frozen.txt', `${started}\n${Object.entries(hashes).map(([f, h]) => `${f} sha256 ${h}`).join('\n')}\n`);

type Opt = { set?: Record<string, number>; E?: number; plain?: boolean; full?: boolean; fillet?: number; noBelt?: boolean; noBoss?: boolean; hmax?: string };
const mmv = (s: any, k: string) => s.params[k].value as number;

function shellSpec(o: Opt) {
  const s = structuredClone(shell0), F = s.geometry.features as any[], bcs = s.physics[0].bcs as any[];
  for (const [k, v] of Object.entries(o.set ?? {})) s.params[k].value = v;
  if (o.E) s.materials[0].override.E.value = o.E;
  if (o.hmax) s.mesh.size.hmax = o.hmax;
  const feat = (id: string) => F.find((f) => f.id === id), pout = bcs.find((x) => x.id === 'p_out'), inputs = feat('body').settings.inputs as string[];
  const drop = (id: string, sel: string[]) => { F.splice(F.findIndex((f) => f.id === id), 1); inputs.splice(inputs.indexOf(id), 1); pout.select = pout.select.filter((x: string) => !sel.includes(x)); };
  if (o.plain || o.noBelt) { drop('belt', ['bnd:belt.top', 'bnd:clip.right']); feat('clip').settings = { size: ['wide', '2*b'], center: ['wide/2', 'b'] }; }
  if (o.plain || o.noBoss) drop('boss', ['bnd:boss.right', 'bnd:boss.top']);
  if (inputs.length === 1) { feat('half').settings.inputs[0] = inputs[0]; F.splice(F.findIndex((f) => f.id === 'body'), 1); }
  if (o.fillet) {
    // fillet at the two concave corners, arc as 12 chords, end points 0.01 mm inside the metal to avoid slivers
    const R = mmv(s, 'b'), q = o.fillet, rb = mmv(s, 'rboss'), hb = mmv(s, 'hbelt'), eps = 0.01;
    const arc = (cx: number, cz: number, t0: number, t1: number) => Array.from({ length: 11 }, (_, i) => { const t = t0 + ((t1 - t0) * (i + 1)) / 12; return [cx + q * Math.cos(t), cz + q * Math.sin(t)]; });
    const pt = (p: number[]) => ({ value: p, unit: 'mm' });
    const x1 = rb + q, z1 = Math.sqrt((R + q) ** 2 - x1 * x1), t1 = [(x1 * R) / (R + q), (z1 * R) / (R + q)], k = 1 - eps / R;
    const a1 = Math.atan2(-z1, -x1);
    F.splice(F.findIndex((f) => f.id === 'body'), 0,
      { id: 'filboss', type: 'polygon', settings: { points: [[rb - 1, z1], [rb - eps, z1], ...arc(x1, z1, -Math.PI, a1), [t1[0]! * k, t1[1]! * k], [rb - 1, t1[1]! - 2]].map(pt) } });
    const z2 = hb + q, x2 = Math.sqrt((R + q) ** 2 - z2 * z2), t2 = [(x2 * R) / (R + q), (z2 * R) / (R + q)], a2 = Math.atan2(-z2, -x2) + 2 * Math.PI;
    F.splice(F.findIndex((f) => f.id === 'body'), 0,
      { id: 'filbelt', type: 'polygon', settings: { points: [[x2, hb - 1], [x2, hb - eps], ...arc(x2, z2, 1.5 * Math.PI, a2), [t2[0]! * k, t2[1]! * k], [t2[0]! - 2, hb - 1]].map(pt) } });
    inputs.push('filboss', 'filbelt');
    for (let i = 1; i <= 12; i++) pout.select.push(`bnd:filboss.e${i}`, `bnd:filbelt.e${i}`);
  }
  if (o.full) {
    feat('clip').settings = { size: [feat('clip').settings.size[0], '4*b'], center: [feat('clip').settings.center[0], '0 mm'] };
    if (feat('boss')) feat('boss').settings = { size: ['rboss', '2*zboss'], center: ['rboss/2', '0 mm'] };
    bcs.splice(bcs.findIndex((x) => x.id === 'equator'), 1);
    if (!o.plain) pout.select.push('bnd:belt.bottom', 'bnd:boss.bottom');
    s.studies[1].settings.nModes = 30;
  }
  return s;
}

const G3 = [-Math.sqrt(0.6), 0, Math.sqrt(0.6)], W3 = [5 / 9, 8 / 9, 5 / 9];
/** 2 pi int u.n r ds over the cavity wall (n away from the centre), and the cavity volume of the mesh. */
function wall(m: any, u: Float64Array | null) {
  const ids = m.entities.boundaries.map((x: any, i: number) => (x.id.startsWith('bnd:inner.edge') ? i : -1)).filter((i: number) => i >= 0);
  if (m.facets.type !== 'line3' || !ids.length) throw new Error('wall facets not found');
  let dV = 0, V = 0;
  for (let f = 0; f < m.facets.boundary.length; f++) {
    if (!ids.includes(m.facets.boundary[f])) continue;
    const n = [0, 1, 2].map((j) => m.facets.conn[3 * f + j]!);
    for (let g = 0; g < 3; g++) {
      const t = G3[g]!, N = [0.5 * t * (t - 1), 0.5 * t * (t + 1), 1 - t * t], d = [t - 0.5, t + 0.5, -2 * t];
      let r = 0, z = 0, dr = 0, dz = 0, ur = 0, uz = 0;
      for (let j = 0; j < 3; j++) { const x = m.nodes[2 * n[j]!]!, y = m.nodes[2 * n[j]! + 1]!; r += N[j]! * x; z += N[j]! * y; dr += d[j]! * x; dz += d[j]! * y; if (u) { ur += N[j]! * u[2 * n[j]!]!; uz += N[j]! * u[2 * n[j]! + 1]!; } }
      let nr = dz, nz = -dr; if (nr * r + nz * z < 0) { nr = -nr; nz = -nz; }
      const w = 2 * Math.PI * r * W3[g]!; dV += w * (ur * nr + uz * nz); V += (w * (r * nr + z * nz)) / 3;
    }
  }
  return { dV, V };
}
async function solve(s: any, physicsId: string, studyId: string, hf: number) {
  const pr = await prepareRun({ spec: s, physicsId, studyId, hFactor: hf });
  const sol = await runStudy(pr) as any;
  for (const n of [...pr.notes, ...(sol.notes ?? [])]) notes.add(n);
  return { pr, sol };
}
async function shell(o: Opt, hf: number, parts = ['in', 'out', 'eig']) {
  const s = shellSpec(o), out: any = { opt: o, h_factor: hf }, t0 = performance.now(), sym = o.full ? 1 : 2;
  for (const c of ['in', 'out'].filter((x) => parts.includes(x))) {
    s.params.pin.value = c === 'in' ? 1 : 0; s.params.pout.value = c === 'out' ? 1 : 0;
    const { pr, sol } = await solve(s, 'solid', 'stat', hf), w = wall(pr.mesh, sol.fields.find((f: any) => f.name === 'u').data);
    out[c] = w.dV / w.V; out.dof = sol.stats.dof; out.V_cm3 = w.V * sym * 1e6;
  }
  if (parts.includes('in') && parts.includes('out')) {
    const E = s.materials[0].override.E.value * 1e9, nu = s.materials[0].override.nu;
    out.hydrostatic_check = (out.in + out.out) / ((-3 * (1 - 2 * nu)) / E) - 1;   // exact for any shape
  }
  if (parts.includes('eig')) {
    const { pr, sol } = await solve(s, 'solid', 'eig', hf), us = sol.fields.filter((f: any) => f.name === 'u');
    const f = Array.from(sol.steps.values as Float64Array);
    if (Math.max(...f) < 20000) throw new Error('mode list does not reach 20 kHz');
    out.modes = f.map((fi, i) => {
      const u = us[i].data as Float64Array, w = wall(pr.mesh, u); let mx = 0;
      for (let v = 0; v < u.length; v += 2) mx = Math.max(mx, Math.hypot(u[v]!, u[v + 1]!));
      // int rho u^2 dA r = 1 per radian of the drawn section: whole body mass = 2 pi sym
      return { f_kHz: fi / 1e3, dV_over_V_per_sqrt_kg: Math.abs(w.dV / w.V) / Math.sqrt(2 * Math.PI * sym), dV_over_A_umax: Math.abs(w.dV) * sym / (4 * Math.PI * (mmv(s, 'a') / 1e3) ** 2 * mx) };
    }).filter((m) => m.f_kHz < 20);
    const by = (k: string) => [...out.modes].sort((p: any, q: any) => q[k] - p[k]);
    out.f_kHz = by('dV_over_V_per_sqrt_kg')[0].f_kHz; out.next = by('dV_over_V_per_sqrt_kg')[1] ?? null; out.f_kHz_by_umax = by('dV_over_A_umax')[0].f_kHz;
    out.dof_eig = sol.stats.dof; out.residual = sol.stats.residual;
  }
  out.ms = Math.round(performance.now() - t0); out.max_rss_MB = rss();
  return out;
}
function closed(a: number, b: number, E: number, nu: number, rho: number) {
  const K = E / 3 / (1 - 2 * nu), G = E / 2 / (1 + nu), lam = K - (2 * G) / 3, d = b ** 3 - a ** 3;
  const inn = 3 * (a ** 3 / d / (3 * K) + b ** 3 / d / (4 * G)), out = -3 * (b ** 3 / d) * (1 / (3 * K) + 1 / (4 * G));
  // breathing: u = d/dr of sin(kr)/(kr), cos(kr)/(kr); srr = (lam + 2G) u' + 2 lam u / r = 0 at a and b
  const cl = Math.sqrt((lam + 2 * G) / rho);
  const srr = (k: number, r: number, g: 0 | 1) => {
    const x = k * r, S = Math.sin(x), C = Math.cos(x), h = g ? C / x : S / x, u = g ? -S / x - C / x ** 2 : C / x - S / x ** 2;   // u in units of k
    const du = -h - (2 * u) / x; return (lam + 2 * G) * du + (2 * lam * u) / x;
  };
  const det = (f: number) => { const k = (2 * Math.PI * f) / cl; return srr(k, a, 0) * srr(k, b, 1) - srr(k, a, 1) * srr(k, b, 0); };
  let f = 1000; while (det(f) * det(f + 50) > 0) f += 50;
  let lo = f, hi = f + 50; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (det(lo) * det(m) <= 0) hi = m; else lo = m; }
  return { in: inn, out, f_kHz: lo / 1e3 };
}
const show = (t: string, r: any) => log(`${t}: in ${r.in?.toExponential(6)} out ${r.out?.toExponential(6)} hydro ${r.hydrostatic_check?.toExponential(1)} f ${r.f_kHz?.toFixed(5)} kHz (next ${r.next?.f_kHz.toFixed(3)} at ${(r.next?.dV_over_V_per_sqrt_kg / Math.max(...(r.modes ?? [{}]).map((m: any) => m.dV_over_V_per_sqrt_kg))).toFixed(3)}; by umax ${r.f_kHz_by_umax?.toFixed(3)}) dof ${r.dof} ${r.ms} ms rss ${r.max_rss_MB} MB`);
const exact = closed(0.08893, 0.108, 197e9, 0.297, 7960);
log(`plain sphere exact: ${JSON.stringify(exact)}`);
const plain = []; for (const h of cs.shell_levels) { const r = await shell({ plain: true }, h); plain.push(r); show(`plain h ${h}`, r); }
const conv = []; for (const h of cs.shell_levels) { const r = await shell({}, h); conv.push(r); show(`shell h ${h}`, r); }
for (const m of conv.at(-1)!.modes) log(`   ${m.f_kHz.toFixed(4)} kHz dV/V/sqrt(kg) ${m.dV_over_V_per_sqrt_kg.toExponential(3)} dV/(A umax) ${m.dV_over_A_umax.toFixed(4)}`);
const full = await shell({ full: true }, cs.sensitivity_level); show('full section', full);
for (const m of full.modes) log(`   full ${m.f_kHz.toFixed(4)} kHz dV/V/sqrt(kg) ${m.dV_over_V_per_sqrt_kg.toExponential(3)} dV/(A umax) ${m.dV_over_A_umax.toFixed(4)}`);

// argon
const A = cs.argon, a = Math.cbrt((3 * A.volume_cm3 * 1e-6) / (4 * Math.PI)), c0 = Math.sqrt((A.R_J_molK * A.T_K) / (A.M_over_gamma_g_mol * 1e-3)), c = Math.sqrt(c0 * c0 + A.A1 * A.p_Pa + A.A2 * A.p_Pa ** 2);
const roots = [1, 2, 3, 4, 5].map((n) => { let lo = n * Math.PI, hi = (n + 0.5) * Math.PI - 1e-12; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (Math.sin(m) - m * Math.cos(m) > 0 === Math.sin(lo) - lo * Math.cos(lo) > 0) lo = m; else hi = m; } return lo; });
const fex = roots.map((x) => (x * c) / (2 * Math.PI * a));
log(`argon: a ${a * 1e3} mm, c ${c} m/s (zero pressure ${c0}), exact roots ${roots.map((x) => x.toFixed(6)).join(' ')}`);
const argon = [];
for (const h of cs.argon_levels) {
  const f: number[] = [], unif: number[] = [], cand: number[] = []; let dof = 0;
  for (let i = 0; i < 5; i++) {
    const s = structuredClone(argon0); s.params.a.value = a * 1e3; s.params.c.value = c; s.params.fs.value = fex[i]! * 0.999;
    const { pr, sol } = await solve(s, 'ac', 'eig', h), m = pr.mesh as any, ps = sol.fields.filter((x: any) => x.name === 'p');
    const wb = m.entities.boundaries.findIndex((x: any) => x.id.startsWith('bnd:ball.edge')), nodes = new Set<number>();
    for (let k = 0; k < m.facets.boundary.length; k++) if (m.facets.boundary[k] === wb) for (let j = 0; j < 3; j++) nodes.add(m.facets.conn[3 * k + j]);
    const cv = ps.map((x: any) => { let s1 = 0, s2 = 0; for (const v of nodes) { s1 += x.data[v]; s2 += x.data[v] ** 2; } const mn = s1 / nodes.size; return Math.sqrt(Math.max(0, s2 / nodes.size / (mn * mn) - 1)); });
    // radial = uniform on the wall (spread < 0.05) and not the f = 0 mode; several may be found: take the one nearest the search frequency
    const fs = sol.steps.values as Float64Array, rad = cv.map((_: number, k: number) => k).filter((k: number) => cv[k]! < 0.05 && fs[k]! > 1);
    if (!rad.length) throw new Error('no radial mode found');
    const j = rad.sort((p: number, q: number) => Math.abs(fs[p]! - fex[i]!) - Math.abs(fs[q]! - fex[i]!))[0]!; f.push(sol.steps.values[j]); unif.push(cv[j]); cand.push(Math.min(...cv.filter((x: number) => x >= 0.05))); dof = sol.stats.dof;
  }
  argon.push({ h_factor: h, dof, f_Hz: f, err_ppm: f.map((x, i) => 1e6 * (x / fex[i]! - 1)), wall_nonuniformity: unif, next_nonuniformity: cand });
  log(`argon h ${h} dof ${dof}: ${f.map((x) => x.toFixed(5)).join(' ')} Hz; vs exact ppm ${argon.at(-1)!.err_ppm.map((x) => x.toExponential(2)).join(' ')}; wall spread ${unif.map((x) => x.toExponential(1)).join(' ')} next ${cand.map((x) => x.toFixed(2)).join(' ')}; rss ${rss()} MB`);
}
const fa = argon.at(-1)!.f_Hz, fb = argon.at(-2)!.f_Hz, rich = fa.map((x, i) => x + (x - fb[i]!) / 15);
const argonOut = { a_mm: a * 1e3, c_m_s: c, c0_m_s: c0, exact_roots: roots, exact_Hz: fex, levels: argon, richardson_order4_Hz: rich, ratio_to_mode2: fa.map((x) => x / fa[0]!), exact_ratio: fex.map((x) => x / fex[0]!) };

const L = conv.at(-1)!, P = conv.at(-2)!, pct = (x: number, y: number) => 100 * (x / y - 1);
const first = { saved: new Date().toISOString(), hashes, prediction: { inside_per_Pa: L.in, outside_per_Pa: L.out, mode_kHz: L.f_kHz, argon_Hz: fa, argon_ratio_to_mode2: argonOut.ratio_to_mode2 },
  last_change_pct: { inside: pct(P.in, L.in), outside: pct(P.out, L.out), mode: pct(P.f_kHz, L.f_kHz) }, plain_sphere_exact: exact, plain_sphere_engine: plain, shell: conv, full_section: full, argon: argonOut };
if (!existsSync(new URL('first-result.json', here))) write('first-result.json', JSON.stringify(first, null, 1) + '\n');
log(`last change % ${JSON.stringify(first.last_change_pct)}`);

const S = cs.sensitivity_level, ref = conv.find((r) => r.h_factor === S)!, sens: any[] = [];
const list: Array<[string, Opt]> = [
  ['modulus -2 %', { E: 197 * 0.98 }], ['modulus +2 %', { E: 197 * 1.02 }],
  ['both heights -1.3 mm', { set: { hbelt: 44.7, zboss: 158.7 } }], ['belt half height -1.3 mm', { set: { hbelt: 44.7 } }], ['boss end -1.3 mm', { set: { zboss: 158.7 } }],
  ['belt half height -0.3 mm', { set: { hbelt: 45.7 } }], ['belt half height +0.3 mm', { set: { hbelt: 46.3 } }],
  ['boss end -0.3 mm', { set: { zboss: 159.7 } }], ['boss end +0.3 mm', { set: { zboss: 160.3 } }],
  ['boss diameter -0.3 mm', { set: { rboss: 25.25 } }], ['boss diameter +0.3 mm', { set: { rboss: 25.55 } }],
  ...cs.fillet_radii_mm.map((q: number) => [`fillets ${q} mm`, { fillet: q }] as [string, Opt]),
  ['no belt', { noBelt: true }], ['no bosses', { noBoss: true }],
];
for (const [id, o] of list) { const r = await shell(o, S); sens.push({ id, d_in_pct: pct(r.in, ref.in), d_out_pct: pct(r.out, ref.out), d_f_pct: pct(r.f_kHz, ref.f_kHz), ...r }); show(id, r); }
const runtime = (performance.now() - t00) / 1e3;
write('results.json', JSON.stringify({ started, runtime_s: runtime, max_rss_MB: rss(), node: process.version, ...first, saved: undefined, sensitivity: sens, engine_notes: [...notes] }, null, 1) + '\n');
write('sensitivity.csv', ['change,inside_pct,outside_pct,mode_pct,mode_kHz', ...sens.map((r) => [r.id, r.d_in_pct, r.d_out_pct, r.d_f_pct, r.f_kHz].join(','))].join('\n') + '\n');
log(`done in ${runtime.toFixed(1)} s, max rss ${rss()} MB`);
