// SPDX-License-Identifier: GPL-3.0-or-later
// Overlap of two guided modes, also of two different solves and with the second mode moved sideways: the share of the
// power that passes a joint between two guides (DevLog-075). With the transverse electric fields a and b, complex when
// the solution holds imaginary parts,
//   overlap = |int a . conj(b) dA|^2 / (int |a|^2 dA int |b|^2 dA)
// This is the usual form for guides of similar index; it leaves out reflection and the magnetic field, so it is an
// approximation for strongly guiding cross-sections with large longitudinal fields.
// Mode fields are stored per cell. They are read as linear functions on each cell: the corner recovery of the 2D view
// (jumps at material interfaces stay), corrected so that the value at the centre of each cell is the stored one; the
// plain recovery would widen every mode a little. The error falls with the square of the cell size.

import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { domainQuad } from './datasets.ts';
import { locatePoints, recoverDG0, type PointSet } from './points.ts';
import { fieldOf, meshOf } from './store.ts';

export interface OverlapMode { solution: Solution; mode: number; mesh?: Mesh; /** physics id in a coupled solution */ physics?: string }
export interface OverlapOptions {
  /** the second mode is moved by (dx, dy) in m */
  shift?: readonly [number, number];
  /** the second mode is first mirrored at the line x = mirrorX (m), as for an arc of opposite curvature */
  mirrorX?: number;
  /** field components (default Ex and Ey); an imaginary part is the field `<name>Im` */
  components?: readonly string[];
}
export interface Overlap {
  /** 0 to 1 */
  overlap: number;
  /** loss of the joint in dB: -10 log10(overlap) */
  loss_db: number;
  /** int a . conj(b) dA of the normalised fields; overlap = re^2 + im^2 */
  re: number; im: number;
  /** largest share of either mode that lies outside the cross-section of the other one, where the field counts as 0. A value that is not small means that a cross-section is too small for the shift */
  outside: number;
}

const STEPS = 2;
const cornerCache = new WeakMap<FieldData, { mesh: Mesh; corners: Float64Array }>();
/** Corner values per triangle whose mean is the stored value of the cell: recovery, then twice the recovery of what is left. */
function corners(m: Mesh, f: FieldData): Float64Array {
  const hit = cornerCache.get(f); if (hit?.mesh === m) return hit.corners;
  const out = Float64Array.from(recoverDG0(m, f)), n = f.data.length;
  for (let k = 0; k < STEPS; k++) {
    const rest = new Float64Array(n);
    for (let c = 0; c < n; c++) rest[c] = f.data[c]! - (out[3 * c]! + out[3 * c + 1]! + out[3 * c + 2]!) / 3;
    const add = recoverDG0(m, { ...f, data: rest });
    for (let i = 0; i < out.length; i++) out[i]! += add[i]!;
  }
  // what is still left is spread evenly over the corners, so that the centre value is exact
  for (let c = 0; c < n; c++) { const d = f.data[c]! - (out[3 * c]! + out[3 * c + 1]! + out[3 * c + 2]!) / 3; for (let a = 0; a < 3; a++) out[3 * c + a]! += d; }
  cornerCache.set(f, { mesh: m, corners: out });
  return out;
}

/** Complex components of a mode at points; 0 outside its mesh. Order: all real parts, then all imaginary parts. */
function read(m: OverlapMode, ps: PointSet, names: readonly string[]): Float64Array[] {
  const get = (n: string): Float64Array => {
    const f = fieldOf(m.solution, n, m.mode, m.physics);
    if (f.components !== 1) throw new Error(`overlap: '${n}' is not a single component`);
    if (f.space !== 'DG0' || !ps.mesh.cells.type.startsWith('tri')) throw new Error(`overlap: '${n}' must be a field stored per triangle, as the mode solver writes it`);
    const q = corners(ps.mesh, f), v = new Float64Array(ps.n);
    for (let i = 0; i < ps.n; i++) {
      const c = ps.cell[i]!; if (c < 0) continue;
      const r = ps.ref[3 * i]!, s = ps.ref[3 * i + 1]!; v[i] = (1 - r - s) * q[3 * c]! + r * q[3 * c + 1]! + s * q[3 * c + 2]!;
      if (!Number.isFinite(v[i]!)) throw new Error(`overlap: '${n}' has no value in a part of the cross-section`);
    }
    return v;
  };
  const has = (n: string): boolean => m.solution.fields.some((f) => f.name === n && (f.step ?? 0) === m.mode && (m.physics === undefined || f.physics === m.physics));
  return [...names.map(get), ...names.map((n) => (has(`${n}Im`) ? get(`${n}Im`) : new Float64Array(ps.n)))];
}

export function modeOverlap(a: OverlapMode, b: OverlapMode, o: OverlapOptions = {}): Overlap {
  const ma = meshOf(a.solution, a.mesh), mb = meshOf(b.solution, b.mesh), [dx, dy] = o.shift ?? [0, 0], names = o.components ?? ['Ex', 'Ey'], n = names.length;
  if (ma.dim !== 2 || mb.dim !== 2 || ma.axisym || mb.axisym) throw new Error('overlap: both modes must come from planar cross-sections');
  if (![dx, dy, o.mirrorX ?? 0].every(Number.isFinite)) throw new Error('overlap: shift and mirrorX are numbers in m');
  if (!n) throw new Error('overlap: at least one field component');
  for (const [m, w] of [[a, 'first'], [b, 'second']] as const) if (m.solution.steps?.kind !== 'eigen' || !(m.mode in m.solution.steps.values)) throw new Error(`overlap: the ${w} solution has no mode ${m.mode}`);
  const lx = a.solution.fields.find((f) => f.name === names[0])?.unit, ux = b.solution.fields.find((f) => f.name === names[0])?.unit;
  if (lx !== ux) throw new Error(`overlap: the two fields have different units (${lx}, ${ux})`);
  // x of b's own frame <-> x of a's frame (the mirror is its own inverse)
  const flip = (x: number): number => (o.mirrorX === undefined ? x : 2 * o.mirrorX - x), sign = names.map((c) => (o.mirrorX !== undefined && c.endsWith('x') ? -1 : 1));
  const move = (p: Float64Array, f: (x: number, y: number) => [number, number]): Float64Array => { const q = new Float64Array(p.length); for (let i = 0; i < p.length; i += 2) { const [x, y] = f(p[i]!, p[i + 1]!); q[i] = x; q[i + 1] = y; } return q; };
  const qa = domainQuad(ma), qb = domainQuad(mb), same = ma === mb && !dx && !dy && o.mirrorX === undefined;
  const A = read(a, qa.points, names), pb = same ? qa.points : locatePoints(mb, move(qa.points.x, (x, y) => [flip(x - dx), y - dy])), B = read(b, pb, names);
  const own = read(b, qb.points, names), inA = same ? qa.points : locatePoints(ma, move(qb.points.x, (x, y) => [flip(x) + dx, y + dy]));
  let re = 0, im = 0, na = 0, nb = 0, outA = 0, outB = 0;
  for (let i = 0; i < qa.w.length; i++) for (let c = 0; c < n; c++) {
    const w = qa.w[i]!, ar = A[c]![i]!, ai = A[n + c]![i]!, br = sign[c]! * B[c]![i]!, bi = sign[c]! * B[n + c]![i]!, e = w * (ar * ar + ai * ai);
    re += w * (ar * br + ai * bi); im += w * (ai * br - ar * bi); na += e; if (pb.cell[i]! < 0) outA += e;
  }
  for (let i = 0; i < qb.w.length; i++) for (let c = 0; c < n; c++) { const e = qb.w[i]! * (own[c]![i]! ** 2 + own[n + c]![i]! ** 2); nb += e; if (inA.cell[i]! < 0) outB += e; }
  if (!(na > 0 && nb > 0)) throw new Error('overlap: a mode has no field in these components');
  const s = Math.sqrt(na * nb); re /= s; im /= s;
  const overlap = re * re + im * im;
  return { overlap, loss_db: overlap > 0 ? -10 * Math.log10(overlap) : Infinity, re, im, outside: Math.max(outA / na, outB / nb) };
}
