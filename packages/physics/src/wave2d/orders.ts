// SPDX-License-Identifier: GPL-3.0-or-later
// Plane-wave ports of a periodic cell (DevLog/lanes/2026-12-27-periodic-cell-with-ports.md). On a straight port line in
// one homogeneous medium, parallel to the lattice vector of length L, the Bloch field is a sum of diffraction orders
//   u = sum_m c_m exp(-j k_m s),  k_m = k_0t + 2 pi m / L,  s = t . x along the line,
// each of which leaves the cell with the normal wavenumber beta_m = sqrt(k^2 - k_m^2) (Re >= 0, Im <= 0): the co-normal
// derivative of the outgoing part is -j a beta_m c_m, exact at every angle. An incident wave A in order 0 adds
// 2 j a beta_0 A to the load of its port. k_0t = k sin(theta) of the medium next to the excited port at each frequency.
// Time convention exp(+j omega t). Power of an order through the line, per unit depth:
//   P_m = L Re(a beta_m) |c_m|^2 / (2 omega C)   (C as in kernel.ts: mu0 for E_z, eps0 for H_z).

import type { Mesh } from '@amp/spec/types';
import { FRESH } from '@amp/spec/fresh';
import { NPC, nCells } from '../common/mesh.ts';
import { defaultRule, facetJac, gatherX, shapeTable } from '../common/lagrange.ts';
import { csqrtOut, type Coeffs, type Cx, type Wave2DSolver } from './kernel.ts';
import type { PeriodicMap, V2 } from './bloch.ts';

export interface OrderPortDef { id: string; facets: number[]; excite: boolean; power: number }

/** Dense port block of the system (rows, columns = `nodes`) and the load of an incident wave. */
export interface PortBlock { nodes: Int32Array; re: Float64Array; im: Float64Array; bRe: Float64Array; bIm: Float64Array }

/** One diffraction order at one port. */
export interface OrderResult {
  m: number;
  /** wavenumber along the port line and normal to it (1/m) */
  kt: number; beta: Cx;
  propagating: boolean;
  /** outgoing amplitude over the incident amplitude, at the port line (phase origin s = 0) */
  amp: Cx;
  /** outgoing power over the incident power */
  power: number;
}
export interface OrdersResult {
  /** wavenumber along the period of order 0 (1/m), period (m), angle of incidence (rad) */
  kt: number; period: number; angle: number;
  ports: Array<{ id: string; excited: boolean; orders: OrderResult[] }>;
  R: number; T: number | null; A: number; Pin: number;
}

/** |beta^2| / k^2 below which a run is refused: on the grazing condition itself the share of that order is a matter of rounding. */
export const GRAZING_REFUSE = 1e-6;
/** |beta^2| / k^2 below which a note is written: the powers have a square-root edge in angle and frequency there. */
export const GRAZING_NOTE = 1e-2;
/** elements per wavelength along the port line that every propagating order needs */
const MIN_PER_WAVE = 4;

const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdiv = (a: Cx, b: Cx): Cx => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };

/** Name part of an order in scalar names: 0, p1, m1, ... (a minus sign cannot stand in a result name). */
export const orderKey = (m: number): string => (m === 0 ? '0' : m > 0 ? `p${m}` : `m${-m}`);

interface PortGeo { def: OrderPortDef; nodes: Int32Array; loc: Map<number, number>; cells: number[]; hMax: number }
interface PortState { a: Cx; k2: Cx; lossless: boolean; /** V[m][i] = int N_i exp(+j k_m s) ds */ vRe: Float64Array[]; vIm: Float64Array[]; beta: Cx[] }

export class OrderPorts {
  readonly period: number;
  /** unit vector along the period (towards +x, or +y when the period is vertical) */
  readonly t: V2;
  private readonly mesh: Mesh;
  private readonly solver: Wave2DSolver;
  private readonly geo: PortGeo[];
  private readonly exc: number;

  constructor(mesh: Mesh, solver: Wave2DSolver, ports: OrderPortDef[], periodic: PeriodicMap, conditioned: number[]) {
    this.mesh = mesh; this.solver = solver;
    if (periodic.lattice.length !== 1) throw new Error('ports in a periodic cell: the cell must be periodic in one direction only (one periodic condition); the ports close the other one');
    if (ports.length < 1 || ports.length > 2) throw new Error(`ports in a periodic cell: one or two ports (one on each open end of the cell), got ${ports.length}`);
    const d = periodic.lattice[0]!;
    const L = Math.hypot(d[0], d[1]);
    this.period = L; this.t = [d[0] / L, d[1] / L];
    const [tx, ty] = this.t, kf = NPC[mesh.facets.type];
    this.geo = ports.map((def) => {
      const what = `port '${def.id}'`;
      const nodes = new Set<number>(), cells: number[] = [];
      let len = 0, hMax = 0, off0 = NaN, lo = Infinity, hi = -Infinity;
      for (const f of def.facets) {
        const inf = solver.facet(f, what, true);
        const a = inf.nodes[0]!, b = inf.nodes[1]!;
        const h = Math.hypot(mesh.nodes[2 * b]! - mesh.nodes[2 * a]!, mesh.nodes[2 * b + 1]! - mesh.nodes[2 * a + 1]!);
        len += h; hMax = Math.max(hMax, h); cells.push(inf.cell);
        for (let i = 0; i < kf; i++) {
          const n = inf.nodes[i]!, x = mesh.nodes[2 * n]!, y = mesh.nodes[2 * n + 1]!;
          const off = -ty * x + tx * y, s = tx * x + ty * y;
          if (Number.isNaN(off0)) off0 = off;
          if (Math.abs(off - off0) > 1e-9 * L) throw new Error(`${what}: in a periodic cell the port must be one straight line parallel to the period`);
          lo = Math.min(lo, s); hi = Math.max(hi, s); nodes.add(n);
        }
      }
      if (!def.facets.length) throw new Error(`${what}: no boundary selected`);
      if (Math.abs(len - L) > 1e-9 * L || Math.abs(hi - lo - L) > 1e-9 * L) throw new Error(`${what}: in a periodic cell the port must cover the whole period (${L.toPrecision(6)} m), the selected boundaries cover ${len.toPrecision(6)} m`);
      const list = Int32Array.from(nodes).sort();
      return { ...FRESH, def, nodes: list, loc: new Map(Array.from(list, (n, i) => [n, i] as [number, number])), cells, hMax };
    });
    this.exc = ports.findIndex((p) => p.excite);
    this.checkClosed(new Set([...conditioned, ...periodic.facets, ...ports.flatMap((p) => p.facets)]));
  }

  /** An exterior boundary without a condition would be a perfect mirror nobody asked for. */
  private checkClosed(covered: Set<number>): void {
    const m = this.mesh, k = NPC[m.cells.type], kf = NPC[m.facets.type], nn = this.solver.nn;
    const count = new Map<number, number>();
    const key = (a: number, b: number) => Math.min(a, b) * nn + Math.max(a, b);
    for (let c = 0; c < nCells(m); c++) if (this.solver.active[c]) for (let a = 0; a < 3; a++) { const e = key(m.cells.conn[k * c + a]!, m.cells.conn[k * c + ((a + 1) % 3)]!); count.set(e, (count.get(e) ?? 0) + 1); }
    const bad = new Set<string>();
    for (let f = 0; f < m.facets.boundary.length; f++) {
      if (covered.has(f) || count.get(key(m.facets.conn[kf * f]!, m.facets.conn[kf * f + 1]!)) !== 1) continue;
      bad.add(m.entities.boundaries[m.facets.boundary[f]!]?.id ?? `#${m.facets.boundary[f]}`);
    }
    if (bad.size) throw new Error(`ports in a periodic cell: ${[...bad].map((b) => `'${b}'`).join(', ')} ${bad.size > 1 ? 'have' : 'has'} no condition and would reflect like a wall. Put a port on the open end, or a wall condition (pec, pmc, impedance)`);
  }

  /** The system blocks at one frequency and a reader of the solved field. */
  at(C: Coeffs, omega: number, powerC: number, angle: number, notes: string[]): { kRe: V2; blocks: PortBlock[]; read: (uRe: Float64Array, uIm: Float64Array, lossForm: number) => OrdersResult } {
    const L = this.period, G = (2 * Math.PI) / L, [tx, ty] = this.t;
    const media = this.geo.map((g) => {
      const c0 = g.cells[0]!;
      for (const c of g.cells) if (C.aRe[c] !== C.aRe[c0] || C.aIm[c] !== C.aIm[c0] || C.mRe[c] !== C.mRe[c0] || C.mIm[c] !== C.mIm[c0]) throw new Error(`port '${g.def.id}': in a periodic cell the port must lie in one homogeneous medium; move it away from the structure`);
      const a: Cx = [C.aRe[c0]!, C.aIm[c0]!], k2 = cdiv([C.mRe[c0]!, C.mIm[c0]!], a);
      return { ...FRESH, a, k2, lossless: C.mIm[c0] === 0 && C.aIm[c0] === 0 };
    });
    const me = media[this.exc]!, idExc = this.geo[this.exc]!.def.id;
    if (!me.lossless || !(me.k2[0] > 0)) throw new Error(`port '${idExc}': the medium of incidence must be transparent (no loss, positive index squared); reflectance is not defined in an absorbing one`);
    if (!(Math.abs(angle) < Math.PI / 2)) throw new Error(`port '${idExc}': the angle of incidence must lie between -90 and 90 deg (got ${((angle * 180) / Math.PI).toPrecision(6)} deg)`);
    const kInc = Math.sqrt(me.k2[0]), kt = kInc * Math.sin(angle);
    // orders: every propagating one on either side, two more, and the evanescent ones the port lines resolve
    let mLo = 0, mHi = 0;
    media.forEach((md) => { const kr = csqrtOut(md.k2)[0]; mLo = Math.min(mLo, Math.ceil((-kr - kt) / G)); mHi = Math.max(mHi, Math.floor((kr - kt) / G)); });
    const fine = Math.min(...this.geo.map((g) => Math.floor(g.def.facets.length / 2)));
    mLo = Math.min(mLo - 2, -fine); mHi = Math.max(mHi + 2, fine);
    const ms = Array.from({ length: mHi - mLo + 1 }, (_, i) => mLo + i);
    const f = omega / (2 * Math.PI);
    const st: PortState[] = this.geo.map((g, p) => {
      const md = media[p]!, kAbs = Math.hypot(...md.k2);
      const beta = ms.map((m) => {
        const km = kt + m * G, b2: Cx = [md.k2[0] - km * km, md.k2[1]];
        const near = Math.hypot(...b2) / kAbs;
        if (md.lossless && near < GRAZING_REFUSE) throw new Error(`port '${g.def.id}': diffraction order ${m} runs along the port line (grazing) at f = ${f.toPrecision(8)} Hz, angle ${((angle * 180) / Math.PI).toPrecision(6)} deg; its power is not determined there. Change the angle, the frequency or the period slightly`);
        if (md.lossless && near < GRAZING_NOTE) notes.push(`port '${g.def.id}': diffraction order ${m} is close to grazing at f = ${f.toPrecision(6)} Hz, angle ${((angle * 180) / Math.PI).toPrecision(4)} deg (${b2[0] > 0 ? `${((Math.acos(Math.sqrt(near)) * 180) / Math.PI).toFixed(2)} deg from the normal` : 'just evanescent'}): the powers of all orders change steeply with angle and frequency here`);
        if (b2[0] > 0 && Math.abs(km) * g.hMax > (2 * Math.PI) / MIN_PER_WAVE) throw new Error(`port '${g.def.id}': the mesh is too coarse for diffraction order ${m} (fewer than ${MIN_PER_WAVE} elements per wavelength along the port); reduce the element size`);
        return csqrtOut(b2);
      });
      return { ...FRESH, ...md, beta, ...this.projections(g, ms.map((m) => kt + m * G)) };
    });
    const i0 = -mLo, power = this.geo[this.exc]!.def.power;
    const ab0 = me.a[0] * st[this.exc]!.beta[i0]![0];   // a beta_0, real
    const A0 = Math.sqrt((2 * omega * powerC * power) / (ab0 * L));
    const blocks = this.geo.map((g, p): PortBlock => {
      const s = st[p]!, n = g.nodes.length;
      const re = new Float64Array(n * n), im = new Float64Array(n * n), bRe = new Float64Array(n), bIm = new Float64Array(n);
      ms.forEach((_, q) => {
        // + (j a beta_m / L) conj(V_i) V_j
        const jab = cmul([0, 1 / L], cmul(s.a, s.beta[q]!)), vr = s.vRe[q]!, vi = s.vIm[q]!;
        for (let i = 0; i < n; i++) {
          const w = cmul(jab, [vr[i]!, -vi[i]!]);
          for (let j = 0; j < n; j++) { re[i * n + j]! += w[0] * vr[j]! - w[1] * vi[j]!; im[i * n + j]! += w[0] * vi[j]! + w[1] * vr[j]!; }
        }
      });
      // incident wave: 2 j a beta_0 A conj(V_i)
      if (p === this.exc) for (let i = 0; i < n; i++) { bRe[i] = 2 * ab0 * A0 * s.vIm[i0]![i]!; bIm[i] = 2 * ab0 * A0 * s.vRe[i0]![i]!; }
      return { ...FRESH, nodes: g.nodes, re, im, bRe, bIm };
    });
    const read = (uRe: Float64Array, uIm: Float64Array, lossForm: number): OrdersResult => {
      const Pin = power, norm = L / (2 * omega * powerC * Pin);
      const ports = this.geo.map((g, p) => {
        const s = st[p]!, excited = p === this.exc;
        const orders = ms.map((m, q): OrderResult => {
          let cr = 0, ci = 0;
          for (let i = 0; i < g.nodes.length; i++) { const n = g.nodes[i]!, a = s.vRe[q]![i]!, b = s.vIm[q]![i]!; cr += a * uRe[n]! - b * uIm[n]!; ci += a * uIm[n]! + b * uRe[n]!; }
          cr /= L; ci /= L;
          if (excited && m === 0) cr -= A0;
          const beta = s.beta[q]!;
          return { ...FRESH, m, kt: kt + m * G, beta, propagating: beta[0] > Math.abs(beta[1]), amp: [cr / A0, ci / A0], power: norm * cmul(s.a, beta)[0] * (cr * cr + ci * ci) };
        });
        return { ...FRESH, id: g.def.id, excited, orders };
      });
      const sum = (p: number) => ports[p]!.orders.reduce((x, o) => x + o.power, 0);
      const other = ports.length === 2 ? 1 - this.exc : -1;
      return { ...FRESH, kt, period: L, angle, ports, R: sum(this.exc), T: other >= 0 ? sum(other) : null, A: lossForm / (2 * omega * powerC * Pin), Pin };
    };
    return { kRe: [kt * tx, kt * ty], blocks, read };
  }

  private projections(g: PortGeo, kts: number[]): { vRe: Float64Array[]; vIm: Float64Array[] } {
    const m = this.mesh, [tx, ty] = this.t, n = g.nodes.length;
    const ft = shapeTable(m.facets.type, defaultRule(m.facets.type, 14)), kf = ft.nn;
    const X = new Float64Array(2 * kf), nrm = new Float64Array(2);
    const vRe = kts.map(() => new Float64Array(n)), vIm = kts.map(() => new Float64Array(n));
    for (const f of g.def.facets) {
      const inf = this.solver.facet(f, `port '${g.def.id}'`, true);
      gatherX(m.nodes, 2, inf.nodes, 0, kf, X);
      for (let q = 0; q < ft.rule.n; q++) {
        const w = facetJac(ft, q, X, 2, nrm) * ft.rule.wts[q]!;
        const N = ft.N.subarray(q * kf, q * kf + kf);
        let s = 0;
        for (let a = 0; a < kf; a++) s += N[a]! * (tx * X[2 * a]! + ty * X[2 * a + 1]!);
        for (let o = 0; o < kts.length; o++) {
          const c = w * Math.cos(kts[o]! * s), d = w * Math.sin(kts[o]! * s);
          for (let a = 0; a < kf; a++) { const i = g.loc.get(inf.nodes[a]!)!; vRe[o]![i]! += c * N[a]!; vIm[o]![i]! += d * N[a]!; }
        }
      }
    }
    return { ...FRESH, vRe, vIm };
  }
}
