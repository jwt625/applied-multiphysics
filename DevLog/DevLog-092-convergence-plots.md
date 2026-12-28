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
| 1 | nonlinear, iterative linear, time steps; live and kept | why a solve is slow or fails, and at which step | done |
| 2 | voltage ramp, start values of the semiconductor; eigenvalue searches (residual per wanted value) | the same for diodes and modes | done (sections 10 and 11) |
| 3 | map or curve over a sweep: iterations or final residual over one or two parameters | where in the parameter range the solver struggles | after a go |
| 4 | mesh convergence of any evaluated quantity against cell size or unknowns, with the observed order and the extrapolated value, on the rule of accuracy.ts | how far the number still is from the exact one | after a go |

## 6. Questions, with a recommendation
1. Count iterations through the whole run, or restart at 0 for every solve? Recommended and built: through the run, so that time steps and voltage steps follow each other; each solve is a separate piece of line.
2. Show the inner linear solves of a nonlinear solve? Recommended and built: yes, in the plot of the linear solves.
3. Next phase: decided 2026-12-27: 4 (mesh convergence), then 2, then 3.
4. Keep the curves of all points of a sweep? Recommended and built: yes, they are small.

## 7. Progress
- 2026-12-27 20:35 plan; phase 1 built on top of the time left of a run.
- 2026-12-27 21:04 phase 1 checked. In the browser at 1440 and 390 px: nafems-t2, silicon-diode (sweep, and at 40 V, where no solution is found: curves kept, cross at the failed solve), coax-to-wr10-launcher (also cancelled: curve kept), nafems-t3, microactuator-legs-in-gas; no page errors.
- Tests: web 434, core 103, spec 74, physics 560, none failed.
- Cost, before and after, on a busy machine: nafems-le10 153.4 and 151.4 ms (median of 200 each), microactuator-legs-in-gas 888.7 and 892.9 ms (20), silicon-diode 439.9 and 442.4 ms (40). The fields are the same bit for bit. The record itself takes 0.07 microseconds per iteration.
- Correction, 2026-12-27 21:11: "Solve this study" in a results plot was listed here as not covered. That was wrong and had not been tried: the button starts the normal run and feeds the tab. Tried with microactuator-legs-in-gas (study with_gas, from the plot after study no_gas, which is solved directly and has no curve).
- 2026-12-27 21:07 merged with 0.2.10. Web tests 440, none failed; daily regression 11 the same, 0 moved; the browser cases above repeated on the merged build. The merge brought no change of the engine, so its tests were not run again.

## 8. Phase 4, plan: mesh convergence of an evaluated value (2026-12-27 21:11)

### What the visitor gets
In the Convergence tab: a second view, "Mesh", beside "Iterations". Choose a value, see what the levels will cost, start. Two plots: the error against the extrapolated value (log-log) and the value itself, each against element size or unknowns (switch). Below: observed order, extrapolated value, estimated error of the finest level, or the reason why there is none. The model's reference value, if it has one, is a line in the plot of the value. CSV of all levels.

The view must be reachable without a curve of iterations, so the tab is then also there for a solved study with a direct solver.

### What exists and is used
| part | where | use |
|---|---|---|
| nested levels: the model's mesh, each cell split, new boundary nodes on the exact curve | physics/prepare.ts, `hFactor` 1, 1/2, 1/4 ... | as is; no second refinement |
| sequence of solves in a second worker, stopped by any edit | session.svelte.ts `refine` (Play views) | the loop is taken out into one function with two callers; Play keeps its behaviour |
| level record, modes followed by nearest frequency and azimuthal order | post/accuracy.ts `LevelRecord`, `levelValues`, `series` | extended from one headline to several named values |
| observed order, extrapolation, error of the finest level | eval metrics.ts `richardsonRule`, `observedOrder` | as is, with the checks below in front of it |
| values of evaluation groups | results tables, as in sweep-evals.ts | every number in the table of the study |
| reference values | paired evaluation case, `caseConvergence` | line, only where value and unit match |

All values of a level are stored at once: changing the value needs no new solve.

### Levels
- 1, 1/2, 1/4 of the model's element size; 1/8 when the visitor asks and it fits. Three levels give one order; four give two, which can confirm each other.
- Meshes that do not nest (hexahedra, some solids; layers with a fixed number of slices): prepareRun says so in its notes. The values are shown, no order.
- Time studies: the time step has its own error, which does not shrink with the cells. The evaluation cases scale it (`dtFactor`). First version: the step stays as in the model, the page says so, and no order is printed. Scaling it is question 3.
- A parametric study: its inner study at the shown point.

### Cost, before the start
- Unknowns: times 2^dim per level (4 in 2D, 8 in 3D), from the solved level 1.
- Memory: size of the factor of level 1, which the solver knows but does not hand on today (memory.ts reports only above 1 GiB). It is to be added to the statistics of the solution. Growth per halving, measured 2026-12-27 on eight models: the factor grows 4.8 to 5.3 times in 2D and 18.6 to 20 times in 3D. That is more than nested dissection promises for large meshes (N log N, N^(4/3)), which was the first plan. Used: exponents 1.2 and 1.5 of the unknowns, and 3 kB (2D) or 8 kB (3D) per unknown for all else (measured 1 to 4 and 5 to 8).
- Limit 2 GB per page, with the mesh and the results counted. A level above it is left out, with its estimate shown. The cap of 1 million unknowns of the Play views stays as a second limit.
- While it runs: the solver states its real size before it computes a factor. If that is above the limit, the worker is ended there and the levels so far stay.
- Time: from the measured time of the levels so far and the same growth laws, shown as a range. Below about 10 s nothing is shown.

### When no order is printed
Checked in this order; the values and the plot of the value are always shown.
| finding | words on the page |
|---|---|
| fewer than 3 levels | An order needs three meshes. |
| meshes do not nest | The meshes are not refinements of each other. |
| no change between levels | The value does not change with the mesh: nothing to extrapolate. (Also when the changes are at the level of round-off or of the solver tolerance.) |
| changes of both signs | The value goes up and down with the mesh. |
| the last change is as large as the one before, or larger | The value keeps growing with a finer mesh. At a sharp corner or edge it has no limit. |
| 4 levels, two orders that differ by more than 25 % | The order is not settled yet. |
| a mode has no partner on another level | The mode cannot be followed through the meshes. |

The fifth check is new and needed: `observedOrder` takes the absolute value of the logarithm, so a stress that grows without limit at a sharp corner (changes 1, 2, 4 ...) would be given a positive order and a false extrapolated value. A test holds this case. The function in the evaluation harness is not changed in this phase, since graded results use it; whether it should be is question 2.

A corner can also leave a clean but low order, for example 4/3 for the capacitance of a line with square edges (case PK-07). That is a true order and is printed. When it is below the order of the elements the page adds that a corner or edge limits it.

With three levels the two finest define the extrapolated value and the third the order: the three points lie on a line by construction. The page says "from three meshes" and does not present the straight line as evidence.

### Tests
| model | value | known answer | expected |
|---|---|---|---|
| nafems-t4 (heat) | temperature at E | no closed form: published 18.3 degC, case HT-01 holds 18.2538 degC with order 3 | order, reference line |
| a rectangle with a closed series or a given exact solution (poisson-square, dealii-step7-linear) | value at a point | closed form | order of the elements |
| lame-cylinder or kirsch-exact (elasticity) | stress at the bore | closed form | order 2 |
| box-acoustics or cylinder-cavity (mode) | first frequency | closed form | order 4 |
| microstrip-thick | capacitance | order 4/3, edges | low order printed with its reason |
| a plate with a sharp inner corner, own small test model | largest stress | none, grows without limit | no order, reason |

The closed forms are the judge: the error against the exact value has to fall with the printed order, and the exact value has to lie within the stated error of the extrapolated one. Reference values are read from the cases when the tests are written, not from this table. Unit tests use invented series; the solves of the first three run in the physics tests only as far as they stay small.

Then: pnpm check, web, core, spec and physics tests, daily regression with 0 moved, Play views unchanged (their accuracy test, and one hero looked at), browser at 1440 and 390 px, cancel half way, an edit half way, a level left out for memory.

### Order of work
1. Factor size into the statistics; growth laws measured.
2. The loop out of `refine`; several values per level; the checks above with their tests.
3. The view, estimate before the start, CSV.
4. The five models, browser, full checks.

### Questions, with a recommendation
1. A clean low order at a corner: print it? Recommended: yes, with its reason. Only values without a limit get none.
2. Should the evaluation harness also refuse growing changes? Recommended: yes, but as a change of its own with a full regression, since it can alter graded verdicts.
3. Time studies: scale the time step with the cells? Recommended: later. Until then values without an order.
4. Models too large for three levels within 2 GB: start from a mesh coarser than the model's? Recommended: not in the first version, because the coarse mesh is a new one and does not nest with the model's.

### Built (2026-12-27 23:07)
- `post/mesh-study.ts`: following of the modes, order with its checks, cost, table. `Session.startMeshStudy`: levels in the second worker; only the numbers of each level are kept. `eachLevel` is the one loop of the Play views and of this study. View: `MeshTab.svelte`, as "Mesh" beside "Iterations"; the tab is there for every solved study.
- Order and extrapolation: `richardsonRule` and `observedOrder` of the evaluation harness, as for the cases (they refuse growing changes since DevLog-093).
- Checks added in the build: a value that changes by less than 1e-9 of itself has no order; an order above 5 means that the first meshes are too coarse.
- Modes: the nearest frequency alone gave a wrong partner where two modes lie close (without the angular order, 0.23 was printed for one mode of the cylindrical cavity). Now modes that share a partner take the nearest ones in their order, and a mode that lies closer to another one than its own change gets no order, unless the two close up as a split pair does. With the angular order all 14 modes of the cavity give 3.8 to 4.0.
- The reference is matched by name and kind of quantity (modes: nearest within 2 %), and only while the parameters are the model's own. Case and model can differ: for microstrip-thick the reference lies 0.12 % below the extrapolated value.
- The estimate of the time uses the measured growth (2 to 5.4 per halving in 2D, 4 to 14 in 3D) until two levels are there. It is wide for models that solve in under a second, whose first time is mostly set-up.
- Tests (`apps/web/test/mesh-study.test.ts`): order found and exact or published value within the stated error of the finest mesh:

| model | value | order | largest expected |
|---|---|---|---|
| nafems-t4 | temperature at E | 2.79 | case: 3 |
| lame-cylinder | displacement / stress at the bore | 3.79 / 2.14 | 4 / 2 |
| cylinder-cavity-axisym | five frequencies | 3.8 to 4.0 | 4 |
| microstrip-thick | capacitance per length | 1.27 | 4/3, edges |
| plate with an inner corner | largest stress | none, reason given | none |

- In the browser (1440 and 390 px): start, a fourth mesh, stop, edit half way, a sweep point, a time study, a level left out for memory (die-warpage-3d, si-rib-waveguide). Play views kirsch-plate and cylinder-cavity show the same text as before.
- Not in this version: scaled time steps, meshes coarser than the model's.

## 9. The plot in the graphics panel (2026-12-27 23:16)
The owner did not find the tab in the bottom panel. His words: "the convergence plot should show up in the main visual panel by default during the run, and then becomes a tab in that panel once compute is done and main results visuals load", and later: "ok to always show it, and should be merged/ belong to the main visual panel."

- The graphics panel has two tabs, Result and Convergence, always. The bottom panel has no Convergence tab any more. Iterations and Mesh, the "i" text, the study and sweep point, and the CSV moved along.
- A run that someone started brings the plot to the front when it has a curve and has run for 0.5 s, and the result when it is solved. A sweep goes back at its end, not at its first point. After a stop or a failure the plot stays; a failed run with curves shows them.
- A view picked during the run (tab, tree, plot group, agent, key) stays until the next Compute. Rules in `state/front.ts`, tested in `test/front.test.ts`.
- On a phone the plot takes the place of the progress that the start opened, and only then.
- Without curves the tab holds one line: nothing solved yet, solved directly, or ended before the first iteration.
- Checked in the browser: silicon-diode (sweep; run, stop, another view picked, 390 px), nafems-t2 and kirsch-exact (too short or direct: no switch), graphene-heater-ring-step and folded-spiral-heater-step (time), half-wave-dipole spectrum (11 frequencies, solved directly: no switch).

### The panel stays while the curves come in (2026-12-27 23:26)
The owner: "the whole panel rerenderes as new solutions gets added, instead of just the curves and axis get updated."

Cause: with several sweep points at once the view went to the newest started point as soon as it had one iteration. That point has only its first curve, so the plot of the linear iterations and the other legend entries were removed and came back moments later; axes and widths changed each time. The components themselves were not mounted anew.

- `CurveFeed` (state/convergence.ts) collects the parts of a run and hands them on at most every 100 ms. A plot draws all changes of a frame once.
- Followed point: one until it is solved, shown once more complete, then the newest one at work that was not shown yet. No point comes back; points solved meanwhile are not shown during the run, but can be chosen afterwards.
- Every curve that appeared in the run keeps its plot, colour and legend entry; empty until the shown point has it. A solver can name a curve before its first point (`Track.told`); the semiconductor solver names all three at its start.
- Axes hold all points of the run and grow in whole decades and in counts of 10, 20, 50, 100 ... The readout follows the pointer when data or axes change. These plots have no zoom.
- Mesh view: table, results, both plots and all buttons are there from the start.

| elements added and removed after the first drawing | before | after | sizes and places changed, before | after |
|---|---|---|---|---|
| silicon-diode, sweep of 15 points | 57 and 46; second run 35 and 24 | 0 | 17 to 18 times | 0 |
| graphene-heater-ring-step, time | 0 | 0 | 0 | 0 |
| kirsch-exact, Mesh | 88 and 42 | 3 and 1, entries of the closed list of values | 2 | 0 |
| nafems-t4, Mesh | 94 and 42 | 5 and 1, the same | 2 | 0 |

The check runs in the smoke script (`steady`) for the sweep and the time study.

### A result that grows during the run comes first (2026-12-27 23:58)
The owner: "note some examples already have results while solving (e.g. S param during a freq sweep [...]). When such config exists, the result during solver overrides the convergence plot, or show them side by side."

- `growsWith` (results/plot-data.ts): the shown line plot draws a table over the running sweep, and a solved point has given it a value. Then the result takes the panel once and keeps it (`growing` in state/front.ts). This replaces "a sweep goes back at its end" above for such plots; a sweep with a field in view still goes back at its end.
- A click on Convergence during the run now also stays after the solve, until the next Compute.
- Time studies and frequency studies hand over their solution at the end only, so nothing grows there and the plot stays in front while they run.

The check `steady` failed on the CI machine: "the plots moved 2 times". A real movement: with a wide system font the status text in the header takes two lines once the time left appears. They were 16 px high instead of the intended 12 px (a rule of the top bar won), so the header grew from 33 to 41 px and every panel moved down by 8 px, and back at the end. Reproduced with Verdana and delayed solver messages; header 33 px throughout after the fix. The check is unchanged.

CI (2026-12-28 00:10): the browser job was cancelled at its 2 min limit twice, `steady` unfinished. `--quick` now runs landing, controls and `steady` for graphene-heater-ring-step, two at a time; the toolbar (with it the job took 1 min 55 s, without it 1 min 10 s), the menus at 390 px, files gone after a release and the steady sweep are left to the full run. `merge-pr.sh` merges only when every check ended with success (`checks-passed.sh`).

Live check of 0.2.11 (2026-12-28 00:13, by the coordinator): microstrip-pair-to-wr10, study spectrum: convergence in front at 4.6 s, S parameters at 16.3 s, 3 of 8 points at 45 s. The local build had its first S parameters at 11.6 s.

### A line plot opened before the first Compute (2026-12-28 00:33)
Found with package-moisture-warpage, study soak, plot uptake: after the solve the field was in view. The rule for a plot that waits for its study held only from the second solve on, and the choice of a 2D plot always brought the 2D view. Now a plot that was opened before anything was solved stays when the run answers for it (`plotStays`), and an open line plot of the solved study stays (`plotReads`). A sweep curve still gives way to the field when only one of its points is solved again. Rules in state/study-results.ts, tested in test/unsolved-study.test.ts.

## 10. Mode searches (2026-12-28 00:55)
The owner: "eigen mode solver does not generate convergence plot?" Built during the night without questions; the choices and their reasons:

- One curve per mode asked for, "Mode 1" the one nearest to the search value; places can swap while the search goes on, so a line can jump. y is what the search compares with its tolerance: the residual of the value in the projected problem over the size of the value, in the norm of that search (mass norm for the symmetric search, 2-norm for the others). Tolerance dashed, one line for all.
- x: vectors tried. This is the size of the search space until the first restart; a restart shortens the space, and with its size on the axis the lines would run back. With the count they go on. A further search (next wavevector, repeated search, absorbing layer changed) is a new piece of line, named in the readout.
- "Other modes": the largest residual of the values that the search must settle beyond those asked for (margin of the count, candidates with an absorbing layer, everything beyond 12 modes). Without it the search seems to go on after all its modes are done.
- Residuals below 1.1e-16 are kept as 1.1e-16: the projected problem gives numbers down to 1e-41, which rounding does not allow.
- A search that ends above its tolerance marks only the modes that are above it.
- Values that come twice in the real form of a complex problem are shown as one mode with the larger residual.
- When the shift moves after the first vectors the same solve goes on.
- The line without a plot reads "this run kept no record of iterations. A direct solve has none; what is not drawn stands under i.": the old one ("solved directly") was wrong for mode studies and for models that iterate without a record.

Covered: common/lanczos.ts (elastic, piezoelectric, acoustic, 3D and axisymmetric cavities, bands, periodic cells, solid with fluid), core la/arnoldi.mjs (guides with and without losses), wave2d/arnoldi-complex.ts (2D resonances, piezoelectric body with an absorbing layer).
Left out: the search for the modes of a port section inside a driven 3D wave run (em3d/ports.ts; its plot is that of the driven solve), and the second look for missed modes of a guide with losses (modes/vector-mode.mjs `seek`: mostly a rough search to 1e-2 that is meant to find nothing).

Same numbers: fields, values, iteration counts, residuals and notes of 16 models have the same SHA-256 with the code before and after.
Cost: residuals of all wanted values are now computed after each block, before it stopped at the first unsettled one. Share of the search in a CPU profile (wall times differ by up to 40 % between equal runs on the shared machine and show nothing):

| model | search, ms | record, ms | share |
|---|---|---|---|
| wr90-te-cutoffs | 11 | 0.7 | 6 % |
| cylinder-cavity-axisym | 77 | below 0.1 | 0 |
| surface-wave-cell | 101 | 1.9 | 1.9 % |
| open-ring-resonator | 3126 | below 0.1 | 0 |
| meep-ring | 3003 | 1.5 | 0.05 % |
| phc-triangular-rods-bands | 10436 | 22 | 0.2 % |
| wave-machine-meander | 7259 | 8 | 0.1 % |
| wave-ring | 6667 | 1.3 | 0.02 % |

So nothing is thinned. Found on the way, not changed: in meep-ring one of the two searches with a changed layer ends at 5e-8 instead of 1e-9 (largest search space reached); the run says so only for the first search.

### Searches that end above their tolerance (2026-12-28 01:25)
Every library model with a mode or band study was solved once at its base parameters (96 models, 122 studies; points of sweeps are not covered) and the end of each search compared with its tolerance:

| model | search | residual | tolerance | note before |
|---|---|---|---|---|
| meep-ring | second one with the absorbing layer changed | 5.1e-8 | 1e-9 | none |
| silicon-strip-titania-coating, te_modes | the only one, values beyond the modes with a curve | 4.7e-7 | 1e-7 | yes, in solver words |
| silicon-strip-titania-coating, tm_modes | the same | 7.3e-5 | 1e-7 | yes, in solver words |

- Notes added where a search could end so without a word: resonances with a changed layer, port modes of driven 3D waves, bands, the second search of slender solids. The note of guides now uses plain words. The other searches report it through the completeness check.
- The complex search stopped at 6 n + 40 vectors. For resonances one that is not done there now goes on to 9 n + 60, within the same memory limit. meep-ring needs 16 more vectors; f and Q keep every bit, QSpread changes by 4e-12 of its value.
- The guide search of silicon-strip-titania-coating (30 restarts, 34 and 23 s) is not made longer: not cheap.

## 11. Voltage ramp and start values (2026-12-28 01:52)
- Voltage ramp: a plot of its own, "Voltage steps": size of the step in V against the steps tried, from `rampTo`. A step without a solution ends the line with a cross; the next piece starts with half the size. No tolerance: there is none.
- Start values: a curve "Start values" beside the other two, the largest update per round of potential and carriers in turn, tolerance 1e-3. This guess also ends by slow progress; that is no failure and gets no cross.
- Fields, values and counts of silicon-diode, devsim-diode-1d, silicon-rib-junction-capacitance and pn-junction have the same hash before and after.
- After a run the x axis ends just behind the longest curve of the run, for all points of a sweep alike; while it runs it still grows in steps of 10, 20, 50.
- "not reached" stands in the legend only when some solve of the run ended so; until the end of the run its place there is kept free, so that nothing moves. The cross is larger and white, which no curve is.

## 12. Results per frequency, and direct solves (plan, 2026-12-28 10:27)
Report on 0.2.15: plate-wave-transducer shows neither a curve of iterations nor a value per frequency while it solves. Its solver factors the matrix once per frequency and does not iterate; 43 models have a frequency study.

- Each loop over frequencies or angles hands on the values of a finished step (`<name>_<k>`), no fields. `ProgressMore.step`: all step values, the number of the step, its values.
- The page joins them to a solution without fields (`session.live`). Line plots of global values and tables read it by the same path as the finished solution, so units, labels and tables are the same.
- A field in view gives way to the first line plot of the study that has a value; the plot in view before the run comes back when it is solved. After a stop the unfinished curve stays.
- Convergence: one point per solved frequency, the residual left after the direct solve, with the limit it is checked against. Curve kind `direct`.
- Reduced frequency sweeps: see below. Other loops (wavevectors, voltages, time steps): checked one by one.
- All 43 models once: do the values sent equal those of the end result, and which line plots grow.

### Axes follow the points (2026-12-28 10:52)
Feedback on the first version: the threshold of 1e-8 pressed the residuals of 1e-14 into a line at the bottom, and the x axis stood still. New rule; it replaces "axes hold all points of the run" of section 9. Panel, legend, plot area and the room for tick labels still do not change.
- y: the range of the points of the whole run so far, at least a factor of two. A threshold within a decade of them belongs to the range and is the dashed line; one further away is an arrow at the edge with its value. `axesOf` in state/convergence.ts, for every type of solve.
- x: from the first to the last point so far (counts start at 0), the same for the result plots. One point alone stands in the middle of a small range. It never gets shorter, also when points come out of order.
- A new range is reached in 200 ms, at once with reduced motion. Ticks are those of the new range.
- Points of a sweep in one direction are joined; those of a reduced sweep, which solves in another order, are not.
- The check `steady` now asks that the x axes grow and never go back.

### What a visitor sees during each kind of study (browser and Node, 2026-12-28)
| Study | During the run |
|---|---|
| Frequencies or angles: solids, piezoelectric, 2D waves, 3D driven waves, eddy currents, periodic heat, sound | line plot of global values grows by a point per frequency; direct solves give a residual each |
| Reduced frequency sweep (3D waves) | the fully solved frequencies come one by one, in the order of the method; the values between them only at the end, because the model that gives them is not finished before |
| Mode search, also per wavevector of a band diagram | curve per mode; the band diagram itself at the end |
| Time steps | step size against step; point graphs need the fields and come at the end |
| Bias and voltage steps | nonlinear, linear and voltage step curves; a sweep grows by the older path |

Shown only at the end:
- line plots over frequency that read a field at a point: cylinder-array-channel-pocket, cylinder-array-straight-channel, sound-barrier-cylinder-rows, egg-in-changing-water. The Convergence tab has their points.
- spectra in the inset of a field view: plastic-pipe-stack-microwaves, folded-channel-acoustic-cell.
- one static direct solve (for example ln-tilt-mirror, hot-arm-actuator, 3.4 s each): progress text only. It has one residual and no loop.
- argon-sphere-resonances, dielectric-disk-cavity and nafems-t3 finish before a plot comes forward (under 0.5 s); layered-cantilever-bending has its curve in the tab only (1.8 s).

## 13. Zoom for every line and point plot (2026-12-28 11:41)
The plots of the Materials page had it (results/plot-zoom.ts: rules without a DOM). The handling of pointer, wheel and touch moved from AtlasPlot into one class, `PlotZoom` in results/zoom.svelte.ts, that all plots use. Gestures: drag a box or along one axis, wheel over an axis, Ctrl or Cmd and wheel in the drawing, two fingers, Shift and drag to move, double click or the Reset button for everything. The wheel alone and one finger scroll the page.

| Component | Where | Zoom |
|---|---|---|
| AtlasPlot | Materials | had it; now through the shared class |
| LinePlot | Convergence (iterations and mesh), result line plots, sweeps, band diagram, S-parameters and far field against angle in the inset | new |
| MiniPlot | Play: modes over the height, field on the axis | new |
| PolarPlot | far field in the inset | the outer ring only (Ctrl and wheel, two fingers); the angle axis is a full circle and stays |
| PatternPlot | 3D pattern | none: a 3D view with its own turn and zoom |
| SweepMap | map over two swept values | none: a map of cells, no points or lines |
| Canvas2D, Canvas3D, RtPanel | field views | have their own |

- While points come in, an axis follows them until the visitor zooms it; then the part chosen stays. Double click and Reset follow again. A new run, another plot or another scale of an axis starts with everything.
- Reset shows only while zoomed, over the corner of the plot, so nothing moves. Curves are cut at the frame, also a piece without a point in view. The table (CSV) holds all points. The arrow of a far threshold goes by the visible range; the right axis follows the left one.
- In a low plot (the sweep table at the bottom, about 60 px) a wide drag chooses x only, by the rule for flat drags.

## 14. Memory of the page: no second copy of the solution (2026-12-28 13:51)

Cause, measured on `ln-film-gapped-electrodes` (64 frequencies, 6 fields each, 478 MB), buffers after a garbage collection:

| | page | evaluation worker | runner | largest page process |
|---|---|---|---|---|
| 0.2.16, first Compute shows the quick view | 548 MB | 11 MB | 30 MB | 1094 MB |
| 0.2.18, first Compute opens the saved plot | 548 MB | 499 MB | 30 MB | 1851 MB |

- A saved plot is evaluated in the worker, and the worker got the whole solution with its first request. While it was sent, the page's copy, the copy in the message and the copy of the worker existed together. The plot reads one frequency, 7 MB.
- The values per frequency of a run that goes on (s.12) carry no fields and are not the cause: the worker stays at 16 MB during the run.
- `single-layer-coil-round-wire` holds the same memory in both versions; its largest process comes from the matrix factor (456 MB) and garbage during the solve and scatters between 894 and 1010 MB.

Repair (`results/run-fields.ts`): the worker holds the mesh and the list of the fields. An evaluation that reads the values of a field that is not there stops; the worker names the field, the page sends it, the evaluation starts again. The real and the imaginary part come together. A run with more than 128 MB of values in the worker gives them back after the answer. The evaluation code is the same, so are the numbers. Values for a solution that was replaced or released since are refused with a sentence.

- [x] every kind of evaluation equals the one with the full solution: 11 models, stationary, over frequency, over time and modes, with mirrored, repeated, revolved and cut bodies, bit by bit
- [x] test: no field that nobody reads, none twice; given back; replaced or released during a request
- [x] smoke of the affected models
