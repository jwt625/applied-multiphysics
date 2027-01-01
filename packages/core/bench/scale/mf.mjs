// SPDX-License-Identifier: GPL-3.0-or-later
// Prototype of a multifrontal LDL^T on the analysis of la/sparse.mjs with the cache-blocked front of dense.mjs: real or
// complex symmetric, 64 or 32 bit (DevLog-100, job 0C). Correction and Krylov steps use the 64 bit matrix. For measurements.
import { DenseFront } from './dense.mjs';
import { updateStackSize } from '../../src/la/ldlt.mjs';

/** the matrix scaled to a unit diagonal: s_i = |a_ii|^-1/2 (1 where the diagonal is zero) */
export function unitScale(pat, re, im) {
  const { n, rowptr, colidx } = pat, s = new Float64Array(n).fill(1);
  for (let i = 0; i < n; i++) for (let p = rowptr[i]; p < rowptr[i + 1]; p++) if (colidx[p] === i) { const d = im ? Math.hypot(re[p], im[p]) : Math.abs(re[p]); if (d > 0) s[i] = 1 / Math.sqrt(d); }
  return s;
}

/** both sweeps of the solve, one function per kind of number so that the compiler sees one type */
const made = new Map();
function sweeps(bits, cplx) {
  const k = `${bits}${cplx}`;
  if (!made.has(k)) made.set(k, new Function('n', 'nsuper', 'superStart', 'Sp', 'Si', 'Lxp', 'L', 'LI', 'Dr', 'Di', 'y', 'z', 't', 'u', SWEEPS.replaceAll('CPLX', String(cplx)).replaceAll('R(', bits === 64 ? '(' : 'Math.fround(')));
  return made.get(k);
}
const SWEEPS = `
    for (let s = 0; s < nsuper; s++) {
      const f = superStart[s], nc = superStart[s + 1] - f, r0 = Sp[s], m = Sp[s + 1] - r0, lo = Lxp[s];
      for (let i = 0; i < m; i++) { t[i] = i < nc ? y[f + i] : 0; if (CPLX) u[i] = i < nc ? z[f + i] : 0; }
      for (let c = 0; c < nc; c++) { const q = lo + c * m, a = t[c]; if (!CPLX) for (let i = c + 1; i < m; i++) t[i] -= R(L[q + i] * a); else { const b = u[c]; for (let i = c + 1; i < m; i++) { const g = L[q + i], h = LI[q + i]; t[i] -= R(R(g * a) - R(h * b)); u[i] -= R(R(g * b) + R(h * a)); } } }
      for (let i = 0; i < nc; i++) { y[f + i] = t[i]; if (CPLX) z[f + i] = u[i]; }
      for (let i = nc; i < m; i++) { y[Si[r0 + i]] += t[i]; if (CPLX) z[Si[r0 + i]] += u[i]; }
    }
    for (let j = 0; j < n; j++) if (!CPLX) y[j] /= Dr[j]; else { const a = Dr[j], b = Di[j], d = a * a + b * b, p = y[j], q = z[j]; y[j] = (p * a + q * b) / d; z[j] = (q * a - p * b) / d; }
    for (let s = nsuper - 1; s >= 0; s--) {
      const f = superStart[s], nc = superStart[s + 1] - f, r0 = Sp[s], m = Sp[s + 1] - r0, lo = Lxp[s];
      for (let i = 0; i < m; i++) { const q = Si[r0 + i]; t[i] = y[q]; if (CPLX) u[i] = z[q]; }
      for (let c = nc - 1; c >= 0; c--) {
        const q = lo + c * m; let a = t[c];
        if (!CPLX) { for (let i = c + 1; i < m; i++) a = R(a - R(L[q + i] * t[i])); t[c] = a; }
        else { let b = u[c]; for (let i = c + 1; i < m; i++) { const g = L[q + i], h = LI[q + i], p = t[i], e = u[i]; a = R(a - R(R(g * p) - R(h * e))); b = R(b - R(R(g * e) + R(h * p))); } t[c] = a; u[c] = b; }
      }
      for (let i = 0; i < nc; i++) { y[f + i] = t[i]; if (CPLX) z[f + i] = u[i]; }
    }
`;

export class Factor {
  constructor(sym, { bits = 64, cplx = false, fma = false, nb = 128, time = false, scale = null } = {}) {
    Object.assign(this, { sym, bits, cplx, time, scale });
    this.T = bits === 64 ? Float64Array : Float32Array;
    this.K = new DenseFront(sym.maxFront, { bits, cplx, fma, nb });
    const nL = sym.Lxp[sym.nsuper];
    this.L = new this.T(nL); this.LI = cplx ? new this.T(nL) : null;
    this.Dr = new this.T(sym.n); this.Di = cplx ? new this.T(sym.n) : null;
  }
  /** scaled value of slot p between new rows i and j */
  factor(pat, re, im, { pivotTol = this.bits === 64 ? 1e-13 : 1e-7 } = {}) {
    const { sym, K, L, LI, Dr, Di, cplx, scale, time, T } = this, { n, perm, nsuper, superStart, Sp, Si, Lxp, lowerP, lowerI, lowerSrc, childHead, childNext } = sym;
    const t0 = performance.now(), F = K.F, FI = K.FI, rel = new Int32Array(n), ix = new Int32Array(sym.maxFront), size = updateStackSize(sym), up = new T(size), ui = cplx ? new T(size) : null, at = new Float64Array(nsuper);
    const sc = scale ? Float64Array.from(perm, (v) => scale[v]) : null;
    let amax = 0; for (let j = 0; j < n; j++) for (let p = lowerP[j]; p < lowerP[j + 1]; p++) if (lowerI[p] === j) { const q = lowerSrc[p], s = sc ? sc[j] * sc[j] : 1; amax = Math.max(amax, s * (cplx ? Math.hypot(re[q], im[q]) : Math.abs(re[q]))); }
    const tau = pivotTol * (amax || 1), st = { perturbed: 0, negative: 0 }; let top = 0, tFront = 0, tJoin = 0;
    const ms = time ? (this.frontMs = new Float32Array(nsuper)) : null, mj = time ? (this.joinMs = new Float32Array(nsuper)) : null;
    for (let s = 0; s < nsuper; s++) {
      const ta = time ? performance.now() : 0, f = superStart[s], nc = superStart[s + 1] - f, r0 = Sp[s], m = Sp[s + 1] - r0, ld = K.pad(m);
      for (let r = 0; r < m; r++) rel[Si[r0 + r]] = r;
      if (m < 48) for (let b = 0; b < m; b++) { for (let a = b * ld + b, e = (b + 1) * ld; a < e; a++) F[a] = 0; if (cplx) for (let a = b * ld + b, e = (b + 1) * ld; a < e; a++) FI[a] = 0; }
      else for (let b = 0; b < m; b++) { F.fill(0, b * ld + b, (b + 1) * ld); if (cplx) FI.fill(0, b * ld + b, (b + 1) * ld); }
      for (let c = 0; c < nc; c++) { const j = f + c, cb = c * ld; for (let p = lowerP[j]; p < lowerP[j + 1]; p++) { const i = lowerI[p], w = sc ? sc[i] * sc[j] : 1, q = lowerSrc[p]; F[rel[i] + cb] += w * re[q]; if (cplx) FI[rel[i] + cb] += w * im[q]; } }
      for (let ch = childHead[s]; ch !== -1; ch = childNext[ch]) {
        const off = at[ch], c0 = Sp[ch] + superStart[ch + 1] - superStart[ch], mu = Sp[ch + 1] - c0;
        for (let a = 0; a < mu; a++) ix[a] = rel[Si[c0 + a]];
        for (let b = 0; b < mu; b++) { const cb = ix[b] * ld, ub = off + b * mu; for (let a = b; a < mu; a++) F[ix[a] + cb] += up[ub + a]; if (cplx) for (let a = b; a < mu; a++) FI[ix[a] + cb] += ui[ub + a]; }
        top = off;
      }
      const tb = time ? performance.now() : 0;
      if (!K.front(m, nc, tau, st)) return { ok: false, ...st, ms: performance.now() - t0 };
      const tc = time ? performance.now() : 0;
      for (let c = 0; c < nc; c++) { const o = Lxp[s] + c * m; if (m < 48) { for (let i = c; i < m; i++) L[o + i] = F[c * ld + i]; if (cplx) for (let i = c; i < m; i++) LI[o + i] = FI[c * ld + i]; } else { L.set(F.subarray(c * ld, c * ld + m), o); if (cplx) LI.set(FI.subarray(c * ld, c * ld + m), o); } if (cplx) { Dr[f + c] = K.D[2 * c]; Di[f + c] = K.D[2 * c + 1]; } else Dr[f + c] = K.D[c]; }
      const mu = m - nc; at[s] = top;
      for (let b = 0; b < mu; b++) { const src = (nc + b) * ld + nc, d = top + b * mu; if (mu < 48) { for (let a = b; a < mu; a++) up[d + a] = F[src + a]; if (cplx) for (let a = b; a < mu; a++) ui[d + a] = FI[src + a]; } else { up.set(F.subarray(src + b, src + mu), d + b); if (cplx) ui.set(FI.subarray(src + b, src + mu), d + b); } }
      top += mu * mu;
      if (time) { const te = performance.now(); ms[s] = tc - tb; mj[s] = tb - ta + te - tc; tFront += tc - tb; tJoin += mj[s]; }
    }
    return { ok: true, ...st, ms: performance.now() - t0, frontMs: tFront, joinMs: tJoin };
  }
  /** solve in the precision of the factor; b and the answer 64 bit in the original order */
  solve(br, bi = null) {
    const { sym, L, LI, Dr, Di, cplx, scale, T } = this, { n, perm, nsuper, superStart, Sp, Si, Lxp, maxFront } = sym, y = new T(n), z = cplx ? new T(n) : null, t = new T(maxFront), u = cplx ? new T(maxFront) : null;
    for (let i = 0; i < n; i++) { const v = perm[i], w = scale ? scale[v] : 1; y[i] = w * br[v]; if (cplx) z[i] = w * bi[v]; }
    sweeps(this.bits, cplx)(n, nsuper, superStart, Sp, Si, Lxp, L, LI, Dr, Di, y, z, t, u);
    const x = new Float64Array(n), xi = cplx ? new Float64Array(n) : null;
    for (let i = 0; i < n; i++) { const v = perm[i], w = scale ? scale[v] : 1; x[v] = w * y[i]; if (cplx) xi[v] = w * z[i]; }
    return { re: x, im: xi };
  }
}

export const norm = (v) => { let s = 0; for (const a of [v.re, v.im]) if (a) for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s); };
/** |a - b| / |b| */
export const apart = (a, b) => { let s = 0; for (const [p, q] of [[a.re, b.re], [a.im, b.im]]) if (p) for (let i = 0; i < p.length; i++) s += (p[i] - q[i]) ** 2; return Math.sqrt(s) / norm(b); };
export function residual(pat, re, im, b, x) {
  const { n, rowptr, colidx } = pat, r = { re: new Float64Array(n), im: im ? new Float64Array(n) : null };
  for (let i = 0; i < n; i++) { let s = b.re[i], t = im ? b.im[i] : 0; for (let p = rowptr[i]; p < rowptr[i + 1]; p++) { const j = colidx[p]; if (im) { s -= re[p] * x.re[j] - im[p] * x.im[j]; t -= re[p] * x.im[j] + im[p] * x.re[j]; } else s -= re[p] * x.re[j]; } r.re[i] = s; if (im) r.im[i] = t; }
  return r;
}
export const plus = (x, d) => { for (const k of ['re', 'im']) if (x[k]) for (let i = 0; i < x[k].length; i++) x[k][i] += d[k][i]; return x; };
/** FGMRES without restart, right preconditioner `apply`; calls seen(k, relative residual, solution()) each step */
export function gmresWith(pat, re, im, b, apply, { steps = 30, stop = 1e-10, seen = () => {} } = {}) {
  const V = [], Z = [], H = [], n = pat.n, nb = norm(b), zero = { re: new Float64Array(n), im: im ? new Float64Array(n) : null };
  const dot = (a, c) => { let s = 0, t = 0; for (let i = 0; i < n; i++) { s += a.re[i] * c.re[i]; if (im) { s += a.im[i] * c.im[i]; t += a.re[i] * c.im[i] - a.im[i] * c.re[i]; } } return [s, t]; };
  const mul = (v, k) => ({ re: v.re.map((a) => a * k), im: im ? v.im.map((a) => a * k) : null });
  V.push(mul(b, 1 / nb)); const g = [[nb, 0]], rot = []; let y = [];
  const cm = (a, c) => [a[0] * c[0] - a[1] * c[1], a[0] * c[1] + a[1] * c[0]], cj = (a) => [a[0], -a[1]];
  const solution = () => { const k = H.length; y = new Array(k); for (let i = k - 1; i >= 0; i--) { let s = g[i]; for (let j = i + 1; j < k; j++) { const p = cm(H[j][i], y[j]); s = [s[0] - p[0], s[1] - p[1]]; } const d = H[i][i], q = d[0] ** 2 + d[1] ** 2; y[i] = [(s[0] * d[0] + s[1] * d[1]) / q, (s[1] * d[0] - s[0] * d[1]) / q]; } const x = { re: zero.re.slice(), im: im ? zero.im.slice() : null }; for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const a = Z[j].re[i]; if (im) { const c = Z[j].im[i]; x.re[i] += a * y[j][0] - c * y[j][1]; x.im[i] += a * y[j][1] + c * y[j][0]; } else x.re[i] += a * y[j][0]; } return x; };
  let rel = 1;
  for (let k = 0; k < steps; k++) {
    Z.push(apply(V[k])); const w = mul(residual(pat, re, im, zero, Z[k]), -1), h = [];
    for (let j = 0; j <= k; j++) { const c = dot(V[j], w); h.push(c); for (let i = 0; i < n; i++) { w.re[i] -= c[0] * V[j].re[i] - (im ? c[1] * V[j].im[i] : 0); if (im) w.im[i] -= c[0] * V[j].im[i] + c[1] * V[j].re[i]; } }
    const hn = norm(w); V.push(mul(w, 1 / hn));
    for (let j = 0; j < k; j++) { const [c, s] = rot[j], a = h[j], d = h[j + 1], p = cm(s, d), q = cm(cj(s), a); h[j] = [c * a[0] + p[0], c * a[1] + p[1]]; h[j + 1] = [c * d[0] - q[0], c * d[1] - q[1]]; }
    const a = h[k], ma = Math.hypot(...a), R = Math.hypot(ma, hn), c = ma / R, ph = ma ? [a[0] / ma, a[1] / ma] : [1, 0], s = [ph[0] * hn / R, ph[1] * hn / R];
    rot.push([c, s]); h[k] = [ph[0] * R, ph[1] * R]; H.push(h); const e = g[k], q = cm(cj(s), e); g[k] = [c * e[0], c * e[1]]; g.push([-q[0], -q[1]]);
    rel = Math.hypot(...g[k + 1]) / nb; seen(k + 1, rel, solution);
    if (!(rel > stop)) break;
  }
  return { x: solution(), steps: H.length, rel };
}
