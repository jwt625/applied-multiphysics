// SPDX-License-Identifier: GPL-3.0-or-later
// 32 bit factor and solve against 64 bit on captured matrices (DevLog-100, job 0C, question 4): error of the plain 32 bit
// answer, size of the first correction (64 bit residual), error after one and more corrections, steps of GMRES with the
// factor as preconditioner; with and without scaling to a unit diagonal. Errors: relative 2-norm against the refined 64 bit answer.
//   node packages/core/bench/scale/single.mjs FILE... [--order amd|graph|own] [--near 1e-2,1e-4] [--tol 1e-7]
// --near d: the matrix is shifted by a multiple of its diagonal to a relative distance d from its nearest eigenvalue.
import { readMatrix } from './read.mjs';
import { graphDissection } from './nd.mjs';
import { Factor, unitScale, residual, norm, apart, plus, gmresWith } from './mf.mjs';
import { analyze } from '../../src/la/sparse.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const order = arg('order', 'graph'), near = arg('near', ''), pivotTol = Number(arg('tol', 1e-7)), f = (x) => Number(x.toExponential(2));

function study(name, M, sym, re, im, extra) {
  const { pat } = M, cplx = !!im, n = pat.n, b = { re: M.b ?? new Float64Array(n).fill(1), im: cplx ? M.bi ?? new Float64Array(n) : null }, s = unitScale(pat, re, im);
  const exact = (() => {
    let F = new Factor(sym, { bits: 64, cplx, scale: s }); const r = F.factor(pat, re, im); if (!r.ok) return null; const x = F.solve(b.re, b.im); let last = 0;
    for (let k = 0; k < 3; k++) { const q = residual(pat, re, im, b, x), d = F.solve(q.re, q.im); plus(x, d); last = norm(d) / norm(x); }
    // smallest eigenvalue of the scaled matrix by inverse iteration: condition number and place of the nearest singular shift
    let v = { re: Float64Array.from({ length: n }, (_, i) => Math.sin(1 + i * 1.7) * s[i]), im: cplx ? new Float64Array(n) : null }, lam = 0, big = 0;
    // D = S^-2: A v = lam D v
    for (let k = 0; k < 25; k++) { const w = F.solve(v.re.map((a, i) => a / s[i] ** 2), cplx ? v.im.map((a, i) => a / s[i] ** 2) : null); const dn = Math.sqrt(w.re.reduce((t, a, i) => t + (a * a + (cplx ? w.im[i] ** 2 : 0)) / s[i] ** 2, 0)), up = v.re.reduce((t, a, i) => t + (a * w.re[i] + (cplx ? v.im[i] * w.im[i] : 0)) / s[i] ** 2, 0); lam = (k ? 1 : 1) * Math.sign(up) / dn; v = { re: w.re.map((a) => a / dn), im: cplx ? w.im.map((a) => a / dn) : null }; }
    let u = v.re.map((_, i) => Math.cos(i * 2.3)); const zero = { re: new Float64Array(n), im: cplx ? new Float64Array(n) : null };
    for (let k = 0; k < 15; k++) { const q = residual(pat, re, im, zero, { re: u.map((a, i) => a * s[i]), im: cplx ? new Float64Array(n) : null }).re.map((a, i) => a * s[i]); big = norm({ re: q }) / norm({ re: u }); const m = norm({ re: q }); u = q.map((a) => a / m); }
    F = null; return { x, last, perturbed: r.perturbed, lam, cond: big / Math.abs(lam) };
  })();
  if (!exact) { console.log(JSON.stringify({ name, ...extra, failed: '64 bit' })); return null; }
  for (const scaled of [false, true]) {
    const F = new Factor(sym, { bits: 32, cplx, scale: scaled ? s : null }), r = F.factor(pat, re, im, { pivotTol });
    if (!r.ok) { console.log(JSON.stringify({ name, ...extra, scaled, cond: f(exact.cond), failed: 'pivot not finite' })); continue; }
    const x = F.solve(b.re, b.im), err = [apart(x, exact.x)], corr = [], res = []; let first = err[0];
    for (let k = 0; k < 8; k++) { const q = residual(pat, re, im, b, x); res.push(norm(q) / norm(b)); const d = F.solve(q.re, q.im); corr.push(norm(d) / norm(x)); plus(x, d); err.push(apart(x, exact.x)); if (!(err.at(-1) < 1e12)) break; }
    const need = (t) => { const k = err.findIndex((e) => e < t); return k < 0 ? null : k; }; let g6 = null;
    const g = gmresWith(pat, re, im, b, (v) => F.solve(v.re, v.im), { steps: 25, stop: 1e-10, seen: (k, rel, sol) => { if (g6 === null && apart(sol(), exact.x) < 1e-6) g6 = k; } });
    console.log(JSON.stringify({ name, ...extra, n, complex: cplx, order, scaled, cond: f(exact.cond), lam: f(exact.lam), pert64: exact.perturbed, pert32: r.perturbed, err0: f(first), corr1: f(corr[0]), err1: f(err[1]), err2: f(err[2] ?? NaN), best: f(Math.min(...err)), stepsTo1e6: need(1e-6), gmresTo1e6: g6, res0: f(res[0]), stepsRes1e10: res.findIndex((v) => v < 1e-10), gmresRes1e10: g.rel < 1e-10 ? g.steps : null }));
  }
  return { ...exact, s };
}
for (const file of process.argv.slice(2).filter((a) => a.endsWith('.bin'))) {
  const M = readMatrix(file), name = file.split('/').pop().slice(0, -4), sym = analyze(M.pat, order === 'amd' ? {} : { perm: order === 'own' ? M.perm : graphDissection(M.pat, { leaf: 200 }) });
  const e = study(name, M, sym, M.re, M.im, {});
  if (e && near) for (const d of near.split(',').map(Number)) {
    // A - t D with t = lam (1 - d): the nearest eigenvalue becomes lam d
    const re = M.re.slice(), t = e.lam * (1 - d); for (let i = 0; i < M.pat.n; i++) for (let p = M.pat.rowptr[i]; p < M.pat.rowptr[i + 1]; p++) if (M.pat.colidx[p] === i) re[p] -= t / e.s[i] ** 2;
    study(name, M, sym, re, M.im, { near: d });
  }
}
