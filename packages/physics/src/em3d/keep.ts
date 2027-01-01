// SPDX-License-Identifier: GPL-3.0-or-later
// What the points of a parametric sweep hand on when they differ in nothing but the frequency: the mesh and the solver of
// the driven 3D waves with its patterns, elimination order, last factor and last fields. The caller makes one SweepStore
// for the sweep and gives it to prepareRun of every point; a run without one keeps nothing. Every point is solved to the
// tolerance of its own matrix, so that the store changes the time and not the answer.
import { besideFrequency } from '@amp/spec/frequency-only';
import type { Mesh } from '@amp/spec/types';
import type { DrivenSolver } from './solver.ts';

export class SweepStore {
  private key: string | null = null;
  private mesh: { at: string; mesh: Mesh; notes: string[] } | null = null;
  private solver: DrivenSolver | null = null;
  /** points that took the solver of the point before */
  reused = 0;
  /** `top`: the highest frequency of the sweep, Hz, if the caller knows it. The first point then makes the solver that serves all; without
   *  it a rising frequency asks for a larger one now and then, and two are in memory until garbage is collected. */
  readonly top: number;
  constructor(top = 0) { this.top = top; }
  /** The model of the next point: what belongs to another one is let go. */
  enter(data: unknown, study: string): void {
    const key = besideFrequency(data, study);
    if (key === null || key !== this.key) { this.clear(); this.key = key; }
  }
  /** The mesh of the first point; `at` tells apart what the model does not state (the scale of its sizes). */
  meshOf(at: string, notes: string[], make: (notes: string[]) => Mesh): Mesh {
    if (this.key === null) return make(notes);
    if (this.mesh?.at !== at) { this.dropSolver(); const own: string[] = []; this.mesh = { at, mesh: make(own), notes: own }; }
    notes.push(...this.mesh.notes); return this.mesh.mesh;
  }
  /** The solver of the point before, if it fits this one, else a new one. */
  solverOf(mesh: Mesh, wave: Float64Array, make: () => DrivenSolver): DrivenSolver {
    if (this.key === null || this.mesh?.mesh !== mesh) return make();
    if (this.solver?.covers(wave)) { this.reused++; return this.solver; }
    const before = this.solver?.held ?? 0; this.dropSolver(); this.solver = make(); this.solver.before = before; return this.solver;
  }
  /** Is this solver kept for the next point? Then its memory is not given back after the last solve. */
  holds(s: DrivenSolver): boolean { return this.solver === s; }
  private dropSolver(): void { this.solver?.release(); this.solver = null; }
  clear(): void { this.dropSolver(); this.mesh = null; this.key = null; }
}
