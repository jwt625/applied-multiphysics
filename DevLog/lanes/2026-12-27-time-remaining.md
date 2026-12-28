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
