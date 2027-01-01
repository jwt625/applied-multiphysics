# Solids on the graphics processor

| Field | Value |
|---|---|
| Date | 2026-12-31 |
| Job | DevLog-100, order 3: stationary 3D solids with tet10 on WebGPU |
| Base | `DevLog/research/gpu-study.md`, prototype `packages/rt/bench/fem/` |
| Status | done; sizes above 407,646 unknowns in the browser not run (4 GB cap) |

## Plan
1. New files in `packages/physics/src/gpu/`: device (one per worker, refuses software adapters, notes errors and loss), kernels, conjugate gradients with multigrid, 64 bit cells on the CPU (product, load, stresses), levels from the cells. `packages/rt` stays for Play; physics cannot depend on it without an installation.
2. `elastic/index.ts` asks the new module for the displacement; no answer means the CPU path, unchanged. The reference in Node has no graphics processor and so never takes it.
3. Every kernel gets its counts as numbers, not from the length of a buffer. First suspect for the wrong sparse row product: buffers are padded to 16 bytes, the kernels take the row count from the padded pointer array, and a write past the end lands on the last entry where the driver clamps the index.
4. Curved cells: same kernel family with 14 points and a 64 bit cell matrix on the CPU for the residual, so the answer is that of the engine. If a case does not prove it, curved cells go to the CPU.
5. Stop: size of the correction in displacement and in stress, times the shrink factor of the last round. Reactions also need the balance of forces.
6. Last level: one more level with at most about 250 unknowns in place of the inverse of 780.
7. Batch length from the measured time, target about 15 ms.
8. Check once per device: one cycle on a small built-in body in 64 bit and 32 bit; then every answer by its 64 bit residual.
9. Stress: same numbers, without new arrays per point; what remains is measured and named.
10. Checks of the brief: unit tests, 8 solids and a silicon crystal, Chrome through the page, size ladder, timings.

## Edits in existing files
- `packages/core/src/la/amg-sa.mjs`, `.d.mts`: option `raw` of `buildAMGSA` gives the levels without the cycle. Without it nothing changes.
- `packages/physics/src/common/scalar.ts`: `askedSolver()` (what the study asks of linear solves), `recordSolve()` (a solve that did not go through `SpdSolver`); `rtol: null` in the record when no solve had one.
- `packages/physics/src/elastic/index.ts`: supports are set and checked before the assembly; loads on boundaries in a function of their own (`boundaryLoads`), the map from sides to cells is built only when there are such loads; the displacement comes from `solveOnGpu` or from `onProcessor` (the former code, same arithmetic); 3D stresses from `nodal-stress.ts` (same bits); `nodalStress` and `stressInvariants` exported for the test; the module passes the signal to stop.

New files: `packages/physics/src/gpu/{device,solid-cells,solid-kernels,solid-cg,solid-solve}.ts`, `packages/physics/src/elastic/{on-gpu,nodal-stress}.ts`, tests `gpu-solid.test.ts`, `nodal-stress.test.ts`, `packages/rt/bench/fem/{compare-solid.ts,rows-check.mjs}`, `apps/web/scripts/solid-gpu-check.ts`.

## Log
- 2026-12-31 23:56 PST Brief, study, prototype and engine path read; plan written.
- 2026-12-31 23:59 PST Wrong sparse row product: **cause found, a real fault of the kernel**. `gpu-fem.mjs` rounds every buffer up to 16 bytes and takes the number of rows from `arrayLength(&P) - 1`. When the number of rows is divisible by 4, P has three entries too many while the result has none, so invocations n to n+2 (if the dispatch reaches them) write zeros behind the end of the result. The driver then may discard the write or clamp the index; the software adapter clamps, and the last entry becomes 0. Shown with identity matrices of 61 to 68 rows (`packages/rt/bench/fem/rows-check.mjs`): software adapter wrong only at 68 rows, entry 67 = 0; Apple GPU right at all. 64 rows are right because one group of 64 covers them exactly. The same holds for the gather kernels. New kernels get their counts as numbers.
- Library solids in reach (10 models with a stationary 3D solid; 2 of them are piezoelectric and use another solver): curved cells in 4 of 8 (flexure-gripper 2 %, nafems-le10 21 %, tsv-stress-3d 10 %, copper-via-array 17 %). So curved cells have to be supported, not refused. The engine integrates them with 14 points since 2026-12-26, which the GPU can do with the same points.
- 2027-01-01 00:11 PST Built and tested in Node. Differences CPU against GPU on small models (machine under load, no timings): die-warpage-3d 4,778 unknowns, 127 iterations, 2 corrections, evaluated numbers within 6.8e-11; the same with a silicon crystal 129 iterations, 1.0e-10; tsv-stress-3d 11,986 unknowns, 22 iterations, 1 correction, 2.9e-9; nafems-le10 6,229 unknowns, 32 iterations, 1 correction, 8.7e-10. Largest error of the cycle on the device against 64 bit: 2.6e-6.
- glass-panel-buildup-step (plates 7 um thick, cells 20 mm wide): the multigrid does not converge, on the processor neither (residual 1.5e-4 after 2000 iterations). The GPU gives up after about 100 iterations when the forecast is above 900, and the processor solves with its factor; the note says so.
- Tests cover: loads, heat, a given displacement, reactions, a crystal, curved cells; and the way back to the processor for no device, a device that does not start, one that computes wrongly (found by the check, not asked again), one lost in the middle of the solve, a nearly incompressible material, a chosen direct solver.
- 2027-01-01 00:28 PST Library solids, one run each, other jobs on the machine (not timings), CPU / GPU of the whole run in s, steps + corrections, worst evaluated number: hot-arm-actuator 75,675 unknowns 1.78 / 0.91, 81 + 2, 2.9e-9; flexure-gripper 101,205 1.36 / 0.58, 186 + 2, fields within 1.8e-9 (reactions that are zero by symmetry, 1e-11 N, are rounding on both sides); copper-via-array 34,746 1.62 / 0.77, 107 + 2, 2.1e-9; die-warpage-3d at 0.4 of the size 63,377 12.1 / 1.20, 146 + 2, 2.7e-9; the same with a silicon crystal 12.2 / 1.30, 155 + 2, 2.1e-9; tsv-stress-3d at 0.6 59,213 3.80 / 0.74, 21 + 1, 2.3e-9 (small shear stresses, which hardly count in the body, 3.3e-5 of their own largest value); nafems-le10 at 0.5 45,170 1.18 / 0.37, 37 + 1, 4.7e-9. Memory on the device 9 to 19 MB, 190 to 270 bytes per unknown.
- folding-table-load, 131,371 unknowns: given up after 103 steps (residual 0.90), solved on the processor. Looked into next.
- 2027-01-01 00:52 PST folding-table-load: the early stop was wrong, not the solver. In bending the residual first rises a thousandfold, then falls; the forecast from the start gave up at step 103. Now the last 100 steps are judged, from step 200 on. Without the stop: 508 steps, 3 corrections, factor and solve 1.5 s against 2.0 s with the factor of the processor (single runs on a busy machine).
- 2027-01-01 00:54 PST Memory of the machine is short: every run of this job now gets at most 4 GB (coordinator). The 8 GB size ladder was stopped while it waited; the ladder runs under 4 GB for browser and page server together, larger sizes stay not run. Type check clean; GPU tests 5 of 5 after the new stop rule.
- 2027-01-01 01:06 PST `pnpm check` exit 0 (2.3 GB at the peak). Second comparison, single runs on a busy machine, CPU / GPU of the whole run in s: folding-table-load 131,371 unknowns 2.79 / 1.19, 508 steps + 3 corrections, fields within 1.7e-8; tsv-stress-3d 11,986 0.44 / 0.24, 22 + 1, 2.9e-9; nafems-le10 6,229 0.18 / 0.14, 32 + 1, 1.1e-9; glass-panel-buildup-step given up after 207 steps (0.18 s lost), same numbers from the processor. So 7 library solids and the one with a silicon crystal agree; the eighth library solid, the glass panel, stays on the processor.
- 2027-01-01 02:24 PST **Timing slot 1** (alone on the machine, Apple GPU, Node; CPU and GPU in turn, one warm-up, median of 5). Whole run in ms and its parts assembly + factor or levels + solve + stresses:

| Model | Unknowns | CPU whole run | GPU whole run | CPU parts | GPU parts |
|---|---|---|---|---|---|
| die-warpage-3d | 4,778 | 111 | 113 | 45 + 40 + 1 + 2 | 1 + 14 + 75 + 2 |
| nafems-le10 | 6,229 | 104 | 60 | 32 + 14 + 49 + 3 | 1 + 17 + 38 + 3 |
| tsv-stress-3d | 11,986 | 248 | 126 | 107 + 97 + 2 + 9 | 1 + 27 + 48 + 9 |
| hot-arm-actuator | 75,675 | 1331 | 694 | 472 + 368 + 13 + 33 | 4 + 101 + 142 + 32 |
| flexure-gripper | 101,205 | 1146 | 462 | 328 + 691 + 22 + 43 | 5 + 135 + 254 + 43 |

  The whole run of hot-arm-actuator and tsv-stress-3d holds heat (and current), which stay on the processor. Compact test body (two boxes): 1,848 unknowns 21 / 24, 3,132 50 / 30, 6,798 135 / 53, 9,594 223 / 60, 21,624 780 / 120 ms. First run of a session with the start and check of the device: 9,594 unknowns 272 / 127, 3,132 84 / 83. Limit set to 10,000 unknowns.
- What is left on the GPU way: levels on the processor (about a third of the time of the solid), then the steps themselves; stresses are 4 to 15 %.
- 2027-01-01 02:27 PST **Timing slot 2**, same way (median of 5):

| Model | Unknowns | CPU whole run, ms | GPU whole run, ms | CPU parts | GPU parts |
|---|---|---|---|---|---|
| copper-via-array-surface-stress | 34,746 | 1383 | 571 | 315 + 106 + 662 + 28 | 3 + 81 + 207 + 21 |
| tsv-stress-3d, 0.6 of the size | 59,213 | 3042 | 468 | 518 + 2179 + 35 + 34 | 3 + 88 + 112 + 34 |
| folding-table-load | 131,371 | 2373 | 946 | 428 + 1775 + 41 + 54 | 6 + 190 + 666 + 53 |

  Evaluated numbers within 1.7e-8 (forces of supports against the largest of them). Buffers on the device 9, 12 and 25 MB.
- 2027-01-01 02:29 PST **Through the real page**, installed Chrome without a window, one click on Compute, single runs (not timings): WebGPU works in the solver worker. Seconds from the click to the answer, GPU / imitated adapter (so the processor): hot-arm-actuator 2.31 / 2.88, flexure-gripper 1.06 / 1.65, tsv-stress-3d (11,986 unknowns in the solid) 0.44 / 0.65. Memory of the whole browser at the peak 1.27 / 1.53, 1.27 / 1.74, 1.15 / 1.09 GB. Largest stress and displacement agree within 2e-8. Pictures looked at: hot arm and gripper drawn right, none lost. The imitated adapter is refused with its note.
- Longest gap between two pictures of the page 40 to 60 ms in all runs but the very first, 359 ms: the kernels were compiled for the first time on this computer, one by one (0.63 s more in that run). Now all are compiled at once beside the pictures (`Kit.prepare`); `--cold` of `solid-gpu-check.ts` repeats a first visit.
- A browser without WebGPU could not be had by a switch of Chrome (the two tried did nothing); that way back is covered by the unit test only.
- 2027-01-01 02:38 PST Package tests: core 109 of 109, post 78 of 78, physics 552 of 552 from `geom3d` on and 253 before it (that first part ran at 00:29, before the later edits of today). Not run: `geom3d (c2)`, a heat test that takes more than 3 GB and no solid.
- 2027-01-01 02:56 PST First visit repeated three times with kernels this computer had not compiled (`--cold`, all but the 7 small ones for sums and factors): longest gap between two pictures 43 to 44 ms (was 359), compiling costs about 0.2 s once (was 0.63). tsv-stress-3d, 11,986 unknowns in the solid: 0.65 to 0.86 s from the click on a first visit, 0.44 later, 0.65 on the processor: the limit of 10,000 unknowns fits a first visit too.
- First try of the size ladder gave nothing: the check waited for a counter that the page raises only at the mesh size of the model. Script corrected, run again.
- 2027-01-01 02:58 PST Notice of the coordinator: during one timing run of the GPU study of 2026-12-31 (process 33054) another job ran outside the guard. **No number measured in this log comes from that run.** Timing slots 1 and 2 above are processes 29543 and 91354 of 2027-01-01. The limit of 10,000 unknowns and the speeds rest on these two alone. The study does not record process numbers, so which of its tables came from 33054 is N/A here; its figures (7 to 16 times in the linear solve) gave the direction of the work and are not used as results. Nothing repeated.
- 2027-01-01 03:13 PST `pnpm check` on the final engine code: exit 0. **Sizes in Chrome through the real page**, flexure-gripper on finer meshes, single runs, cap 4 GB for browser, page server and check together:

| Unknowns | Seconds | Steps + corrections | Largest memory of the whole browser, GB | Result |
|---|---|---|---|---|
| 101,205 | 1.06 | 187 + 2 | 1.27 | solved, GPU |
| 219,135 | 1.62 | 225 + 2 | 1.46 | solved, GPU |
| 407,646 | 2.42 | 195 + 2 | 1.74 | solved, GPU |
| next step, size factor 0.51 | N/A | N/A | N/A | stopped by the guard at 4.07 GB in all, no answer |

  Larger sizes and the 7 GB of the brief: not run. What took the memory at the last step was not looked into. Longest gap between two pictures 22 and 39 ms; no picture lost.
- Not checked: results of the evaluation set against the former engine (`check-regression`); browsers other than Chrome; a real device lost in the page (the test replaces the device); stresses on the finer meshes against the processor; for the finer meshes the page showed the mesh, so their result plots were not looked at. One run went past the rule of 10 s outside the guard: the moisture test, 14 s.
