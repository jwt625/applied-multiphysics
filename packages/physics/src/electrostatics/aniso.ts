// SPDX-License-Identifier: GPL-3.0-or-later
// Anisotropic permittivity for electrostatics (lane MG, DevLog-036 R3; request R3 of DevLog-032 s.4).
// Per cell: scalar eps_r (isotropic), or a uniaxial tensor eps_r.perp / eps_r.par (crystal frame, c axis = crystal z)
// rotated to the lab frame with the material's crystal orientation: eps_lab = A diag(perp, perp, par) A^T,
// v_lab = A v_crystal (modes/crystal.mjs labFromCrystal; lab x lateral, y film normal, z propagation).
// 2D (per unit length, fields invariant along z): only the in-plane block [xx, xy, yy] enters div(eps grad V); the
// xz / yz components give D_z, which has no z derivative, so any crystal orientation is admissible.
// 3D: the full tensor [xx, xy, xz, yy, yz, zz]. An orientation there may also be two crystal directions along model axes
// (x, y, z; elastic/crystal.ts), as for the other 3D physics; the 2D section reads cut and propagation.
// Crystal orientations: physics settings.crystals and the settings.crystals of every spec coupling whose from or to
// is this physics (e.g. the electro-optic coupling), merged by modes/coupled.ts mergeCrystals (one orientation per
// material; conflicting definitions are an error).

import { because } from '../common/missing.ts';
import type { Mesh, RunContext, Spec } from '@amp/spec/types';
import { resolveQuantity, resolveParams } from '@amp/spec';
import { elementSlots } from '@amp/core/la/sparse';
import { NPC, nCells, nNodes, selectEntities } from '../common/mesh.ts';
import { cellPattern, cellOrder, type Assembled } from '../common/scalar.ts';
import { defaultRule, gatherX, physGrad, shapeTable } from '../common/lagrange.ts';
import { physicsNode, q as quantityOf } from '../common/ctx.ts';
import { mergeCrystals, type Crystal } from '../modes/coupled.ts';
import { mat3 } from '../modes/crystal.mjs';
import { orientationMatrix, type OrientationSpec } from '../elastic/crystal.ts';

type Props = Record<string, number>;

/** Uniaxial eps_r of a material: flattened keys eps_r.perp / eps_r.par, else a spec override tensor object. */
export function uniaxialEps(spec: Spec, props: Props | undefined, matId: string, who = 'electrostatics'): { perp: number; par: number } | null {
  const p = props?.['eps_r.perp'], q = props?.['eps_r.par'];
  if (typeof p === 'number' && typeof q === 'number') return { perp: p, par: q };
  const mat = (spec.materials ?? []).find((m) => m.id === matId) as { override?: Record<string, unknown> } | undefined;
  const ov = mat?.override?.eps_r as { symmetry?: unknown; unit?: string; components?: Record<string, unknown> } | undefined;
  if (!ov || typeof ov !== 'object' || ov.symmetry === undefined) return null;
  if (ov.symmetry !== 'uniaxial' || !ov.components) throw new Error(`${who}: materials.${matId}.override.eps_r: symmetry '${String(ov.symmetry)}' not supported (uniaxial perp / par)`);
  const { scope } = resolveParams(spec.params ?? {});
  const get = (k: string): number => {
    const v = ov.components![k];
    if (v === undefined) throw new Error(`${who}: materials.${matId}.override.eps_r.components.${k} is missing`);
    const r = resolveQuantity(typeof v === 'number' && ov.unit ? { value: v, unit: ov.unit } : v, scope);
    if (r.na) throw new Error(`${who}: materials.${matId}.override.eps_r.components.${k} is N/A`);
    return r.si;
  };
  return { perp: get('perp'), par: get('par') };
}

/** Lists of crystal orientations an electrostatics physics reads: its settings.crystals and those of its spec couplings. */
function crystalLists(spec: Spec, physicsId: string): Array<{ from: string; list: unknown }> {
  const ph = physicsNode(spec, physicsId) as { settings?: { crystals?: unknown } };
  const cps = ((spec as { couplings?: Array<{ id: string; from: string; to: string; settings?: { crystals?: unknown } }> }).couplings ?? [])
    .filter((c) => (c.from === physicsId || c.to === physicsId) && c.settings?.crystals !== undefined);
  return [
    { from: `physics '${physicsId}' settings`, list: ph.settings?.crystals },
    ...cps.map((c) => ({ from: `coupling '${c.id}' settings`, list: c.settings!.crystals })),
  ];
}
/** Crystal orientations for an electrostatics physics in 2D: its settings.crystals and those of its spec couplings. */
export function electrostaticsCrystals(spec: Spec, physicsId: string): Map<string, Crystal> {
  const lists = crystalLists(spec, physicsId);
  for (const { from, list } of lists) for (const c of Array.isArray(list) ? list as OrientationSpec[] : []) if (c.cut === undefined || c.propagation === undefined) throw new Error(`${from}: crystals of '${c.material}': a 2D section takes cut (crystal axis along model y) and propagation (crystal axis along the depth); two of x, y, z are read in 3D only`);
  return mergeCrystals(spec, lists);
}
/** Direction of the crystal axis (par) in the model, per material (3D). */
function crystalAxes(spec: Spec, physicsId: string): Map<string, number[]> {
  const out = new Map<string, { axis: number[]; from: string }>(), mats = (spec.materials ?? []).map((m) => m.id);
  for (const { from, list } of crystalLists(spec, physicsId)) for (const c of (list ?? []) as OrientationSpec[]) {
    if (!mats.includes(c.material)) throw new Error(`${from}: crystals names the material '${c.material}', which the model does not have (${mats.join(', ')})`);
    const axis = orientationMatrix(c, c.rotation !== undefined ? quantityOf(spec, c.rotation, `crystals rotation of '${c.material}'`) : 0).map((r) => r[2]!), prev = out.get(c.material);
    // the two ends of the axis are alike
    if (prev && Math.abs(Math.abs(axis.reduce((t, v, i) => t + v * prev.axis[i]!, 0)) - 1) > 1e-9) throw new Error(`crystal orientation of material '${c.material}' differs between ${prev.from} and ${from}`);
    out.set(c.material, { axis, from });
  }
  return new Map([...out].map(([k, v]) => [k, v.axis]));
}

export interface CellPermittivity {
  mask: Uint8Array;
  /** scalar eps_r per cell (NaN outside the physics and on anisotropic cells) */
  epsR: Float64Array;
  /** relative tensor per cell, in 2D [xx, xy, yy], in 3D [xx, xy, xz, yy, yz, zz]; isotropic cells diagonal */
  tensor?: Float64Array;
  /** material ids with an anisotropic permittivity */
  aniso: string[];
}

/**
 * Permittivity per cell of the physics domain. Returns undefined when no material of the domain is anisotropic (the
 * caller then keeps the scalar path, cellProps). Scalar eps_r wins over tensor keys when a material has both.
 */
export function cellPermittivity(ctx: RunContext): CellPermittivity | undefined {
  const spec = ctx.spec as Spec, m = ctx.mesh, nc = nCells(m);
  const phys = physicsNode(spec, ctx.physicsId);
  const physDoms = new Set(selectEntities(m.entities, 'domains', phys.select));
  const mats = spec.materials ?? [];
  const owner = new Int32Array(m.entities.domains.length).fill(-1);
  mats.forEach((mat, k) => {
    for (const d of selectEntities(m.entities, 'domains', mat.select)) {
      if (owner[d]! >= 0) throw new Error(`domain ${m.entities.domains[d]!.id} selected by materials '${mats[owner[d]!]!.id}' and '${mat.id}'`);
      owner[d] = k;
    }
  });
  const used = new Set<number>();
  for (const d of physDoms) if (owner[d]! >= 0) used.add(owner[d]!);
  const uni = new Map<number, { perp: number; par: number }>();
  for (const k of used) {
    const id = mats[k]!.id, rec = ctx.materials[id];
    if (typeof rec?.eps_r === 'number' && Number.isFinite(rec.eps_r)) continue;
    const u = uniaxialEps(spec, rec, id);
    if (u) uni.set(k, u);
  }
  if (!uni.size) return undefined;
  if (m.axisym) throw new Error(`electrostatics: a permittivity that depends on the direction (material ${[...uni.keys()].map((k) => `'${mats[k]!.id}'`).join(', ')}) is solved in 2D sections and in 3D, not in axisymmetric models`);
  const solid = m.dim === 3, nt = solid ? 6 : 3;
  const crystals = solid ? new Map<string, Crystal>() : electrostaticsCrystals(spec, ctx.physicsId), axes = solid ? crystalAxes(spec, ctx.physicsId) : new Map<string, number[]>();
  const lab = new Map<number, number[]>();
  for (const [k, u] of uni) {
    const id = mats[k]!.id;
    if (!(u.perp > 0 && u.par > 0) || !Number.isFinite(u.perp) || !Number.isFinite(u.par)) throw new Error(`electrostatics: material '${id}' eps_r perp ${u.perp}, par ${u.par} must be finite and > 0`);
    if (solid) {
      const a = axes.get(id);
      if (!a) throw new Error(`electrostatics: material '${id}' has two permittivities (perp ${u.perp}, par ${u.par} along the crystal axis z) but no orientation. List it under crystals in the settings of physics '${ctx.physicsId}', e.g. {material: ${id}, x: [1, 0, 0], z: [0, 0, 1]} = crystal directions along two model axes`);
      lab.set(k, ([[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]] as const).map(([i, j]) => (i === j ? u.perp : 0) + (u.par - u.perp) * a[i]! * a[j]!));
      continue;
    }
    const c = crystals.get(id);
    if (!c) throw new Error(`electrostatics: material '${id}' has a uniaxial eps_r (perp, par) but no crystal orientation (physics settings.crystals or a coupling's settings.crystals: [{material: ${id}, cut, propagation}])`);
    const T = mat3.mul(mat3.mul(c.A, mat3.diag(u.perp, u.perp, u.par)), mat3.T(c.A));
    lab.set(k, [T[0]!, 0.5 * (T[1]! + T[3]!), T[4]!]);
  }
  const mask = new Uint8Array(nc), epsR = new Float64Array(nc).fill(NaN), tensor = new Float64Array(nt * nc).fill(NaN);
  for (let c = 0; c < nc; c++) {
    const d = m.cells.domain[c]!;
    if (!physDoms.has(d)) continue;
    const k = owner[d]!;
    if (k < 0) throw new Error(`domain ${m.entities.domains[d]!.id} has no material`);
    const t = lab.get(k);
    if (t) tensor.set(t, nt * c);
    else {
      const id = mats[k]!.id, rec = ctx.materials[id];
      if (!rec) throw new Error(`material '${id}' not resolved in ctx.materials`);
      const v = rec.eps_r;
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`material '${id}' has no value for 'eps_r'${because(ctx, id, 'eps_r')}`);
      epsR[c] = v;
      tensor.set(solid ? [v, 0, 0, v, 0, v] : [v, 0, v], nt * c);
    }
    mask[c] = 1;
  }
  return { mask, epsR, tensor, aniso: [...uni.keys()].map((k) => mats[k]!.id) };
}

/** Row and column of the tensor per cell entry: D = eps G. */
const AT: Record<number, number[]> = { 2: [0, 1, 1, 2], 3: [0, 1, 2, 1, 3, 4, 2, 4, 5] };
/** K_ab = int G_a . (eps0 eps) G_b dV (2D: per unit length) with a symmetric tensor per cell, [xx, xy, yy] or [xx, xy, xz, yy, yz, zz] (absolute, F/m). */
export function assembleTensor(mesh: Mesh, eps: Float64Array, mask: Uint8Array): Assembled {
  const type = mesh.cells.type, dim = mesh.dim, k = NPC[type], nc = nCells(mesh), nn = nNodes(mesh);
  const pat = cellPattern(mesh);
  const slots = elementSlots(pat, mesh.cells.conn, k) as Int32Array;
  // same rule as assembleCells (degree 2 * order: exact for straight P1 / P2 with a constant coefficient; hex8: 3)
  const r = defaultRule(type, type === 'hex8' ? 3 : 2 * cellOrder(mesh));
  const t = shapeTable(type, r), at = AT[dim]!, nt = dim === 3 ? 6 : 3;
  const K = new Float64Array(pat.nnz), active = new Uint8Array(nn);
  const X = new Float64Array(dim * k), G = new Float64Array(dim * k), Ke = new Float64Array(k * k), D = new Float64Array(dim);
  for (let e = 0; e < nc; e++) {
    if (!mask[e]) continue;
    gatherX(mesh.nodes, dim, mesh.cells.conn, e, k, X);
    Ke.fill(0);
    for (let q = 0; q < r.n; q++) {
      const w = physGrad(t, q, X, dim, G) * r.wts[q]!;
      for (let a = 0; a < k; a++) {
        for (let i = 0; i < dim; i++) { let s = 0; for (let j = 0; j < dim; j++) s += eps[nt * e + at[dim * i + j]!]! * G[dim * a + j]!; D[i] = s; }
        for (let b = a; b < k; b++) { let s = 0; for (let i = 0; i < dim; i++) s += D[i]! * G[dim * b + i]!; Ke[k * a + b]! += s * w; }
      }
    }
    const base = k * k * e;
    for (let a = 0; a < k; a++) {
      active[mesh.cells.conn[k * e + a]!] = 1;
      for (let b = 0; b < k; b++) K[slots[base + k * a + b]!]! += Ke[a <= b ? k * a + b : k * b + a]!;
    }
  }
  return { pat, K, active };
}
