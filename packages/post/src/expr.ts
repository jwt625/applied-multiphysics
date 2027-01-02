// SPDX-License-Identifier: GPL-3.0-or-later
// Field expressions over a solution (DevLog-026, DevLog-023 s.3.2 vocabulary), compiled by @amp/core/expr (array at a
// time, SI dimension inference) and evaluated on a PointSet from each point's own cell.
//
// Names (resolved in this order; a bare name that is both a param and a field is an error):
//   defs          named sub-expressions given in the options (e.g. th = atan2(y, x)), evaluated on the same points
//   coordinates   planar 2D / 3D: x y (z), r = sqrt(x^2 + y^2); axisym meshes: r z (mesh coordinates)
//   normals       nx ny (nz) and tangents tx ty (tz) where the point set carries them (boundaries, edges, cut lines)
//   t             the step value of a time solution (s)
//   fields        <physicsId>.<field>[.<comp>] or <field>[.<comp>]; comp .x .y .z (planar / 3D), .r .z (axisym,
//                 2 components), .r .phi .z (axisym, 3 components), .norm (Euclidean norm); a vector field needs a comp
//   waves         a field stored as `f_re` and `f_im` is the complex field f (pairs.ts); real imag abs arg conj take it apart.
//                 A complex result is an error, except where `real` asks for its real part (plots)
//   scalars       <physicsId>.<scalar> or <scalar> from Solution.scalars (constants)
//   params        SI values with dimension (e.g. resolveParams(...).scope of @amp/spec), and pi
// d(f, v): the derivative of a field (component) f along v in x, y, z or r (r: radial, grad f . (x, y)/r in planar
// meshes; the mesh coordinate on axisym meshes). Computed per element from the element basis: discontinuous across
// elements (the result is flagged `continuous: false`). The core grammar has no `d`, so d(f, v) is rewritten to a
// synthetic name before compilation; d of a general expression is not supported (error).

import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { compileExpression, ExpressionError, type CompiledExpression, type ExprAst, type ScopeEntry } from '@amp/core/expr';
import { parseUnit, DIMLESS, type Dim } from '@amp/core/units';
import { onSolvedSide } from './defined.ts';
import type { SolvedCells, SolvedOf } from './solved.ts';
import { fieldOf, meshOf } from './store.ts';
import { elementNodalOf, interpolate, locatePoints, type DerivedMode, type PointSet } from './points.ts';
import { compNamesIn, mappedDerivative, mappedValues, sameInCopies } from './mapped.ts';
import type { MappedSet, Space } from './space.ts';
import { aheadOf, isShape, isSizeOfWave, MATERIAL, oneName, pairOf, partnerOf, partOf, scalarPair, scalarPartner, SIZE, storedName, wantsBoth, type Pair } from './pairs.ts';
import { FRESH } from '@amp/spec/fresh';

const M: Dim = [1, 0, 0, 0, 0];
const S: Dim = [0, 0, 1, 0, 0];
const PER_M = (d: Dim): number[] => d.map((v, i) => (i === 0 ? v - 1 : v));

export type ParamValue = number | { si: number; dim?: Dim; unit?: string };
export type ParamScope = ReadonlyMap<string, { si: number; dim: Dim }> | Readonly<Record<string, ParamValue>>;

export interface ExprOptions {
  /** physics id accepted as a name prefix (`es.V`); without it any first segment that is not a field is a prefix */
  physicsId?: string;
  params?: ParamScope;
  /** named sub-expressions, usable by name in the expression and in each other (no cycles) */
  defs?: Readonly<Record<string, string>>;
  /** step index of the solution fields (default: the last step present, as `fieldOf`) */
  step?: number;
  /** DG0 fields are read through the corner recovery of the 2D view (`recoverDG0`: linear on the cell corners,
   * continuous inside each domain, jumps kept at domain interfaces) instead of the cell constant; such a field then
   * counts as continuous. For plots (cut lines, cut points, grids); evaluations of extrema / integrals should keep
   * the default (exact cell values). */
  smooth?: boolean;
  /** how fields with element values (`elementNodal`: derived fields such as stresses) are read: 'recovered' (default:
   * per-material recovery, continuous inside each material group, the value of the group of the cell that holds the point),
   * 'element' (each cell's own element values, discontinuous between cells) or 'averaged' (the producer's
   * nodal mean across interfaces). Points.ts `DerivedMode`; no effect on other fields. */
  derived?: DerivedMode;
  /** cells each field is solved in (`solvedCells`): NaN outside them. Without it the solver's fill is read there */
  solved?: SolvedOf;
  /** the body the points belong to (chained datasets, space.ts): names, coordinates and components are those of the body */
  space?: Space | null;
  /** plots: a complex expression gives its real part instead of an error */
  real?: boolean;
  /** the waves are turned by this phase first, f e^(j phase). `instant`: a name outside real(), imag(), abs(), arg() and conj() is
   *  the real value at this instant, Re(f e^(j phase)), for a formula that is not linear in the fields */
  wave?: { phase: number; instant?: boolean };
}

/** How the value changes with the phase of the waves (DevLog-102): nothing in it moves; as the fields do (linear in them); as the
 *  formula of the real fields at each instant; not at all, because it counts with amplitudes, as a mean over the period does. */
export type Motion = 'none' | 'linear' | 'formula' | 'amplitudes';

export interface FieldExpr {
  src: string;
  /** SI unit string of the result (formatUnit of the inferred dimension) */
  unit: string;
  dim: number[];
  /** false when the expression uses d() or a DG0 field (values jump across elements) */
  continuous: boolean;
  /** no field, coordinate or point dependence: `constant` holds the value */
  constant: number | null;
  /** the value has a real and an imaginary part; `evaluate` gives the real one */
  complex: boolean;
  motion: Motion;
  /** a formula of complex products, or of a field along a guide by its amplitude: as it stands it is another number than the formula of the real fields at phase 0 */
  differs: boolean;
  /** a field with an imaginary part is read (without: only shapes of real modes move) */
  waves: boolean;
  /** stored sizes and means of waves: they stand still while the waves turn */
  still: string[];
  /** solution fields read, by name */
  fields: string[];
  /** true when a field was read through its element values (`derived: 'element'` and the field has `elementNodal`) */
  elementValued: boolean;
  /** the value does not depend on the copy and the azimuth: an integral over the body is a multiple of one part */
  same: boolean;
  /** values at the point set (NaN outside the mesh and outside the solved domains of a field) */
  evaluate(ps: PointSet): Float64Array;
  /** fields that are solved in a part of the mesh only */
  partial: Array<{ field: string } & SolvedCells>;
  /** 1 per point that lies in the mesh, but outside the solved cells of a field; null when there is none */
  unsolvedAt(ps: PointSet): Uint8Array | null;
}

type Source =
  | { k: 'coord'; axis: number | 'rho' }
  | { k: 'normal' | 'tangent'; axis: number }
  | { k: 'time' }
  | { k: 'field'; field: FieldData; comp: number | 'norm'; w?: Wave }
  | { k: 'grad'; field: FieldData; comp: number; v: number | 'rho'; by: string; w?: Wave }
  | { k: 'def'; name: string };

/** A wave behind a name: both stored parts, and what the name takes of it. `size`: a stored size of a real mode shape; `plain`: the plain name of a real part ("both" inside the
 *  functions of a complex value). `old`: a part by its old name; `fixed`: a material, it never turns. */
type Wave = { re: FieldData | null; im: FieldData | null; as: 'both' | 're' | 'im' | 'abs' | 'size' | 'plain'; old?: boolean; fixed?: boolean; /** stored without its factor j (`aheadOf`) */ ahead?: boolean; /** inside real(), imag(), abs(), arg(), conj() */ part: boolean };
type Values = { re: Float64Array; im: Float64Array | null };

const ABS_CALL = /(?<![A-Za-z0-9_.\]])abs\s*\(\s*([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)\s*\)/g;
const D_CALL = /(?<![A-Za-z0-9_.\]])d\s*\(\s*([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)\s*,\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)/g;

function compNames(mesh: Mesh, nc: number): string[] {
  if (mesh.axisym) return nc === 3 ? ['r', 'phi', 'z'] : nc === 2 ? ['r', 'z'] : [];
  return nc === 1 ? [] : ['x', 'y', 'z'].slice(0, nc);
}

/** A param by name (SI value and dimension), `pi` built in; a unit other than SI is an error. */
export function paramLookup(p: ParamScope | undefined, name: string): { si: number; dim: Dim } | null {
  if (name === 'pi') return { si: Math.PI, dim: DIMLESS };
  if (!p) return null;
  const v0: ParamValue | { si: number; dim: Dim } | undefined = p instanceof Map ? p.get(name) : (p as Record<string, ParamValue>)[name];
  if (v0 === undefined) return null;
  if (typeof v0 === 'number') return { si: v0, dim: DIMLESS };
  const v = v0 as { si: number; dim?: Dim; unit?: string };
  if (v.dim) return { si: v.si, dim: v.dim };
  if (v.unit) { const u = parseUnit(v.unit); if (u.factor !== 1) throw new Error(`param '${name}': unit '${v.unit}' is not SI (factor ${u.factor}); give the SI value with an SI unit`); return { si: v.si, dim: u.dim }; }
  return { si: v.si, dim: DIMLESS };
}

/** Compile a field expression for a solution on its mesh. Throws ExpressionError / Error with the reason. */
export function compileFieldExpr(sol: Solution, src: string, o: ExprOptions & { mesh?: Mesh } = {}): FieldExpr {
  const mesh = meshOf(sol, o.mesh);
  return compileOn(mesh, sol, src, o, new Map(), []);
}

/** the whole value, for an expression that names this one */
const both = new WeakMap<FieldExpr, (ps: PointSet) => Values>();
/** What a complex value is answered with where a number is needed. */
export const refused = (src: string): string => { const s = src.length <= 60 ? src.trim() : '...'; return `expression "${src}" is complex, it has a real and an imaginary part: write abs(${s}) for its size or real(${s}) for its real part`; };

/** Degree of an expression in the waves: 0 they do not occur, 1 linear, 2 linear plus something that stands still, 3 any other
 *  formula of the real fields, 4 one that counts with amplitudes: a function of the complex value. `of`: degree of a name. */
type Degree = 0 | 1 | 2 | 3 | 4;
const AMPLITUDE = new Set(['real', 'imag', 'abs', 'arg', 'conj']);
function degreeOf(n: ExprAst, of: (name: string) => Degree): Degree {
  const at = (x: unknown) => degreeOf(x as ExprAst, of);
  if (n.k === 'ref') return of(n.name as string);
  if (n.k === 'neg' || n.k === 'unit') return at(n.a);
  const d = (n.k === 'not' ? [n.a] : n.k === 'bin' ? [n.a, n.b] : n.k === 'call' ? (n.args as ExprAst[]) : []).map(at), most = d.reduce<Degree>((a, b) => (b > a ? b : a), 0);
  if (!most || most === 4) return most;
  const [a, b] = d as [Degree, Degree];
  if (n.k === 'bin') {
    if (n.op === '+' || n.op === '-') return a === b || most === 3 ? most : 2;
    if (n.op === '*') return a && b ? 3 : most;
    return n.op === '/' && !b ? a : 3;
  }
  if (n.k === 'call') return AMPLITUDE.has(n.name as string) ? 4 : n.name === 'if' && !a ? (b === d[2] ? b : most === 3 ? 3 : 2) : 3;
  return 3;
}

function compileOn(mesh: Mesh, sol: Solution, src0: string, o: ExprOptions, defsDone: Map<string, FieldExpr>, chain: string[]): FieldExpr {
  const sp = o.space ?? null, dim = sp?.dim ?? mesh.dim, axisym = sp ? sp.axisym : !!mesh.axisym;
  const namesOf = (nc: number): string[] => (sp ? compNamesIn(sp, nc) : compNames(mesh, nc));
  let same = true;
  const stepAt = o.step ?? Math.max(0, ...sol.fields.map((f) => f.step ?? 0));
  const fieldNames = new Set(sol.fields.map((f) => f.name));
  // merged multiphysics solutions (C11): a first segment equal to a field's physics tag selects that physics' fields
  const tagged = new Set(sol.fields.flatMap((f) => (f.physics !== undefined ? [f.physics] : [])));
  const sources = new Map<string, Source>();
  const fieldsRead = new Set<string>();
  let elementValued = false;
  const partial = new Map<string, { field: string } & SolvedCells>();
  const degree = new Map<string, Degree>(), still = new Set<string>();
  let waves = false, old = false, amplitude = false;
  const solvedIn = (f: FieldData): Uint8Array | null => {
    const s = o.solved?.(f);
    if (s) partial.set(`${f.physics ?? ''}.${f.name}`, { field: f.name, ...s });
    return s?.cells ?? null;
  };
  // a field read through its own element values: discontinuous between cells
  const byElement = (f: FieldData): boolean => { const e = o.derived === 'element' && f.space !== 'DG0' && !!elementNodalOf(mesh, f); if (e) elementValued = true; return e; };
  // d(f, v) -> synthetic name __d<k>
  const dcalls: Array<{ f: string; v: string }> = [];
  if (/(?<![A-Za-z0-9_.])__d/.test(src0)) throw new ExpressionError(`expression "${src0}": names starting with __d are reserved`);
  // the size of a wave is read from the stored sizes where the solver keeps them, as the old name of it does: between the nodes
  // their interpolation is another number than the size of the interpolated wave, and one picture has one number
  const sized = src0.replace(ABS_CALL, (all, name: string) => {
    if ((o.params && !name.includes('.') && paramLookup(o.params, name)) || (o.defs && Object.hasOwn(o.defs, name)) || !sol.fields.some((f) => f.name.endsWith('_abs'))) return all;
    const to = storedName(all, sol.fields, stepAt);
    return to === all ? all : to;
  });
  const src = sized.replace(D_CALL, (_m, f: string, v: string) => { dcalls.push({ f, v }); return `__d${dcalls.length - 1}`; });

  const coordAxis = (v: string): number | 'rho' | null => {
    if (axisym) return v === 'r' ? 0 : v === 'z' ? 1 : null;
    if (v === 'x') return 0; if (v === 'y') return 1; if (v === 'z' && dim === 3) return 2;
    if (v === 'r') return 'rho';
    return null;
  };

  /** component of a name on a field: its number, or the length */
  const compOf = (f: FieldData, name: string, c: string | undefined): number | 'norm' => {
    const names = namesOf(f.components);
    if (c === undefined) {
      if (f.components === 1) return 0;
      throw new ExpressionError(`expression "${src0}": '${name}' is a vector field with ${f.components} components; add a component (${names.map((x) => `.${x}`).join(', ')}) or .norm`);
    }
    if (c === 'norm') return 'norm';
    const j = names.indexOf(c);
    if (j < 0) throw new ExpressionError(`expression "${src0}": '${name}': component '${c}' unknown (have: ${names.map((x) => `.${x}`).join(', ') || 'none, scalar field'}${axisym ? '; axisymmetric mesh' : ''})`);
    return j;
  };
  const anyPair = sol.fields.some((f) => f.name.endsWith('_im')), anyPartner = sol.fields.some((f) => /(_im|Im)$/.test(f.name)), conj = wantsBoth(src0), anyAhead = sol.fields.some((f) => f.name === 'Ez' && aheadOf(sol.fields, f));
  /** a wave stored in two parts under `<name>_re`, `<name>_im` */
  const pairRef = (name: string): { pair: Pair; comp: number | 'norm' } | null => {
    if (!anyPair) return null;
    const segs = name.split('.');
    for (const [physics, f, c, ...rest] of [...(segs.length > 1 && (!o.physicsId || segs[0] === o.physicsId || tagged.has(segs[0]!)) ? [segs] : []), ...(segs.length < 3 ? [[undefined, ...segs]] : [])] as Array<[string | undefined, string, string | undefined, ...string[]]>) {
      if (rest.length || !f) continue;
      const pair = pairOf(sol.fields, f, { step: o.step, physics: physics !== undefined && tagged.has(physics) ? physics : undefined });
      if (!pair) continue;
      if (physics === undefined || !tagged.has(physics)) fieldOf(sol, `${f}_im`, o.step);   // the same name in two physics: said there
      return { pair, comp: compOf(pair.im, name, c) };
    }
    return null;
  };
  /** the field or wave behind a name; a stored plain field wins, unless it has no values at points or not at this step */
  const waveOrField = (name: string): { field: FieldData; comp: number | 'norm'; w?: Omit<Wave, 'part'> } | null => {
    let own: ReturnType<typeof fieldRef> = null, why: unknown = null;
    try { own = fieldRef(name); } catch (e) { why = e; }
    if (!own || own.field.space.startsWith('NED')) {
      const p = pairRef(name);
      if (p) return { field: p.pair.re ?? p.pair.im, comp: p.comp, w: { ...p.pair, as: 'both' } };
      if (why) throw why;
    }
    if (!own) return null;
    // the parts of old names and the shapes of real modes matter only for a picture that moves, or to know that it can
    const p = anyPartner ? partOf(sol.fields, own.field) : null, fixed = MATERIAL.test(own.field.name), ahead = anyAhead && aheadOf(sol.fields, own.field);
    if (p) return { ...own, w: { ...p.pair, as: p.part, old: true, fixed, ahead } };
    const im = anyPartner ? partnerOf(sol.fields, own.field) : null;
    if (im || ahead) return { ...own, w: { re: own.field, im, as: 'plain', fixed, ahead } };
    if (isShape(sol, own.field)) return { ...own, w: { re: own.field, im: null, as: 're' } };
    if (SIZE.test(own.field.name) && sol.steps?.kind === 'eigen' && own.field.step !== undefined && !anyPair) return { ...own, w: { re: own.field, im: null, as: 'size' } };
    return own;
  };
  const noted = (name: string, r0: { field: FieldData; comp: number | 'norm'; w?: Omit<Wave, 'part'> }, part: boolean): { w?: Wave; complex: boolean } => {
    const r = r0.w?.as === 'plain' ? { ...r0, w: { ...r0.w, as: wholeOf(part) ? 'both' as const : 're' as const } } : r0;
    const turns = !!r.w && !r.w.fixed;
    if (turns && (r.w!.im || r.w!.ahead)) waves = true;
    if (r.w?.ahead && r.w.as === 're') amplitude = true;
    if (turns && r.w!.old) old = true;
    degree.set(name, !turns ? 0 : r.w!.as === 'abs' ? 4 : r.w!.as === 'size' || r.comp === 'norm' ? 3 : 1);
    if (!r.w && isSizeOfWave(r.field) && (anyPair || sol.steps?.kind === 'eigen')) still.add(name);
    const complex = r.w?.as === 'both' && r.comp !== 'norm' && (part || !o.wave?.instant);
    // the solved cells of both parts
    if (r.w?.as === 'both') for (const f of [r.w.re, r.w.im]) if (f) solvedIn(f);
    return { ...(r.w && (o.wave || r.w.as === 'both') ? { w: { ...r.w, part } } : {}), complex };
  };
  /** the plain name of a real part is the complex quantity here */
  const wholeOf = (part: boolean): boolean => part || conj;

  /** field (+ component) for a name without the d() wrapper, or null */
  const fieldRef = (name: string): { field: FieldData; comp: number | 'norm' } | null => {
    const segs = name.split('.');
    const tries: Array<{ s: string[]; physics?: string }> = [{ s: segs }];
    if (segs.length > 1 && tagged.has(segs[0]!)) {
      // a tagged physics prefix: only that physics' fields (an untagged-style fallback would pick another physics' field)
      const pid = segs[0]!;
      if (!sol.fields.some((f) => f.name === segs[1] && f.physics === pid)) return null;
      tries.splice(0, 1, { s: segs.slice(1), physics: pid });
    } else if (segs.length > 1 && (o.physicsId ? segs[0] === o.physicsId : !fieldNames.has(segs[0]!))) tries.unshift({ s: segs.slice(1) });
    for (const { s, physics } of tries) {
      if (!s.length || !fieldNames.has(s[0]!)) continue;
      const f = fieldOf(sol, s[0]!, o.step, physics);
      if (s.length > 2) continue;
      return { field: f, comp: compOf(f, name, s[1]) };
    }
    return null;
  };
  const scalarRef = (name: string, part: boolean): { value: number; unit: string; im?: number } | null => {
    const segs = name.split('.');
    const keys = [name];
    if (segs.length > 1 && (!o.physicsId || segs[0] === o.physicsId)) keys.push(segs.slice(1).join('.'));
    for (const k of keys) if (Object.hasOwn(sol.scalars, k)) { const im = wholeOf(part) ? scalarPartner(sol.scalars, k) : null; return im === null ? sol.scalars[k]! : { ...FRESH, ...sol.scalars[k]!, im }; }
    for (const k of keys) { const p = scalarPair(sol.scalars, k); if (p) return { ...p.re, im: p.im.value }; }
    return null;
  };
  const fieldDim = (f: FieldData): Dim => { const u = parseUnit(f.unit || '1'); if (u.factor !== 1) throw new Error(`field '${f.name}': unit '${f.unit}' is not SI`); return u.dim; };

  const scope = {
    resolve: (name: string, part = false): ScopeEntry | null => {
      // a name inside real(), imag(), abs(), arg(), conj() can be another quantity than the same name outside
      const key = part && (o.wave?.instant || anyPartner || anyAhead) ? `${name}#` : name;
      const dm = /^__d(\d+)$/.exec(name);
      if (dm) {
        const { f, v } = dcalls[Number(dm[1])]!;
        const r = waveOrField(f);
        if (!r) throw new ExpressionError(`expression "${src0}": d(${f}, ${v}): '${f}' is not a solution field (d() takes a field or field component and a coordinate)`);
        if (r.comp === 'norm') throw new ExpressionError(`expression "${src0}": d(${f}, ${v}): the derivative of a norm is not supported; differentiate a component`);
        const ax = coordAxis(v);
        if (ax === null) throw new ExpressionError(`expression "${src0}": d(${f}, ${v}): '${v}' is not a coordinate (${axisym ? 'r, z on an axisymmetric mesh' : dim === 3 ? 'x, y, z, r' : 'x, y, r'})`);
        if (r.field.space === 'DG0') throw new ExpressionError(`expression "${src0}": d(${f}, ${v}): '${r.field.name}' is constant inside each element; its derivative is not defined`);
        fieldsRead.add(r.field.name); solvedIn(r.field);
        byElement(r.field);
        const { w, complex } = noted(name, r, part);
        sources.set(key, { k: 'grad', field: r.field, comp: r.comp, v: ax, by: v, ...(w ? { w } : {}) });
        same = false;
        return { kind: 'field', key, dim: PER_M(fieldDim(r.field)), complex, continuous: false };
      }
      // a user param with the same bare name as a def, coordinate, normal, t, field or module scalar is ambiguous
      const userParam = !name.includes('.') && !!o.params && (o.params instanceof Map ? o.params.has(name) : Object.hasOwn(o.params, name));
      const clash = (what: string) => { if (userParam) throw new ExpressionError(`expression "${src0}": '${name}' is both a param and a ${what}; rename the param${what === 'field' ? ` or write <physics>.${name} for the field` : ''}`); };
      if (o.defs && Object.hasOwn(o.defs, name)) {
        clash('def');
        if (chain.includes(name)) throw new ExpressionError(`defs cycle: ${[...chain, name].join(' -> ')}`);
        let c = defsDone.get(name);
        if (!c) { c = compileOn(mesh, sol, o.defs[name]!, o, defsDone, [...chain, name]); defsDone.set(name, c); }
        for (const f of c.fields) fieldsRead.add(f);
        if (!c.same) same = false;
        if (c.elementValued) elementValued = true;
        for (const x of c.partial) partial.set(`def ${name}.${x.field}`, x);
        degree.set(name, c.motion === 'none' ? 0 : c.motion === 'linear' ? 1 : c.motion === 'formula' ? 3 : 4);
        if (c.waves) waves = true;
        if (c.differs) amplitude = true;
        for (const x of c.still) still.add(x);
        if (c.constant !== null) return { ...FRESH, kind: 'const', re: c.constant, dim: c.dim };
        sources.set(name, { k: 'def', name });
        return { kind: 'field', key: name, dim: c.dim, complex: c.complex, continuous: c.continuous };
      }
      const ax = coordAxis(name);
      if (ax !== null) { clash('coordinate'); same = false; sources.set(name, { k: 'coord', axis: ax }); return { kind: 'field', key: name, dim: M, complex: false, continuous: true }; }
      const nt = /^([nt])([xyz])$/.exec(name);
      if (nt && !axisym && 'xyz'.indexOf(nt[2]!) < dim) { clash('normal / tangent component'); same = false; sources.set(name, { k: nt[1] === 'n' ? 'normal' : 'tangent', axis: 'xyz'.indexOf(nt[2]!) }); return { kind: 'field', key: name, dim: DIMLESS, complex: false, continuous: true }; }
      const ntr = /^([nt])([rz])$/.exec(name);
      if (ntr && axisym) { clash('normal / tangent component'); same = false; sources.set(name, { k: ntr[1] === 'n' ? 'normal' : 'tangent', axis: ntr[2] === 'r' ? 0 : 1 }); return { kind: 'field', key: name, dim: DIMLESS, complex: false, continuous: true }; }
      if (name === 't' && sol.steps?.kind === 'time') { clash('time symbol'); sources.set(name, { k: 'time' }); return { kind: 'field', key: name, dim: S, complex: false, continuous: true }; }
      // a parameter keeps its bare name when only the two parts of a wave are stored under it
      const fr = userParam ? fieldRef(name) : waveOrField(name);
      if (fr) {
        clash('field');
        if (sp && same && !sameInCopies(sp, sol, fr.field, fr.comp === 'norm' ? 'norm' : (namesOf(fr.field.components)[fr.comp] ?? ''), stepAt)) same = false;
        fieldsRead.add(fr.field.name); solvedIn(fr.field);
        const { w, complex } = noted(name, fr, part);
        sources.set(key, { k: 'field', field: fr.field, comp: fr.comp, ...(w ? { w } : {}) });
        return { kind: 'field', key, dim: fieldDim(fr.field), complex, continuous: fr.field.space === 'DG0' ? !!o.smooth : !byElement(fr.field) };
      }
      const sc = scalarRef(name, part);
      if (sc && !(userParam && sc.im !== undefined)) { clash('module scalar'); const u = parseUnit(sc.unit || '1'); return { ...FRESH, kind: 'const', re: sc.value * u.factor, ...(sc.im !== undefined ? { ...FRESH, im: sc.im * u.factor } : {}), dim: u.dim, global: true }; }
      const pv = paramLookup(o.params, name);
      if (pv) return { ...FRESH, kind: 'const', re: pv.si, dim: pv.dim, global: true };
      return null;
    },
    describe: (name: string) => {
      const one = oneName(fieldNames), have = [...new Set([...fieldNames].map((n) => one.get(n) ?? n))].join(', ');
      return ` (fields: ${have || 'none'}; coordinates: ${axisym ? 'r, z' : dim === 3 ? 'x, y, z, r' : 'x, y, r'}${o.physicsId ? `; prefix ${o.physicsId}.` : ''})`;
    },
  };

  let ce: CompiledExpression;
  try { ce = compileExpression(src, scope); } catch (e) {
    if (!(e instanceof ExpressionError)) throw e;
    if (/unknown function 'd'/.test(e.message)) throw new ExpressionError(`expression "${src0}": d() takes a field (or field component) name and a coordinate name, e.g. d(es.V, x)`);
    // messages of the core compiler quote the rewritten source: quote the original; positions only when unchanged
    if (src !== src0) throw new ExpressionError(e.message.replace(`"${src}"`, `"${src0}"`).replace(/ at position \d+$/, ''));
    throw e;
  }
  // a name for a part of a formula may be complex; what comes out may not, unless a plot takes the real part
  if (ce.complex && !o.real && !chain.length) throw new ExpressionError(refused(src0));

  const evaluateBoth = (ps: PointSet): Values => {
    if (!!ps.map !== !!sp || (ps.map && ps.map.space !== sp)) throw new Error('internal: the points belong to another dataset than the expression');
    const X = ps.map ? ps.map.X : ps.x;
    if (ps.mesh.hash !== mesh.hash) throw new Error(`expression "${src0}": the point set is on mesh ${ps.mesh.hash.slice(0, 12)}, the solution on ${mesh.hash.slice(0, 12)}`);
    const n = ps.n;
    if (ce.constant) { const c = new Float64Array(n).fill(ce.constant.re); for (let i = 0; i < n; i++) if (ps.cell[i]! < 0) c[i] = NaN; return { re: c, im: ce.constant.im ? new Float64Array(n).fill(ce.constant.im) : null }; }
    const cache = new Map<FieldData, { values: Float64Array; grad?: Float64Array }>();
    // one shifted point set per set of solved cells
    const sides = new Map<Uint8Array, PointSet>();
    const sideOf = (f: FieldData): PointSet => {
      const on = solvedIn(f);
      if (!on) return ps;
      let q = sides.get(on);
      if (!q) { q = onSolvedSide(ps, on); sides.set(on, q); }
      return q;
    };
    const interp = (f: FieldData, grad: boolean) => {
      const c = cache.get(f);
      if (c && (!grad || c.grad)) return c;
      const r = interpolate(f, sideOf(f), { grad, ...(o.smooth ? { smooth: true } : {}), ...(o.derived ? { derived: o.derived } : {}) });
      cache.set(f, r);
      return r;
    };
    const arrays = new Map<string, Values>();
    const get = (key: string): Values => {
      let a = arrays.get(key);
      if (!a) {
        const s = sources.get(key);
        if (!s) throw new Error(`internal: no source for '${key}'`);
        a = s.k === 'def' ? both.get(defsDone.get(s.name)!)!(ps) : (s.k === 'field' || s.k === 'grad') && s.w ? waveValues(s, s.w) : { re: sourceValues(s, key), im: null };
        arrays.set(key, a);
      }
      return a;
    };
    /** the parts of a wave that the name asks for, turned by the phase of a moving picture */
    const waveValues = (s: Source & { k: 'field' | 'grad' }, w: Wave): Values => {
      const phi = w.fixed ? 0 : (o.wave?.phase ?? 0), [c0, d0] = phi === 0 ? [1, 0] : phi === Math.PI / 2 ? [0, 1] : [Math.cos(phi), Math.sin(phi)];
      // times j for the field along a guide, where its phase counts; the plain name as it stands is the stored number
      const ahead = !!w.ahead && (!!o.wave || w.as === 'both'), [c, d] = ahead ? [-d0!, c0!] : [c0!, d0!], asStored = phi === 0 && !ahead;
      const read = (f: FieldData | null, comp: number | 'norm'): Float64Array => (f ? sourceValues({ ...s, field: f, comp } as Source, '') : new Float64Array(n));
      const size = (f: (i: number) => number) => { const a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = f(i); return a; };
      if (w.as === 'size') { const a = read(w.re, s.comp); return { re: size((i) => Math.abs(c) * a[i]!), im: null }; }
      if (s.comp === 'norm') {
        const nc = s.field.components, names = sp?.revolve ? [0, 1, 2] : Array.from({ length: nc }, (_, j) => j), P = names.map((j) => [read(w.re, j), w.im ? read(w.im, j) : null] as const), now = !!o.wave?.instant && !w.part;
        // the length of both parts together; of a part, or at an instant, that of the real vector
        return { re: size((i) => { let q = 0; for (const [a, b] of P) { const x = a[i]!, y = b?.[i] ?? 0, re = c * x - d * y, im = d * x + c * y; q += w.as === 'im' ? im * im : re * re; if (w.as === 'both' && !now) q += im * im; } return Math.sqrt(q); }), im: null };
      }
      const a = read(w.re, s.comp), b = w.im ? read(w.im, s.comp) : null;
      // points outside have no value in either part
      if (w.re === null) for (let i = 0; i < n; i++) if (Number.isNaN(b![i]!)) a[i] = NaN;
      const re = asStored || (!d && c === 1) ? a : size((i) => c * a[i]! - d * (b?.[i] ?? 0));
      if (w.as === 're') return { re, im: null };
      const im = asStored ? b : size((i) => d * a[i]! + c * (b?.[i] ?? 0));
      if (w.as === 'im') return { re: im!, im: null };
      if (w.as === 'abs') { if (!o.wave?.instant || w.part) return { re: size((i) => Math.hypot(a[i]!, b![i]!)), im: null }; return { re: size((i) => Math.abs(re[i]!)), im: null }; }
      return { re, im: o.wave?.instant && !w.part ? null : im };
    };
    const sourceValues = (s: Source, key: string): Float64Array => {
      const out = new Float64Array(n);
      const outside = (i: number) => ps.cell[i]! < 0;
      const mapped = (q: PointSet) => ({ ps: q as MappedSet, sol, step: stepAt, read: interp }), blank = (a: Float64Array) => { for (let i = 0; i < n; i++) if (outside(i)) a[i] = NaN; return a; };
      switch (s.k) {
        case 'coord':
          for (let i = 0; i < n; i++) {
            if (s.axis === 'rho' && sp?.revolve) out[i] = outside(i) ? NaN : ps.x[mesh.dim * i]!;   // from the axis of the copy
            else if (s.axis === 'rho') { const x = X[dim * i]!, y = X[dim * i + 1]!; out[i] = Math.sqrt(x * x + y * y); }
            else out[i] = X[dim * i + s.axis]!;
          }
          return out;
        case 'normal': case 'tangent': {
          const src = s.k === 'normal' ? ps.normal : ps.tangent;
          if (!src) throw new ExpressionError(`expression "${src0}": '${key}' needs a point set with ${s.k}s (a boundary, edge or cut line)`);
          for (let i = 0; i < n; i++) out[i] = src[dim * i + s.axis]!;
          return out;
        }
        case 'time': {
          const idx = o.step ?? Math.max(0, ...sol.fields.map((f) => f.step ?? 0));
          return out.fill(sol.steps!.values[idx] ?? NaN);
        }
        case 'field': {
          if (sp) return blank(mappedValues(mapped(ps), s.field, s.comp === 'norm' ? 'norm' : (namesOf(s.field.components)[s.comp] ?? '')));
          const { values } = interp(s.field, false), nc = s.field.components;
          for (let i = 0; i < n; i++) {
            if (outside(i)) { out[i] = NaN; continue; }
            if (s.comp === 'norm') { let q = 0; for (let j = 0; j < nc; j++) q += values[i * nc + j]! * values[i * nc + j]!; out[i] = Math.sqrt(q); }
            else out[i] = values[i * nc + s.comp]!;
          }
          return out;
        }
        case 'grad': {
          if (sp) return blank(mappedDerivative(mapped(ps), s.field, namesOf(s.field.components)[s.comp] ?? '', s.by));
          const { grad } = interp(s.field, true), nc = s.field.components;
          for (let i = 0; i < n; i++) {
            if (outside(i)) { out[i] = NaN; continue; }
            const o0 = (i * nc + s.comp) * dim;
            if (s.v === 'rho') {
              const x = ps.x[dim * i]!, y = ps.x[dim * i + 1]!, r = Math.sqrt(x * x + y * y);
              out[i] = (grad![o0]! * x + grad![o0 + 1]! * y) / r;
            } else out[i] = grad![o0 + s.v]!;
          }
          return out;
        }
        case 'def': throw new Error('internal: a named formula has both parts');
      }
    };
    const v = ce.run({ n, get }) as { s?: boolean; re: Float64Array | number; im: Float64Array | number | null };
    const re = v.s ? new Float64Array(n).fill(v.re as number) : Float64Array.from(v.re as Float64Array);
    // a real-valued expression can turn complex at run time (sqrt or log of a negative value): an error, never a real part
    const im = v.im;
    if (ce.complex) { for (let i = 0; i < n; i++) if (ps.cell[i]! < 0) re[i] = NaN; return { re, im: im === null ? null : typeof im === 'number' ? new Float64Array(n).fill(im) : Float64Array.from(im) }; }
    if (typeof im === 'number' ? im !== 0 : im && im.some((q, i) => q !== 0 && !Number.isNaN(q) && ps.cell[i]! >= 0)) throw new ExpressionError(`expression "${src0}" is complex at some points (sqrt, log or a fractional power of a negative value)`);
    for (let i = 0; i < n; i++) if (ps.cell[i]! < 0) re[i] = NaN;
    return { re, im: null };
  };
  const evaluate = (ps: PointSet): Float64Array => evaluateBoth(ps).re;
  const d0 = ce.constant ? 0 : degreeOf(ce.ast, (x) => degree.get(x) ?? 0), d = d0 === 3 && old ? 4 : d0;   // a product of parts by their old names counts with amplitudes too
  const out: FieldExpr = {
    complex: ce.complex, differs: (ce.complex || amplitude) && d === 3, motion: d === 0 ? 'none' : d === 1 ? 'linear' : d === 4 ? 'amplitudes' : 'formula', waves, still: [...still],
    src: src0, unit: ce.unit, dim: ce.dim, continuous: ce.continuous,
    constant: ce.constant && !ce.complex ? ce.constant.re : null, fields: [...fieldsRead], elementValued, same, evaluate, partial: [...partial.values()],
    unsolvedAt: (ps) => {
      let out: Uint8Array | null = null;
      for (const on of new Set([...partial.values()].map((x) => x.cells))) {
        const q = onSolvedSide(ps, on);
        for (let i = 0; i < ps.n; i++) if (q.cell[i]! < 0 && ps.cell[i]! >= 0) (out ??= new Uint8Array(ps.n))[i] = 1;
      }
      return out;
    },
  };
  both.set(out, evaluateBoth);
  return out;
}

/** One-call form: an expression at points ([[x, y], ...] or flat). Values NaN outside the mesh. */
export function evaluateExpr(sol: Solution, src: string, points: ArrayLike<number> | readonly (readonly number[])[] | PointSet, o: ExprOptions & { mesh?: Mesh; snap?: number } = {}): { values: Float64Array; unit: string; dim: number[]; continuous: boolean } {
  const mesh = meshOf(sol, o.mesh);
  const ps = isPointSet(points) ? points : locatePoints(mesh, points, o.snap ? { snap: o.snap } : {});
  const c = compileFieldExpr(sol, src, { ...o, mesh, space: ps.map?.space ?? null });
  return { values: c.evaluate(ps), unit: c.unit, dim: c.dim, continuous: c.continuous };
}

export function isPointSet(p: unknown): p is PointSet {
  return !!p && typeof p === 'object' && 'cell' in p && 'ref' in p && 'mesh' in p;
}

