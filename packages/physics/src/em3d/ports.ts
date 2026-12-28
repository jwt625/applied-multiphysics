// SPDX-License-Identifier: GPL-3.0-or-later
// Ports of the driven 3D wave solver. A wave port expands the field on a flat section in modes that run into the domain,
// E_t = sum (a + b) e_m and n x H = sum (a - b) beta_m / (omega mu0) nu q_m with q = e_t + grad_t e_z (transverse
// electric and TEM modes: q = e; transverse magnetic: q = k^2 / beta^2 e), normalised to int nu e . q = 1. Rectangular
// guide and coaxial line: closed forms. Numeric: the eigenproblem of J.-F. Lee, D.-K. Sun and Z. J. Cendes, IEEE Trans.
// Microw. Theory Tech. 39, 1262 (1991) on the triangles of the port, unknowns e_t (edge elements, the trace of the 3D
// ones) and e_z = E_z / (j beta) (nodal), pencil K x = -beta^2 B x. Lumped port: a sheet of surface impedance
// Z0 int e1^2 with a source, e1 = field of 1 V across it. A lumped port of two gaps on both sides of one conductor: one
// voltage, from that conductor outwards in both, and the sum of the two currents; the same sheet lies in both gaps, so each
// gap alone has Z0 (int e1^2 over both) / (int e1^2 over it), 2 Z0 for equal gaps. S parameters are power waves in the unconjugated product, so S
// is symmetric for reciprocal media, also with loss. A line port (coaxial, or numeric with a voltage path between two
// conductors) also has a line impedance Zc = V^2 / (2 p), V = integral of the mode field along the path, p = its power in
// the same product; with a stated Z0 the solved S is converted to it (`toReference`), the fields stay those of a line that
// goes on without reflection.

import { buildElementPattern, elementSlots, analyze } from '@amp/core/la/sparse';
import { complexShiftInvert } from '../wave2d/arnoldi-complex.ts';
import type { Csr } from '../common/scalar.ts';
import { TRI_EDGES, h1Basis, evalVector, gradOf, ndBasis, curlOf, pairIndex } from '@amp/core/fem/hcurl';
import { cabs, cdiv, cmul, cscale, csqrtOut, type Cx, type Faces } from './elements.ts';
import { CMat, cluFactor, cluSolve } from '@amp/core/la/dense';
import { cvec, dotT, type CVec, type DrivenSolver, type Sheet } from './solver.ts';
import { CUT_WARN, cutError, type OpenEdge } from './layer-ports.ts';

export interface Channel {
  /** index into the columns of the port; source strength per unit power wave; reading b = read (v^T x) - a */
  col: number; src: Cx; read: Cx; beta: Cx | null; label: string;
  /** line impedance of the mode, ohm (power and voltage) */
  Zc?: Cx;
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

/** beta of a mode from beta^2: a decaying one must decay into the port, also where the mesh turns two close ones into a complex pair. */
const outward = (z: Cx): Cx => { const b = csqrtOut(z); return b[1] > b[0] ? [-b[0], -b[1]] : b; };
export const propagating = (beta: Cx): boolean => beta[0] > 0 && Math.abs(beta[1]) < beta[0];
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
  if (!channels.length && !(md.eps[0] * md.mu > 0)) throw new Error(`port '${id}': no mode propagates through its section: the filling has a permittivity of ${md.eps[0].toPrecision(3)}, not above zero`);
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
  if (!(md.eps[0] * md.mu > 0)) throw new Error(`port '${id}': no mode propagates through its section: the filling has a permittivity of ${md.eps[0].toPrecision(3)}, not above zero`);
  const open = openOutline(s, F.facets, wall);
  if (open) throw new Error(`port '${id}': a coaxial port needs conducting surfaces (pec or impedance) on both circles; ${open} edges have none`);
  const nu = 1 / md.mu, k = csqrtOut(cscale(md.eps, k0 * k0 * md.mu)), L = Math.log(b / a), h = Math.sqrt(nu / (2 * Math.PI * L));
  const V = [faceVector(s, F.facets, (x, o) => { const r2 = (x[0]! - c[0]!) ** 2 + (x[1]! - c[1]!) ** 2 + (x[2]! - c[2]!) ** 2; for (let d = 0; d < 3; d++) o[d] = (h * (x[d]! - c[d]!)) / r2; })];
  const adm = cmul([0, 1], k), g0 = cscale(adm, nu), notes: string[] = [];
  const fTe11 = 299792458 / (Math.PI * (a + b) * Math.sqrt(md.eps[0] * md.mu)), f = (k0 * 299792458) / (2 * Math.PI);
  if (f > fTe11) notes.push(`warning: port '${id}': above about ${(fTe11 / 1e9).toPrecision(3)} GHz (one wavelength around the mean circle) the coaxial line carries further modes, which this port only absorbs in part`);
  return { id, facets: F.facets, sheet: { facets: F.facets, gamma: () => g0 }, V, K: [[[0, 0]]], channels: [{ ...waveChannel(0, k, adm, wmu, 'TEM'), Zc: cdiv([(wmu * md.mu * L) / (2 * Math.PI), 0], k) }], notes };
}

/** Restricts the sheet of a port to a flat convex polygon inside its faces; returns the faces that hold a part of it. */
function cutToOutline(s: DrivenSolver, id: string, facets: readonly number[], outline: readonly number[][]): number[] {
  const F = s.faces, nd = s.mesh.nodes, sub = (a: ArrayLike<number>, b: ArrayLike<number>) => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!], cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
  const o = outline[0]!, m = outline.length, N = [0, 0, 0];
  for (let i = 1; i + 1 < m; i++) cross(sub(outline[i]!, o), sub(outline[i + 1]!, o)).forEach((v, d) => { N[d]! += v / 2; });
  const area = Math.hypot(...N), n = N.map((v) => v / area), size = Math.max(...outline.map((p) => Math.hypot(...sub(p, o))));
  if (!(area > 1e-9 * size * size)) throw new Error(`port '${id}': the corners of its outline enclose no area`);
  // convex and without a crossing: every corner lies on the inner side of every edge
  for (let i = 0; i < m; i++) { const a = outline[i]!, e = sub(outline[(i + 1) % m]!, a); for (const p of outline) { const r = sub(p, a); if (Math.abs(dot(r, n)) > 1e-6 * size) throw new Error(`port '${id}': the corners of its outline do not lie in one plane`); if (dot(cross(e, r), n) < -1e-9 * size * size) throw new Error(`port '${id}': its outline must be convex, with the corners listed in order around it`); } }
  const kept: number[] = []; let got = 0;
  for (const f of facets) {
    const P = F.vertices(f).map((v) => nd.subarray(3 * v, 3 * v + 3)), u = sub(P[1]!, P[0]!), v = sub(P[2]!, P[0]!), uu = dot(u, u), vv = dot(v, v), uv = dot(u, v), det = uu * vv - uv * uv;
    if (P.some((p) => Math.abs(dot(sub(p, o), n)) > 1e-6 * size)) continue;
    let poly = outline.map((p) => { const r = sub(p, P[0]!), a = dot(r, u), b = dot(r, v); return [(vv * a - uv * b) / det, (uu * b - uv * a) / det]; });
    for (const g of [(p: number[]) => p[0]!, (p: number[]) => p[1]!, (p: number[]) => 1 - p[0]! - p[1]!]) {
      const out: number[][] = [];
      poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]!, gp = g(p), gq = g(q); if (gp >= 0) out.push(p); if ((gp > 0 && gq < 0) || (gp < 0 && gq > 0)) { const t = gp / (gp - gq); out.push([p[0]! + t * (q[0]! - p[0]!), p[1]! + t * (q[1]! - p[1]!)]); } });
      poly = out;
    }
    let part = 0; for (let i = 1; i + 1 < poly.length; i++) { const [a, b, c] = [poly[0]!, poly[i]!, poly[i + 1]!]; part += Math.abs((b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!)); }   // share of the face
    if (part < 1e-9) continue;
    F.cut(f, poly); kept.push(f); const E = F.at(f); for (let q = 0; q < E.nq; q++) got += E.w[q]!;
  }
  if (Math.abs(got / area - 1) > 1e-6) throw new Error(`port '${id}': its outline leaves the selected faces (they hold ${(100 * got / area).toPrecision(3)}% of it); keep the outline inside them`);
  return kept;
}

/** Faces of a port in groups that lie apart along `dir`, from low to high, with their extents. */
function gapsAlong(s: DrivenSolver, facets: readonly number[], dir: number[]): Array<{ facets: number[]; lo: number; hi: number }> {
  const nd = s.mesh.nodes, out: Array<{ facets: number[]; lo: number; hi: number }> = [];
  const list = facets.map((f) => { const p = s.faces.vertices(f).map((v) => dot(nd.subarray(3 * v, 3 * v + 3), dir)); return { f, lo: Math.min(...p), hi: Math.max(...p) }; }).sort((a, b) => a.lo - b.lo);
  const tol = 1e-6 * (list.reduce((m, x) => Math.max(m, x.hi), -Infinity) - list[0]!.lo);
  for (const x of list) { const g = out.at(-1); if (g && x.lo <= g.hi + tol) { g.facets.push(x.f); g.hi = Math.max(g.hi, x.hi); } else out.push({ facets: [x.f], lo: x.lo, hi: x.hi }); }
  return out;
}

/** Do nodes a and b lie on the same conductor (joined through edges on walls)? */
function oneConductor(s: DrivenSolver, a: number, b: number, wall: (e: number) => boolean): boolean {
  const next = new Map<number, number[]>(), add = (i: number, j: number): void => { const l = next.get(i); if (l) l.push(j); else next.set(i, [j]); };
  for (let f = 0; f < s.mesh.facets.boundary.length; f++) { const v = s.faces.vertices(f); for (const [i, j] of TRI_EDGES as [number, number][]) { const p = v[i]!, q = v[j]!, e = s.hm.edgeIndex(p, q); if (e !== undefined && e >= 0 && wall(e)) { add(p, q); add(q, p); } } }
  const seen = new Set([a]), todo = [a];
  while (todo.length) { const i = todo.pop()!; if (i === b) return true; for (const j of next.get(i) ?? []) if (!seen.has(j)) { seen.add(j); todo.push(j); } }
  return false;
}

/**
 * Lumped port across a gap: e1 = field of 1 V along `dir`, or radially between two circles. `outline`: corners of the sheet
 * inside the faces. `gaps` = 2: the faces are two gaps on both sides of one conductor, e1 = 1 V from it outwards in each.
 */
export function lumpedPort(s: DrivenSolver, id: string, all: readonly number[], dir: number[] | 'radial', Z0: number, wmu: number, wall: (e: number) => boolean, outline?: readonly number[][], gaps: 1 | 2 = 1): PortModel {
  const facets = outline ? cutToOutline(s, id, all, outline) : all;
  const F = s.faces, nd = s.mesh.nodes;
  if (!facets.length) throw new Error(`port '${id}': no faces in its selection`);
  // both ends of the gap must lie on metal: every outline edge across the voltage is a wall
  const ends = (across: (a: number, b: number) => 0 | 1 | -1, own: readonly number[] = facets, which = ''): void => {
    const n = new Map<number, [number, number, number]>(), bare = [0, 0], seen = [0, 0];
    for (const f of own) { const v = F.vertices(f); for (const [i, j] of TRI_EDGES as [number, number][]) { const e = s.hm.edgeIndex(v[i]!, v[j]!)!, h = n.get(e); if (h) h[0]++; else n.set(e, [1, v[i]!, v[j]!]); } }
    for (const [e, [c, a, b]] of n) { if (c !== 1) continue; const k = across(a, b); if (!k) continue; const o = k < 0 ? 0 : 1; seen[o]!++; if (!wall(e)) bare[o]!++; }
    if (bare[0] || bare[1]) throw new Error(`port '${id}': a lumped port joins two metals, but ${bare[0] && bare[1] ? 'neither end' : 'only one end'} of its voltage${which} lies on a conducting surface (pec or impedance); let its faces span the whole gap`);
  };
  const flat = (d: number[]): void => { for (const f of facets) { const E = F.at(f); for (let q = 0; q < E.nq; q++) if (Math.abs(dot(E.n.subarray(3 * q, 3 * q + 3), d)) > 1e-6) throw new Error(`port '${id}': the voltage direction must lie in its faces`); } };
  let e1: (x: ArrayLike<number>, o: Float64Array) => void;
  const parts = dir === 'radial' || outline ? [] : gapsAlong(s, facets, dir), axis = dir === 'radial' ? '' : 'xyz'[dir.findIndex((v) => v !== 0)] ?? '';
  if (gaps === 1 && parts.length > 1) throw new Error(`port '${id}': its faces lie apart along ${axis}, with something between them. For two gaps on both sides of one conductor state gaps: 2, else select one gap`);
  if (gaps === 2) {
    if (dir === 'radial' || outline) throw new Error(`port '${id}': gaps: 2 needs a voltage along x, y or z and the whole faces of both gaps`);
    if (parts.length !== 2) throw new Error(`port '${id}': gaps: 2 needs two gaps that lie apart along ${axis}, one on each side of a conductor; its faces form ${parts.length === 1 ? 'one piece' : `${parts.length} pieces`} along ${axis}`);
    flat(dir);
    const near = parts.map(({ facets: own, lo, hi }, k) => {
      const l = hi - lo; if (!(l > 0)) throw new Error(`port '${id}': its faces have no extent along the stated direction`);
      const at = (v: number) => (dot(nd.subarray(3 * v, 3 * v + 3), dir) - lo) / l;
      ends((i, j) => (at(i) < 1e-6 && at(j) < 1e-6 ? -1 : at(i) > 1 - 1e-6 && at(j) > 1 - 1e-6 ? 1 : 0), own, ` in the gap ${k ? 'above' : 'below'} the conductor (along ${axis})`);
      return own.flatMap((f) => F.vertices(f)).find((v) => (k ? at(v) < 1e-6 : at(v) > 1 - 1e-6))!;
    });
    if (!oneConductor(s, near[0]!, near[1]!, wall)) throw new Error(`port '${id}': gaps: 2 stands for one conductor between two gaps, but the metals at the inner sides of its gaps are not joined. For two strips use one port per gap`);
    const [a, b] = parts as [typeof parts[0], typeof parts[0]], mid = (a.hi + b.lo) / 2;
    e1 = (x, o) => { const c = dot(x, dir) < mid ? -1 / (a.hi - a.lo) : 1 / (b.hi - b.lo); for (let d = 0; d < 3; d++) o[d] = c * dir[d]!; };
  } else if (dir === 'radial') {
    const Fr = portFrame(s, id, facets), { c, a, b } = annulus(s, id, Fr), L = Math.log(b / a), rOf = (v: number) => Math.hypot(nd[3 * v]! - c[0]!, nd[3 * v + 1]! - c[1]!, nd[3 * v + 2]! - c[2]!), rm = (a + b) / 2;
    ends((i, j) => (rOf(i) > rm && rOf(j) > rm ? 1 : -1));
    e1 = (x, o) => { const r2 = (x[0]! - c[0]!) ** 2 + (x[1]! - c[1]!) ** 2 + (x[2]! - c[2]!) ** 2; for (let d = 0; d < 3; d++) o[d] = (x[d]! - c[d]!) / (r2 * L); };
  } else {
    let lo = Infinity, hi = -Infinity;
    if (outline) for (const c of outline) { const p = dot(c, dir); lo = Math.min(lo, p); hi = Math.max(hi, p); }
    else for (const f of facets) for (const v of F.vertices(f)) { const p = dot(nd.subarray(3 * v, 3 * v + 3), dir); lo = Math.min(lo, p); hi = Math.max(hi, p); }
    if (!(hi > lo)) throw new Error(`port '${id}': its faces have no extent along the stated direction`);
    const l = hi - lo, at = (v: number) => (dot(nd.subarray(3 * v, 3 * v + 3), dir) - lo) / l;
    const side = (i: number, j: number): 0 | 1 | -1 => (Math.abs(at(i)) < 1e-6 && Math.abs(at(j)) < 1e-6 ? -1 : Math.abs(at(i) - 1) < 1e-6 && Math.abs(at(j) - 1) < 1e-6 ? 1 : 0);
    if (outline) {
      // the stretch of each end that belongs to the outline must be covered by edges on metal
      const n = F.at(facets[0]!).n, t = [dir[1]! * n[2]! - dir[2]! * n[1]!, dir[2]! * n[0]! - dir[0]! * n[2]!, dir[0]! * n[1]! - dir[1]! * n[0]!], held = [0, 0], seen = new Set<number>();
      const end = [lo, hi].map((z) => outline.filter((c) => Math.abs(dot(c, dir) - z) < 1e-6 * l).map((c) => dot(c, t))).map((c) => [Math.min(...c), Math.max(...c)] as [number, number]);
      for (const f of facets) { const v = F.vertices(f); for (const [i, j] of TRI_EDGES as [number, number][]) { const e = s.hm.edgeIndex(v[i]!, v[j]!)!, k = side(v[i]!, v[j]!); if (!k || seen.has(e) || !wall(e)) continue; seen.add(e); const o = k < 0 ? 0 : 1, a = [v[i]!, v[j]!].map((q) => dot(nd.subarray(3 * q, 3 * q + 3), t)); held[o]! += Math.max(0, Math.min(end[o]![1], Math.max(...a)) - Math.max(end[o]![0], Math.min(...a))); } }
      if (end.some(([a, b], o) => !(b - a > 1e-6 * l) || held[o]! < (1 - 1e-6) * (b - a))) throw new Error(`port '${id}': both ends of its outline must lie on conducting surfaces (pec or impedance) over their full width`);
    } else ends((i, j) => (at(i) < 1e-6 && at(j) < 1e-6 ? -1 : at(i) > 1 - 1e-6 && at(j) > 1 - 1e-6 ? 1 : 0));
    flat(dir);
    e1 = (_x, o) => { for (let d = 0; d < 3; d++) o[d] = dir[d]! / l; };
  }
  let N = 0; const o = new Float64Array(3);
  for (const f of facets) { const E = F.at(f); for (let q = 0; q < E.nq; q++) { e1(E.x.subarray(3 * q, 3 * q + 3), o); N += E.w[q]! * dot(o, o); } }
  const gamma: Cx = [0, wmu / (Z0 * N)], r = 1 / Math.sqrt(2 * Z0);
  return { id, facets, sheet: { facets, gamma: () => gamma }, V: [faceVector(s, facets, e1)], K: [[[0, 0]]], channels: [{ col: 0, src: [0, (2 * gamma[1]) / r], read: [r / N, 0], beta: null, label: 'lumped' }], Z0, notes: [] };
}

export interface LinePath { from: number[]; to: number[] }

/** Port with modes computed on its own triangles. */
export function numericPort(s: DrivenSolver, id: string, F: PortFrame, md: { epsRe: Float64Array; epsIm: Float64Array; mu: Float64Array }, k0: number, wmu: number, nModes: number, wall: (e: number) => boolean, neff?: number, signal?: AbortSignal, path?: LinePath, ends: readonly OpenEdge[] = [], layer?: string): PortModel {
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
  // e_z alone solves K x = 0: without those vectors the search goes on from the propagating modes to the decaying ones
  const noNull = new Uint8Array(n); for (const a of nod.values()) noNull[a] = 1;
  const r = complexShiftInvert({ pat, sym: analyze(pat), K, M: B }, { sigma, nWant: Math.max(nModes + 3, NUMERIC_MODES), noNull, tol: 1e-10, ...(signal ? { signal } : {}) });
  const found = r.pairs.map((p) => ({ beta: outward([-p.lambda[0], -p.lambda[1]]), x: p.x, res: p.residual })).filter((p) => p.res < 1e-6)
    .sort((a, b) => (neff !== undefined ? Math.abs(a.beta[0] / k0 - neff) - Math.abs(b.beta[0] / k0 - neff) : b.beta[0] - a.beta[0]));
  const running = found.filter((m) => propagating(m.beta)), listed = running.slice(0, nModes), notes: string[] = [], span = Math.max(F.hi[0] - F.lo[0], F.hi[1] - F.lo[1]);
  if (!listed.length) throw new Error(k0 * Math.sqrt(Math.abs(emax)) * span < 2e-3
    ? `port '${id}': its section is less than 1/3000 of a wavelength wide, too small for modes computed on it; use a coaxial or a lumped port at this frequency`
    : `port '${id}': no propagating mode was found on its section at this frequency`);
  if (!r.converged) notes.push(`port '${id}': the search for the modes of its section ended at a residual of ${r.worst.toExponential(0)}, above its tolerance of 1e-10; the decaying modes beyond those listed may be inexact. A finer mesh on the port can help`);
  if (listed.length < nModes) notes.push(`port '${id}': ${listed.length} of the ${nModes} modes asked for propagate`);
  if (running.length > nModes) notes.push(`port '${id}': ${running.length - nModes} more mode${running.length > nModes + 1 ? 's' : ''} also propagate${running.length > nModes + 1 ? '' : 's'} at this frequency (index ${running.slice(nModes).map((m) => (m.beta[0] / k0).toPrecision(4)).join(', ')}); absorbed and not reported (raise nModes to see ${running.length > nModes + 1 ? 'them' : 'it'})`);
  if (ends.length) {
    const place = new Map(F.facets.map((f, c) => [f, c])), basis = ndBasis(order, 3) as unknown[], o3 = new Float64Array(3);
    // eps |e|^2 of a mode at the point L of facet f, after E.at(f)
    const energy = (f: number, x: CVec, L: ArrayLike<number>): number => {
      const c = place.get(f)!, G = E.G.subarray(0, 9), v = [0, 0, 0, 0, 0, 0];
      for (let i = 0; i < nb; i++) { const a = el[k * c + i]!; if (!a) continue; evalVector(basis[i], L, G, 3, o3); for (let d = 0; d < 3; d++) { v[d]! += o3[d]! * x.re[a]!; v[3 + d]! += o3[d]! * x.im[a]!; } }
      return Math.abs(md.epsRe[cellOf.get(f)!]!) * v.reduce((p, q) => p + q * q, 0);
    };
    // beyond an edge: the density on it times the length over which the energy decays there
    const share = Math.max(...listed.map((m) => {
      let all = 0, out = 0;
      for (const f of F.facets) { E.at(f); for (let q = 0; q < E.nq; q++) all += E.w[q]! * energy(f, m.x, E.L.subarray(3 * q, 3 * q + 3)); }
      for (const z of ends) {
        E.at(z.facet); const v = E.vertices(z.facet), ia = v.indexOf(z.a), ib = v.indexOf(z.b), t = cellOf.get(z.facet)!, d2 = m.beta[0] ** 2 - k0 * k0 * md.epsRe[t]! * md.mu[t]!;
        for (const [p, w] of [[0.1127016653792583, 5 / 18], [0.5, 4 / 9], [0.8872983346207417, 5 / 18]] as const) { const L = [0, 0, 0]; L[ia] = 1 - p; L[ib] = p; out += w * z.length * energy(z.facet, m.x, L) * (d2 > 0 ? Math.min(span, 0.5 / Math.sqrt(d2)) : span); }
      }
      return out / all;
    })), add = cutError(share);
    if (add > CUT_WARN) notes.push(`warning: port '${id}' cuts off the field of the line: at an edge of the port without a wall the mode is still strong, which may add up to about ${Number(add.toPrecision(1))} to the reflection at this port. Make the port wider, or move ${layer ? `the matched layer '${layer}' and ` : ''}the outer faces farther from the line; state a symmetry plane at that edge as pmc or pec`);
  }
  // the reported modes, then every other one that was found, decaying ones included: each gets its own admittance
  const modes = [...listed, ...found.filter((m) => !listed.includes(m) && cabs(m.beta) > 1e-6 * k0)];
  const mul = (A: CVec, x: CVec): CVec => { const y = cvec(n); for (let i = 1; i < n; i++) for (let q = pat.rowptr[i]!; q < pat.rowptr[i + 1]!; q++) { const j = pat.colidx[q]!; if (!j) continue; const t = cmul([A.re[q]!, A.im[q]!], [x.re[j]!, x.im[j]!]); y.re[i]! += t[0]; y.im[i]! += t[1]; } return y; };
  const toFree = (y: CVec, c: Cx): CVec => { const v = cvec(s.pat.n); for (const [g, a] of loc) { const t = cmul(c, [y.re[a]!, y.im[a]!]), i = s.map[g]!; v.re[i] = t[0]; v.im[i] = t[1]; } return v; };
  const edgeOnly = (x: CVec): CVec => { const y = cvec(n); for (const a of loc.values()) { y.re[a] = x.re[a]!; y.im[a] = x.im[a]!; } return y; };
  const line = orient(s, id, F, listed.map((m) => m.x), (g) => loc.get(g) ?? 0, (c, i) => el[k * c + i]!, wall, path, notes);
  for (let i = 1; i < listed.length; i++) if (cabs([listed[i]!.beta[0] - listed[i - 1]!.beta[0], listed[i]!.beta[1] - listed[i - 1]!.beta[1]]) < 1e-4 * cabs(listed[i]!.beta)) notes.push(`port '${id}': modes ${i - 1} and ${i} have the same index; how they share their field is arbitrary, and with it the split of S between them`);
  const beta0 = modes[0]!.beta, g0 = cmul([0, 1], beta0), M = modes.length;
  const e = modes.map((m) => edgeOnly(m.x)), Me = e.map((x) => mul(Mnu, x)), q = modes.map((m) => mul(B, m.x));
  // flux of the port = sheet on the field outside the modes + own admittance of each mode. Where q is a multiple of nu e
  // (transverse electric and TEM modes of a uniform section) one column does for both
  const V: CVec[] = q.map((y) => toFree(y, [1, 0])), at = modes.map((_, a): [number, Cx] => {
    const o = Me[a]!, y = q[a]!; let w = 0, h: Cx = [0, 0], r = 0;
    for (const i of loc.values()) { w += y.re[i]! ** 2 + y.im[i]! ** 2; h = [h[0] + y.re[i]! * o.re[i]! + y.im[i]! * o.im[i]!, h[1] + y.re[i]! * o.im[i]! - y.im[i]! * o.re[i]!]; }
    h = [h[0] / w, h[1] / w];
    for (const i of loc.values()) { const t = cmul(h, [y.re[i]!, y.im[i]!]); r += (o.re[i]! - t[0]) ** 2 + (o.im[i]! - t[1]) ** 2; }
    return r < 1e-14 * w * (h[0] ** 2 + h[1] ** 2) ? [a, h] : [V.push(toFree(o, [1, 0])) - 1, [1, 0]];
  });
  const Kd: Cx[][] = V.map(() => V.map(() => [0, 0] as Cx)), add = (i: number, j: number, z: Cx): void => { Kd[i]![j]![0] += z[0]; Kd[i]![j]![1] += z[1]; };
  for (let a = 0; a < M; a++) {
    for (let b = 0; b < M; b++) add(a, b, cmul(g0, dotT(e[a]!, Me[b]!)));
    add(a, a, cmul([0, 1], modes[a]!.beta));
    const z = cmul(g0, at[a]![1]); add(a, at[a]![0], [-z[0], -z[1]]); add(at[a]![0], a, [-z[0], -z[1]]);
  }
  const nuOf = (f: number) => 1 / md.mu[cellOf.get(f)!]!;
  return { id, facets: F.facets, sheet: { facets: F.facets, gamma: (f) => cscale(g0, nuOf(f)) }, V, K: Kd, channels: listed.map((m, i) => {
    const c = waveChannel(i, m.beta, cmul([0, 1], m.beta), wmu, `mode ${i}`), v = line?.volts[i];
    return v && cabs(v) > 0 ? { ...c, Zc: cdiv(cmul(v, v), cscale(cmul(c.read, c.read), 2)) } : c;
  }), notes };
}

/** Least number of modes looked for on a numeric port, decaying ones included. */
export const NUMERIC_MODES = 8;

/**
 * Sign of the modes of a numeric port by a fixed rule, and their voltages. Two or more conductors: the field points from
 * the start of the stated path to its end; without one from the inner conductor to the one around it, else along + axis.
 * One conductor: the mean of the strongest field component is positive, else its first moment along the axes.
 */
function orient(s: DrivenSolver, id: string, F: PortFrame, xs: CVec[], local: (dof: number) => number, dofAt: (c: number, i: number) => number, wall: (e: number) => boolean, path: LinePath | undefined, notes: string[]): { volts: Cx[] } | null {
  const E = s.faces, nd = s.mesh.nodes, P = (n: number): number[] => [nd[3 * n]!, nd[3 * n + 1]!, nd[3 * n + 2]!], span = Math.hypot(F.hi[0] - F.lo[0], F.hi[1] - F.lo[1]);
  // mesh edges of the section with their first unknown (its line integral from the lower to the higher node), and the conductors
  const next = new Map<number, Array<[number, number]>>(), root = new Map<number, number>();
  const find = (v: number): number => { let r = v; while (root.get(r) !== r) r = root.get(r)!; return r; };
  for (const f of F.facets) {
    const v = E.vertices(f), d = s.space.faceDofs(v);
    TRI_EDGES.forEach(([i, j]: number[], l: number) => {
      const a = v[i!]!, b = v[j!]!; if (!next.has(a)) next.set(a, []); if (!next.has(b)) next.set(b, []);
      if (!next.get(a)!.some((z) => z[0] === b)) { const o = local(d[l]!); next.get(a)!.push([b, o]); next.get(b)!.push([a, -o]); }
      if (wall(s.hm.edgeIndex(a, b)!)) { for (const n of [a, b]) if (!root.has(n)) root.set(n, n); root.set(find(a), find(b)); }
    });
  }
  const metal = new Map<number, number[]>(); for (const n of root.keys()) { const r = find(n); if (!metal.has(r)) metal.set(r, []); metal.get(r)!.push(n); }
  /** shortest way along the mesh from a set of nodes to another; with a line, the way that stays near it */
  const way = (from: readonly number[], to: ReadonlySet<number>, near?: LinePath): number[] | null => {
    const dir = near ? near.to.map((x, d) => x - near.from[d]!) : [], l2 = near ? dot(dir, dir) : 1;
    const away = (n: number): number => { if (!near) return 0; const r = P(n).map((x, d) => x - near.from[d]!), t = Math.max(0, Math.min(1, dot(r, dir) / l2)); return Math.hypot(...r.map((x, d) => x - t * dir[d]!)); };
    const D = new Map<number, number>(from.map((n) => [n, 0])), back = new Map<number, number>(), open = new Set(from);
    while (open.size) {
      let b = -1, m = Infinity; for (const n of open) if (D.get(n)! < m) { m = D.get(n)!; b = n; }
      open.delete(b); if (to.has(b)) { const out = [b]; while (back.has(out[0]!)) out.unshift(back.get(out[0]!)!); return out; }
      for (const [n] of next.get(b)!) { const w = m + Math.hypot(...P(b).map((x, d) => x - P(n)[d]!)) * (1 + (100 * away(n)) / span); if (w < (D.get(n) ?? Infinity)) { D.set(n, w); back.set(n, b); open.add(n); } }
    }
    return null;
  };
  const volt = (x: CVec, w: readonly number[]): Cx => { const V: Cx = [0, 0]; for (let i = 1; i < w.length; i++) { const o = next.get(w[i - 1]!)!.find((z) => z[0] === w[i])![1], a = Math.abs(o); V[0] += Math.sign(o) * x.re[a]!; V[1] += Math.sign(o) * x.im[a]!; } return V; };
  let route: number[] | null = null;
  if (path) {
    // the conductor node nearest to the stated point, no farther than one cell
    let cell = 0; for (const [a, l] of next) for (const [b] of l) cell = Math.max(cell, Math.hypot(...P(a).map((x, d) => x - P(b)[d]!)));
    const nearest = (p: number[]): number => { let b = -1, m = Infinity; for (const n of root.keys()) { const d = Math.hypot(...P(n).map((x, i) => x - p[i]!)); if (d < m) { m = d; b = n; } } if (!(m <= cell)) throw new Error(`port '${id}': the voltage path must start and end on conductors of its section; (${p.map((x) => x.toPrecision(4)).join(', ')}) m lies ${m.toExponential(1)} m away from the nearest one`); return b; };
    const a = nearest(path.from), b = nearest(path.to);
    if (find(a) === find(b)) throw new Error(`port '${id}': the voltage path must go from one conductor to another one`);
    route = way([a], new Set([b]), path);
  } else if (metal.size > 1) {
    const size = (l: readonly number[]): number => Math.hypot(...[0, 1, 2].map((d) => { let lo = Infinity, hi = -Infinity; for (const n of l) { lo = Math.min(lo, P(n)[d]!); hi = Math.max(hi, P(n)[d]!); } return hi - lo; }));
    const mean = (l: readonly number[]): number[] => [0, 1, 2].map((d) => l.reduce((a, n) => a + P(n)[d]!, 0) / l.length), C = [...metal.values()].map((nodes) => ({ nodes, size: size(nodes), c: mean(nodes) })).sort((a, b) => b.size - a.size);
    // the conductor with the largest voltage to the largest one
    let best = -1; for (const z of C.slice(1)) { const w = way(z.nodes, new Set(C[0]!.nodes)); if (!w) continue; const v = cabs(volt(xs[0]!, w)); if (v > best * (1 + 1e-6)) { best = v; route = w; } }
    if (route && C.length === 2 && C[0]!.size < 1.0001 * C[1]!.size) { const d = C[1]!.c.map((x, i) => C[0]!.c[i]! - x), big = d.reduce((m, x, i) => (Math.abs(x) > Math.abs(d[m]!) * 1.0001 ? i : m), 0); if (d[big]! < 0) route.reverse(); }
    if (C.length > 2) notes.push(`port '${id}': its section has ${C.length} separate conductors; the sign and the line impedance of its modes are those of the voltage between two of them. State voltagePath to choose them`);
  }
  // a guide mode has no net voltage between the conductors: it follows the second rule
  const volts = xs.map((x): Cx => (route ? volt(x, route) : [0, 0])), nb = E.nb;
  xs.forEach((x, m) => {
    const flip = (): void => { for (let i = 0; i < x.re.length; i++) { x.re[i] = -x.re[i]!; x.im[i] = -x.im[i]!; } volts[m] = [-volts[m]![0], -volts[m]![1]]; };
    const sq = [0, 0, 0], w = 5, sum = Array.from({ length: 3 }, () => new Float64Array(w)); let e2 = 0, vmax = 0;
    F.facets.forEach((f, c) => { E.at(f); for (let q = 0; q < E.nq; q++) {
      const r = [0, 0, 0], g = [0, 0, 0]; for (let i = 0; i < nb; i++) { const a = dofAt(c, i); if (a) for (let d = 0; d < 3; d++) { const N = E.N[3 * (q * nb + i) + d]!; r[d]! += N * x.re[a]!; g[d]! += N * x.im[a]!; } }
      const p = [0, 1, 2].map((d) => E.x[3 * q + d]! - F.origin[d]!), a = (2 * (dot(p, F.u) - F.lo[0])) / (F.hi[0] - F.lo[0]) - 1, b = (2 * (dot(p, F.v) - F.lo[1])) / (F.hi[1] - F.lo[1]) - 1, u = [1, a, b, a * b, a * a - b * b];
      const h = dot(r, r) + dot(g, g); e2 += E.w[q]! * h; vmax = Math.max(vmax, h);
      for (let d = 0; d < 3; d++) { sq[d]! += E.w[q]! * (r[d]! ** 2 + g[d]! ** 2); for (let i = 0; i < w; i++) sum[d]![i]! += E.w[q]! * u[i]! * r[d]!; }
    } });
    if (cabs(volts[m]!) > 1e-3 * Math.sqrt(e2)) { if (volts[m]![0] < 0) flip(); return; }
    volts[m] = [0, 0];
    const strong = Math.max(...sq), order = [0, 1, 2].filter((d) => sq[d]! > 0.9 * strong).concat([0, 1, 2].filter((d) => sq[d]! <= 0.9 * strong && sq[d]! > 1e-3 * strong)), scale = Math.sqrt(e2 * F.area);
    for (let i = 0; i < w; i++) for (const d of order) if (Math.abs(sum[d]![i]!) > 0.02 * scale) { if (sum[d]![i]! < 0) flip(); return; }
    notes.push(`port '${id}': the sign of mode ${m} is not fixed by its field; the phase of S with it is uncertain by pi`);
  });
  return route ? { volts } : null;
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

/**
 * S for stated real reference impedances: v = sqrt(Zc) (a + b), i = (a - b) / sqrt(Zc) of the line waves, then power waves
 * a' = (v + Zr i) / (2 sqrt(Zr)), b' = (v - Zr i) / (2 sqrt(Zr)). Channels without a reference keep their own waves. Exact
 * for lossy and dispersive lines, since Zc is that of the mode at each frequency.
 */
export function toReference(S: Cx[][], ports: ReadonlyArray<{ Zc: Cx; Zr: number } | null>): Cx[][] {
  const n = S.length, A = CMat.eye(n), B = CMat.eye(n);
  for (let i = 0; i < n; i++) {
    const p = ports[i]; const z = p ? cdiv(p.Zc, [p.Zr, 0]) : ([1, 0] as Cx), r = csqrtOf(z), inv = cdiv([1, 0], r);
    const s: Cx = [(r[0] + inv[0]) / 2, (r[1] + inv[1]) / 2], d: Cx = [(r[0] - inv[0]) / 2, (r[1] - inv[1]) / 2];
    for (let j = 0; j < n; j++) {
      const x = S[i]![j]!, a = cmul(d, x), b = cmul(s, x), o = i === j ? 1 : 0;
      A.re[n * i + j] = o * s[0] + a[0]; A.im[n * i + j] = o * s[1] + a[1]; B.re[n * i + j] = o * d[0] + b[0]; B.im[n * i + j] = o * d[1] + b[1];
    }
  }
  // S' = B A^-1: solve A^T Y = B^T
  const T = (M: { re: Float64Array; im: Float64Array }) => { const o = CMat.eye(n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { o.re[n * i + j] = M.re[n * j + i]!; o.im[n * i + j] = M.im[n * j + i]!; } return o; };
  const Y = cluSolve(cluFactor(T(A)), T(B)) as { re: Float64Array; im: Float64Array };
  return S.map((_, i) => S.map((__, j) => [Y.re[n * j + i]!, Y.im[n * j + i]!] as Cx));
}
/** Root with positive real part. */
const csqrtOf = (z: Cx): Cx => { const r = csqrtOut(z); return r[0] < 0 ? [-r[0], -r[1]] : r; };
