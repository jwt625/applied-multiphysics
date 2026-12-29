// SPDX-License-Identifier: GPL-3.0-or-later
// Values and gradients of solution fields at points of a chained dataset (DevLog-087, space.ts). Per copy, in this order:
// the complex factor on the pair (real, imaginary part), the parity of a mirror, then the rotation or reflection of vector
// and stress components. Magnitudes and any other function are taken after that, by the expression.
//   vectors            v' = s R v            (E, J, A, displacement, heat flux)
//   axial vectors      v' = s det(R) R v     (H, B): with E and H both of parity s Maxwell's equations hold in the copy
//   stresses           S' = s R S R^T
//   revolution         E_r cos(m phi), E_phi sin(m phi), E_z cos(m phi); order 0 without the factors
// r and phi always belong to the axis of the revolved copy a point lies in, for a component of a vector (`u.r`), a stored
// one (`srr`, `Br`, `A_phi`) and the coordinate r alike; x, y, z are those of the whole body. phi turns from x to y.

import type { FieldData, Solution } from '@amp/spec/types';
import { FRESH } from '@amp/spec/fresh';
import { FIT_TOL, realRepeat } from './array.ts';
import { boxOf, phasesAt, type MappedSet, type Phases, type Space } from './space.ts';

type Read = (f: FieldData, grad: boolean) => { values: Float64Array; grad?: Float64Array };
export interface MappedRead { ps: MappedSet; sol: Solution; step: number; read: Read }

/** What a stored field is under a rotation. */
type Kind = { k: 'scalar' } | { k: 'magnitude' } | { k: 'vector'; axial: boolean } | { k: 'part'; axis: 0 | 1 | 2; axial: boolean; abs: boolean; cyl: boolean; name: (axis: number) => string } | { k: 'stress'; i: number; j: number; cyl: boolean; name: (i: number, j: number) => string };
const AXIS: Record<string, 0 | 1 | 2> = { x: 0, y: 1, z: 2, r: 0, phi: 1 };
const PRINCIPAL = /^s[123]$/;

export function kindOf(f: FieldData, axisym: boolean): Kind {
  const n = f.name;
  if (f.components > 1) return { k: 'vector', axial: /^[HB](_|$)/.test(n) };
  if (/^norm/.test(n) || /^mises/.test(n) || n === 'Q' || /^(We|Wm|eps_r|eps_r_im|eps_xx|eps_yy|eps_zz)$/.test(n)) return { k: 'magnitude' };
  const v = /^([EHBAJ])(_?)(x|y|z|r|phi)((?:_sc)?(?:_re|_im|_abs)?|Im)$/.exec(n);
  if (v) { const [, a, u, c, t] = v as unknown as [string, string, string, string, string], names = axisym ? ['r', 'phi', 'z'] : ['x', 'y', 'z']; return { k: 'part', axis: AXIS[c]!, axial: a === 'H' || a === 'B', abs: t.endsWith('_abs'), cyl: axisym, name: (i) => `${a}${u}${names[i]}${t}` }; }
  // a current density with one component stands on the plane of the mesh: along z, or around the axis of an (r, z) section
  if (/^J(_re|_im)?$/.test(n)) { const up = axisym ? 1 : 2; return { k: 'part', axis: up, axial: false, abs: false, cyl: axisym, name: (i) => (i === up ? n : `${n}?`) }; }
  const s = /^s(xx|yy|zz|xy|yz|xz|rr|phi|rz)$/.exec(n);
  if (s) {
    const c = s[1]!, [i, j] = c === 'phi' ? [1, 1] : [AXIS[c[0]!]!, AXIS[c[1]!]!], names = ['xx', 'xy', 'xz', 'xy', 'yy', 'yz', 'xz', 'yz', 'zz'];
    return { k: 'stress', i, j, cyl: axisym, name: (p, q) => `s${names[3 * p + q]}` };
  }
  return /_abs$/.test(n) ? { k: 'magnitude' } : { k: 'scalar' };
}

/** Imaginary (real) part of a stored real (imaginary) part. */
function partner(sol: Solution, f: FieldData): { f: FieldData; self: 're' | 'im' } | null {
  const find = (n: string) => sol.fields.find((x) => x.name === n && x.step === f.step && x.physics === f.physics && x.space === f.space && x.components === f.components);
  if (f.name.endsWith('_re')) { const g = find(`${f.name.slice(0, -3)}_im`); return g ? { f: g, self: 're' } : null; }
  if (f.name.endsWith('_im')) { const g = find(`${f.name.slice(0, -3)}_re`); return g ? { f: g, self: 'im' } : null; }
  if (/^[EH][xyz]Im$/.test(f.name)) { const g = find(f.name.slice(0, -2)); return g ? { f: g, self: 'im' } : null; }
  if (/^[EH][xyz]$/.test(f.name)) { const g = find(`${f.name}Im`); return g ? { f: g, self: 're' } : null; }
  return null;
}

/** Azimuthal order of a field of an axisymmetric solution (0 for the solvers without orders). */
export function azimuthalOrder(sol: Solution, f: FieldData | null, step: number): number {
  const p = f?.physics !== undefined ? [`${f.physics}.`, ''] : [''];
  for (const q of p) for (const k of [`${q}m_${step}`, `${q}m`]) { const v = sol.scalars[k]; if (v && Object.hasOwn(sol.scalars, k)) return Math.round(v.value); }
  return 0;
}

/** Parity of a field in one mirror plane. A key names a physics, a field, or a component of it (then for the component as such). */
function parityOf(par: Readonly<Record<string, readonly number[]>>, f: FieldData, plane: number, comp: string | null, kind: Kind): { s: number; own: boolean } {
  let s = 1, own = false, rank = -1;
  for (const [key, v] of Object.entries(par)) {
    const [pid, name, c] = key.split('.');
    if (f.physics !== undefined && pid !== f.physics) continue;
    if (name !== undefined && name !== f.name) continue;
    if (c !== undefined && c !== comp) continue;
    const r = c !== undefined ? 2 : name !== undefined ? 1 : 0;
    if (r <= rank) continue;
    // the parity of a whole physics leaves magnitudes as they are
    if (r === 0 && (kind.k === 'magnitude' || (kind.k === 'part' && kind.abs))) continue;
    if (r === 0 && PRINCIPAL.test(f.name) && v[plane] === -1) throw new Error(`${f.name}: principal stresses change their order in the mirrored half of an odd field: use the stress components`);
    rank = r; s = v[plane] ?? 1; own = r === 2;
  }
  return { ...FRESH, s, own };
}

const COMP_XYZ = ['x', 'y', 'z', 'r', 'phi'];
/** Component names of a field in the space. */
export function compNamesIn(sp: Space, nc: number): string[] {
  if (nc <= 1) return [];
  if (sp.axisym) return nc === 3 ? ['r', 'phi', 'z'] : ['r', 'z'];
  if (sp.revolve) return COMP_XYZ;
  return ['x', 'y', 'z'].slice(0, nc);
}

const turnMemo = new WeakMap<Space, { inner: number[][]; outer: number[][] }>();
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Inner and outer images as 3 x 3 matrices on (x, y, z), or on (r, phi, z) for an axisymmetric mesh. */
function turns(sp: Space): { inner: number[][]; outer: number[][] } {
  let t = turnMemo.get(sp);
  if (!t) {
    const R = (g: number[]) => (g.length === 9 ? g : sp.mesh.axisym ? [g[0]!, 0, g[1]!, 0, 1, 0, g[2]!, 0, g[3]!] : [g[0]!, g[1]!, 0, g[2]!, g[3]!, 0, 0, 0, 1]);
    t = { inner: sp.inner.map((g) => R(g.R)), outer: sp.revolve ? sp.outer.map((g) => g.R) : [I3] };
    turnMemo.set(sp, t);
  }
  return t;
}

/** Sign of mirrors and axial vectors for a point's images; per component where a parity names one. */
function signs(sp: Space, f: FieldData, kind: Kind, comp: string | null): { s: number[][]; own: boolean } {
  let own = false;
  const nIn = sp.mirrors.filter((m) => m.inner).length, axial = (kind.k === 'vector' || kind.k === 'part') && kind.axial && !(kind.k === 'part' && kind.abs);
  const of = (bits: number[], off: number) => { let s = 1; bits.forEach((b, i) => { const m = sp.mirrors[off + i]!; m.normals.forEach((_, k) => { if (!(b & (1 << k))) return; const p = parityOf(m.parity, f, k, comp, kind); s *= p.s; if (p.own) own = true; }); }); return s; };
  // `own` holds for every image, also where no plane applies
  for (const m of sp.mirrors) m.normals.forEach((_, k) => { if (parityOf(m.parity, f, k, comp, kind).own) own = true; });
  return { s: sp.outer.map((G) => sp.inner.map((g) => of(g.bits, 0) * of(G.bits, nIn) * (axial ? g.det * G.det : 1))), own };
}

const refuse = (f: FieldData, ph: Phases) => {
  if (ph.unity) return;
  for (const a of ph.arrays) { const why = realRepeat(f, a.periods, a.factors); if (why) throw new Error(`${why}. Use the real and imaginary parts of the complex field, or set the phase of the array to off`); }
};

/** Values (n x nc) of a field times the factor of each point's copy. */
function phased(r: MappedRead, f: FieldData, grad: boolean): { values: Float64Array; grad?: Float64Array } {
  const { map } = r.ps, sp = map.space, ph = phasesAt(sp, r.sol, f.step ?? r.step), a = r.read(f, grad);
  // half of a body: a real solution whose copy has the factor 1 or -1; the potential may have the other sign (coupled/piezo.ts)
  const turn = (r.sol as { wave2d?: { bands?: { turn?: { real?: string[]; other?: string[] } } } }).wave2d?.bands?.turn;
  if (turn?.other?.includes(f.name) && ph.arrays.length) throw new Error(`${f.name} changes its sign with the half turn where the motion does not, or the other way round; draw it on the solved half`);
  if (ph.unity) return a;
  const p = partner(r.sol, f);
  if (!p && turn?.real?.includes(f.name)) {
    const n = map.outer.length, by = (x: Float64Array) => { const c = x.length / n; return x.map((v, j) => { const i = Math.floor(j / c); return v * ph.inner[map.inner[i]!]!.re * ph.outer[map.outer[i]!]!.re; }); };
    return { values: by(a.values), ...(grad ? { grad: by(a.grad!) } : {}) };
  }
  if (!p) { refuse(f, ph); return a; }
  const b = r.read(p.f, grad), n = map.outer.length, mix = (x: Float64Array, y: Float64Array) => {
    const c = x.length / n, out = new Float64Array(x.length);
    for (let i = 0; i < n; i++) {
      const g = ph.inner[map.inner[i]!]!, G = ph.outer[map.outer[i]!]!, re = g.re * G.re - g.im * G.im, im = g.re * G.im + g.im * G.re, s = p.self === 're' ? -im : im;
      for (let j = c * i; j < c * (i + 1); j++) out[j] = re * x[j]! + s * y[j]!;
    }
    return out;
  };
  return { values: mix(a.values, b.values), ...(grad ? { grad: mix(a.grad!, b.grad!) } : {}) };
}

const need = (r: MappedRead, f: FieldData, name: string): FieldData => {
  const g = r.sol.fields.find((x) => x.name === name && x.step === f.step && x.physics === f.physics);
  if (!g) throw new Error(`${f.name} in a copy that is turned needs ${name.replace(/\?$/, ' in the plane')}, which the solution does not hold`);
  return g;
};

/** Azimuthal order of the field; an error for a field that has no rule at an order above 0. */
function orderOf(r: MappedRead, f: FieldData): number {
  if (!r.ps.map.space.revolve) return 0;
  const m = azimuthalOrder(r.sol, f, f.step ?? r.step);
  if (m !== 0 && f.name !== 'E_rphiz') throw new Error(`${f.name}: the solution has the azimuthal order ${m}, and only its field E_rphiz has a known dependence on the angle`);
  return m;
}

const HAT = (phi: number) => { const c = Math.cos(phi), s = Math.sin(phi); return [c, -s, 0, s, c, 0, 0, 0, 1]; };

/** A vector field (3 per point) and, with `grad`, its derivatives (9 per point, d v_a / d x_b) in the axes of the body: x, y, z, or r, phi, z on a section. */
function vectorAt(r: MappedRead, f: FieldData, grad: boolean, comp: string | null): { v: Float64Array; J?: Float64Array } {
  const { ps } = r, { map } = ps, sp = map.space, mesh = sp.mesh, n = ps.n, nc = f.components, dim = mesh.dim, a = phased(r, f, grad), m = orderOf(r, f), T = turns(sp), kind = kindOf(f, !!mesh.axisym), sg = signs(sp, f, kind, null);
  const slot = mesh.axisym && nc === 2 ? [0, 2] : [0, 1, 2], gslot = mesh.axisym ? [0, 2] : [0, 1, 2], near = 1e-9 * boxOf(mesh).size;
  const v = new Float64Array(3 * n), J = grad ? new Float64Array(9 * n) : undefined, w = [0, 0, 0], K = new Float64Array(9), H = new Float64Array(9);
  const turn = (M: readonly number[]) => {
    const [x, y, z] = w as [number, number, number];
    for (let q = 0; q < 3; q++) w[q] = M[3 * q]! * x + M[3 * q + 1]! * y + M[3 * q + 2]! * z;
    if (!grad) return;
    H.set(K);
    for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) { let s = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) s += M[3 * p + i]! * H[3 * i + j]! * M[3 * q + j]!; K[3 * p + q] = s; }
  };
  for (let i = 0; i < n; i++) {
    w.fill(0); K.fill(0);
    for (let q = 0; q < nc; q++) { w[slot[q]!] = a.values[nc * i + q]!; if (grad) for (let e = 0; e < dim; e++) K[3 * slot[q]! + gslot[e]!] = a.grad![(nc * i + q) * dim + e]!; }
    turn(T.inner[map.inner[i]!]!);
    if (sp.revolve) {
      const phi = map.phi![i]!, c = m ? Math.cos(m * phi) : 1, s = m ? Math.sin(m * phi) : 1, k = [c, s, c], dk = m ? [-m * s, m * c, -m * s] : [0, 0, 0], rad = ps.x[2 * i]!;
      // d/dphi of the vector on its turning unit vectors, over r; on the axis its limit, the derivative along r
      const round = (e: readonly number[]) => [dk[0]! * e[0]! - k[1]! * e[1]!, dk[1]! * e[1]! + k[0]! * e[0]!, dk[2]! * e[2]!];
      if (grad) {
        const t = rad > near ? round(w).map((x) => x / rad) : round([K[0]!, K[3]!, K[6]!]);
        for (let p = 0; p < 3; p++) { K[3 * p]! *= k[p]!; K[3 * p + 2]! *= k[p]!; K[3 * p + 1] = t[p]!; }
      }
      for (let p = 0; p < 3; p++) w[p]! *= k[p]!;
      turn(HAT(phi));
      turn(T.outer[map.outer[i]!]!);
    }
    const s = sg.s[map.outer[i]!]![map.inner[i]!]!;
    for (let q = 0; q < 3; q++) v[3 * i + q] = s * w[q]!;
    if (J) for (let q = 0; q < 9; q++) J[9 * i + q] = s * K[q]!;
  }
  // a parity stated for one component is the sign of that component in the copy, whatever the reflection does
  const own = comp && sp.mirrors.length ? signs(sp, f, kind, comp) : null;
  if (own?.own) {
    if (sp.revolve || T.inner.some((M) => M.some((x, q) => q % 4 !== 0 && Math.abs(x) > 1e-12))) throw new Error(`the parity of the component ${f.name}.${comp} needs mirror planes along the axes: state the parity of ${f.name}`);
    const q = slot[compNamesIn(sp, nc).indexOf(comp!)]!, axial = kind.k === 'vector' && kind.axial;
    for (let i = 0; i < n; i++) {
      const o = map.outer[i]!, g = map.inner[i]!, k = (own.s[o]![g]! * (axial ? sp.inner[g]!.det : 1)) / (sg.s[o]![g]! * T.inner[g]![4 * q]!);
      v[3 * i + q]! *= k;
      if (J) for (let e = 0; e < 3; e++) J[9 * i + 3 * q + e]! *= k;
    }
  }
  return J ? { v, J } : { v };
}

/** A field with one component and, with `grad`, its gradient (3 per point) in the axes of the body. */
function scalarAt(r: MappedRead, f: FieldData, grad: boolean): { v: Float64Array; J?: Float64Array } {
  const { ps } = r, { map } = ps, sp = map.space, mesh = sp.mesh, n = ps.n, dim = mesh.dim, kind = kindOf(f, !!mesh.axisym), T = turns(sp), sg = signs(sp, f, kind, null);
  orderOf(r, f);
  const v = new Float64Array(n), J = grad ? new Float64Array(3 * n) : undefined, gslot = mesh.axisym ? [0, 2] : [0, 1, 2], g = [0, 0, 0], sum = [0, 0, 0];
  const got = new Map<string, ReturnType<typeof phased>>(), get = (name: string) => { let a = got.get(name); if (!a) { a = phased(r, name === f.name ? f : need(r, f, name), grad); got.set(name, a); } return a; };
  // stored fields that make up this one in a copy, with their weights
  const mix = new Map<number, Array<[string, number]>>(), nI = sp.inner.length, small = (x: number) => Math.abs(x) < 1e-12;
  const weights = (o: number, i: number): Array<[string, number]> => {
    if (kind.k !== 'part' && kind.k !== 'stress') return [[f.name, 1]];
    if (kind.cyl) {
      const I = T.inner[i]!, O = T.outer[o]!, z = O[8]!;
      if (!small(Math.abs(z) - 1)) throw new Error(`${f.name} belongs to the axis of the body, which is turned in this copy: use the components x, y, z of a vector field`);
      const e = [1, sp.outer[o]!.det * z, I[8]! * z];
      if (kind.k === 'part') return [[f.name, kind.abs ? 1 : e[kind.axis]!]];
      return [[f.name, e[kind.i]! * e[kind.j]!]];
    }
    const M = T.inner[i]!, out: Array<[string, number]> = [];
    if (kind.k === 'part') {
      for (let j = 0; j < 3; j++) { const w = M[3 * kind.axis + j]!; if (!small(w)) out.push([kind.name(j), w]); }
      if (kind.abs) { if (out.length > 1 || out[0]![0] !== f.name) throw new Error(`${f.name}: the magnitude of one component is not known in a copy that is turned: use the real and imaginary parts`); return [[f.name, 1]]; }
      return out;
    }
    for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) { const w = M[3 * kind.i + p]! * M[3 * kind.j + q]!; if (!small(w)) out.push([kind.name(p, q), w]); }
    return out;
  };
  for (let i = 0; i < n; i++) {
    const o = map.outer[i]!, q = map.inner[i]!, key = o * nI + q;
    let ws = mix.get(key);
    if (!ws) { ws = weights(o, q); mix.set(key, ws); }
    const s = sg.s[o]![q]!;
    let a = 0;
    if (grad) sum.fill(0);
    for (const [name, w] of ws) { const x = get(name); a += w * x.values[i]!; if (grad) for (let e = 0; e < dim; e++) sum[gslot[e]!]! += w * x.grad![dim * i + e]!; }
    v[i] = s * a;
    if (!J) continue;
    const turn = (M: readonly number[]) => { for (let p = 0; p < 3; p++) g[p] = M[3 * p]! * sum[0]! + M[3 * p + 1]! * sum[1]! + M[3 * p + 2]! * sum[2]!; for (let p = 0; p < 3; p++) sum[p] = g[p]!; };
    turn(T.inner[q]!);
    if (sp.revolve) { turn(HAT(map.phi![i]!)); turn(T.outer[o]!); }
    for (let p = 0; p < 3; p++) J[3 * i + p] = s * sum[p]!;
  }
  return J ? { v, J } : { v };
}

/** Direction of a component name at a point of the body: an axis, or the unit vectors of the cylinder around z. */
function along(ps: MappedSet, i: number, name: string): [number, number, number] {
  const sp = ps.map.space;
  if (sp.axisym) return name === 'r' ? [1, 0, 0] : name === 'phi' ? [0, 1, 0] : [0, 0, 1];
  if (name === 'x') return [1, 0, 0];
  if (name === 'y') return [0, 1, 0];
  if (name === 'z') return [0, 0, 1];
  if (sp.revolve) {
    // the axis of the copy, wherever it stands
    const G = turns(sp).outer[ps.map.outer[i]!]!, f = ps.map.phi![i]!, c = Math.cos(f), s = Math.sin(f), e: [number, number, number] = [G[0]! * c + G[1]! * s, G[3]! * c + G[4]! * s, G[6]! * c + G[7]! * s];
    if (name === 'r') return e;
    if (Math.abs(Math.abs(G[8]!) - 1) > 1e-12) throw new Error('phi belongs to the axis of the body, which is turned in this copy: use the components x, y, z');
    return [-e[1], e[0], 0];
  }
  const D = sp.dim, x = ps.map.X[D * i]!, y = ps.map.X[D * i + 1]!, r = Math.sqrt(x * x + y * y);
  const c = r > 0 ? x / r : 1, s = r > 0 ? y / r : 0;
  return name === 'r' ? [c, s, 0] : [-s, c, 0];
}

/** Component `comp` ('' for a field with one, 'norm' for the length) of a field at the points of a body. */
export function mappedValues(r: MappedRead, f: FieldData, comp: string): Float64Array {
  if (f.components === 1) return scalarAt(r, f, false).v;
  const { v } = vectorAt(r, f, false, comp === 'norm' ? null : comp), n = r.ps.n, out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (comp === 'norm') { out[i] = Math.sqrt(v[3 * i]! ** 2 + v[3 * i + 1]! ** 2 + v[3 * i + 2]! ** 2); continue; }
    const e = along(r.ps, i, comp);
    out[i] = e[0] * v[3 * i]! + e[1] * v[3 * i + 1]! + e[2] * v[3 * i + 2]!;
  }
  return out;
}

/** Derivative of a component along `by` (x, y, z, r). */
export function mappedDerivative(r: MappedRead, f: FieldData, comp: string, by: string): Float64Array {
  const n = r.ps.n, out = new Float64Array(n);
  if (f.components === 1) { const { J } = scalarAt(r, f, true); for (let i = 0; i < n; i++) { const e = along(r.ps, i, by); out[i] = e[0] * J![3 * i]! + e[1] * J![3 * i + 1]! + e[2] * J![3 * i + 2]!; } return out; }
  if ((comp === 'r' || comp === 'phi') && !r.ps.map.space.axisym) throw new Error(`d(): differentiate a component along x, y or z ('${comp}' turns with the place)`);
  const { J } = vectorAt(r, f, true, comp);
  for (let i = 0; i < n; i++) {
    const c = along(r.ps, i, comp), e = along(r.ps, i, by);
    let s = 0;
    for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) s += c[p]! * J![9 * i + 3 * p + q]! * e[q]!;
    out[i] = s;
  }
  return out;
}

/** The field has the same value at every copy and every azimuth (component as given), so an integral is a multiple of the one over the solution. */
export function sameInCopies(sp: Space, sol: Solution, f: FieldData, comp: string, step: number): boolean {
  if (!phasesAt(sp, sol, f.step ?? step).unity || azimuthalOrder(sol, f, f.step ?? step) !== 0) return false;
  const kind = kindOf(f, !!sp.mesh.axisym);
  if (kind.k === 'magnitude' || comp === 'norm') return true;
  return kind.k === 'scalar' && signs(sp, f, kind, null).s.flat().every((x) => x === 1);
}
