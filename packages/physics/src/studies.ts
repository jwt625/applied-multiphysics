// SPDX-License-Identifier: GPL-3.0-or-later
// Which study types each physics and each two-way coupling solves, and the one check of it. planStudy (readiness and
// run of a study) and the wrapper of every module (index.ts: single readiness, direct run) both ask studyUse. A physics
// that does not solve the study type is refused with a sentence; it never answers with the result of another study.

import type { CouplingNode, Spec, StudyNode } from '@amp/spec/types';

/** Physics type: name in a sentence and the study types its solver handles. A new solver path is added here. */
export const PHYSICS_STUDIES: Record<string, { name: string; solves: readonly string[] }> = {
  heat: { name: 'heat', solves: ['stationary', 'time', 'frequency'] },
  moisture: { name: 'moisture', solves: ['stationary', 'time'] },
  elastic: { name: 'elasticity', solves: ['stationary', 'eigen', 'bands', 'frequency'] },
  hyperelastic: { name: 'rubber', solves: ['stationary'] },
  electrostatics: { name: 'electrostatics', solves: ['stationary'] },
  currents: { name: 'electric currents', solves: ['stationary'] },
  magnetostatics: { name: 'magnetic fields', solves: ['stationary', 'frequency'] },
  circuit: { name: 'a circuit', solves: ['frequency'] },
  equation: { name: 'a free equation', solves: ['eigen'] },
  semiconductor: { name: 'a semiconductor', solves: ['stationary'] },
  'em-modes': { name: 'waveguide modes', solves: ['mode'] },
  emw: { name: '3D electromagnetic waves', solves: ['frequency', 'eigen', 'bands'] },
  'emw-axisym': { name: 'axisymmetric electromagnetic waves', solves: ['eigen'] },
  'emw-2d': { name: '2D electromagnetic waves', solves: ['frequency', 'eigen', 'bands'] },
  acoustics: { name: 'acoustics', solves: ['frequency', 'eigen'] },
};
/** Two-way couplings solve their two physics as one system, with study types of their own. */
export const COUPLING_STUDIES: Record<string, readonly string[]> = {
  piezoelectric: ['stationary', 'eigen', 'bands', 'frequency'],
  'acoustic-structure': ['eigen', 'frequency'],
  optomechanical: ['eigen'],
};
/** Studies in which a steady physics may take part next to the one that solves them (heater under a mode, stress at a stored temperature). */
const CARRIES_STEADY: readonly string[] = ['time', 'mode'];

const typeOf = (spec: Spec, id: string): string | undefined => (spec.physics ?? []).find((p) => p.id === id)?.type;
const studiesOf = (spec: Spec): StudyNode[] => (spec.studies ?? []) as StudyNode[];
const list = (a: readonly string[], last: string): string => (a.length > 1 ? `${a.slice(0, -1).join(', ')} ${last} ${a.at(-1)}` : a[0] ?? '');
const article = (type: string): string => (/^[aeiou]/.test(type) ? 'an' : 'a');

/** The study that is solved: a parametric study stands for the study it sweeps (one point = that study at the parameter values of the model). */
export function solvedStudy(spec: Spec, study: StudyNode): StudyNode {
  if (study.type !== 'parametric') return study;
  const id = (study.settings as { study?: string } | undefined)?.study;
  return studiesOf(spec).find((s) => s.id === id) ?? study;
}

/** Why a heat physics cannot start its time study from the study that `startFrom` names; undefined when it can, or when nothing is named. */
export function startReason(spec: Spec, study: StudyNode, physicsId: string): string | undefined {
  const id = (study.settings as { startFrom?: string } | undefined)?.startFrom;
  if (study.type !== 'time' || id === undefined) return undefined;
  const from = studiesOf(spec).find((s) => s.id === id), at = `study '${study.id}' starts from '${id}'`;
  if (!from) return `${at}, but there is no such study`;
  if (from.type !== 'stationary') return `${at}, which is ${article(from.type)} ${from.type} study; only a stationary study can be the start`;
  return (from as { physics?: string[] }).physics?.includes(physicsId) ? undefined : `${at}, but '${id}' does not solve '${physicsId}'. Add '${physicsId}' to its physics`;
}

/** Physics ids joined to `physicsId` by the couplings between physics of the study. */
function connected(spec: Spec, study: StudyNode, physicsId: string): string[] {
  const inStudy = (study as { physics?: string[] }).physics ?? [];
  const edges = ((spec as { couplings?: CouplingNode[] }).couplings ?? []).filter((c) => inStudy.includes(c.from) && inStudy.includes(c.to));
  const seen = [physicsId];
  for (const id of seen) for (const c of edges) for (const [a, b] of [[c.from, c.to], [c.to, c.from]] as const) if (a === id && !seen.includes(b)) seen.push(b);
  return seen;
}

/** The two-way coupling that solves this physics in the study, if there is one. */
const twoWay = (spec: Spec, study: StudyNode, physicsId: string): CouplingNode | undefined => {
  const inStudy = (study as { physics?: string[] }).physics ?? [];
  return ((spec as { couplings?: CouplingNode[] }).couplings ?? []).find((c) => Object.hasOwn(COUPLING_STUDIES, c.type) && (c.from === physicsId || c.to === physicsId) && inStudy.includes(c.from) && inStudy.includes(c.to));
};

export interface StudyUse {
  /** solves: the study itself; steady: one steady state inside it; modes: modes at the steady state of this study */
  as?: 'solves' | 'steady' | 'modes';
  /** why the physics cannot take part */
  reason?: string;
}

/** How a physics takes part in a study, or the reason why it cannot. Unknown physics types get no answer (reported elsewhere). */
export function studyUse(spec: Spec, asked: StudyNode, physicsId: string): StudyUse {
  const study = solvedStudy(spec, asked), type = typeOf(spec, physicsId), own = type ? PHYSICS_STUDIES[type] : undefined;
  const where = `${article(study.type)} ${study.type} study ('${study.id}'${study !== asked ? `, swept by '${asked.id}'` : ''})`;
  if (study.type === 'parametric') return { reason: `study '${asked.id}': the study it sweeps is missing or is itself a parametric study` };
  if (!own) return {};
  const pair = twoWay(spec, study, physicsId);
  if (pair) {
    const solves = COUPLING_STUDIES[pair.type]!;
    return solves.includes(study.type) ? { as: 'solves' } : { reason: `'${pair.from}' and '${pair.to}' cannot be solved in ${where}: the ${pair.type} coupling is solved in ${list(solves, 'and')} studies` };
  }
  if (own.solves.includes(study.type)) return { as: 'solves' };
  const steady = own.solves.includes('stationary') && CARRIES_STEADY.includes(study.type);
  const others = CARRIES_STEADY.includes(study.type) || study.type === 'stationary' ? connected(spec, study, physicsId).slice(1) : [];
  const led = others.some((id) => PHYSICS_STUDIES[typeOf(spec, id) ?? '']?.solves.includes(study.type));
  if (steady && led) return { as: 'steady' };
  // modes at the steady temperature or voltage: wavelength and number of modes come from the mode study of the model
  const modes = type === 'em-modes' && study.type === 'stationary';
  if (modes && led && studiesOf(spec).some((s) => s.type === 'mode' && s.physics?.includes(physicsId))) return { as: 'modes' };
  const leaders = Object.values(PHYSICS_STUDIES).filter((p) => p.solves.includes(study.type)).map((p) => p.name);
  const also = steady ? `, and as a steady state inside ${article(study.type)} ${study.type} study when a coupling connects it to ${list(leaders, 'or')}`
    : modes ? ', and at the state of a stationary study when a coupling connects it to a physics solved there and the model has a mode study for it' : '';
  return { reason: `'${physicsId}' cannot be solved in ${where}: ${own.name} ${/s$/.test(own.name) && own.name !== 'electrostatics' && own.name !== 'acoustics' ? 'are' : 'is'} solved in ${list(own.solves, 'and')} studies${also}` };
}

/** Reasons of one physics over all studies that list it: none when at least one of them can be solved (readiness of a module alone). */
export function physicsStudyReasons(spec: Spec, physicsId: string): string[] {
  const st = studiesOf(spec).filter((s) => !(s as { physics?: string[] }).physics || (s as { physics?: string[] }).physics!.includes(physicsId));
  const own = PHYSICS_STUDIES[typeOf(spec, physicsId) ?? ''];
  if (!st.length) return own ? [`no study of the model solves '${physicsId}' (${list(own.solves, 'or')})`] : [];
  const reasons = st.map((s) => studyUse(spec, s, physicsId).reason);
  return reasons.every((r) => r !== undefined) ? [...new Set(reasons as string[])] : [];
}
