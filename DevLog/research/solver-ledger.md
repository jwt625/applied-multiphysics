# Cost ledger of the library models

Job 0A of DevLog-100. Data: `solver-ledger.jsonl`, one line per model and study. Script: `tools/solver-ledger.ts` (head of the file: commands). Node 24.24.0, 2026-12-31, engine of branch `solver-scale` (0.3.3 + #201).

<!-- notes -->
## How it was measured
- Every study in its own process, so the peak is its own (largest resident memory; macOS may have compressed a part of it). Engine only: no page, no drawing, no evaluations.
- Stages are exclusive: a triangular solve inside an eigenvalue search counts as triangular solve. `assemble` includes patterns and reduced systems, `order` the ordering and the symbolic factor, `precond` the set-up of multigrid, `iterate` the iterations without triangular solves, `eigen` the searches without them (orthogonalization, products, condensed side systems), `rest` what no wrapper covers (for driven solids mostly the matrix at each frequency).
- Times of the ledger come from runs side by side with other agents: good for shares and ranking, not for before and after.
- More than 4 sweep points: first, middle and last one run, scaled to all. More than 4 frequencies in one study: three run together and one alone, the difference is the price of a point. Reduced frequency sweeps and band paths ran in full. Total time is that of one worker; the page solves up to 4 sweep points at once.
- All studies of a model count, also the step study a sweep repeats.

## Profiles of three heavy studies (sampled, side by side with other jobs)
| Study | Total, s | Self time, s |
|---|---:|---|
| fibre-into-silicon-taper / one (3D wave, GMRES) | 35.7 | matrix product 6.4 (em3d/twolevel.ts:39), GMRES vectors 6.1 (la/krylov.mjs:31), Gauss-Seidel sweep 5.9 (em3d/twolevel.ts:29), gradient correction 5.1 (em3d/twolevel.ts:95): all plain JavaScript on 64 bit; WASM 6.2 |
| beam-with-blocks-bands / path (3D sound bands) | 36.5 | orthogonalization 9.9 (common/lanczos.ts:37), plain JavaScript, one vector at a time; WASM 12.9 |
| fibre-vibration-weight / along_width (3D driven solid) | 38.1 | WASM 24.8; absorbing layers assembled anew at each of 9 frequencies 5.1 (coupled/layer.ts:148, :266, coupled/assemble.ts:165) |
<!-- end notes -->

## Where the time goes

- Median study 4.2 s; the 20 longest studies hold 46 % of the time, the 50 longest 70 %. Lists of frequencies, sweeps and band paths with more than one point: 79 %.
- Studies under 2 s (124): mesh 12 %, prepare 19 %, assembly 15 %, ordering 11 %, factor 17 %, triangular solves 7 %. A faster factor does not make the median model 2 times faster.
- Driven 3D electromagnetic waves, 25 studies with the iterative solver (1999 s): iterations 49 %, triangular solves 12 %, factor 14 %, fields and results 11 %, assembly 6 %. 9 with the direct one (230 s): factor 56 %, fields and results 14 %, assembly 12 %, triangular solves 6 %.
- Peak above 1 GB: 74 studies, above 2 GB: 0; median 610 MB (an empty engine takes about 230 MB). Interim: studies that need more than 1.7 GB are not in this count yet, see "not solved".

341 studies of 193 models solved, 20 not; 5188 s in all

| Class | Studies | Time, s | Share, % | mesh | prepare | assemble | order | factor | trisolve | precond | iterate | eigen | solve | post | rest | Most unknowns | Largest peak, MB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3D electromagnetic waves, driven | 34 | 2229 | 43 | 2 | 0 | 7 | 3 | 19 | 12 | 0 | 44 | 0 | 0 | 12 | 2 | 280814 | 1640 |
| 3D solids, eigenvalues | 52 | 739 | 14 | 2 | 1 | 7 | 2 | 22 | 24 | 1 | 0 | 39 | 1 | 1 | 1 | 101205 | 1620 |
| 3D electromagnetic waves, eigenvalues | 26 | 513 | 10 | 2 | 1 | 5 | 2 | 41 | 21 | 0 | 0 | 19 | 0 | 8 | 0 | 152090 | 1849 |
| 3D solids, driven | 16 | 508 | 10 | 1 | 0 | 13 | 1 | 69 | 4 | 0 | 0 | 0 | 0 | 3 | 9 | 91851 | 1729 |
| 3D heat, potentials, diffusion | 25 | 373 | 7 | 11 | 1 | 40 | 6 | 2 | 0 | 4 | 33 | 0 | 0 | 0 | 2 | 217168 | 1500 |
| 2D electromagnetic waves, driven | 34 | 221 | 4 | 11 | 8 | 14 | 13 | 33 | 9 | 0 | 0 | 0 | 0 | 7 | 5 | 313504 | 1038 |
| 2D guided modes | 41 | 169 | 3 | 5 | 4 | 11 | 10 | 19 | 16 | 0 | 0 | 24 | 0 | 3 | 8 | 461530 | 1489 |
| 3D sound, driven | 4 | 129 | 2 | 1 | 1 | 4 | 1 | 81 | 4 | 0 | 0 | 0 | 0 | 7 | 2 | 40913 | 1569 |
| 2D heat, potentials, diffusion | 44 | 65 | 1 | 20 | 11 | 22 | 15 | 21 | 2 | 0 | 0 | 0 | 1 | 5 | 4 | 288304 | 824 |
| 2D solids, driven | 2 | 41 | 1 | 0 | 1 | 12 | 1 | 55 | 4 | 0 | 0 | 0 | 0 | 0 | 27 | 187724 | 1665 |
| 2D electromagnetic waves, eigenvalues | 7 | 40 | 1 | 1 | 2 | 1 | 2 | 3 | 8 | 0 | 0 | 79 | 1 | 1 | 1 | 23789 | 608 |
| 2D solids, eigenvalues | 10 | 36 | 1 | 3 | 6 | 5 | 6 | 6 | 8 | 0 | 0 | 61 | 0 | 1 | 3 | 230570 | 901 |
| 2D heat, potentials, diffusion, eigenvalues | 2 | 23 | 0 | 8 | 5 | 38 | 5 | 2 | 7 | 0 | 0 | 32 | 0 | 0 | 3 | 28759 | 475 |
| 2D sound, driven | 6 | 22 | 0 | 11 | 5 | 25 | 15 | 38 | 2 | 0 | 0 | 0 | 0 | 2 | 2 | 109807 | 667 |
| 2D rubber | 1 | 19 | 0 | 0 | 1 | 59 | 0 | 23 | 7 | 0 | 4 | 0 | 4 | 2 | 0 | 19128 | 444 |
| 3D solids | 8 | 18 | 0 | 10 | 6 | 44 | 11 | 18 | 2 | 0 | 0 | 0 | 0 | 7 | 2 | 144974 | 1235 |
| 2D heat, potentials, diffusion, driven | 8 | 17 | 0 | 39 | 8 | 9 | 6 | 19 | 8 | 0 | 0 | 0 | 3 | 4 | 5 | 33033 | 612 |
| 2D solids | 14 | 13 | 0 | 7 | 16 | 15 | 15 | 12 | 4 | 0 | 0 | 0 | 0 | 12 | 19 | 239026 | 736 |
| 2D semiconductor | 5 | 12 | 0 | 6 | 12 | 16 | 3 | 24 | 12 | 0 | 15 | 0 | 8 | 1 | 4 | 8928 | 298 |
| 2D sound, eigenvalues | 1 | 2.0 | 0 | 8 | 5 | 20 | 10 | 19 | 8 | 0 | 0 | 25 | 0 | 4 | 2 | 111671 | 629 |
| 3D sound, eigenvalues | 1 | 0.18 | 0 | 4 | 62 | 6 | 4 | 8 | 3 | 0 | 0 | 11 | 0 | 0 | 3 | 693 | 237 |
| All | 341 | 5188 | 100 | 3 | 1 | 11 | 4 | 27 | 12 | 0 | 21 | 9 | 0 | 7 | 3 | 461530 | 1849 |

| Model | Time, s | Share, % | Studies | Heaviest study | Class | Unknowns | Entries of L | Points | Factors | Largest stages | Peak, MB |
|---|---:|---:|---:|---|---|---:|---:|---:|---:|---|---:|
| tapered-slot-antenna | 420 | 8 | 2 | spectrum | 3D electromagnetic waves, driven | 190358 | 35303445 | 19 | 17 | iterate 30 %, factor 28 %, post 20 % | 1484 |
| slot-antenna-board | 264 | 5 | 2 | spectrum | 3D electromagnetic waves, driven | 131530 | 27398109 | 13 | 13 | factor 26 %, iterate 23 %, post 21 % | 1501 |
| coax-to-wr10-launcher | 248 | 5 | 3 | spectrum | 3D electromagnetic waves, driven | 130318 | 7756106 | 11 | 11 | iterate 56 %, trisolve 10 %, assemble 9 % | 1018 |
| fibre-into-silicon-taper | 221 | 4 | 3 | tips | 3D electromagnetic waves, driven | 217396 | 14409132 | 4 | 12 | iterate 70 %, trisolve 13 %, factor 5 % | 1306 |
| smooth-pattern-filter | 173 | 3 | 2 | spectrum | 3D electromagnetic waves, driven | 213238 | 24171647 | 41 | 6 | iterate 56 %, trisolve 17 %, factor 15 % | 1504 |
| microstrip-pair-to-wr10 | 170 | 3 | 3 | spectrum | 3D electromagnetic waves, driven | 154370 | 6174577 | 8 | 16 | iterate 71 %, trisolve 8 %, assemble 6 % | 1060 |
| silicon-guide-between-metal-guides | 165 | 3 | 2 | spectrum | 3D electromagnetic waves, driven | 280814 | 14064722 | 6 | 20 | iterate 71 %, trisolve 11 %, factor 6 % | 1640 |
| ln-beam-light-and-motion | 156 | 3 | 5 | light_path | 3D electromagnetic waves, eigenvalues | 30622 | 35204142 | 5 | 23 | eigen 32 %, factor 29 %, trisolve 21 % | 1849 |
| ln-shield-cell-2d | 149 | 3 | 2 | path | 3D solids, eigenvalues | 17301 | 11442181 | 1 | 27 | eigen 52 %, trisolve 31 %, factor 13 % | 1412 |
| ln-block-two-strips | 130 | 3 | 5 | driven | 3D solids, driven | 32268 | 19487434 | 16 | 16 | factor 87 %, mesh 5 %, trisolve 3 % | 1401 |

| Stages at no cost | Library time saved, % | Mean of the saving per study, % | Median speedup of a study |
|---|---:|---:|---:|
| factor | 27 | 21 | 1.19 |
| factor and triangular solves | 40 | 30 | 1.39 |
| assembly | 11 | 14 | 1.12 |
| ordering | 4 | 7 | 1.07 |
| eigen iterations, without their triangular solves | 9 | 11 | 1.00 |
| eigen iterations with their triangular solves | 16 | 17 | 1.00 |
| iterative solves with their set-up | 22 | 7 | 1.00 |
| mesh | 3 | 8 | 1.07 |

not solved: curled-horn-on-board/s: stopped above 1700 MB

not solved: ln-folded-bender/vibration: stopped above 1700 MB

not solved: bow-tie-antenna/s: stopped above 1100 MB

not solved: curled-horn-on-board/spectrum: stopped above 1100 MB

not solved: car-radar-echo/s: stopped above 1100 MB

not solved: fibre-vibration-weight/along_width: stopped above 1700 MB

not solved: bow-tie-antenna/spectrum: stopped above 1700 MB

not solved: half-wave-dipole/spectrum: stopped above 1100 MB

not solved: pixel-pattern-filter/spectrum: stopped above 1100 MB

not solved: thin-nitride-strip-top-oxide/sweep_top: exit 1: Error: em-modes: no guided mode. The highest mode index 1.444169 is not above the cutoff 1.444423 (the index of 'below', the largest at the outer walls): this light fills the space between the outer walls and is not held by the guide

not solved: thin-nitride-strip-substrate-leakage/sweep_box: stopped above 1100 MB

not solved: fan-probe-guide-to-chip-line/one: stopped above 1100 MB

not solved: folding-table-load/sag_study: stopped above 1100 MB

not solved: metal-comb-on-ln-ridge/modes: stopped above 1100 MB

not solved: fan-probe-guide-to-chip-line/end: stopped above 1100 MB

not solved: silicon-guide-vibration-shield/even_m: stopped above 1100 MB

not solved: ln-ridge-on-sapphire-sound/lengths: stopped above 1100 MB

not solved: ln-line-beside-shield/modes: stopped above 1100 MB

not solved: stretched-film-ring-in-tube/spectrum: stopped above 1100 MB

not solved: silicon-guide-vibration-shield/odd_m: stopped above 1100 MB

## Benchmark set

Measured alone on the machine, each run in a new process (code not yet compiled, as at the first Compute of a page). These are the numbers for before and after. Stages in s, each the median of its own runs.

| Model / study | Class | Solver | Unknowns | Entries of L | Runs | Median, s | Smallest to largest, s | Assembly | Ordering | Factor | Triangular solves | Iterations | Eigen | Peak, MB |
|---|---|---|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| flexure-gripper / pull | 3D solids | cholesky | 101205 | 18481131 | 5 | 2.1 | 2.1 to 2.2 | 0.46 | 0.29 | 0.48 | 0.021 | 0.0 | 0.0 | 855 |
| ln-folded-bender / voltage | 3D solids | solid+es: LDL^T (supernodal) + refinement | 144974 | 30577213 | 5 | 4.1 | 4.0 to 4.2 | 2.3 | 0.39 | 0.78 | 0.16 | 0.0 | 0.0 | 1303 |
| slanted-guide-end / one | 2D electromagnetic waves, driven | complex supernodal LDL^T (default front kernel | 171921 | 15365072 | 5 | 3.5 | 3.5 to 3.6 | 0.41 | 0.46 | 1.7 | 0.39 | 0.0 | 0.0 | 858 |
| glass-disc-two-wires / each_point | 2D electromagnetic waves, driven | complex supernodal LDL^T (default front kernel | 134940 | 11392106 | 5 | 2.8 | 2.8 to 2.9 | 0.27 | 0.38 | 1.2 | 0.045 | 0.0 | 0.0 | 733 |
| waveguide-heater-3d / std1 | 3D heat, potentials, diffusion | cholesky | 40250 | 12351206 | 5 | 1.4 | 1.3 to 1.4 | 0.26 | 0.17 | 0.53 | 0.017 | 0.0 | 0.0 | 567 |

## Largest size that solves today

Each step at most twice the unknowns, started only when the peak estimated from the two steps before stayed below the limit of 7.6 GB. Last four steps of each. Times side by side with other jobs. Node, not a browser: one WASM memory holds at most 4 GB there.

| Model | Size factor | Unknowns | Peak, MB | Estimated before, MB | Time, s | Solver that ran | Largest stages |
|---|---:|---:|---:|---:|---:|---|---|
| nafems-le10 / std1, solver of the model | 0.2679 | 273720 | 1455 | 2481 | 9.0 | amg-pcg (rtol 1e-10) | iterate 43 %, assemble 18 %, post 18 % |
| nafems-le10 / std1, solver of the model | 0.2182 | 514298 | 2402 | 2961 | 16.3 | amg-pcg (rtol 1e-10) | iterate 44 %, post 19 %, assemble 18 % |
| nafems-le10 / std1, solver of the model | 0.1786 | 940238 | 2848 | 4888 | 31.9 | amg-pcg (rtol 1e-10) | iterate 46 %, post 19 %, assemble 18 % |
| nafems-le10 / std1, solver of the model | 0.1456 | 1586905 | 3943 | 5796 | 68.8 | amg-pcg (rtol 1e-10) | iterate 49 %, post 23 %, assemble 14 % |
| waveguide-heater-3d / std1, solver amg-pcg | 0.6219 | 150808 | 870 | 1300 | 7.2 | amg-pcg (rtol 1e-10) | iterate 52 %, assemble 29 %, mesh 11 % |
| waveguide-heater-3d / std1, solver amg-pcg | 0.5066 | 207340 | 1129 | 1770 | 11.5 | amg-pcg (rtol 1e-10) | iterate 63 %, assemble 22 %, mesh 9 % |
| waveguide-heater-3d / std1, solver amg-pcg | 0.4127 | 371988 | 1549 | 2298 | 23.5 | amg-pcg (rtol 1e-10) | iterate 61 %, assemble 21 %, mesh 13 % |
| waveguide-heater-3d / std1, solver amg-pcg | 0.3362 | 591948 | 2194 | 3152 | 35.4 | amg-pcg (rtol 1e-10) | iterate 63 %, assemble 23 %, mesh 10 % |
| silicon-guide-widening / one, solver of the model | 1.3 | 69594 | 903 | N/A | 4.4 | complex supernodal LDL^T (nested dissect | factor 47 %, trisolve 17 %, assemble 9 % |
| nafems-le10 / std1, solver direct | 0.7 | 21823 | 551 | N/A | 1.5 | cholesky | factor 36 %, assemble 16 %, prepare 14 % |
| nafems-le10 / std1, solver direct | 0.5872 | 29060 | 744 | 1349 | 2.0 | cholesky | factor 51 %, assemble 11 %, post 10 % |
| nafems-le10 / std1, solver direct | 0.4783 | 64900 | 1321 | 1560 | 8.7 | cholesky | factor 81 %, assemble 6 %, post 5 % |
| nafems-le10 / std1, solver direct | 0.4088 | 90135 | 1823 | 2688 | 12.0 | cholesky | factor 82 %, post 5 %, assemble 5 % |

## Log
- 2026-12-31 21:56 PST `tools/solver-ledger.ts` written and tried on 5 studies (2D solid, 2D and 3D driven waves, two sweeps).
- 2026-12-31 22:03 PST Two faults of the script repaired, affected lines are made again at the end: a study whose physics is not the first of the model got the wrong mesh or materials; long frequency lists were scaled from a run with code not yet compiled (64 s instead of 23 s for 126 points).
- Overhead of the wrappers: none seen (two models, 3.9 and 10.6 s with, 4.2 and 11.4 s without, side by side with other jobs).
- 2026-12-31 23:44 PST First pass through all 361 studies done with a limit of 1.1 to 1.7 GB; second pass for those that were stopped runs.
- 2026-12-31 23:52 PST Interim tables handed over: 341 of 361 studies, 5 of 15 timings, size steps not finished. The rest waits in the queue.
