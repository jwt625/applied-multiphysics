# DevLog-092: convergence plots

Started 2026-12-27 20:35. Branch `convergence`, on top of the time left of a run (DevLog/lanes/2026-12-27-time-remaining.md).

## 1. Goal
The owner asked for the convergence of a solve as a plot: the error against the iteration while it runs, on a log scale, one curve per solver, kept afterwards; for time studies the reciprocal of the time step against the step number. Failed and stopped solves keep their curves, since those are the ones that need them.

## 2. Inventory of the iterations
| loop | file | quantity plotted or available | norm | tolerance | used by (library models) |
|---|---|---|---|---|---|
| heat with surface radiation, Newton | heat/index.ts `solveStep` | change of T over largest T; residual over load | largest node; 2-norm | 1e-12 for either | nafems-t2 |
| heat with k(T) or flow, Newton with step halving | heat/general.ts `KernelSolver.step` | change of T over largest T; residual over the first one | largest node; 2-norm | 1e-10 for the change; the residual only guides the step length | silicon-hot-strip; flow alone is linear and has one step |
| inner GMRES of that Newton | heat/general.ts | residual over right side | 2-norm | 1e-10 | as above |
| conjugate gradients with multigrid | common/scalar.ts `SpdSolver.pcg` | residual over right side | 2-norm | study rtol (default 1e-10), 1e-11 where the module asks for it; accepted up to 10 times | nafems-le10, copper-via-array-surface-stress, germanium-heater-length, microactuator-legs-in-gas; other models choose it by size: heat, electrostatics, currents, elastic, magnetostatics |
| semiconductor: coupled Newton per voltage step | semi/solver.ts `newton` | largest update in thermal voltages | largest node | 1e-8; also stops when the next step must fall below it | silicon-diode, devsim-diode-1d, silicon-rib-junction-capacitance; pn-junction only the potential without bias |
| semiconductor: potential without bias, potential without current | semi/solver.ts `poisson` | largest update in thermal voltages | largest node | 1e-12 | the same |
| semiconductor: start values, potential and carriers in turn | semi/solver.ts `gummel` | largest update | largest node | 1e-3, or slow progress | the same |
| semiconductor: GMRES | semi/solver.ts `solveLinear` | residual over right side, rows scaled | 2-norm | 1e-4, later 1e-10; 1e-11 and 1e-8 for the currents at the contacts | the same |
| driven 3D waves: GMRES with two levels | em3d/solver.ts `iterate` | residual over right side | 2-norm | 1e-6 | coax-to-wr10-launcher, microstrip-pair-to-wr10; the half-wave dipole is solved directly |
| 3D cavity modes: conjugate gradients inside the eigenvalue search | em3d/index.ts (la/ams-real.mjs) | residual over right side | 2-norm | study rtol | solver ams |
| eigenvalue searches | core la/arnoldi.mjs, wave2d/arnoldi-complex.ts, coupled/eigen-ns.ts | residual of each wanted value | 2-norm | 1e-9 to 1e-11 | all modes and bands |
| voltage ramp | semi/solver.ts `rampTo` | size of the voltage step | V | chosen while it runs, 1e-3 to 1 V | silicon-diode |
| time steps | heat/index.ts, heat/steps.ts | size of the step | s | fixed before the first step, equal or growing | nafems-t3, graphene-heater-ring, package-moisture-warpage and the other time studies |
| refinement after a direct solve | core la/ldlt.mjs | residual | relative | 1e-13, at most 3 steps | no curve: a correction of round-off |
| two-way couplings | coupled/*.ts | none | | | solved as one linear system, nothing iterates |
| mesh levels | apps/web post/accuracy.ts | headline value per level | | order within 25 % of the expected | Play views |

The library was run through on 2026-12-27 (each study up to about 6 s, sweeps by their inner study): the models named here are those with a curve in that time.

Direct linear solves have no iteration. They get no curve, and the tab says so.

## 3. Data
```ts
interface ConvergenceCurve {
  kind: 'nonlinear' | 'linear' | 'time';
  name: string; physics?: string;       // plain words; physics id, shown by its name
  quantity: string; unit: string;       // what y is
  x: number[]; y: number[];             // x: iterations counted through all solves of the run, or the number of the time step
  solves: { from: number; tol?: number; ok: boolean | null; at?: string }[];  // one per solve: first index, tolerance, outcome (null: still running or stopped), where ("t = 3 s")
  dropped?: number;                     // solves left out to bound the size
}
```
- At most 6000 points per curve; beyond that it is thinned to about 3000 or more: every second solve is left out (a single long one keeps every second point). x keeps the true count.
- Recorder: `packages/physics/src/common/convergence.ts`, set up by `runStudy` around the run (one run at a time per worker, as the linear solver setting of a study). Without it the loops record nothing. It reads numbers the loops already have; it computes only quotients of them.
- One progress path: `progress(stage, frac, msg, { of, curves })`. New points go out at most every 200 ms and at the end, also when the solve fails. A part says from which index it replaces the tail.
- The whole record is `Solution.convergence`. The page keeps the streamed one when there is no solution.

## 4. Page
Tab "Convergence" beside Progress, only when the shown run has a curve. Up to three plots side by side (below each other on a phone): nonlinear, linear, time step. Log y, whole numbers on x, tolerance dashed in the colour of its curve, a cross in the colour of errors where a solve did not reach it. CSV of all points; the line plots of results have no export (DevLog-023 s.5.1), so the button follows the pages of the materials. The bar names the study when the model has several. In a sweep: the point that is shown, or the newest running one while the sweep runs.

## 5. Phases
| phase | content | what a visitor gets | state |
|---|---|---|---|
| 1 | nonlinear, iterative linear, time steps; live and kept | why a solve is slow or fails, and at which step | this branch |
| 2 | voltage ramp, start values of the semiconductor, eigenvalue searches (residual per wanted value and restart) | the same for diodes and modes | after a go |
| 3 | map or curve over a sweep: iterations or final residual over one or two parameters | where in the parameter range the solver struggles | after a go |
| 4 | mesh convergence of any evaluated quantity against cell size or unknowns, with the observed order and the extrapolated value, on the rule of accuracy.ts | how far the number still is from the exact one | after a go |

## 6. Questions, with a recommendation
1. Count iterations through the whole run, or restart at 0 for every solve? Recommended and built: through the run, so that time steps and voltage steps follow each other; each solve is a separate piece of line.
2. Show the inner linear solves of a nonlinear solve? Recommended and built: yes, in the plot of the linear solves.
3. Next phase: recommended 4 (mesh convergence), since it says something about the result and not only about the solver.
4. Keep the curves of all points of a sweep? Recommended and built: yes, they are small.

## 7. Progress
- 2026-12-27 20:35 plan; phase 1 built on top of the time left of a run.
- 2026-12-27 21:04 phase 1 checked. In the browser at 1440 and 390 px: nafems-t2, silicon-diode (sweep, and at 40 V, where no solution is found: curves kept, cross at the failed solve), coax-to-wr10-launcher (also cancelled: curve kept), nafems-t3, microactuator-legs-in-gas; no page errors.
- Tests: web 434, core 103, spec 74, physics 560, none failed.
- Cost, before and after, on a busy machine: nafems-le10 153.4 and 151.4 ms (median of 200 each), microactuator-legs-in-gas 888.7 and 892.9 ms (20), silicon-diode 439.9 and 442.4 ms (40). The fields are the same bit for bit. The record itself takes 0.07 microseconds per iteration.
- Not covered: a study solved from inside a results plot ("Solve this study") runs outside the workbench run and shows no curve.
- 2026-12-27 21:07 merged with 0.2.10. Web tests 440, none failed; daily regression 11 the same, 0 moved; the browser cases above repeated on the merged build. The merge brought no change of the engine, so its tests were not run again.
