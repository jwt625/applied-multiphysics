# Sweeps of driven 3D waves: less work per frequency

| Field | Value |
|---|---|
| Work item | 4A of DevLog-100 (sweeps of waves), branch `solver-waves` |
| Owns | new files in `packages/core/src/la/wasm/`, `packages/physics/src/em3d/`; small edits in existing ones, listed below |

## Plan (2026-12-31 23:09 PST)
1. Trial script (scratch) that replaces the iteration of a run: number of steps with a start from the span of the fields already solved, with a coarse factor kept from a neighbour, with tighter tolerances; error of S against a solve to 1e-10. Coarser meshes of slot-antenna-board, coax-to-wr10-launcher, tapered-slot-antenna, fibre-into-silicon-taper.
2. What pays goes into new files: start from kept fields, rule for keeping a factor, reuse of mesh and solver between the points of a parametric sweep (optional store that the caller hands over; without it a run is as today).
3. Sparse products, sweeps and orthogonalisation of GMRES in WASM, and fewer passes over the matrix per step.
4. Far field and other evaluations per point.
5. Tests: a point alone and in a sweep, order of the points, stop, memory limit. Table before and after with the library meshes.

Facts from reading: one step of GMRES passes six times over the matrix in JavaScript (two sweeps, three residuals, one product) plus two sweeps over the gradients; a sweep from zero reads only one triangle. `tapered-slot-antenna` already asks for the reduced sweep and solves 17 of 19 frequencies in full. In the page every point of a parametric sweep is a run of its own, with its own mesh, patterns, ordering and factor, for large models in a new worker each.

## Log
- 2026-12-31 23:35 PST. Code and unit tests written; table, package tests and `pnpm check` wait for the guard.

### What is new
| File | Holds |
|---|---|
| `core/src/la/wasm/csr-complex.mjs` | SIMD kernels of a complex symmetric matrix: product, sweeps, parts of both triangles |
| `core/src/la/gmres-complex.mjs` | GMRES for split vectors; ends at the true residual; orthogonalises against 4 vectors at a time |
| `core/src/la/wasm/grid-sums.mjs`, `tensor-form.mjs` | sums of the far field; element matrices by quadrature |
| `physics/src/em3d/start.ts` | fields solved before and the start with the smallest residual in the matrix at hand |
| `physics/src/em3d/reuse.ts` | order of a sweep; rule for keeping a factor, in counted operations, never in seconds |
| `physics/src/em3d/iterate.ts` | the iteration, for the two-level preconditioner and for a kept direct factor |
| `physics/src/em3d/keep.ts` | store that the points of a parametric sweep hand on |
| `spec/src/frequency-only.ts` | tells a parameter that sets nothing but the frequency |

### Edits in existing files (for the merge)
- `em3d/twolevel.ts`: `TwoLevel` rewritten on the kernels. One step passes about 3.7 times over the matrix, before 6 times. It reads the idle arrays of the factor as `Float64Array`.
- `em3d/solver.ts`: `sweep`, `factor(k, sources)`, `covers`, `iterate` may return null, `LowRank` prepares itself late, element tensors.
- `em3d/driven.ts`: order of the frequencies, values kept per frequency and returned in the order asked, optional store, note on the memory limit.
- `em3d/open.ts` (far field), `em3d/elements.ts` (quadrature).
- `prepare.ts` (`store`), `index.ts` (one export), `spec/package.json` (one export).
- `spec/src/types/physics.ts`: `ProgressMore.bytes`, the memory that a run says it takes (`DrivenSolver.footprint`).
- `apps/web`: `protocol.ts` (`sweep` option), `runner.worker.ts` (holds the store), `client.ts`, `session.svelte.ts`, `pool.ts` (parts of a range, see below).

### What did not pay
- Keeping the coarse factor of a neighbour (coax-to-wr10-launcher, cells 1.25 times as large, 9 frequencies, old code): a new factor every third point 104 s, without 70 s; with the start from kept fields 70 s against 52 s. The factor is 4 of 70 s there and the steps double at 5 GHz distance. The rule therefore keeps a factor only where it is large beside a step and the next frequency is close.
- A start alone: 938 steps become 620 in the same sweep. The last points begin at a residual of 1e-5 and need about 10 steps.

### Reduced sweep with matched layers and ports with modes: not extended
There the matrix is no sum of a few fixed matrices: the tensors of the layer vary from cell to cell with frequency, port vectors and their terms change as well. A projection would need the matrix of every frequency and its product with every basis vector. That is what the start from kept fields does, and its residual is the measured error. What a reduced sweep could still save is one factor and about 10 steps per frequency.

### Workers (2026-12-31 23:57 PST)
- Before, the page solved driven 3D waves one point at a time, each in a new worker (`onePointAtATime`), because a point takes 1 to 1.5 GB; only other models used up to 4 workers.
- Now a sweep of a frequency alone starts in one worker. When its solver has told its memory, the pool starts as many more as fit in the 2 GB of the page. Each takes the rear half of the longest part left, so that a worker solves neighbours. Points are delivered as they end.
- Lists of frequencies stay in one worker. The long ones of the library take 1.1 to 1.5 GB (`solver-ledger.jsonl`: tapered-slot-antenna 1484 MB, smooth-pattern-filter 1504 MB), so a second worker does not fit. Less memory per point comes first, then this pays.

## Results
Measured 2026-12-31 23:59 to 2027-01-01 01:49 PST on a shared machine (load 8 to 15, both versions under the same kind of load), library meshes, all points in one Node process, far field on. CPU time lies within 18 % of wall time. slot-antenna-board, bow-tie-antenna, tapered-slot-antenna: final code. The others: the code before the last change of the factor rule; a repeat of coax-to-wr10-launcher and coax-to-round-flat-guide with the final code took the same steps and factors (68.4 and 26.5 s at a higher load). "Steps" are per solve. dS: largest difference of a complex S parameter to the old code; the last column is the largest relative difference of every other value except the power balance, rests and values in dB or degrees.

| Model (points) | Unknowns | Before, s | After, s | Steps before | Steps after | Factors before | after | Peak MB before | after | dS | Other values |
|---|---|---|---|---|---|---|---|---|---|---|---|
| coax-to-wr10-launcher, spectrum (11) | 130 318 | 154.1 | 53.0 | 51 to 65 | 23 to 54 | 11 | 5 | 1100 | 1152 | 5.5e-7 | 1.9e-3 (see below) |
| slot-antenna-board, spectrum (13) | 131 530 | 234.6 | 132.8 | 46 to 59 | 40 to 140 | 13 | 9 | 1444 | 1410 | 1.6e-7 | 2.1e-6 |
| coax-to-round-flat-guide, spectrum (9) | 136 234 | 65.5 | 20.4 | 38 to 43 | 25 to 38 | 9 | 1 | 1080 | 1010 | 2.9e-7 | 1.1e-6 |
| flat-guide-round-tube, spectrum (13), direct | 88 202 | 86.5 | 42.9 | 0 | 15 to 38 | 13 | 1 | 1645 | 1463 | 1.1e-12 | 5.8e-7 |
| half-wave-dipole, spectrum (11), lumped port, direct | 43 586 | 84.0 | 23.4 | 0 | 8 to 21 | 11 | 1 | 1326 | 1185 | 1.5e-12 | 2.9e-11 |
| fibre-into-silicon-taper, tips (4), other mesh per point | 217 396 | 141.1 | 75.7 | 99 to 139 | 99 to 139 | 4 | 4 | 1354 | 1520 | 2.1e-10 | 1.0e-9 |
| bow-tie-antenna, spectrum (11), lumped port | 165 386 | 307.1 | 130.0 | 47 to 57 | 47 to 75 | 11 | 3 | 2091 | 1970 | 2.6e-7 | 1.7e-4, `Zin_1_im` near its zero: 0.5386 and 0.5387 ohm |
| tapered-slot-antenna, spectrum (19, reduced sweep: 17 solved in full), lumped port | 190 358 | 387.8 | 208.7 | 50 to 129 | 23 to 136 | 17 | 8 | 1460 | 1634 | 1.2e-7 | 7.6e-4 at 4.5 GHz (see below), else below 1e-5 |
| coplanar-line-two-ports, port impedance (9), lumped ports, direct | 84 540 | 45.2 | 45.3 | 0 | 0 | 9 | 9 | 1422 | 1428 | 0 | 0 |

Seconds per stage, sum over the points:

| Model | | Mesh | Matrix | Factor | Solve | Fields, far field, powers |
|---|---|---|---|---|---|---|
| coax-to-wr10-launcher | before | 7.1 | 22 | 9 | 102.8 | 10.4 |
| | after | 1.3 | 6.1 | 5.2 | 30.6 | 6.9 |
| slot-antenna-board | before | 3.3 | 36.6 | 61.1 | 86.6 | 44.8 |
| | after | 0.8 | 15.4 | 38 | 62.2 | 15.1 |
| coax-to-round-flat-guide | before | 3.9 | 19.5 | 4.4 | 27.1 | 9.5 |
| | after | 0.8 | 4.9 | 0.7 | 7.7 | 5.6 |
| flat-guide-round-tube | before | 3.4 | 15.1 | 47.8 | 0.4 | 8.7 |
| | after | 0.7 | 4 | 3.5 | 27.8 | 5.4 |
| half-wave-dipole | before | 0.9 | 12.8 | 45.1 | 0 | 23.8 |
| | after | 0.3 | 3.9 | 4.1 | 5.4 | 9.2 |
| bow-tie-antenna | before | 4.3 | 17.8 | 139.6 | 88.1 | 56 |
| | after | 0.7 | 6.9 | 36 | 66.3 | 19 |
| tapered-slot-antenna | before | 0.4 | 8.9 | 106 | 176.4 | 83.2 |
| | after | 0.5 | 7.1 | 53.1 | 113.3 | 23.4 |
| fibre-into-silicon-taper | before | 1.9 | 7.9 | 7.2 | 117.8 | 4.6 |
| | after | 1.8 | 6.5 | 7.2 | 55.2 | 3.2 |

- The 1.9e-3 is `P_accepted` of a lossless model: 1 W sent in less 1 W that leaves, 2.3e-4 W. It moves by 4.4e-7 W. Every value agrees within 1e-5 of the power sent in, this one not within 1e-5 of itself.
- Fault found, older than this work: the reduced sweep checks S only (`reduced.ts`, `ReducedSweep.build`), and where it combines fields the powers can be far off. tapered-slot-antenna at 4.5 GHz: `P_open` 0.7984 W when solved alone (old and new code, power balance 6e-9), 0.8209 W in the old sweep and 0.8203 W in the new one (power balance -0.022); S differs by 7e-6. Corrected on 2027-01-01, see the next section.
- First point alone (starts from nothing): coax-to-wr10-launcher 13.2 to 9.8 s, slot-antenna-board 19.1 to 10.0 s, coax-to-round-flat-guide 7.8 to 4.8 s, half-wave-dipole 7.9 to 6.1 s.
- slot-antenna-board gains least: its points lie 6 to 25 % apart, so the start helps little and old factors are poor. A first version of the rule spent up to 167 steps on an old factor (151.3 s in all); now the rule looks after every 50 steps.

### With the workers of the page
The pool of `apps/web` on worker threads, peak memory of the whole process with all workers, limit of the page 2 GB. "Today": a new worker per point, one at a time.

| Model | Today, s (MB) | After, one worker | After, as many as fit | Workers | Old code with 4 workers (above the limit) |
|---|---|---|---|---|---|
| coax-to-round-flat-guide | 77.1 (958) | 25.4 (1150) | 14.7 (1732) | 2 | 34.3 (2856) |
| coax-to-wr10-launcher | 157.7 (1069) | 55.7 (1031) | 38.8 (1525) | 2 | 61.5 (2351) |
| half-wave-dipole | 93.6 (1299) | 24.4 (1283) | 24.9 (1157) | 1 | 34.0 (3637) |
| flat-guide-round-tube | 103.9 (1445) | 42.2 (1641) | 43.6 (1484) | 1 | 33.8 (4288) |

One and two workers differ by less than 1e-6 in S. Only flat-guide-round-tube would be faster with four old workers, at 4.3 GB.

## Reduced sweep: every combined field is checked (2027-01-01)
- Rule: after the search on S, each field that is combined is put into the equations of its own frequency. With a relative residual above 1e-5 (`COMBINED_RESIDUAL` in `reduced.ts`) the frequency is solved in full, starting from the kept fields, and its field joins the basis for the frequencies still to check.
- Why the residual and not the power balance: both follow the error, but errors of the parts can cancel in the balance. Pixel filter with cells 1.6 times as large at 14.5 GHz: balance -9e-9, error 4e-8 W.
- Why 1e-5: an error of S is the product of two field errors, one of a power or of the gain follows the field itself. Largest error over residual: 4.1 for a power and 1.9 for the gain, both in a dense sweep of the tapered slot antenna (19 frequencies from 4.0 to 4.9 GHz, audit); on its published frequencies 1.2 and 1.6, in the filters 0.4 or less for a power. 1e-5 therefore stands for a few 1e-5 in powers and gain. This is measured in four models, no proven bound: the factor depends on the model.
- Compared with every frequency solved alone (`sweep: each`), library meshes, one process at a time, load 7 to 10:

| Model (frequencies) | Solved in full, S only | now | Seconds, each | S only | now | Largest error S only: power, gain | now: S, power (W), impedance, gain |
|---|---|---|---|---|---|---|---|
| tapered-slot-antenna (19) | 17 | 19 | 208 | 193 | 209 | 2.2e-2 W, 8.6e-3 | 8.0e-7, 6.3e-6, 1.4e-6, 4.6e-6 |
| smooth-pattern-filter (41) | 6 | 9 | 155 | 83 | 102 | 2.0e-4 W, no far field | 3.0e-6, 3.9e-6, 1.1e-5, none |
| pixel-pattern-filter (41) | 8 | 9 | 183 | 91 | 94 | 1.0e-6 W, no far field | 1.7e-6, 7.7e-7, 3.0e-6, none |
| coupled-coplanar-resonator-filter (16) | 6 | 7 | 29 | 14 | 16 | 3.5e-10 W, no far field | 3.0e-10, 1.5e-10, 1.1e-9, none |

  Impedance and gain are relative. `sweep: each` itself ends at a residual of 1e-6, which is most of what is left in the iterative models.
- The same with cells 1.6 times as large in the two pattern filters and 2.5 times in the coplanar one: 9, 9 and 7 solved in full; S within 5.5e-6, powers within 7.6e-6 W. The tapered slot antenna does not converge with such cells.
- Values that move, tapered-slot-antenna (0.3.6 to now): at 4.5 GHz `P_open` 0.8209 to 0.7984 W, `P_rad` 0.8092 to 0.8062 W, directivity 7.584 to 7.620 dBi, gain 7.000 to 7.021 dBi, realized gain 6.664 to 6.685 dBi; at 5 GHz `P_open` 0.8144 to 0.8149 W, `P_rad` 0.8215 to 0.8211 W, directivity 6.025 to 6.007 dBi, gain 5.409 to 5.389 dBi, realized gain 5.171 to 5.151 dBi. Reflection moves by 2e-4 dB. At the other frequencies nothing moves by more than 2e-5.
- smooth-pattern-filter: share that leaves through the open faces at 28.5 GHz 0.1050 to 0.1048, less at all others. The other two filters: below 1e-5 everywhere.
- Stored with the site: the pictures come from one frequency and stay. The texts of the four models hold. The levels of the tapered slot antenna in `solver-levels.json` are unchanged: the audit solved them again, and that comparison had solved every frequency alone.
- The tapered slot antenna now solves all 19 frequencies, so `sweep: reduced` is no faster than `sweep: each` there. Against version 0.3.6 its sweep is still faster: 388 to 198 s (audit).
- Unit test `em3d-sweep.test.ts`, "a combined field meets the equations": fails with the code before (9e-4 W).

## Checks (2027-01-01 02:40 PST)
Tests: core 113, spec 77, physics 721 and 81 (3D waves, repeated on the final code), web 665 passed; the one web test that failed (a record without `...FRESH`) passes after the repair. `pnpm check` passes on the final code. Not checked: a sweep in a real browser page, and Stop there.
For the merge with the 32-bit factors: `TwoLevel.spare` takes the idle arrays of a factor as `Float64Array`, and `DrivenSolver.footprint` counts 16 bytes per entry of a direct factor.
Checks of the corrected reduced sweep (2027-01-01 03:38 PST): `pnpm check` passes; 3D wave tests 73 of 74 passed. The one that failed, "two gaps in a sweep from a few full solutions", had 7 frequencies 4 GHz apart, which are now all solved in full; it has 13 frequencies over the same range now and passes.
Repair after the audit (2027-01-01 05:01 PST): a frequency solved in full kept the combination that the small system gives, which nothing checked. `ReducedSweep.hold` now takes the solved fields x and keeps y = Q^H x and p = V^T x. Audit, dense sweep of the tapered slot antenna at 4.1 GHz: residual 2.3e-5 before, 9.1e-7 after; power off by 7.7e-5 W before, 8.4e-8 W after. New test "a frequency solved in full keeps its solved field": the kept field is off by 9.4e-6 with the code before, below 1e-8 now. The memory findings of the audit are repaired where the branches are joined.
Checks after this repair: 75 of 75 3D wave tests and `pnpm check` pass.
