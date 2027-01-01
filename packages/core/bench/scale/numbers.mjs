// SPDX-License-Identifier: GPL-3.0-or-later
// Evaluated numbers of whole models with the factor and solve in 32 bit, against the 64 bit run (DevLog-100, job 0C,
// question 4). Every sparse factor of the run is replaced in memory by the prototype of mf.mjs, in the order the engine uses.
//   node packages/core/bench/scale/numbers.mjs --sims a,b,c [--h 1] [--modes 0,1,auto]
// modes: number of corrections with a 64 bit residual; auto: until the last correction is below 1e-6, at most 6.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Factor, norm, plus } from './mf.mjs';
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..'), mods = (p) => import(pathToFileURL(join(REPO, p)).href);
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const { SupernodalLDLT, ComplexSupernodalLDLT } = await mods('packages/core/src/la/ldlt.mjs'), { BlockedComplexLDLT } = await mods('packages/core/src/la/ldlt-blocked.mjs'), { SparseCholesky } = await mods('packages/core/src/la/sparse.mjs');
const { parseYaml } = await mods('packages/spec/src/index.ts'), phys = await mods('packages/physics/src/index.ts');

let mode = null, stat = null;
/** b - A x with the 64 bit values, from the lower triangle of the analysis */
function residual({ sym, re, im }, br, bi, x) {
  const { n, perm, lowerP, lowerI, lowerSrc } = sym, r = { re: Float64Array.from(br), im: im ? Float64Array.from(bi) : null };
  for (let j = 0; j < n; j++) { const q = perm[j]; for (let p = lowerP[j]; p < lowerP[j + 1]; p++) { const i = perm[lowerI[p]], a = re[lowerSrc[p]]; if (!im) { r.re[i] -= a * x.re[q]; if (i !== q) r.re[q] -= a * x.re[i]; } else { const c = im[lowerSrc[p]]; r.re[i] -= a * x.re[q] - c * x.im[q]; r.im[i] -= a * x.im[q] + c * x.re[q]; if (i !== q) { r.re[q] -= a * x.re[i] - c * x.im[i]; r.im[q] -= a * x.im[i] + c * x.re[i]; } } } }
  return r;
}
function scaleOf(sym, re, im) { const s = new Float64Array(sym.n).fill(1); for (let j = 0; j < sym.n; j++) for (let p = sym.lowerP[j]; p < sym.lowerP[j + 1]; p++) if (sym.lowerI[p] === j) { const q = sym.lowerSrc[p], d = im ? Math.hypot(re[q], im[q]) : Math.abs(re[q]); if (d > 0) s[sym.perm[j]] = 1 / Math.sqrt(d); } return s; }
function make(sym, re, im) { const P = { sym, re: Float64Array.from(re), im: im ? Float64Array.from(im) : null }; P.F = new Factor(sym, { bits: 32, cplx: !!im, scale: scaleOf(sym, re, im) }); const r = P.F.factor(null, P.re, P.im); stat.factors++; stat.perturbed += r.perturbed; P.r = r; return P; }
function solve(P, br, bi) {
  const x = P.F.solve(br, bi); let k = 0, last = Infinity; stat.solves++;
  for (const most = mode === 'auto' ? 6 : mode; k < most && !(mode === 'auto' && last < 1e-6); k++) { const q = residual(P, br, bi, x), d = P.F.solve(q.re, q.im); plus(x, d); last = norm(d) / (norm(x) || 1); if (k === 0) stat.first = Math.max(stat.first, last); stat.corrections++; if (!(last < 1e3)) break; }
  if (mode === 'auto' && !(last < 1e-6)) stat.failed++; return x;
}
const swap = (C, name, f) => { const own = C.prototype[name]; C.prototype[name] = function (...a) { return mode === null ? own.apply(this, a) : f.call(this, ...a); }; };
const many = (P, n, b, m, out) => { const o = out ?? new Float64Array(n * m); for (let c = 0; c < m; c++) o.set(solve(P, b.subarray(c * n, (c + 1) * n), null).re, c * n); return o; };
swap(SupernodalLDLT, 'factor', function (v) { this.P = null; this.P = make(this.sym, v, null); this.ok = this.P.r.ok; this.nNeg = this.P.r.negative; this.nPerturbed = this.P.r.perturbed; return { ok: this.ok, nNeg: this.nNeg, nPerturbed: this.nPerturbed, ms: 0 }; });
swap(SupernodalLDLT, 'solve', function (b, o) { return many(this.P, this.sym.n, b, 1, o); }); swap(SupernodalLDLT, 'solveMany', function (b, m, o) { return many(this.P, this.sym.n, b, m, o); });
const size = (r, a, b) => norm(r) / (norm({ re: a, im: b }) || 1);
swap(SupernodalLDLT, 'solveRefined', function (pat, v, b) { const x = solve(this.P, b, null); return { x: x.re, relResidual: size(residual(this.P, b, null, x), b, null), steps: 0 }; });
for (const C of [ComplexSupernodalLDLT, BlockedComplexLDLT]) swap(C, 'factor', function (re, im) { this.P = null; this.P = make(this.sym, re, im); this.ok = this.P.r.ok; this.nPerturbed = this.P.r.perturbed; return { ok: this.ok, nPerturbed: this.nPerturbed, ms: 0 }; });
swap(ComplexSupernodalLDLT, 'solve', function (a, b, o) { const x = solve(this.P, a, b); if (o) { o.re.set(x.re); o.im.set(x.im); return o; } return x; });
swap(ComplexSupernodalLDLT, 'solveRefined', function (pat, re, im, a, b) { const x = solve(this.P, a, b); return { ...x, relResidual: size(residual(this.P, a, b, x), a, b), steps: 0 }; });
swap(SparseCholesky, 'factor', function (v) { this.P = null; this.P = make(this.sym, v, null); this.ok = this.P.r.ok && this.P.r.negative === 0; return this.ok; });
swap(SparseCholesky, 'solve', function (b, o) { return many(this.P, this.sym.n, b, 1, o); }); swap(SparseCholesky, 'solveMany', function (bs, os) { return bs.map((b, k) => many(this.P, this.sym.n, b, 1, os?.[k])); });

for (const sim of arg('sims').split(',')) {
  const run = async (m) => { mode = m; stat = { factors: 0, solves: 0, corrections: 0, first: 0, perturbed: 0, failed: 0 }; const spec = parseYaml(readFileSync(join(REPO, 'sims', `${sim}.yaml`), 'utf8')).data, ctx = await phys.prepareRun({ spec, hFactor: Number(arg('h', 1)) }), t = performance.now(), sol = await phys.runStudy(ctx, {}); return { sol, ms: performance.now() - t, stat }; };
  let base; try { base = await run(null); } catch (e) { console.log(JSON.stringify({ sim, error: String(e.message).slice(0, 160) })); continue; }
  const names = Object.keys(base.sol.scalars), big = (u) => Math.max(...names.filter((k) => base.sol.scalars[k].unit === u).map((k) => Math.abs(base.sol.scalars[k].value)).filter(Number.isFinite));
  for (const m of arg('modes', '0,1,auto').split(',')) {
    try {
      const r = await run(m === 'auto' ? m : Number(m)), d = [];
      for (const k of names) { const a = base.sol.scalars[k], b = r.sol.scalars[k]; if (!b) { d.push([k, Infinity, a.value]); continue; } if (!Number.isFinite(a.value) || a.value === b.value) continue; d.push([k, Math.abs(b.value - a.value) / Math.abs(a.value), a.value, Math.abs(b.value - a.value) / big(a.unit), a.unit]); }
      d.sort((p, q) => q[1] - p[1]); const w = d[0], of = (t) => d.filter((x) => x[1] > t).length, rel = d.map((x) => x[3] ?? Infinity).sort((a, b) => b - a)[0];
      console.log(JSON.stringify({ sim, mode: m, dof: base.sol.stats?.dof, numbers: names.length, above1e5: of(1e-5), above1e3: of(1e-3), worst: w ? { name: w[0], rel: +w[1].toExponential(1), value: +Number(w[2]).toPrecision(4), unit: w[4] } : null, worstOfLargest: rel === undefined ? 0 : +rel.toExponential(1), ...r.stat, first: +r.stat.first.toExponential(1) }));
    } catch (e) { console.log(JSON.stringify({ sim, mode: m, error: String(e.message).slice(0, 200), ...stat })); }
  }
}
