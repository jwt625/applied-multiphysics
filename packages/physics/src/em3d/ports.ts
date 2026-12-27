// SPDX-License-Identifier: GPL-3.0-or-later
// Ports of the driven 3D wave solver. A wave port expands the field on a flat section in modes that run into the domain,
// E_t = sum (a + b) e_m and n x H = sum (a - b) beta_m / (omega mu0) nu q_m with q = e_t + grad_t e_z (transverse
// electric and TEM modes: q = e; transverse magnetic: q = k^2 / beta^2 e), normalised to int nu e . q = 1. Rectangular
// guide and coaxial line: closed forms. Numeric: the eigenproblem of J.-F. Lee, D.-K. Sun and Z. J. Cendes, IEEE Trans.
// Microw. Theory Tech. 39, 1262 (1991) on the triangles of the port, unknowns e_t (edge elements, the trace of the 3D
// ones) and e_z = E_z / (j beta) (nodal), pencil K x = -beta^2 B x. Lumped port: a sheet of surface impedance
// Z0 int e1^2 with a source, e1 = field of 1 V across it. S parameters are power waves in the unconjugated product, so S
// is symmetric for reciprocal media, also with loss.

import { buildElementPattern, elementSlots, analyze } from '@amp/core/la/sparse';
import { complexShiftInvert } from '../wave2d/arnoldi-complex.ts';
import type { Csr } from '../common/scalar.ts';
import { TRI_EDGES, h1Basis, evalVector, gradOf, ndBasis, curlOf, pairIndex } from '@amp/core/fem/hcurl';
import { cabs, cdiv, cmul, cscale, csqrtOut, type Cx, type Faces } from './elements.ts';
import { cvec, dotT, type CVec, type DrivenSolver, type Sheet } from './solver.ts';

export interface Channel {
  /** index into the columns of the port; source strength per unit power wave; reading b = read (v^T x) - a */
  col: number; src: Cx; read: Cx; beta: Cx | null; label: string;
}
export interface PortModel { id: string; facets: readonly number[]; sheet: Sheet; V: CVec[]; K: Cx[][]; channels: Channel[]; /** reference impedance, ohm (TEM of a coaxial line, lumped port) */ Z0?: number; notes: string[] }

export interface PortFrame { facets: readonly number[]; normal: number[]; u: number[]; v: number[]; lo: [number, number]; hi: [number, number]; origin: number[]; area: number; nodes: number[] }
export interface PortMedium { eps: Cx; mu: number }

const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** Plane, in-plane axes and extent of a flat port. */
export function portFrame(s: DrivenSolver, id: string, facets: readonly number[]): PortFrame {
  if (!facets.length) throw new Error(`port '${id}': no faces in its selection`);
  const F = s.faces, nd = s.mesh.nodes, nodes = new Set<number>();
  let area = 0; const n0 = Array.from(F.at(facets[0]!).n.subarray(0, 3));
  for (const f of facets) {
    const E = F.at(f);
    for (let q = 0; q < E.nq; q++) { area += E.w[q]!; if (Math.abs(Math.abs(dot(E.n.subarray(3 * q, 3 * q + 3), n0)) - 1) > 1e-6) throw new Error(`port '${id}': its faces do not lie in one plane`); }
    for (const v of F.vertices(f)) nodes.add(v);
  }
  // in-plane axes: global axes where the plane allows it
  const ax = [0, 1, 2].reduce((m, d) => (Math.abs(n0[d]!) > Math.abs(n0[m]!) ? d : m), 0), pick = [0, 1, 2].filter((d) => d !== ax);
  const u = [0, 0, 0]; u[pick[0]!] = 1; const c = dot(u, n0); for (let d = 0; d < 3; d++) u[d]! -= c * n0[d]!;
  const l = Math.hypot(...u); for (let d = 0; d < 3; d++) u[d]! /= l;
  const v = [n0[1]! * u[2]! - n0[2]! * u[1]!, n0[2]! * u[0]! - n0[0]! * u[2]!, n0[0]! * u[1]! - n0[1]! * u[0]!];
  if (v[pick[1]!]! < 0) for (let d = 0; d < 3; d++) v[d] = -v[d]!;
  const list = [...nodes], origin = Array.from(nd.subarray(3 * list[0]!, 3 * list[0]! + 3));
  const lo: [number, number] = [Infinity, Infinity], hi: [number, number] = [-Infinity, -Infinity];
  for (const n of list) { const p = [0, 1, 2].map((d) => nd[3 * n + d]! - origin[d]!), a = dot(p, u), b = dot(p, v); lo[0] = Math.min(lo[0], a); hi[0] = Math.max(hi[0], a); lo[1] = Math.min(lo[1], b); hi[1] = Math.max(hi[1], b); }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1]);
  for (const n of list) { const p = [0, 1, 2].map((d) => nd[3 * n + d]! - origin[d]!); if (Math.abs(dot(p, n0)) > 1e-6 * span) throw new Error(`port '${id}': its faces do not lie in one plane`); }
  return { facets, normal: n0, u, v, lo, hi, origin, area, nodes: list };
}

/** The one medium behind a port, or an error for a port that needs it homogeneous. */
export function portMedium(s: DrivenSolver, id: string, facets: readonly number[], md: { epsRe: Float64Array; epsIm: Float64Array; mu: Float64Array }, kind: string): PortMedium {
  let m: PortMedium | null = null;
  for (const f of facets) {
    const c = s.faces.cellsOf(f, s.mask);
    if (c.length !== 1) throw new Error(`port '${id}': a wave port lies on the outer boundary of the solved domains; this selection has faces ${c.length ? 'inside them' : 'away from them'}`);
    const t = c[0]!;
    if (!m) m = { eps: [md.epsRe[t]!, md.epsIm[t]!], mu: md.mu[t]! };
    else if (md.epsRe[t] !== m.eps[0] || md.epsIm[t] !== m.eps[1] || md.mu[t] !== m.mu) throw new Error(`port '${id}': a ${kind} port needs one material on its section; use mode: numeric for a section with several materials`);
  }
  return m!;
}

/** Edges of the outline of the port that carry no conducting wall. */
function openOutline(s: DrivenSolver, facets: readonly number[], wall: (e: number) => boolean): number {
  const n = new Map<number, number>();
  for (const f of facets) { const v = s.faces.vertices(f); for (const [i, j] of TRI_EDGES as [number, number][]) { const e = s.hm.edgeIndex(v[i]!, v[j]!)!; n.set(e, (n.get(e) ?? 0) + 1); } }
  let open = 0;
  for (const [e, c] of n) if (c === 1 && !wall(e)) open++;
  return open;
}

/** int W . e over the port for a real vector field e(x, y, z). */
export function faceVector(s: DrivenSolver, facets: readonly number[], e: (x: ArrayLike<number>, out: Float64Array) => void): CVec {
  const v = cvec(s.pat.n), F: Faces = s.faces, o = new Float64Array(3);
  for (const f of facets) {
    const dofs = s.space.faceDofs(F.vertices(f)), E = F.at(f);
    for (let q = 0; q < E.nq; q++) {
      e(E.x.subarray(3 * q, 3 * q + 3), o);
      for (let i = 0; i < E.nb; i++) { const a = s.map[dofs[i]!]!; if (a >= 0) v.re[a]! += E.w[q]! * dot(E.N.subarray(3 * (q * E.nb + i), 3 * (q * E.nb + i) + 3), o); }
    }
  }
  return v;
}

const propagating = (beta: Cx): boolean => beta[0] > 0 && Math.abs(beta[1]) < beta[0];
/** Source and reading of a mode with unit int nu e q: power wave = field amplitude times sqrt(beta / (2 omega mu0)). */
const waveChannel = (col: number, beta: Cx, adm: Cx, wmu: number, label: string): Channel => {
  // adm = admittance term of the mode (j beta for q = e, j k^2 / beta for a transverse magnetic mode)
  const y = cdiv(adm, [0, 2 * wmu]), read = csqrtOut(y);
  return { col, src: cdiv(cscale(adm, 2), read), read, beta, label };
};

export interface RectMode { te: boolean; m: number; n: number }
/** Modes of a rectangle A x B in the order of their cut-off, transverse electric first where they coincide. */
export function rectModes(A: number, B: number, count: number): RectMode[] {
  const out: Array<RectMode & { kc: number }> = [], N = 2 + Math.ceil(Math.sqrt(count) * 2 * Math.max(1, Math.sqrt(A / B)));
  for (let m = 0; m <= N; m++) for (let n = 0; n <= N; n++) {
    if (m + n === 0) continue;
    const kc = Math.hypot(m / A, n / B);
    out.push({ te: true, m, n, kc }); if (m > 0 && n > 0) out.push({ te: false, m, n, kc });
  }
  return out.sort((a, b) => a.kc - b.kc || Number(b.te) - Number(a.te)).slice(0, count);
}

export function rectangularPort(s: DrivenSolver, id: string, F: PortFrame, md: PortMedium, k0: number, wmu: number, nModes: number, wall: (e: number) => boolean): PortModel {
  const U = F.hi[0] - F.lo[0], W = F.hi[1] - F.lo[1];
  if (Math.abs(F.area / (U * W) - 1) > 1e-6) throw new Error(`port '${id}': its section is not a rectangle; use mode: numeric`);
  const open = openOutline(s, F.facets, wall);
  if (open) throw new Error(`port '${id}': a rectangular guide port needs conducting walls (pec or impedance) all around it; ${open} edges of its outline have none. Use mode: numeric for a section cut by a symmetry plane`);
  // m counts along the wide side
  const wide = U >= W, A = wide ? U : W, B = wide ? W : U, [au, av] = wide ? [F.u, F.v] : [F.v, F.u], a0 = wide ? F.lo[0] : F.lo[1], b0 = wide ? F.lo[1] : F.lo[0];
  const k2 = cscale(md.eps, k0 * k0 * md.mu);
  const list = rectModes(A, B, Math.max(nModes, ABSORBED_MODES)), nu = 1 / md.mu;
  const betas = list.map((q) => { const kc2 = (q.m * Math.PI / A) ** 2 + (q.n * Math.PI / B) ** 2; return csqrtOut([k2[0] - kc2, k2[1]]); });
  const beta0 = cabs(betas[0]!) > 0 ? betas[0]! : ([k0, 0] as Cx);
  // the sheet absorbs with the constant of the first mode where it propagates, else with the plane-wave constant
  const g0: Cx = propagating(beta0) ? cmul([0, nu], beta0) : cmul([0, nu], csqrtOut(k2));
  const V: CVec[] = [], K: Cx[][] = [], channels: Channel[] = [], notes: string[] = [];
  list.forEach((q, i) => {
    const kx = (q.m * Math.PI) / A, ky = (q.n * Math.PI) / B, [ca, cb] = q.te ? [ky, -kx] : [kx, ky];
    // int e^2: products of sin^2 / cos^2 averages
    const ma = (z: number, cos: boolean) => (z === 0 ? (cos ? 1 : 0) : 0.5);
    const S = A * B * (ca * ca * ma(q.m, true) * ma(q.n, false) + cb * cb * ma(q.m, false) * ma(q.n, true)), h = Math.sqrt(nu / S);
    const sign = q.te && q.n === 0 ? -1 : 1;   // the first mode points along +axis of the narrow side
    V.push(faceVector(s, F.facets, (x, o) => {
      const p = [x[0]! - F.origin[0]!, x[1]! - F.origin[1]!, x[2]! - F.origin[2]!], a = dot(p, au) - a0, b = dot(p, av) - b0;
      const ea = sign * h * ca * Math.cos(kx * a) * Math.sin(ky * b), eb = sign * h * cb * Math.sin(kx * a) * Math.cos(ky * b);
      for (let d = 0; d < 3; d++) o[d] = ea * au[d]! + eb * av[d]!;
    }));
    const beta = betas[i]!;
    if (cabs(beta) < 1e-6 * k0) throw new Error(`port '${id}': the frequency is the cut-off frequency of the ${q.te ? 'TE' : 'TM'}${q.m}${q.n} mode; change it slightly`);
    const adm: Cx = q.te ? cmul([0, 1], beta) : cdiv(cmul([0, 1], k2), beta);
    const row: Cx[] = Array.from({ length: list.length }, () => [0, 0]);
    // the normalised column carries nu, so the sheet acts on it as g0 / nu
    row[i] = [adm[0] - g0[0] / nu, adm[1] - g0[1] / nu];
    K.push(row);
    if (i < nModes && propagating(beta)) channels.push(waveChannel(i, beta, adm, wmu, `${q.te ? 'TE' : 'TM'}${q.m}${q.n}`));
    else if (i >= nModes && propagating(beta)) notes.push(`port '${id}': the ${q.te ? 'TE' : 'TM'}${q.m}${q.n} mode also propagates at this frequency; it is absorbed and not reported (raise nModes to see it)`);
  });
  if (!channels.length) throw new Error(`port '${id}': no mode propagates at this frequency; the first cut-off of a ${(A * 1e3).toPrecision(4)} mm wide guide with this filling is ${((299792458 / (2 * A)) / Math.sqrt(md.eps[0] * md.mu) / 1e9).toPrecision(5)} GHz`);
  return { id, facets: F.facets, sheet: { facets: F.facets, gamma: () => g0 }, V, K, channels, notes };
}
/** Modes of a rectangular port that get their exact admittance, decaying ones included. */
export const ABSORBED_MODES = 10;

/** Centre and radii of an annular port. */
export function annulus(s: DrivenSolver, id: string, F: PortFrame): { c: number[]; a: number; b: number } {
  const c = [0, 0, 0], nd = s.mesh.nodes;
  for (const f of F.facets) { const E = s.faces.at(f); for (let q = 0; q < E.nq; q++) for (let d = 0; d < 3; d++) c[d]! += (E.w[q]! * E.x[3 * q + d]!) / F.area; }
  let a = Infinity, b = 0;
  for (const n of F.nodes) { const r = Math.hypot(nd[3 * n]! - c[0]!, nd[3 * n + 1]! - c[1]!, nd[3 * n + 2]! - c[2]!); a = Math.min(a, r); b = Math.max(b, r); }
  if (!(a > 0.02 * b) || Math.abs(F.area / (Math.PI * (b * b - a * a)) - 1) > 0.05) throw new Error(`port '${id}': its section is not a full circular ring (outer radius ${b.toExponential(3)} m, inner ${a.toExponential(3)} m); use mode: numeric`);
  return { c, a, b };
}

export function coaxialPort(s: DrivenSolver, id: string, F: PortFrame, md: PortMedium, k0: number, wmu: number, wall: (e: number) => boolean): PortModel {
  const { c, a, b } = annulus(s, id, F);
  const open = openOutline(s, F.facets, wall);
  if (open) throw new Error(`port '${id}': a coaxial port needs conducting surfaces (pec or impedance) on both circles; ${open} edges have none`);
  const nu = 1 / md.mu, k = csqrtOut(cscale(md.eps, k0 * k0 * md.mu)), L = Math.log(b / a), h = Math.sqrt(nu / (2 * Math.PI * L));
  const V = [faceVector(s, F.facets, (x, o) => { const r2 = (x[0]! - c[0]!) ** 2 + (x[1]! - c[1]!) ** 2 + (x[2]! - c[2]!) ** 2; for (let d = 0; d < 3; d++) o[d] = (h * (x[d]! - c[d]!)) / r2; })];
  const adm = cmul([0, 1], k), g0 = cscale(adm, nu), notes: string[] = [];
  const fTe11 = 299792458 / (Math.PI * (a + b) * Math.sqrt(md.eps[0] * md.mu)), f = (k0 * 299792458) / (2 * Math.PI);
  if (f > fTe11) notes.push(`warning: port '${id}': above about ${(fTe11 / 1e9).toPrecision(3)} GHz (one wavelength around the mean circle) the coaxial line carries further modes, which this port only absorbs in part`);
  const eta = 376.730313412 * Math.sqrt(md.mu / md.eps[0]);
  return { id, facets: F.facets, sheet: { facets: F.facets, gamma: () => g0 }, V, K: [[[0, 0]]], channels: [waveChannel(0, k, adm, wmu, 'TEM')], Z0: (eta * L) / (2 * Math.PI), notes };
}

/** Lumped port across a gap: e1 = field of 1 V along `dir`, or radially between two circles. */
export function lumpedPort(s: DrivenSolver, id: string, facets: readonly number[], dir: number[] | 'radial', Z0: number, wmu: number): PortModel {
  const F = s.faces, nd = s.mesh.nodes;
  let e1: (x: ArrayLike<number>, o: Float64Array) => void;
  if (dir === 'radial') {
    const Fr = portFrame(s, id, facets), { c, a, b } = annulus(s, id, Fr), L = Math.log(b / a);
    e1 = (x, o) => { const r2 = (x[0]! - c[0]!) ** 2 + (x[1]! - c[1]!) ** 2 + (x[2]! - c[2]!) ** 2; for (let d = 0; d < 3; d++) o[d] = (x[d]! - c[d]!) / (r2 * L); };
  } else {
    let lo = Infinity, hi = -Infinity;
    for (const f of facets) for (const v of F.vertices(f)) { const p = dot(nd.subarray(3 * v, 3 * v + 3), dir); lo = Math.min(lo, p); hi = Math.max(hi, p); }
    if (!(hi > lo)) throw new Error(`port '${id}': its faces have no extent along the stated direction`);
    const l = hi - lo;
    for (const f of facets) { const E = F.at(f); for (let q = 0; q < E.nq; q++) if (Math.abs(dot(E.n.subarray(3 * q, 3 * q + 3), dir)) > 1e-6) throw new Error(`port '${id}': the voltage direction must lie in its faces`); }
    e1 = (_x, o) => { for (let d = 0; d < 3; d++) o[d] = dir[d]! / l; };
  }
  let N = 0; const o = new Float64Array(3);
  for (const f of facets) { const E = F.at(f); for (let q = 0; q < E.nq; q++) { e1(E.x.subarray(3 * q, 3 * q + 3), o); N += E.w[q]! * dot(o, o); } }
  const gamma: Cx = [0, wmu / (Z0 * N)], r = 1 / Math.sqrt(2 * Z0);
  return { id, facets, sheet: { facets, gamma: () => gamma }, V: [faceVector(s, facets, e1)], K: [[[0, 0]]], channels: [{ col: 0, src: [0, (2 * gamma[1]) / r], read: [r / N, 0], beta: null, label: 'lumped' }], Z0, notes: [] };
}

/** Port with modes computed on its own triangles. */
export function numericPort(s: DrivenSolver, id: string, F: PortFrame, md: { epsRe: Float64Array; epsIm: Float64Array; mu: Float64Array }, k0: number, wmu: number, nModes: number, wall: (e: number) => boolean, neff?: number, signal?: AbortSignal): PortModel {
  const E = s.faces, order = s.order, cellOf = new Map<number, number>();
  for (const f of F.facets) { const c = E.cellsOf(f, s.mask); if (c.length !== 1) throw new Error(`port '${id}': a wave port lies on the outer boundary of the solved domains; this selection has faces ${c.length ? 'inside them' : 'away from them'}`); cellOf.set(f, c[0]!); }
  // local numbering: edge unknowns, then nodal ones (vertices, and edge bubbles at order 2)
  const loc = new Map<number, number>(), glob: number[] = [], nod = new Map<string, number>();
  const wallNode = new Set<number>(), H = h1Basis(order, 3) as unknown[], GH = H.map((h) => gradOf(h)), nh = H.length, nb = E.nb, k = nb + nh;
  const edgeOf = (v: readonly number[], l: number) => { const [i, j] = TRI_EDGES[l] as [number, number]; return s.hm.edgeIndex(v[i]!, v[j]!)!; };
  const wallDof = new Set<number>();
  for (const f of F.facets) {
    const v = E.vertices(f), d = s.space.faceDofs(v);
    for (let l = 0; l < 3; l++) { const e = edgeOf(v, l); if (wall(e)) { const [i, j] = TRI_EDGES[l] as [number, number]; wallNode.add(v[i]!); wallNode.add(v[j]!); wallDof.add(d[l]!); if (order === 2) wallDof.add(d[3 + l]!); } }
  }
  const el = new Int32Array(k * F.facets.length);
  let n = 1;   // unknown 0 collects everything held at zero and is decoupled below
  F.facets.forEach((f, c) => {
    const v = E.vertices(f), d = s.space.faceDofs(v);
    for (let i = 0; i < nb; i++) { const g = d[i]!; let a = 0; if (s.map[g]! >= 0 && !wallDof.has(g)) { a = loc.get(g) ?? 0; if (!a) { a = n++; loc.set(g, a); glob[a] = g; } } el[k * c + i] = a; }
    for (let i = 0; i < nh; i++) {
      const key = i < 3 ? `v${v[i]}` : `e${edgeOf(v, i - 3)}`, held = i < 3 ? wallNode.has(v[i]!) || s.fixedNode[v[i]!] === 1 : wall(edgeOf(v, i - 3));
      let a = 0; if (!held) { a = nod.get(key) ?? 0; if (!a) { a = n++; nod.set(key, a); } } el[k * c + nb + i] = a;
    }
  });
  const pat = buildElementPattern(n, el, k) as Csr, slots = elementSlots(pat, el, k) as Int32Array;
  const K = cvec(pat.nnz), B = cvec(pat.nnz), Mnu = cvec(pat.nnz);
  let emax = 0;
  const gh = new Float64Array(3);
  F.facets.forEach((f, c) => {
    const t = cellOf.get(f)!, nu = 1 / md.mu[t]!, er = md.epsRe[t]!, ei = md.epsIm[t]!; emax = Math.max(emax, er * md.mu[t]!);
    E.at(f);
    for (let q = 0; q < E.nq; q++) {
      const w = E.w[q]!, L = E.L.subarray(3 * q, 3 * q + 3), G = E.G.subarray(9 * q, 9 * q + 9), nn = E.n.subarray(3 * q, 3 * q + 3);
      const curl = surfaceCurls(order, L, G, nn);
      const P: Float64Array[] = [], z: number[] = [];   // vector part (edge field or nodal gradient), scalar value
      for (let i = 0; i < nb; i++) { P.push(E.N.slice(3 * (q * nb + i), 3 * (q * nb + i) + 3)); z.push(0); }
      for (let i = 0; i < nh; i++) { evalVector(GH[i], L, G, 3, gh); P.push(gh.slice()); let val = 0; for (const [co, al] of H[i] as Array<[number, number[]]>) { let x = co; al.forEach((p, m) => { x *= L[m]! ** p; }); val += x; } z.push(val); }
      for (let i = 0; i < k; i++) { const a = el[k * c + i]!; if (!a) continue; for (let j = 0; j < k; j++) {
        if (!el[k * c + j]!) continue;
        const at = slots[k * k * c + k * i + j]!, m = dot(P[i]!, P[j]!) * w, zz = z[i]! * z[j]! * w;
        B.re[at]! += nu * m - k0 * k0 * er * zz; B.im[at]! -= k0 * k0 * ei * zz;
        if (i < nb && j < nb) { K.re[at]! += nu * w * curl[i]! * curl[j]! - k0 * k0 * er * m; K.im[at]! -= k0 * k0 * ei * m; Mnu.re[at]! += nu * m; }
      } }
    }
  });
  for (let q = pat.rowptr[0]!; q < pat.rowptr[1]!; q++) if (pat.colidx[q] === 0) { K.re[q] = k0 * k0 * 1e6; B.re[q] = 1; }
  const guess = neff !== undefined ? neff * neff : 1.02 * emax, sigma = -k0 * k0 * guess;
  const r = complexShiftInvert({ pat, sym: analyze(pat), K, M: B }, { sigma, nWant: nModes + 3, tol: 1e-10, ...(signal ? { signal } : {}) });
  const found = r.pairs.map((p) => ({ beta: csqrtOut([-p.lambda[0], -p.lambda[1]]), x: p.x, res: p.residual })).filter((p) => p.res < 1e-6)
    .sort((a, b) => (neff !== undefined ? Math.abs(a.beta[0] / k0 - neff) - Math.abs(b.beta[0] / k0 - neff) : b.beta[0] - a.beta[0]));
  const modes = found.filter((m) => propagating(m.beta)).slice(0, nModes);
  if (!modes.length) throw new Error(`port '${id}': no propagating mode was found on its section at this frequency`);
  const notes: string[] = [];
  if (modes.length < nModes) notes.push(`port '${id}': ${modes.length} of the ${nModes} modes asked for propagate`);
  const mul = (A: CVec, x: CVec): CVec => { const y = cvec(n); for (let i = 1; i < n; i++) for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) { const j = pat.colidx[q]!; if (!j) continue; const t = cmul([A.re[q]!, A.im[q]!], [x.re[j]!, x.im[j]!]); y.re[i]! += t[0]; y.im[i]! += t[1]; } return y; };
  const toFree = (y: CVec, c: Cx): CVec => { const v = cvec(s.pat.n); for (const [g, a] of loc) { const t = cmul(c, [y.re[a]!, y.im[a]!]), i = s.map[g]!; v.re[i] = t[0]; v.im[i] = t[1]; } return v; };
  const edgeOnly = (x: CVec): CVec => { const y = cvec(n); for (const a of loc.values()) { y.re[a] = x.re[a]!; y.im[a] = x.im[a]!; } return y; };
  // sign: the field component with the largest mean square is positive on average (weight |e|^2)
  for (const m of modes) {
    const sq = [0, 0, 0], sum: Cx[] = [[0, 0], [0, 0], [0, 0]];
    F.facets.forEach((f, c) => { E.at(f); for (let q = 0; q < E.nq; q++) { const e: Cx[] = [[0, 0], [0, 0], [0, 0]]; for (let i = 0; i < nb; i++) { const a = el[k * c + i]!; if (a) for (let d = 0; d < 3; d++) { const N = E.N[3 * (q * nb + i) + d]!; e[d]![0] += N * m.x.re[a]!; e[d]![1] += N * m.x.im[a]!; } }
      const a2 = e.reduce((p, z) => p + z[0] ** 2 + z[1] ** 2, 0); for (let d = 0; d < 3; d++) { sq[d]! += E.w[q]! * (e[d]![0] ** 2 + e[d]![1] ** 2); sum[d]![0] += E.w[q]! * a2 * e[d]![0]; } } });
    const d = sq.indexOf(Math.max(...sq)); if (sum[d]![0] < 0) for (let i = 0; i < n; i++) { m.x.re[i] = -m.x.re[i]!; m.x.im[i] = -m.x.im[i]!; }
  }
  const beta0 = modes[0]!.beta, g0 = cmul([0, 1], beta0), M = modes.length;
  const e = modes.map((m) => edgeOnly(m.x)), Me = e.map((x) => mul(Mnu, x)), q = modes.map((m) => mul(B, m.x));
  const V = [...q.map((y) => toFree(y, [1, 0])), ...Me.map((y) => toFree(y, g0))];
  const Kd: Cx[][] = Array.from({ length: 2 * M }, () => Array.from({ length: 2 * M }, () => [0, 0] as Cx));
  for (let a = 0; a < M; a++) {
    for (let b = 0; b < M; b++) Kd[a]![b] = cmul(g0, dotT(e[a]!, Me[b]!));
    const jb = cmul([0, 1], modes[a]!.beta); Kd[a]![a] = [Kd[a]![a]![0] + jb[0], Kd[a]![a]![1] + jb[1]];
    Kd[a]![M + a] = [-1, 0]; Kd[M + a]![a] = [-1, 0];
  }
  const nuOf = (f: number) => 1 / md.mu[cellOf.get(f)!]!;
  return { id, facets: F.facets, sheet: { facets: F.facets, gamma: (f) => cscale(g0, nuOf(f)) }, V, K: Kd, channels: modes.map((m, i) => waveChannel(i, m.beta, cmul([0, 1], m.beta), wmu, `mode ${i}`)), notes };
}

/** Scalar curl (n . curl) of the edge basis of a triangle at one point: d(l_i^p ..) products of the surface gradients. */
function surfaceCurls(order: 1 | 2, L: ArrayLike<number>, G: ArrayLike<number>, n: ArrayLike<number>): number[] {
  const g = (i: number) => [G[3 * i]!, G[3 * i + 1]!, G[3 * i + 2]!];
  const X = (i: number, j: number) => { const a = g(i), b = g(j); return n[0]! * (a[1]! * b[2]! - a[2]! * b[1]!) + n[1]! * (a[2]! * b[0]! - a[0]! * b[2]!) + n[2]! * (a[0]! * b[1]! - a[1]! * b[0]!); };
  return curlTerms(order).map((fn) => { let s = 0; for (const [c, al, i, j] of fn) { let v = c; al.forEach((p, m) => { v *= L[m]! ** p; }); s += v * X(i, j); } return s; });
}
const curlCache = new Map<number, Array<Array<[number, number[], number, number]>>>();
function curlTerms(order: 1 | 2): Array<Array<[number, number[], number, number]>> {
  let t = curlCache.get(order);
  if (!t) { const { pairs } = pairIndex(3) as { pairs: number[][] }; t = (ndBasis(order, 3) as unknown[]).map((f) => (curlOf(f, 3) as Array<[number, number[], number]>).map(([c, a, p]) => [c, a, pairs[p]![0]!, pairs[p]![1]!])); curlCache.set(order, t); }
  return t;
}
