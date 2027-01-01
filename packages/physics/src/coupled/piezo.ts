// SPDX-License-Identifier: GPL-3.0-or-later
// Linear piezoelectricity, monolithic u-V (lane MT, DevLog-033; coupling type 'piezoelectric', elastic ->
// electrostatics). Stress-charge form T = c^E S - e^T E, D = e S + eps^S E, E = -grad V; quasi-static electric field.
// Weak form: K_uu = int B^T c B, K_uV = int B^T e^T grad N, K_VV = int grad N^T eps grad N, M_uu = int rho N N:
//   [[K_uu, K_uV], [K_uV^T, -K_VV]] [u; V] = [F; -Q]   (symmetric indefinite; eigen: = omega^2 [[M_uu, 0], [0, 0]])
// Models: 3D (tet4 / tet10) and 2D plane strain in x-y (S_zz = S_yz = S_xz = 0, E_z = 0; the out-of-plane
// displacement is not modelled, an approximation for anisotropic crystals whose x-y plane is not a mirror plane).
// Cells of the elastic selection carry u, cells of the electrostatics selection carry V, cells in both are piezo
// (e from the material; e = 0 when the material has none). Electrodes (electrostatics BCs): ground (V = 0),
// potential (V given; homogeneous in eigen), terminal = floating electrode (one shared DOF, net charge 0: open circuit),
// zero-charge / free = natural D . n = 0. Short circuit = all electrodes grounded.
// Lumped elements on a floating electrode (terminals.ts): a capacitor to ground adds -C to the diagonal of the electrode;
// an inductor adds one unknown, the charge q that has flowed through it: V + q / C = omega^2 L q (C in series, optional).
// Driven response over frequency: piezo-driven.ts, on the same assembly (assemblePiezo).
// Eigen: shift-invert block Lanczos (common/eigen.ts) on the LDL^T of K - sigma M (the singular M of the V block maps
// to infinite eigenvalues, mu = 0, never selected). Stationary: LDL^T with iterative refinement.

import { FRESH } from '@amp/spec/fresh';
import { jacobiEigen } from '@amp/core/la/sparse';
import { requireHeld, requireSupports } from '../common/determined.ts';
import type { Mesh, Solution, FieldData } from '@amp/spec/types';
import { analyze } from '@amp/core/la/sparse';
import { SupernodalLDLT } from '@amp/core/la/ldlt';
import { NPC, facetNodes, facetsOn, nCells, nNodes } from '../common/mesh.ts';
import { cellOrder, restrict, type Csr } from '../common/scalar.ts';
import { defaultRule, gatherX, physGrad, shapeTable } from '../common/lagrange.ts';
import { eigenCheckNote, markOpen, rigidModeResiduals, shiftInvertEigen } from '../common/eigen.ts';
import { freeMotions, hertz, lossNote, matrixError, rounding, strainless } from '../common/rigid.ts';
import { StageTimer, makeSolution, attachMesh, scalar } from '../common/solution.ts';
import { lineModeNotes, lineSupports, loadedLineNotes } from '../elastic/line-supports.ts';
import { dofPattern, scatterPair, solidConstraints, solidLoads, strainB, csrMv, jacobiScale, scaleSym, type SolidBc } from './assemble.ts';
import { freeStrainAt, type StressFreeStrain } from '../elastic/strain.ts';
import type { Mat } from './tensors.ts';
import { addBranches, type Branch } from './terminals.ts';
import { isTurned, repeating, requireEven, tiesOf, type HalfTurn, type Ties } from './periodic.ts';
import { underHalfTurn } from './tensors.ts';
import type { AbsorbingLayers } from './layer.ts';
import type { DrivenFluid } from './fluid.ts';
import { assembleDamped, type DampedDensity, type DampedPart } from './damped.ts';
import { solvePiezoWaves } from './piezo-modes.ts';
import type { SolidPeriodic } from '../elastic/bloch.ts';
import { addTension, type SurfaceTension } from './tension.ts';

export const PIEZO_NORMALIZATION =
  'u per mode is M-orthonormal: int rho u . u dV = 1 (SI numbers, kg m^2; 2D per unit thickness); V scaled with u; arbitrary sign';

export interface PiezoCellMaterial {
  rho: number;
  /** model-frame stiffness (6x6, Pa); required on solid cells */
  C?: Mat;
  /** model-frame piezoelectric stress constants (3x6, C/m^2) */
  e?: Mat;
  /** model-frame absolute permittivity (3x3, F/m); required on dielectric cells */
  eps?: Mat;
  /** mechanical loss factor eta, C (1 + i eta), and loss tangent, eps (1 - i tanD): frequency study only */
  eta?: number;
  tanD?: number;
}

export interface PiezoProblem {
  mesh: Mesh;
  model: 'plane-strain' | '3d';
  /** cell flags: u lives on solid cells, V on dielectric cells */
  solid: Uint8Array;
  dielectric: Uint8Array;
  /** cell -> index into mats */
  matOf: Int32Array;
  mats: PiezoCellMaterial[];
  solidBcs: SolidBc[];
  ground: string[];
  potentials: Array<{ id: string; select: string[]; V: number }>;
  /** Q: given charge (C, per metre in 2D; stationary); branches: inductors and capacitors to ground (eigen) */
  floating: Array<{ id: string; select: string[]; Q?: number; branches?: readonly Branch[] }>;
  /** stress-free strains (elastic/strain.ts): stationary only */
  strains?: readonly StressFreeStrain[];
  /** pairs of opposite sides on which displacement and potential repeat, k = k.a / (2 pi): eigen and frequency studies */
  periodic?: readonly SolidPeriodic[];
  /** the potential does not repeat: the sides of the cell carry no charge, as at the ends of a single cell */
  openPotential?: boolean;
  /** stretched surfaces (tension.ts): frequency studies */
  tension?: readonly SurfaceTension[];
  /** absorbing cells (layer.ts); they are left out of the matrices of assemblePiezo */
  layers?: AbsorbingLayers;
  /** density with a damped part (damped.ts): eigen and frequency studies */
  damped?: DampedDensity;
  /** fluid that touches the body (fluid.ts): eigen studies with a complex pencil */
  fluid?: DrivenFluid;
  /** name in messages (default piezo) */
  who?: string;
  study: { kind: 'eigen'; nModes: number; shiftHz?: number | null } | { kind: 'stationary' } | { kind: 'frequency' };
  /** the caller fixes a potential that no electrode holds */
  freePotential?: boolean;
  spec?: unknown;
  signal?: AbortSignal;
  /** physics ids for field tags (C11) */
  tags?: { u: string; V: string };
}

/** Matrices, loads and constraints of a problem on the unknowns `map` (node * (dim + 1) + component, V last; -1: none). */
export interface PiezoSystem {
  map: Int32Array; n: number; pat: Csr; K: Float64Array; M: Float64Array;
  /** imaginary part of K from losses (frequency study) and from the factors of a wavevector, of M from the latter; else null */
  KI: Float64Array | null; MI: Float64Array | null;
  F: Float64Array; fixed: Uint8Array; val: Float64Array;
  /** imaginary parts of the loads and given values (wavevector), else null */
  FI: Float64Array | null; valI: Float64Array | null;
  /** periodic sides; factor of each entry of `map`: value at the node = factor x unknown (null: all 1) */
  ties: Ties | null; turn: { re: Float64Array; im: Float64Array } | null;
  /** electrode of each node (index into `floating`, -1: none) and the shared unknown of each */
  floatOf: Int32Array; floatDof: number[];
  /** electrodes with a given potential and their unknowns */
  /** electrodes of given voltage: unknowns, and for each the node of the electrode that gave it */
  elect: Array<{ id: string; dofs: number[]; nodes: number[] }>;
  sc: { fixed: Uint8Array; value: Float64Array };
  /** eigen studies: share of a damped density in the mass, not in M and MI (a frequency study has it there) */
  damp: DampedPart | null;
}

export function assemblePiezo(p: PiezoProblem): PiezoSystem {
  const m = p.mesh, dim = m.dim, k = NPC[m.cells.type], nn = nNodes(m), nc = nCells(m), nComp = dim + 1;
  if ((dim === 3) !== (p.model === '3d')) throw new Error(`piezo: model ${p.model} on a ${dim}D mesh`);
  if (m.axisym) throw new Error('piezo: axisymmetric meshes are not supported');
  const vi = dim === 3 ? [0, 1, 2, 3, 4, 5] : [0, 1, 5], ei = dim === 3 ? [0, 1, 2] : [0, 1];
  const nv = vi.length;
  // DOF map: u at nodes of solid cells, V at nodes of dielectric cells; floating electrodes share one DOF
  const hasU = new Uint8Array(nn), hasV = new Uint8Array(nn);
  for (let e = 0; e < nc; e++) for (let a = 0; a < k; a++) { const v = m.cells.conn[k * e + a]!; if (p.solid[e]) hasU[v] = 1; if (p.dielectric[e]) hasV[v] = 1; }
  const map = new Int32Array(nn * nComp).fill(-1);
  let n = 0;
  const floatDof: number[] = [];
  const floatOf = new Int32Array(nn).fill(-1);
  p.floating.forEach((f, i) => { for (const v of facetNodes(m, facetsOn(m, f.select))) { if (floatOf[v]! >= 0 && floatOf[v] !== i) throw new Error(`piezo: node ${v} on two floating electrodes`); floatOf[v] = i; } });
  if (p.periodic?.length && p.study.kind === 'stationary') throw new Error('piezo: periodic conditions belong to eigen and frequency studies');
  const ties = p.periodic?.length ? tiesOf(m, p.periodic, hasU, hasV, p.matOf) : null;
  if (ties) requireEven(m, p.periodic!, p.solidBcs, [{ id: 'ground', select: p.ground, key: '0' }, ...p.potentials.map((x) => ({ id: x.id, select: x.select, key: String(p.study.kind === 'eigen' ? 0 : x.V) })), ...p.floating.map((x) => ({ id: x.id, select: x.select, key: `terminal ${x.id}` }))].filter((x) => x.select.length), p.solid, p.study.kind === 'eigen');
  const half = ties?.half, sV = half ? (half.potential = potentialSign(p, half)) : 1;
  const turn = ties?.turned || half ? { re: new Float64Array(nn * nComp).fill(1), im: new Float64Array(nn * nComp) } : null;
  if (half) { for (let v = 0; v < nn; v++) if (ties.root[v] !== v) for (let d = 0; d < nComp; d++) turn!.re[nComp * v + d] = d === dim ? sV : d < 2 ? -half.sign : half.sign; }
  else if (turn) for (let v = 0; v < nn; v++) for (let d = 0; d < nComp; d++) { turn.re[nComp * v + d] = d === dim && p.openPotential ? 1 : ties!.re[v]!; turn.im[nComp * v + d] = d === dim && p.openPotential ? 0 : ties!.im[v]!; }
  if (ties && p.openPotential && p.floating.length) throw new Error('piezo: electrodes with a free charge are not solved together with a potential that does not repeat (periodic condition, potential: open)');
  if (half) for (const [bad, what] of [[p.openPotential, 'a potential that does not repeat'], [p.floating.length, 'a terminal with a free charge or lumped elements'], [p.layers, 'an absorbing layer'], [p.study.kind !== 'eigen', 'any study but an eigen study']] as const) if (bad) throw new Error(`piezo: half a body (periodic condition with m) is not solved together with ${what}; solve the whole body`);
  if (ties && !half && !p.openPotential) {
    // an electrode goes on behind the periodic side: the partners of its nodes belong to it
    const own = new Int32Array(nn).fill(-1);
    for (let v = 0; v < nn; v++) {
      const j = floatOf[v]!, r = ties.root[v]!, w = own[r]!;
      if (j < 0) continue;
      if (w < 0) { own[r] = v; continue; }
      if (floatOf[w] !== j) throw new Error(`piezo: the electrodes '${p.floating[floatOf[w]!]!.id}' and '${p.floating[j]!.id}' touch each other across the periodic sides`);
      if (Math.hypot(ties.re[v]! - ties.re[w]!, ties.im[v]! - ties.im[w]!) > 1e-9) throw new Error(acrossSides(p.floating[j]!.id));
    }
    for (let v = 0; v < nn; v++) {
      const w = own[ties.root[v]!]!;
      if (w < 0) continue;
      floatOf[v] = floatOf[w]!;
      if (turn) { const a = ties.re[v]!, b = ties.im[v]!, c = ties.re[w]!, d = ties.im[w]!; turn.re[nComp * v + dim] = a * c + b * d; turn.im[nComp * v + dim] = b * c - a * d; }
    }
  }
  for (let v = 0; v < nn; v++) {
    const w = ties ? ties.root[v]! : v;   // the lowest node of its class
    if (hasU[v]) for (let d = 0; d < dim; d++) map[nComp * v + d] = w === v ? n++ : map[nComp * w + d]!;
    if (hasV[v] && floatOf[v]! < 0) map[nComp * v + dim] = w === v || p.openPotential ? n++ : map[nComp * w + dim]!;
  }
  p.floating.forEach(() => floatDof.push(n++));
  for (let v = 0; v < nn; v++) if (floatOf[v]! >= 0) { if (!hasV[v]) throw new Error(`piezo: floating electrode '${p.floating[floatOf[v]!]!.id}' is not on the dielectric`); map[nComp * v + dim] = floatDof[floatOf[v]!]!; }
  const pat = dofPattern(m, { nComp, map, n });
  const K = new Float64Array(pat.nnz), M = new Float64Array(pat.nnz);
  const r = defaultRule(m.cells.type, 2 * cellOrder(m)), t = shapeTable(m.cells.type, r);
  const ndU = k * dim, nd = ndU + k;
  const X = new Float64Array(k * dim), G = new Float64Array(k * dim), B = new Float64Array(nv * ndU), CB = new Float64Array(nv * ndU), EG = new Float64Array(nv * k);
  const nzR = new Int32Array(ndU * nv), nzV = new Float64Array(ndU * nv), nzC = new Int32Array(ndU);
  const Ae = new Float64Array(nd * nd), Me = new Float64Array(nd * nd), dofs = new Int32Array(nd);
  const red = new Map<number, { C: Float64Array | null; e: Float64Array | null; eps: Float64Array | null }>();
  const reduced = (mi: number) => {
    let h = red.get(mi);
    if (h) return h;
    const mt = p.mats[mi]!;
    h = {
      C: mt.C ? Float64Array.from(vi.flatMap((I) => vi.map((J) => mt.C![I]![J]!))) : null,
      e: mt.e ? Float64Array.from(ei.flatMap((i) => vi.map((J) => mt.e![i]![J]!))) : null,
      eps: mt.eps ? Float64Array.from(ei.flatMap((i) => ei.map((j) => mt.eps![i]![j]!))) : null,
    };
    red.set(mi, h);
    return h;
  };
  const N0 = new Float64Array(k), F = new Float64Array(n);
  if (p.strains && p.study.kind === 'eigen') throw new Error('piezo: a stress-free strain has no effect in an eigen study (no prestress)');
  if (p.strains && p.study.kind === 'frequency') throw new Error('piezo: a stress-free strain is constant in time and has no part in a frequency study');
  const lossy = p.study.kind === 'frequency' && p.mats.some((x) => (x.eta ?? 0) > 0 || (x.tanD ?? 0) > 0);
  const KI = lossy || (turn && !half) ? new Float64Array(pat.nnz) : null, Ie = lossy ? new Float64Array(nd * nd) : null, MI = turn && !half ? new Float64Array(pat.nnz) : null;
  const spin = turn ? new ElementTurn(nd) : null;
  for (let e = 0; e < nc; e++) {
    const S = !!p.solid[e], Dl = !!p.dielectric[e];
    if ((!S && !Dl) || (p.layers && p.layers.of[e]! >= 0)) continue;
    const mi = p.matOf[e]!, mt = p.mats[mi]!, h = reduced(mi);
    if (S && !h.C) throw new Error(`piezo: cell ${e} of the elastic selection has no stiffness`);
    if (Dl && !h.eps) throw new Error(`piezo: cell ${e} of the electrostatics selection has no permittivity`);
    const pz = S && Dl && h.e;
    gatherX(m.nodes, dim, m.cells.conn, e, k, X);
    Ae.fill(0); Me.fill(0);
    for (let q = 0; q < r.n; q++) {
      const w = physGrad(t, q, X, dim, G) * r.wts[q]!;
      const N = t.N.subarray(q * k, q * k + k);
      if (S) {
        strainB(p.model, G, N0, 0, k, B);
        const C = h.C!;
        // C B per quadrature point (nv x ndU, zero entries of B skipped), then K_uu(a, b) = sum_I B[I, a] (C B)[I, b]
        // (DevLog-054: 4-5x fewer multiply-adds than the triple sum per entry; differs from it at round-off level)
        // nonzero rows of every B column, in ascending row order (the zero skips of the sums below)
        for (let a = 0; a < ndU; a++) {
          let c = 0;
          for (let I = 0; I < nv; I++) { const v = B[I * ndU + a]!; if (v !== 0) { nzR[a * nv + c] = I; nzV[a * nv + c] = v; c++; } }
          nzC[a] = c;
        }
        for (let b = 0; b < ndU; b++) for (let I = 0; I < nv; I++) {
          let s = 0;
          for (let t = 0; t < nzC[b]!; t++) s += C[I * nv + nzR[b * nv + t]!]! * nzV[b * nv + t]!;
          CB[I * ndU + b] = s;
        }
        for (let a = 0; a < ndU; a++) {
          const ca = nzC[a]!, o = a * nv;
          for (let b = a; b < ndU; b++) {
            let s = 0;
            for (let t = 0; t < ca; t++) s += nzV[o + t]! * CB[nzR[o + t]! * ndU + b]!;
            Ae[a * nd + b]! += s * w;
          }
        }
        for (let a = 0; a < k; a++) for (let b = a; b < k; b++) { const v = mt.rho * N[a]! * N[b]! * w; for (let d = 0; d < dim; d++) Me[(dim * a + d) * nd + dim * b + d]! += v; }
      }
      if (Dl) {
        const ep = h.eps!;
        for (let a = 0; a < k; a++) for (let b = a; b < k; b++) {
          let s = 0;
          for (let i = 0; i < dim; i++) for (let j = 0; j < dim; j++) s += G[dim * a + i]! * ep[dim * i + j]! * G[dim * b + j]!;
          Ae[(ndU + a) * nd + ndU + b]! -= s * w;
        }
      }
      if (pz) {
        const ee = h.e!;
        // K_uV[a_u][b] = sum_J B[J][a_u] (e^T grad N_b)[J], (e^T grad N)[J][b] = sum_i e[i][J] dN_b/dx_i per point
        for (let J = 0; J < nv; J++) for (let b = 0; b < k; b++) {
          let s = 0;
          for (let i = 0; i < dim; i++) s += ee[nv * i + J]! * G[dim * b + i]!;
          EG[J * k + b] = s;
        }
        for (let a = 0; a < ndU; a++) {
          const ca = nzC[a]!, o = a * nv;
          for (let b = 0; b < k; b++) {
            let s = 0;
            for (let t = 0; t < ca; t++) s += nzV[o + t]! * EG[nzR[o + t]! * k + b]!;
            Ae[a * nd + ndU + b]! += s * w;
          }
        }
      }
    }
    // stress-free strain e0 in all three directions, with the full 3D stiffness and coupling rows (plane strain: the
    // out-of-plane strain is held at zero, so e0 acts there too): F_u += B^T C e0, F_V += grad N . e e0
    if (S && p.strains) for (let q = 0; q < r.n; q++) {
      const w = physGrad(t, q, X, dim, G) * r.wts[q]!, e0 = freeStrainAt(p.strains, m.cells.conn, k, e, t.N, q * k) * w;
      strainB(p.model, G, N0, 0, k, B);
      for (let a = 0; a < ndU; a++) { let s = 0; for (let I = 0; I < nv; I++) s += B[I * ndU + a]! * (mt.C![vi[I]!]![0]! + mt.C![vi[I]!]![1]! + mt.C![vi[I]!]![2]!); const g = map[nComp * m.cells.conn[k * e + Math.floor(a / dim)]! + (a % dim)]!; F[g]! += s * e0; }
      if (pz) for (let a = 0; a < k; a++) { let s = 0; for (let i = 0; i < dim; i++) s += G[dim * a + i]! * (mt.e![i]![0]! + mt.e![i]![1]! + mt.e![i]![2]!); F[map[nComp * m.cells.conn[k * e + a]! + dim]!]! += s * e0; }
    }
    // symmetric fill: uu and VV from the upper triangle, Vu = uV^T
    for (let a = 0; a < nd; a++) for (let b = 0; b < a; b++) {
      if (a < ndU || b >= ndU) { Ae[a * nd + b] = Ae[b * nd + a]!; Me[a * nd + b] = Me[b * nd + a]!; }
      else Ae[a * nd + b] = Ae[b * nd + a]!;   // a in V, b in u: (V_a, u_b) = (u_b, V_a)
    }
    for (let a = 0; a < k; a++) {
      const v = m.cells.conn[k * e + a]!;
      for (let d = 0; d < dim; d++) dofs[dim * a + d] = S ? map[nComp * v + d]! : -1;
      dofs[ndU + a] = Dl ? map[nComp * v + dim]! : -1;
    }
    const lossyCell = !!KI && !!Ie && ((mt.eta ?? 0) > 0 || (mt.tanD ?? 0) > 0), turned = spin?.read(turn!, m.cells.conn, k, e, dim) ?? false;
    if (!turned) scatterPair(pat, K, S ? M : null, dofs, Ae, S ? Me : null, nd);
    if (lossyCell) {
      // uu: + eta K_uu; VV: -K_VV (1 - i tanD) has the imaginary part + tanD K_VV; the coupling e is real
      for (let a = 0; a < nd; a++) for (let b = 0; b < nd; b++) Ie![a * nd + b] = a < ndU && b < ndU ? (mt.eta ?? 0) * Ae[a * nd + b]! : a >= ndU && b >= ndU ? -(mt.tanD ?? 0) * Ae[a * nd + b]! : 0;
      if (!turned) scatterPair(pat, KI!, null, dofs, Ie!, null, nd);
    }
    if (turned && half) {
      scatterPair(pat, K, null, dofs, spin!.apply(Ae, null).re, null, nd);
      if (S) scatterPair(pat, M, null, dofs, spin!.apply(Me, null).re, null, nd);
    } else if (turned) {
      const A = spin!.apply(Ae, lossyCell ? Ie : null);
      scatterPair(pat, K, KI, dofs, A.re, A.im, nd);
      if (S) { const B2 = spin!.apply(Me, null); scatterPair(pat, M, MI, dofs, B2.re, B2.im, nd); }
    }
  }
  if (p.tension?.length) {
    if (p.study.kind !== 'frequency') throw new Error('elastic: a surface under tension belongs to frequency studies');
    if (ties) throw new Error('elastic: a surface under tension and periodic sides are not solved together');
    addTension(m, p.tension, p.solid, (e) => !!p.layers && p.layers.of[e]! >= 0, map, nComp, pat, K);
  }
  // loads and constraints
  const eigen = p.study.kind === 'eigen', FI = turn ? new Float64Array(n) : null, valI = turn ? new Float64Array(n) : null;
  /** unknown of a value at a node: x = conj(factor) value */
  const back = (i: number, x: number): [number, number] => (turn ? [turn.re[i]! * x, -turn.im[i]! * x] : [x, 0]);
  if (!eigen) {
    const Fu = new Float64Array(nn * dim);
    solidLoads(m, p.model, p.solidBcs, Fu, p.solid);
    for (let v = 0; v < nn; v++) for (let d = 0; d < dim; d++) { const g = map[nComp * v + d]!; if (g >= 0) { if (turn) { const t = back(nComp * v + d, Fu[dim * v + d]!); F[g]! += t[0]; FI![g]! += t[1]; } else F[g]! += Fu[dim * v + d]!; } }
  }
  const fixed = new Uint8Array(n), val = new Float64Array(n);
  const sc = solidConstraints(m, p.model, p.solidBcs as Parameters<typeof solidConstraints>[2]);
  for (let v = 0; v < nn; v++) for (let d = 0; d < dim; d++) { const g = map[nComp * v + d]!; if (g >= 0 && sc.fixed[dim * v + d]) { fixed[g] = 1; val[g] = eigen ? 0 : sc.value[dim * v + d]!; } }
  if (ties) for (let v = 0; v < nn; v++) for (let d = 0; d < dim; d++) {
    const w = ties.root[v]!, i = dim * v + d, j = dim * w + d, g = map[nComp * v + d]!;
    if (w === v || g < 0) continue;
    if (sc.fixed[i] !== sc.fixed[j]) throw new Error(`piezo: a displacement is held at one periodic side only, near (${Array.from({ length: dim }, (_, c) => m.nodes[dim * v + c]!.toPrecision(5)).join(', ')}) m; give both sides the same supports`);
    if (sc.fixed[i] && !eigen) { const a = back(nComp * v + d, sc.value[i]!), b = back(nComp * w + d, sc.value[j]!); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9 * Math.hypot(...b)) throw new Error('piezo: the displacement given on the two periodic sides does not follow the factor of the wavevector'); if (valI) { val[g] = b[0]; valI[g] = b[1]; } }
  }
  // on the axis only what the half turn leaves alone
  if (half) for (const v of half.axis) for (let d = 0; d < nComp; d++) { const g = map[nComp * v + d]!; if (g >= 0 && (d === dim ? sV : d < 2 ? -half.sign : half.sign) < 0) { fixed[g] = 1; val[g] = 0; } }
  const elect: PiezoSystem['elect'] = [];
  const by = ties ? new Int32Array(n).fill(-1) : null;   // node that gave the potential of an unknown
  const from: string[] = [];   // and its electrode
  const fixV = (sel: string[], V: number, id: string) => {
    const at = new Map<number, number>();   // unknown: its lowest node on the electrode
    for (const v of facetNodes(m, facetsOn(m, sel))) {
      const g = map[nComp * v + dim]!;
      if (g < 0) throw new Error(`piezo: electrode '${id}' node ${v} is not on the dielectric`);
      if (floatOf[v]! >= 0) throw new Error(`piezo: electrode '${id}' touches floating electrode '${p.floating[floatOf[v]!]!.id}'`);
      if (by) {
        const x = eigen ? [0, 0] : back(nComp * v + dim, V), w = by[g]!;
        if (w >= 0 && w !== v && Math.hypot(x[0]! - val[g]!, x[1]! - (valI?.[g] ?? 0)) > 1e-9 * Math.max(Math.abs(V), Math.abs(val[g]!), Math.abs(valI?.[g] ?? 0))) throw new Error(from[g] === id ? acrossSides(id) : twoPotentials(from[g]!, id));
        by[g] = v; from[g] = id; if (valI) { fixed[g] = 1; val[g] = x[0]!; valI[g] = x[1]!; if (!at.has(g)) at.set(g, v); continue; }
      }
      fixed[g] = 1; val[g] = eigen ? 0 : V; if (!at.has(g)) at.set(g, v);
    }
    elect.push({ id, dofs: [...at.keys()], nodes: [...at.values()] });
  };
  if (p.ground.length) fixV(p.ground, 0, 'ground');
  for (const x of p.potentials) fixV(x.select, x.V, x.id);
  // frequency: solvePiezoDriven checks it, as terminals with a voltage count there; eigen: an element leads to ground
  if (!elect.length && (!turn || half) && !p.freePotential && hasV.includes(1) && p.study.kind !== 'frequency' && !(eigen && p.floating.some((f) => f.branches?.length))) throw new Error('piezo: nothing fixes the potential: give a ground, a potential, or a terminal with a voltage');
  p.floating.forEach((f, j) => { if (!eigen && f.Q) F[floatDof[j]!]! -= f.Q; });
  if (p.study.kind === 'stationary') {
    requireSupports(m, p.solid, sc.fixed, 'piezo');
    const held = new Uint8Array(nn);
    for (let v = 0; v < nn; v++) { const g = map[nComp * v + dim]!; if (g >= 0 && fixed[g]) held[v] = 1; }
    requireHeld(m, p.dielectric, held, (place) => `piezo: nothing fixes the potential${place}: no ground or potential touches it. A terminal carries no charge from outside and does not fix it`, p.floating.map((_, j) => { const at: number[] = []; for (let v = 0; v < nn; v++) if (floatOf[v] === j) at.push(v); return at; }));
  }
  if (p.damped && p.study.kind === 'stationary') throw new Error('piezo: a damped density belongs to eigen and frequency studies');
  if (p.damped && half) throw new Error('piezo: half a body (periodic condition with m) is not solved with a damped density');
  let damp = p.damped ? assembleDamped(p, p.damped, map, pat, turn) : null, Kl = KI, Ml = MI;
  if (damp && !eigen) {
    Kl ??= new Float64Array(pat.nnz); Ml ??= new Float64Array(pat.nnz);
    for (let q = 0; q < pat.nnz; q++) { M[q]! += damp.re[q]!; Ml[q]! += damp.im[q]!; }
    damp = null;
  }
  return { map, n, pat, K, M, KI: Kl, MI: Ml, F, FI, fixed, val, valI, floatOf, floatDof, elect, sc, ties, turn, damp };
}

/** Sign of the potential at the image of a point: that of the mode, times that which the piezoelectric tensor takes under the turn. */
function potentialSign(p: PiezoProblem, half: HalfTurn): 1 | -1 {
  const seen = new Set<number>();
  for (let e = 0; e < p.matOf.length; e++) if (p.solid[e] || p.dielectric[e]) seen.add(p.matOf[e]!);
  const of = [...seen].map((i) => underHalfTurn(p.mats[i]!));
  if (of.includes(0)) throw new Error('piezo: a half turn about z changes a crystal of this model (its stiffness, permittivity or piezoelectric tensor in this orientation), so half the body does not stand for the whole; solve the whole body');
  if (of.includes(1) && of.includes(-1)) throw new Error('piezo: a half turn about z leaves one crystal of this model as it is and reverses the piezoelectric effect of another, so half the body does not stand for the whole; solve the whole body');
  return (of.includes(-1) ? -half.sign : half.sign) as 1 | -1;
}

export const acrossSides = (id: string): string => `piezo: the electrode '${id}' reaches both periodic sides, so it has one voltage in all cells, which a wavevector other than 0 does not allow; make it ground, or set k = 0`;

/** Two electrodes on nodes that share one potential. */
export const twoPotentials = (a: string, b: string): string => `piezo: the electrodes '${a}' and '${b}' have different potentials but meet, at one place or across the periodic sides, where the potential repeats; give them the same potential, or keep them apart`;

/**
 * Negative pivots of K - theta M at theta < 0: as many as there are free potentials. K_uu - theta M_uu is positive definite when
 * every stiffness is positive definite, and -K_VV then falls below 0 with every permittivity positive definite: the
 * matrix is quasi-definite, whatever the coupling. Capacitors only lower the potential block; an inductor adds an
 * unknown of its own. Undefined when a tensor is not positive definite.
 */
export function potentialsAlone(p: PiezoProblem, map: Int32Array, free: Uint8Array, nComp: number): number | undefined {
  const stiff = (A: Mat | undefined): boolean => { if (!A) return false; const { values } = jacobiEigen(A.flat(), A.length); return Math.min(...values) > 1e-9 * Math.max(...values); };
  const used = new Map<number, { u: boolean; V: boolean }>();
  for (let e = 0; e < p.matOf.length; e++) { const w = used.get(p.matOf[e]!) ?? { u: false, V: false }; if (p.solid[e]) w.u = true; if (p.dielectric[e]) w.V = true; used.set(p.matOf[e]!, w); }
  for (const [i, w] of used) if ((w.u && !stiff(p.mats[i]!.C)) || (w.V && !stiff(p.mats[i]!.eps))) return undefined;
  const at = new Set<number>();
  for (let i = nComp - 1; i < map.length; i += nComp) if (map[i]! >= 0 && free[map[i]!]) at.add(map[i]!);
  return at.size;
}

/** Factors conj(p_a) p_b of one element: displacements first (node by node), then the potentials. */
export class ElementTurn {
  readonly nd: number;
  private readonly re: Float64Array; private readonly im: Float64Array; private readonly R: Float64Array; private readonly I: Float64Array;
  constructor(nd: number) { this.nd = nd; this.re = new Float64Array(nd); this.im = new Float64Array(nd); this.R = new Float64Array(nd * nd); this.I = new Float64Array(nd * nd); }
  /** false: all factors of the element are 1 */
  read(t: { re: Float64Array; im: Float64Array }, conn: ArrayLike<number>, k: number, e: number, dim: number): boolean {
    let any = false;
    for (let a = 0; a < k; a++) for (let d = 0; d <= dim; d++) { const g = (dim + 1) * conn[k * e + a]! + d, l = d < dim ? dim * a + d : dim * k + a; this.re[l] = t.re[g]!; this.im[l] = t.im[g]!; if (t.re[g] !== 1 || t.im[g] !== 0) any = true; }
    return any;
  }
  apply(A: Float64Array, B: Float64Array | null): { re: Float64Array; im: Float64Array } {
    const { nd, re, im, R, I } = this;
    for (let a = 0; a < nd; a++) for (let b = 0; b < nd; b++) {
      const i = a * nd + b, c = re[a]! * re[b]! + im[a]! * im[b]!, s = re[a]! * im[b]! - im[a]! * re[b]!, x = A[i]!, y = B ? B[i]! : 0;
      R[i] = c * x - s * y; I[i] = c * y + s * x;
    }
    return { re: R, im: I };
  }
}

/** Cells of a dielectric whose potential is free by a constant, and the sign that the constant has in each of them. */
export interface FreeBody { cells: number[]; sign: Int8Array }

/** Holds the potential of one node in every connected dielectric that no electrode touches. Without that a constant
 *  potential solves the equations at every frequency: the matrix is singular, and its count of modes hangs on rounding. No charge flows there, so no
 *  mode changes. In half a body the cut may tie a potential to its negative: pieces tied that way are free by +c and -c, and
 *  a body tied to itself that way has no free constant and is not held. Returns the bodies held, null: none. */
export function holdPotentials(p: Pick<PiezoProblem, 'mesh' | 'dielectric'>, s: PiezoSystem): FreeBody[] | null {
  const m = p.mesh, k = NPC[m.cells.type], nComp = m.dim + 1, up = Int32Array.from({ length: s.n }, (_, i) => i), sg = new Int8Array(s.n).fill(1), t = s.ties?.half ? s.turn!.re : null;
  // sg: sign of a constant against the one above it in the tree; after `find` that is the root
  const find = (i: number): number => { if (up[i] === i) return i; const path: number[] = []; let r = i; while (up[r] !== r) { path.push(r); r = up[r]!; } let c = 1; for (const v of path.reverse()) { c *= sg[v]!; sg[v] = c; up[v] = r; } return r; };
  const at = (e: number, a: number): number => s.map[nComp * m.cells.conn[k * e + a]! + m.dim]!, tied = (e: number, a: number): number => (t ? t[nComp * m.cells.conn[k * e + a]! + m.dim]! : 1);
  const cells = Array.from({ length: nCells(m) }, (_, e) => e).filter((e) => p.dielectric[e]), torn: number[] = [];
  for (const e of cells) for (let a = 1; a < k; a++) {
    const x = at(e, 0), y = at(e, a), i = find(x), j = find(y), c = tied(e, 0) * tied(e, a) * sg[x]! * sg[y]!;
    if (i !== j) { const top = Math.min(i, j), low = Math.max(i, j); up[low] = top; sg[low] = c; } else if (c < 0) torn.push(i);
  }
  const held = new Set<number>(torn.map(find));
  for (const e of cells) for (let a = 0; a < k; a++) if (s.fixed[at(e, a)]) held.add(find(at(e, a)));
  const bodies = new Map<number, { cells: number[]; sign: number[] }>();
  for (const e of cells) { const x = at(e, 0), r = find(x); if (held.has(r)) continue; let b = bodies.get(r); if (!b) { bodies.set(r, (b = { ...FRESH, cells: [], sign: [] })); s.fixed[r] = 1; } b.cells.push(e); b.sign.push(tied(e, 0) * sg[x]!); }
  return bodies.size ? [...bodies.values()].map((b) => ({ ...FRESH, cells: b.cells, sign: Int8Array.from(b.sign) })) : null;
}

/** Shifts a potential so that its mean over the volume of every body is zero. */
export function centrePotential(m: Mesh, bodies: readonly FreeBody[], V: Float64Array): void {
  const k = NPC[m.cells.type], r = defaultRule(m.cells.type, cellOrder(m)), t = shapeTable(m.cells.type, r), X = new Float64Array(k * m.dim), G = new Float64Array(k * m.dim);
  for (const { cells, sign } of bodies) {
    let vol = 0, sum = 0;
    const of = new Map<number, number>();
    cells.forEach((e, i) => { gatherX(m.nodes, m.dim, m.cells.conn, e, k, X); for (let a = 0; a < k; a++) of.set(m.cells.conn[k * e + a]!, sign[i]!); for (let q = 0; q < r.n; q++) { const w = physGrad(t, q, X, m.dim, G) * r.wts[q]!; vol += w; for (let a = 0; a < k; a++) sum += sign[i]! * w * t.N[q * k + a]! * V[m.cells.conn[k * e + a]!]!; } });
    for (const [v, c] of of) V[v]! -= (c * sum) / vol;
  }
}

export async function solvePiezo(p: PiezoProblem): Promise<Solution & { detail: Record<string, unknown> }> {
  if (p.study.kind === 'frequency') throw new Error('piezo: a frequency study is solved by another solver than this one');
  if (p.study.kind === 'eigen' && (p.layers || p.damped || p.fluid || isTurned(p.periodic))) return solvePiezoWaves(p);
  if (p.layers) throw new Error('piezo: an absorbing layer belongs to eigen and frequency studies');
  if (p.study.kind === 'stationary' && p.floating.some((f) => f.branches?.length)) throw new Error('piezo: lumped elements belong to eigen and frequency studies');
  const timer = new StageTimer();
  timer.start('assemble');
  const m = p.mesh, dim = m.dim, nn = nNodes(m), nc = nCells(m), nComp = dim + 1, eigen = p.study.kind === 'eigen';
  // modes of a body without any electrode: its potential is known up to a constant
  const alone = eigen && !p.ground.length && !p.potentials.length && !p.floating.length, system = assemblePiezo(alone ? { ...p, freePotential: true } : p);
  const { map, n, pat, K, M, F, fixed, val, floatDof, elect, sc, ties, turn } = system, half = ties?.half;
  const bodies = alone ? holdPotentials(p, system) : null;
  const free = Uint8Array.from(fixed, (f) => (f ? 0 : 1));
  const R = restrict(pat, K, free);
  // Jacobi scaling of the restricted system (u and V blocks differ by ~20 orders of magnitude in SI)
  const dsc = jacobiScale(R.pat, R.val);
  const Ks = scaleSym(R.pat, R.val, dsc);
  timer.stop('assemble');
  const space = cellOrder(m) === 2 ? 'H1P2' : 'H1P1';
  const tagU = p.tags ? { physics: p.tags.u } : {}, tagV = p.tags ? { physics: p.tags.V } : {};
  const unpack = (x: Float64Array) => {
    const full = new Float64Array(n);
    for (let i = 0; i < n; i++) full[i] = free[i] ? x[R.map[i]!]! : val[i]!;
    const u = new Float64Array(nn * dim), V = new Float64Array(nn).fill(NaN);
    for (let v = 0; v < nn; v++) {
      for (let d = 0; d < dim; d++) { const g = map[nComp * v + d]!; if (g >= 0) u[dim * v + d] = (turn ? turn.re[nComp * v + d]! : 1) * full[g]!; }
      const g = map[nComp * v + dim]!; if (g >= 0) V[v] = (turn ? turn.re[nComp * v + dim]! : 1) * full[g]!;
    }
    return { full, u, V };
  };
  const fields: FieldData[] = [];
  const scalars: Solution['scalars'] = {};
  const detail: Record<string, unknown> = { n, nFree: R.pat.n };
  let stats: Solution['stats'];
  let steps: Solution['steps'] | undefined;
  const runNotes: string[] = eigen ? lineModeNotes(m, p.solidBcs) : [];
  if (bodies) runNotes.push('piezo: no electrode holds the potential, so it is known up to a constant; it is given with a mean of zero over each body');
  let open: string | null = null;
  if (eigen) {
    const st = p.study as { nModes: number; shiftHz?: number | null };
    // lumped elements: further unknowns behind those of the mesh (none: the same arrays)
    const B = addBranches({ pat: R.pat, K: Ks, M: scaleSym(R.pat, restrict(pat, M, free).val, dsc), scale: dsc }, p.floating.map((f, j) => ({ at: R.map[floatDof[j]!]!, branches: f.branches ?? [] })));
    const Mr = B.M;
    // spectral scale: fastest wave speed max(C_ii / rho) over the bounding box
    let c2 = 0, diag2 = 0;
    for (let e = 0; e < nc; e++) if (p.solid[e]) { const mt = p.mats[p.matOf[e]!]!; for (let i = 0; i < 6; i++) c2 = Math.max(c2, mt.C![i]![i]! / mt.rho); }
    for (let d = 0; d < dim; d++) { let lo = Infinity, hi = -Infinity; for (let v = 0; v < nn; v++) { const x = m.nodes[dim * v + d]!; lo = Math.min(lo, x); hi = Math.max(hi, x); } diag2 += (hi - lo) ** 2; }
    const lamScale = (Math.PI ** 2 * c2) / diag2;
    const sigma = st.shiftHz && st.shiftHz > 0 ? (2 * Math.PI * st.shiftHz) ** 2 : -0.01 * lamScale;
    const belowZero = B.inductors.length ? undefined : potentialsAlone(p, map, free, nComp);
    timer.start('solve');
    const eig = shiftInvertEigen({ pat: B.pat, K: B.K, M: Mr, sigma, nWant: st.nModes, factor: 'ldlt', tol: 1e-10, ...(belowZero !== undefined ? { ...FRESH, belowZero } : {}), ...(p.signal ? { signal: p.signal } : {}) });
    timer.stop('solve');
    timer.add('factor', eig.stats.factorMs);
    timer.timing.solve = (timer.timing.solve ?? 0) - eig.stats.factorMs;
    // 0 Hz for the motions that the supports leave free (they carry no potential)
    const local = (u: Float64Array): Float64Array => { const x = new Float64Array(B.pat.n); for (let v = 0; v < nn; v++) for (let d = 0; d < dim; d++) { const g = map[nComp * v + d]!; if (g >= 0 && free[g]) x[R.map[g]!] = ((turn ? turn.re[nComp * v + d]! : 1) * u[dim * v + d]!) / dsc[R.map[g]!]!; } return x; };
    const zero = strainless(B.pat, Mr, (ties ? repeating(freeMotions(m, p.solid, sc.fixed), dim, ties.root, half) : freeMotions(m, p.solid, sc.fixed)).map(local), eig.vecs);
    const freqs = Float64Array.from(eig.lambda, (l, i) => (zero[i] ? 0 : hertz(l)));
    const lost = lossNote('piezo', eig.lambda, eig.vecs.map((x, i) => (zero[i] ? 0 : rounding(B.pat, B.K, Mr, x))), matrixError);
    eig.vecs.forEach((xs, i) => {
      const x = Float64Array.from(xs, (v, j) => v * B.scale[j]!);
      const { u, V, full } = unpack(x);
      if (bodies) centrePotential(m, bodies, V);
      fields.push({ name: 'u', unit: 'm', space, components: dim as 2 | 3, data: u, step: i, ...tagU });
      fields.push({ name: 'V', unit: 'V', space, components: 1, data: V, step: i, ...tagV });
      scalars[`f_${i}`] = scalar(freqs[i]!, 'Hz');
      p.floating.forEach((f, j) => { scalars[`V_${f.id}_${i}`] = scalar(full[floatDof[j]!]!, 'V'); });
      // the mode is scaled to x^T M x = 1, so L q^2 is the share of the inductor in the kinetic energy
      B.inductors.forEach((l) => { const id = `share_L_${p.floating[l.electrode]!.id}_${i}`; scalars[id] = scalar((scalars[id]?.value ?? 0) + l.L * x[l.at]! ** 2, '1'); });
    });
    steps = { kind: 'eigen', values: freqs, unit: 'Hz' };
    const rr = rigidModeResiduals(freqs, eig.residual);
    stats = { dof: B.pat.n, nnz: B.pat.nnz, iterations: eig.stats.opApplications, ...(rr.elastic !== null ? { residual: rr.elastic } : {}), solver: `shift-invert block Lanczos, ${eig.stats.factor} (supernodal)` };
    open = eigenCheckNote(eig.stats.check);
    for (const x of [open, rr.note, lost]) if (x) runNotes.push(x);
    Object.assign(detail, { eigResidual: eig.residual, residualElastic: rr.elastic, rigidModes: rr.rigid, eig: { ...eig.stats, sigma, lamScale } });
  } else {
    const b = new Float64Array(R.pat.n);
    for (let i = 0; i < n; i++) {
      if (!free[i]) continue;
      let s = F[i]!;
      for (let z = pat.rowptr[i]!; z < pat.rowptr[i + 1]!; z++) { const c = pat.colidx[z]!; if (!free[c]) s -= K[z]! * val[c]!; }
      b[R.map[i]!] = s * dsc[R.map[i]!]!;
    }
    const t0 = performance.now();
    const f = new SupernodalLDLT(analyze(R.pat));
    const fr = f.factor(Ks, { ...FRESH, inertia: false });
    if (!fr.ok) throw new Error('piezo: LDL^T failed');
    timer.add('factor', performance.now() - t0);
    const t1 = performance.now();
    const sol = f.solveRefined(R.pat, Ks, b, {});
    timer.add('solve', performance.now() - t1);
    if (!(sol.relResidual < 1e-8)) throw new Error(`piezo: stationary solve residual ${sol.relResidual} (LDL^T perturbed pivots: ${fr.nPerturbed ?? 0})`);
    const { u, V, full } = unpack(Float64Array.from(sol.x, (v, j) => v * dsc[j]!));
    fields.push({ name: 'u', unit: 'm', space, components: dim as 2 | 3, data: u, ...tagU });
    fields.push({ name: 'V', unit: 'V', space, components: 1, data: V, ...tagV });
    // electrode charges: Q = -sum of the V-row residuals over the electrode DOFs (per unit length in 2D)
    const Kx = csrMv(pat, K, full, new Float64Array(n));
    const lines = lineSupports(m, p.solidBcs);
    if (lines.size) {
      // force of the supports K x - F at the held displacements, against the loads and the round-off of its terms
      const r = new Float64Array(nn * dim);
      let size = 0;
      for (let v = 0; v < nn; v++) for (let d = 0; d < dim; d++) {
        const g = map[nComp * v + d]!;
        if (g < 0 || !fixed[g]) continue;
        let c = Math.abs(F[g]!);
        for (let z = pat.rowptr[g]!; z < pat.rowptr[g + 1]!; z++) c += Math.abs(K[z]! * full[pat.colidx[z]!]!);
        r[dim * v + d] = Kx[g]! - F[g]!; size = Math.max(size, c);
      }
      runNotes.push(...loadedLineNotes(lines, r, 1e-6 * size));
    }
    if (p.strains) for (let i = 0; i < n; i++) Kx[i]! -= F[i]!;   // the stress-free strain carries no charge
    for (const el of elect) { let s = 0; for (const g of el.dofs) s += Kx[g]!; scalars[`Q_${el.id}`] = scalar(-s, dim === 2 ? 'C/m' : 'C'); }
    p.floating.forEach((fl, j) => { scalars[`V_${fl.id}`] = scalar(full[floatDof[j]!]!, 'V'); });
    let umax = 0; for (let v = 0; v < nn; v++) { let s = 0; for (let d = 0; d < dim; d++) s += u[dim * v + d]! ** 2; umax = Math.max(umax, Math.sqrt(s)); }
    scalars.u_max = scalar(umax, 'm');
    stats = { ...FRESH, dof: R.pat.n, nnz: R.pat.nnz, residual: sol.relResidual, solver: 'LDL^T (supernodal) + refinement' };
  }
  const solOut = await makeSolution({
    mesh: m, ...(p.spec !== undefined ? { spec: p.spec } : { problemDigest: { module: 'piezoelectric', model: p.model, study: p.study, mats: p.mats.length, mesh: m.hash } }),
    fields, ...(steps ? { steps } : {}), scalars, stats, timer,
  });
  attachMesh(solOut, m);
  if (half) {
    scalars.m = scalar(half.m, '1');
    runNotes.push(`eigen: modes that ${half.m ? 'change sign with' : 'repeat after'} a half turn (m = ${half.m}); m = ${half.m ? 0 : 1} gives the others`);
    Object.assign(solOut, { wave2d: { kind: 'elastic', field: 'u', study: 'eigen', bands: { turn: { ...FRESH, centre: half.centre, sectors: 2, m: half.m, real: ['u', 'V'], other: half.potential === half.sign ? [] : ['V'] } } } });
  }
  if (eigen) (solOut as Solution & { normalization?: string }).normalization = PIEZO_NORMALIZATION;
  if (runNotes.length) (solOut as Solution & { notes?: string[] }).notes = [...((solOut as Solution & { notes?: string[] }).notes ?? []), ...runNotes];
  return Object.assign(markOpen(solOut, [open]), { detail });
}
