// SPDX-License-Identifier: GPL-3.0-or-later
// Fluid around a driven solid (lane plate-in-water, 2026-12-28): adds the pressure to the system of piezo-driven.ts.
// Time factor exp(+i omega t). With n pointing out of the fluid and C = int (N_u . n) N_p over the wet faces:
//   [[K - w^2 M, -C], [-C^T, K_f / w^2 - M_f]] [u; p] = [F; F_f],
//   K_f = int grad p . grad q / rho, M_f = int p q / (rho c^2) (1 / (1 + i eta) with a loss factor of the bulk modulus).
// First row: the fluid pushes with p along n. Second row: (1 / rho) dp/dn = w^2 u . n, divided by w^2; the matrix is
// complex symmetric, and 0.5 w Im(x^H A x) of a part of it is the power that this part takes up.
// Open fluid: absorbing layer with the stretched coordinate of layer.ts, reference speed = the speed of sound there.
// On a sphere of radius r about the source instead: the second-order condition for outgoing waves (Bayliss, Turkel),
//   dp/dn = -a p + (1 / (2 a)) surface Laplacian of p, a = i k + 1 / r.
// Incident plane wave p_i = P exp(-i k d . x): the unknown is the scattered pressure in the whole fluid. p_i solves the
// equation of the fluid, so it loads faces only: + int p_i N_u . n on the wet solid, and - int (dp_i/dn) q / (rho w^2)
// on all faces where the total pressure has a normal derivative (wet faces and rigid walls).

import { FRESH } from '@amp/spec/fresh';
import type { Mesh } from '@amp/spec/types';
import { NPC, facetNodes, facetsOn, nCells, nNodes } from '../common/mesh.ts';
import { cellOrder, cellPattern, facetTable, type Csr } from '../common/scalar.ts';
import { defaultRule, facetJac, gatherX, physGrad, physPoint, shapeTable } from '../common/lagrange.ts';
import { cellFaces, slotOf } from './assemble.ts';
import { layerBoxes, strengthOf, type AbsorbingLayers, type LayerFrame } from './layer.ts';
import type { PiezoSystem } from './piezo.ts';

export interface DrivenFluid {
  /** physics id: tag of the fields and name in messages */
  id: string;
  cells: Uint8Array;
  /** per cell: speed of sound (m/s), density (kg/m^3), loss factor of the bulk modulus */
  c: Float64Array; rho: Float64Array; eta?: Float64Array;
  layers?: AbsorbingLayers;
  /** 3D: outer faces on a sphere about `center`, through which waves leave (second order) */
  spheres?: ReadonlyArray<{ id: string; select: string[]; center: readonly number[] }>;
  /** faces of given pressure (Pa) */
  pressure?: ReadonlyArray<{ id: string; select: string[]; p: number }>;
  /** incident plane wave: direction of travel and amplitude (Pa) at the origin of the model */
  wave?: { id: string; d: readonly number[]; P: number };
}

/** Part of the matrix at one frequency, on the unknowns `dof` of the system with entries `src`. */
export interface FluidPart { on: { pat: Csr; dof: Int32Array; src: Int32Array }; re: Float64Array; im: Float64Array }
export interface FluidSystem {
  sys: PiezoSystem;
  /** absorbing layers, in the order of the parts after the first (the fluid outside them) */
  ids: string[];
  /** open spheres, in the order of the parts after the layers */
  open: string[];
  /** unknown of the pressure at a node, -1: none */
  at: Int32Array;
  parts(w: number): FluidPart[];
  /** loads of the incident wave on all unknowns; null without a wave */
  load(w: number): { re: Float64Array; im: Float64Array } | null;
  /** d(A x) / d ln(strength) of one layer or of all (only = -1) */
  slope(w: number, x: Float64Array, y: Float64Array, only: number): { re: Float64Array; im: Float64Array };
  /** weight of a node in a mean over the fluid outside the layers */
  weight: Float64Array;
  /** incident pressure at a node */
  incident(w: number, node: number): [number, number];
}

interface Face { nodes: Int32Array; cell: number; solid: boolean }

/** Outer faces of the fluid, corners first; `solid`: the other side is a cell of the solid. */
function fluidFaces(m: Mesh, fluid: Uint8Array, solid: Uint8Array): Face[] {
  const k = NPC[m.cells.type], faces = cellFaces(m.cells.type), nc = nCells(m), N = nNodes(m), corners = m.dim === 2 ? 2 : 3;
  const key = (c: number, f: readonly number[]): number => { const v = f.slice(0, corners).map((a) => m.cells.conn[k * c + a]!).sort((x, y) => x - y); return v.reduce((a, x) => a * N + x, 0); };
  if (N ** corners > Number.MAX_SAFE_INTEGER) throw new Error('acoustics: the mesh has too many nodes for a coupled fluid');
  const open = new Map<number, Face>();
  for (let c = 0; c < nc; c++) if (fluid[c]) for (const f of faces) { const q = key(c, f); if (!open.delete(q)) open.set(q, { nodes: Int32Array.from(f, (a) => m.cells.conn[k * c + a]!), cell: c, solid: false }); }
  for (let c = 0; c < nc; c++) if (solid[c]) for (const f of faces) { const o = open.get(key(c, f)); if (o) o.solid = true; }
  return [...open.values()];
}

/** Boxes of the layers of the fluid and their reference speed; an error when a layer is not made of slabs of one fluid around the rest. */
export function fluidFrame(m: Mesh, f: Pick<DrivenFluid, 'cells' | 'c' | 'rho' | 'id'>, L: AbsorbingLayers): LayerFrame {
  const box = layerBoxes({ mesh: m, solid: f.cells, dielectric: new Uint8Array(nCells(m)) }, L, []);
  let c = 0;
  for (let e = 0; e < f.cells.length; e++) if (f.cells[e] && L.of[e]! >= 0) c = Math.max(c, f.c[e]!);
  return { ...FRESH, ...box, c };
}

/** The solid must not touch the fluid inside a layer of either: the two would be stretched differently along the shared face. */
export function requireDryLayers(m: Mesh, f: Pick<DrivenFluid, 'cells' | 'id' | 'layers'>, solid: Uint8Array, own?: AbsorbingLayers): void {
  if (!f.layers && !own) return;
  const k = NPC[m.cells.type], wet = fluidFaces(m, f.cells, solid).filter((x) => x.solid), on = new Set(wet.flatMap((x) => [...x.nodes]));
  if (f.layers) for (const x of wet) if (f.layers.of[x.cell]! >= 0) throw new Error(`${f.id}: the solid touches the fluid inside the absorbing layer '${f.layers.ids[f.layers.of[x.cell]!]}'; end the solid before the layer`);
  if (own) for (let e = 0; e < solid.length; e++) if (solid[e] && own.of[e]! >= 0) { let n = 0; for (let a = 0; a <= m.dim; a++) if (on.has(m.cells.conn[k * e + a]!)) n++; if (n === m.dim) throw new Error(`${f.id}: the fluid touches the solid inside its absorbing layer '${own.ids[own.of[e]!]}'; an absorbing solid in contact with a fluid is not solved`); }
}

/** Adds the pressure of the fluid, its coupling to the solid and its given values to the system of the solid. */
export function addFluid(m: Mesh, solid: Uint8Array, s: PiezoSystem, f: DrivenFluid): FluidSystem {
  const dim = m.dim, k = NPC[m.cells.type], nn = nNodes(m), nc = nCells(m), nComp = dim + 1, L = f.layers;
  if (s.ties) throw new Error(`${f.id}: periodic sides together with a fluid are not solved`);
  for (let e = 0; e < nc; e++) if (f.cells[e]) {
    if (solid[e]) throw new Error(`${f.id}: the domain ${m.entities.domains[m.cells.domain[e]!]?.id ?? e} is in the fluid and in the solid`);
    if (!(f.rho[e]! > 0) || !(f.c[e]! > 0)) throw new Error(`${f.id}: density or speed of sound of the fluid is missing`);
  }
  // unknowns of the pressure after those of the solid
  const at = new Int32Array(nn).fill(-1), list: number[] = [], cells: number[] = [];
  for (let e = 0; e < nc; e++) if (f.cells[e]) cells.push(e);
  if (!cells.length) throw new Error(`${f.id}: no domains`);
  for (const e of cells) for (let a = 0; a < k; a++) at[m.cells.conn[k * e + a]!] = 0;
  for (let v = 0; v < nn; v++) if (at[v] === 0) { at[v] = s.n + list.length; list.push(v); }
  const np = list.length, n = s.n + np, conn = new Int32Array(k * cells.length);
  cells.forEach((e, i) => { for (let a = 0; a < k; a++) conn[k * i + a] = at[m.cells.conn[k * e + a]!]! - s.n; });
  // pattern of the pressure alone, from the cells of the fluid
  const P = cellPattern({ ...m, nodes: new Float64Array(np * dim), cells: { ...m.cells, conn } } as Mesh);
  // coupling over the wet faces: triplets (u, p, value)
  const faces = fluidFaces(m, f.cells, solid), wet = faces.filter((x) => x.solid), tf = facetTable(m, 2 * cellOrder(m) + 2), kf = tf.nn;
  requireDryLayers(m, f, solid);
  const Xf = new Float64Array(kf * dim), nrm = new Float64Array(dim), X = new Float64Array(k * dim), G = new Float64Array(k * dim), Q = new Float64Array(dim);
  /** quadrature over a face: weight, normal out of the fluid (nrm), point (Q), offset of the shape values */
  const over = (face: Face, each: (w: number, o: number) => void): void => {
    for (let a = 0; a < kf; a++) for (let d = 0; d < dim; d++) Xf[dim * a + d] = m.nodes[dim * face.nodes[a]! + d]!;
    // a corner of the cell off the face lies on the inner side
    let off = -1;
    for (let a = 0; a <= dim && off < 0; a++) { const v = m.cells.conn[k * face.cell + a]!; if (!face.nodes.subarray(0, dim).includes(v)) off = v; }
    for (let q = 0; q < tf.rule.n; q++) {
      const w = facetJac(tf, q, Xf, dim, nrm) * tf.rule.wts[q]!;
      Q.fill(0);
      for (let a = 0; a < kf; a++) for (let d = 0; d < dim; d++) Q[d]! += tf.N[q * kf + a]! * Xf[dim * a + d]!;
      let dot = 0; for (let d = 0; d < dim; d++) dot += nrm[d]! * (Q[d]! - m.nodes[dim * off + d]!);
      if (dot < 0) for (let d = 0; d < dim; d++) nrm[d] = -nrm[d]!;
      each(w, q * kf);
    }
  };
  const C = new Array<Map<number, number> | null>(s.n).fill(null);
  for (const face of wet) over(face, (w, o) => {
    for (let a = 0; a < kf; a++) for (let d = 0; d < dim; d++) {
      const g = s.map[nComp * face.nodes[a]! + d]!; if (g < 0) continue;
      const row = (C[g] ??= new Map());
      for (let b = 0; b < kf; b++) { const j = at[face.nodes[b]!]!; row.set(j, (row.get(j) ?? 0) + tf.N[o + a]! * tf.N[o + b]! * nrm[d]! * w); }
    }
  });
  const back = Array.from(list, (): number[] => []);   // rows of u at a pressure, ascending
  let nC = 0;
  C.forEach((r, g) => { if (r) for (const j of r.keys()) { back[j - s.n]!.push(g); nC++; } });
  const old = s.pat, rowptr = new Int32Array(n + 1), colidx = new Int32Array(old.nnz + 2 * nC + P.nnz), base = new Int32Array(np);
  const K = new Float64Array(colidx.length), M = new Float64Array(colidx.length), KI = s.KI ? new Float64Array(colidx.length) : null;
  let z = 0;
  for (let i = 0; i < s.n; i++) {
    for (let q = old.rowptr[i]!; q < old.rowptr[i + 1]!; q++, z++) { colidx[z] = old.colidx[q]!; K[z] = s.K[q]!; M[z] = s.M[q]!; if (KI) KI[z] = s.KI![q]!; }
    const r = C[i];
    if (r) for (const [j, v] of [...r].sort((a, b) => a[0] - b[0])) { colidx[z] = j; K[z++] = -v; }
    rowptr[i + 1] = z;
  }
  for (let i = 0; i < np; i++) {
    for (const g of back[i]!) { colidx[z] = g; K[z++] = -C[g]!.get(s.n + i)!; }
    base[i] = z;
    for (let q = P.rowptr[i]!; q < P.rowptr[i + 1]!; q++) colidx[z++] = s.n + P.colidx[q]!;
    rowptr[s.n + i + 1] = z;
  }
  const grow = (a: Float64Array): Float64Array => { const b = new Float64Array(n); b.set(a); return b; };
  const fixed = new Uint8Array(n), val = grow(s.val);
  fixed.set(s.fixed);
  for (const g of f.pressure ?? []) for (const v of facetNodes(m, facetsOn(m, g.select))) {
    const j = at[v]!;
    if (j < 0) throw new Error(`${f.id}: the given pressure '${g.id}' is not on the fluid`);
    if (fixed[j] && val[j] !== g.p) throw new Error(`${f.id}: '${g.id}' meets another given pressure of a different value`);
    fixed[j] = 1; val[j] = g.p;
  }
  const sys: PiezoSystem = { ...s, n, pat: { ...FRESH, n, rowptr, colidx, nnz: z }, K, M, KI, F: grow(s.F), fixed, val };
  const src = new Int32Array(P.nnz), dof = Int32Array.from(list, (_, i) => s.n + i);
  for (let i = 0; i < np; i++) for (let q = P.rowptr[i]!; q < P.rowptr[i + 1]!; q++) src[q] = base[i]! + q - P.rowptr[i]!;
  const on = { pat: P, dof, src };

  // the fluid outside the layers: the same matrices at every frequency
  const Kf = new Float64Array(P.nnz), Mr = new Float64Array(P.nnz), Mi = new Float64Array(P.nnz), weight = new Float64Array(nn), Ke = new Float64Array(k * k), Me = new Float64Array(k * k), slots = new Int32Array(k * k);
  const slotsOf = (i: number): void => { for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) slots[a * k + b] = slotOf(P, conn[k * i + a]!, conn[k * i + b]!); };
  const r = defaultRule(m.cells.type, 2 * cellOrder(m)), t = shapeTable(m.cells.type, r);
  let lossy = false;
  cells.forEach((e, i) => {
    const eta = f.eta?.[e] || 0, rho = f.rho[e]!, bulk = 1 / (rho * f.c[e]! ** 2);
    if (eta > 0) lossy = true;
    if (L && L.of[e]! >= 0) return;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X); Ke.fill(0); Me.fill(0);
    let vol = 0;
    for (let q = 0; q < r.n; q++) {
      const w = physGrad(t, q, X, dim, G) * r.wts[q]!;
      vol += w;
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) { let g = 0; for (let d = 0; d < dim; d++) g += G[dim * a + d]! * G[dim * b + d]!; Ke[a * k + b]! += (g * w) / rho; Me[a * k + b]! += t.N[q * k + a]! * t.N[q * k + b]! * w * bulk; }
    }
    slotsOf(i);
    for (let h = 0; h < k * k; h++) { const g = slots[h]!; Kf[g]! += Ke[h]!; Mr[g]! += Me[h]! / (1 + eta * eta); Mi[g]! -= (eta * Me[h]!) / (1 + eta * eta); }
    for (let a = 0; a < k; a++) weight[m.cells.conn[k * e + a]!]! += vol / k;
  });

  const frame = L ? fluidFrame(m, f, L) : null, rl = defaultRule(m.cells.type, dim === 3 ? 5 : 2 * cellOrder(m) + 2), tl = shapeTable(m.cells.type, rl);
  /** matrices of the layers with their strength times `by` */
  const layers = (w: number, by: number): FluidPart[] => {
    if (!L) return [];
    const out = L.ids.map((): FluidPart => ({ ...FRESH, on, re: new Float64Array(P.nnz), im: new Float64Array(P.nnz) })), g = strengthOf(L, frame!, w, by), Ar = new Float64Array(k * k), Ai = new Float64Array(k * k), sr = new Float64Array(dim), si = new Float64Array(dim);
    cells.forEach((e, i) => {
      const l = L.of[e]!; if (l < 0) return;
      gatherX(m.nodes, dim, m.cells.conn, e, k, X); Ar.fill(0); Ai.fill(0);
      const eta = f.eta?.[e] || 0, bulk = 1 / (f.rho[e]! * f.c[e]! ** 2 * (1 + eta * eta)), ir = 1 / (f.rho[e]! * w * w);
      for (let q = 0; q < rl.n; q++) {
        const w0 = physGrad(tl, q, X, dim, G) * rl.wts[q]!;
        physPoint(tl, q, X, dim, Q);
        let vr = w0, vi = 0;   // volume times the product of the s = 1 - i f
        for (let d = 0; d < dim; d++) { const h = g(d, Q[d]!), u = vr + h * vi; vi -= h * vr; vr = u; const y = 1 + h * h, x = 1 / y, z1 = h / y; sr[d] = x * x - z1 * z1; si[d] = 2 * x * z1; }   // 1 / s^2
        const mr = bulk * (vr + eta * vi), mi = bulk * (vi - eta * vr);   // / (1 + i eta)
        for (let d = 0; d < dim; d++) { const x = sr[d]!, y = si[d]!; sr[d] = ir * (vr * x - vi * y); si[d] = ir * (vr * y + vi * x); }
        for (let a = 0; a < k; a++) for (let b = a; b < k; b++) {
          const N = tl.N[q * k + a]! * tl.N[q * k + b]!;
          let x = -mr * N, y = -mi * N;
          for (let d = 0; d < dim; d++) { const h = G[dim * a + d]! * G[dim * b + d]!; x += sr[d]! * h; y += si[d]! * h; }
          Ar[a * k + b]! += x; Ai[a * k + b]! += y;
        }
      }
      slotsOf(i);
      const o = out[l]!;
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) { const h = a <= b ? a * k + b : b * k + a, q = slots[a * k + b]!; o.re[q]! += Ar[h]!; o.im[q]! += Ai[h]!; }
    });
    return out;
  };

  const W = f.wave;
  if (W) {
    if (f.pressure?.length) throw new Error(`${f.id}: an incident wave together with a given pressure is not solved`);
    if (lossy) throw new Error(`${f.id}: an incident plane wave needs a fluid without losses; it would grow or fade along its way`);
    for (const e of cells) if (f.c[e] !== f.c[cells[0]!] || f.rho[e] !== f.rho[cells[0]!]) throw new Error(`${f.id}: an incident plane wave needs one uniform fluid`);
    if (!L && !f.spheres?.length) throw new Error(`${f.id}: an incident plane wave needs an open side, through which the scattered wave leaves: an absorbing layer (pml) or a sphere`);
  }
  // faces that a wave meets: all but the outer ends of the layers. A rigid wall that runs on into a layer must lie along the wave
  const hit = !W ? [] : faces.filter((x) => {
    if (x.solid || !L || L.of[x.cell]! < 0) return true;
    let along = 0, end = false;
    over(x, () => { let g = 0; for (let d = 0; d < dim; d++) g += nrm[d]! * W.d[d]!; along = Math.max(along, Math.abs(g)); });
    const tol = 1e-9 * Math.max(...frame!.outer.hi.map((v, d) => v - frame!.outer.lo[d]!));
    for (let d = 0; d < dim; d++) for (const [o, i] of [[frame!.outer.lo[d]!, frame!.inner.lo[d]!], [frame!.outer.hi[d]!, frame!.inner.hi[d]!]] as const) if (Math.abs(o - i) > tol && Array.from(x.nodes).every((v) => Math.abs(m.nodes[dim * v + d]! - o) < tol)) end = true;
    if (end) return false;
    if (along > 1e-6) throw new Error(`${f.id}: the wave '${W.id}' meets a wall or symmetry plane that runs on into an absorbing layer; it must travel along such a plane`);
    return false;
  });
  // open spheres: which facets, on the side of the fluid only
  const outer = new Map(faces.map((x) => [[...x.nodes].sort((a, b) => a - b).join(), x])), balls = (f.spheres ?? []).map((b) => {
    if (dim !== 3) throw new Error(`${f.id}: the open sphere '${b.id}' belongs to 3D models; use an absorbing layer (pml) in 2D`);
    const own = facetsOn(m, b.select).map((q) => { const x = outer.get([...m.facets.conn.subarray(kf * q, kf * q + kf)].sort((a, b) => a - b).join()); if (!x || x.solid) throw new Error(`${f.id}: '${b.id}' is not on the outer side of the fluid`); if (L && L.of[x.cell]! >= 0) throw new Error(`${f.id}: '${b.id}' lies on an absorbing layer; use one of the two`); return x; });
    const dist = own.flatMap((x) => [...x.nodes].map((v) => Math.hypot(...[0, 1, 2].map((d) => m.nodes[3 * v + d]! - b.center[d]!)))), R = Math.max(...dist);
    if (Math.min(...dist) < R * (1 - 1e-6)) throw new Error(`${f.id}: '${b.id}' is not a sphere about its centre: the distance of its points runs from ${Math.min(...dist).toPrecision(4)} to ${R.toPrecision(4)} m; use an absorbing layer (pml) on other shapes`);
    return { ...FRESH, id: b.id, faces: own, R };
  }), leaves = new Set(balls.flatMap((b) => b.faces));
  /** sphere conditions: (1 / (rho w^2)) [a p q + grad_s p . grad_s q / (2 a)] over the faces */
  const spheres = (w: number): FluidPart[] => balls.map((b) => {
    const re = new Float64Array(P.nnz), im = new Float64Array(P.nnz), S = new Float64Array(kf * 3);
    for (const x of b.faces) {
      const kw = w / f.c[x.cell]!, ar = 1 / b.R, h = 1 / (f.rho[x.cell]! * w * w), z2 = 2 * (ar * ar + kw * kw), br = ar / z2, bi = -kw / z2, zs = Array.from(x.nodes, (v) => at[v]! - s.n);
      let q = 0;
      over(x, (dS, o) => {
        // gradient along the face: tangents t1, t2, dN = dN/ds1 (dual of t1) + dN/ds2 (dual of t2)
        const t1 = [0, 0, 0], t2 = [0, 0, 0], off = q++ * kf * 2;
        for (let i = 0; i < kf; i++) for (let d = 0; d < 3; d++) { t1[d]! += Xf[3 * i + d]! * tf.dN[off + 2 * i]!; t2[d]! += Xf[3 * i + d]! * tf.dN[off + 2 * i + 1]!; }
        const g11 = t1[0]! ** 2 + t1[1]! ** 2 + t1[2]! ** 2, g22 = t2[0]! ** 2 + t2[1]! ** 2 + t2[2]! ** 2, g12 = t1[0]! * t2[0]! + t1[1]! * t2[1]! + t1[2]! * t2[2]!, det = g11 * g22 - g12 * g12;
        for (let i = 0; i < kf; i++) { const u = tf.dN[off + 2 * i]!, v = tf.dN[off + 2 * i + 1]!, a1 = (g22 * u - g12 * v) / det, a2 = (g11 * v - g12 * u) / det; for (let d = 0; d < 3; d++) S[3 * i + d] = a1 * t1[d]! + a2 * t2[d]!; }
        for (let i = 0; i < kf; i++) for (let j = 0; j < kf; j++) {
          const N = tf.N[o + i]! * tf.N[o + j]!, G2 = S[3 * i]! * S[3 * j]! + S[3 * i + 1]! * S[3 * j + 1]! + S[3 * i + 2]! * S[3 * j + 2]!, c = slotOf(P, zs[i]!, zs[j]!);
          re[c]! += h * dS * (ar * N + br * G2); im[c]! += h * dS * (kw * N + bi * G2);
        }
      });
    }
    return { ...FRESH, on, re, im };
  });
  const wc = f.c[cells[0]!]!, wr = f.rho[cells[0]!]!;
  const phase = (w: number, x: ArrayLike<number>, o = 0): [number, number] => { let a = 0; for (let d = 0; d < dim; d++) a -= (w / wc) * W!.d[d]! * x[o + d]!; return [W!.P * Math.cos(a), W!.P * Math.sin(a)]; };
  return {
    sys, ids: L ? L.ids : [], open: balls.map((b) => b.id), at, weight,
    parts(w) {
      const re = new Float64Array(P.nnz), im = new Float64Array(P.nnz);
      for (let q = 0; q < P.nnz; q++) { re[q] = Kf[q]! / (w * w) - Mr[q]!; im[q] = -Mi[q]!; }
      return [{ ...FRESH, on, re, im }, ...layers(w, 1), ...spheres(w)];
    },
    load(w) {
      if (!W) return null;
      const re = new Float64Array(n), im = new Float64Array(n);
      for (const face of hit) if (!leaves.has(face)) over(face, (dS, o) => {
        const [a, b] = phase(w, Q);
        let dn = 0; for (let d = 0; d < dim; d++) dn += nrm[d]! * W.d[d]!;
        const h = (dn * dS) / (wr * wc * w);   // - (dp_i/dn) / (rho w^2) = i (d . n) p_i / (rho c w)
        for (let c = 0; c < kf; c++) {
          const v = face.nodes[c]!, N = tf.N[o + c]!, j = at[v]!;
          re[j]! -= N * h * b; im[j]! += N * h * a;
          if (face.solid) for (let d = 0; d < dim; d++) { const g = s.map[nComp * v + d]!; if (g >= 0) { re[g]! += N * nrm[d]! * dS * a; im[g]! += N * nrm[d]! * dS * b; } }
        }
      });
      return { re, im };
    },
    slope(w, x, y, only) {
      const h = 1e-3, up = layers(w, 1 + h), dn = layers(w, 1 - h), re = new Float64Array(n), im = new Float64Array(n);
      up.forEach((u, l) => {
        if (only >= 0 && only !== l) return;
        const v = dn[l]!;
        for (let i = 0; i < np; i++) for (let q = P.rowptr[i]!; q < P.rowptr[i + 1]!; q++) { const j = s.n + P.colidx[q]!, a = (u.re[q]! - v.re[q]!) / (2 * h), b = (u.im[q]! - v.im[q]!) / (2 * h); re[s.n + i]! += a * x[j]! - b * y[j]!; im[s.n + i]! += a * y[j]! + b * x[j]!; }
      });
      return { re, im };
    },
    incident: (w, v) => (W ? phase(w, m.nodes, dim * v) : [0, 0]),
  };
}
