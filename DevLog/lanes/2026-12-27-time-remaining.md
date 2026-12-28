# Time left of a run

## Request
Show the time left for a sweep after its first two points, updated as it goes, and the same for every solver loop with steps of similar duration.

## Plan (2026-12-27 20:13)
1. `apps/web/src/lib/state/remaining.ts`: the estimator, a pure module with the clock passed in.
   - Input: start and end of every point (several at once), or a count of finished steps in one solve.
   - Cost of a coming step: median of the recent finished ones. The first of each worker counts less (setup). A steady trend is followed; a sweep over two parameters compares points with the same inner value.
   - Time left: the waiting points are handed to the workers in order, after what the running points still need.
   - A wide spread or a trend gives a range instead of one number. Fewer than two finished steps, or less than 10 s in total: nothing.
   - Display: end time smoothed, rounded to 5 s, 10 s, 30 s or 1 min, with a dead band so that the text does not flip.
2. The engine says which fractions are counts of alike steps: `progress(stage, frac, msg, { of })`, `of` = number of steps. Without `of` there is no estimate, so fixed marks and searches stay without one. No change of any number. The last argument is an object so that the convergence curves can use the same path.
3. Progress tab (row of the sweep, point or solve) and status in the top bar.
4. First commit: sweeps and frequency studies. Then the other loops, tests, and a comparison with real runs.

## Progress
- 2026-12-27 20:24: estimator, progress path and display done. Counted: points of a sweep; frequencies, directions and wavelengths of 2D waves and acoustics; wavevectors of both band solvers; frequencies of eddy currents, driven solids and piezoelectric solids, periodic heating; time steps of heat and moisture; azimuthal orders of axisymmetric waves.
- The time steps of heat and moisture are fixed before the first one (equal or growing), so their number is known and serves as the count. The engine has no steps that it chooses while it runs, except the voltage of the semiconductor solver.
- Top bar: at 1440 px the full sentence would push the buttons aside, so the time left goes to a second small line where the bar is full. No control moves when a run starts, counts or ends.
- Measured in the browser (machine shared with other sessions), frequency study with 9 frequencies, one-way surface wave transducer: after 2, 5 and 8 frequencies shown 20, 10 and 5 s, real 18.7, 10.7 and 2.8 s.
- Daily regression: 11 the same, 0 moved.
- 2026-12-27 20:29: real sweeps (finer mesh than the library model, to have a longer run). Ring resonator with 21 wavelengths, 4 at a time, 38 s: after 5, 8, 11 and 16 points shown 25, 25, 20 and 10 s, real 25.5, 22.6, 17.7 and 9.6 s. Guided waves of a slow strip with 10 widths, cost grows with the width, 14 s: after 5, 6 and 8 points shown "10 to 30 s", "10 to 20 s" and "a few seconds", real 9.1, 8.5 and 5.0 s. No control or row moved.
- 2026-12-27 20:34: with the driven 3D waves of main. Half-wave dipole, 11 frequencies one after the other, 76 s: after 2, 5 and 8 points shown 1 min, 40 s and 20 s, real 62.2, 40.8 and 20.0 s.

### Loops and whether they give a time
| loop | time left |
|---|---|
| points of a parametric sweep | yes |
| frequencies, wavelengths, directions: 2D waves, acoustics | yes |
| frequencies: driven 3D waves | yes |
| wavevectors: bands of 2D waves, of solids | yes |
| frequencies: driven solid, piezoelectric solid, eddy currents, periodic heating | yes |
| time steps: heat, moisture | yes, message at most every 250 ms |
| azimuthal orders: axisymmetric waves | yes |
| terminals: electric currents; voltages: electrostatics | yes (rarely 10 s) |
| azimuthal orders inside an optomechanical solve | count only: other work follows in the same step |
| one physics that others follow | in its row, not in the top bar |
| voltage steps of the semiconductor solver | no: the solver chooses their size while it runs |
| iterations of a nonlinear or iterative solve, eigenvalue searches, one factorization | no basis |
| repeated solves with changed absorbing layers (resonances, waveguide modes) | no: two or three unlike solves |
| directions of the far field | no: part of a second at the end of a step |
| mesh levels of the accuracy check | no: each level costs several times the one before |
