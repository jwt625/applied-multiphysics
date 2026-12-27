// Written after the key file was opened. Grades results-base.json against the key and compares the lines against gap.
// Changes no input and makes no new simulation. From the repo root:
//   node DevLog/research/paper-pool/runs/didier2026/compare.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
type Any = any;
const HERE = fileURLToPath(new URL('.', import.meta.url));
const json = (f: string): Any => JSON.parse(readFileSync(HERE + f, 'utf8'));
const base = json('results-base.json').rows as Any[], hand = json('results-hand.json').rows as Any[];
// key values; err = stated reading error (V cm); 31.4 is a text value without an error, 0.5 is assumed for it here
const KEY = [
  { q: 'described device (text)', film: 1.5, g: 10.5, lam: 4, m: 22.4, tol: 0.12 },
  ...[[10, 18.5], [10.5, 20.5], [11, 21.5], [12, 24]].map(([g, m]) => ({ q: 'gap', film: 1.5, g: g!, lam: 4, m: m!, tol: 0.12 })),
  ...[[13.2, 31.4], [15.6, 36]].map(([g, m]) => ({ q: 'gap', film: 0.9, g: g!, lam: 4, m: m!, tol: 0.15 })),
  ...[[3.95, 21], [4, 22.5], [4.3, 25], [4.5, 28]].map(([lam, m]) => ({ q: 'wavelength', film: 1.5, g: 10.5, lam: lam!, m: m!, tol: 0.12 })),
];
const graded: Any[] = [];
const add = (method: string, set: string, get: (k: Any) => number) => { for (const k of KEY) { const c = get(k), e = c / k.m - 1; graded.push({ method, set, quantity: k.q, film_um: k.film, gap_um: k.g, wavelength_um: k.lam, measured: k.m, computed: +c.toFixed(3), error: +e.toFixed(4), limit: k.tol, result: Math.abs(e) <= k.tol ? 'pass' : 'miss' }); } };
const at = (rows: Any[], set: string, k: Any) => rows.find((r) => r.set === set && r.film === k.film && r.g === k.g && r.lam === k.lam);
for (const s of ['main', 'a_clamped_3390', 'b_library_unclamped']) add('engine', s, (k) => at(base, s, k).VpiL_Vcm);
add('hand, overlap 1', 'main', (k) => at(hand, 'main', k).VpiL_overlap_1_Vcm);
add('hand, flat coplanar strips', 'main', (k) => at(hand, 'main', k).VpiL_coplanar_Vcm);
console.table(graded);

const ERR = 0.5, G = { 1.5: KEY.filter((k) => k.q === 'gap' && k.film === 1.5), 0.9: KEY.filter((k) => k.q === 'gap' && k.film === 0.9) } as Any;
/** least squares y = a + b x; sd and largest possible change for independent errors ERR per point */
const line = (x: number[], y: number[]) => { const n = x.length, mx = x.reduce((a, v) => a + v, 0) / n, S = x.reduce((a, v) => a + (v - mx) ** 2, 0); const wb = x.map((v) => (v - mx) / S), wa = x.map((_, i) => 1 / n - mx * wb[i]!); const d = (w: number[]) => w.reduce((a, v, i) => a + v * y[i]!, 0), sd = (w: number[]) => ERR * Math.sqrt(w.reduce((a, v) => a + v * v, 0)), mxe = (w: number[]) => ERR * w.reduce((a, v) => a + Math.abs(v), 0); return { slope: d(wb), slope_sd: sd(wb), slope_max: mxe(wb), intercept: d(wa), intercept_sd: sd(wa), intercept_max: mxe(wa), mid: d(x.map(() => 1 / n)) }; };
const against: Any = {};
for (const f of [1.5, 0.9]) {
  const x = G[f].map((k: Any) => k.g) as number[], m = G[f].map((k: Any) => k.m) as number[];
  const M = line(x, m), out: Any = { measured: M };
  for (const s of ['main', 'a_clamped_3390', 'b_library_unclamped']) {
    const c = G[f].map((k: Any) => at(base, s, k).VpiL_Vcm) as number[], L = line(x, c);
    // one-parameter explanations: measured = scale x simulated, or measured = simulated at gap + shift; residual rms
    const scale = m.reduce((a, v, i) => a + v * c[i]!, 0) / c.reduce((a, v) => a + v * v, 0), shift = (M.mid - L.mid) / L.slope;
    const rms = (g: (i: number) => number) => Math.sqrt(m.reduce((a, v, i) => a + (v - g(i)) ** 2, 0) / m.length);
    out[s] = { slope: L.slope, intercept: L.intercept, slope_ratio_sim_over_measured: L.slope / M.slope, scale_only: { factor: scale, factor_sd: ERR / Math.sqrt(c.reduce((a, v) => a + v * v, 0)), rms: rms((i) => scale * c[i]!) }, gap_shift_only: { shift_um: shift, shift_sd_um: ERR / Math.sqrt(m.length) / L.slope, rms: rms((i) => c[i]! + L.slope * shift) }, unchanged_rms: rms((i) => c[i]!) };
  }
  against[`film_${f}`] = out;
}
const wl = KEY.filter((k) => k.q === 'wavelength');
const ratio = { measured: wl[3]!.m / wl[0]!.m, ...Object.fromEntries(['main', 'a_clamped_3390', 'b_library_unclamped'].map((s) => [s, at(base, s, wl[3]).VpiL_Vcm / at(base, s, wl[0]).VpiL_Vcm])) };
console.log(JSON.stringify(against, null, 1), 'VpiL(4.5 um) / VpiL(3.95 um)', ratio);
writeFileSync(HERE + 'comparison.json', JSON.stringify({ run_at: new Date().toISOString(), reading_error_Vcm: ERR, graded, against_gap: against, ratio_4p5_over_3p95_um: ratio }, null, 1) + '\n');
