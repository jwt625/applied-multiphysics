// SPDX-License-Identifier: GPL-3.0-or-later
// Open boundaries of the driven 3D wave solver: matched layers (box, spherical shell), the plane-wave source and the
// far field. Source and far field share one functional over the background cells. With chi = 1 at the scatterer and 0 at
// the open boundary (linear in every cell) the unknown is U = E_sc + chi E_inc, and
//   source:     int (grad chi x E_inc) . curl W - curl E_inc . (grad chi x W),
//   far field:  4 pi F . p = int curl E . (grad chi x w) - curl w . (grad chi x E),  w = p exp(j k r^ . r), p normal to r^,
// with E ~ F exp(-j k r) / r. Both follow from Green's identity in the homogeneous background.

import { gridSums } from '@amp/core/la/wasm/grid-sums';
import type { Mesh } from '@amp/spec/types';
import { gaussLegendre01 } from '../common/quad.ts';
import type { Tensor } from './elements.ts';
import { cvec, type CVec, type DrivenSolver, type Layer } from './solver.ts';

export interface LayerSpec { cell: Uint8Array; shape: 'box' | 'cylinder' | 'sphere'; center: [number, number, number]; R0: number; order: number }

const diag = (re: Float64Array, im: Float64Array, d: ReadonlyArray<readonly [number, number]>): void => { re.fill(0); im.fill(0); for (let i = 0; i < 3; i++) { re[4 * i] = d[i]![0]; im[4 * i] = d[i]![1]; } };
const mul = (a: readonly [number, number], b: readonly [number, number]): [number, number] => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: readonly [number, number], b: readonly [number, number]): [number, number] => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };

export interface LayerGeometry { shape: 'box' | 'cylinder' | 'sphere'; inner: number[]; outer: number[] }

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
  if (L.shape === 'cylinder') {
    // axis along z through the center: [radius, zmin, zmax] of the domains without the layer and of all of them
    const lim = (sel: (t: number) => boolean): number[] => { const o = box(sel); let r = 0; for (let t = 0; t < hm.nTets; t++) if (s.mask[t] && sel(t)) for (let i = 0; i < 4; i++) { const n = hm.tets[4 * t + i]!; r = Math.max(r, Math.hypot(nd[3 * n]! - c[0], nd[3 * n + 1]! - c[1])); } return [r, o[4]!, o[5]!]; };
    const inner = lim((t) => !L.cell[t]), outer = lim(() => true);
    if (!(inner[0]! > 0)) throw new Error('matched layer: no domains outside the layer');
    for (let t = 0; t < hm.nTets; t++) if (s.mask[t] && L.cell[t]) {
      const m = [0, 0, 0]; for (let i = 0; i < 4; i++) for (let d = 0; d < 3; d++) m[d]! += nd[3 * hm.tets[4 * t + i]! + d]! / 4;
      // a flat cell beside a curved side has its middle a little inside the circle through its corners
      if (Math.hypot(m[0]! - c[0], m[1]! - c[1]) < 0.98 * inner[0]! && m[2]! > inner[1]! && m[2]! < inner[2]!) throw new Error('matched layer: part of it lies inside the cylinder (axis z through the stated center) around the other domains');
    }
    return { shape: 'cylinder', inner, outer };
  }
  let ri = 0, a = Infinity, b = 0;
  for (let t = 0; t < hm.nTets; t++) if (s.mask[t]) for (let i = 0; i < 4; i++) {
    const n = hm.tets[4 * t + i]!, r = Math.hypot(nd[3 * n]! - c[0], nd[3 * n + 1]! - c[1], nd[3 * n + 2]! - c[2]);
    if (L.cell[t]) { a = Math.min(a, r); b = Math.max(b, r); } else ri = Math.max(ri, r);
  }
  if (!(ri > 0) || ri > a * (1 + 1e-6)) throw new Error('matched layer: a spherical layer must lie outside a sphere that holds all other domains, around the stated center');
  return { shape: 'sphere', inner: [a], outer: [b] };
}

/** True when some cell of the layer reaches from its inner to its outer side: too coarse for the damped wave, part of it comes back. */
export function oneCellThick(mesh: Mesh, s: DrivenSolver, L: LayerSpec, G: LayerGeometry): boolean {
  const c = L.center, nd = mesh.nodes, W = G.outer.map((v, i) => Math.abs(v - G.inner[i]!));
  // depth into the layer, as a part of its thickness, per side
  const depth = (n: number): number[] => {
    const x = [nd[3 * n]!, nd[3 * n + 1]!, nd[3 * n + 2]!], z = x[2]!, r = Math.hypot(x[0]! - c[0], x[1]! - c[1]);
    if (G.shape === 'sphere') return [(Math.hypot(r, z - c[2]) - G.inner[0]!) / W[0]!];
    if (G.shape === 'cylinder') return [(r - G.inner[0]!) / W[0]!, (G.inner[1]! - z) / W[1]!, (z - G.inner[2]!) / W[2]!];
    return x.flatMap((v, d) => [(G.inner[2 * d]! - v) / W[2 * d]!, (v - G.inner[2 * d + 1]!) / W[2 * d + 1]!]);
  };
  for (let t = 0; t < s.hm.nTets; t++) if (s.mask[t] && L.cell[t]) {
    const d = [0, 1, 2, 3].map((i) => depth(s.hm.tets[4 * t + i]!));
    // a side without a layer has thickness 0 and gives no number
    if (d[0]!.some((_, k) => { const v = d.map((q) => q[k]!); return v.every(Number.isFinite) && Math.max(...v) - Math.max(0, Math.min(...v)) > 0.9; })) return true;
  }
  return false;
}

/** Stretching tensors per layer cell; k: smallest wavenumber of the media in the layer. One stretching for all of them: with one per medium the surface between two media would reflect. */
export function layerTensors(L: LayerSpec, G: LayerGeometry, k: number): Layer {
  const lnR = Math.log(L.R0), p = L.order;
  // f(d) of s = 1 - j f, and its integral
  const f = (d: number, W: number, k: number): number => (d > 0 && W > 0 ? ((-(p + 1) * lnR) / (2 * k * W)) * (d / W) ** p : 0);
  const make = (inverse: boolean) => (): Tensor => {
    if (G.shape === 'box') return (x, y, z, re, im) => {
      const s = [x, y, z].map((v, d): [number, number] => { const lo = G.inner[2 * d]!, hi = G.inner[2 * d + 1]!; return [1, -(v < lo ? f(lo - v, lo - G.outer[2 * d]!, k) : v > hi ? f(v - hi, G.outer[2 * d + 1]! - hi, k) : 0)]; }) as [[number, number], [number, number], [number, number]];
      const D = [div(mul(s[1], s[2]), s[0]), div(mul(s[0], s[2]), s[1]), div(mul(s[0], s[1]), s[2])];
      diag(re, im, inverse ? D.map((v) => div([1, 0], v)) : D);
    };
    const a = G.inner[0]!, W = G.outer[0]! - a, c = L.center;
    if (G.shape === 'cylinder') return (x, y, z, re, im) => {
      const u = x - c[0], v = y - c[1], r = Math.hypot(u, v), d = Math.min(Math.max(0, r - a), W), lo = G.inner[1]!, hi = G.inner[2]!;
      const sr: [number, number] = [1, -f(d, W, k)], sp: [number, number] = [1, r > 0 ? -(f(d, W, k) * d) / (p + 1) / r : 0], sz: [number, number] = [1, -(z < lo ? f(lo - z, lo - G.outer[1]!, k) : z > hi ? f(z - hi, G.outer[2]! - hi, k) : 0)];
      let R = div(mul(sp, sz), sr), T = div(mul(sr, sz), sp), Z = div(mul(sr, sp), sz);
      if (inverse) { R = div([1, 0], R); T = div([1, 0], T); Z = div([1, 0], Z); }
      const cs = r > 0 ? u / r : 1, sn = r > 0 ? v / r : 0;
      re.fill(0); im.fill(0);
      ([[re, 0], [im, 1]] as const).forEach(([o, q]) => { o[0] = R[q] * cs * cs + T[q] * sn * sn; o[4] = R[q] * sn * sn + T[q] * cs * cs; o[1] = o[3] = (R[q] - T[q]) * cs * sn; o[8] = Z[q]; });
    };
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

/**
 * Domains whose medium goes from the model into the matched layer but does not reach the outer side of the layer: a
 * guide or substrate cut off there sends its wave back before the layer has taken it up. `same`: equal media in two cells.
 */
export function endsInLayer(mesh: Mesh, s: DrivenSolver, L: LayerSpec, g: LayerGeometry, same: (t: number, u: number) => boolean): string[] {
  const { hm, mask } = s, nd = mesh.nodes, c = L.center, size = Math.max(...g.outer.map(Math.abs), ...g.inner.map(Math.abs)), at = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * size;
  const outside = (v: readonly number[]): boolean => {
    const P = v.map((n) => [nd[3 * n]!, nd[3 * n + 1]!, nd[3 * n + 2]!] as const), all = (f: (p: readonly [number, number, number]) => number, to: number, from: number): boolean => !at(to, from) && P.every((p) => at(f(p), to));
    if (g.shape === 'box') return [0, 1, 2, 3, 4, 5].some((k) => all((p) => p[k >> 1]!, g.outer[k]!, g.inner[k]!));
    if (g.shape === 'cylinder') return all((p) => Math.hypot(p[0] - c[0], p[1] - c[1]), g.outer[0]!, g.inner[0]!) || all((p) => p[2], g.outer[1]!, g.inner[1]!) || all((p) => p[2], g.outer[2]!, g.inner[2]!);
    return all((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), g.outer[0]!, g.inner[0]!);
  };
  const faces = new Map<string, number[]>();
  for (let t = 0; t < hm.nTets; t++) if (mask[t]) for (let o = 0; o < 4; o++) {
    const k = [0, 1, 2, 3].filter((i) => i !== o).map((i) => hm.tets[4 * t + i]!).sort((a, b) => a - b).join(), h = faces.get(k); if (h) h.push(t); else faces.set(k, [t]);
  }
  // connected pieces of one medium in the layer
  const up = Int32Array.from({ length: hm.nTets }, (_, t) => t), root = (t: number): number => { while (up[t] !== t) t = up[t] = up[up[t]!]!; return t; };
  for (const [t, u] of faces.values()) if (u !== undefined && L.cell[t!] && L.cell[u] && same(t!, u)) up[root(t!)] = root(u);
  const enters = new Set<number>(), leaves = new Set<number>();
  for (const [k, [t, u]] of faces) {
    if (u !== undefined) { if (L.cell[t!] !== L.cell[u] && same(t!, u)) enters.add(root(L.cell[t!] ? t! : u)); }
    else if (L.cell[t!] && outside(k.split(',').map(Number))) leaves.add(root(t!));
  }
  const names = new Set<string>();
  for (let t = 0; t < hm.nTets; t++) if (mask[t] && L.cell[t]) { const r = root(t); if (enters.has(r) && !leaves.has(r)) names.add(mesh.entities.domains[mesh.cells.domain[t]!]!.id); }
  return [...names];
}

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

/** Points of the interpolation in each direction, and the largest step in units of 1 / k: relative error about (k h)^8 / 1000. */
const STENCIL = 8, KH = 0.5, MAX_GRID = 1.5e6;

/**
 * Radiating strength of a solved field: the two source vectors of the band, carried over from its quadrature points to a
 * regular grid with the transpose of an interpolation (8 points per direction), so that the transform in many
 * directions separates in x, y, z. Mirrored parts are added per direction.
 */
export class FarField {
  /** 12 numbers per grid point: a (real, imaginary), b (real, imaginary); behind the grid, at the places `place`: eight points of a line with
   *  their 64 weights, phases, sums over z, sums over y */
  private m: ReturnType<typeof gridSums>; private place: { row: number; weights: number; phase: number; plane: number; sums: number }; private n: number[]; private o: number[]; private h: number[]; private images: Array<{ flip: number[]; at: number[]; sa: number[]; sb: number[] }>;
  /** centre of the sources with their mirrored parts, and the largest distance from it, m */
  readonly k: number; readonly centre: number[]; readonly radius: number;
  /** step of the grid in units of 1 / k */
  readonly kh: number;
  /** x: coefficients of all edges; w: incident wave contained in the unknown (taken out here). */
  constructor(s: DrivenSolver, band: Band, x: CVec, k: number, mirrors: readonly Mirror[], w: PlaneWaveSource | null) {
    this.k = k;
    const E = s.cell(3), { nb, nq } = E, { ndt, tetDofs } = s.space;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const t of band.cells) { E.at(t); for (let i = 0; i < 3 * nq; i++) { lo[i % 3] = Math.min(lo[i % 3]!, E.x[i]!); hi[i % 3] = Math.max(hi[i % 3]!, E.x[i]!); } }
    let step = KH / k; const size = (): number[] => lo.map((v, d) => Math.max(1, Math.ceil((hi[d]! - v) / step)) + STENCIL);
    while (size().reduce((p, v) => p * v, 1) > MAX_GRID) step *= 1.05;
    const n = this.n = size(); this.h = lo.map(() => step); this.kh = step * k;
    // the middle interval of the stencil holds the point
    this.o = lo.map((v, d) => (v + hi[d]!) / 2 - ((n[d]! - 1) / 2) * step);
    const N = 12 * n[0]! * n[1]! * n[2]!, at = this.place = { row: N, weights: N + 96, phase: N + 160, plane: N + 160 + 2 * Math.max(...n), sums: N + 160 + 2 * Math.max(...n) + 12 * n[0]! * n[1]! };
    this.m = gridSums(at.sums + 12 * n[0]! + 12); const { H, ex } = this.m, P = [0, 1, 2].map(() => new Float64Array(STENCIL)), first = [0, 0, 0], v = new Float64Array(12);
    this.images = Array.from({ length: 2 ** mirrors.length }, (_, m) => {
      const im = { flip: [1, 1, 1], at: [0, 0, 0], sa: [1, 1, 1], sb: [1, 1, 1] };
      mirrors.forEach((M, l) => {
        if (!((m >> l) & 1)) return;
        im.flip[M.axis] = -1; im.at[M.axis] = 2 * M.at;
        // a behaves like a current: image in an electric wall keeps the normal part and turns the tangential one; b (axial) the other way round
        const e = M.kind === 'pec' ? -1 : 1;
        for (let d = 0; d < 3; d++) { im.sa[d]! *= d === M.axis ? -e : e; im.sb[d]! *= d === M.axis ? e : -e; }
      });
      return im;
    });
    for (const t of band.cells) {
      E.at(t);
      const chi = [0, 1, 2, 3].map((i) => band.chi[s.hm.tets[4 * t + i]!]!);
      for (let q = 0; q < nq; q++) {
        const g = [0, 0, 0]; let c = 0; for (let a = 0; a < 4; a++) { c += chi[a]! * E.L[4 * q + a]!; for (let d = 0; d < 3; d++) g[d]! += chi[a]! * E.G[12 * q + 3 * a + d]!; }
        const er = [0, 0, 0], ei = [0, 0, 0], hr = [0, 0, 0], hi2 = [0, 0, 0];
        for (let i = 0; i < nb; i++) { const id = tetDofs[ndt * t + i]!, a = x.re[id]!, b = x.im[id]!, o = 3 * (q * nb + i); if (a === 0 && b === 0) continue; for (let d = 0; d < 3; d++) { er[d]! += a * E.N[o + d]!; ei[d]! += b * E.N[o + d]!; hr[d]! += a * E.C[o + d]!; hi2[d]! += b * E.C[o + d]!; } }
        const p = E.x.subarray(3 * q, 3 * q + 3);
        if (w) {   // U - chi Ei, curl U - chi curl Ei - grad chi x Ei
          const i0 = incident(w, p), gr = cross(g, i0.re), gi = cross(g, i0.im);
          for (let d = 0; d < 3; d++) { er[d]! -= c * i0.re[d]!; ei[d]! -= c * i0.im[d]!; hr[d]! -= c * i0.cre[d]! + gr[d]!; hi2[d]! -= c * i0.cim[d]! + gi[d]!; }
        }
        // a = curl E x grad chi (p . a = curl E . (grad chi x p)), b = grad chi x E
        const ar = cross(hr, g), ai = cross(hi2, g), br = cross(g, er), bi = cross(g, ei), wq = E.w[q]!;
        for (let d = 0; d < 3; d++) { v[d] = wq * ar[d]!; v[3 + d] = wq * ai[d]!; v[6 + d] = wq * br[d]!; v[9 + d] = wq * bi[d]!; }
        for (let d = 0; d < 3; d++) {
          const u = (p[d]! - this.o[d]!) / step; first[d] = Math.max(0, Math.min(n[d]! - STENCIL, Math.floor(u) - STENCIL / 2 + 1));
          const y = u - first[d]!, L = P[d]!;
          for (let i = 0; i < STENCIL; i++) { let z = 1; for (let j = 0; j < STENCIL; j++) if (j !== i) z *= (y - j) / (i - j); L[i] = z; }
        }
        for (let i = 0; i < STENCIL; i++) for (let j = 0; j < STENCIL; j++) H[at.weights + STENCIL * i + j] = P[0]![i]! * P[1]![j]!;
        for (let l = 0; l < STENCIL; l++) for (let d = 0; d < 12; d++) H[at.row + 12 * l + d] = P[2]![l]! * v[d]!;
        ex.spread(96 * ((first[0]! * n[1]! + first[1]!) * n[2]! + first[2]!), 8 * at.row, 8 * at.weights, 96 * n[1]! * n[2]!, 96 * n[2]!);
      }
    }
    const box = lo.map((l, d) => { const M = mirrors.find((m) => m.axis === d), ends = [l, hi[d]!].flatMap((e) => (M ? [e, 2 * M.at - e] : [e])); return [Math.min(...ends), Math.max(...ends)] as const; });
    this.centre = box.map(([a, b]) => (a + b) / 2); this.radius = Math.hypot(...box.map(([a, b]) => (b - a) / 2));
  }
  /** Phases along axis d for the direction cosine r, left in the place for them. */
  private wave(d: number, r: number): void { const n = this.n[d]!, { H } = this.m, p = this.place.phase; for (let i = 0; i < n; i++) { const a = this.k * r * (this.o[d]! + i * this.h[d]!); H[p + 2 * i] = Math.cos(a); H[p + 2 * i + 1] = Math.sin(a); } }
  /** Contraction over z for one r_z: 12 numbers per (x, y). */
  private alongZ(rz: number): Float64Array {
    const [nx, ny, nz] = this.n as [number, number, number], { H, ex } = this.m, { phase, plane } = this.place; this.wave(2, rz);
    for (let q = 0; q < nx * ny; q++) ex.line(96 * q * nz, 8 * phase, nz, 8 * (plane + 12 * q));
    return H.slice(plane, plane + 12 * nx * ny);
  }
  /** The two transforms int a exp(j k r . x) and int b exp(j k r . x) for all directions of one theta: real and imaginary parts, 12 numbers each. x is counted from `about` (default the origin of coordinates). */
  ring(theta: number, phis: readonly number[], about: readonly number[] = [0, 0, 0]): Float64Array[] {
    const rz = Math.cos(theta), [nx, ny] = this.n as [number, number], { H, ex } = this.m, { phase, plane, sums } = this.place, out = phis.map(() => new Float64Array(12)), planes = new Map<number, Float64Array>();
    for (const im of this.images) {
      const z = im.flip[2]! * rz; let Z = planes.get(z); if (!Z) { Z = this.alongZ(z); planes.set(z, Z); } else H.set(Z, plane);
      phis.forEach((phi, j) => {
        const r = unitVector(theta, phi);
        this.wave(1, im.flip[1]! * r[1]!); for (let a = 0; a < nx; a++) ex.line(8 * (plane + 12 * a * ny), 8 * phase, ny, 8 * (sums + 12 * a));
        this.wave(0, im.flip[0]! * r[0]!); ex.line(8 * sums, 8 * phase, nx, 8 * (sums + 12 * nx));
        const sum = H.subarray(sums + 12 * nx, sums + 12 * nx + 12);
        const p = this.k * (r[0]! * (im.at[0]! - about[0]!) + r[1]! * (im.at[1]! - about[1]!) + r[2]! * (im.at[2]! - about[2]!));
        for (let d = 0; d < 3; d++) { const A = im.sa[d]!, B = im.sb[d]!; sum[d]! *= A; sum[3 + d]! *= A; sum[6 + d]! *= B; sum[9 + d]! *= B; }
        turn(sum, 0, Math.cos(p), Math.sin(p), out[j]!, 0);
      });
    }
    return out;
  }
  /** Far-field amplitude F (V) in the direction (theta, phi): E = F exp(-j k r) / r with r from the origin of coordinates; components along theta and phi. */
  at(theta: number, phi: number): FarAmplitude { return amplitude(this.ring(theta, [phi])[0]!, theta, phi, this.k); }
}
/** out += (c + j s) v for two complex vectors stored as 3 real, 3 imaginary, 3 real, 3 imaginary numbers. */
function turn(v: Float64Array, o: number, c: number, s: number, out: Float64Array, q: number): void {
  for (let b = 0; b < 12; b += 6) for (let d = b; d < b + 3; d++) { const x = v[o + d]!, y = v[o + 3 + d]!; out[q + d]! += c * x - s * y; out[q + 3 + d]! += c * y + s * x; }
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
  /** integral of |F|^2 over all directions, and its largest value over the visible directions, also between those of the grid */
  total: number; max: number; thetaMax: number; phiMax: number;
}

/** Highest degree of the spherical harmonics, and the largest step of the source grid (relative error about (k h)^8 / 1000). */
const MAX_DEGREE = 100, MAX_KH = 1;
const degree = (kr: number): number => Math.ceil(kr + 4 * Math.cbrt(kr)) + 8;
/** Why the sources are too large for the pattern, or null. */
export function tooLarge(f: FarField): string | null {
  const kr = f.k * f.radius;
  return degree(kr) <= MAX_DEGREE && f.kh <= MAX_KH ? null : `the space around the model has a radius of ${(kr / (2 * Math.PI)).toPrecision(3)} wavelengths, more than the pattern over all directions can take (${degree(kr) > MAX_DEGREE ? 'about 12' : 'about 8 for a cube, up to 12 for a flat one'})`;
}

/**
 * |F|^2 on a regular grid and its integral. The Cartesian components of the two transforms are band-limited functions on
 * the sphere (degree about k times the radius of the sources about their centre): they are computed at Gauss points, expanded in spherical
 * harmonics and evaluated on the grid, which costs far less than the transform in every direction.
 */
export function pattern(f: FarField, visible: (theta: number, phi: number) => boolean = () => true): Pattern {
  const kr = f.k * f.radius, L = degree(kr), why = tooLarge(f), nq = 2 * L, { x, w } = gaussLegendre01(L);
  const sq = (F: FarAmplitude): number => F.th[0] ** 2 + F.th[1] ** 2 + F.ph[0] ** 2 + F.ph[1] ** 2;
  if (why) throw new Error(why);
  let total = 0;
  const S: Float64Array[] = [];
  const ph = Array.from({ length: nq }, (_, j) => (2 * Math.PI * j) / nq);
  for (let i = 0; i < L; i++) { const t = Math.acos(1 - 2 * x[i]!); f.ring(t, ph, f.centre).forEach((v, j) => { S.push(v); total += sq(amplitude(v, t, ph[j]!, f.k)) * 2 * w[i]! * ((2 * Math.PI) / nq); }); }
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
  for (let i = 0; i < nt; i++) for (let j = 0; j < np; j++) { const o = i * np + j, v = F2[o] = sq(amplitude(G.subarray(12 * o, 12 * o + 12), theta[i]!, phi[j]!, f.k)); if (v > max * (1 + 1e-9) && visible(theta[i]!, phi[j]!)) { max = v; thetaMax = theta[i]!; phiMax = phi[j]!; } }
  // the maximum between the directions of the grid: search with halved steps around the largest value
  for (let d = Math.PI / (nt - 1) / 2; d > 1e-3; d /= 2) {
    const t0 = thetaMax, p0 = phiMax, dp = d / Math.max(Math.sin(t0), d);
    for (const t of [t0 - d, t0, t0 + d]) {
      if (t < 0 || t > Math.PI) continue;
      const ps = [p0 - dp, p0, p0 + dp].filter((p) => visible(t, p));
      f.ring(t, ps, f.centre).forEach((v, j) => { const F = sq(amplitude(v, t, ps[j]!, f.k)); if (F > max * (1 + 1e-9)) { max = F; thetaMax = t; phiMax = (ps[j]! + 2 * Math.PI) % (2 * Math.PI); } });
    }
  }
  return { theta, phi, F2, total, max, thetaMax, phiMax };
}
