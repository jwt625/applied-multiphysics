// SPDX-License-Identifier: GPL-3.0-or-later
// Monolithic two-way couplings of lane MT (C11, DevLog-033):
//   piezoelectric       elastic -> electrostatics   coupled u-V, eigen (short / open circuit), stationary and frequency
//   acoustic-structure  elastic -> acoustics        coupled u-p eigenfrequencies (unsymmetric u-p form);
//                       driven at given frequencies, also together with piezoelectric (u-V-p, coupled/fluid.ts)
// and their spec registrations (couplings; provisional tensor material properties C and e_piezo, uniaxial eps_r).
// Material tensors are read from the spec materials (override tensor objects {symmetry, unit, components}) or from
// flattened keys '<prop>.<component>' in RunContext.materials (if the material resolver provides them); a solid
// material without C uses its isotropic E, nu. Crystal orientation: settings.crystals (per material, the em-modes /
// electrostatics form) or settings.euler (ZXZ, every material; advanced); crystals of the solid win for the materials
// they list. Solvers: coupled/piezo.ts, coupled/fsi.ts.

import { because } from '../common/missing.ts';
import * as z from 'zod';
import { resolveQuantity, vector, field, quantity, type Registration } from '@amp/spec';
import type { CouplingNode, Mesh, RunContext, Solution, Spec, StudyNode } from '@amp/spec/types';
import type { CouplingImpl } from './core.ts';
import { cellMask, nCells, nNodes, selectEntities } from '../common/mesh.ts';
import { bcsOf, cellProps, eigenStudy, physicsNode, q, qVec, specScope } from '../common/ctx.ts';
import { materialOfCell, shapeReasons } from '../coupled/cell-check.ts';
import { elasticProblemFromContext, periodicOf, refuseUnusedStiffness, withNotes } from '../elastic/index.ts';
import { drivenReasons, solveElasticAbsorbed, solveElasticDriven } from '../elastic/driven.ts';
import { dampedOf } from '../coupled/damped.ts';
import { fluidOf, fluidReasons, withFluidSides } from '../coupled/fluid-spec.ts';
import { layersOf } from '../coupled/layer.ts';
import { isTurned } from '../coupled/periodic.ts';
import { SECTOR_MODES, periodicReasons, solidPath } from '../elastic/bloch.ts';
import { solidBcsOf } from '../elastic/components.ts';
import { crystalAxes, crystalMaterials, crystalNote, orientationMatrix, ownTensor, stiffnessOf, unreadElasticSettings, unusedModuli, type OrientationSpec } from '../elastic/crystal.ts';
import { strainInputs } from '../elastic/strain.ts';
import { EPS0 } from '../electrostatics/index.ts';
import { electrostaticsCrystals } from '../electrostatics/aniso.ts';
import { crystalsSchema } from './photonic.ts';
import type { SolidModel } from '../coupled/assemble.ts';
import { solvePiezo, PIEZO_NORMALIZATION, type PiezoCellMaterial, type PiezoProblem } from '../coupled/piezo.ts';
import { solvePiezoBands } from '../coupled/piezo-bands.ts';
import { solvePiezoDriven, type DrivenTerminal } from '../coupled/piezo-driven.ts';
import { portReason, solidPortsOf } from '../coupled/section-modes.ts';
import { branchesOf, type Rlc } from '../coupled/terminals.ts';
import { solveAcousticStructure, FSI_NORMALIZATION } from '../coupled/fsi.ts';
import {
  materialTensor, stiffnessMatrix, piezoMatrix, permittivityMatrix, isotropicStiffness, eulerZXZ, rotateStiffness, rotatePiezo, rotate2,
  STIFFNESS_COMPONENTS, COMPLIANCE_COMPONENTS, PIEZO_COMPONENTS, PERMITTIVITY_COMPONENTS, type Mat,
} from '../coupled/tensors.ts';

export { PIEZO_NORMALIZATION, FSI_NORMALIZATION, materialTensor };

// ------------------------------------------------------------------------------------------------ spec helpers

export { solidBcsOf };

function solidModel(spec: Spec, physicsId: string, mesh: Mesh): SolidModel {
  const s = (physicsNode(spec, physicsId) as { settings?: { model?: SolidModel } }).settings ?? {};
  const model = s.model ?? (mesh.dim === 3 ? '3d' : mesh.axisym ? 'axisym' : undefined);
  if (!model) throw new Error(`elastic '${physicsId}': settings.model (plane-stress | plane-strain) required in 2D`);
  return model;
}

/**
 * Crystal rotation per material (R maps crystal-frame to model-frame components). Two forms, exactly one per coupling:
 * settings.crystals (the user-facing form shared with em-modes and electrostatics: per material cut = crystal axis
 * along model y, propagation = crystal axis along model z, rotation about z; modes/crystal.mjs labFromCrystal, merged
 * with the electrostatics physics' and its couplings' crystals as electrostatics/aniso.ts does), or settings.euler
 * (advanced: ZXZ angles applied to every material). A material listed under crystals in the settings of the solid is
 * turned as it says there, the others as the coupling says. Materials without an entry keep the crystal frame = model frame.
 */
function rotationsOf(spec: Spec, node: CouplingNode): (matId: string) => Mat | null {
  const all = couplingRotations(spec, node), own = new Map<string, Mat>();
  for (const c of (physicsNode(spec, node.from) as { settings?: { crystals?: OrientationSpec[] } }).settings?.crystals ?? []) {
    if (!(spec.materials ?? []).some((m) => m.id === c.material)) throw new Error(`${node.from}: crystals names the material '${c.material}', which the model does not have (${(spec.materials ?? []).map((m) => m.id).join(', ')})`);
    if (own.has(c.material)) throw new Error(`${node.from}: crystals lists the material '${c.material}' twice`);
    if (all.named.has(c.material)) throw new Error(`crystals of the material '${c.material}' stand both at '${node.from}' and at the coupling '${node.id}' or '${node.to}'; keep one`);
    own.set(c.material, orientationMatrix(c, c.rotation !== undefined ? q(spec, c.rotation, `crystals rotation of '${c.material}'`) : 0));
  }
  return (matId) => own.get(matId) ?? all.of(matId);
}
/** Turns that the coupling and the electrostatics give; `named` = materials that they list one by one. */
function couplingRotations(spec: Spec, node: CouplingNode): { of: (matId: string) => Mat | null; named: Set<string> } {
  const s = (node.settings ?? {}) as { euler?: unknown; crystals?: unknown };
  if (s.euler !== undefined && s.crystals !== undefined) throw new Error(`couplings.${node.id}: give settings.crystals or settings.euler, not both`);
  if (s.euler !== undefined) {
    const v = qVec(spec, s.euler, `couplings.${node.id}.settings.euler`);
    if (v.length !== 3) throw new Error(`couplings.${node.id}.settings.euler: three angles (ZXZ)`);
    const R = eulerZXZ(v[0]!, v[1]!, v[2]!);
    return { of: () => R, named: new Set() };
  }
  const cr = electrostaticsCrystals(spec, node.to);
  return { of: (matId) => { const c = cr.get(matId); return c ? [0, 1, 2].map((i) => [c.A[3 * i]!, c.A[3 * i + 1]!, c.A[3 * i + 2]!]) : null; }, named: new Set(cr.keys()) };
}

/**
 * Which stiffness the solid studies of the model use for a material, in words (one entry when all agree). `library`: the
 * library file of the material has a tensor C.
 */
export function stiffnessInUse(spec: Spec, matId: string, library: boolean): string[] {
  const mat = (spec.materials ?? []).find((m) => m.id === matId) as { id: string; override?: Record<string, unknown> } | undefined, by = new Map<string, string[]>();
  if (!mat) return [];
  const tensor = library || ownTensor(mat) !== null, moduli = tensor ? 'E and nu, an average over all directions; the stiffness of the crystal (C) is not used' : 'E and nu, the same in all directions';
  for (const st of spec.studies ?? []) {
    if (st.type === 'parametric') continue;
    const inStudy = (id: string) => !st.physics || st.physics.includes(id);
    for (const ph of spec.physics ?? []) {
      if (ph.type !== 'elastic' || !inStudy(ph.id)) continue;
      const c = ((spec.couplings ?? []) as CouplingNode[]).find((x) => (x.type === 'piezoelectric' || x.type === 'optomechanical') && (x.from === ph.id || x.to === ph.id) && inStudy(x.from) && inStudy(x.to));
      const o = (ph as { settings?: { crystals?: OrientationSpec[] } }).settings?.crystals?.find((x) => x.material === matId);
      let text = moduli;
      if (tensor && c?.type === 'optomechanical') text = 'C of the crystal, averaged around the axis';
      else if (tensor && c) text = `C of the crystal; ${crystalAxes(rotationsOf(spec, c)(matId))}`;
      else if (!c && crystalMaterials(spec, ph.id).has(matId)) text = `C of the crystal; ${crystalAxes(o ? orientationMatrix(o, o.rotation !== undefined ? q(spec, o.rotation, `crystals rotation of '${matId}'`) : 0) : null)}`;
      by.set(text, [...(by.get(text) ?? []), st.id]);
    }
  }
  return by.size < 2 ? [...by.keys()] : [...by].map(([t, s]) => `${[...new Set(s)].join(', ')}: ${t}`);
}

// ------------------------------------------------------------------------------------------------ piezoelectric

function piezoContexts(a: { ctx: Record<string, RunContext>; node: CouplingNode }): { E: RunContext; V: RunContext } {
  const E = a.ctx[a.node.from], V = a.ctx[a.node.to];
  if (!E || !V) throw new Error(`coupling '${a.node.id}': run contexts of '${a.node.from}' and '${a.node.to}' required`);
  return { E, V };
}

/** Settings of the terminals: source, lumped elements, in SI; a 2D body is solved per metre, so its values are divided by the length. */
function piezoTerminals(spec: Spec, node: CouplingNode, dim: number): { terminals: DrivenTerminal[]; length?: number } {
  const len = (node.settings as { length?: unknown } | undefined)?.length;
  if (len !== undefined && dim !== 2) throw new Error(`couplings.${node.id}: length is the out-of-plane length of a 2D model; remove it in 3D`);
  const length = len === undefined ? undefined : q(spec, len, `couplings.${node.id}.settings.length`), d = length ?? 1;
  const terminals = bcsOf(spec, node.to).filter((b) => b.type === 'terminal').map((b): DrivenTerminal => {
    const s = b.settings ?? {}, num = (k: string): number => q(spec, s[k], `${b.id}.${k}`);
    if (dim === 2 && length === undefined && ['Q', 'I', 'series', 'parallel'].some((k) => s[k] !== undefined)) throw new Error(`terminal '${b.id}': a charge, a current or a lumped element belongs to a device of a certain length; give the out-of-plane length of the 2D model as length in the settings of the coupling '${node.id}'`);
    // per metre: R and L times the length, C divided by it
    const rlc = (k: 'series' | 'parallel'): Rlc | undefined => { const e = s[k] as Record<string, unknown> | undefined; if (!e) return undefined; const v = (x: string): number => q(spec, e[x], `${b.id}.${k}.${x}`); return { ...(e.R !== undefined ? { R: v('R') * d } : {}), ...(e.L !== undefined ? { L: v('L') * d } : {}), ...(e.C !== undefined ? { C: v('C') / d } : {}) }; };
    const series = rlc('series'), parallel = rlc('parallel');
    return { id: b.id, select: b.select, ...(s.V !== undefined ? { V: num('V') } : {}), ...(s.Q !== undefined ? { Q: num('Q') / d } : {}), ...(s.I !== undefined ? { I: num('I') / d } : {}), ...(s.phase !== undefined ? { phase: num('phase') } : {}), ...(series ? { series } : {}), ...(parallel ? { parallel } : {}) };
  });
  return { terminals, ...(length !== undefined ? { length } : {}) };
}

/** What one study asks of the coupling beyond the conditions themselves: each entry is a reason why it cannot run. */
function piezoStudyReasons(spec: Spec, node: CouplingNode, st: StudyNode, terminals: readonly DrivenTerminal[]): string[] {
  const out: string[] = [], bcs = physicsNode(spec, node.to).bcs ?? [], what = `the ${st.type} study '${st.id}'`;
  for (const t of terminals) if (t.series && t.V === undefined) out.push(`terminal '${t.id}': elements in series lie between a voltage source and the terminal; give V (0 V for a connection to ground)`);
  if (st.type === 'eigen' || st.type === 'bands') for (const t of terminals) if (t.V === undefined || t.series) try { branchesOf(t.id, t.series, t.parallel); } catch (e) { out.push((e as Error).message); }
  if (st.type === 'stationary') for (const t of terminals) if (t.series || t.parallel || t.I !== undefined) out.push(`terminal '${t.id}': a current source and lumped elements belong to frequency and eigen studies, not to ${what}`);
  const own = physicsNode(spec, node.from).bcs ?? [], pml = own.some((b) => b.type === 'pml'), damped = own.some((b) => b.type === 'damped-density'), cells = periodicOf({ spec, physicsId: node.from }), turned = isTurned(cells);
  const end = portReason(spec, node.from, st.type);
  if (end) out.push(`${node.from}: ${end}`);
  if (st.type === 'stationary') {
    if (cells.length) out.push(`${node.from}: periodic conditions belong to eigen and frequency studies, not to ${what}`);
    if (pml || damped) out.push(`${node.from}: ${pml ? 'an absorbing layer' : 'a damped density'} belongs to eigen and frequency studies, not to ${what}`);
    for (const t of terminals) if (t.phase) out.push(`terminal '${t.id}': a phase belongs to frequency studies, not to ${what}`);
  }
  if (st.type === 'eigen') {
    if (pml && !(eigenShift(spec, st) > 0)) out.push(`${what}: with an absorbing layer it needs the frequency to search near (settings.shift), to which the strength of the layer belongs`);
    if (pml || damped || turned) for (const t of terminals) if (t.parallel || t.series) out.push(`terminal '${t.id}': its elements are not solved in ${what} with ${pml ? 'an absorbing layer' : damped ? 'a damped density' : 'a wavevector other than 0'}; remove them or use a frequency study`);
  }
  if (st.type === 'bands') {
    if (cells.every((c) => c.m === undefined)) out.push(...periodicReasons({ study: 'bands', axisym: false, periodic: cells.length, path: (st.settings as { kPath?: unknown } | undefined)?.kPath }).map((r) => `${node.from}: ${r}`));
    if (pml || damped) out.push(`${node.from}: ${pml ? 'an absorbing layer' : 'a damped density'} belongs to eigen and frequency studies, not to ${what}`);
    for (const t of terminals) if (t.parallel || t.series) out.push(`terminal '${t.id}': its elements are not solved in ${what}; remove them or use a frequency study`);
  }
  if (cells.some((c) => c.openPotential)) {
    if (cells.some((c) => !c.openPotential)) out.push(`${node.from}: give all periodic conditions the same choice of potential (repeats or open)`);
    if (st.type !== 'bands' && st.type !== 'eigen') out.push(`${node.from}: potential: open belongs to eigen and bands studies, not to ${what}`);
    if (pml) out.push(`${node.from}: potential: open and an absorbing layer are not solved together`);
  }
  if (cells.some((c) => c.m !== undefined)) {
    if (st.type !== 'eigen') out.push(`${node.from}: ${SECTOR_MODES}`);
    if (cells.length > 1) out.push(`${node.from}: a half turn (periodic condition with m) takes no further periodic condition`);
    for (const c of cells) if (c.m !== undefined && c.m !== 0 && c.m !== 1) out.push(`${node.from}: periodic condition '${c.id}': m = ${c.m}; for half a body m is 0 (the motion repeats after a half turn) or 1 (it changes sign)`);
    if (pml || damped) out.push(`${node.from}: ${pml ? 'an absorbing layer' : 'a damped density'} is not solved together with half a body (periodic condition with m)`);
    if (cells.some((c) => c.openPotential || c.uniform)) out.push(`${node.from}: half a body (periodic condition with m) takes neither potential: open nor uniform`);
    if (terminals.some((t) => t.V === undefined || t.series)) out.push(`${node.to}: a terminal without a given voltage is not solved in half a body (periodic condition with m)`);
    if (cells.length === 1 && st.type === 'eigen') out.push(...shapeReasons(spec, node.from, node.to, st, cells));
  }
  else out.push(...shapeReasons(spec, node.from, node.to, st, cells));
  // a voltage, or an element to ground, ties a terminal to ground, and with a wavevector a constant potential cannot repeat; without any tie the potential has no reference.
  // Modes of a body without any electrode do not depend on it
  const tied = (st.type === 'frequency' && !terminals.length && own.some((b) => b.type === 'port')) || bcs.some((b) => b.type === 'ground' || b.type === 'potential') || terminals.some((t) => t.V !== undefined || (st.type !== 'stationary' && !!t.parallel)) || (turned && st.type !== 'stationary') || st.type === 'bands' || (st.type === 'eigen' && !pml && !damped && !bcs.some((b) => b.type === 'terminal'));
  if (!tied) out.push(`${node.to}: nothing fixes the potential in ${what}: give a ground, a potential, or a terminal with a voltage${st.type === 'stationary' ? '' : ' or a parallel element (it leads to ground)'}`);
  if (st.type === 'frequency') {
    const values = (st.settings as { values?: unknown[] } | undefined)?.values;
    if (!values?.length) out.push(`study '${st.id}': the piezoelectric response needs frequencies (settings.values)`);
    else if (values.some((v, i) => !(q(spec, v, `${st.id}.values[${i}]`) > 0))) out.push(`study '${st.id}': the piezoelectric response needs frequencies above zero; use a stationary study for the static response`);
    for (const c of (spec as { couplings?: CouplingNode[] }).couplings ?? []) if (c.to === node.from && (c.type === 'thermal-expansion' || c.type === 'moisture-swelling') && st.physics?.includes(c.from)) out.push(`coupling '${c.id}' (${c.type}): thermal and moisture strains are constant in time and have no part in ${what}; take '${c.from}' out of the study`);
    const es = physicsNode(spec, node.to).select ?? [];
    for (const m of spec.materials ?? []) if (isDirectional((m as { override?: Record<string, unknown> }).override?.tan_delta) && m.select.some((a) => es.some((b) => a === b || a.startsWith(`${b}#`) || b.startsWith(`${a}#`)))) out.push(directionalLoss(m.id));
  }
  return out;
}
const eigenShift = (spec: Spec, st: StudyNode): number => { const v = (st.settings as { shift?: unknown } | undefined)?.shift; return v === undefined ? 0 : q(spec, v, `${st.id}.shift`); };
const isDirectional = (v: unknown): boolean => !!v && typeof v === 'object' && 'components' in v;
const directionalLoss = (id: string): string => `material '${id}': its loss tangent depends on the direction, which is not solved; override tan_delta with one number`;

/** Reasons why the coupling cannot run: of the study asked for; without one, of a model none of whose studies can run. */
export function piezoReadiness(spec: Spec, node: CouplingNode, study?: StudyNode, fluid?: CouplingNode): string[] {
  const out: string[] = fluid ? fluidReasons(spec, fluid.to, fluid.from, study?.type).map((x) => `${fluid.to}: ${x}`) : [];
  try {
    if (fluid && study?.type === 'eigen' && !(eigenShift(spec, study) > 0)) out.push(`study '${study.id}': modes of a piezoelectric solid in a fluid need the frequency to search near (settings.shift)`);
    const el = physicsNode(spec, node.from), es = physicsNode(spec, node.to);
    const okE = new Set(['fixed', 'roller', 'free', 'boundary-load', 'pressure', 'displacement', 'periodic', 'pml', 'damped-density', 'port']), okV = new Set(['ground', 'potential', 'terminal', 'zero-charge']);
    for (const b of el.bcs ?? []) if (!okE.has(b.type)) out.push(`${node.from}: condition '${b.type}' not supported in a piezoelectric run`);
    for (const b of es.bcs ?? []) if (!okV.has(b.type)) out.push(`${node.to}: condition '${b.type}' not supported in a piezoelectric run`);
    out.push(...unreadElasticSettings(el, 'a piezoelectric run', null));
    rotationsOf(spec, node);
    if ((el as { settings?: { model?: string } }).settings?.model === 'plane-stress') out.push(`${node.from}: piezoelectric runs support plane-strain and 3d (not plane-stress)`);
    if ((spec.geometry as { axisym?: boolean }).axisym) out.push('piezoelectric: axisymmetric geometry is not supported');
    const { terminals } = piezoTerminals(spec, node, (spec.geometry as { dim: number }).dim);
    const each = (study ? [study] : (spec.studies ?? []).filter((st) => st.type !== 'parametric' && st.physics?.includes(node.from) && st.physics.includes(node.to))).map((st) => piezoStudyReasons(spec, node, st, terminals));
    if (each.every((r) => r.length)) out.push(...new Set(each.flat()));
  } catch (e) { out.push((e as Error).message); }
  return out;
}

const piezoelectric: CouplingImpl & { readiness(spec: Spec, node: CouplingNode, study?: StudyNode, fluid?: CouplingNode): string[] } = {
  type: 'piezoelectric', from: 'elastic', to: 'electrostatics', kind: 'monolithic',
  readiness: piezoReadiness,
  async run(a) {
    const { E: cE, V: cV } = piezoContexts(a);
    const spec = cE.spec, m = cE.mesh, nc = nCells(m);
    const bad = piezoReadiness(spec, a.node, cE.study, a.fluid);
    if (bad.length) throw new Error(`piezoelectric '${a.node.id}' not ready: ${bad.join('; ')}`);
    const model = solidModel(spec, a.node.from, m);
    if (model !== '3d' && model !== 'plane-strain') throw new Error(`piezoelectric: model ${model} not supported`);
    const solid = cellMask(m, physicsNode(spec, a.node.from).select), dielectric = cellMask(m, physicsNode(spec, a.node.to).select);
    const rotOf = rotationsOf(spec, a.node), listed = new Set(((physicsNode(spec, a.node.from) as { settings?: { crystals?: OrientationSpec[] } }).settings?.crystals ?? []).map((c) => c.material));
    const matIdx = materialOfCell(spec, m);
    const specMats = spec.materials ?? [];
    const used = new Set<number>();
    for (let c = 0; c < nc; c++) if (solid[c] || dielectric[c]) { if (matIdx[c]! < 0) throw new Error(`piezoelectric: cell ${c} has no material`); used.add(matIdx[c]!); }
    const bands = cE.study.type === 'bands', eigen = bands || cE.study.type === 'eigen', driven = cE.study.type === 'frequency';
    const said: string[] = [];
    const mats: PiezoCellMaterial[] = specMats.map((mt, k) => {
      if (!used.has(k)) return { rho: NaN };
      const rec = cE.materials[mt.id] ?? {};
      const inSolid = Array.from(solid).some((s, c) => s && matIdx[c] === k), inDiel = Array.from(dielectric).some((s, c) => s && matIdx[c] === k);
      const out: PiezoCellMaterial = { rho: typeof rec.rho === 'number' ? rec.rho : NaN };
      const R = rotOf(mt.id);
      if (inSolid) {
        if ((eigen || driven) && !(out.rho > 0)) throw new Error(`piezoelectric: material '${mt.id}' has no density rho${because(cE, mt.id, 'rho')}`);
        const Ct = stiffnessOf(spec, cE.materials, mt), none = Ct && unusedModuli(mt);
        if (!Ct && listed.has(mt.id)) throw new Error(`elastic '${a.node.from}': crystals lists the material '${mt.id}', which has no stiffness tensor C. Give C in the material (override), or take it off the list to use E and nu`);
        if (none) said.push(none);
        if (Ct) said.push(crystalNote(mt.id, R));
        let C: Mat;
        if (Ct) C = Ct;
        else if (typeof rec.E === 'number' && typeof rec.nu === 'number') C = isotropicStiffness(rec.E, rec.nu);
        else throw new Error(`piezoelectric: material '${mt.id}' has neither a stiffness tensor C nor E, nu${because(cE, mt.id, 'C', 'E', 'nu')}`);
        out.C = R ? rotateStiffness(C, R) : C;
        const et = materialTensor(spec, cE.materials, mt.id, 'e_piezo', PIEZO_COMPONENTS);
        if (et) { const e = piezoMatrix(et.sym, et.c); out.e = R ? rotatePiezo(e, R) : e; }
        if (driven && typeof rec.loss_factor === 'number') out.eta = rec.loss_factor;
      }
      if (inDiel) {
        const recV = cV.materials[mt.id] ?? rec;
        // permittivity eps_r: uniaxial tensor (crystal frame) or scalar; a piezoelectric needs the clamped eps^S values
        const pt = materialTensor(spec, cV.materials, mt.id, 'eps_r', PERMITTIVITY_COMPONENTS);
        let er: Mat;
        if (pt) er = permittivityMatrix(pt.sym, pt.c);
        else if (typeof recV.eps_r === 'number') er = [[recV.eps_r, 0, 0], [0, recV.eps_r, 0], [0, 0, recV.eps_r]];
        else throw new Error(`piezoelectric: material '${mt.id}' has no permittivity eps_r${because(cV, mt.id, 'eps_r')}`);
        const eps = er.map((r) => r.map((v) => v * EPS0));
        out.eps = R ? rotate2(eps, R) : eps;
        if (driven) {
          const td = recV.tan_delta;
          if (typeof td === 'number') {
            out.tanD = td;
            if (!('tan_delta' in ((mt as { override?: object }).override ?? {}))) said.push(`material '${mt.id}': the library loss tangent ${td} is used at every frequency of the study`);
          } else if (Object.keys(recV).some((x) => x.startsWith('tan_delta.'))) throw new Error(`piezoelectric: ${directionalLoss(mt.id)}`);
        }
      }
      return out;
    });
    const { terminals, length } = piezoTerminals(spec, a.node, m.dim);
    // plane strain holds the displacement along the depth at 0; some crystal cuts couple it to the motion in the plane
    if (m.dim === 2) for (const [k, mt] of mats.entries()) if (mt.C) {
      const top = (A: Mat | undefined, rows: number[], cols: number[]): number => Math.max(0, ...rows.flatMap((i) => cols.map((j) => Math.abs(A?.[i]?.[j] ?? 0))));
      const c = top(mt.C, [0, 1, 5], [3, 4]) / top(mt.C, [0, 1, 5], [0, 1, 5]), e = top(mt.e, [0, 1], [3, 4]) / (top(mt.e, [0, 1], [0, 1, 5]) || 1);
      if (Math.max(c, e) > 1e-6) said.push(`material '${specMats[k]!.id}': in this orientation the crystal also moves along the depth of the 2D model, which plane strain leaves out; speeds and coupling can be off by several percent or more. A thin 3D slice with periodic ends keeps this motion`);
    }
    const phased = eigen ? terminals.filter((t) => t.phase).map((t) => `'${t.id}'`) : [];
    if (phased.length) said.push(`the phase of the terminal${phased.length > 1 ? 's' : ''} ${phased.join(', ')} has no part in ${bands ? 'a bands' : 'an eigen'} study: modes have no source, and a given voltage is held at 0`);
    const ground: string[] = [], potentials: Array<{ id: string; select: string[]; V: number }> = [], floating: PiezoProblem['floating'] = [];
    for (const b of bcsOf(spec, a.node.to)) {
      if (b.type === 'ground') ground.push(...b.select);
      else if (b.type === 'potential') potentials.push({ id: b.id, select: b.select, V: q(spec, (b.settings ?? {}).V, `${b.id}.V`) });
      else if (b.type === 'terminal' && !driven) {
        // a voltage source without a series element holds the voltage (0 V in an eigen study); anything else floats
        const t = terminals.find((x) => x.id === b.id)!;
        if (t.V !== undefined && !t.series) { potentials.push({ id: b.id, select: b.select, V: t.V }); if (eigen && t.parallel) said.push(`terminal '${t.id}': its voltage is given, so the parallel elements have no effect on the modes`); continue; }
        const branches = eigen ? branchesOf(t.id, t.series, t.parallel) : [];
        floating.push({ id: b.id, select: b.select, ...(t.Q !== undefined ? { Q: t.Q } : {}), ...(branches.length ? { branches } : {}) });
      }
    }
    const study = eigen && !bands ? { kind: 'eigen' as const, ...eigenStudy(cE) } : { kind: 'stationary' as const };
    const st = strainInputs(cE, nCells(m), nNodes(m));
    const strains = [...(st.thermal ? [{ coef: Float64Array.from(st.thermal.alpha, (v) => (Number.isFinite(v) ? v : 0)), X: st.thermal.T, ref: st.thermal.Tref }] : []), ...st.strains];
    const periodic = withFluidSides(spec, a.fluid?.to, m, periodicOf({ spec, physicsId: a.node.from })), layers = layersOf(spec, a.node.from, m), damped = dampedOf(spec, a.node.from, m);
    const common = { ...(periodic.length ? { periodic } : {}), ...(periodic.some((c) => c.openPotential) ? { openPotential: true } : {}), ...(layers ? { layers } : {}), ...(damped ? { damped } : {}), mesh: m, model, solid, dielectric, matOf: Int32Array.from(matIdx, (v) => Math.max(v, 0)), mats, solidBcs: solidBcsOf(spec, a.node.from, m), ground, potentials, spec, signal: cE.signal, tags: { u: a.node.from, V: a.node.to } };
    if (bands) return withNotes(await solvePiezoBands({ ...common, floating, periodic, ...solidPath(cE.study), progress: (...x) => cE.progress?.(...x) }), said);
    if (driven) {
      if (strains.length) throw new Error('piezoelectric: thermal and moisture strains are constant in time and have no part in a frequency study');
      const freqs = ((cE.study.settings as { values?: unknown[] }).values ?? []).map((v, i) => q(spec, v, `${cE.study.id}.values[${i}]`));
      const stress = (a.node.settings as { stress?: boolean | string[] } | undefined)?.stress;
      const r = await solvePiezoDriven({ ...common, ports: solidPortsOf(spec, a.node.from), ...(a.fluid ? { fluid: fluidOf(a.ctx[a.fluid.to]!, a.node.from) } : {}), terminals, freqs, ...(length !== undefined ? { length } : {}), ...(stress ? { stress } : {}), progress: (...x) => cE.progress?.(...x) });
      return withNotes(r as Solution, said);
    }
    const sol = await solvePiezo({ ...common, ...(a.fluid && eigen ? { fluid: fluidOf(a.ctx[a.fluid.to]!, a.node.from) } : {}), floating, study, ...(strains.length ? { strains } : {}) });
    return withNotes(sol as Solution, said);
  },
};

// ------------------------------------------------------------------------------------------------ acoustic-structure

/** Modes that are not real: sides that repeat, or that let waves out. */
const openPair = (spec: Spec, node: CouplingNode): boolean => bcsOf(spec, node.from).some((b) => ['periodic', 'pml', 'damped-density'].includes(b.type)) || bcsOf(spec, node.to).some((b) => ['periodic', 'pml', 'scattering'].includes(b.type));

export function fsiReadiness(spec: Spec, node: CouplingNode, study?: StudyNode): string[] {
  const out: string[] = [];
  try {
    const end = bcsOf(spec, node.from).find((b) => b.type === 'port');
    if (end) out.push(`${node.from}: the port '${end.id}' of a solid cannot be used while a fluid touches it: part of the wave would run on in the fluid. End the guide with an absorbing layer (pml), or leave the fluid out of the study`);
    if (out.length) return out;
    if (study?.type === 'eigen' && openPair(spec, node)) return [...fluidReasons(spec, node.to, node.from, 'eigen').map((x) => `${node.to}: ${x}`), ...(eigenShift(spec, study) > 0 ? [] : [`study '${study.id}': modes of a solid with an open or repeating fluid need the frequency to search near (settings.shift)`]), ...shapeReasons(spec, node.from, null, study, periodicOf({ spec, physicsId: node.from }))];
    if (study?.type === 'frequency') return [...fluidReasons(spec, node.to, node.from).map((x) => `${node.to}: ${x}`), ...drivenReasons(spec, node.from, study, node.to)];
    const el = physicsNode(spec, node.from), ac = physicsNode(spec, node.to);
    const okE = new Set(['fixed', 'roller', 'free', 'boundary-load', 'pressure', 'displacement']);
    for (const b of el.bcs ?? []) if (!okE.has(b.type)) out.push(`${node.from}: condition '${b.type}' not supported in an acoustic-structure run`);
    out.push(...unreadElasticSettings(el, 'an acoustic-structure run', 'this run solves isotropic solids from E and nu'));
    for (const b of ac.bcs ?? []) if (b.type !== 'sound-hard' && b.type !== 'pressure') out.push(`${node.to}: condition '${b.type}' not supported (sound-hard, pressure p = 0)`);
  } catch (e) { out.push((e as Error).message); }
  return out;
}

const acousticStructure: CouplingImpl & { readiness(spec: Spec, node: CouplingNode, study?: StudyNode): string[] } = {
  type: 'acoustic-structure', from: 'elastic', to: 'acoustics', kind: 'monolithic',
  readiness: fsiReadiness,
  async run(a) {
    const cE = a.ctx[a.node.from], cA = a.ctx[a.node.to];
    if (!cE || !cA) throw new Error(`coupling '${a.node.id}': run contexts of '${a.node.from}' and '${a.node.to}' required`);
    const spec = cE.spec, m = cE.mesh;
    const bad = fsiReadiness(spec, a.node, cE.study);
    if (bad.length) throw new Error(`acoustic-structure '${a.node.id}' not ready: ${bad.join('; ')}`);
    if (cE.study.type === 'frequency') return solveElasticDriven(cE, elasticProblemFromContext(cE), withFluidSides(spec, a.node.to, m, periodicOf({ spec, physicsId: a.node.from })), fluidOf(cA, a.node.from));
    if (openPair(spec, a.node)) return solveElasticAbsorbed(cE, elasticProblemFromContext(cE), withFluidSides(spec, a.node.to, m, periodicOf({ spec, physicsId: a.node.from })), fluidOf(cA, a.node.from));
    const model = solidModel(spec, a.node.from, m);
    refuseUnusedStiffness(cE);
    const s = cellProps(cE, ['E', 'nu', 'rho']), f = cellProps(cA, ['c', 'rho']);
    const pz: string[] = [];
    for (const b of bcsOf(spec, a.node.to)) if (b.type === 'pressure') {
      if (q(spec, (b.settings ?? {}).p, `${b.id}.p`) !== 0) throw new Error(`acoustic-structure eigen: pressure boundary ${b.id} must be p = 0`);
      pz.push(...b.select);
    }
    const { nModes, shiftHz } = eigenStudy(cE);
    const sol = await solveAcousticStructure({
      mesh: m, model, solid: s.mask, fluid: f.mask, E: s.values.E!, nu: s.values.nu!, rhoS: s.values.rho!, c: f.values.c!, rhoF: f.values.rho!,
      solidBcs: solidBcsOf(spec, a.node.from, m).filter((b) => b.type !== 'traction' && b.type !== 'pressure'), pressureZero: pz,
      nModes, shiftHz, spec, signal: cE.signal, tags: { u: a.node.from, p: a.node.to },
    });
    return sol as Solution;
  },
};

export const TWOWAY_COUPLINGS: CouplingImpl[] = [piezoelectric, acousticStructure];

const own = { owner: '@amp/physics', provisional: true } as const;
export const TWOWAY_REGISTRATIONS: Registration[] = [
  { kind: 'coupling', type: 'piezoelectric', owner: '@amp/physics', for: ['elastic', 'electrostatics'],
    description: 'Monolithic piezoelectric u-V (stress-charge form); bands along a path of wavevectors, eigen with short circuit (grounded electrodes) or open circuit (terminal = floating electrode), stationary, and driven over frequency with the admittance of the terminals; capacitors, inductors and resistors on a terminal; periodic cells at a wavevector and absorbing layers (conditions of the solid); 3d and plane-strain',
    settings: z.strictObject({
      crystals: crystalsSchema.optional(),
      euler: vector('1', 3).optional().meta({ description: 'advanced alternative to crystals: ZXZ Euler angles (phi, theta, psi), R = Rz(phi) Rx(theta) Rz(psi) maps crystal-frame to model-frame components, applied to every material that the crystals of the solid do not list' }),
      length: quantity('m', { gt: 0 }).optional().meta({ description: 'out-of-plane length of a 2D model: charges, currents, admittances and lumped elements belong to a device of this length (absent: results per metre)' }),
      stress: z.union([z.boolean(), z.array(z.enum(['sxx', 'syy', 'szz', 'syz', 'sxz', 'sxy'])).min(1)]).optional().meta({ description: 'frequency study: also return the stress of the solid, complex components sxx_re, sxx_im, ... in the axes of the model (peak values, with the piezoelectric part and the losses). true: all components; a list such as [sxx, syy]: only these, which saves memory in 3D' }),
    }),
    check: (n) => { const st = (n.settings ?? {}) as { euler?: unknown; crystals?: unknown }; return st.euler !== undefined && st.crystals !== undefined ? [{ path: ['settings'], message: 'give crystals or euler, not both' }] : []; } },
  { kind: 'coupling', type: 'acoustic-structure', owner: '@amp/physics', for: ['elastic', 'acoustics'],
    description: 'Monolithic acoustic-structure eigenfrequencies, unsymmetric u-p form; wet interface = faces shared by elastic and acoustics domains. Frequency study: solid and fluid driven at given frequencies, in 2D and 3D, by forces, by an incident plane wave or, together with a piezoelectric coupling of the same solid, by voltages; the fluid is open through absorbing layers (pml) or, in 3D, a sphere (scattering with center). P_<condition> = power that leaves there; with an incident wave P_in is the power taken out of it. Repeating sides: give the solid and the fluid a periodic condition each, on the same two planes; k is that of the solid. Eigen study with repeating or open sides (pml, or scattering without center on a flat face), also with a piezoelectric solid: complex frequencies near settings.shift, f_<k>, fIm_<k> above 0 for a mode that radiates, Q_<k>, and solid_<k> = share of the kinetic energy in the solid' },
  // elastic prescribed displacement components (lane MT, DevLog-033 E1; kept here so it reaches L4_REGISTRATIONS through
  // COUPLING_REGISTRATIONS; MC may move it to registrations.ts). Point selections (pnt:) also work for 'fixed'.
  { kind: 'bc', type: 'displacement', owner: '@amp/physics', for: ['elastic'], select: ['bnd', 'edg', 'pnt'],
    description: 'Prescribed displacement components ux, uy (, uz; axisymmetric: ux radial, uz axial) on boundaries, edges of layer stacks or points (any subset; the others stay free), constant or an expression of the position, e.g. to remove rigid-body motion',
    settings: z.strictObject({ ux: field('m', { vars: 'space' }).optional(), uy: field('m', { vars: 'space' }).optional(), uz: field('m', { vars: 'space' }).optional() }),
    check: (n) => { const st = (n.settings ?? {}) as Record<string, unknown>; return ['ux', 'uy', 'uz'].some((k) => st[k] !== undefined) ? [] : [{ path: ['settings'], message: 'give at least one of ux, uy, uz' }]; } },
  // tensor material properties needed by the piezoelectric coupling (provisional until @amp/materials adopts them)
  { kind: 'property', type: 'C', ...own, unit: 'Pa', scalar: false, tensor: STIFFNESS_COMPONENTS, description: 'Elastic stiffness tensor c^E (Voigt, crystal frame; z = c / poling axis)' },
  { kind: 'property', type: 'compliance', ...own, unit: '1/Pa', scalar: false, tensor: COMPLIANCE_COMPONENTS, description: 'Elastic compliance tensor s (Voigt), e.g. from engineering constants: S11 = 1/E1, S12 = -nu12/E1, S66 = 1/G12; instead of C' },
  { kind: 'property', type: 'e_piezo', ...own, unit: 'C/m^2', scalar: false, tensor: PIEZO_COMPONENTS, description: 'Piezoelectric stress constants e (3x6 Voigt, crystal frame)' },
  { kind: 'property', type: 'loss_factor', ...own, unit: '1', bounds: { ge: 0 }, description: 'Mechanical loss factor eta of a frequency study: stiffness C (1 + i eta), eta = 1 / Q of the material' },
  // eps_r gains the uniaxial tensor form of @amp/materials (properties.ts: eps_r scalar | uniaxial); piezoelectric materials give the clamped eps^S
  { kind: 'property', type: 'eps_r', ...own, unit: '1', tensor: PERMITTIVITY_COMPONENTS, description: 'Relative permittivity (real part); scalar, or uniaxial perp / par in the crystal frame (piezoelectric: clamped eps^S)' },
];

void z;
