// SPDX-License-Identifier: GPL-3.0-or-later
// What the points of a parametric sweep hand on when they differ in nothing but the frequency: the mesh and the solvers of
// the driven 3D waves with their patterns, elimination order, last factor and last fields. The caller makes one SweepStore
// for the sweep and gives it to prepareRun of every point; a run without one keeps nothing. A solver serves only the
// equations it was made for (solverKey): another physics of the same study has its own. Every point is solved to the
// tolerance of its own matrix, so that the store changes the time and not the answer.
import { besideFrequency } from '@amp/spec/frequency-only';
import type { Mesh, PhysicsNode, RunMemory } from '@amp/spec/types';
import type { DrivenSolver } from './solver.ts';

/** What a solver is made from, besides the mesh: everything that decides its unknowns, its pattern and its preconditioner. */
export interface SolverInputs { physics: PhysicsNode; order: 1 | 2; solver: string; mask: Uint8Array; conductors: readonly number[]; layer: Uint8Array }
/** Runs of equal values as text: exact, and short for what is the same over whole bodies. */
function runs(a: ArrayLike<number>): string {
  const out: string[] = [];
  for (let i = 0, k = 0; i < a.length; i = k) { while (k < a.length && a[k] === a[i]) k++; out.push(`${a[i]}*${k - i}`); }
  return out.join(',');
}
/** Equal texts on one mesh mean the same equations but for the frequency and the values of the materials, which the matrix of every point
 *  is assembled with anew. The node of the physics is in it whole, with its id: a doubt costs a second solver and never a wrong answer. */
export const solverKey = (o: SolverInputs): string =>
  JSON.stringify([o.physics, o.order, o.solver, runs(o.mask), [...o.conductors].sort((a, b) => a - b).join(), runs(o.layer)]);

export class SweepStore {
  private key: string | null = null;
  private mesh: { at: string; mesh: Mesh; notes: string[] } | null = null;
  /** solvers by solverKey, the one used last at the end */
  private solvers = new Map<string, DrivenSolver>();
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
    if (this.mesh?.at !== at) { this.dropSolvers(); const own: string[] = []; this.mesh = { at, mesh: make(own), notes: own }; }
    notes.push(...this.mesh.notes); return this.mesh.mesh;
  }
  /** The solver made for the same equations at a point before, if it fits this one, else a new one. Solvers of other physics stay
   *  beside it as long as the limit of the page allows, and count in its `footprint`. */
  solverOf(mesh: Mesh, o: SolverInputs, wave: Float64Array, make: () => DrivenSolver, memory?: RunMemory): DrivenSolver {
    if (this.key === null || this.mesh?.mesh !== mesh) return make();
    const key = solverKey(o), had = this.solvers.get(key); let s = had;
    this.solvers.delete(key);
    if (s?.covers(wave)) this.reused++;
    else { const before = had?.held ?? 0; had?.release(); s = make(); s.before = before; }
    this.solvers.set(key, s);
    const count = (): void => { s.beside = [...this.solvers.values()].reduce((n, x) => (x === s ? n : n + x.standing), 0); };
    count();
    for (const [k, x] of [...this.solvers]) {
      if (!memory || s.footprint() + memory.used <= memory.limit) break;
      if (x !== s) { x.release(); this.solvers.delete(k); count(); }
    }
    return s;
  }
  /** Is this solver kept for the next point? Then its memory is not given back after the last solve. */
  holds(s: DrivenSolver): boolean { return [...this.solvers.values()].includes(s); }
  /** the solver used last, and how many are kept */
  get last(): DrivenSolver | undefined { return [...this.solvers.values()].at(-1); }
  get size(): number { return this.solvers.size; }
  private dropSolvers(): void { for (const s of this.solvers.values()) s.release(); this.solvers.clear(); }
  clear(): void { this.dropSolvers(); this.mesh = null; this.key = null; }
}
