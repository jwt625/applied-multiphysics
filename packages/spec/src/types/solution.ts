// SPDX-License-Identifier: GPL-3.0-or-later
// C5 solution and run record types (CONTRACTS-v0).

export type FieldSpace = 'H1P1' | 'H1P2' | 'NED1' | 'NED2' | 'DG0';

export interface FieldData {
  name: string; unit: string; space: FieldSpace; components: 1 | 2 | 3; data: Float64Array; step?: number;
  /** physics id of the field; set by the study driver on merged multiphysics solutions (C11) */
  physics?: string;
  /** derived H1 fields whose `data` is a nodal average of element values (stresses): the element values at the cell
   * nodes before averaging, index (cell * k + a) * components + j (k nodes per cell, VTK order), NaN for cells
   * outside the physics. Read by @amp/post for per-domain recovery and element-value integrals (DevLog-059). */
  elementNodal?: Float64Array;
  /** derived fields with `elementNodal`: constitutive group per cell (cells with equal values have the same material
   * constants, so the field is continuous between them; -1 outside the physics). @amp/post recovers per group at
   * interface nodes, and per geometric domain (cells.domain) when absent (DevLog-066). */
  cellGroup?: Int32Array;
}

export interface Platform { runtime: 'node' | 'browser'; ua?: string; cores?: number; gpu?: string; crossOriginIsolated?: boolean }

export interface RunRecord {
  /** '@amp/physics@<version>+<git short sha or "dirty">' */
  engine: string;
  specHash: string;
  meshHash: string;
  /** ISO 8601 with offset. */
  startedAt: string;
  platform: Platform;
  fidelity: 'rigorous' | 'realtime';
  /** Head hash of the spec's operation log when the run started (optional, additive to C5; audit S2). */
  oplogHead?: string;
  /** Linear solver of the run, machine-readable (additive to C5). Merged multiphysics: byPhysics per physics id. */
  solver?: SolverRecord & { byPhysics?: Record<string, SolverRecord> };
}

/** kind: 'direct' (sparse Cholesky / LDL^T), 'amg-pcg', 'ams-pcg', 'gmres' (driven 3D waves); rtol, iterations (max over the run's linear solves), residual (max achieved relative residual) are null for direct solves. */
export interface SolverRecord { kind: 'direct' | 'amg-pcg' | 'ams-pcg' | 'gmres'; rtol: number | null; iterations: number | null; residual: number | null }

/** Error against iteration of the solves of a run, or the time steps of a time study (DevLog-092). */
export interface ConvergenceCurve {
  kind: 'nonlinear' | 'linear' | 'direct' | 'modes' | 'ramp' | 'time';
  /** plain name of the solver or equation; physics: id, when known */
  name: string; physics?: string;
  /** what y is, with its unit ('1': relative) */
  quantity: string; unit: string;
  /** x is a quantity of the study, such as the frequency of each direct solve, not a count: its name, unit and ends */
  along?: { name: string; unit: string; from: number; to: number };
  /** iterations counted through all solves of the run, vectors tried by its mode searches, or number of the voltage or time step */
  x: number[]; y: number[];
  /** one per solve: index of its first point, tolerance, tolerance reached (null: did not end), where in the study */
  solves: Array<{ from: number; tol?: number; ok: boolean | null; at?: string }>;
  /** solves left out to bound the size; x keeps the true count */
  dropped?: number;
}
/** What is new on curve `index` while a run goes on: replaces its points from `from` and its solves from `solvesFrom` on. */
export interface ConvergencePart { index: number; head: Omit<ConvergenceCurve, 'x' | 'y' | 'solves'>; from: number; x: number[]; y: number[]; solvesFrom: number; solves: ConvergenceCurve['solves'] }

export interface Solution {
  meshHash: string;
  fields: FieldData[];
  steps?: { kind: 'time' | 'eigen' | 'freq' | 'param'; values: Float64Array; unit: string; /** imaginary part of complex eigenvalues, same unit */ imag?: Float64Array; /** plain name of what is stepped, kind 'param', e.g. 'direction' */ name?: string };
  /** numbers of full periods around the axis that a list of modes covers, e.g. [0]: the list is not complete beyond them */
  angularOrders?: number[];
  /** eigen steps of a solid: plain name of the motion per mode, e.g. 'twisting'; '' = no simple name (absent: none) */
  modeNames?: string[];
  /** Doubts about the result, by code; each text is also among the notes. 'modes-open': the list of modes is not proved complete */
  warnings?: Array<{ code: 'modes-open'; text: string }>;
  /** Derived values, e.g. 'K_t', 'f_TM010'. */
  scalars: Record<string, { value: number; unit: string }>;
  stats: {
    dof: number; nnz?: number; iterations?: number; residual?: number; solver: string;
    /** largest direct factor of the run with the work space of its solve, bytes (from the symbolic analysis); absent without one */
    factorBytes?: number;
    /** reduced sweep: how many of the frequencies were solved in full */
    solvedFrequencies?: number;
    /** per-physics stats of a merged multiphysics solution (C11) */
    byPhysics?: Record<string, { dof: number; nnz?: number; iterations?: number; residual?: number; solver: string }>;
  };
  /** iterations of the run; absent when nothing iterated */
  convergence?: ConvergenceCurve[];
  /** ms per stage: geometry, mesh, assemble, factor, solve, post. */
  timing: Record<string, number>;
  run: RunRecord;
}
