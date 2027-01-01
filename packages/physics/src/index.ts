// SPDX-License-Identifier: GPL-3.0-or-later
// @amp/physics (C4): physics modules, the registry of modules for the eval harness (`modules`, `registry`), the
// `prepareRun` hook (spec + eval case -> RunContext), and the spec registrations of the physics types.
// Every exported module is wrapped: readiness adds the spec-level checks (N/A values, T0, nModes; audit S4); run
// checks readiness on the prepared spec, merges the prepareRun stage times (validate, geometry + mesh, materials) into
// Solution.timing (audit S5), and attaches `notes` (prepareRun notes incl. mesh warnings; audit S7) and the eigenvector
// `normalization` statement (L5 request 7).

import type { PhysicsModule, RunContext, Solution, Spec } from '@amp/spec/types';
import { heatModule as heat0 } from './heat/index.ts';
import { moistureModule as moist0 } from './moisture/index.ts';
import { elasticModule as elastic0 } from './elastic/index.ts';
import { crystalMaterials } from './elastic/crystal.ts';
import { electrostaticsModule as es0 } from './electrostatics/index.ts';
import { magnetostaticsModule as ms0 } from './magnetostatics/index.ts';
import { emModes as modes0 } from './modes/index.ts';
import { emwModule as emw0 } from './em3d/index.ts';
import { acousticsModule as ac0 } from './acoustics/index.ts';
import { emwAxisymModule as emax0 } from './em-axisym/index.ts';
import { currentsModule as cur0 } from './currents/index.ts';
import { emw2dModule as emw2d0, WAVE2D_NORMALIZATION } from './wave2d/index.ts';
import { semiconductorModule as semi0 } from './semi/index.ts';
import { circuitModule as circ0 } from './circuit/index.ts';
import { equationModule as eqn0 } from './equation/index.ts';
import { hyperelasticModule as rub0 } from './rubber/index.ts';
import { useModules } from './driver.ts';
import { PHYSICS_STUDIES, physicsStudyReasons, solvedStudy, studyUse } from './studies.ts';
import { specReadiness, type ReadinessNeeds } from './common/ctx.ts';

export type SolutionExt = Solution & { notes?: string[]; normalization?: string };

const NEEDS: Record<string, ReadinessNeeds> = {
  heat: { props: [], t0: true },         // k: checked by the module (a model may state it in settings.conductivity)
  moisture: { props: [] },               // D_moisture, C_sat: checked by the module (settings.values can state them)
  elastic: { props: ['E', 'nu'] },
  electrostatics: { props: ['eps_r'] },
  magnetostatics: { props: ['mu_r'] },
  'em-modes': { props: [] },             // n or eps_r: checked by the module (either one)
  emw: { props: ['eps_r', 'mu_r'], eigen: true },
  'emw-axisym': { props: ['eps_r', 'mu_r'], eigen: true },
  acoustics: { props: ['c'], propsIfMulti: ['rho'], eigen: true },
  currents: { props: ['sigma'] },
  semiconductor: { props: ['eps_r'] },
  circuit: { props: [] },
  equation: { props: [] },
  hyperelastic: { props: ['C10', 'C01', 'bulk_modulus'] },
  'emw-2d': { props: [] },               // eps_r or n: checked by the module (DevLog-042)
};

export const NORMALIZATION: Record<string, string> = {
  'emw-axisym': 'E_rphiz per mode is M-orthonormal over the meridional section: int eps_r (|E_t|^2 + E_phi^2) r dr dz = 1 V^2 m (the azimuthal factor pi or 2 pi omitted; arbitrary sign)',
  emw: 'E (NED coefficients and E_nodal) per mode is M-orthonormal: int eps_r E . E dV = 1 V^2 m (arbitrary amplitude and sign). E is real, H = j curl E / (omega mu0 mu_r) is imaginary (H_im, time convention exp(+j omega t)); We, Wm: time means of the energy densities, both eps0 / 4 V^2 m in the whole cavity',
  acoustics: 'p per mode is M-orthonormal: int p^2 / (rho c^2) dV = 1 (rho = 1 kg/m^3 when a single fluid has no density); arbitrary sign (frequency runs: the driven-solver statement)',
  'emw-2d': WAVE2D_NORMALIZATION,
  'em-modes': 'fields per mode scaled to max |E| = 1 V/m over the triangle centroids (EO convention: E_t, H_t real, E_z = j ez, H_z = j hz)',
};

type StudyLike = { id: string; type: string; physics?: string[]; settings?: Record<string, unknown> };

/**
 * Eigen studies take `solver` (direct | ams | auto) and `rtol`, which only the 3D electromagnetic eigen solve (physics
 * type emw) reads (DevLog-050 s.9). Another physics in an eigen study with solver ams or auto is refused (it would
 * silently run the direct solver); a study that also solves an emw physics keeps the setting for that one.
 */
function eigenSolverReasons(spec: Spec, physicsId: string, type: string): string[] {
  if (type === 'emw') return [];
  const phys = (spec.physics ?? []) as Array<{ id: string; type: string }>;
  const out: string[] = [];
  for (const st of (spec.studies ?? []) as StudyLike[]) {
    if (st.type !== 'eigen') continue;
    if (st.physics?.length && !st.physics.includes(physicsId)) continue;
    const solver = st.settings?.solver;
    if (solver !== 'ams' && solver !== 'auto') continue;
    if (st.physics?.some((pid) => phys.find((p) => p.id === pid)?.type === 'emw')) continue;
    out.push(`study '${st.id}': solver '${String(solver)}' applies only to the 3D electromagnetic eigen solve (physics type emw); the ${type} eigen solve uses its direct solver: remove the setting or set solver: direct`);
  }
  return out;
}

/** The spec without the materials that elasticity solves with a stiffness tensor: they need no E and nu. */
const withoutCrystals = (spec: Spec, physicsId: string): Spec => { const ids = crystalMaterials(spec, physicsId); return ids.size ? { ...spec, materials: (spec.materials ?? []).filter((x) => !ids.has(x.id)) } : spec; };

/** Properties that readiness asks for: a driven 3D wave takes eps_r or n and a non-magnetic default like the 2D one. */
const needsOf = (m: PhysicsModule, spec: Spec, physicsId: string, study?: StudyLike): ReadinessNeeds | undefined => {
  if (m.type !== 'emw') return NEEDS[m.type];
  // the study that is asked about decides: an eigen study beside a frequency study needs more than that one
  if (study?.type === 'frequency') return { props: [] };
  const own = (spec.studies ?? []).filter((s) => !(s as StudyLike).physics?.length || (s as StudyLike).physics!.includes(physicsId)).map((s) => solvedStudy(spec, s));
  return own.length && own.every((s) => s.type === 'frequency') ? { props: [] } : NEEDS.emw;
};

function wrap(m: PhysicsModule): PhysicsModule {
  if (!PHYSICS_STUDIES[m.type]) throw new Error(`physics '${m.type}' does not state which studies it solves (studies.ts)`);
  return {
    type: m.type,
    dims: m.dims,
    readiness(spec, physicsId, study) {
      const r = m.readiness(spec, physicsId, study);
      let extra: string[] = [];
      try { const needs = needsOf(m, spec as Spec, physicsId, study as StudyLike | undefined); extra = needs ? specReadiness(m.type === 'elastic' ? withoutCrystals(spec as Spec, physicsId) : spec as Spec, physicsId, needs) : []; } catch (e) { extra = [(e as Error).message]; }
      try { extra.push(...eigenSolverReasons(spec as Spec, physicsId, m.type)); } catch { /* malformed studies: reported by validation */ }
      try { extra.push(...physicsStudyReasons(spec as Spec, physicsId)); } catch { /* malformed studies: reported by validation */ }
      const reasons = [...r.reasons, ...extra.filter((x) => !r.reasons.includes(x))];
      return { ready: reasons.length === 0, reasons };
    },
    async run(given: RunContext) {
      const ctx: RunContext = { ...given, study: solvedStudy(given.spec, given.study) };
      const no = studyUse(ctx.spec, given.study, ctx.physicsId).reason;
      if (no) throw new Error(`${m.type} not ready: ${no}`);
      const rd = m.type === 'emw' ? this.readiness(ctx.spec, ctx.physicsId, ctx.study) : this.readiness(ctx.spec, ctx.physicsId);
      if (!rd.ready) throw new Error(`${m.type} not ready: ${rd.reasons.join('; ')}`);
      const c = ctx as RunContext & { timing?: Record<string, number>; notes?: string[] };
      const sol = (await m.run(ctx)) as SolutionExt;
      if (c.timing) sol.timing = { ...c.timing, ...sol.timing };
      const notes = [...(c.notes ?? []), ...((ctx.mesh as { warnings?: string[] }).warnings ?? []).map((w) => `mesh warning: ${w}`)];
      const st = ctx.study as StudyLike;
      if (m.type !== 'emw' && st.type === 'eigen' && st.settings?.rtol !== undefined) notes.push(`study '${st.id}': rtol is not used (only the 3D electromagnetic eigen solve with solver ams reads it)`);
      if (notes.length) sol.notes = [...new Set([...(sol.notes ?? []), ...notes])];
      // a module's own statement wins (acoustics frequency runs go through the driven solver, DevLog-042)
      if (NORMALIZATION[m.type] && !sol.normalization) sol.normalization = NORMALIZATION[m.type];
      return sol;
    },
  };
}

export const heatModule = wrap(heat0);
export const moistureModule = wrap(moist0);
export const elasticModule = wrap(elastic0);
export const electrostaticsModule = wrap(es0);
export const magnetostaticsModule = wrap(ms0);
export const emModes = wrap(modes0);
export const emwModule = wrap(emw0);
export const acousticsModule = wrap(ac0);
export const emwAxisymModule = wrap(emax0);
export const currentsModule = wrap(cur0);
export const emw2dModule = wrap(emw2d0);
export const semiconductorModule = wrap(semi0);
export const circuitModule = wrap(circ0);
export const equationModule = wrap(eqn0);
export const hyperelasticModule = wrap(rub0);

export const modules: PhysicsModule[] = [heatModule, moistureModule, elasticModule, electrostaticsModule, magnetostaticsModule, emModes, emwModule, acousticsModule, emwAxisymModule, currentsModule, emw2dModule, semiconductorModule, circuitModule, equationModule, hyperelasticModule];
export const registry: Record<string, PhysicsModule> = Object.fromEntries(modules.map((x) => [x.type, x]));
useModules(registry);

export { solveHarmonic, type Sine } from './heat/harmonic.ts';
export { solveHeat, SIGMA_SB, type HeatProblem, type HeatBc } from './heat/index.ts';
export { solveElastic, stressErrorL2, dMatrix, type ElasticProblem, type ElasticBc } from './elastic/index.ts';
export { solveElectrostatics, EPS0, MU0, type ElectrostaticsProblem } from './electrostatics/index.ts';
export { solveMagnetostatics, type MagnetostaticsProblem } from './magnetostatics/index.ts';
export { solveModes } from './modes/index.ts';
export { solveCavity } from './em3d/index.ts';
export { SweepStore } from './em3d/keep.ts';
export { solveAcousticModes } from './acoustics/index.ts';
export { solveAxisymModes, reconstruct3D } from './em-axisym/index.ts';
export { stiffnessInUse } from './couplings/twoway.ts';
export { prepareRun, type PrepareArgs, type CaseCtx, type MaterialLibrary } from './prepare.ts';
export { physicsRegistry, registerPhysics, L4_REGISTRATIONS, RESULT_NAMES } from './registrations.ts';
export { RESULT_WORDS, resultWord, sureResults, type ResultWord } from './result-words.ts';
export { ENGINE, PHYSICS_VERSION } from './common/solution.ts';
export { compileField, type FieldValue } from './common/field.ts';
export { solveElasticModes, ELASTIC_MODAL_NORMALIZATION } from './elastic/modal.ts';
export { solveElasticAxisym } from './elastic/axisym.ts';
export { freeStrainAt, strainInputs, type StressFreeStrain } from './elastic/strain.ts';
export { solvePiezo, PIEZO_NORMALIZATION } from './coupled/piezo.ts';
export { sectionModes, sectionOf, type Section, type SectionMode, type SolidPort } from './coupled/section-modes.ts';
export { solvePiezoDriven, PIEZO_DRIVEN_NORMALIZATION, type PiezoDrivenProblem, type DrivenTerminal } from './coupled/piezo-driven.ts';
export { solveAcousticStructure, FSI_NORMALIZATION } from './coupled/fsi.ts';
export { solveCurrents, type CurrentsProblem, type CurrentsTerminal } from './currents/index.ts';
export { solveWave2D, studyFrequencies, WAVE2D_REGISTRATIONS, RESULT_NAMES_WAVE2D, C0, WAVE2D_NORMALIZATION } from './wave2d/index.ts';
export { solveCircuit, lineVoltage, wiringFaults, type CircuitElement, type CircuitState } from './circuit/solve.ts';
export { solveSemiconductor, type SemiSolution } from './semi/index.ts';
export type { SemiProblem, SemiMobility } from './semi/device.ts';
export { PHYSICS_STUDIES, COUPLING_STUDIES, studyUse, solvedStudy, type StudyUse } from './studies.ts';
export { runStudy, studyReadiness, planStudy, solveSteps, type SolveStep, type StudyPlan, type StudyGroup, type StudyOptions, type RunStudyOptions } from './driver.ts';
export { COUPLINGS, COUPLING_REGISTRATIONS, couplingImpl, type CouplingImpl } from './couplings/index.ts';
