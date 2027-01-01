// SPDX-License-Identifier: GPL-3.0-or-later
// Study driver (C11, DevLog-031): runs every physics of a study on the shared study mesh, in topological order of the
// spec couplings. Sequential couplings map the upstream solution into `RunContext.inputs` of the downstream physics
// (CouplingImpl.map); a monolithic coupling solves its two physics as one group (CouplingImpl.run). The merged
// Solution tags each field with its physics id, keys scalars `<physics id>.<name>` (and also by bare name when that
// name is unique), keys module stage times `<physics id>.<stage>` (stage sums and the shared prepare stages unprefixed),
// sums stats (per physics in stats.byPhysics) and carries one run record. A study with one physics and no coupling is
// the plain module run (same Solution object).

import type { CoupledInput, CouplingNode, FieldData, PhysicsModule, RunContext, Solution, Spec, StudyNode } from '@amp/spec/types';
import { isoNow } from '@amp/spec';
import { plannedUse } from './planned.ts';
import { waveMaterialReasons } from './prepare.ts';
import { physicsStudyReasons, solvedStudy, startReason, studyUse } from './studies.ts';
import { COUPLINGS, COUPLING_NEEDS, couplingImpl, type CouplingImpl } from './couplings/index.ts';
import { requireOneTemperature } from './moisture/index.ts';
import { physicsNode, q, specReadiness } from './common/ctx.ts';
import { selectEntities } from './common/mesh.ts';
import { markOpen } from './common/eigen.ts';
import { attachMesh, checkAbort } from './common/solution.ts';
import { Recorder, recording } from './common/convergence.ts';
import { iterativeChoice, withMemoryEstimate } from './common/memory.ts';
import { setPrecision, withPrecisionRecord, type Precision } from '@amp/core/la/precision';
import { inTurn } from '@amp/core/turn';
import { mergeSolverRecords, withStudySolver } from './common/scalar.ts';

type SolutionExt = Solution & { notes?: string[]; normalization?: string };

let defaultModules: Record<string, PhysicsModule> = {};
/** Set the module registry used when runStudy / studyReadiness get no `modules` (done by @amp/physics index.ts). */
export function useModules(reg: Record<string, PhysicsModule>): void { defaultModules = reg; }

export interface StudyOptions {
  /** study id (default: prep.study for runStudy, the first study for studyReadiness) */
  studyId?: string;
  /** physics modules by type (default: the @amp/physics registry) */
  modules?: Record<string, PhysicsModule>;
  /** coupling implementations (default: core + photonic + two-way) */
  couplings?: readonly CouplingImpl[];
}
export interface RunStudyOptions extends StudyOptions {
  progress?: RunContext['progress'];
  signal?: AbortSignal;
}

/** `fluid`: coupling of the solid of a piezoelectric group to a fluid, part of the same system */
export interface StudyGroup { ids: string[]; coupling?: CouplingNode; fluid?: CouplingNode }
export interface StudyPlan {
  /** the study that is solved (for a parametric study: the one it sweeps) */
  study: StudyNode | null;
  /** physics ids the study solves */
  physics: string[];
  /** solve order: single physics, or the two physics of a monolithic coupling */
  groups: StudyGroup[];
  /** sequential couplings between physics of the study */
  edges: CouplingNode[];
  reasons: string[];
}

const physType = (spec: Spec, id: string) => (spec.physics ?? []).find((p) => p.id === id)?.type;

/** Order and checks of a study's physics and couplings (no module readiness). */
export function planStudy(spec: Spec, studyId?: string, o: StudyOptions & { physicsId?: string } = {}): StudyPlan {
  const reasons: string[] = [];
  const studies = (spec.studies ?? []) as StudyNode[];
  const asked = studyId !== undefined ? studies.find((s) => s.id === studyId) ?? null : studies[0] ?? null;
  if (!asked) return { study: null, physics: [], groups: [], edges: [], reasons: [studyId !== undefined ? `no study '${studyId}' in the spec` : 'no study in the spec'] };
  const study = solvedStudy(spec, asked);
  const listed = (study as { physics?: string[] }).physics;
  const physics = listed?.length ? [...listed] : o.physicsId ? [o.physicsId] : [];
  if (!physics.length) reasons.push(`study '${study.id}' lists no physics`);
  reasons.push(...plannedUse(spec, physics, study));
  for (const pid of physics) if (!physType(spec, pid)) reasons.push(`physics '${pid}' not in the spec`);
  reasons.push(...new Set(physics.map((pid) => studyUse(spec, asked, pid).reason).filter((r) => r !== undefined)));
  // a path is followed by the rubber solver alone; another physics would silently solve one state
  if ((study.settings as { path?: unknown } | undefined)?.path !== undefined && study.type === 'stationary') for (const pid of physics) { const t = physType(spec, pid); if (t && t !== 'hyperelastic') reasons.push(`study '${study.id}': '${pid}' (${t}) does not follow the path of a study; only hyperelastic does. Use a parametric study`); }
  // start of a time study from a stationary one: heat reads it, and that study has to be solvable as well
  const from = study.type === 'time' ? (study.settings as { startFrom?: string } | undefined)?.startFrom : undefined;
  if (from !== undefined) {
    const heat = physics.filter((pid) => physType(spec, pid) === 'heat'), why = heat.flatMap((pid) => startReason(spec, study, pid) ?? []);
    if (!heat.length) reasons.push(`study '${study.id}': startFrom is only read by heat, and the study does not solve it`);
    reasons.push(...why);
    if (heat.length && !why.length) reasons.push(...planStudy(spec, from, o).reasons.map((r) => `study '${from}', from which '${study.id}' starts: ${r}`));
  }
  const impls = o.couplings ?? COUPLINGS;
  const inStudy = new Set(physics);
  const nodes = ((spec as { couplings?: CouplingNode[] }).couplings ?? []).filter((c) => inStudy.has(c.to));
  const edges: CouplingNode[] = [];
  const mono: CouplingNode[] = [];
  for (const c of nodes) {
    const impl = couplingImpl(c.type, impls);
    if (!inStudy.has(c.from)) { reasons.push(`coupling '${c.id}' (${c.type}): physics '${c.from}' is not solved by study '${study.id}'`); continue; }
    if (!impl) { reasons.push(`coupling '${c.id}': no implementation of coupling type '${c.type}' in @amp/physics`); continue; }
    const ft = physType(spec, c.from), tt = physType(spec, c.to);
    if (ft !== impl.from || tt !== impl.to) { reasons.push(`coupling '${c.id}' (${c.type}) needs ${impl.from} -> ${impl.to}, got ${ft} -> ${tt}`); continue; }
    if (impl.kind === 'monolithic') { if (!impl.run) reasons.push(`coupling '${c.id}' (${c.type}): monolithic implementation has no run()`); else mono.push(c); }
    else if (!impl.map) reasons.push(`coupling '${c.id}' (${c.type}): sequential implementation has no map()`);
    else edges.push(c);
  }
  // the strains of several couplings add up, so the same moisture must not come in twice
  for (const [i, c] of edges.entries()) if (c.type === 'moisture-swelling') {
    const same = edges.slice(0, i).find((b) => b.type === c.type && b.from === c.from && b.to === c.to);
    if (same) reasons.push(`couplings '${same.id}' and '${c.id}' (moisture-swelling) both take '${c.from}' to '${c.to}', which would count its swelling twice. Keep one`);
  }
  // groups: monolithic couplings join their two physics; a piezoelectric solid in a fluid joins three in frequency and eigen studies
  const groupOf = new Map<string, StudyGroup>();
  const groups: StudyGroup[] = [];
  for (const c of [...mono].sort((a, b) => Number(b.type === 'piezoelectric') - Number(a.type === 'piezoelectric'))) {
    const with3 = groupOf.get(c.from);
    if (c.type === 'acoustic-structure' && with3?.coupling?.type === 'piezoelectric' && !with3.fluid && !groupOf.has(c.to)) {
      if (study.type !== 'frequency' && study.type !== 'eigen') { reasons.push(`coupling '${c.id}': a piezoelectric solid in a fluid is solved in frequency and eigen studies, not in the ${study.type} study '${study.id}'`); continue; }
      with3.fluid = c; with3.ids.push(c.to); groupOf.set(c.to, with3); continue;
    }
    if (groupOf.has(c.from) || groupOf.has(c.to)) { reasons.push(`coupling '${c.id}': a physics in more than one monolithic coupling is not supported`); continue; }
    const g: StudyGroup = { ids: [c.from, c.to], coupling: c };
    groupOf.set(c.from, g); groupOf.set(c.to, g); groups.push(g);
  }
  for (const pid of physics) if (!groupOf.has(pid)) { const g: StudyGroup = { ids: [pid] }; groupOf.set(pid, g); groups.push(g); }
  for (const e of edges) if (groupOf.get(e.from) === groupOf.get(e.to)) reasons.push(`coupling '${e.id}': sequential coupling inside the monolithic group of '${e.from}' and '${e.to}'`);
  // Kahn order over groups; ties in study order
  const rank = (g: StudyGroup) => Math.min(...g.ids.map((id) => physics.indexOf(id)));
  const indeg = new Map<StudyGroup, number>(groups.map((g) => [g, 0]));
  for (const e of edges) { const a = groupOf.get(e.from)!, b = groupOf.get(e.to)!; if (a !== b) indeg.set(b, indeg.get(b)! + 1); }
  const order: StudyGroup[] = [];
  const ready = groups.filter((g) => indeg.get(g) === 0);
  while (ready.length) {
    ready.sort((a, b) => rank(a) - rank(b));
    const g = ready.shift()!;
    order.push(g);
    for (const e of edges) {
      const a = groupOf.get(e.from)!, b = groupOf.get(e.to)!;
      if (a !== g || a === b) continue;
      indeg.set(b, indeg.get(b)! - 1);
      if (indeg.get(b) === 0) ready.push(b);
    }
  }
  if (order.length < groups.length) reasons.push(`couplings form a cycle among ${groups.filter((g) => !order.includes(g)).flatMap((g) => g.ids).join(', ')} (sequential couplings must be acyclic; two-way couplings are monolithic)`);
  return { study, physics, groups: order.length === groups.length ? order : groups, edges, reasons };
}

/** One step of a solve, for display. */
export interface SolveStep {
  /** id its progress messages start with: a physics, or the coupling; two physics of one system are joined by `+` */
  id: string;
  /** plain words where the coupling has them; else the physics names say it */
  label?: string;
  physics: string[];
  /** where its settings stand in the model: the node, and the entries of its settings that count here (absent = all) */
  settings: Array<{ kind: 'physics' | 'coupling'; id: string; keys?: readonly string[] }>;
}
/** The steps of a study in the order they are solved: one per physics, one per system of two physics, and the parts of a
 *  coupling that solves them one after the other. Settings that several steps share stand at the study. */
export function solveSteps(spec: Spec, studyId?: string, o: StudyOptions = {}): SolveStep[] {
  const plan = planStudy(spec, studyId, o);
  if (plan.reasons.length) return [];
  const feeds = (pid: string): SolveStep['settings'] => plan.edges.filter((e) => e.to === pid).map((e) => ({ kind: 'coupling', id: e.id }));
  return plan.groups.flatMap((g): SolveStep[] => {
    const c = g.coupling, parts = c && couplingImpl(c.type, o.couplings ?? COUPLINGS)?.steps;
    if (!c) return [{ id: g.ids[0]!, physics: g.ids, settings: [{ kind: 'physics', id: g.ids[0]! }, ...feeds(g.ids[0]!)] }];
    if (!parts) return [{ id: g.ids.join('+'), physics: g.ids, settings: [{ kind: 'coupling', id: c.id }, ...(g.fluid ? [{ kind: 'coupling' as const, id: g.fluid.id }] : []), ...g.ids.flatMap((id): SolveStep['settings'] => [{ kind: 'physics', id }, ...feeds(id)])] }];
    return parts.map((p) => { const pid = p.of === 'coupling' ? null : c[p.of]; return { id: pid ?? c.id, label: p.label, physics: pid ? [pid] : g.ids, settings: [{ kind: 'coupling', id: c.id, keys: p.keys }, ...(pid ? [{ kind: 'physics' as const, id: pid }, ...feeds(pid)] : [])] }; });
  });
}

/** Readiness of a whole study: module readiness of each physics, coupling implementations and order, coupling property needs; with `library` also the permittivity of its materials at the frequencies of a wave study. */
export function studyReadiness(spec: Spec, studyId?: string, o: StudyOptions & { physicsId?: string; library?: Parameters<typeof waveMaterialReasons>[3] } = {}): { ready: boolean; reasons: string[]; order: string[] } {
  const plan = planStudy(spec, studyId, o);
  const mods = o.modules ?? defaultModules;
  const reasons = [...plan.reasons];
  // physics of a monolithic group are assembled by the coupling (e.g. piezo: stiffness tensor C instead of E, nu;
  // electrodes instead of a terminal), so the single-module readiness does not apply to them
  const inMono = new Set(plan.groups.filter((g) => g.coupling).flatMap((g) => g.ids));
  for (const pid of plan.physics) {
    const t = physType(spec, pid);
    if (!t || inMono.has(pid)) continue;
    const mod = mods[t];
    if (!mod) { reasons.push(`no @amp/physics module registered for type '${t}' (${pid})`); continue; }
    const r = mod.readiness(spec, pid, plan.study ?? undefined);
    const said = physicsStudyReasons(spec, pid);   // the plan answers for the chosen study
    if (!r.ready) reasons.push(...r.reasons.filter((x) => !said.includes(x)).map((x) => `${pid}: ${x}`));
    if (o.library && plan.study) reasons.push(...waveMaterialReasons(spec, pid, plan.study, o.library).map((x) => `${pid}: ${x}`));
  }
  for (const c of [...plan.edges, ...plan.groups.flatMap((g) => (g.coupling ? [g.coupling] : []))]) {
    const need = COUPLING_NEEDS[c.type];
    if (!need) continue;
    for (const [end, props] of [['to', need.to], ['from', need.from]] as const) {
      if (!props?.length) continue;
      try {
        for (const x of specReadiness(spec, c[end], { props })) if (x.startsWith('materials.')) reasons.push(`coupling '${c.id}': ${x}`);
      } catch (e) { reasons.push(`coupling '${c.id}': ${(e as Error).message}`); }
    }
  }
  // thermal strain enters the static elastic solve only: modal analysis has no thermal prestress (audit FE item 1)
  for (const c of plan.edges) if ((c.type === 'thermal-expansion' || c.type === 'moisture-swelling') && (plan.study?.type === 'eigen' || plan.study?.type === 'bands')) reasons.push(`coupling '${c.id}': ${c.type} into an eigen study is not supported (no ${c.type === 'thermal-expansion' ? 'thermal ' : ''}prestress in modal analysis)`);
  // electro-optic uses one electrostatics solve: exactly one terminal condition (audit FE item 3)
  for (const c of plan.edges) if (c.type === 'electro-optic') {
    const terms = ((spec.physics ?? []).find((p) => p.id === c.from)?.bcs ?? []).filter((b) => b.type === 'terminal').map((b) => b.id);
    if (terms.length > 1) reasons.push(`coupling '${c.id}' (electro-optic): electrostatics '${c.from}' has ${terms.length} terminal conditions (${terms.join(', ')}); electro-optic supports exactly one terminal (settings.terminal selects its 1 V solve), since several terminals give one solve per terminal (param steps)`);
  }
  // a merged solution holds one step set: at most one solve group may produce steps (MO finding, DevLog-031)
  const stepped = plan.groups.map((g) => ({ g, k: g.ids.map((id) => stepKindOf(spec, id, plan.study)).find((x) => x) })).filter((x) => x.k);
  // time steps of one study are the same for all of its physics (checked again when the solutions are merged)
  if (stepped.length > 1 && !stepped.every((x) => x.k === 'time steps')) reasons.push(`physics ${stepped.map((x) => `'${x.g.ids.join('+')}' (${x.k})`).join(' and ')} all produce steps, and a merged multiphysics solution holds one step set${stepped.some((x) => x.k!.startsWith('param')) ? '; an electrostatics physics feeding a coupling needs one terminal (plus ground or potentials): the coupling uses its 1 V or applied solve' : ''}`);
  // growing steps: heat and moisture (one kernel) read them; a physics without time steps is solved once and needs none
  if ((plan.study?.settings as { growth?: number } | undefined)?.growth !== undefined && plan.study!.type === 'time' && !stepped.some((x) => x.k === 'time steps')) reasons.push(`study '${plan.study!.id}': growing time steps (growth) are only read by heat and moisture, and the study solves neither; remove growth or give a constant dt`);
  // monolithic groups: the coupling's own readiness (MT, DevLog-033 R3)
  const impls = o.couplings ?? COUPLINGS;
  for (const g of plan.groups) if (g.coupling) {
    try { reasons.push(...(couplingImpl(g.coupling.type, impls)?.readiness?.(spec, g.coupling, plan.study ?? undefined, g.fluid) ?? []).map((x) => `coupling '${g.coupling!.id}': ${x}`)); }
    catch (e) { reasons.push(`coupling '${g.coupling.id}': ${(e as Error).message}`); }
  }
  const uniq = [...new Set(reasons)];
  return { ready: uniq.length === 0, reasons: uniq, order: plan.groups.flatMap((g) => g.ids) };
}

/** Steps a physics will produce in a study (prediction for readiness; null = none). */
function stepKindOf(spec: Spec, pid: string, study: StudyNode | null): string | null {
  const p = (spec.physics ?? []).find((x) => x.id === pid);
  if (!p || !study) return null;
  switch (p.type) {
    case 'electrostatics': { const n = (p.bcs ?? []).filter((b) => b.type === 'terminal').length; return n > 1 ? `param steps: ${n} terminal solves` : null; }
    case 'heat': case 'moisture': return study.type === 'time' ? 'time steps' : study.type === 'frequency' ? 'freq steps' : null;
    case 'em-modes': case 'emw-axisym': case 'equation': return 'eigen steps';
    case 'emw': case 'emw-2d': return study.type === 'frequency' ? 'freq steps' : 'eigen steps';
    case 'acoustics': return study.type === 'frequency' ? 'freq steps' : 'eigen steps';
    case 'magnetostatics': case 'circuit': return study.type === 'frequency' ? 'freq steps' : null;
    case 'hyperelastic': return study.settings && 'path' in study.settings ? 'param steps: the path of the load' : null;
    case 'elastic': return study.type === 'eigen' || study.type === 'bands' ? 'eigen steps' : null;
    default: return null;
  }
}

/** Fields of one physics in a (possibly monolithic) solution. */
function viewOf(sol: Solution, pid: string, group: StudyGroup): Solution {
  if (!group.coupling) return sol;
  return { ...sol, fields: sol.fields.filter((f) => (f.physics ?? group.coupling!.from) === pid) };
}

/** Run every physics of the study (C11). A large direct solve says how much memory it needs before it starts. A second call waits for the first (core/turn.ts). */
export const runStudy = (prep: RunContext, opts: RunStudyOptions = {}): Promise<SolutionExt> => inTurn(() => runOne(prep, opts), opts.signal ?? prep.signal);

async function runOne(prep: RunContext, opts: RunStudyOptions): Promise<SolutionExt> {
  const plan = planStudy(prep.spec, opts.studyId ?? prep.study.id, { ...opts, physicsId: prep.physicsId });
  const progress = opts.progress ?? prep.progress, type = (plan.study ?? prep.study).type;
  const hint = iterativeChoice(plan.groups.filter((g) => !g.coupling).flatMap((g) => g.ids.map((i) => physType(prep.spec, i)!)), type, plan.groups.every((g) => g.coupling));
  let at = prep.physicsId;   // the physics (or monolithic group) being solved
  const signal = opts.signal ?? prep.signal, rec = new Recorder((curves) => progress('convergence', 0, undefined, { curves }));
  // the counted steps of a study say where its solves are
  const tell: RunContext['progress'] = (stage, frac, msg, more) => { if (more?.of && msg) rec.at = msg.replace(/^[^:\s]+: |, \d+ unknowns/g, '').replace(/\d\.\d+e[+-]\d+/g, (v) => Number(v).toExponential().replace('+', '')); progress(stage, frac, msg, more); };
  const arithmetic = ((plan.study ?? prep.study) as { settings?: { precision?: Precision } }).settings?.precision, before = arithmetic ? setPrecision(arithmetic) : null;
  const { value: sol, precision } = await withPrecisionRecord(() => recording(rec, () => withMemoryEstimate({ hint, memory: prep.memory, complex: type === 'frequency', tell: (text) => progress('memory', 0, `${at}: ${text}`) }, () => runPlan(prep, { ...opts, progress: tell }, plan, (ids) => { at = ids.join(', '); rec.physics = ids[0] ?? ''; rec.at = ''; })), () => signal?.aborted ?? false)).finally(() => { if (before) setPrecision(before); });
  if (precision) Object.assign(sol.run, { precision });
  const loss = unusedLoss(prep, plan);
  if (loss) sol.notes = [...(sol.notes ?? []), loss];
  return sol;
}

/** One note when a solid states a mechanical loss that this study does not use: only piezoelectric frequency studies do. */
function unusedLoss(prep: RunContext, plan: StudyPlan): string | null {
  const { spec, mesh } = prep, type = plan.study!.type;
  const doms = new Set<number>();
  for (const g of plan.groups) if (type !== 'frequency') for (const id of g.ids) if (physType(spec, id) === 'elastic') for (const d of selectEntities(mesh.entities, 'domains', physicsNode(spec, id).select)) doms.add(d);
  const lossy = (spec.materials ?? []).filter((m) => {
    const v = (m.override as Record<string, unknown> | undefined)?.loss_factor;
    return v !== undefined && q(spec, v, `${m.id}.loss_factor`) !== 0 && selectEntities(mesh.entities, 'domains', m.select).some((d) => doms.has(d));
  }).map((m) => `'${m.id}'`);
  return lossy.length ? `loss_factor of ${lossy.join(', ')} is not used: this ${type} study is solved without mechanical losses, which only frequency studies take into account` : null;
}
async function runPlan(prep: RunContext, opts: RunStudyOptions, plan: StudyPlan, enter: (ids: readonly string[]) => void): Promise<SolutionExt> {
  const spec = prep.spec;
  const sid = opts.studyId ?? prep.study.id;
  if (plan.reasons.length) throw new Error(`study '${sid}' not ready: ${plan.reasons.join('; ')}`);
  const study = plan.study!.id === prep.study.id ? prep.study : plan.study!;
  const mods = opts.modules ?? defaultModules;
  const impls = opts.couplings ?? COUPLINGS;
  const progress = opts.progress ?? prep.progress;
  const signal = opts.signal ?? prep.signal;
  const modOf = (pid: string): PhysicsModule => {
    const t = physType(spec, pid)!;
    const m = mods[t];
    if (!m) throw new Error(`no @amp/physics module registered for type '${t}' (${pid})`);
    return m;
  };
  const base = (pid: string): RunContext => ({ ...prep, physicsId: pid, study, progress, signal });
  // one physics, no coupling: the plain module run
  if (plan.groups.length === 1 && !plan.groups[0]!.coupling && !plan.edges.length) {
    const pid = plan.groups[0]!.ids[0]!;
    enter([pid]);
    return (await withStudySolver(study, physType(spec, pid), () => modOf(pid).run(base(pid)))) as SolutionExt;
  }
  const startedAt = isoNow();
  const sols = new Map<string, { sol: SolutionExt; group: StudyGroup }>();
  const notes: string[] = [];
  const coupleMs: Record<string, number> = {};
  // what a physics without time steps contributes to a time study
  if (study.type === 'time') for (const pid of plan.physics) {
    const as = studyUse(spec, study, pid).as;
    if (as === 'steady' && !plan.edges.some((e) => e.to === pid)) notes.push(`'${pid}' is solved once, as a steady state that holds during the whole time study '${study.id}'`);
    if (as === 'modes') notes.push(`'${pid}': wavelength and number of modes come from the mode study '${spec.studies!.find((s) => s.type === 'mode' && s.physics.includes(pid))!.id}'`);
  }
  for (const g of plan.groups) {
    checkAbort(signal);
    // the values of a finished step under the names of the merged solution
    const tell: RunContext['progress'] = (stage, frac, msg, more) => {
      const st = more?.step;
      progress(stage, frac, msg, st ? { ...more, step: { ...st, scalars: { ...st.scalars, ...Object.fromEntries(Object.entries(st.scalars).map(([k, v]) => [scalarKey(g, k), v])) } } } : more);
    };
    enter(g.ids);
    const inputsFor = (pid: string): CoupledInput[] => plan.edges.filter((e) => e.to === pid).map((e) => {
      const up = sols.get(e.from);
      if (!up) throw new Error(`coupling '${e.id}': '${e.from}' has not been solved before '${pid}'`);
      const t0 = performance.now();
      const inp = couplingImpl(e.type, impls)!.map!({ up: viewOf(up.sol, e.from, up.group), upId: e.from, down: base(pid), node: e });
      coupleMs[pid] = (coupleMs[pid] ?? 0) + performance.now() - t0;
      const n = (inp.data as { notes?: unknown }).notes;
      if (Array.isArray(n)) notes.push(...n.map(String));
      return inp;
    });
    const ctxOf = (pid: string): RunContext => {
      const inputs = inputsFor(pid);
      const pr: RunContext['progress'] = (stage, frac, msg, more) => tell(stage, frac, `${pid}${msg ? `: ${msg}` : ''}`, more);
      return { ...base(pid), progress: pr, ...(inputs.length ? { inputs } : {}) };
    };
    if (g.coupling) {
      const ctx: Record<string, RunContext> = {};
      for (const pid of g.ids) ctx[pid] = ctxOf(pid);
      const sol = (await couplingImpl(g.coupling.type, impls)!.run!({ ctx, node: g.coupling, ...(g.fluid ? { fluid: g.fluid } : {}), progress: (stage, frac, msg, more) => tell(stage, frac, `${g.coupling!.id}${msg ? `: ${msg}` : ''}`, more) })) as SolutionExt;
      for (const pid of g.ids) sols.set(pid, { sol, group: g });
    } else {
      const pid = g.ids[0]!;
      const sol = (await withStudySolver(study, physType(spec, pid), () => modOf(pid).run(ctxOf(pid)))) as SolutionExt;
      sols.set(pid, { sol, group: g });
    }
  }
  checkAbort(signal);
  requireOneTemperature(spec, prep.mesh, [...sols].map(([id, s]) => ({ id, sol: viewOf(s.sol, id, s.group) })));
  const merged = mergeSolutions(plan, sols, prep, startedAt, coupleMs);
  if (notes.length) merged.notes = [...new Set([...(merged.notes ?? []), ...notes])];
  return merged;
}

/** `<physics id>.<name>` of a single value in a merged solution. */
const scalarKey = (g: StudyGroup, k: string): string => (k.includes('.') && g.ids.includes(k.split('.')[0]!) ? k : `${g.coupling ? g.coupling.from : g.ids[0]!}.${k}`);

function mergeSolutions(plan: StudyPlan, sols: Map<string, { sol: SolutionExt; group: StudyGroup }>, prep: RunContext, startedAt: string, coupleMs: Record<string, number>): SolutionExt {
  const distinct: Array<{ sol: SolutionExt; group: StudyGroup; ids: string[] }> = [];
  for (const g of plan.groups) distinct.push({ sol: sols.get(g.ids[0]!)!.sol, group: g, ids: g.ids });
  // fields, tagged by physics
  const fields: FieldData[] = [];
  // a solve without steps gives fields without a step index (electrostatics numbers its terminals, also a single one):
  // they hold for every step of the other physics, while an index 0 would tie them to the first mode, frequency or time
  const still = ({ step: _, ...f }: FieldData): FieldData => f;
  for (const d of distinct) for (const f of d.sol.steps ? d.sol.fields : d.sol.fields.map(still)) fields.push({ ...f, physics: f.physics ?? (d.group.coupling ? d.group.coupling.from : d.ids[0]!) });
  // steps: at most one distinct step set
  const stepped = distinct.filter((d) => d.sol.steps);
  let steps: Solution['steps'] | undefined;
  for (const d of stepped) {
    const s = d.sol.steps!;
    if (!steps) { steps = s; continue; }
    const same = s.kind === steps.kind && s.unit === steps.unit && s.values.length === steps.values.length && s.values.every((v, i) => v === steps!.values[i]);
    if (!same) throw new Error(`physics ${stepped.map((x) => x.ids.join('+')).join(' and ')} have different steps (${steps.kind}, ${s.kind}); a merged multiphysics solution holds one step set (an electrostatics physics in a coupled study: use one terminal plus ground)`);
  }
  // scalars: <pid>.<name>, plus the bare name when unique across physics
  const scalars: Solution['scalars'] = {};
  const bare = new Map<string, Array<{ value: number; unit: string }>>();
  for (const d of distinct) {
    for (const [k, v] of Object.entries(d.sol.scalars)) {
      const key = scalarKey(d.group, k);
      scalars[key] = v;
      const name = key.slice(key.indexOf('.') + 1);
      bare.set(name, [...(bare.get(name) ?? []), v]);
    }
  }
  for (const [name, vs] of bare) if (vs.length === 1 && !Object.hasOwn(scalars, name)) scalars[name] = vs[0]!;
  // timing: the shared prepare stages once, module stages summed and per physics
  const prepTiming = (prep as RunContext & { timing?: Record<string, number> }).timing ?? {};
  const timing: Record<string, number> = { ...prepTiming };
  for (const d of distinct) {
    const tag = d.ids.join('+');
    for (const [k, v] of Object.entries(d.sol.timing)) {
      if (Object.hasOwn(prepTiming, k)) continue;
      timing[`${tag}.${k}`] = v;
      timing[k] = (timing[k] ?? 0) + v;
    }
  }
  for (const [pid, v] of Object.entries(coupleMs)) { timing[`${pid}.couple`] = v; timing.couple = (timing.couple ?? 0) + v; }
  // stats
  const byPhysics: NonNullable<Solution['stats']['byPhysics']> = {};
  let dof = 0, nnz = 0, it = 0, hasNnz = false, hasIt = false;
  for (const d of distinct) {
    const s = d.sol.stats;
    byPhysics[d.ids.join('+')] = { dof: s.dof, solver: s.solver, ...(s.nnz !== undefined ? { nnz: s.nnz } : {}), ...(s.iterations !== undefined ? { iterations: s.iterations } : {}), ...(s.residual !== undefined ? { residual: s.residual } : {}) };
    dof += s.dof;
    if (s.nnz !== undefined) { nnz += s.nnz; hasNnz = true; }
    if (s.iterations !== undefined) { it += s.iterations; hasIt = true; }
  }
  const stats: Solution['stats'] = { dof, solver: distinct.map((d) => `${d.ids.join('+')}: ${d.sol.stats.solver}`).join('; '), ...(hasNnz ? { nnz } : {}), ...(hasIt ? { iterations: it } : {}), byPhysics };
  const first = distinct[0]!.sol;
  const out: SolutionExt = {
    meshHash: first.meshHash, fields, ...(steps ? { steps } : {}), scalars, stats, timing,
    run: { ...first.run, startedAt },
  };
  const solverRec = mergeSolverRecords(distinct.map((d) => [d.ids.join('+'), d.sol.run?.solver] as const));
  if (solverRec) out.run.solver = solverRec; else delete out.run.solver;
  for (const d of distinct) if (d.sol.meshHash !== out.meshHash) throw new Error(`physics ${d.ids.join('+')} solved on a different mesh (${d.sol.meshHash.slice(0, 12)})`);
  const notes = [...new Set(distinct.flatMap((d) => d.sol.notes ?? []))];
  if (notes.length) out.notes = notes;
  markOpen(out, [...new Set(distinct.flatMap((d) => (d.sol.warnings ?? []).map((w) => w.text)))]);
  const norm = distinct.filter((d) => d.sol.normalization).map((d) => `${d.ids.join('+')}: ${d.sol.normalization}`);
  if (norm.length) out.normalization = norm.join('; ');
  // band diagram and wavevectors of a coupled cell (piezo-bands.ts)
  const waves = distinct.map((d) => (d.sol as { wave2d?: { bands?: unknown } }).wave2d).filter((w) => w?.bands);
  if (waves.length === 1) Object.assign(out, { wave2d: waves[0] });
  attachMesh(out, prep.mesh);
  return out;
}
