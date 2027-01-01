# Audit of the faster frequency sweeps of driven 3D waves (2027-01-01)

Independent audit of branch `solver-waves`, 02:20 to 05:00 PST, against main 2c85e36e (release 0.3.6). First part on head f596d945, second part on 9032f852 (reduced sweep). Each result names its head. Nothing was changed in the branch.

**Verdict: not ready to release. Every sweep that hands on its solver gave right results. Two memory faults are blockers, and one fault in the reduced sweep must be repaired.**

## Blockers
1. **A sweep in the page takes more memory than before, with one worker.** f596d945, real build, `curled-horn-on-board`, 9 points: peak of the page process 2882 MiB, on main 2165 MiB (limit 2 GB; main is above it too). One frequency alone: 2100 MiB. Likely cause, from reading and counting: `SweepStore.solverOf` (`packages/physics/src/em3d/keep.ts:28-31`) makes a new solver whenever a higher frequency has more cells with few per wavelength than the one before. The old WebAssembly memory is then still there until garbage is collected. Solvers built in one rising sweep, counted with the wavelength in air (a lower bound): curled horn 4, slot antenna 3, bow-tie 3, six other models 1. Repair: build the solver for the highest frequency of the sweep, so that one serves all points (the caller knows the values), and measure this model again.
2. **`footprint()` promises too little** (`packages/physics/src/em3d/solver.ts:260`; same formula on both heads). It decides in `apps/web/src/lib/engine/pool.ts:61` whether a second worker starts. Estimate against the measured peak of one Node process (Node itself included), f596d945, MB: launcher 689 / 1080, round flat guide 689 / 991, slot 900 / 1393, bow-tie 1287 to 1349 / 1897, tapered slot 943 to 1165 / 1901, tube 1149 / 1374, dipole 1027 / 1132. Left out, by reading:
   - the stack of update matrices, 16 bytes times `updateStackSize(sym)`, kept over the sweep (`keepWork`, `packages/core/src/la/ldlt.mjs:682`); probably the largest part
   - vectors of GMRES that do not fit into the idle arrays: up to 51 pairs, 16 bytes per unknown each
   - the matrix of the gradients, and seven work vectors in the arena (`twolevel.ts`)
   - products of the kept fields beyond 20 fields (up to 40 are kept), and the products of the frequency before, until garbage is collected
   - a solver that was replaced (blocker 1): WebAssembly memory never shrinks
   - patterns of the first analysis, fields and far field of the result, and its copy on the way to the page; the page has a fixed 0.3 GB for its own copies
   - the estimate is sent before the first factorisation and is not corrected by what was really taken
   Repair: add these parts, or allow the second worker only where the measurement in the page stays below 2 GB.
   In the page with two workers (f596d945) four sweeps stayed below 2 GB (1907 MiB): round flat guide 1601 to 1638 MiB, launcher 1755, microstrip pair 1755, and round flat guide with Stop and Compute at once 1764 (three workers for up to half a second). The joining agent measures further models.

## To repair before the release: fields of frequencies solved in full (9032f852)
`ReducedSweep.hold` (`reduced.ts:110`, called in `reduced.ts:125` and `driven.ts:255`) keeps, for a frequency solved in full, the combination that the small system gives, not the solved field. This one is never checked. Tapered slot antenna, 19 frequencies from 4.0 to 4.9 GHz, cells 1.15 times as large: at 4.1 GHz the solved field has a residual of 9.1e-7, the kept one 2.3e-5, above the limit of 1e-5. Power through the open faces is off by 7.7e-5 W of 1 W, more than in any combined frequency. Repair, tried in a copy: give `hold` the solved fields x and keep y = Q^H x with p = V^T x. Residual then 9.1e-7, power within 8.4e-8 W. On the published frequencies of the library models the fault is small: powers within 1.5e-6 W.

## Right results
| What | Head | Largest difference from each frequency alone on main |
|---|---|---|
| 3 synthetic models (sharp resonance, lossy filling, two-mode guide with lossy wall and two sources), direct and iterative, unsorted, repeated and far-apart frequencies | f596d945 | S 1.6e-12 direct, 6.7e-7 iterative |
| 11 library models on coarse meshes, 6 on library meshes, incl. plane wave and matched layer | f596d945 | S 4.1e-7; fields about 2e-6, one 5.9e-5 (dipole at 0.9 GHz; main has 1.5e-5 there) |
| 350 pairs of model and parameter for `frequency-only.ts` | f596d945 | 0 wrong, 2 over-cautious |
| `smooth-pattern-filter`, 9 combined frequencies | 9032f852 | S 8.9e-8, power 3.5e-7 W |
| `pixel-pattern-filter`, 7 combined, 1 full | 9032f852 | S 1.8e-7, power 4.7e-7 W |
| `coupled-coplanar-resonator-filter`, all 16 | 9032f852 | S 3.0e-10, power 2.4e-10 W |
| `tapered-slot-antenna`, 7 of 19 (all solved in full) | 9032f852 | S 1.8e-7, power 1.5e-6 W, gain 2.4e-6 |
| `tapered-slot-antenna`, 8 combined of a dense sweep | 9032f852 | S 2.2e-7, power 1.7e-5 W, gain 1.2e-5 |

- Convergence: GMRES on 11 matrices never reported a false one. After Stop or an error in assembly, factor or solve, the next points were right (f596d945).
- Order and repeat: the same run repeats bit by bit; another order moves S by 6.3e-7 or less (f596d945).
- `hold`: no held field changed when the basis grew, with one and two ports, in 19 sweeps. After Stop during the check (12 cases, with and without a store) the next run agrees within 1.9e-7 (9032f852).

## The limit 1e-5 and its comment
- Sound: errors of combined powers and gain stayed at 1.7e-5 or less. The argument in the comment (S second order, powers first order) holds for parts that only take up power.
- The stated factors are too small. In the dense sweep of the tapered slot antenna, error over residual is 1.7 to 4.1 for powers and 1.3 to 1.9 for gain; the comment in `reduced.ts` says at most 1.2 and 1.6. Write "a few 1e-5".
- Two-gap test: its list went from 7 to 13 frequencies. With 7, now all 7 are solved in full, before 5. Without the check S was within 9.7e-8 and powers within 6.5e-6 W, so the rule is stricter than needed there, at 0.3 s. With 13 and 41 frequencies 7 are solved in full instead of 5.

## Time
| Model, all frequencies | main | branch | Head |
|---|---|---|---|
| half-wave dipole, 5 points, one process | 35.6 s | 12.5 s | f596d945 |
| coax to rectangular waveguide, 5 points, one process | 61.0 s | 27.3 s | f596d945 |
| coax to round flat guide, 9 points, page, two workers | 61.2 s | 12.3 s | f596d945 |
| tapered slot antenna | 388 s | 198 s | 9032f852 |
| smooth pattern filter | 125 s | 98 s | 9032f852 |
| pixel pattern filter | 147 s | 88 s | 9032f852 |
| coplanar resonator filter | 12.6 s | 15.5 s (one more solved in full) | 9032f852 |

The first three ran alone on the machine, the others beside other work.

## Level "Largest gain, as power" of the tapered slot antenna
Unchanged: 3 frequencies within 1 %, 7 within 10 %, level "within 10 %". Solved again on 9032f852 with the saved setup of the comparison; the gain moves by 6e-7 or less. That comparison had solved every frequency alone, so the fault never reached it. The open point in the lane log can be closed.

## Changelog
- Reproduced: every value of the tapered slot antenna at 4.5 and 5 GHz, 19 of 19 frequencies, 388 s before (198 s now; the entry says 209). The factors 1.8 to 3.6 follow from the stated seconds.
- Filters "0.0002 W or less": 2.1e-4 W measured at 28.5 and 29 GHz; write "about 0.0002 W".
- The line about the second worker depends on blocker 2.
- Not repeated: the seconds of the bow-tie, tube, slot and coplanar line.

## Gates
| Gate | f596d945 | 9032f852 |
|---|---|---|
| core, spec | 113, 77 pass | 113, 77 pass |
| web | exit 0 | 704 pass |
| physics, 3D waves | 106 pass | 82 pass (17 files) |
| physics, all other files | not run | 721 pass (96 files) |
| `pnpm check`, build | exit 0 | exit 0 |

- Evaluation cases with 3D waves, f596d945 against main: 17 of WO, RF and LIB. 16 identical; LIB-26 differs in the residual of the solver only (4.81e-13 and 4.85e-13). No measured case and no paper of the regression set uses 3D driven waves.
- Real browser, f596d945: 10 runs of 6 models at 1440 and 390 px: progress, Stop, Compute again (also at once), edit during a sweep. Every point in its row, no page error, no sideways scroll. After an edit during a sweep the plot is empty and asks for Compute, as on main.
- Real browser, 9032f852: smooth pattern filter at 1440 px and coplanar resonator filter at 390 px: all 41 and 16 points, no error, 1536 and 1519 MiB.

## Not checked
- Sweeps on 9032f852 that hand on their solver between points: only f596d945; the files for them did not change, apart from `driven.ts`.
- Two workers with the largest models: left to the joining agent.
- The cause of blocker 1 was read and counted, not proven by a repaired run.
- Phones and browsers other than Chromium.
