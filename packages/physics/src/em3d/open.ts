// SPDX-License-Identifier: GPL-3.0-or-later
// Open boundaries of the driven 3D wave solver: matched layers (box, spherical shell), the plane-wave source and the
// far field. Source and far field share one functional over the background cells. With chi = 1 at the scatterer and 0 at
// the open boundary (linear in every cell) the unknown is U = E_sc + chi E_inc, and
//   source:     int (grad chi x E_inc) . curl W - curl E_inc . (grad chi x W),
//   far field:  4 pi F . p = int curl E . (grad chi x w) - curl w . (grad chi x E),  w = p exp(j k r^ . r), p normal to r^,
// with E ~ F exp(-j k r) / r. Both follow from Green's identity in the homogeneous background.

import type { Mesh } from '@amp/spec/types';
import { gaussLegendre01 } from '../common/quad.ts';
import type { Tensor } from './elements.ts';
import { cvec, type CVec, type DrivenSolver, type Layer } from './solver.ts';

export interface LayerSpec { cell: Uint8Array; shape: 'box' | 'sphere'; center: [number, number, number]; R0: number; order: number }

const diag = (re: Float64Array, im: Float64Array, d: ReadonlyArray<readonly [number, number]>): void => { re.fill(0); im.fill(0); for (let i = 0; i < 3; i++) { re[4 * i] = d[i]![0]; im[4 * i] = d[i]![1]; } };
const mul = (a: readonly [number, number], b: readonly [number, number]): [number, number] => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: readonly [number, number], b: readonly [number, number]): [number, number] => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };

export interface LayerGeometry { shape: 'box' | 'sphere'; inner: number[]; outer: number[] }

/** Extent of the domains without and with the layer; stops when the layer does not surround them as its shape demands. */
export function layerGeometry(mesh: Mesh, s: DrivenSolver, L: LayerSpec): LayerGeometry {
  const hm = s.hm, nd = mesh.nodes, c = L.center;
  const box = (sel: (t: number) => boolean): number[] => {
    const o = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (let t = 0; t < hm.nTets; t++) if (s.mask[t] && sel(t)) for (let i = 0; i < 4; i++) for (let d = 0; d < 3; d++) { const x = nd[3 * hm.tets[4 * t + i]! + d]!; o[2 * d] = Math.min(o[2 * d]!, x); o[2 * d + 1] = Math.max(o[2 * d + 1]!, x); }
    return o;
  };
  if (L.shape === 'box') {
    const inner = box((t) => !L.cell[t]), outer = box(() => true);
    if (!Number.isFinite(inner[0]!)) throw new Error('matched layer: no domains outside the layer');
    const tol = 1e-9 * Math.max(...[0, 1, 2].map((d) => outer[2 * d + 1]! - outer[2 * d]!));
    for (let t = 0; t < hm.nTets; t++) if (s.mask[t] && L.cell[t]) {
      const m = [0, 0, 0]; for (let i = 0; i < 4; i++) for (let d = 0; d < 3; d++) m[d]! += nd[3 * hm.tets[4 * t + i]! + d]! / 4;
      if ([0, 1, 2].every((d) => m[d]! > inner[2 * d]! + tol && m[d]! < inner[2 * d + 1]! - tol)) throw new Error('matched layer: part of it lies inside the box around the other domains; a box layer is made of slabs, edges and corners outside that box');
    }
    return { shape: 'box', inner, outer };
  }
  let ri = 0, a = Infinity, b = 0;
  for (let t = 0; t < hm.nTets; t++) if (s.mask[t]) for (let i = 0; i < 4; i++) {
    const n = hm.tets[4 * t + i]!, r = Math.hypot(nd[3 * n]! - c[0], nd[3 * n + 1]! - c[1], nd[3 * n + 2]! - c[2]);
    if (L.cell[t]) { a = Math.min(a, r); b = Math.max(b, r); } else ri = Math.max(ri, r);
  }
  if (!(ri > 0) || ri > a * (1 + 1e-6)) throw new Error('matched layer: a spherical layer must lie outside a sphere that holds all other domains, around the stated center');
  return { shape: 'sphere', inner: [a], outer: [b] };
}

/** Stretching tensors per layer cell; kOf: real wavenumber of the medium of a cell. */
export function layerTensors(L: LayerSpec, G: LayerGeometry, kOf: (t: number) => number): Layer {
  const lnR = Math.log(L.R0), p = L.order;
  // f(d) of s = 1 - j f, and its integral
  const f = (d: number, W: number, k: number): number => (d > 0 && W > 0 ? ((-(p + 1) * lnR) / (2 * k * W)) * (d / W) ** p : 0);
  const make = (inverse: boolean) => (t: number): Tensor => {
    const k = kOf(t);
    if (G.shape === 'box') return (x, y, z, re, im) => {
      const s = [x, y, z].map((v, d): [number, number] => { const lo = G.inner[2 * d]!, hi = G.inner[2 * d + 1]!; return [1, -(v < lo ? f(lo - v, lo - G.outer[2 * d]!, k) : v > hi ? f(v - hi, G.outer[2 * d + 1]! - hi, k) : 0)]; }) as [[number, number], [number, number], [number, number]];
      const D = [div(mul(s[1], s[2]), s[0]), div(mul(s[0], s[2]), s[1]), div(mul(s[0], s[1]), s[2])];
      diag(re, im, inverse ? D.map((v) => div([1, 0], v)) : D);
    };
    const a = G.inner[0]!, W = G.outer[0]! - a, c = L.center;
    return (x, y, z, re, im) => {
      const u = [x - c[0], y - c[1], z - c[2]], r = Math.hypot(...u), d = Math.min(Math.max(0, r - a), W);
      const sr: [number, number] = [1, -f(d, W, k)], st: [number, number] = [1, -(f(d, W, k) * d) / (p + 1) / r];
      let R = div(mul(st, st), sr), T: [number, number] = sr;
      if (inverse) { R = div([1, 0], R); T = div([1, 0], T); }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const o = (u[i]! * u[j]!) / (r * r), e = (i === j ? 1 : 0) - o; re[3 * i + j] = R[0] * o + T[0] * e; im[3 * i + j] = R[1] * o + T[1] * e; }
    };
  };
  return { cell: L.cell, mass: make(false), curl: make(true) };
}

export interface Band { cells: number[]; chi: Float64Array }

/** chi per vertex: 1 on `near`, 0 on `far`, in between by the number of edges to both. Null when they touch. */
export function transition(s: DrivenSolver, near: Uint8Array, far: Uint8Array): Band | null {
  const hm = s.hm, n = hm.nNodes, used = new Uint8Array(n);
  for (let t = 0; t < hm.nTets; t++) if (s.mask[t]) for (let i = 0; i < 4; i++) used[hm.tets[4 * t + i]!] = 1;
  const deg = new Int32Array(n + 1);
  for (let e = 0; e < hm.nEdges; e++) { deg[hm.edges[2 * e]! + 1]!++; deg[hm.edges[2 * e + 1]! + 1]!++; }
  for (let i = 0; i < n; i++) deg[i + 1]! += deg[i]!;
  const adj = new Int32Array(deg[n]!), at = deg.slice(0, n);
  for (let e = 0; e < hm.nEdges; e++) { const a = hm.edges[2 * e]!, b = hm.edges[2 * e + 1]!; adj[at[a]!++] = b; adj[at[b]!++] = a; }
  const dist = (src: Uint8Array): Int32Array => {
    const d = new Int32Array(n).fill(-1), q: number[] = [];
    for (let i = 0; i < n; i++) if (src[i] && used[i]) { d[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) { const a = q[h]!; for (let k = deg[a]!; k < deg[a + 1]!; k++) { const b = adj[k]!; if (used[b] && d[b]! < 0) { d[b] = d[a]! + 1; q.push(b); } } }
    return d;
  };
  const dn = dist(near), df = dist(far), chi = new Float64Array(n);
  for (let i = 0; i < n; i++) { if (near[i] && far[i] && used[i]) return null; chi[i] = near[i] ? 1 : far[i] ? 0 : dn[i]! < 0 ? 0 : df[i]! < 0 ? 1 : df[i]! / (df[i]! + dn[i]!); }
  const cells: number[] = [];
  for (let t = 0; t < hm.nTets; t++) { if (!s.mask[t]) continue; const c = [0, 1, 2, 3].map((i) => chi[hm.tets[4 * t + i]!]!); if (c.some((v) => v !== c[0])) cells.push(t); }
  return { cells, chi };
}

export interface PlaneWaveSource { dir: number[]; pol: number[]; amp: number; k: number }
/** Incident field and its curl at a point (complex parts). */
export const incident = (w: PlaneWaveSource, x: ArrayLike<number>) => {
  const ph = -w.k * (w.dir[0]! * x[0]! + w.dir[1]! * x[1]! + w.dir[2]! * x[2]!), c = w.amp * Math.cos(ph), s = w.amp * Math.sin(ph), d = w.dir, p = w.pol;
  const h = [d[1]! * p[2]! - d[2]! * p[1]!, d[2]! * p[0]! - d[0]! * p[2]!, d[0]! * p[1]! - d[1]! * p[0]!];
  // curl E = -j k d x E
  return { re: p.map((v) => v * c), im: p.map((v) => v * s), cre: h.map((v) => v * w.k * s), cim: h.map((v) => -v * w.k * c) };
};

const cross = (a: ArrayLike<number>, b: ArrayLike<number>): number[] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];

/** Right-hand side of a plane wave (scattered-field source in the band); nu = 1 / mu_r of the background. */
export function planeWaveSource(s: DrivenSolver, band: Band, w: PlaneWaveSource, nu: number): CVec {
  const b = cvec(s.pat.n), E = s.cell(4), { nb, nq } = E, { ndt, tetDofs } = s.space;
  for (const t of band.cells) {
    E.at(t);
    const chi = [0, 1, 2, 3].map((i) => band.chi[s.hm.tets[4 * t + i]!]!);
    for (let q = 0; q < nq; q++) {
      const g = [0, 0, 0]; for (let a = 0; a < 4; a++) for (let d = 0; d < 3; d++) g[d]! += chi[a]! * E.G[12 * q + 3 * a + d]!;
      const i0 = incident(w, E.x.subarray(3 * q, 3 * q + 3));
      // curl Ei . (g x W) = W . (curl Ei x g)
      const ar = cross(g, i0.re), ai = cross(g, i0.im), cr = cross(i0.cre, g), ci = cross(i0.cim, g), wq = E.w[q]! * nu;
      for (let i = 0; i < nb; i++) {
        const r = s.map[tetDofs[ndt * t + i]!]!; if (r < 0) continue;
        const o = 3 * (q * nb + i);
        b.re[r]! += wq * (ar[0]! * E.C[o]! + ar[1]! * E.C[o + 1]! + ar[2]! * E.C[o + 2]! - cr[0]! * E.N[o]! - cr[1]! * E.N[o + 1]! - cr[2]! * E.N[o + 2]!);
        b.im[r]! += wq * (ai[0]! * E.C[o]! + ai[1]! * E.C[o + 1]! + ai[2]! * E.C[o + 2]! - ci[0]! * E.N[o]! - ci[1]! * E.N[o + 1]! - ci[2]! * E.N[o + 2]!);
      }
    }
  }
  return b;
}

/** Mirror plane through `at` normal to axis d: electric (tangential E zero) or magnetic (tangential H zero). */
export interface Mirror { axis: 0 | 1 | 2; at: number; kind: 'pec' | 'pmc'; /** a real wall that ends the space: side of the model, +1 or -1 along the axis; absent = symmetry plane */ ground?: number }

/** Radiating strength of a solved field: points, weights and the two source vectors of the band, mirrored parts included. */
export class FarField {
  private n = 0; private X: Float64Array; private A: Float64Array; private B: Float64Array;
  readonly k: number; readonly radius: number;
  /** x: coefficients of all edges; w: incident wave contained in the unknown (taken out here). */
  constructor(s: DrivenSolver, band: Band, x: CVec, k: number, mirrors: readonly Mirror[], w: PlaneWaveSource | null) {
    this.k = k;
    const E = s.cell(3), { nb, nq } = E, { ndt, tetDofs } = s.space, N = band.cells.length * nq, copies = 2 ** mirrors.length;
    this.X = new Float64Array(3 * N * copies); this.A = new Float64Array(6 * N * copies); this.B = new Float64Array(6 * N * copies);
    let rad = 0;
    for (const t of band.cells) {
      E.at(t);
      const chi = [0, 1, 2, 3].map((i) => band.chi[s.hm.tets[4 * t + i]!]!);
      for (let q = 0; q < nq; q++) {
        const g = [0, 0, 0]; let c = 0; for (let a = 0; a < 4; a++) { c += chi[a]! * E.L[4 * q + a]!; for (let d = 0; d < 3; d++) g[d]! += chi[a]! * E.G[12 * q + 3 * a + d]!; }
        const er = [0, 0, 0], ei = [0, 0, 0], hr = [0, 0, 0], hi = [0, 0, 0];
        for (let i = 0; i < nb; i++) { const id = tetDofs[ndt * t + i]!, a = x.re[id]!, b = x.im[id]!, o = 3 * (q * nb + i); if (a === 0 && b === 0) continue; for (let d = 0; d < 3; d++) { er[d]! += a * E.N[o + d]!; ei[d]! += b * E.N[o + d]!; hr[d]! += a * E.C[o + d]!; hi[d]! += b * E.C[o + d]!; } }
        const p = E.x.subarray(3 * q, 3 * q + 3);
        if (w) {   // U - chi Ei, curl U - chi curl Ei - grad chi x Ei
          const i0 = incident(w, p), gr = cross(g, i0.re), gi = cross(g, i0.im);
          for (let d = 0; d < 3; d++) { er[d]! -= c * i0.re[d]!; ei[d]! -= c * i0.im[d]!; hr[d]! -= c * i0.cre[d]! + gr[d]!; hi[d]! -= c * i0.cim[d]! + gi[d]!; }
        }
        // a = curl E x grad chi (p . a = curl E . (grad chi x p)), b = grad chi x E
        const ar = cross(hr, g), ai = cross(hi, g), br = cross(g, er), bi = cross(g, ei), wq = E.w[q]!;
        for (let m = 0; m < copies; m++) {
          const y = [p[0]!, p[1]!, p[2]!], sa = [1, 1, 1], sb = [1, 1, 1];
          mirrors.forEach((M, l) => {
            if (!((m >> l) & 1)) return;
            y[M.axis] = 2 * M.at - y[M.axis]!;
            // a behaves like a current: image in an electric wall keeps the normal part and turns the tangential one; b (axial) the other way round
            const e = M.kind === 'pec' ? -1 : 1;
            for (let d = 0; d < 3; d++) { sa[d]! *= d === M.axis ? -e : e; sb[d]! *= d === M.axis ? e : -e; }
          });
          const o = this.n++;
          for (let d = 0; d < 3; d++) { this.X[3 * o + d] = y[d]!; this.A[6 * o + d] = wq * sa[d]! * ar[d]!; this.A[6 * o + 3 + d] = wq * sa[d]! * ai[d]!; this.B[6 * o + d] = wq * sb[d]! * br[d]!; this.B[6 * o + 3 + d] = wq * sb[d]! * bi[d]!; }
          rad = Math.max(rad, Math.hypot(...y));
        }
      }
    }
    this.radius = rad;
  }
  /** The two transforms int a exp(j k r . x) and int b exp(j k r . x): real and imaginary parts, 12 numbers. */
  sums(r: readonly number[]): Float64Array {
    const S = new Float64Array(12), { X, A, B, k } = this;
    for (let o = 0; o < this.n; o++) {
      const a = k * (r[0]! * X[3 * o]! + r[1]! * X[3 * o + 1]! + r[2]! * X[3 * o + 2]!), c = Math.cos(a), s = Math.sin(a);
      for (let d = 0; d < 3; d++) {
        const u = A[6 * o + d]!, v = A[6 * o + 3 + d]!, p = B[6 * o + d]!, q = B[6 * o + 3 + d]!;
        S[d]! += c * u - s * v; S[3 + d]! += c * v + s * u; S[6 + d]! += c * p - s * q; S[9 + d]! += c * q + s * p;
      }
    }
    return S;
  }
  /** Far-field amplitude F (V) in the direction (theta, phi): E = F exp(-j k r) / r; components along theta and phi. */
  at(theta: number, phi: number): FarAmplitude { return amplitude(this.sums(unitVector(theta, phi)), theta, phi, this.k); }
}
export interface FarAmplitude { th: [number, number]; ph: [number, number] }
const unitVector = (t: number, p: number): number[] => [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)];

/** F . p = (p . A - j k (r x p) . B) / 4 pi for p = theta^ and phi^. */
function amplitude(S: ArrayLike<number>, theta: number, phi: number, k: number): FarAmplitude {
  const ct = Math.cos(theta), sp = Math.sin(phi), cp = Math.cos(phi), r = unitVector(theta, phi);
  const comp = (p: number[]): [number, number] => {
    const h = cross(r, p), a = [0, 0, 0, 0];
    for (let d = 0; d < 3; d++) { a[0]! += p[d]! * S[d]!; a[1]! += p[d]! * S[3 + d]!; a[2]! += h[d]! * S[6 + d]!; a[3]! += h[d]! * S[9 + d]!; }
    return [(a[0]! + k * a[3]!) / (4 * Math.PI), (a[1]! - k * a[2]!) / (4 * Math.PI)];
  };
  return { th: comp([ct * cp, ct * sp, -Math.sin(theta)]), ph: comp([-sp, cp, 0]) };
}

/** Normalised associated Legendre functions P_l^m(x) for l = m .. L - 1 (int over [-1, 1] of P^2 = 1), by the three-term recurrence. */
function legendre(m: number, L: number, x: number): Float64Array {
  const out = new Float64Array(Math.max(0, L - m)), s = Math.sqrt(Math.max(0, 1 - x * x));
  let p = Math.SQRT1_2;
  for (let i = 1; i <= m; i++) p *= s * Math.sqrt((2 * i + 1) / (2 * i));
  if (!out.length) return out;
  out[0] = p;
  if (out.length > 1) out[1] = x * Math.sqrt(2 * m + 3) * p;
  for (let l = m + 2; l < L; l++) { const a = Math.sqrt((4 * l * l - 1) / (l * l - m * m)), b = Math.sqrt(((l - 1) ** 2 - m * m) / (4 * (l - 1) ** 2 - 1)); out[l - m] = a * (x * out[l - m - 1]! - b * out[l - m - 2]!); }
  return out;
}

export interface Pattern {
  /** regular grid (rad): theta 0 .. pi with both ends, phi 0 .. 2 pi without the end */
  theta: number[]; phi: number[];
  /** |F|^2 (V^2) on it, index theta * phi.length + phi */
  F2: Float64Array;
  /** integral of |F|^2 over all directions, and its largest value on the grid */
  total: number; max: number; thetaMax: number; phiMax: number;
}

/**
 * |F|^2 on a regular grid and its integral. The Cartesian components of the two transforms are band-limited functions on
 * the sphere (degree about k times the source radius): they are computed at Gauss points, expanded in spherical
 * harmonics and evaluated on the grid, which costs far less than the transform in every direction.
 */
export function pattern(f: FarField): Pattern {
  const kr = f.k * f.radius, L = Math.min(100, Math.ceil(kr + 4 * Math.cbrt(kr)) + 8), nq = 2 * L, { x, w } = gaussLegendre01(L);
  const sq = (F: FarAmplitude): number => F.th[0] ** 2 + F.th[1] ** 2 + F.ph[0] ** 2 + F.ph[1] ** 2;
  let total = 0;
  const S: Float64Array[] = [];
  for (let i = 0; i < L; i++) for (let j = 0; j < nq; j++) { const t = Math.acos(1 - 2 * x[i]!), p = (2 * Math.PI * j) / nq, v = f.sums(unitVector(t, p)); S.push(v); total += sq(amplitude(v, t, p, f.k)) * 2 * w[i]! * ((2 * Math.PI) / nq); }
  const step = kr > 30 ? 2 : kr > 12 ? 3 : 5, nt = 180 / step + 1, np = 360 / step;
  const theta = Array.from({ length: nt }, (_, i) => (Math.PI * i) / (nt - 1)), phi = Array.from({ length: np }, (_, j) => (2 * Math.PI * j) / np);
  const G = new Float64Array(12 * nt * np), F2 = new Float64Array(nt * np);
  for (let m = 0; m < L; m++) {
    const at = Array.from({ length: L }, (_, i) => legendre(m, L, 1 - 2 * x[i]!)), to = theta.map((t) => legendre(m, L, Math.cos(t)));
    // cosine and sine parts in phi, then degrees l
    const C = new Float64Array(24 * (L - m)), nm = m === 0 ? 1 / nq : 2 / nq;
    for (let i = 0; i < L; i++) {
      const h = new Float64Array(24);
      for (let j = 0; j < nq; j++) { const a = (2 * Math.PI * ((m * j) % nq)) / nq, c = Math.cos(a) * nm, s = Math.sin(a) * nm, v = S[i * nq + j]!; for (let d = 0; d < 12; d++) { h[d]! += c * v[d]!; h[12 + d]! += s * v[d]!; } }
      for (let l = 0; l < L - m; l++) { const p = 2 * w[i]! * at[i]![l]!; for (let d = 0; d < 24; d++) C[24 * l + d]! += p * h[d]!; }
    }
    for (let i = 0; i < nt; i++) {
      const h = new Float64Array(24); for (let l = 0; l < L - m; l++) for (let d = 0; d < 24; d++) h[d]! += to[i]![l]! * C[24 * l + d]!;
      for (let j = 0; j < np; j++) { const c = Math.cos(m * phi[j]!), s = Math.sin(m * phi[j]!); for (let d = 0; d < 12; d++) G[12 * (i * np + j) + d]! += c * h[d]! + s * h[12 + d]!; }
    }
  }
  let max = -1, thetaMax = 0, phiMax = 0;
  for (let i = 0; i < nt; i++) for (let j = 0; j < np; j++) { const o = i * np + j, v = F2[o] = sq(amplitude(G.subarray(12 * o, 12 * o + 12), theta[i]!, phi[j]!, f.k)); if (v > max * (1 + 1e-9)) { max = v; thetaMax = theta[i]!; phiMax = phi[j]!; } }
  return { theta, phi, F2, total, max, thetaMax, phiMax };
}
