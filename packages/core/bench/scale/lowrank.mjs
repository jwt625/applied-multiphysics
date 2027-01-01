// SPDX-License-Identifier: GPL-3.0-or-later
// Rank of the tiles of large fronts (DevLog-100, job 0C, question 5). The matrix is scaled to a unit diagonal, ordered by
// graph dissection with the unknowns of a separator sorted by place. A tile of G = L sqrt|D| is cut off where the rest is
// below eps in the Frobenius norm (pivoted Gram-Schmidt).
//   node packages/core/bench/scale/lowrank.mjs FILE [--fronts 5] [--blocks 128,256] [--solve 1e-6,1e-4,1e-3]
// --solve: all tiles of fronts with at least 256 pivots are replaced by their low-rank form, then the factor is used as a solver.
import { readMatrix } from './read.mjs';
import { graphDissection, byPlace } from './nd.mjs';
import { Factor, unitScale, residual, norm, apart, plus, gmresWith } from './mf.mjs';
import { analyze } from '../../src/la/sparse.mjs';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const file = process.argv[2], M = readMatrix(file), { pat, re, im } = M, cplx = !!im, name = file.split('/').pop().slice(0, -4), EPS = [1e-4, 1e-6, 1e-8, 1e-10];
let perm = graphDissection(pat, { leaf: 200, sort: byPlace(M.xyz) }); const sym = analyze(pat, { perm }); perm = null;
const s = unitScale(pat, re, im), F = new Factor(sym, { bits: 64, cplx, fma: true, scale: s }); { const r = F.factor(pat, re, im); if (!r.ok) throw new Error('factor'); console.error(name, 'factor ms', r.ms.toFixed(0)); }
const { superStart, Sp, Lxp, nsuper } = sym, mOf = (q) => Sp[q + 1] - Sp[q], ncOf = (q) => superStart[q + 1] - superStart[q];

/** tile rows [i0, i1), columns [c0, c1) of front q: pivoted QR until the rest is below stop; ranks at each eps; writes back when `put` */
function tile(q, i0, i1, c0, c1, eps, put) {
  const m = mOf(q), f = superStart[q], h = i1 - i0, w = c1 - c0, A = new Float64Array(h * w), B = cplx ? new Float64Array(h * w) : null, d = new Float64Array(w), cn = new Float64Array(w);
  for (let c = 0; c < w; c++) { d[c] = Math.sqrt(cplx ? Math.hypot(F.Dr[f + c0 + c], F.Di[f + c0 + c]) : Math.abs(F.Dr[f + c0 + c])); const o = Lxp[q] + (c0 + c) * m + i0; let t = 0; for (let i = 0; i < h; i++) { const a = (A[c * h + i] = F.L[o + i] * d[c]); t += a * a; if (cplx) { const b = (B[c * h + i] = F.LI[o + i] * d[c]); t += b * b; } } cn[c] = t; }
  const ranks = new Array(eps.length).fill(-1), stop = Math.min(...eps), Q = []; let k = 0;
  const R = put ? [] : null;
  for (;; k++) {
    let sum = 0, big = -1, at = -1; for (let c = 0; c < w; c++) if (cn[c] >= 0) { sum += cn[c]; if (cn[c] > big) { big = cn[c]; at = c; } }
    const rest = Math.sqrt(Math.max(0, sum)); eps.forEach((e, j) => { if (ranks[j] < 0 && rest <= e) ranks[j] = k; });
    if (rest <= stop || k === Math.min(h, w) || at < 0) break;
    const qr = A.slice(at * h, (at + 1) * h), qi = cplx ? B.slice(at * h, (at + 1) * h) : null; let nn = 0; for (let i = 0; i < h; i++) nn += qr[i] * qr[i] + (cplx ? qi[i] * qi[i] : 0); nn = Math.sqrt(nn);
    for (let i = 0; i < h; i++) { qr[i] /= nn; if (cplx) qi[i] /= nn; }
    const row = put ? [new Float64Array(w), cplx ? new Float64Array(w) : null] : null; if (put) row[0][at] = nn; cn[at] = -1;
    for (let c = 0; c < w; c++) {
      if (cn[c] < 0) continue; const o = c * h; let x = 0, y = 0, t = 0;
      if (!cplx) { for (let i = 0; i < h; i++) x += qr[i] * A[o + i]; for (let i = 0; i < h; i++) { const a = (A[o + i] -= x * qr[i]); t += a * a; } }
      else { for (let i = 0; i < h; i++) { x += qr[i] * A[o + i] + qi[i] * B[o + i]; y += qr[i] * B[o + i] - qi[i] * A[o + i]; } for (let i = 0; i < h; i++) { const a = (A[o + i] -= x * qr[i] - y * qi[i]), b = (B[o + i] -= x * qi[i] + y * qr[i]); t += a * a + b * b; } }
      cn[c] = t; if (put) { row[0][c] = x; if (cplx) row[1][c] = y; }
    }
    if (put) { Q.push([qr, qi]); R.push(row); }
  }
  for (let j = 0; j < ranks.length; j++) if (ranks[j] < 0) ranks[j] = Math.min(h, w);
  if (put) for (let c = 0; c < w; c++) { const o = Lxp[q] + (c0 + c) * m + i0, g = 1 / (d[c] || 1); for (let i = 0; i < h; i++) { let x = 0, y = 0; for (let r = 0; r < k; r++) { const a = Q[r][0][i], p = R[r][0][c]; if (!cplx) x += a * p; else { const b = Q[r][1][i], u = R[r][1][c]; x += a * p - b * u; y += a * u + b * p; } } F.L[o + i] = x * g; if (cplx) F.LI[o + i] = y * g; } }
  return ranks;
}
const cuts = (a, b, size) => { const n = Math.max(1, Math.round((b - a) / size)), r = []; for (let i = 0; i <= n; i++) r.push(a + Math.round(((b - a) * i) / n)); return r; };
const grid = (q, size) => { const nc = ncOf(q), m = mOf(q), cs = cuts(0, nc, size); return { cs, rs: m > nc ? [...cs, ...cuts(nc, m, size).slice(1)] : cs }; };

const big = Array.from({ length: nsuper }, (_, q) => q).sort((a, b) => mOf(b) - mOf(a)), flop = (q) => { let t = 0; for (let c = 0; c < ncOf(q); c++) t += (mOf(q) - c) ** 2; return t; };
const all = { stored: 0, flops: 0 }; for (let q = 0; q < nsuper; q++) { all.stored += mOf(q) * ncOf(q) - (ncOf(q) * (ncOf(q) - 1)) / 2; all.flops += flop(q); }
const wide = big.filter((q) => ncOf(q) >= 192), top = wide.slice(0, Number(arg('fronts', 5)));
for (const size of arg('blocks', '128,256').split(',').map(Number)) for (const q of top) {
  const { cs, rs } = grid(q, size), nk = cs.length - 1, ni = rs.length - 1, rank = EPS.map(() => Array.from({ length: ni }, () => new Int32Array(nk))), t0 = performance.now();
  for (let k = 0; k < nk; k++) for (let i = k + 1; i < ni; i++) tile(q, rs[i], rs[i + 1], cs[k], cs[k + 1], EPS, false).forEach((r, e) => { rank[e][i][k] = r; });
  const len = (a, i) => a[i + 1] - a[i];
  const res = EPS.map((eps, e) => {
    let mem = 0, full = 0, work = 0, dense = 0, sum = 0, tiles = 0, press = 0; const lo = []; 
    for (let k = 0; k < nk; k++) {
      const w = len(cs, k); mem += (w * w) / 2; full += (w * w) / 2; work += (w * w * w) / 3; dense += (w * w * w) / 3;
      for (let i = k + 1; i < ni; i++) {
        const h = len(rs, i), r = rank[e][i][k], low = r * (h + w) < h * w; lo.push(r); sum += r; tiles++; full += h * w; mem += low ? r * (h + w) : h * w; dense += h * w * w; work += low ? r * w * w : h * w * w; press += 4 * h * w * r;
        for (let j = k + 1; j <= i; j++) { const g = len(rs, j), z = rank[e][j][k], lz = z * (g + w) < g * w, half = i === j ? 0.5 : 1; dense += 2 * h * g * w * half; work += half * (low && lz ? Math.min(2 * r * z * w + 2 * h * r * z + 2 * h * z * g, 2 * r * z * w + 2 * g * r * z + 2 * g * r * h, 2 * h * g * w) : low ? Math.min(2 * r * w * g + 2 * h * r * g, 2 * h * g * w) : lz ? Math.min(2 * z * w * h + 2 * h * z * g, 2 * h * g * w) : 2 * h * g * w); }
      }
    }
    lo.sort((a, b) => a - b); return { eps, meanRank: +(sum / tiles).toFixed(0), medianRank: lo[lo.length >> 1], memoryLeft: +(mem / full).toFixed(3), workLeft: +(work / dense).toFixed(3), withCompression: +((work + press) / dense).toFixed(3) };
  });
  console.log(JSON.stringify({ name, complex: cplx, block: size, front: mOf(q), pivots: ncOf(q), tiles: ((ni * 2 - nk - 1) * nk) / 2, shareOfFactor: +((mOf(q) * ncOf(q) - ncOf(q) ** 2 / 2) / all.stored).toFixed(3), shareOfFlops: +(flop(q) / all.flops).toFixed(3), s: +((performance.now() - t0) / 1000).toFixed(1), res }));
}
if (arg('solve')) {
  const n = pat.n, b = { re: M.b ?? new Float64Array(n).fill(1), im: cplx ? M.bi ?? new Float64Array(n) : null }, x0 = F.solve(b.re, b.im); for (let k = 0; k < 2; k++) { const r = residual(pat, re, im, b, x0); plus(x0, F.solve(r.re, r.im)); }
  const use = wide.filter((q) => ncOf(q) >= 256);
  for (const eps of arg('solve').split(',').map(Number)) {
    let mem = 0, full = 0, sum = 0, tiles = 0; const t0 = performance.now();
    for (const q of use) { const { cs, rs } = grid(q, 128); for (let k = 0; k < cs.length - 1; k++) for (let i = k + 1; i < rs.length - 1; i++) { const [r] = tile(q, rs[i], rs[i + 1], cs[k], cs[k + 1], [eps], true), h = rs[i + 1] - rs[i], w = cs[k + 1] - cs[k]; full += h * w; mem += Math.min(h * w, r * (h + w)); sum += r; tiles++; } }
    const x = F.solve(b.re, b.im), e0 = apart(x, x0); const errs = [e0]; let c1 = 0; for (let k = 0; k < 5; k++) { const r = residual(pat, re, im, b, x), d = F.solve(r.re, r.im); if (!k) c1 = norm(d) / norm(x); plus(x, d); errs.push(apart(x, x0)); if (!(errs.at(-1) < 1e6)) break; }
    let g6 = null; const g = gmresWith(pat, re, im, b, (v) => F.solve(v.re, v.im), { steps: 40, stop: 1e-9, seen: (k, rel, sol) => { if (g6 === null && apart(sol(), x0) < 1e-6) g6 = k; } });
    console.log(JSON.stringify({ name, complex: cplx, solveWith: eps, fronts: use.length, meanRank: +(sum / tiles).toFixed(0), tilesShareOfFactor: +(full / all.stored).toFixed(3), factorLeft: +((all.stored - full + mem) / all.stored).toFixed(3), err0: +e0.toExponential(1), corr1: +c1.toExponential(1), errs: errs.map((v) => +v.toExponential(1)), gmresTo1e6: g6, gmresRel: +g.rel.toExponential(1), s: +((performance.now() - t0) / 1000).toFixed(0) }));
  }
}
