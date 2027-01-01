// SPDX-License-Identifier: GPL-3.0-or-later
// C4 physics module interface (CONTRACTS-v0). Spec = amp-spec/0 data validated by @amp/spec.

import type { Spec, StudyNode } from '../schema.ts';
import type { Mesh } from './mesh.ts';
import type { ConvergencePart, Solution } from './solution.ts';
import type { SpaceDim } from '../registry.ts';

/** What a progress message says beyond its text. */
export interface ProgressMore {
  /** `frac` counts this many steps of about the same cost: a time left may be estimated from them */
  of?: number;
  /** new points of the convergence curves (stage 'convergence') */
  curves?: ConvergencePart[];
  /** a finished step of the study with its single values (stage 'step', no text) */
  step?: StepResult;
  /** memory that this run takes at its peak, bytes (stage 'memory', no text): how many such runs fit at once */
  bytes?: number;
}

/** Values of one finished step of a study, sent while the others are solved. */
export interface StepResult extends Pick<NonNullable<Solution['steps']>, 'kind' | 'unit' | 'name'> {
  /** all steps of the study, also those to come */
  values: number[];
  k: number;
  /** named `<name>_<k>`, as in the solution */
  scalars: Solution['scalars'];
}

/** What a run may take, bytes: the limit of the visitor, and the part of it that is used without the run. */
export interface RunMemory { limit: number; used: number; /** the visitor wants the run though it is estimated to need more */ anyway?: boolean }

export interface RunContext {
  spec: Spec;
  physicsId: string;
  mesh: Mesh;
  /** Resolved material properties per material id (SI values); the resolver lives with the materials package. */
  materials: Record<string, Record<string, number>>;
  /** Why a library property has no value, by material and property: sentences for the message of the solver that needs it. */
  missing?: Record<string, Record<string, string>>;
  study: StudyNode;
  progress(stage: string, frac: number, msg?: string, more?: ProgressMore): void;
  signal: AbortSignal;
  /** absent: no limit but those of the solvers */
  memory?: RunMemory;
  /** Coupled inputs from upstream physics, filled by the study driver for downstream physics (C11). */
  inputs?: CoupledInput[];
}

/** One upstream result mapped for a downstream physics by a coupling (C11); kind = coupling type. */
export interface CoupledInput { coupling: string; from: string; kind: string; data: Record<string, unknown> }

export interface PhysicsModule {
  type: string;
  dims: SpaceDim[];
  /** `study`: the study about to be solved, for reasons that depend on it; absent = any study of the model */
  readiness(spec: Spec, physicsId: string, study?: StudyNode): { ready: boolean; reasons: string[] };
  run(ctx: RunContext): Promise<Solution>;
}
