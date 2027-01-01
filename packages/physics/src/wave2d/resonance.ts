// SPDX-License-Identifier: GPL-3.0-or-later
// Resonances of open structures in the plane (DevLog-071): `eigen` study of emw-2d with an absorbing layer (pml).
//   K u = k0^2 M u,  K = int a (sy/sx ux vx + sx/sy uy vy),  M = int m sx sy u v   (TM: a = 1/mu, m = eps; TE: a = 1/eps, m = mu)
// The stretch s and the material values belong to the search frequency and are held, so the problem is linear in k0^2.
// Time convention exp(+j omega t): a decaying mode has Im omega > 0, Q = Re omega / (2 Im omega), linewidth f / Q.
// The absorbing layer has modes of its own. Every run is therefore solved three times on one mesh (as given, stronger
// layer, layer that starts farther out). Modes that move with the layer are left out; the spread of Q is reported.

import type { FieldData, RunContext, Solution } from '@amp/spec/types';
import { FRESH } from '@amp/spec/fresh';
import { NPC, ORDER_OF, nCells, nFacets, nNodes, facetsOn, selectEntities } from '../common/mesh.ts';
import { modeSearch } from '../common/convergence.ts';
import { bcsOf, physicsNode, q } from '../common/ctx.ts';
import { StageTimer, makeSolution, attachMesh, checkAbort } from '../common/solution.ts';
import { gatherX, physGrad } from '../common/lagrange.ts';
import { Wave2DSolver, type Cx } from './kernel.ts';
import { buildPml, stretch, type PmlModel } from './pml.ts';
import { permittivityFields } from '../em3d/fields.ts';
import { media, type Media } from './media.ts';
import { cabs, cdiv, cmul, complexShiftInvert, cscaleVec, csqrt, type CEigenPair, type CVec, type Pencil } from './arnoldi-complex.ts';

const C0 = 299792458;
type Pol = 'TM' | 'TE';
export const RESONANCE_BC_TYPES = ['pml', 'pec', 'pmc'];

/** The two changes of the layer in the check: ln(R0) times `strength`, inner edge moved outward by `start` of the thickness. */
export const LAYER_CHANGES = [{ strength: 1.5, start: 0 }, { strength: 1, start: 0.25 }] as const;
/** A mode belongs to the layer when it moves by more than this share of its half linewidth ... */
export const FALSE_MOVE = 0.1;
/** ... and holds more than this share of its energy in the layer. */
export const FALSE_SHARE = 0.05;
/** Spread of Q over the layer changes above which a warning is written. */
export const Q_SPREAD_WARN = 0.01;

/** Elements per local wavelength (coarse end of each domain, see elementsPerWavelength): below `warn` a warning is
 *  written, below `stop` the run stops. Measured on open discs, DevLog-071 section 8; by element order. */
export const MESH_LIMITS: Readonly<Record<1 | 2, { warn: number; stop: number }>> = { 1: { warn: 20, stop: 10 }, 2: { warn: 5, stop: 3 } };

/** Share of `stop` that applies at the surface of a metal: Q was off by 6.7 % at 1.2 and 4.8 % at 1.5 elements of order 2 (exact layered cylinder). */
export const METAL_STOP = 1 / 3;

/** Coefficients a, m per cell (real and imaginary parts). */
function coeffs(md: Pick<Media, 'mask' | 'epsRe' | 'epsIm' | 'mu'>, pol: Pol, k0: number) {
  const nc = md.mask.length, aR = new Float64Array(nc), aI = new Float64Array(nc), mR = new Float64Array(nc), mI = new Float64Array(nc), kP = new Float64Array(nc);
  for (let c = 0; c < nc; c++) {
    if (!md.mask[c]) continue;
    const er = md.epsRe[c]!, ei = md.epsIm[c]!, mu = md.mu[c]!, d = er * er + ei * ei;
    if (pol === 'TM') { aR[c] = 1 / mu; mR[c] = er; mI[c] = ei; } else { aR[c] = er / d; aI[c] = -ei / d; mR[c] = mu; }
    kP[c] = er * mu > 0 ? k0 * Math.sqrt(er * mu) : k0;
  }
  return { aR, aI, mR, mI, kP };
}
type Coef = ReturnType<typeof coeffs>;

/** Visit the quadrature points: cell, weight, basis values, gradients, ax, ay, sx sy (complex). */
function visit(s: Wave2DSolver, pml: PmlModel, kP: Float64Array, fn: (c: number, w: number, N: Float64Array, G: Float64Array, ax: Cx, ay: Cx, mm: Cx) => void): void {
  const { mesh, k, tab } = s, X = new Float64Array(2 * k), G = new Float64Array(2 * k), st = new Float64Array(4), one: Cx = [1, 0];
  for (let c = 0; c < nCells(mesh); c++) {
    if (!s.active[c]) continue;
    gatherX(mesh.nodes, 2, mesh.cells.conn, c, k, X);
    for (let g = 0; g < tab.rule.n; g++) {
      const w = physGrad(tab, g, X, 2, G) * tab.rule.wts[g]!, N = tab.N.subarray(g * k, g * k + k);
      if (!pml.cell[c]) { fn(c, w, N, G, one, one, one); continue; }
      let x = 0, y = 0;
      for (let a = 0; a < k; a++) { x += N[a]! * X[2 * a]!; y += N[a]! * X[2 * a + 1]!; }
      stretch(pml, c, x, y, kP[c]!, st);
      const sx: Cx = [st[0]!, st[1]!], sy: Cx = [st[2]!, st[3]!];
      fn(c, w, N, G, cdiv(sy, sx), cdiv(sx, sy), cmul(sx, sy));
    }
  }
}

function assemble(s: Wave2DSolver, pml: PmlModel, C: Coef, fixed: Uint8Array): Pencil {
  const { mesh, k, pat } = s, z = () => new Float64Array(pat.nnz), K = { re: z(), im: z() }, M = { re: z(), im: z() };
  visit(s, pml, C.kP, (c, w, N, G, ax, ay, mm) => {
    const A: Cx = [C.aR[c]!, C.aI[c]!], xx = cmul(A, ax), yy = cmul(A, ay), m = cmul([C.mR[c]!, C.mI[c]!], mm), base = k * k * c;
    for (let a = 0; a < k; a++) {
      if (fixed[mesh.cells.conn[k * c + a]!]) continue;
      for (let b = 0; b < k; b++) {
        if (fixed[mesh.cells.conn[k * c + b]!]) continue;
        const gx = w * G[2 * a]! * G[2 * b]!, gy = w * G[2 * a + 1]! * G[2 * b + 1]!, nn = w * N[a]! * N[b]!, sl = s.cellSlots[base + k * a + b]!;
        K.re[sl]! += xx[0] * gx + yy[0] * gy; K.im[sl]! += xx[1] * gx + yy[1] * gy;
        M.re[sl]! += m[0] * nn; M.im[sl]! += m[1] * nn;
      }
    }
  });
  // fixed nodes: unit diagonal in K, none in M (eigenvalue at infinity)
  for (let i = 0; i < pat.n; i++) if (fixed[i]) for (let p = pat.rowptr[i]!; p < pat.rowptr[i + 1]!; p++) if (pat.colidx[p] === i) K.re[p] = 1;
  return { pat, sym: s.sym, K, M };
}

function changedLayer(p: PmlModel, ch: { strength: number; start: number }): PmlModel {
  const { inner: I, outer: O } = p, t = ch.start;
  const inner = { ...FRESH, x0: I.x0 - t * (I.x0 - O.x0), x1: I.x1 + t * (O.x1 - I.x1), y0: I.y0 - t * (I.y0 - O.y0), y1: I.y1 + t * (O.y1 - I.y1) };
  return { ...p, R0: p.R0.map((r) => (r > 0 ? r ** ch.strength : r)), inner };
}

/** Elements per local wavelength 2 pi / (k |sqrt(eps mu)|) of each domain, with the longest edge that 90 % of its area stays
 *  below; the lowest domain first. In a metal or strong absorber (Im n above half of Re n) the wave ends near the surface:
 *  only the elements that touch another domain or the edge of the model count there, and `metal` is set. */
export function elementsPerWavelength(mesh: RunContext['mesh'], md: Pick<Media, 'mask' | 'epsRe' | 'epsIm' | 'mu'>, k: number): Array<{ id: string; n: number; metal: boolean }> {
  const kn = NPC[mesh.cells.type], per = mesh.entities.domains.map(() => [] as Array<[number, number]>);
  const metal = per.map(() => false), surface = new Uint8Array(nNodes(mesh)), kf = NPC[mesh.facets.type];
  for (let f = 0; f < nFacets(mesh); f++) for (let a = 0; a < 2; a++) surface[mesh.facets.conn[kf * f + a]!] = 1;
  for (let c = 0; c < nCells(mesh); c++) {
    if (!md.mask[c]) continue;
    const n = csqrt([md.epsRe[c]! * md.mu[c]!, md.epsIm[c]! * md.mu[c]!]);
    if (Math.abs(n[1]) > 0.5 * Math.abs(n[0])) {
      metal[mesh.cells.domain[c]!] = true;
      if (![0, 1, 2].some((a) => surface[mesh.cells.conn[kn * c + a]!])) continue;
    }
    const v = [0, 1, 2].map((a) => { const i = mesh.cells.conn[kn * c + a]!; return [mesh.nodes[2 * i]!, mesh.nodes[2 * i + 1]!] as const; });
    const e = Math.max(...[0, 1, 2].map((a) => Math.hypot(v[a]![0] - v[(a + 1) % 3]![0], v[a]![1] - v[(a + 1) % 3]![1])));
    const area = Math.abs((v[1]![0] - v[0]![0]) * (v[2]![1] - v[0]![1]) - (v[2]![0] - v[0]![0]) * (v[1]![1] - v[0]![1])) / 2;
    per[mesh.cells.domain[c]!]!.push([(e * k * cabs(n)) / (2 * Math.PI), area]);
  }
  return per.flatMap((l, d) => {
    if (!l.length) return [];
    return [{ id: mesh.entities.domains[d]!.id, n: 1 / upper90(l), metal: metal[d]! }];
  }).sort((a, b) => a.n - b.n);
}

/** Elements per wavelength 2 pi / (k |sqrt(e1 e2 / (e1 + e2))|) of the wave that a flat interface with a change of sign of
 *  Re eps guides in TE (H_z), per pair of domains, with the longest edge of the two elements at the interface that 90 % of
 *  its length stays below. That wave can be much shorter than the ones inside both materials: at e1 = -e2 it has no length.
 *  `decay`: the decay into the material with positive Re eps counts too (root of the sum of squares), used for the warning. */
export function elementsPerSurfaceWave(mesh: RunContext['mesh'], md: Pick<Media, 'mask' | 'epsRe' | 'epsIm'>, k: number, decay = false): Array<{ id: string; n: number; metal: boolean }> {
  const kn = NPC[mesh.cells.type], nn = nNodes(mesh), first = new Map<number, number>(), pairs = new Map<string, Array<[number, number]>>(), at = (c: number, a: number) => mesh.cells.conn[kn * c + (a % 3)]!;
  const edge = (i: number, j: number) => Math.hypot(mesh.nodes[2 * i]! - mesh.nodes[2 * j]!, mesh.nodes[2 * i + 1]! - mesh.nodes[2 * j + 1]!), longest = (c: number) => Math.max(...[0, 1, 2].map((a) => edge(at(c, a), at(c, a + 1))));
  let neg = false, pos = false;
  for (let c = 0; c < nCells(mesh); c++) if (md.mask[c]) { if (md.epsRe[c]! < 0) neg = true; else pos = true; }
  if (!neg || !pos) return [];
  for (let c = 0; c < nCells(mesh); c++) if (md.mask[c]) for (let a = 0; a < 3; a++) {
    const i = at(c, a), j = at(c, a + 1), key = Math.min(i, j) * nn + Math.max(i, j), d = first.get(key);
    if (d === undefined) { first.set(key, c); continue; }
    if (!(md.epsRe[c]! * md.epsRe[d]! < 0)) continue;
    const e1: Cx = [md.epsRe[c]!, md.epsIm[c]!], e2: Cx = [md.epsRe[d]!, md.epsIm[d]!], sum = cabs([e1[0] + e2[0], e1[1] + e2[1]]), [m, o] = e1[0] < 0 ? [c, d] : [d, c], ratio = e1[0] < 0 ? cabs(e2) / cabs(e1) : cabs(e1) / cabs(e2);
    const n = Math.sqrt(((cabs(e1) * cabs(e2)) / sum) * (decay ? 1 + ratio : 1)), id = `the surface wave of ${mesh.entities.domains[mesh.cells.domain[m]!]!.id} against ${mesh.entities.domains[mesh.cells.domain[o]!]!.id}`;
    if (!pairs.has(id)) pairs.set(id, []);
    pairs.get(id)!.push([(Math.max(longest(c), longest(d)) * k * n) / (2 * Math.PI), edge(i, j)]);
  }
  return [...pairs].map(([id, l]) => ({ ...FRESH, id, n: 1 / upper90(l), metal: false }));
}
const isSurface = (x: { id: string }) => x.id.startsWith('the surface wave');
const surfaceHint = (l: Array<{ id: string }>) => (l.some(isSurface) ? '. The surface wave on a metal is much shorter than the waves inside both materials where the real parts of their permittivities nearly cancel: refine the elements on both sides of that surface. With an exact cancellation and no loss no mesh is fine enough' : '');
/** The value that 90 % of the weight stays at or below; pairs of value and weight. */
function upper90(l: Array<[number, number]>): number {
  l.sort((a, b) => a[0] - b[0]);
  const all = l.reduce((s, x) => s + x[1], 0);
  let sum = 0;
  return (l.find((x) => (sum += x[1]) >= 0.9 * all) ?? l.at(-1)!)[0];
}

/** Outer edges of the physics where a wave meets neither an absorbing layer stretched across the edge nor a stated condition. */
export function openEdges(mesh: RunContext['mesh'], mask: Uint8Array, pml: PmlModel, stated: ReadonlySet<number>): string[] {
  const kn = NPC[mesh.cells.type], kf = NPC[mesh.facets.type], nn = nNodes(mesh), owner = new Map<number, number>(), key = (a: number, b: number) => Math.min(a, b) * nn + Math.max(a, b);
  for (let c = 0; c < nCells(mesh); c++) if (mask[c]) for (let a = 0; a < 3; a++) { const e = key(mesh.cells.conn[kn * c + a]!, mesh.cells.conn[kn * c + ((a + 1) % 3)]!); owner.set(e, owner.has(e) ? -1 : c); }
  const ids = new Set<string>(), { inner: I } = pml;
  for (let f = 0; f < nFacets(mesh); f++) {
    if (stated.has(f)) continue;
    const a = mesh.facets.conn[kf * f]!, b = mesh.facets.conn[kf * f + 1]!, c = owner.get(key(a, b));
    if (c === undefined || c < 0) continue;
    const ax = mesh.nodes[2 * a]!, ay = mesh.nodes[2 * a + 1]!, bx = mesh.nodes[2 * b]!, by = mesh.nodes[2 * b + 1]!, x = (ax + bx) / 2, y = (ay + by) / 2;
    // layer cell stretched along the main direction of the edge normal: the wave has decayed there
    const across = Math.abs(by - ay) > Math.abs(bx - ax) ? x < I.x0 || x > I.x1 : y < I.y0 || y > I.y1;
    if (!(pml.cell[c] && across)) ids.add(mesh.entities.boundaries[mesh.facets.boundary[f]!]!.id);
  }
  return [...ids];
}

export interface Resonance {
  /** complex vacuum wavenumber, 1/m */
  k: Cx; f: number; fIm: number; Q: number | null; residual: number; layerShare: number;
  /** largest |k - k'| / |k| over the changed layers; null when no partner was found */
  move: number | null;
  /** largest relative change of 1/Q */
  qSpread: number | null;
  /** Q per changed layer */
  qChanged: Array<number | null>;
  x: CVec;
}

const kOf = (l: Cx): Cx => csqrt(l);
const qOf = (k: Cx): number | null => (k[1] > 0 ? k[0] / (2 * k[1]) : null);

/** Squared overlap (conjugated, nodes outside the layer) of x with the span of a cluster of modes. */
function overlap(x: CVec, ys: CVec[], inside: Uint8Array): number {
  const ip = (a: CVec, b: CVec): Cx => { let r = 0, i = 0; for (let k = 0; k < inside.length; k++) if (inside[k]) { r += a.re[k]! * b.re[k]! + a.im[k]! * b.im[k]!; i += a.re[k]! * b.im[k]! - a.im[k]! * b.re[k]!; } return [r, i]; };
  const B: CVec[] = [];
  let s = 0;
  const nx = ip(x, x)[0];
  for (const y0 of ys) {
    const y = { re: Float64Array.from(y0.re), im: Float64Array.from(y0.im) };
    for (const b of B) { const c = ip(b, y); for (let k = 0; k < y.re.length; k++) { const a = b.re[k]!, d = b.im[k]!; y.re[k]! -= c[0] * a - c[1] * d; y.im[k]! -= c[0] * d + c[1] * a; } }
    const n = ip(y, y)[0];
    if (!(n > 0)) continue;
    cscaleVec(y, [1 / Math.sqrt(n), 0]); B.push(y);
    const c = ip(y, x); s += (c[0] ** 2 + c[1] ** 2) / nx;
  }
  return s;
}

/** Residual over the eigenvalue at which a search ends. */
const SEARCH_TOL = 1e-9;
export interface ResonanceProblem { solver: Wave2DSolver; pml: PmlModel; C: Coef; fixed: Uint8Array; kSearch: number; nModes: number; signal?: AbortSignal; progress?: (frac: number, text: string) => void }
export interface ResonanceSet { modes: Resonance[]; dropped: Resonance[]; searched: number; reach: number; dof: number; converged: boolean; /** largest residual among the searches with the layer changed, when one ended above the tolerance */ layerLeft: number | null }

/** Modes nearest the search wavenumber, sorted from the layer's own modes by changing the layer. */
export function resonances(o: ResonanceProblem): ResonanceSet {
  const { solver: s, pml, C, fixed, kSearch } = o, sigma = kSearch * kSearch, nn = s.nn;
  let dof = 0;
  const inside = new Uint8Array(nn);
  for (let i = 0; i < nn; i++) if (s.activeNode[i] && !fixed[i]) dof++;
  for (let c = 0; c < nCells(s.mesh); c++) if (s.active[c] && !pml.cell[c]) for (let a = 0; a < s.k; a++) inside[s.mesh.cells.conn[s.k * c + a]!] = 1;
  const fits = Math.floor(6e8 / (16 * nn)), maxBasis = (n: number) => Math.max(40, Math.min(6 * n + 40, fits));
  const layers = LAYER_CHANGES.map((ch) => changedLayer(pml, ch));
  let nCand = Math.min(2 * o.nModes + 8, Math.max(1, dof - 2));
  for (let round = 0; ; round++) {
    const say = (i: number, t: string) => o.progress?.((i + 3 * round) / (3 * round + 3), t);
    checkAbort(o.signal); say(0, `${nCand} modes near the search frequency`);
    const solve = (p: PmlModel, n: number, start?: CVec[]) => complexShiftInvert(assemble(s, p, C, fixed), { sigma, nWant: Math.min(n, dof - 2), tol: SEARCH_TOL, limit: Math.max(40, Math.min(9 * n + 60, fits)), record: modeSearch({ ...FRESH, modes: Math.min(o.nModes, n), tol: SEARCH_TOL, note: start ? 'absorbing layer changed' : '' }), maxBasis: maxBasis(n), ...(start ? { start } : {}), ...(o.signal ? { signal: o.signal } : {}) });
    const base = solve(pml, nCand);
    let layerLeft: number | null = null;
    const ch = layers.map((l, i) => { checkAbort(o.signal); say(i + 1, 'the same with the absorbing layer changed'); const r = solve(l, nCand + 8, base.pairs.map((p) => p.x)); if (!r.converged) layerLeft = Math.max(layerLeft ?? 0, r.worst); return r.pairs; });
    // modes at the edge of what the changed problems were searched for cannot be compared: they stay out of the list
    const far = (ps: CEigenPair[]) => Math.max(...ps.map((p) => Math.hypot(p.lambda[0] - sigma, p.lambda[1])));
    const seen = nCand >= dof - 2 ? Infinity : 0.9 * Math.min(...ch.map(far));
    const all = base.pairs.filter((p) => Math.hypot(p.lambda[0] - sigma, p.lambda[1]) < seen).map((p) => classify(p, ch, inside, layerShare(s, pml, C, p.x)));
    const good = all.filter((m) => !isFalse(m)), dropped = all.filter(isFalse);
    const d = (m: { k: Cx }) => { const l = cmul(m.k, m.k); return Math.hypot(l[0] - sigma, l[1]); };
    const n = Math.min(o.nModes, good.length);
    if (good.length >= o.nModes || round === 2 || nCand >= dof - 2) return { modes: good.slice(0, n), dropped, searched: all.length, reach: all.length ? Math.sqrt(Math.max(...all.map(d))) : 0, dof, converged: base.converged, layerLeft };
    nCand = Math.min(2 * nCand, dof - 2);
  }
}

function isFalse(m: Resonance): boolean {
  if (m.k[0] <= 0) return true;
  if (m.move === null) return m.layerShare > FALSE_SHARE;
  return m.layerShare > FALSE_SHARE && m.move * cabs(m.k) > FALSE_MOVE * Math.abs(m.k[1]);
}

function classify(p: CEigenPair, changed: CEigenPair[][], inside: Uint8Array, share: number): Resonance {
  const k = kOf(p.lambda);
  let move: number | null = 0, spread: number | null = 0;
  const qs: Array<number | null> = [];
  for (const set of changed) {
    // clusters of the changed problem by distance; the nearest one with the same field
    const left = set.map((e) => ({ e, k: kOf(e.lambda) })).sort((a, b) => cabs([a.k[0] - k[0], a.k[1] - k[1]]) - cabs([b.k[0] - k[0], b.k[1] - k[1]]));
    let hit: Cx | null = null;
    while (left.length && !hit) {
      const a = left[0]!, cl = left.filter((b) => cabs([a.k[0] - b.k[0], a.k[1] - b.k[1]]) < 1e-3 * cabs(a.k));
      if (overlap(p.x, cl.map((b) => b.e.x), inside) > 0.5) hit = a.k;
      for (const b of cl) left.splice(left.indexOf(b), 1);
    }
    if (!hit) { move = null; qs.push(null); continue; }
    if (move !== null) move = Math.max(move, cabs([hit[0] - k[0], hit[1] - k[1]]) / cabs(k));
    qs.push(qOf(hit));
    if (spread !== null) spread = k[1] !== 0 ? Math.max(spread, Math.abs((hit[1] / hit[0]) / (k[1] / k[0]) - 1)) : null;
  }
  return { ...FRESH, k, f: (C0 * k[0]) / (2 * Math.PI), fIm: (C0 * k[1]) / (2 * Math.PI), Q: qOf(k), residual: p.residual, layerShare: share, move, qSpread: move === null ? null : spread, qChanged: qs, x: p.x };
}

/** Share of int |m| |u|^2 in the layer cells (mesh coordinates). */
function layerShare(s: Wave2DSolver, pml: PmlModel, C: Coef, x: CVec): number {
  let tot = 0, lay = 0;
  const { k, mesh } = s;
  visit(s, pml, C.kP, (c, w, N) => {
    let r = 0, i = 0;
    for (let a = 0; a < k; a++) { const n = mesh.cells.conn[k * c + a]!; r += N[a]! * x.re[n]!; i += N[a]! * x.im[n]!; }
    const e = w * Math.hypot(C.mR[c]!, C.mI[c]!) * (r * r + i * i);
    tot += e; if (pml.cell[c]) lay += e;
  });
  return lay / tot;
}

/**
 * Frequency with the material values taken at the mode's own frequency: k^2 = sum_d a_d K_d / sum_d m_d M_d with the
 * field held and K_d, M_d its integrals per domain (error of second order in the change of the material), repeated until
 * the frequency at which the material is read and the result agree. `at` gives the values at the complex wavenumber k of the
 * mode: Q contains d eps / d k times Im k, about a factor n_g / n. Null when the values do not change or are missing.
 */
function atOwnFrequency(s: Wave2DSolver, pml: PmlModel, C: Coef, m: Resonance, at: (k: Cx) => Coef): { k: Cx } | null {
  const { mesh, k } = s, nd = mesh.entities.domains.length, K: Cx[] = Array.from({ length: nd }, () => [0, 0] as Cx), M: Cx[] = Array.from({ length: nd }, () => [0, 0] as Cx), rep = new Int32Array(nd).fill(-1);
  visit(s, pml, C.kP, (c, w, N, G, ax, ay, mm) => {
    const d = mesh.cells.domain[c]!; rep[d] = c;
    const u: Cx = [0, 0], gx: Cx = [0, 0], gy: Cx = [0, 0];
    for (let a = 0; a < k; a++) { const n = mesh.cells.conn[k * c + a]!, r = m.x.re[n]!, i = m.x.im[n]!; u[0] += N[a]! * r; u[1] += N[a]! * i; gx[0] += G[2 * a]! * r; gx[1] += G[2 * a]! * i; gy[0] += G[2 * a + 1]! * r; gy[1] += G[2 * a + 1]! * i; }
    const p = cmul(ax, cmul(gx, gx)), t = cmul(ay, cmul(gy, gy)), v = cmul(mm, cmul(u, u));
    K[d]![0] += w * (p[0] + t[0]); K[d]![1] += w * (p[1] + t[1]); M[d]![0] += w * v[0]; M[d]![1] += w * v[1];
  });
  const quot = (c: Coef): Cx => { const a: Cx = [0, 0], b: Cx = [0, 0]; for (let d = 0; d < nd; d++) { const r = rep[d]!; if (r < 0) continue; const p = cmul([c.aR[r]!, c.aI[r]!], K[d]!), t = cmul([c.mR[r]!, c.mI[r]!], M[d]!); a[0] += p[0]; a[1] += p[1]; b[0] += t[0]; b[1] += t[1]; } return cdiv(a, b); };
  let now = m.k;
  for (let it = 0; it < 30; it++) {
    const next = csqrt(quot(at(now))), step = cabs([next[0] - now[0], next[1] - now[1]]) / cabs(now);
    now = next;
    if (step < 1e-12) break;
  }
  return cabs([now[0] - m.k[0], now[1] - m.k[1]]) > 1e-9 * cabs(m.k) ? { k: now } : null;
}

/** Media at a complex wavenumber: values at Re k plus i Im k times their derivative (central difference, one-sided at the
 *  end of the range of the library values). */
function mediaAt(read: (k: number) => Media, k: Cx): Pick<Media, 'mask' | 'epsRe' | 'epsIm' | 'mu'> {
  const m = read(k[0]), h = 2e-3 * k[0], side = (x: number) => { try { return read(x); } catch { return null; } }, up = side(k[0] + h), dn = side(k[0] - h);
  if (!up && !dn) throw new Error('the library index is known at this wavelength only, not next to it');
  const a = dn ?? m, b = up ?? m, t = k[1] / ((up ? h : 0) + (dn ? h : 0));
  return { mask: m.mask, mu: m.mu, epsRe: m.epsRe.map((v, c) => v - t * (b.epsIm[c]! - a.epsIm[c]!)), epsIm: m.epsIm.map((v, c) => v + t * (b.epsRe[c]! - a.epsRe[c]!)) };
}

const num = (v: number, d = 4) => String(Number(v.toPrecision(d)));
const hertz = (v: number, d = 4) => { const a = Math.abs(v), u = ([[1e12, 'THz'], [1e9, 'GHz'], [1e6, 'MHz'], [1e3, 'kHz']] as const).find((x) => a >= x[0]); return u ? `${num(v / u[0], d)} ${u[1]}` : `${num(v, d)} Hz`; };

export async function solveResonances(ctx: RunContext): Promise<Solution & { wave2d: unknown; notes?: string[]; normalization?: string }> {
  const timer = new StageTimer(), { spec, mesh, study } = ctx, phys = physicsNode(spec, ctx.physicsId);
  const pol = (phys.settings as { polarization?: Pol } | undefined)?.polarization;
  if (pol !== 'TM' && pol !== 'TE') throw new Error('emw-2d: settings.polarization (TM or TE) is required');
  const st = (study.settings ?? {}) as { shift?: unknown; nModes?: number }, fs = st.shift !== undefined ? q(spec, st.shift, `study ${study.id} shift`) : 0;
  if (!(fs > 0)) throw new Error(`study '${study.id}': resonances of an open structure need a search frequency: set settings.shift to a frequency near the expected resonance. The strength of the absorbing layer and the material values are taken there`);
  timer.start('assemble');
  const bcs = bcsOf(spec, ctx.physicsId), bad = bcs.filter((b) => !RESONANCE_BC_TYPES.includes(b.type));
  if (bad.length) throw new Error(`eigen study of emw-2d with an absorbing layer: conditions ${bad.map((b) => `'${b.id}' (${b.type})`).join(', ')} are not supported (${RESONANCE_BC_TYPES.join(', ')})`);
  const md = media(ctx, 'emw', { wavelength: true }), notes = [...md.notes], nc = nCells(mesh), nn = nNodes(mesh), k0 = (2 * Math.PI * fs) / C0;
  const cell = new Uint8Array(nc), R0 = new Float64Array(nc), order = new Float64Array(nc);
  for (const b of bcs.filter((x) => x.type === 'pml')) {
    const doms = new Set(selectEntities(mesh.entities, 'domains', b.select)), set = (b.settings ?? {}) as { R0?: unknown; order?: number }, r0 = set.R0 !== undefined ? q(spec, set.R0, `${b.id}.R0`) : 1e-6;
    for (let c = 0; c < nc; c++) if (md.mask[c] && doms.has(mesh.cells.domain[c]!)) { cell[c] = 1; R0[c] = r0; order[c] = set.order ?? 2; }
  }
  if (!cell.some((v) => v)) throw new Error('eigen study of emw-2d: the pml condition selects no domain of the physics');
  const pml = buildPml(mesh, md.mask, cell, R0, order), fixed = new Uint8Array(nn), wall = pol === 'TM' ? 'pec' : 'pmc', kf = NPC[mesh.facets.type];
  for (const b of bcs.filter((x) => x.type === wall)) for (const f of facetsOn(mesh, b.select)) for (let a = 0; a < kf; a++) fixed[mesh.facets.conn[kf * f + a]!] = 1;
  const lim = MESH_LIMITS[ORDER_OF[mesh.cells.type] ?? 1], few = (l: Array<{ id: string; n: number }>, below: number) => l.filter((x) => x.n < below).map((x) => `${x.id} ${num(x.n, 2)}`).join(', '), counts = (k: number, decay: boolean) => [...elementsPerWavelength(mesh, md, k), ...(pol === 'TE' ? elementsPerSurfaceWave(mesh, md, k, decay) : [])].sort((a, b) => a.n - b.n), atSearch = counts(k0, false), tooFew = atSearch.filter((x) => x.n < (x.metal ? METAL_STOP : 1) * lim.stop);
  if (tooFew.length) throw new Error(`eigen study of emw-2d with an absorbing layer: the mesh is too coarse for a quality factor. Elements per local wavelength at the search frequency ${hertz(fs)}: ${few(tooFew, Infinity)}; at least ${lim.stop} are needed (at the surface of a metal ${num(METAL_STOP * lim.stop, 2)}) and ${lim.warn} or more advised. Set the largest element size to a fraction of the wavelength in the surroundings, and add a refinement on the bodies with a high index${surfaceHint(tooFew)}`);
  const mirrors = openEdges(mesh, md.mask, pml, new Set(bcs.filter((b) => b.type !== 'pml').flatMap((b) => facetsOn(mesh, b.select))));
  if (mirrors.length) notes.push(`resonances: outer edges without an absorbing layer behind them and without a stated condition act as mirrors, so Q and frequency are not those of an open structure: ${mirrors.join(', ')} (${pol === 'TM' ? 'E_z has no normal derivative there, a magnetic wall' : 'H_z has no normal derivative there, a perfect conductor'}). Put the layer on every side where light leaves; for a symmetry plane or a metal wall state pmc or pec`);
  const s = new Wave2DSolver(mesh, md.mask, pml, [], []), C = coeffs(md, pol, k0);
  for (let i = 0; i < nn; i++) if (!s.activeNode[i]) fixed[i] = 1;
  timer.stop('assemble');
  const want = st.nModes ?? 6;
  const r = timer.time('solve', () => resonances({ solver: s, pml, C, fixed, kSearch: k0, nModes: want, signal: ctx.signal, progress: (p, t) => ctx.progress?.('solve', p, t) }));
  timer.start('post');
  const reach = (C0 * r.reach) / (2 * Math.PI);
  if (!r.modes.length) throw new Error(!r.searched ? `no eigenvalue found near ${hertz(fs)}: the search frequency does not fit the size of the model. Check its value and unit` : `no resonance found near ${hertz(fs)}: the ${r.searched} modes nearest to it all belong to the absorbing layer (they move when the layer is changed). Move the search frequency closer to the expected resonance, ask for more modes, or place the absorbing layer nearer: a larger window holds more modes of the layer`);
  if (r.modes.length < want) notes.push(`resonances: ${r.modes.length} of ${want} found`);
  if (!r.converged) notes.push('resonances: the eigenvalue search did not reach its tolerance; look at the residual, move the search frequency closer or ask for fewer modes');
  if (r.layerLeft !== null) notes.push(`resonances: a search with the absorbing layer changed ended at a residual of ${r.layerLeft.toExponential(0)}, above its tolerance of ${SEARCH_TOL}, so QSpread and the test for modes of the layer are less certain. Move the search frequency closer or ask for fewer modes`);
  const modes = r.modes.slice().sort((a, b) => a.f - b.f);
  const top = modes.at(-1)!, atModes = counts(top.k[0], true);
  if (atModes[0]!.n < lim.warn) notes.push(`resonances: the mesh is coarse, so frequency and Q are uncertain and QSpread does not show it. Elements per local wavelength at ${hertz(top.f)}: ${few(atModes, lim.warn)}; ${lim.warn} or more are advised. Refine the mesh until Q no longer changes${surfaceHint(atModes.filter((x) => x.n < lim.warn))}`);
  else {
    notes.push(`resonances: at least ${num(atModes[0]!.n, 2)} elements per local wavelength (${atModes[0]!.id}, ${hertz(top.f)})`);
    if (atModes.some(isSurface)) notes.push('resonances: waves in a thin gap between metals or in a thin metal film can be shorter than the mesh check assumes. Refine until Q no longer changes');
  }
  // material at the frequency of each mode
  const atLambda = (ctx as RunContext & { materialsAt?: (lambda: number, notes?: string[]) => RunContext['materials'] }).materialsAt;
  const refs = (spec.materials ?? []).filter((m) => (m as { ref?: string }).ref).map((m) => m.id);
  let own: Array<{ k: Cx } | null> = modes.map(() => null), dispersionError: string | null = null;
  if (atLambda && refs.length) try { own = modes.map((m) => atOwnFrequency(s, pml, C, m, (kc) => coeffs(mediaAt((x) => media({ ...ctx, materials: atLambda((2 * Math.PI) / x, []) }, 'emw', { wavelength: true }), kc), pol, k0))); } catch (e) { dispersionError = (e as Error).message; }
  const scalars: Solution['scalars'] = {}, fields: FieldData[] = [], U = pol === 'TM' ? 'Ez' : 'Hz', unit = pol === 'TM' ? 'V/m' : 'A/m', space = mesh.cells.type === 'tri6' ? 'H1P2' : 'H1P1';
  modes.forEach((m, b) => {
    scalars[`f_${b}`] = { value: m.f, unit: 'Hz' };
    scalars[`fIm_${b}`] = { value: m.fIm, unit: 'Hz' };
    if (m.Q !== null) { scalars[`Q_${b}`] = { value: m.Q, unit: '1' }; scalars[`linewidth_${b}`] = { value: 2 * m.fIm, unit: 'Hz' }; }
    if (m.qSpread !== null) scalars[`QSpread_${b}`] = { value: m.qSpread, unit: '1' };
    scalars[`pmlFraction_${b}`] = { value: m.layerShare, unit: '1' };
    const w = own[b];
    if (w) { scalars[`fDispersive_${b}`] = { value: (C0 * w.k[0]) / (2 * Math.PI), unit: 'Hz' }; const Q = qOf(w.k); if (Q !== null) scalars[`QDispersive_${b}`] = { value: Q, unit: '1' }; }
    // largest modulus outside the layer = 1, real and positive there
    let mx = 0, im = 0;
    for (let c = 0; c < nc; c++) if (md.mask[c] && !cell[c]) for (let a = 0; a < s.k; a++) { const i = mesh.cells.conn[s.k * c + a]!, v = m.x.re[i]! ** 2 + m.x.im[i]! ** 2; if (v > mx) { mx = v; im = i; } }
    const x = m.x; cscaleVec(x, cdiv([1, 0], [x.re[im]!, x.im[im]!]));
    fields.push({ ...FRESH, name: `${U}_re`, unit, space, components: 1, data: x.re, step: b }, { ...FRESH, name: `${U}_im`, unit, space, components: 1, data: x.im, step: b }, { ...FRESH, name: `${U}_abs`, unit, space, components: 1, data: Float64Array.from(x.re, (v, i) => Math.hypot(v, x.im[i]!)), step: b }, ...permittivityFields(md.epsRe, md.epsIm, md.mask, b));
  });
  notes.push(`resonances: ${modes.length} modes within ${hertz(reach, 3)} of the search frequency ${hertz(fs)}, numbered by frequency; ${r.dropped.length ? `${r.dropped.length} left out as modes of the absorbing layer: ${r.dropped.filter((m) => m.k[0] > 0).slice(0, 8).map((m) => `${hertz(m.f)} (Q ${m.Q === null ? 'none' : num(m.Q, 2)})`).join(', ')}${r.dropped.length > 8 ? ' and more' : ''}. A real resonance with a low Q (below about 10) can be among them when the layer is thin or weak: compare with a thicker layer` : 'no mode of the absorbing layer among them'}. Q = Re f / (2 Im f), loaded by radiation${md.epsIm.some((v) => v !== 0) ? ' and by the loss of the materials' : ''}. A round resonator gives each resonance twice (two standing waves)`);
  const stated = (spec.materials ?? []).length > refs.length, lack = 'Q lacks the change of the index with frequency: for a material with group index n_g it is about n_g / n times higher where the light is in that material';
  notes.push(`resonances: material values are those at the search frequency (vacuum wavelength ${num(C0 / fs * 1e6, 5)} um). ${own.some((w) => w) ? 'fDispersive and QDispersive contain the change of the library index with frequency (first order); f and Q hold the index. When fDispersive differs from f by more than you can accept, search again at fDispersive' : dispersionError ? `The change of the index with frequency could not be read: ${dispersionError}. ${lack}` : ''}${stated ? `${own.some((w) => w) || dispersionError ? '. ' : ''}For an index stated in the model as a constant, ${lack}; a resonance df away from the search frequency is off by about df (1 - n / n_g)` : ''}`);
  const qOff = own.flatMap((w, b) => { const Q = w && qOf(w.k), q0 = modes[b]!.Q; return Q && q0 && Math.abs(Q / q0 - 1) > Q_SPREAD_WARN ? [`${b} (Q ${num(q0)}, QDispersive ${num(Q)})`] : []; });
  if (qOff.length) notes.push(`resonances: use QDispersive. The library index changes with frequency, and Q alone is off by more than ${100 * Q_SPREAD_WARN} % for mode ${qOff.join(', ')}`);
  const moved = modes.flatMap((m, b) => (m.qSpread === null || m.qSpread > Q_SPREAD_WARN || m.Q === null ? [`${b} (${m.Q === null ? 'no decay found' : `Q ${num(m.Q)}`}, ${m.qChanged.map((v) => (v === null ? 'none' : num(v))).join(' and ')} with the layer changed)`] : []));
  if (moved.length) notes.push(`resonances: Q still depends on the absorbing layer for mode ${moved.join('; ')}. The layer was made stronger and was started farther out. Move the layer outward (half a wavelength or more from the resonator, more for high Q), make it thicker and its mesh finer, until QSpread is small`);
  else notes.push(`resonances: Q changes by at most ${num(100 * Math.max(...modes.map((m) => m.qSpread ?? 0)), 2)} % when the absorbing layer is made stronger or started farther out`);
  timer.stop('post');
  const sol = await makeSolution({
    mesh, spec, fields, steps: { kind: 'eigen', values: Float64Array.from(modes, (m) => m.f), unit: 'Hz', imag: Float64Array.from(modes, (m) => m.fIm) }, scalars,
    stats: { ...FRESH, dof: r.dof, nnz: s.pat.nnz, residual: Math.max(...modes.map((m) => m.residual)), solver: 'complex shift-invert block Arnoldi, supernodal LDL^T' }, timer,
  });
  attachMesh(sol, mesh);
  const out = sol as Solution & { wave2d: unknown; notes?: string[]; normalization?: string };
  out.wave2d = { kind: 'emw', polarization: pol, field: U, study: 'eigen', resonances: { modes: modes.map(({ x: _x, ...m }) => m), layerModes: r.dropped.map((m) => ({ f: m.f, fIm: m.fIm, layerShare: m.layerShare, move: m.move })) }, pml: { inner: pml.inner, outer: pml.outer } };
  out.notes = notes;
  out.normalization = 'resonances scaled to a largest modulus of 1 outside the absorbing layer (V/m for E_z, A/m for H_z), real and positive there; time convention exp(+j omega t), Im f > 0 is decay';
  return out;
}
