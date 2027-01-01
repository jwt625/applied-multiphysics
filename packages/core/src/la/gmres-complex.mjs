// SPDX-License-Identifier: GPL-3.0-or-later
// Complex restarted GMRES for a preconditioner that gives the product with the matrix along with its own answer
// (Y. Saad, M. H. Schultz, SIAM J. Sci. Stat. Comput. 7, 856 (1986), right preconditioning). Differences from krylov.mjs:
//   step(v, w): w = A M^-1 v in one call;
//   four vectors of the basis at a time in the orthogonalisation, and a second pass only when the first took away so much
//   that rounding would show: that pass keeps the basis orthogonal to round-off, which a tolerance of 1e-6 does not need;
//   the solve ends only when the true residual ||b - A x|| / ||b|| is at the tolerance.
// Vectors: split re / im Float64Arrays. The basis may be kept in 32 bit: half the memory of a solve; the sums run in 64 bit and
// the true residual decides, so that the answer is as good.

/** Share of a vector that may be left after the first pass before a second one is made. */
const AGAIN = 1e-5;
/** The same where the basis is kept in 32 bit, whose rounding shows earlier. */
const AGAIN32 = 1e-2;
/** The true residual may lie above the tolerance by this factor (the recurrence and the sum round differently). */
const SLACK = 1.02;

/** Gives the memory of arrays back at once that nobody reads again: a page otherwise fills with them until garbage is collected. */
export function letGo(...arrays) { for (const a of arrays) try { a.buffer.transfer?.(0); } catch { /* memory of WebAssembly */ } }

const norm2 = (r, i) => { let s = 0; for (let k = 0; k < r.length; k++) s += r[k] * r[k] + i[k] * i[k]; return Math.sqrt(s); };

/** h[a .. a + m - 1] = V^H w for m <= 4 vectors; h: re, im in turn */
function dots(Vr, Vi, a, m, wr, wi, h) {
  const n = wr.length;
  if (m === 4) {
    const r0 = Vr[a], i0 = Vi[a], r1 = Vr[a + 1], i1 = Vi[a + 1], r2 = Vr[a + 2], i2 = Vi[a + 2], r3 = Vr[a + 3], i3 = Vi[a + 3];
    let p0 = 0, q0 = 0, p1 = 0, q1 = 0, p2 = 0, q2 = 0, p3 = 0, q3 = 0;
    for (let k = 0; k < n; k++) {
      const x = wr[k], y = wi[k];
      p0 += r0[k] * x + i0[k] * y; q0 += r0[k] * y - i0[k] * x;
      p1 += r1[k] * x + i1[k] * y; q1 += r1[k] * y - i1[k] * x;
      p2 += r2[k] * x + i2[k] * y; q2 += r2[k] * y - i2[k] * x;
      p3 += r3[k] * x + i3[k] * y; q3 += r3[k] * y - i3[k] * x;
    }
    h[0] = p0; h[1] = q0; h[2] = p1; h[3] = q1; h[4] = p2; h[5] = q2; h[6] = p3; h[7] = q3;
    return;
  }
  for (let v = 0; v < m; v++) {
    const r = Vr[a + v], i = Vi[a + v]; let p = 0, q = 0;
    for (let k = 0; k < n; k++) { p += r[k] * wr[k] + i[k] * wi[k]; q += r[k] * wi[k] - i[k] * wr[k]; }
    h[2 * v] = p; h[2 * v + 1] = q;
  }
}
/** w += sign * sum h_v V_v for m <= 4 vectors */
function combine(Vr, Vi, a, m, h, wr, wi, sign) {
  const n = wr.length;
  if (m === 4) {
    const r0 = Vr[a], i0 = Vi[a], r1 = Vr[a + 1], i1 = Vi[a + 1], r2 = Vr[a + 2], i2 = Vi[a + 2], r3 = Vr[a + 3], i3 = Vi[a + 3];
    const p0 = sign * h[0], q0 = sign * h[1], p1 = sign * h[2], q1 = sign * h[3], p2 = sign * h[4], q2 = sign * h[5], p3 = sign * h[6], q3 = sign * h[7];
    for (let k = 0; k < n; k++) {
      const a0 = r0[k], b0 = i0[k], a1 = r1[k], b1 = i1[k], a2 = r2[k], b2 = i2[k], a3 = r3[k], b3 = i3[k];
      wr[k] += p0 * a0 - q0 * b0 + (p1 * a1 - q1 * b1) + (p2 * a2 - q2 * b2) + (p3 * a3 - q3 * b3);
      wi[k] += p0 * b0 + q0 * a0 + (p1 * b1 + q1 * a1) + (p2 * b2 + q2 * a2) + (p3 * b3 + q3 * a3);
    }
    return;
  }
  for (let v = 0; v < m; v++) {
    const r = Vr[a + v], i = Vi[a + v], p = sign * h[2 * v], q = sign * h[2 * v + 1];
    for (let k = 0; k < n; k++) { wr[k] += p * r[k] - q * i[k]; wi[k] += p * i[k] + q * r[k]; }
  }
}

/** Takes the parts along the first m (orthonormal) vectors out of w; what was taken is added to `out` (re, im in turn). */
export function orthogonalise(Vr, Vi, m, wr, wi, out) {
  const h = new Float64Array(8);
  for (let a = 0; a < m; a += 4) {
    const c = Math.min(4, m - a);
    dots(Vr, Vi, a, c, wr, wi, h); combine(Vr, Vi, a, c, h, wr, wi, -1);
    for (let v = 0; v < 2 * c; v++) out[2 * a + v] += h[v];
  }
}
/** w += sum c_v V_v over the first m vectors; c: re, im in turn */
export function combination(Vr, Vi, m, c, wr, wi) { for (let a = 0; a < m; a += 4) combine(Vr, Vi, a, Math.min(4, m - a), c.subarray(2 * a), wr, wi, 1); }

/**
 * Solve A x = b. sys.step(vr, vi, wr, wi, j): w = A M^-1 v, step j of the round; sys.precondition(ur, ui, zr, zi): z = M^-1 u; sys.product(x.., y..): y = A x.
 * An M that is not the same linear operation in every step (a solve rounded to 32 bit) is allowed when sys.combine(y, m, ur, ui, zr, zi)
 * gives the sum of y_j M^-1 v_j over the m steps of the round as they were (flexible GMRES); u is the sum of y_j v_j.
 * Options: rtol against ||b||; maxIter; restart; x0 {re, im}; work {Vr, Vi}: arrays for the basis, more are made when they
 * run out; single: the basis in 32 bit, for tolerances down to about 1e-7; onIter(iteration, relative residual). Returns {re, im, iterations, relres, converged}.
 */
export function gmresComplex(sys, br, bi, { rtol = 1e-6, maxIter = 400, restart = 50, x0 = null, work = null, single = false, onIter = null } = {}) {
  const n = br.length, xr = x0 ? Float64Array.from(x0.re) : new Float64Array(n), xi = x0 ? Float64Array.from(x0.im) : new Float64Array(n), bn = norm2(br, bi);
  if (bn === 0) return { re: xr.fill(0), im: xi.fill(0), iterations: 0, relres: 0, converged: true };
  const Vr = work?.Vr ?? [], Vi = work?.Vi ?? [], wr = new Float64Array(n), wi = new Float64Array(n);
  const Kind = single ? Float32Array : Float64Array, again = single ? AGAIN32 : AGAIN;
  const vector = (k) => { Vr[k] ??= new Kind(n); Vi[k] ??= new Kind(n); };
  // the upper triangle R of H = Q R, by columns (re, im in turn); rotations c (real), s (complex); g: right side
  const R = [], c = new Float64Array(restart), s = new Float64Array(2 * restart), g = new Float64Array(2 * restart + 2);
  let it = 0, relres = 1, fresh = !x0, before = Infinity, ur = null, ui = null;
  const end = (converged) => { letGo(wr, wi, ...(ur ? [ur, ui] : []), ...(work ? [] : [...Vr, ...Vi])); return { re: xr, im: xi, iterations: it, relres, converged }; };
  for (;;) {
    if (fresh) { wr.set(br); wi.set(bi); } else { sys.product(xr, xi, wr, wi); for (let k = 0; k < n; k++) { wr[k] = br[k] - wr[k]; wi[k] = bi[k] - wi[k]; } }
    fresh = false;
    const beta = norm2(wr, wi); relres = beta / bn;
    if (relres <= rtol * SLACK) return end(true);
    // a round that brought nothing will not do so next time
    if (it >= maxIter || !(relres < before)) return end(false);
    before = relres;
    vector(0); for (let k = 0; k < n; k++) { Vr[0][k] = wr[k] / beta; Vi[0][k] = wi[k] / beta; }
    g.fill(0); g[0] = beta;
    let j = 0;
    for (; j < restart && it < maxIter;) {
      sys.step(Vr[j], Vi[j], wr, wi, j);
      const h = R[j] ??= new Float64Array(2 * restart + 2), size = norm2(wr, wi); h.fill(0);
      orthogonalise(Vr, Vi, j + 1, wr, wi, h);
      let left = norm2(wr, wi);
      if (left < again * size) { orthogonalise(Vr, Vi, j + 1, wr, wi, h); left = norm2(wr, wi); }
      for (let i = 0; i < j; i++) {
        const ar = h[2 * i], ai = h[2 * i + 1], dr = h[2 * i + 2], di = h[2 * i + 3], sr = s[2 * i], si = s[2 * i + 1];
        h[2 * i] = c[i] * ar + (sr * dr - si * di); h[2 * i + 1] = c[i] * ai + (sr * di + si * dr);
        h[2 * i + 2] = -(sr * ar + si * ai) + c[i] * dr; h[2 * i + 3] = -(sr * ai - si * ar) + c[i] * di;
      }
      const ar = h[2 * j], ai = h[2 * j + 1], na = Math.hypot(ar, ai), r = Math.hypot(na, left);
      const cj = na === 0 ? 0 : na / r, sr = na === 0 ? 1 : ((ar / na) * left) / r, si = na === 0 ? 0 : ((ai / na) * left) / r;
      c[j] = cj; s[2 * j] = sr; s[2 * j + 1] = si;
      h[2 * j] = cj * ar + sr * left; h[2 * j + 1] = cj * ai + si * left;
      const p = g[2 * j], q = g[2 * j + 1];
      g[2 * j] = cj * p; g[2 * j + 1] = cj * q; g[2 * j + 2] = -(sr * p + si * q); g[2 * j + 3] = -(sr * q - si * p);
      relres = Math.hypot(g[2 * j + 2], g[2 * j + 3]) / bn;
      j++; it++;
      onIter?.(it, relres);
      if (relres <= rtol || !(left > 0)) break;
      if (j < restart) { vector(j); const f = 1 / left, a = Vr[j], b = Vi[j]; for (let k = 0; k < n; k++) { a[k] = wr[k] * f; b[k] = wi[k] * f; } }
    }
    // R y = g, x += M^-1 (V y)
    const y = new Float64Array(2 * j);
    for (let i = j - 1; i >= 0; i--) {
      let p = g[2 * i], q = g[2 * i + 1];
      for (let k = i + 1; k < j; k++) { const a = R[k][2 * i], b = R[k][2 * i + 1]; p -= a * y[2 * k] - b * y[2 * k + 1]; q -= a * y[2 * k + 1] + b * y[2 * k]; }
      const a = R[i][2 * i], b = R[i][2 * i + 1], d = a * a + b * b;
      y[2 * i] = (p * a + q * b) / d; y[2 * i + 1] = (q * a - p * b) / d;
    }
    if (ur) { ur.fill(0); ui.fill(0); } else { ur = new Float64Array(n); ui = new Float64Array(n); }
    combination(Vr, Vi, j, y, ur, ui);
    if (sys.combine) sys.combine(y, j, ur, ui, wr, wi); else sys.precondition(ur, ui, wr, wi);
    for (let k = 0; k < n; k++) { xr[k] += wr[k]; xi[k] += wi[k]; }
  }
}
