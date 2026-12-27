// SPDX-License-Identifier: GPL-3.0-or-later
// Repeats the huang2019 run. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/huang2019/run.mjs <group> [...group]
// groups: exact first converge vary ring simple. Derivation and conventions: SETUP.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy, solveHeat } from '../../../../../packages/physics/src/index.ts';
import { assembleCells } from '../../../../../packages/physics/src/common/scalar.ts';

const here = new URL('./', import.meta.url);
const load = (f) => parseYaml(readFileSync(new URL(f, here), 'utf8')).data;
const kB = 1.380649e-23, c0 = 299792458;                       // SI exact values
const FREQS = [1e5, 3e5, 1e6, 3e6, 1e7, 3e7];
const RINGS = { '1 THz': 23e-6, '99 GHz': 237.5e-6, '88 GHz': 267.5e-6 };   // radius: stated; middle of the record's ranges
const TIME = { dt0: 0.25e-9, n: 64, tEnd: 1e-3 };
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const SI = { um: 1e-6, deg: Math.PI / 180, 'g/cm^3': 1e3 };
const val = (spec, k) => { const p = spec.params[k]; return p.value * (SI[p.unit] ?? 1); };

/** Step response A(t) = sum(F T) for a constant source with load F, by the engine's transient heat solver, in segments of
 *  n equal BDF2 steps; dt doubles from one segment to the next. Returns times and values from t = 0. */
async function stepResponse(prob, F, { dt0, n, tEnd }) {
  const ts = [0], ys = [0];
  let T0 = new Float64Array(prob.mesh.nodes.length / 2), t = 0, dt = dt0;
  while (t < tEnd * (1 - 1e-9)) {
    const s = await solveHeat({ ...prob, transient: { t0: 0, t1: n * dt, dt, T0, method: 'bdf2' } });
    for (let k = 1; k <= n; k++) { ts.push(t + k * dt); ys.push(dot(F, s.fields[k].data)); }
    T0 = s.T; t += n * dt; dt *= 2;
  }
  return { t: ts, y: ys };
}
/** Re of int_0^inf g(t) exp(-i w t) dt with g = dy/dt taken at step midpoints and linear in between (exact for that). */
function reZ({ t, y }, g0, f) {
  const w = 2 * Math.PI * f, tm = [0], g = [g0];
  for (let i = 1; i < t.length; i++) { tm.push((t[i] + t[i - 1]) / 2); g.push((y[i] - y[i - 1]) / (t[i] - t[i - 1])); }
  let re = 0;
  for (let i = 1; i < tm.length; i++) {
    const a = tm[i - 1], h = tm[i] - a, s = (g[i] - g[i - 1]) / h, x = w * h;
    // int_0^h (g0 + s u) cos(w (a + u)) du
    const ic = (Math.sin(w * (a + h)) - Math.sin(w * a)) / w;
    const iu = x < 1e-3 ? Math.cos(w * a) * h * h / 2 - Math.sin(w * a) * w * h ** 3 / 3
      : (h * Math.sin(w * (a + h))) / w + (Math.cos(w * (a + h)) - Math.cos(w * a)) / w ** 2;
    re += g[i - 1] * ic + s * iu;
  }
  return re;
}

// ------------------------------------------------------------------------------------------------ exact case
/** Uniform medium, Gaussian weight (sx, sy): g(t) per unit length = 1 / (rho c 4 pi sqrt((sx^2 + D t)(sy^2 + D t))). */
const gGauss = (sx, sy, k, C) => (t) => 1 / (C * 4 * Math.PI * Math.sqrt((sx * sx + k / C * t) * (sy * sy + k / C * t)));
/** Re int g cos(wt) dt of gGauss by rotating the path, t = -i u: int -i g(-i u) exp(-w u) du, substitution u = v^2 (Simpson). */
function reZGauss(sx, sy, k, C, f) {
  const w = 2 * Math.PI * f, D = k / C, N = 200000, vmax = Math.sqrt(45 / w), h = vmax / N;
  const fn = (v) => { // -i / sqrt((a - i d)(b - i d)), d = D u; real part
    const d = D * v * v, a = sx * sx, b = sy * sy, th = (Math.atan2(-d, a) + Math.atan2(-d, b)) / 2, r = Math.sqrt(Math.hypot(a, d) * Math.hypot(b, d));
    return -Math.sin(th) / r * Math.exp(-w * v * v) * 2 * v;
  };
  let s = fn(0) + fn(vmax);
  for (let i = 1; i < N; i++) s += fn(i * h) * (i % 2 ? 4 : 2);
  return s * h / 3 / (C * 4 * Math.PI);
}
async function gaussRun(sx, sy, level, time) {
  const spec = load('gauss.yaml');
  const ctx = await prepareRun(spec, { physicsId: 'ht', studyId: 'st', hFactor: 2 ** -level });
  const m = ctx.mesh, nc = m.cells.domain.length, npc = m.cells.conn.length / nc;
  const k = val(spec, 'k0'), C = val(spec, 'rho0') * val(spec, 'cp0');
  const q = new Float64Array(nc);
  for (let c = 0; c < nc; c++) { let x = 0, y = 0; for (let a = 0; a < 3; a++) { const v = m.cells.conn[npc * c + a]; x += m.nodes[2 * v] / 3; y += m.nodes[2 * v + 1] / 3; } q[c] = Math.exp(-(x * x) / (2 * sx * sx) - (y * y) / (2 * sy * sy)); }
  const area = cellIntegrals(m);
  const norm = dot(q, area); for (let c = 0; c < nc; c++) q[c] /= norm;
  const F = assembleCells(m, { f: q }).F;
  const y = await stepResponse({ mesh: m, k: new Float64Array(nc).fill(k), rhoCp: new Float64Array(nc).fill(C), Q: q,
    bcs: [{ type: 'temperature', select: ['bnd:box.left', 'bnd:box.right', 'bnd:box.top', 'bnd:box.bottom'], T: 0 }] }, F, time);
  let g0 = 0; for (let c = 0; c < nc; c++) g0 += q[c] ** 2 * area[c] / C;
  return { y, g0, k, C, nodes: m.nodes.length / 2 };
}
/** Integral of 1 over each cell (straight-sided), times 2 pi r at the centroid on an axisymmetric mesh. */
function cellIntegrals(m) {
  const nc = m.cells.domain.length, npc = m.cells.conn.length / nc, a = new Float64Array(nc);
  for (let c = 0; c < nc; c++) {
    const [p, q, r] = [0, 1, 2].map((i) => m.cells.conn[npc * c + i]), X = m.nodes;
    a[c] = Math.abs((X[2 * q] - X[2 * p]) * (X[2 * r + 1] - X[2 * p + 1]) - (X[2 * r] - X[2 * p]) * (X[2 * q + 1] - X[2 * p + 1])) / 2;
    if (m.axisym) a[c] *= 2 * Math.PI * (X[2 * p] + X[2 * q] + X[2 * r]) / 3;
  }
  return a;
}
/** Integral of the spectrum 4 Re Z over f from 0 to infinity, log grid; tail as f^-2 from the last point. */
function spectrumIntegral(fnRe) {
  const lo = 1e2, hi = 1e10, N = 1600, x = Array.from({ length: N + 1 }, (_, i) => lo * (hi / lo) ** (i / N)), S = x.map((f) => 4 * fnRe(f));
  let s = S[0] * lo; for (let i = 1; i <= N; i++) s += (S[i] * x[i] + S[i - 1] * x[i - 1]) / 2 * Math.log(x[i] / x[i - 1]);
  return s + S[N] * hi;
}

// ------------------------------------------------------------------------------------------------ device
/** One device run. over: {param: value in the unit of model.yaml}. o: level, time, mode (0 TE, 1 TM), bend radius for the optical
 *  mode, axisym radius for the heat problem, air: heat loss coefficient on top. */
async function device(over = {}, o = {}) {
  const t00 = performance.now(), spec = load('model.yaml');
  for (const [k, v] of Object.entries(over)) { if (!spec.params[k]) throw new Error(`no parameter ${k}`); spec.params[k].value = v; }
  if (o.bend) spec.physics[0].settings.bend = { radius: `${o.bend * 1e6} um`, x0: '0 um', model: 'metric' };
  const ctx = await prepareRun(spec, { physicsId: 'ewg', studyId: 'mode', hFactor: 2 ** -(o.level ?? 0) });
  const sol = await runStudy(ctx), M = o.mode ?? 0;
  const E = sol.fields.find((f) => f.name.endsWith('normE') && f.step === M).data;
  let m = ctx.mesh;
  if (o.axisym) { const nodes = Float64Array.from(m.nodes); for (let i = 0; i < nodes.length; i += 2) nodes[i] = Math.max(0, nodes[i] + o.axisym); m = { ...m, nodes, axisym: true, hash: createHash('sha256').update(`${m.hash} shifted ${o.axisym}`).digest('hex') }; }
  const nc = m.cells.domain.length, ids = m.entities.domains.map((d) => d.id);
  const mat = ids.map((id) => (id.includes('air') ? null : id.includes('core') ? 'sin' : id.includes('sub') ? 'si' : 'ox'));
  const k = new Float64Array(nc), C = new Float64Array(nc), q = new Float64Array(nc), mask = new Uint8Array(nc), qc = new Float64Array(nc);
  const w = cellIntegrals(m), v = (p, a) => val(spec, `${p}_${a}`);
  let norm = 0, core = 0;
  for (let c = 0; c < nc; c++) { const a = mat[m.cells.domain[c]], n = a ? v('n', a) : 1, u = n * n * E[c] ** 2 * w[c]; norm += u; if (a === 'sin') core += u; }
  for (let c = 0; c < nc; c++) {
    const a = mat[m.cells.domain[c]];
    if (!a) { k[c] = NaN; continue; }
    mask[c] = 1; k[c] = v('k', a); C[c] = v('rho', a) * v('cp', a);
    q[c] = v('n', a) * v('dndT', a) * E[c] ** 2 / norm;                     // df/f = - integral q dT dV
  }
  // record's conversion: temperature averaged over the mode intensity |E|^2 in the solid, times (1/n0) dn/dT of the nitride
  let sI = 0; for (let c = 0; c < nc; c++) if (mask[c]) sI += E[c] ** 2 * w[c];
  for (let c = 0; c < nc; c++) if (mask[c]) qc[c] = v('dndT', 'sin') / v('n', 'sin') * E[c] ** 2 / sI;
  // moments of |E|^2 over all cells, for the simple formulas (straight model coordinates)
  let s0 = 0, mx = 0, my = 0, xx = 0, yy = 0; const npc = m.cells.conn.length / nc, X = ctx.mesh.nodes, w2 = cellIntegrals(ctx.mesh);
  for (let c = 0; c < nc; c++) { let x = 0, y = 0; for (let a = 0; a < 3; a++) { const n = m.cells.conn[npc * c + a]; x += X[2 * n] / 3; y += X[2 * n + 1] / 3; } const u = E[c] ** 2 * w2[c]; s0 += u; mx += u * x; my += u * y; xx += u * x * x; yy += u * y * y; }
  mx /= s0; my /= s0;
  const out = {};
  for (const [name, qq] of [['full', q], ['record', qc]]) {
    if (name === 'record' && !o.record) continue;
    const scale = 1 / dot(qq, w), Q = qq.map((x) => x * scale);             // 1 W/m (straight) or 1 W (axisymmetric)
    // engine axisymmetric loads leave out 2 pi: F and A are multiplied by it, the source density Q is per m^3
    const F = assembleCells(m, { mask, f: Q, weight: m.axisym ? 'r' : 'none' }).F.map((x) => x * (m.axisym ? 2 * Math.PI : 1));
    const y = await stepResponse({ mesh: m, k, rhoCp: C, Q, mask, bcs: [{ type: 'temperature', select: ['bnd:sub.bottom'], T: 0 },
      ...(o.sides ? [{ type: 'temperature', select: ['bnd:sub.left', 'bnd:sub.right'], T: 0 }] : [])] }, F, { ...TIME, ...(o.time ?? {}) });
    let g0 = 0; for (let c = 0; c < nc; c++) if (mask[c]) g0 += Q[c] ** 2 * w[c] / C[c];
    out[name] = { y, g0, slope: 1 / scale };
  }
  const sc = (n) => sol.scalars[n]?.value;
  return { out, T: val(spec, 'T0'), f0: c0 / val(spec, 'lambda0'), axisym: !!m.axisym, neff: sc(`neff_${M}`), ng: sc(`ng_${M}`), te: sc(`teFraction_${M}`), coreFrac: core / norm,
    sx: Math.sqrt(xx / s0 - mx * mx), sy: Math.sqrt(yy / s0 - my * my), mx, nodes: m.nodes.length / 2, ms: Math.round(performance.now() - t00), kSin: val(spec, 'k_sin'), Csin: val(spec, 'rho_sin') * val(spec, 'cp_sin') };
}
/** sqrt(S_f) in Hz/sqrt(Hz) for a ring of radius R. */
const noise = (r, R, f, which = 'full') => { const o = r.out[which]; return r.f0 * o.slope * Math.sqrt(4 * kB * r.T ** 2 * reZ(o.y, o.g0, f) / (r.axisym ? 1 : 2 * Math.PI * R)); };
const p4 = (x) => (typeof x === 'number' ? +x.toPrecision(5) : x);
const csv = (file, rows) => { const F = [...new Set(rows.flatMap(Object.keys))]; writeFileSync(new URL(file, here), `${F.join(',')}\n${rows.map((r) => F.map((f) => p4(r[f]) ?? '').join(',')).join('\n')}\n`); };
const meta = (name, r) => ({ case: name, neff: r.neff, ng: r.ng, te: r.te, core_fraction: r.coreFrac, sx_um: r.sx * 1e6, sy_um: r.sy * 1e6, nodes: r.nodes, ms: r.ms });
const cols = (r, ring = '1 THz', which) => Object.fromEntries(FREQS.map((f) => [`${ring} ${f / 1e6} MHz`, noise(r, RINGS[ring], f, which)]));

const groups = {
  async exact() {
    const rows = [];
    for (const [name, sx, sy, level, time] of [['round 0.4 um', 4e-7, 4e-7, 0, TIME], ['round 0.4 um, finer mesh', 4e-7, 4e-7, 1, TIME], ['round 0.4 um, half time step', 4e-7, 4e-7, 1, { ...TIME, dt0: TIME.dt0 / 2, n: 128 }], ['elliptical 0.6 x 0.25 um, finer mesh', 6e-7, 2.5e-7, 1, TIME]]) {
      const r = await gaussRun(sx, sy, level, time);
      const g0x = 1 / (4 * Math.PI * r.C * sx * sy);
      const row = { case: name, nodes: r.nodes, variance_ratio_g0: r.g0 / g0x, variance_ratio_first_step: r.y.y[1] / r.y.t[1] / g0x, variance_ratio_spectrum: spectrumIntegral((f) => reZ(r.y, r.g0, f)) / g0x };
      for (const f of FREQS) { const e = reZGauss(sx, sy, r.k, r.C, f); row[`ReZ exact ${f / 1e6} MHz (m K/W)`] = e; row[`density error ${f / 1e6} MHz (%)`] = 100 * (reZ(r.y, r.g0, f) / e - 1); }
      console.log(JSON.stringify(row, (_, x) => p4(x))); rows.push(row);
    }
    csv('exact.csv', rows);
  },
  async first() {
    const r = await device({}, { level: 1, record: true }), rows = [];
    for (const which of ['full', 'record']) for (const ring of Object.keys(RINGS)) for (const f of FREQS)
      rows.push({ conversion: which === 'full' ? 'each material' : 'record (nitride only)', ring, radius_um: RINGS[ring] * 1e6, frequency_Hz: f, noise_Hz_per_sqrtHz: noise(r, RINGS[ring], f, which), dT_rms_uK: Math.sqrt(kB * r.T ** 2 * r.out[which].g0 / (2 * Math.PI * RINGS[ring])) * 1e6 });
    csv('first.csv', rows); console.table(rows); console.log(meta('first', r));
  },
  async converge() {
    const rows = [], add = async (name, over, o) => { const r = await device(over, o); const row = { ...meta(name, r), ...cols(r), ...Object.fromEntries([1e5, 1e6].map((f) => [`88 GHz ${f / 1e6} MHz`, noise(r, RINGS['88 GHz'], f)])) }; rows.push(row); csv('converge.csv', rows); console.log(JSON.stringify(row, (_, x) => p4(x))); };
    await add('mesh level 0', {}, { level: 0 });
    await add('baseline (mesh level 1)', {}, { level: 1 });
    await add('mesh level 2', {}, { level: 2, time: { tEnd: 1e-4 } });
    await add('half time step', {}, { level: 1, time: { dt0: TIME.dt0 / 2, n: 128 } });
    await add('time span 0.1 ms', {}, { level: 1, time: { tEnd: 1e-4 } });
    await add('time span 10 ms', {}, { level: 1, time: { tEnd: 1e-2 } });
    await add('model width 800 um', { WL: 400, WR: 400 }, { level: 1 });
    await add('silicon 50 um', { t_sub: 50 }, { level: 1 });
    await add('silicon 525 um', { t_sub: 525, WL: 400, WR: 400 }, { level: 1 });
    await add('optical window 8 um wide, 2.5 um air, 2.5 um oxide', { wx: 8, wyt: 2.5, wyb: 2.5 }, { level: 1 });
  },
  async vary() {
    const rows = [], add = async (name, over, o = {}) => { const r = await device(over, { level: 1, ...o }); const row = { ...meta(name, r), ...cols(r), '99 GHz 0.1 MHz': noise(r, RINGS['99 GHz'], 1e5), '99 GHz 1 MHz': noise(r, RINGS['99 GHz'], 1e6), '88 GHz 0.1 MHz': noise(r, RINGS['88 GHz'], 1e5), '88 GHz 1 MHz': noise(r, RINGS['88 GHz'], 1e6) }; rows.push(row); csv('vary.csv', rows); console.log(JSON.stringify(row, (_, x) => p4(x))); };
    await add('baseline', {});
    await add('oxide under core 2 um', { t_box: 2 });
    await add('oxide under core 4 um', { t_box: 4 });
    await add('oxide dn/dT 0.8e-5', { dndT_ox: 0.8e-5 });
    await add('oxide dn/dT 1.2e-5', { dndT_ox: 1.2e-5 });
    for (const k of [2, 10, 20]) await add(`nitride k ${k}`, { k_sin: k });
    for (const w of [1.5, 1.75, 2.5, 3]) await add(`core width ${w} um`, { w_top: w });
    await add('core wall 85 deg', { ang: 85 });
    await add('core wall 75 deg', { ang: 75 });
    await add('TM mode', {}, { mode: 1 });
    await add('bath 295 K', { T0: 295 });
    await add('bath 310 K', { T0: 310 });
  },
  async ring() {   // 23 um ring: axisymmetric heat, straight and bent optical mode
    const rows = [], over = { WL: 23, WR: 200 };
    for (const [name, o] of [['straight, same mesh', {}], ['axisymmetric heat', { axisym: 23e-6 }], ['axisymmetric heat, bent mode', { axisym: 23e-6, bend: 23e-6 }]]) {
      const r = await device(over, { level: 1, ...o }); const row = { ...meta(name, r), mode_shift_um: r.mx * 1e6, ...cols(r) }; rows.push(row); console.log(JSON.stringify(row, (_, x) => p4(x)));
    }
    csv('ring.csv', rows);
  },
  async simple() {  // closed forms; no heat solve needed, the mode widths come from the baseline mode
    const r = await device({}, { level: 1, time: { tEnd: 1e-8 } }), rows = [], C = r.Csin, k = r.kSin, slope = r.f0 * 2.45e-5 / 1.996;
    for (const [ring, R] of Object.entries(RINGS)) for (const f of FREQS) {
      const L = 2 * Math.PI * R, w = 2 * Math.PI * f, da = Math.SQRT2 * r.sx, db = Math.SQRT2 * r.sy;
      const gN = slope * Math.sqrt(4 * kB * r.T ** 2 * reZGauss(r.sx, r.sy, k, C, f) / L);
      const gO = slope * Math.sqrt(4 * kB * r.T ** 2 * reZGauss(r.sx, r.sy, 1.38, 2200 * 770, f) / L);
      const tau = (Math.PI / 4) ** (1 / 3) * C / k * db * db;
      const S = kB * r.T ** 2 / Math.sqrt(Math.PI ** 3 * k * C * w) / (R * Math.sqrt(da * da - db * db)) / (1 + (w * tau) ** 0.75) ** 2;
      rows.push({ ring, frequency_Hz: f, gauss_in_nitride: gN, gauss_in_oxide: gO, ring_formula_from_memory: slope * Math.sqrt(S) });
    }
    csv('simple.csv', rows); console.table(rows);
  },
};
for (const g of process.argv.slice(2)) { if (!groups[g]) throw new Error(`unknown group ${g}: ${Object.keys(groups).join(', ')}`); await groups[g](); }
