// SPDX-License-Identifier: GPL-3.0-or-later
// Direction-dependent elasticity (DevLog-072): stiffness tensor per material in the model frame, and its reduction to the
// 3D, plane strain, plane stress and axisymmetric models. A material takes part when the physics settings list its
// orientation (`crystals`) or when the model itself gives a tensor (override C or compliance; axes of the tensor = model
// axes unless listed). Library crystals that are not listed stay isotropic (prepareRun says so in a note).
// sigma = C (eps - e0 m) with a stress-free strain e0 equal in all directions; law.beta = C m reduced to the model.

import type { RunContext, Spec } from '@amp/spec/types';
import { selectEntities, nCells } from '../common/mesh.ts';
import { physicsNode, q } from '../common/ctx.ts';
import { labFromCrystal } from '../modes/crystal.mjs';
import { STIFFNESS_COMPONENTS, COMPLIANCE_COMPONENTS, materialTensor, rotateStiffness, stiffnessMatrix, type Mat } from '../coupled/tensors.ts';
import { voigtSize, type SolidModel } from '../coupled/assemble.ts';
import { FRESH } from '@amp/spec/fresh';

/** Crystals of a solid problem: index per cell (-1 = isotropic, E and nu) into the stiffness tensors in the model frame. */
export interface CrystalCells { of: Int32Array; C: Mat[]; names?: string[] }
/** Constitutive law of one crystal in one model: sigma = D eps - beta e0 (strain rows of the model), row-major. */
export interface CrystalLaw { D: Float64Array; beta: Float64Array; /** plane strain: out-of-plane stress = zz . eps - zzBeta e0 */ zz?: Float64Array; zzBeta?: number }

/** Orientation entry: two model axes as directions in the axes of the tensor, or cut / propagation. */
export interface OrientationSpec { material: string; x?: number[]; y?: number[]; z?: number[]; cut?: string; propagation?: string; rotation?: unknown }

/** Reasons why an orientation entry is not usable (empty = fine). */
export function orientationIssues(c: OrientationSpec): string[] {
  const dirs = (['x', 'y', 'z'] as const).filter((k) => c[k] !== undefined), old = c.cut !== undefined || c.propagation !== undefined;
  if (old && dirs.length) return ['give two of x, y, z, or cut and propagation, not both'];
  if (old) return c.cut === undefined || c.propagation === undefined ? ['cut and propagation belong together'] : [];
  if (dirs.length !== 2) return [`give exactly two of x, y, z (crystal direction along that model axis, e.g. x: [1, 1, 0], z: [0, 0, 1]); the third follows`];
  const [a, b] = dirs.map((k) => c[k]!) as [number[], number[]], n = (v: number[]) => Math.hypot(...v);
  if (!(n(a) > 0) || !(n(b) > 0)) return ['a direction must not be zero'];
  const cos = (a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!) / (n(a) * n(b));
  return Math.abs(cos) > 1e-6 ? [`the directions ${dirs.join(' and ')} are not perpendicular (${(Math.acos(Math.min(1, Math.max(-1, cos))) * 180 / Math.PI).toFixed(3)} deg)`] : [];
}

/** Rotation R with v_model = R v_crystal; rows = model axes in the axes of the tensor. `turn` (rad): counter-clockwise turn of the model frame about its z axis. */
export function orientationMatrix(c: OrientationSpec, turn = 0): Mat {
  const bad = orientationIssues(c);
  if (bad.length) throw new Error(`crystal orientation of '${c.material}': ${bad.join('; ')}`);
  let R: Mat;
  if (c.cut !== undefined) { const A = labFromCrystal(c.cut, c.propagation!); R = [A.slice(0, 3), A.slice(3, 6), A.slice(6, 9)]; }
  else {
    const unit = (v: number[]) => { const n = Math.hypot(...v); return v.map((t) => t / n); };
    const cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
    const x = c.x && unit(c.x), y = c.y && unit(c.y), z = c.z && unit(c.z);
    // exactly orthonormal: the second direction is made perpendicular to the first
    const fix = (a: number[], b: number[]) => { const s = a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!; return unit(b.map((t, i) => t - s * a[i]!)); };
    if (z && x) { const X = fix(z, x); R = [X, cross(z, X), z]; }
    else if (z && y) { const Y = fix(z, y); R = [cross(Y, z), Y, z]; }
    else { const Y = fix(x!, y!); R = [x!, Y, cross(x!, Y)]; }
  }
  if (!turn) return R;
  const k = Math.cos(turn), s = Math.sin(turn);
  return [R[0]!.map((v, i) => k * v + s * R[1]![i]!), R[1]!.map((v, i) => k * v - s * R[0]![i]!), R[2]!];
}

/** Inverse of a symmetric positive definite matrix; null when it is not positive definite. */
export function invertSpd(A: Mat): Mat | null {
  const n = A.length, L = A.map((r) => r.map(() => 0));
  // unit-free: scale by the diagonal first
  const d = A.map((r, i) => Math.sqrt(r[i]!));
  if (d.some((v) => !(v > 0) || !Number.isFinite(v))) return null;
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i]![j]! / (d[i]! * d[j]!);
    for (let k = 0; k < j; k++) s -= L[i]![k]! * L[j]![k]!;
    if (i === j) { if (!(s > 1e-12)) return null; L[i]![i] = Math.sqrt(s); } else L[i]![j] = s / L[j]![j]!;
  }
  const inv = A.map((r) => r.map(() => 0));
  for (let c = 0; c < n; c++) {
    const y = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) { let s = i === c ? 1 : 0; for (let k = 0; k < i; k++) s -= L[i]![k]! * y[k]!; y[i] = s / L[i]![i]!; }
    for (let i = n - 1; i >= 0; i--) { let s = y[i]!; for (let k = i + 1; k < n; k++) s -= L[k]![i]! * y[k]!; y[i] = s / L[i]![i]!; }
    for (let i = 0; i < n; i++) inv[i]![c] = y[i]! / (d[i]! * d[c]!);
  }
  return inv.map((r, i) => r.map((v, j) => 0.5 * (v + inv[j]![i]!)));
}

const NAMES = ['xx', 'yy', 'zz', 'yz', 'xz', 'xy'];

/** Plane strain. In a function without a loop: some versions of V8 give the number of a record made behind a loop to an earlier record. */
const planeStrain = (C: Mat, I: readonly number[], m: (row: number[]) => number): CrystalLaw => ({ ...FRESH, D: Float64Array.from(I.flatMap((i) => I.map((j) => C[i]![j]!))), beta: Float64Array.from(I, (i) => m(C[i]!)), zz: Float64Array.from(I, (j) => C[2]![j]!), zzBeta: m(C[2]!) });

/** Law of a crystal (stiffness in the model frame, Voigt xx yy zz yz xz xy) in a solid model. Axisymmetric: frame x = r, y = around the axis, z = axis. */
export function crystalLaw(model: SolidModel, C: Mat, name = 'crystal'): CrystalLaw {
  const S = invertSpd(C), who = `elastic: material '${name}'`;
  if (!S) throw new Error(`${who}: the stiffness tensor is not positive definite, so no stable solid has it; check the components`);
  const big = Math.max(...C.map((r, i) => r[i]!)), m = (row: number[]) => row[0]! + row[1]! + row[2]!;
  if (model === '3d') return { D: Float64Array.from(C.flat()), beta: Float64Array.from(C, m) };
  if (model === 'plane-strain') {
    const I = [0, 1, 5];
    for (const i of I) for (const j of [3, 4]) if (Math.abs(C[i]![j]!) > 1e-9 * big) throw new Error(`${who}: in this orientation strain in the section (${NAMES[i]}) also causes shear out of the section (${NAMES[j]}), so the section does not stay flat and plane strain does not apply. Turn the crystal so that the section is a mirror plane, or use a 3D model`);
    return planeStrain(C, I, m);
  }
  if (model === 'plane-stress') {
    const I = [0, 1, 5], D = invertSpd(I.map((i) => I.map((j) => S[i]![j]!)))!;
    return { D: Float64Array.from(D.flat()), beta: Float64Array.from(D, (r) => r[0]! + r[1]!) };
  }
  // axisymmetric: only a tensor that no turn about the axis changes keeps the deformation axisymmetric
  const want: Mat = C.map((r) => r.map(() => 0));
  const a = 0.5 * (C[0]![0]! + C[1]![1]!), b = C[0]![1]!, c = 0.5 * (C[0]![2]! + C[1]![2]!), g = 0.5 * (C[3]![3]! + C[4]![4]!);
  want[0]![0] = want[1]![1] = a; want[0]![1] = want[1]![0] = b; want[0]![2] = want[2]![0] = want[1]![2] = want[2]![1] = c;
  want[2]![2] = C[2]![2]!; want[3]![3] = want[4]![4] = g; want[5]![5] = (a - b) / 2;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (Math.abs(C[i]![j]! - want[i]![j]!) > 1e-6 * big) throw new Error(`${who}: its stiffness changes when it is turned about the axis (${NAMES[i]}, ${NAMES[j]}), so the deformation is not axisymmetric. Use a 3D model, or a tensor that is the same in all directions around the axis (hexagonal, z along the axis)`);
  const z = C[2]![2]!, D = [a, c, b, 0, c, z, c, 0, b, c, a, 0, 0, 0, 0, g];
  return { D: Float64Array.from(D), beta: Float64Array.of(a + b + c, 2 * c + z, a + b + c, 0) };
}

const laws = new WeakMap<CrystalCells, Map<SolidModel, CrystalLaw[]>>();
/** Law of cell e, or null where the cell is isotropic. */
export function lawOf(c: CrystalCells | undefined, model: SolidModel, e: number): CrystalLaw | null {
  const i = c ? c.of[e]! : -1;
  if (i < 0) return null;
  let by = laws.get(c!);
  if (!by) laws.set(c!, (by = new Map()));
  let l = by.get(model);
  if (!l) by.set(model, (l = c!.C.map((C, k) => crystalLaw(model, C, c!.names?.[k]))));
  return l[i]!;
}
export const strainRows = (model: SolidModel): number => voigtSize(model);

/** Which elastic tensor the model itself gives for a material, if any. */
export const ownTensor = (mat: { override?: Record<string, unknown> }): 'C' | 'compliance' | null => {
  const has = (k: string) => k in (mat.override ?? {});
  return has('C') ? 'C' : has('compliance') ? 'compliance' : null;
};

/** Ids of the materials that the elastic physics solves with a tensor: listed in settings.crystals, or tensor in the model. */
export function crystalMaterials(spec: Spec, physicsId: string): Set<string> {
  const ph = physicsNode(spec, physicsId) as { settings?: { crystals?: OrientationSpec[] } };
  return new Set([...(ph.settings?.crystals ?? []).map((c) => c.material), ...(spec.materials ?? []).filter((m) => ownTensor(m as { override?: Record<string, unknown> })).map((m) => m.id)]);
}

/** Elastic settings that a coupled study with its own equations does not read: reasons to stop. `where` = what to do about an orientation; null: it is read. */
export function unreadElasticSettings(ph: { id?: string; settings?: unknown; bcs?: Array<{ id: string; type: string; settings?: Record<string, unknown> }> }, study: string, where: string | null): string[] {
  const s = (ph.settings ?? {}) as { crystals?: unknown; reactions?: unknown }, out: string[] = [];
  if (s.crystals !== undefined && where !== null) out.push(`${ph.id}: settings.crystals is not used in ${study}; ${where}`);
  if (s.reactions) out.push(`${ph.id}: settings.reactions is not available in ${study}; remove it`);
  return out;
}

/** Stiffness tensor of a material in its own axes: C or the inverse of `compliance`, from the model or the library; null when it has none. */
export function stiffnessOf(spec: Spec, materials: RunContext['materials'], mat: { id: string; override?: Record<string, unknown> }): Mat | null {
  const own = ownTensor(mat);
  if (own && 'C' in (mat.override ?? {}) && 'compliance' in (mat.override ?? {})) throw new Error(`material '${mat.id}': give C or compliance, not both`);
  if (own === 'compliance') {
    const s = materialTensor(spec, materials, mat.id, 'compliance', COMPLIANCE_COMPONENTS)!;
    const inv = invertSpd(stiffnessMatrix(s.sym, Object.fromEntries(Object.entries(s.c).map(([k, v]) => [k.replace('S', 'C'), v]))));
    if (!inv) throw new Error(`material '${mat.id}': the compliance tensor is not positive definite, so no stable solid has it; check the components (S12 = -nu12 / E1)`);
    return inv;
  }
  const t = materialTensor(spec, materials, mat.id, 'C', STIFFNESS_COMPONENTS);
  return t && stiffnessMatrix(t.sym, t.c);
}

/** Note for a material solved with a tensor while the model also gives E or nu; null when it gives neither. */
export const unusedModuli = (mat: { id: string; override?: Record<string, unknown> }): string | null =>
  ['E', 'nu'].some((k) => k in (mat.override ?? {})) ? `material '${mat.id}': E and nu of the model are not used, the stiffness tensor is` : null;

const AXES = ['x', 'y', 'z'];
/** Where the axes of a crystal lie in the model. R maps components of the crystal to those of the model: its columns are the crystal axes. */
export function crystalAxes(R: Mat | null): string {
  if (!R || R.every((row, i) => row.every((v, j) => Math.abs(v - (i === j ? 1 : 0)) < 1e-9))) return 'crystal axes x, y, z along the model axes x, y, z';
  return AXES.map((name, j) => {
    const v = R.map((row) => row[j]!), i = v.findIndex((c) => Math.abs(Math.abs(c) - 1) < 1e-9);
    return `crystal axis ${name} along ${i >= 0 ? `${v[i]! < 0 ? '-' : ''}${AXES[i]}` : `(${v.map((c) => Number(c.toFixed(3)) + 0).join(', ')})`}`;
  }).join(', ') + ' of the model';
}
/** Which stiffness a crystal is solved with: one sentence, the same in every study that uses the tensor. */
export const crystalNote = (id: string, R: Mat | null): string => `material '${id}': solved with the stiffness of the crystal, which depends on the direction (tensor C); ${crystalAxes(R)}`;

/** Crystals of the physics on its mesh (undefined when every material is isotropic), with notes for the solution. */
export function crystalsOfPhysics(ctx: RunContext): { cells: CrystalCells; notes: string[] } | undefined {
  const spec = ctx.spec, m = ctx.mesh, ph = physicsNode(spec, ctx.physicsId) as { select: string[]; settings?: { crystals?: OrientationSpec[] } };
  const list = ph.settings?.crystals ?? [], ids = crystalMaterials(spec, ctx.physicsId);
  if (!ids.size) return undefined;
  const seen = new Set<string>();
  for (const c of list) {
    if (!(spec.materials ?? []).some((x) => x.id === c.material)) throw new Error(`elastic '${ctx.physicsId}': crystals names the material '${c.material}', which the model does not have (${(spec.materials ?? []).map((x) => x.id).join(', ')})`);
    if (seen.has(c.material)) throw new Error(`elastic '${ctx.physicsId}': crystals lists the material '${c.material}' twice`);
    seen.add(c.material);
  }
  const mine = new Set(selectEntities(m.entities, 'domains', ph.select)), at = new Int32Array(m.entities.domains.length).fill(-1);
  const C: Mat[] = [], names: string[] = [], notes: string[] = [];
  for (const mat of spec.materials ?? []) {
    if (!ids.has(mat.id)) continue;
    const doms = selectEntities(m.entities, 'domains', mat.select).filter((d) => mine.has(d));
    if (!doms.length) continue;
    const none = unusedModuli(mat);
    if (none) notes.push(none);
    const own = stiffnessOf(spec, ctx.materials, mat);
    if (!own) throw new Error(`elastic '${ctx.physicsId}': crystals lists the material '${mat.id}', which has no stiffness tensor C. Give C in the material (override), or take it off the list to use E and nu`);
    let T: Mat = own;
    const o = list.find((c) => c.material === mat.id);
    const R = o ? orientationMatrix(o, o.rotation !== undefined ? q(spec, o.rotation, `crystals rotation of '${mat.id}'`) : 0) : null;
    if (R) T = rotateStiffness(T, R);
    notes.push(R ? crystalNote(mat.id, R) : `${crystalNote(mat.id, null)}. List the material under crystals in the settings of physics '${ctx.physicsId}' to turn it`);
    // round-off of the turn: the tensor stays symmetric
    T = T.map((r, i) => r.map((v, j) => 0.5 * (v + T[j]![i]!)));
    for (const d of doms) at[d] = C.length;
    C.push(T); names.push(mat.id);
  }
  if (!C.length) return undefined;
  const of = new Int32Array(nCells(m));
  for (let e = 0; e < of.length; e++) of[e] = at[m.cells.domain[e]!]!;
  return { cells: { of, C, names }, notes };
}
