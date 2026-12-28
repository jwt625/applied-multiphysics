// SPDX-License-Identifier: GPL-3.0-or-later
// Crystal tensors for the monolithic couplings (lane MT, DevLog-033): stiffness C (6x6 Voigt, Pa), piezoelectric
// stress constants e (3x6, C/m^2) and permittivity (3x3) from independent components per symmetry, and their
// rotation to the model frame. Voigt order (xx, yy, zz, yz, xz, xy) with engineering shear strains, so C_IJ = c_ijkl
// and e_iJ = e_ikl without factors. Matrix forms (crystal frame; z = c / poling axis):
//   hexagonal-6mm (poled ceramics, e.g. PZT): C11 C12 C13 C33 C44, C66 = (C11 - C12) / 2; e31 e33 e15:
//     e = [[0, 0, 0, 0, e15, 0], [0, 0, 0, e15, 0, 0], [e31, e31, e33, 0, 0, 0]]
//   trigonal-3m (LiNbO3, LiTaO3; x = a axis, mirror plane = y-z, the convention of materials/ trigonal-3m r_eo):
//     C = [[C11, C12, C13, C14, 0, 0], [C12, C11, C13, -C14, 0, 0], [C13, C13, C33, 0, 0, 0],
//          [C14, -C14, 0, C44, 0, 0], [0, 0, 0, 0, C44, C14], [0, 0, 0, 0, C14, (C11 - C12) / 2]]
//     e = [[0, 0, 0, 0, e15, -e22], [-e22, e22, 0, e15, 0, 0], [e31, e31, e33, 0, 0, 0]]
//   tetragonal-4mm: as 6mm with an independent C66 (C11 C12 C13 C33 C44 C66; e15 e31 e33), e.g. for data sets that
//     list C66 apart from (C11 - C12) / 2;
//   triclinic: every component given (21 of C, 18 of e as e11 .. e36), for measured or rounded sets that no symmetry fits;
//   cubic: C11 C12 C44; orthotropic: nine constants (mirror planes = coordinate planes); isotropic: from E, nu.
// Rotation: R (3x3) maps crystal-frame components to model-frame components (columns of R = crystal axes in the
// model frame); c'_ijkl = R_ia R_jb R_kc R_ld c_abcd, e'_ijk = R_ia R_jb R_kc e_abc, eps'_ij = R_ia R_jb eps_ab.
// Euler angles ZXZ: R = Rz(phi) Rx(theta) Rz(psi).

import { resolveQuantity } from '@amp/spec';
import type { RunContext, Spec } from '@amp/spec/types';
import { specScope } from '../common/ctx.ts';

export type Mat = number[][];

export const STIFFNESS_COMPONENTS: Record<string, readonly string[]> = {
  'hexagonal-6mm': ['C11', 'C12', 'C13', 'C33', 'C44'],
  'tetragonal-4mm': ['C11', 'C12', 'C13', 'C33', 'C44', 'C66'],
  'trigonal-3m': ['C11', 'C12', 'C13', 'C14', 'C33', 'C44'],
  cubic: ['C11', 'C12', 'C44'],
  orthotropic: ['C11', 'C22', 'C33', 'C12', 'C13', 'C23', 'C44', 'C55', 'C66'],
  triclinic: [1, 2, 3, 4, 5, 6].flatMap((i) => [1, 2, 3, 4, 5, 6].filter((j) => j >= i).map((j) => `C${i}${j}`)),
};
/** Compliance S = C^-1 (Voigt, engineering shear): S11 = 1 / E1, S12 = -nu12 / E1, S44 = 1 / G23, S55 = 1 / G13, S66 = 1 / G12. */
export const COMPLIANCE_COMPONENTS: Record<string, readonly string[]> = {
  orthotropic: ['S11', 'S22', 'S33', 'S12', 'S13', 'S23', 'S44', 'S55', 'S66'],
};
export const PIEZO_COMPONENTS: Record<string, readonly string[]> = {
  'hexagonal-6mm': ['e15', 'e31', 'e33'],
  'tetragonal-4mm': ['e15', 'e31', 'e33'],
  'trigonal-3m': ['e15', 'e22', 'e31', 'e33'],
  triclinic: [1, 2, 3].flatMap((i) => [1, 2, 3, 4, 5, 6].map((j) => `e${i}${j}`)),
};
export const PERMITTIVITY_COMPONENTS: Record<string, readonly string[]> = { uniaxial: ['perp', 'par'] };

const get = (c: Record<string, number>, k: string): number => {
  const v = c[k];
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`tensor component ${k} missing or N/A`);
  return v;
};

export function stiffnessMatrix(sym: string, c: Record<string, number>): Mat {
  if (sym === 'hexagonal-6mm') {
    const [a, b, d, z, f] = ['C11', 'C12', 'C13', 'C33', 'C44'].map((k) => get(c, k)) as [number, number, number, number, number];
    return [[a, b, d, 0, 0, 0], [b, a, d, 0, 0, 0], [d, d, z, 0, 0, 0], [0, 0, 0, f, 0, 0], [0, 0, 0, 0, f, 0], [0, 0, 0, 0, 0, (a - b) / 2]];
  }
  if (sym === 'tetragonal-4mm') {
    const [a, b, d, z, f, h] = ['C11', 'C12', 'C13', 'C33', 'C44', 'C66'].map((k) => get(c, k)) as [number, number, number, number, number, number];
    return [[a, b, d, 0, 0, 0], [b, a, d, 0, 0, 0], [d, d, z, 0, 0, 0], [0, 0, 0, f, 0, 0], [0, 0, 0, 0, f, 0], [0, 0, 0, 0, 0, h]];
  }
  if (sym === 'trigonal-3m') {
    const [a, b, d, g, z, f] = ['C11', 'C12', 'C13', 'C14', 'C33', 'C44'].map((k) => get(c, k)) as [number, number, number, number, number, number];
    return [[a, b, d, g, 0, 0], [b, a, d, -g, 0, 0], [d, d, z, 0, 0, 0], [g, -g, 0, f, 0, 0], [0, 0, 0, 0, f, g], [0, 0, 0, 0, g, (a - b) / 2]];
  }
  if (sym === 'cubic') {
    const [a, b, f] = ['C11', 'C12', 'C44'].map((k) => get(c, k)) as [number, number, number];
    return [[a, b, b, 0, 0, 0], [b, a, b, 0, 0, 0], [b, b, a, 0, 0, 0], [0, 0, 0, f, 0, 0], [0, 0, 0, 0, f, 0], [0, 0, 0, 0, 0, f]];
  }
  if (sym === 'orthotropic') {
    const [a, b, z, d, e, f, g, h, i] = STIFFNESS_COMPONENTS.orthotropic!.map((k) => get(c, k)) as [number, number, number, number, number, number, number, number, number];
    return [[a, d, e, 0, 0, 0], [d, b, f, 0, 0, 0], [e, f, z, 0, 0, 0], [0, 0, 0, g, 0, 0], [0, 0, 0, 0, h, 0], [0, 0, 0, 0, 0, i]];
  }
  if (sym === 'triclinic') return [1, 2, 3, 4, 5, 6].map((i) => [1, 2, 3, 4, 5, 6].map((j) => get(c, `C${Math.min(i, j)}${Math.max(i, j)}`)));
  throw new Error(`stiffness symmetry '${sym}' not supported (${Object.keys(STIFFNESS_COMPONENTS).join(', ')})`);
}

export function isotropicStiffness(E: number, nu: number): Mat {
  const lam = (E * nu) / ((1 + nu) * (1 - 2 * nu)), mu = E / (2 * (1 + nu)), a = lam + 2 * mu;
  return [[a, lam, lam, 0, 0, 0], [lam, a, lam, 0, 0, 0], [lam, lam, a, 0, 0, 0], [0, 0, 0, mu, 0, 0], [0, 0, 0, 0, mu, 0], [0, 0, 0, 0, 0, mu]];
}

export function piezoMatrix(sym: string, c: Record<string, number>): Mat {
  if (sym === 'hexagonal-6mm' || sym === 'tetragonal-4mm') {
    const [e15, e31, e33] = ['e15', 'e31', 'e33'].map((k) => get(c, k)) as [number, number, number];
    return [[0, 0, 0, 0, e15, 0], [0, 0, 0, e15, 0, 0], [e31, e31, e33, 0, 0, 0]];
  }
  if (sym === 'trigonal-3m') {
    const [e15, e22, e31, e33] = ['e15', 'e22', 'e31', 'e33'].map((k) => get(c, k)) as [number, number, number, number];
    return [[0, 0, 0, 0, e15, -e22], [-e22, e22, 0, e15, 0, 0], [e31, e31, e33, 0, 0, 0]];
  }
  if (sym === 'triclinic') return [1, 2, 3].map((i) => [1, 2, 3, 4, 5, 6].map((j) => get(c, `e${i}${j}`)));
  throw new Error(`piezoelectric symmetry '${sym}' not supported (${Object.keys(PIEZO_COMPONENTS).join(', ')})`);
}

export function permittivityMatrix(sym: string, c: Record<string, number>): Mat {
  if (sym === 'uniaxial') { const p = get(c, 'perp'), q = get(c, 'par'); return [[p, 0, 0], [0, p, 0], [0, 0, q]]; }
  throw new Error(`permittivity symmetry '${sym}' not supported (uniaxial)`);
}

export function eulerZXZ(phi: number, theta: number, psi: number): Mat {
  const rz = (a: number): Mat => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
  const rx = (a: number): Mat => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
  return mul(mul(rz(phi), rx(theta)), rz(psi));
}

function mul(A: Mat, B: Mat): Mat {
  return A.map((row) => B[0]!.map((_, j) => row.reduce((s, a, k) => s + a * B[k]![j]!, 0)));
}

const VOIGT = [[0, 5, 4], [5, 1, 3], [4, 3, 2]];

export function rotateStiffness(C: Mat, R: Mat): Mat {
  const c = (i: number, j: number, k: number, l: number) => C[VOIGT[i]![j]!]![VOIGT[k]![l]!]!;
  const pairs = [[0, 0], [1, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
  return pairs.map(([i, j]) => pairs.map(([k, l]) => {
    let s = 0;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const rab = R[i!]![a]! * R[j!]![b]!;
      if (rab === 0) continue;
      for (let cc = 0; cc < 3; cc++) for (let d = 0; d < 3; d++) s += rab * R[k!]![cc]! * R[l!]![d]! * c(a, b, cc, d);
    }
    return s;
  }));
}

export function rotatePiezo(e: Mat, R: Mat): Mat {
  const t = (i: number, k: number, l: number) => e[i]![VOIGT[k]![l]!]!;
  const pairs = [[0, 0], [1, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
  return [0, 1, 2].map((i) => pairs.map(([k, l]) => {
    let s = 0;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) s += R[i]![a]! * R[k!]![b]! * R[l!]![c]! * t(a, b, c);
    return s;
  }));
}

export function rotate2(A: Mat, R: Mat): Mat {
  return mul(mul(R, A), R[0]!.map((_, j) => R.map((row) => row[j]!)));
}

// ------------------------------------------------------------------------------------------------ spec materials

type Tensor = { sym: string; c: Record<string, number> };

/** Tensor property of a material: override tensor object, else flattened '<prop>.<component>' keys of ctx.materials. */
export function materialTensor(spec: Spec, materials: RunContext['materials'], matId: string, prop: string, comps: Record<string, readonly string[]>): Tensor | null {
  const mat = (spec.materials ?? []).find((m) => m.id === matId);
  const ov = ((mat as { override?: Record<string, unknown> } | undefined)?.override ?? {})[prop] as { symmetry?: string; unit?: string; components?: Record<string, unknown> } | undefined;
  if (ov && typeof ov === 'object' && typeof ov.symmetry === 'string' && ov.components) {
    const scope = specScope(spec), c: Record<string, number> = {};
    for (const [k, v] of Object.entries(ov.components)) {
      const r = resolveQuantity(typeof v === 'number' ? (ov.unit ? { value: v, unit: ov.unit } : v) : v, scope);
      if (r.na) throw new Error(`materials.${matId}.override.${prop}.${k} is N/A`);
      c[k] = r.si;
    }
    return { sym: ov.symmetry, c };
  }
  const rec = materials[matId] ?? {};
  // flattened keys carry no symmetry: it is inferred from the exact component key set (audit FE item 7), e.g. stiffness
  // with C14 -> trigonal-3m, with C66 -> tetragonal-4mm, both or neither of a 6-key set -> error. Symmetries with the
  // same key set (piezo e15, e31, e33: hexagonal-6mm and tetragonal-4mm) have the same tensor form in coupled/tensors.ts.
  const pre = `${prop}.`;
  const keys = new Set(Object.keys(rec).filter((k) => k.startsWith(pre) && typeof rec[k] === 'number').map((k) => k.slice(pre.length)));
  if (!keys.size) return null;
  const hit = Object.entries(comps).find(([, names]) => names.length === keys.size && names.every((n) => keys.has(n)));
  if (!hit) throw new Error(`material '${matId}': ${prop} components {${[...keys].sort().join(', ')}} match no supported symmetry exactly (${Object.entries(comps).map(([sy, n]) => `${sy}: ${n.join(' ')}`).join('; ')}); the symmetry is ambiguous, give ${prop} as a tensor override {symmetry, components}`);
  return { sym: hit[0], c: Object.fromEntries(hit[1].map((n) => [n, rec[`${pre}${n}`]!])) };
}

/**
 * What a half turn about z does to a material: 1 = nothing, -1 = only the piezoelectric tensor changes its sign (the potential then
 * changes sign with the turn), 0 = it is another material. Null: it has no piezoelectric tensor and stays as it is.
 */
export function underHalfTurn(m: { C?: Mat; e?: Mat; eps?: Mat }): 1 | -1 | 0 | null {
  const odd3 = [1, 1, 0], odd6 = [0, 0, 0, 1, 1, 0];   // axes, and strains xx yy zz yz xz xy, that change sign
  /** share of the entries whose sign changes (1) or stays (0) */
  const part = (A: Mat | undefined, r: number[], c: number[], turned: number): number => { let a = 0, all = 0; A?.forEach((row, i) => row.forEach((v, j) => { all = Math.max(all, Math.abs(v)); if ((r[i]! ^ c[j]!) === turned) a = Math.max(a, Math.abs(v)); })); return all ? a / all : 0; };
  const tol = 1e-9;
  if (part(m.C, odd6, odd6, 1) > tol || part(m.eps, odd3, odd3, 1) > tol) return 0;
  if (!m.e || m.e.every((row) => row.every((v) => v === 0))) return null;
  return part(m.e, odd3, odd6, 1) <= tol ? 1 : part(m.e, odd3, odd6, 0) <= tol ? -1 : 0;
}
