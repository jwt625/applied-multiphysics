# Factor study: which changes to the sparse direct solver are worth building

| Field | Value |
|---|---|
| Date | 2026-12-31 |
| Job | DevLog-100, wave 0, 0C |
| Machine | Apple M4 Pro (8 fast and 4 slow cores, 24 GB), Node v24.24.0; nothing here was run in a browser |
| Benches | `packages/core/bench/scale/` (engine source unchanged) |

Marks: T = measured in a `timing` slot; L = measured while other jobs ran; S = simulated; E = estimate. Counts (fill, flops, ranks) and errors do not depend on load.
GB at 64 bit: 8 bytes per number for real, 16 for complex matrices. "Factor" = numbers stored in L with the explicit zeros (`nnzLStored`). "Flops" = sum of squared column counts (`sym.flops`), times 4 for complex. "Graph" = nested dissection on the graph of the matrix (`nd.mjs`), parts of 100 unknowns ordered with AMD.

## Result
1. Order: dissection on the graph needs 0.19 to 0.53 times the flops and 0.46 to 0.72 times the memory of AMD on the 3D matrices, and the gain grows with size. It is the largest single gain and changes no result beyond rounding.
2. The coordinate order used for driven 2D waves, eddy currents and heat harmonics is worse than AMD: 2.2 to 3.0 times the flops, 1.75 to 1.9 times the memory. One line per file. Together with the WASM factor instead of the JavaScript one a driven 2D wave is factored 3.5 to 3.9 times faster (L).
3. 32 bit factor: half the memory, 1.5 to 1.8 times faster on 3D. Alone it misses the target of 1e-6 on every matrix. With one or two corrections it reaches it on every matrix away from resonance. Two models stop because Cholesky in 32 bit meets a negative pivot: a fallback is required.
4. Cache blocking alone gives nothing on one core (0.9 to 1.05 in 3D). Fused multiply-add gives 1.4 to 1.6 times, and with 32 bit 1.9 to 2.6 times on whole 3D factors.
5. Threads: separate branches of the tree alone stop at about 1.8 to 2.7 times; with the large fronts split as well 3.3 to 3.5 times on 4 threads and about 5 times on 8.
6. Low rank blocks: at most 1.4 times less memory for the whole factor at the sizes studied, at tolerance 1e-3 to 1e-4. Not now.
7. A compiled library is not worth it: on large fronts the prototype already reaches 71 to 84 % of the peak.

## Log
Plan: (1) capture real matrices with a loader hook, (2) prototypes: dense LDL^T with packed panels, multifrontal driver in 64 and 32 bit, dissection on the graph, (3) answer the seven questions, (4) table of ideas.
- 2026-12-31 21:52 PST capture works; models probed for size.
- 2026-12-31 22:03 PST dense prototype (real and complex, 64 and 32 bit, with and without fused multiply-add) agrees with a plain triple loop on 48 cases; graph dissection runs. The multifrontal prototype agrees with the engine to 4e-15 (solid) and 1e-12 to 1e-11 (waves).
- 2026-12-31 22:12 PST matrices captured. 22:20 PST first part written.
- 2026-12-31 22:20 to 22:28 PST timing runs: fronts, whole factors, peak, threads.
- 2026-12-31 22:33 PST thread simulation repeated with the measured scaling. At 22:36 PST the remaining long runs were stopped (list under "Not checked"). Full tables written 2026-12-31 22:36 PST.

## 1. Ordering (counts; milliseconds L)
"=" means that the order in use is AMD. `order3d.mjs` is the coordinate version.

| Matrix | Model, size factor | n | Factor GB: AMD / in use / graph | Flops (billion): AMD / in use / graph | Largest front: AMD / in use / graph | Stack GB: AMD / in use / graph | `order3d.mjs` flops, relative to AMD | Ordering ms (L): AMD / graph 100 / graph 400 |
|---|---|---|---|---|---|---|---|---|
| solid-a | copper-via-array-surface-stress, 1 | 34,746 | 0.28 / = / 0.20 | 47.9 / = / 23.2 | 3304 / = / 2701 | 0.14 / = / 0.075 | 2.6 | 73 / 561 / 382 |
| solid-a-big | copper-via-array-surface-stress, 0.75 | 85,894 | 1.18 / = / 0.68 | 405 / = / 138 | 6968 / = / 4356 | 0.66 / = / 0.26 | 2.3 | 98 / 1288 / 922 |
| solid-b | glass-panel-buildup-step, 0.5 | 33,794 | 0.23 / = / 0.16 | 35.3 / = / 15.8 | 2575 / = / 2195 | 0.11 / = / 0.045 | 5.5 | 66 / 511 / 354 |
| heat-a | interposer-thermal-3d, 1 | 43,716 | 0.12 / = / 0.079 | 8.7 / = / 3.4 | 1663 / = / 1068 | 0.042 / = / 0.014 | 1.2 | 67 / 1299 / 814 |
| heat-a-big | interposer-thermal-3d, 0.6 | 234,030 | 1.71 / = / 0.90 | 466 / = / 130 | 5740 / = / 3686 | 0.53 / = / 0.15 | 0.89 | 327 / 7205 / 4971 |
| piezo-a | pzt4-cube, 1 | 36,448 | 0.32 / = / 0.23 | 58.2 / = / 30.6 | 3198 / = / 2557 | 0.13 / = / 0.076 | 1.2 | 43 / 438 / 327 |
| piezo-a-big | pzt4-cube, 0.7 | 113,900 | 2.08 / = / 1.22 | 940 / = / 327 | 8846 / = / 6235 | 0.82 / = / 0.36 | 0.70 | 148 / 1367 / 1055 |
| wave-a | half-wave-dipole, 1 | 43,586 | 0.31 / 0.42 / 0.21 | 64.9 / 103 / 27.7 | 1992 / 2776 / 1412 | 0.10 / 0.15 / 0.049 | 6.5 | 30 / 700 / 452 |
| wave-a-big | half-wave-dipole, 0.6 | 196,840 | 3.12 / 3.87 / 1.85 | 2060 / 2946 / 746 | 6060 / 9556 / 4770 | 0.98 / 1.27 / 0.46 | 7.2 | 153 / 3309 / 2197 |
| wave-b | microstrip-pair-to-wr10, 1.6 | 66,322 | 0.37 / 0.31 / 0.25 | 60.0 / 37.5 / 25.0 | 1816 / 1574 / 1170 | 0.15 / 0.067 / 0.033 | 5.5 | 51 / 1040 / 648 |
| wave-b-big | silicon-guide-widening, 1 | 145,272 | 2.11 / 1.05 / 0.97 | 1130 / 245 / 217 | 4898 / 2856 / 2646 | 0.65 / 0.17 / 0.15 | 1.5 | 98 / 2375 / 1618 |
| 2d-wave-a | ring-resonator-bus, 1 | 48,549 | 0.041 / 0.074 / 0.039 | 0.99 / 2.6 / 0.67 | 431 / 544 / 341 | 0.004 / 0.006 / 0.003 | 2.3 | 27 / 667 / 387 |
| 2d-wave-b | si-grating-coupler-2d, 1 | 111,110 | 0.090 / 0.17 / 0.088 | 2.1 / 6.3 / 1.6 | 382 / 605 / 436 | 0.009 / 0.009 / 0.004 | 2.7 | 60 / 1536 / 932 |
| 2d-wave-b-big | si-grating-coupler-2d, 0.5 | 442,999 | 0.46 / 0.81 / 0.42 | 24.1 / 53.4 / 14.5 | 1011 / 1164 / 873 | 0.030 / 0.041 / 0.016 | 2.1 | 336 / 6651 / 4591 |
| 2d-mode-a | tfln-rib-oxide, 1 | 62,977 | 0.030 / = / 0.029 | 0.38 / = / 0.34 | 466 / = / 462 | 0.003 / = / 0.002 | 21.3 | 27 / 560 / 324 |
| 2d-mode-b | leaky-si-wire, 1 | 34,890 | 0.030 / = / 0.030 | 0.62 / = / 0.57 | 383 / = / 332 | 0.004 / = / 0.003 | 4.4 | 14 / 300 / 163 |

- 3D: the graph order pays on every matrix. Against the orders in use it saves more on solids, heat and piezo (AMD today) than on the 3D waves through guides (`cellDissection` is already good there: 0.67 and 0.89 times its flops remain), but on the dipole `cellDissection` is worse than AMD (1.4 to 1.6 times the flops) and the graph order needs a quarter of it.
- 2D: the graph order saves 9 to 40 % of the flops and 0 to 9 % of the memory. Its ordering time in the JavaScript prototype (0.3 to 6.7 s) is longer than the factor itself (0.05 to 0.15 s, T, for the small ones). So 2D stays with AMD.
- `order3d.mjs` loses almost everywhere (up to 7.2 times the flops of AMD in 3D). It wins on two: 0.89 (heat-a-big) and 0.70 (piezo-a-big), and the graph order beats it there too.
- Parts of 400 instead of 100 take about 30 % less ordering time at nearly the same quality, except wave-b (0.62 against 0.42 of the AMD flops).
- Visiting children in the best order saves 0 to 67 % of the stack at no cost.
- The ordering time matters for small 3D models: 0.4 to 1.3 s at 35,000 to 66,000 unknowns. Dissection should start at a size where the saved flops pay for it: about 20 billion flops with AMD on one core (E), and the order must be kept between solves of the same pattern.

## 2. One core (T)
Peak with registers only: 64 bit 31.7 GFlop/s, 55.8 with fused multiply-add; 32 bit 62.8 and 111.8.

Rate of one front, rows x pivots, GFlop/s:

| Front | Today, real 64 | Blocked real: 64 / 64 fused / 32 / 32 fused | Today, complex 64 | JavaScript complex 64 | Blocked complex: 64 / 64 fused / 32 / 32 fused |
|---|---|---|---|---|---|
| 24 x 8 | 1.7 | 1.3 / 1.3 / 1.1 / 1.2 | 4.3 | 3.6 | 3.1 / 3.4 / 3.3 / 3.3 |
| 48 x 16 | 3.2 | 3.6 / 3.8 / 3.9 / 4.1 | 9.9 | 6.8 | 7.8 / 8.8 / 9.5 / 10.2 |
| 100 x 32 | 6.0 | 7.0 / 7.7 / 8.6 / 9.5 | 14.7 | 8.7 | 12.0 / 14.8 / 18.1 / 21.3 |
| 200 x 64 | 10.4 | 12.6 / 14.9 / 16.9 / 20.0 | 21.7 | 10.6 | 18.7 / 26.5 / 29.7 / 38.8 |
| 400 x 200 | 15.8 | 17.7 / 24.4 / 27.8 / 34.5 | 25.0 | 11.8 | 23.1 / 35.8 / 37.7 / 52.1 |
| 800 x 400 | 19.6 | 21.4 / 32.8 / 37.7 / 53.0 | 26.7 | 12.3 | 25.2 / 40.9 / 45.6 / 73.5 |
| 1600 x 800 | 23.6 | 24.3 / 38.5 / 44.6 / 68.8 | 28.1 | 12.4 | 25.9 / 44.4 / 51.0 / 85.5 |
| 3000 x 1200 | 26.5 | 26.3 / 43.8 / 49.7 / 79.9 | 28.7 | N/A | 27.1 / 47.0 / 52.8 / 91.5 |

Whole factor, graph order, ms, median of 5:

| Matrix | Today (WASM) | JavaScript | Blocked 64 | 64 fused | 32 | 32 fused | Joining children, part of the prototype |
|---|---|---|---|---|---|---|---|
| piezo-a | 1346 | N/A | 1331 | 862 | 751 | 518 | 164 to 181 |
| solid-a | 1137 | N/A | 1133 | 748 | 641 | 457 | 150 to 170 |
| heat-a | 269 | N/A | 256 | 186 | 160 | 140 | 71 to 79 |
| wave-a | 1013 | N/A | 1119 | 717 | 648 | 443 | 146 to 148 |
| wave-b | 1108 | 2371 | 1216 | 784 | 722 | 505 | 179 to 184 |
| solid, TSV cell | 69 | N/A | 61 | 45 | 52 | 36 | 21 to 27 |
| 2d-wave-a | 72 | 105 | 88 | 63 | 77 | 65 | 35 to 45 |
| 2d-wave-b | 150 | 233 | 174 | 143 | 149 | 135 | 76 to 84 |
| 2d-mode-a | 76 | N/A | 67 | 56 | 63 | 53 | 31 to 40 |

- Today's kernel is close to the unfused 64 bit peak on large fronts (84 % real, 91 % complex). Blocking becomes useful only together with fused multiply-add, 32 bit or threads.
- The JavaScript factor costs 2.1 times the WASM one on the 3D wave and 1.5 to 1.6 times on 2D waves. It is the default of `makeFactor(null, ...)`.
- Driven 2D waves, both changes together (L, median of 5): ring resonator 275 ms today (JavaScript, coordinate order), 151 with WASM, 79 with WASM and AMD; grating coupler 655, 343, 169. So 3.5 and 3.9 times.
- Joining the children (adding update matrices into the parent, copies) is JavaScript: a third of the 32 bit fused time in 3D, more than half in 2D. A WASM kernel does it 2.2 times faster (L: 0.9 to 1.2 ns per entry today, 0.41 to 0.57 ns in WASM). With it 2D gains about 1.3 to 1.5 times (E).
- Triangular solve today: 2 to 3.7 GFlop/s real, 5 to 9 complex; 13 to 38 ms on the 3D matrices, 2 to 5 % of the factor. Models with many solves per factor (the mode solvers of section 4: 56 to 174 solves) are ruled by it. A 32 bit solve in WASM was not prototyped.
- Fused multiply-add needs the relaxed SIMD instructions of WASM. Which browsers have them was not checked here; the kernel needs the unfused version as fallback. Results differ in rounding between the two.

## 3. Threads (S, from the front times of section 2)
Measured inputs (T). Independent fronts of 1500 rows, 64 bit fused, gain on 2 / 4 / 8 / 12 threads: 2.05 / 3.61 / 5.48 / 6.34 (273 GFlop/s in total on 12); 32 bit fused 1.95 / 3.53 / 5.76 / 6.75 (567 GFlop/s); today's kernel 2.01 / 3.25 / 5.64 / 5.96. Barrier: spinning 0.18 / 0.37 / 1.36 / 1265 microseconds, sleeping 2.4 / 7.3 / 18.8 / 29.1. Spinning on all 12 cores is a trap.
Simulation: gains 2 / 3.6 / 5.5 / 6.3, barrier 20 microseconds, 64 bit fused kernel. The split of a front depends on its size only (tiles of 128) and children are added in a fixed order, so results do not depend on the number of threads.

| Matrix | One thread, ms | Branches only, gain on 2 / 4 / 8 / 12 | Branches and split fronts, gain on 2 / 4 / 8 / 12 | Efficiency of the latter on 4 / 8 / 12 | Work memory, 1 and 8 threads, GB |
|---|---|---|---|---|---|
| solid-a | 720 | 1.57 / 1.75 / 1.54 / 1.54 | 1.97 / 3.46 / 5.05 / 5.69 | 0.87 / 0.63 / 0.47 | 0.12, 0.30 |
| heat-a | 180 | 1.80 / 2.47 / 2.67 / 2.68 | 1.96 / 3.30 / 4.59 / 5.00 | 0.83 / 0.57 / 0.42 | 0.02, 0.09 |
| piezo-a | 855 | 1.57 / 1.80 / 1.75 / 1.75 | 1.98 / 3.49 / 5.11 / 5.79 | 0.87 / 0.64 / 0.48 | 0.13, 0.36 |
| wave-a | 692 | 1.73 / 2.14 / 1.96 / 1.96 | 1.96 / 3.37 / 4.96 / 5.38 | 0.84 / 0.62 / 0.45 | 0.08, 0.27 |
| wave-b | 768 | 1.88 / 2.32 / 2.26 / 2.26 | 1.96 / 3.40 / 4.89 / 5.41 | 0.85 / 0.61 / 0.45 | 0.07, 0.26 |
| 2d-wave-b | 150 | 1.89 / 3.03 / 3.78 / 3.85 | 1.93 / 3.31 / 4.50 / 4.99 | 0.83 / 0.56 / 0.42 | 0.01, 0.03 |
| 2d-mode-a | 52 | 1.86 / 3.00 / 3.53 / 3.53 | 1.89 / 3.19 / 4.28 / 4.44 | 0.80 / 0.54 / 0.37 | 0.00, 0.02 |

- "Branches only" gets no better after 4 threads in 3D. The slight loss from 4 to 8 comes from the model: it applies the lower speed per core of a full machine for the whole run.
- Barrier 5, 20, 50 microseconds on 8 threads: 5.23 / 5.05 / 4.82 (solid-a), 4.73 / 4.28 / 3.75 (2d-mode-a). So 4 to 13 % in 3D and up to 21 % in 2D: barriers do not decide.
- 32 bit fused: 4.4 to 5.2 times on 8 threads, work memory half.
- Extra work memory on 8 threads is 0.07 to 0.23 GB at 64 bit at this size (3D), up to the size of the factor itself; it must count against the memory limit when the number of threads is chosen.
- Limits of the simulation: the gain measured for independent fronts is also used inside a split front; memory traffic between tiles is not modelled.

## 4. 32 bit factor and solve (errors)
Target of the owner (2026-12-31): solution below 1e-6 relative, evaluated numbers within 1e-5 of 64 bit. Error = relative 2-norm against the refined 64 bit answer, right-hand sides of the models, graph order. "Shift" = distance to the nearest eigenvalue of the shifted matrix, relative to it, as in an eigenvalue solve; "model" = the matrix as the model makes it. For complex waves the shifted rows say little.

| Matrix | Shift | Condition | (a) no correction | First correction | (b) after one | After two | Corrections to 1e-6 | GMRES to 1e-6 | (a) and (b) with unit diagonal |
|---|---|---|---|---|---|---|---|---|---|
| solid, TSV cell | model | 5.9e3 | 3.0e-6 | 3.0e-6 | 2.1e-11 | 4.0e-15 | 1 | 2 | 2.2e-6, 1.6e-11 |
| solid, thick disc LE10 | model | 2.3e4 | 7.0e-6 | 7.0e-6 | 3.3e-10 | 7.7e-14 | 1 | 2 | 6.2e-6, 2.9e-10 |
| solid-a-big | model | 1.4e5 | 1.5e-4 | 1.5e-4 | 5.7e-8 | 2.0e-11 | 1 | 2 | 1.6e-4, 5.2e-8 |
| heat-a | model | 1.3e4 | 9.0e-6 | 9.0e-6 | 4.6e-10 | 2.0e-14 | 1 | 2 | 6.8e-6, 2.9e-10 |
| heat-a-big | model | 5.1e4 | 4.3e-5 | 4.3e-5 | 4.3e-9 | 4.4e-13 | 1 | 2 | 2.1e-5, 1.9e-9 |
| wave-b-big | model | 1.2e5 | 4.9e-3 | 4.9e-3 | 4.4e-5 | 9.4e-7 | 2 | 3 | 4.3e-3, 3.5e-5 |
| 2d-wave-a | model | 3.2e5 | 3.6e-4 | 3.6e-4 | 1.2e-7 | 4.9e-11 | 1 | 2 | 3.4e-4, 1.6e-7 |
| 2d-wave-b | model | 1.6e4 | 3.5e-5 | 3.5e-5 | 1.7e-9 | 4.4e-14 | 1 | 2 | 4.3e-5, 8.6e-10 |
| 2d-mode-a | model | 1.9e4 | 8.7e-6 | 8.7e-6 | 3.2e-10 | 2.1e-14 | 1 | 2 | 7.8e-6, 2.5e-10 |
| 2d-mode-b | model | 7.4e5 | 7.9e-5 | 7.9e-5 | 3.2e-8 | 5.1e-12 | 1 | 2 | 2.6e-4, 1.1e-7 |
| 3D wave, silicon guide, size 1.8 | model | 3.8e4 | 2.0e-3 | 2.0e-3 | 1.2e-5 | 1.1e-7 | 2 | 3 | 1.7e-3, 3.3e-5 |
| solid, TSV cell | 0.01 | 5.9e5 | 8.1e-4 | 8.1e-4 | 5.2e-7 | 3.4e-10 | 1 | 2 | 1.0e-5, 1.5e-9 |
| solid, thick disc LE10 | 0.01 | 2.3e6 | 9.9e-4 | 9.9e-4 | 1.0e-6 | 1.0e-9 | 2 | 2 | 2.9e-4, 1.2e-7 |
| heat-a | 0.01 | 1.5e6 | 2.5e-3 | 2.5e-3 | 6.5e-6 | 1.7e-8 | 2 | 3 | 1.9e-3, 4.2e-6 |
| 2d-wave-a | 0.01 | 2.3e5 | 2.8e-4 | 2.8e-4 | 5.1e-8 | 1.7e-11 | 1 | 2 | 2.5e-4, 7.7e-8 |
| 2d-wave-b | 0.01 | 1.5e4 | 7.3e-4 | 7.3e-4 | 1.4e-6 | 8.2e-10 | 2 | 2 | 1.2e-3, 6.9e-7 |
| 2d-mode-a | 0.01 | 2.3e6 | 6.6e-4 | 6.6e-4 | 9.6e-7 | 1.2e-9 | 1 | 3 | 1.2e-3, 1.5e-5 |
| 2d-mode-b | 0.01 | 7.4e7 | 5.1e-2 | 5.1e-2 | 2.6e-3 | 1.4e-4 | 4 | 5 | 2.7e-2, 7.5e-4 |
| 3D wave, silicon guide, size 1.8 | 0.01 | 6.6e4 | 2.3e-4 | 2.3e-4 | 5.0e-8 | 3.9e-11 | 1 | 2 | 2.4e-4, 9.2e-8 |
| solid, TSV cell | 0.0001 | 5.9e7 | 1.0e-2 | 1.0e-2 | 1.0e-4 | 1.0e-6 | 3 | 3 | 1.8e-2, 3.0e-4 |
| solid, thick disc LE10 | 0.0001 | 2.3e8 | 5.5e-2 | 5.5e-2 | 3.1e-3 | 1.7e-4 | 4 | 4 | 5.1e-2, 2.6e-3 |
| heat-a | 0.0001 | 2.0e7 | 3.3e-2 | 3.3e-2 | 1.1e-3 | 4.0e-5 | 4 | 4 | 2.3e-2, 6.0e-4 |
| 2d-wave-a | 0.0001 | 2.3e5 | 4.5e-4 | 4.5e-4 | 2.3e-7 | 1.1e-10 | 1 | 2 | 9.8e-4, 1.3e-6 |
| 2d-wave-b | 0.0001 | 1.5e4 | 4.7e-4 | 4.7e-4 | 2.2e-8 | 2.6e-11 | 1 | 2 | 3.0e-4, 1.1e-8 |
| 2d-mode-a | 0.0001 | 1.2e7 | 3.6e-3 | 3.6e-3 | 3.2e-6 | 2.4e-8 | 2 | 3 | 8.8e-3, 8.6e-5 |
| 2d-mode-b | 0.0001 | 7.4e9 | 6.2e-1 | 6.2e-1 | 3.8e-1 | 2.3e-1 | fails | 11 | 2.7e0, 7.2e0 |
| 3D wave, silicon guide, size 1.8 | 0.0001 | 6.6e4 | 1.3e-4 | 1.3e-4 | 4.4e-8 | 1.5e-11 | 1 | 2 | 1.5e-4, 6.6e-8 |

- (a) Plain 32 bit misses 1e-6 on every matrix (3.0e-6 to 4.9e-3).
- (b) One correction with the residual in 64 bit reaches 1e-6 on the solids, heat, 2D waves and modes measured; the 3D waves through a guide need two.
- (c) The size of the first correction equals the error before it to two digits in every row, also where the corrections fail. It is a reliable test. It says nothing about the error after it: for that a second correction, or the ratio of two, is needed.
- (d) Corrections fail at a shift of 1e-4 of the leaky wire (condition 7e9). The limit is where condition times 6e-8 reaches about 1: the 32 bit factor is then the factor of another matrix. GMRES with that factor still gets there (11 steps), at the price of its vectors.
- (e) Scaling to a unit diagonal changes the error by less than a factor of 3.5 on the matrices of the models, either way. It removes the perturbed pivots of 2d-mode-a near a shift (10 and 5 without, 0 with), but made the worst case worse. Keep it for the pivots, do not expect accuracy from it.
- The order matters for waves: the silicon guide has 1.3e-4 in the order of `cellDissection` and 2e-3 in the graph order.
- Times of section 2 hold for the factor; each correction costs one residual and one solve, together below 10 % of the factor for one right-hand side (E).

Evaluated numbers of whole models (every sparse factor of the run replaced, orders of the engine):

| Model | No correction: worst relative / worst against the largest of its kind | One correction | Until the last correction is below 1e-6 | Solves / corrections |
|---|---|---|---|---|
| tsv-stress-3d | solid.mises_max 1.9e-6 / 1.9e-6 | solid.u_max 1.1e-11 / 1.1e-11 | solid.mises_max 7.4e-15 / 7.4e-15 | 2 / 3 |
| glass-panel-buildup-step | stops: Cholesky: matrix not positive definite | stops: Cholesky: matrix not positive definite | stops: Cholesky: matrix not positive definite | - |
| die-warpage-3d | solid.u_max 1.5e-3 / 1.5e-3 | solid.u_max 1.3e-5 / 1.3e-5 | solid.u_max 4.2e-10 / 4.2e-10 | 2 / 4 |
| bimetal-strip | solid.u_max 2.6e-2 / 2.6e-2 | solid.u_max 1.1e-3 / 1.1e-3 | solid.u_max 3.7e-9 / 3.7e-9 | 2 / 7 |
| chip-warpage-2d | stops: Cholesky: matrix not positive definite | stops: Cholesky: matrix not positive definite | stops: Cholesky: matrix not positive definite | - |
| silicone-layer-well-shrinkage | solid.mises_max 4.0e-3 / 4.0e-3 | solid.mises_max 2.6e-7 / 2.6e-7 | solid.mises_max 3.0e-11 / 3.0e-11 | 2 / 4 |
| waveguide-heater-to | ewg.dneff_1 2.2e-3 / 2.2e-3 | ewg.Ppi_0 4.9e-6 / 4.9e-6 | ewg.teFraction_1 1.1e-7 / 1.2e-9 | 174 / 349 |
| thick-silicon-rib-heater | ewg.teFraction_1 1.3e-4 / 8.8e-5 | ewg.teFraction_1 1.6e-8 / 1.2e-8 | ewg.Ppi_3 9.5e-12 / 9.5e-12 | 69 / 138 |
| cpw-sapphire | C_signal_signal 1.6e-10 / 1.6e-10 | C_signal_signal 3.1e-14 / 3.1e-14 | L_per_m 1.8e-14 / 1.8e-14 | 2 / 4 |
| ring-resonator-bus | P_rest 3.7e9 / 1.7e-1 | P_rest 4.3e8 / 3.2e-4 | P_rest 1.1e3 / 2.2e-7 | 28 / 72 |
| bragg-mirror-ports | P_rest 2.0e9 / 3.7e-1 | P_rest 5.3e5 / 3.2e-2 | P_rest 1.8e2 / 4.6e-6 | 4 / 8 |
| tfln-rib-oxide | teFraction_1 2.7e-5 / 2.0e-6 | teFraction_1 9.7e-8 / 1.1e-8 | teFraction_1 9.7e-8 / 1.1e-8 | 94 / 188 |
| leaky-si-wire | powerW_1 5.4e-4 / 5.4e-4 | powerW_1 1.6e-7 / 1.6e-7 | kappaEff_0 2.2e-7 / 2.2e-7 | 159 / 318 |
| coil-current-crowding | W_m 2.0e-4 / 2.0e-4 | R_coil 8.5e-9 / 8.5e-9 | R_coil 2.2e-13 / 2.2e-13 | 11 / 22 |
| egg-in-changing-water | stops: heat: the solution at 0.00001 Hz is not accurate (relative r | no evaluated number changes | no evaluated number changes | 10 / 19 |
| aln-plate-resonator-six-fingers | solid.f_0 9.0e-6 / 7.5e-6 | N/A | N/A | - |

- No correction: only 3 of the models that ran stay within 1e-5 (tsv-stress-3d, cpw-sapphire, aln-plate-resonator-six-fingers with 9.0e-6). So plain 32 bit cannot be the default.
- One correction is not enough for thin plates (bimetal-strip 1.1e-3, die-warpage-3d 1.3e-5). With "until the last correction is below 1e-6" all numbers that ran are within 1e-5 relative, except small ones of two wave models (11 of 93 in bragg-mirror-ports, 3 of 4,023 in ring-resonator-bus); these are off by at most 4.6e-6 of the largest number of their kind.
- `P_rest` is the remainder of a power balance, about 1e-15 W/m in 64 bit: pure rounding, no meaning in a relative comparison.
- glass-panel-buildup-step and chip-warpage-2d stop: 32 bit Cholesky finds a negative pivot in a positive matrix (thin plates, condition beyond 32 bit). Needed: a second try in 64 bit, or a 32 bit LDL^T kept as preconditioner of GMRES.
- The mode solver of waveguide-heater-to needs 631 solves instead of 56 to 174 when nothing is corrected: the eigenvalue iteration cannot reach its tolerance.
- aln-plate-resonator-six-fingers needs 4,170 solves; its runs with corrections were stopped because they held up the machine. Whole 3D wave models were not run this way.
- nafems-le10 and silicon-comb-pull use no direct factor and say nothing here.

## 5. Low rank blocks (counts)
The 5 largest fronts of each matrix, graph order. Memory and work left, 1 = full; work includes the compression (E from ranks).

| Matrix | Block | 1e-4 memory / work | 1e-6 memory / work | 1e-8 memory / work | 1e-10 memory / work |
|---|---|---|---|---|---|
| solid-a | 128 | 0.46 to 0.66 / 0.30 to 0.55 | 0.67 to 0.90 / 0.58 to 0.95 | 0.81 to 0.98 / 0.83 to 1.14 | 0.92 to 1.00 / 1.04 to 1.21 |
| solid-a | 256 | 0.53 to 0.76 / 0.42 to 0.79 | 0.73 to 0.94 / 0.77 to 1.16 | 0.86 to 1.00 / 1.03 to 1.36 | 0.94 to 1.00 / 1.24 to 1.43 |
| solid-a-big | 256 | 0.36 to 0.55 / 0.19 to 0.41 | 0.53 to 0.80 / 0.37 to 0.80 | 0.67 to 0.97 / 0.58 to 1.13 | 0.80 to 1.00 / 0.81 to 1.25 |
| solid-b | 128 | 0.24 to 0.45 / 0.11 to 0.31 | 0.38 to 0.60 / 0.23 to 0.51 | 0.55 to 0.72 / 0.42 to 0.71 | 0.67 to 0.84 / 0.58 to 0.91 |
| solid-b | 256 | 0.38 to 0.61 / 0.24 to 0.68 | 0.53 to 0.76 / 0.44 to 0.94 | 0.64 to 0.85 / 0.61 to 1.14 | 0.73 to 0.91 / 0.77 to 1.31 |
| heat-a | 128 | 0.17 to 0.30 / 0.07 to 0.18 | 0.24 to 0.41 / 0.13 to 0.32 | 0.32 to 0.54 / 0.22 to 0.52 | 0.39 to 0.65 / 0.32 to 0.71 |
| heat-a | 256 | 0.26 to 0.54 / 0.18 to 0.49 | 0.36 to 0.64 / 0.30 to 0.67 | 0.45 to 0.72 / 0.46 to 0.85 | 0.55 to 0.81 / 0.61 to 1.03 |
| piezo-a | 128 | 0.61 to 0.82 / 0.48 to 0.81 | 0.89 to 0.96 / 0.93 to 1.12 | 0.96 to 1.00 / 1.10 to 1.22 | 0.98 to 1.00 / 1.15 to 1.24 |
| piezo-a | 256 | 0.69 to 0.98 / 0.66 to 1.24 | 0.93 to 1.00 / 1.12 to 1.38 | 0.97 to 1.00 / 1.27 to 1.42 | 0.98 to 1.00 / 1.31 to 1.44 |
| wave-a | 128 | 0.49 to 0.81 / 0.36 to 0.87 | 0.68 to 0.96 / 0.65 to 1.20 | 0.81 to 1.00 / 0.91 to 1.33 | 0.91 to 1.00 / 1.13 to 1.37 |
| wave-a | 256 | 0.54 to 0.92 / 0.48 to 1.22 | 0.72 to 0.98 / 0.82 to 1.45 | 0.83 to 1.00 / 1.08 to 1.55 | 0.92 to 1.00 / 1.32 to 1.64 |
| wave-b | 128 | 0.32 to 0.64 / 0.18 to 0.58 | 0.45 to 0.91 / 0.34 to 1.09 | 0.58 to 1.00 / 0.53 to 1.36 | 0.72 to 1.00 / 0.76 to 1.42 |
| wave-b | 256 | 0.41 to 0.84 / 0.32 to 0.98 | 0.52 to 0.99 / 0.52 to 1.48 | 0.63 to 1.00 / 0.71 to 1.69 | 0.74 to 1.00 / 0.95 to 1.78 |

Whole factor when all fronts with 256 or more pivots are compressed, and its use as a solver:

| Matrix | Memory of the whole factor left at 1e-6 / 1e-4 / 1e-3 | Error without correction at 1e-4, after one | At 1e-3, steps of GMRES to 1e-6 |
|---|---|---|---|
| solid-a | 0.91 / 0.79 / 0.72 | 2.0e-4, 1.3e-6 | 4 |
| solid-a-big | 0.83 / 0.70 / N/A | 1.5e-3, 9.6e-6 | N/A |
| solid-b (thin) | 0.82 / 0.77 / 0.73 | 0.2, diverges | fails |
| heat-a | 0.85 / 0.83 / 0.82 | 3.3e-4, 2.1e-7 | 3 |
| piezo-a | 0.95 / 0.84 / 0.75 | 7.7e-5, 2.2e-7 | 3 |
| wave-a | 0.95 / 0.89 / 0.86 | 3.0e-3, 3.6e-6 | 4 |
| wave-b | 0.92 / 0.88 / 0.86 | 2.1e-4, 2.4e-7 | 3 |

- Solids and waves are alike in the single front; heat and the thin plate compress best, piezo worst. 1e-8 and 1e-10 mostly cost more work than they save.
- Blocks of 128 are better than 256 on all fronts where both were tried (776 to 2,799 rows).
- Only the large fronts compress, and they hold 20 to 54 % of the factor at these sizes. The gain grows with size (solid-a 1.27, solid-a-big 1.42 times at 1e-4).
- The thin plate shows the danger: at 1e-4 the factor is useless even as a preconditioner.

## 6. Memory during the factor (counts, MB at 64 bit, orders in use)

| Matrix | Pattern | Values | Symbolic | L stored (exact) | Front | Stack needed | Stack held by Cholesky | At the moment it doubles | L / front / stack with the graph order |
|---|---|---|---|---|---|---|---|---|---|
| solid-a | 10.8 | 21.4 | 13.1 | 281 (219) | 87 | 135 | 213 | 319 | 203 / 51 / 70 |
| heat-a | 4.7 | 9 | 7.4 | 118 (95) | 22 | 42 | 67 | 101 | 82 / 11 / 14 |
| piezo-a | 15.1 | 29.9 | 17.5 | 325 (262) | 82 | 130 | not used | not used | 245 / 63 / 69 |
| wave-a | 7.3 | 28.4 | 9.8 | 423 (329) | 123 | 147 | not used | not used | 209 / 35 / 40 |
| wave-b | 10.4 | 40.7 | 14.1 | 313 (257) | 40 | 67 | not used | not used | 266 / 33 / 33 |
| 2d-wave-a | 2.5 | 9.3 | 4.7 | 74 (59) | 4.7 | 6 | not used | not used | 39 / 1.9 / 3.1 |
| 2d-wave-b | 5.6 | 20.6 | 10.5 | 171 (137) | 5.9 | 9.4 | not used | not used | 89 / 2.7 / 3.2 |

The graph column of this table uses parts of 200 and sorted children.
Today solid-a holds 281 + 87 + 319 = 687 MB at its worst moment. The least needed with the same order is the exact factor, half the stack (one triangle) and no separate front: about 219 + 68 = 287 MB (E); with the graph order about 162 + 35 = 197 MB (E); in 32 bit about 99 MB (E).

What can go, by file:
- `la/sparse.mjs` `factorNumeric`: the stack starts at 1,024 numbers and doubles with a copy, old and new alive together; `updateStackSize` (`la/ldlt.mjs`) knows the size beforehand. Saves 184 MB of 687 on solid-a.
- The same stack stays in `num.work` after the factor, and the front stays in the memory of the kernel, which never shrinks (`front-real.mjs`). Both can be freed or lent before the solve.
- `ComplexSupernodalLDLT` (`la/ldlt.mjs`, constructor): `Fr` and `Fi` live as long as the factor; 123 MB on wave-a.
- Update matrices and fronts are full squares; only one triangle is used.
- The pivot columns of a front could be made directly in L; the front then holds only the update part.
- L stores the upper part of each diagonal block and joined zeros: 1.2 to 1.3 times the exact count.
- `lowerI` and `lowerSrc` repeat the pattern (7 to 15 MB on piezo-a, wave-a and wave-b); they are needed only while assembling.

## 7. A compiled library
On fronts of 3,000 rows the prototype reaches 78 to 84 % of the fused 64 bit peak and 71 to 82 % of the 32 bit one. A library compiled to WASM has the same peak, so at most 1.2 to 1.4 times more there, below the factor 2 asked for. For whole factors the distance to the peak is larger (32 bit fused: 53 to 59 of 112 GFlop/s on the 3D solids and waves), but it is lost in joining children and in small fronts, which a WASM join addresses. No library.

## Ideas, gains and order of building
Gains are against today on one core, alone, not multiplied. Files without a folder are in `packages/core/src/la/`.

| Order | Idea | Gain in time | Gain in memory | Effort, files | Risk |
|---|---|---|---|---|---|
| 1 | AMD instead of coordinates for driven 2D waves, eddy currents, heat harmonics, the equation interface | 1.9 to 2.0 with WASM, 2.2 to 2.4 with JavaScript on two 2D waves (L); flops 2.2 to 3.0 times fewer; the other three not measured | factor 1.75 to 1.9 times smaller | four lines: `physics/src/wave2d/kernel.ts:215`, `heat/harmonic.ts:111`, `magnetostatics/eddy.ts:316`, `equation/index.ts:68` | low; rounding changes |
| 1 | WASM instead of JavaScript as default of `makeFactor` | 1.5 to 1.6 in 2D, 2.1 in 3D (T); with the row above 3.5 to 3.9 on 2D waves (L) | none | `ldlt-select.mjs` (`DEFAULT_FACTOR`) | low; falls back without SIMD |
| 2 | Dissection on the graph for 3D | flops 1.9 to 2.5 times fewer at 35,000 to 66,000 unknowns, 2.8 to 5.2 at 86,000 to 234,000 (against AMD); against `cellDissection` 1.1 to 3.9 | factor 1.4 to 2.2 times smaller, stack 1.7 to 4.5 | new module from `nd.mjs`, `sparse.mjs` `analyze`, `physics/src/em3d/{solver,index,bloch}.ts` | low; ordering 0.4 to 7 s in the prototype, needs tuning and a lower size limit; 32 bit error of waves can rise |
| 3 | Memory: stack sized once, freed after use, one triangle, pivot columns in place | small (fewer copies; not measured) | solid-a 687 to about 290 MB at the worst moment (E) | `sparse.mjs`, `ldlt.mjs`, `ldlt-blocked.mjs`, `ldlt-wasm.mjs`, `front-real.mjs` | medium; touches every factor |
| 4 | 32 bit factor, corrected until the last correction is below 1e-6, fallback to 64 bit | 1.7 to 1.8 on 3D solids, piezo and heat, 1.5 to 1.6 on 3D waves, none in 2D (T) | 2 times | real and complex kernels, `ldlt*.mjs`, `sparse.mjs`, a common solve with residual | medium; negative pivots, resonances, thin plates |
| 5 | Blocked kernel with fused multiply-add | 64 bit 1.4 to 1.6, 32 bit 1.9 to 2.6 on 3D (T) | none | new kernel from `dense.mjs`, `front-real.mjs`, the complex front | medium; two kernels (with and without fused), browser support not checked |
| 5 | Joining children in WASM | 1.1 to 1.2 in 3D (heat up to 1.4), 1.3 to 1.5 in 2D (E) | none | `ldlt*.mjs`, `sparse.mjs`, new kernel from `join.mjs` | low |
| 6 | Threads: branches and split fronts | 3.2 to 3.5 on 4, 4.3 to 5.1 on 8 (S) | costs 2.5 to 4.5 times the work memory on 8 | shared memory, pool, scheduler, all kernels | high; page must be isolated for shared memory, deadlocks, tests |
| later | Low rank at 1e-4 as preconditioner for very large solids and heat | not measured; large fronts need 0.07 to 0.55 of the work with blocks of 128 | 1.1 to 1.4, growing with size | large: new front format, solve | high; fails on thin plates |
| no | Cache blocking alone, one core, 64 bit | 0.9 to 1.05 (T) | none | | |
| no | Threads on separate branches only | at most 2.7 in 3D (S) | costs up to 4.5 times the work memory | | |
| no | `order3d.mjs` | 1.2 to 7.2 times more flops than AMD on 9 of 11 3D matrices | worse | | |
| no | Graph dissection in 2D | 1.1 to 1.7 fewer flops, ordering longer than the factor | 0 to 9 % | | |
| no | Low rank at 1e-6 and tighter as a solver | little or a loss | 1.05 to 1.2 | | |
| no | Plain 32 bit without correction | as 4 | as 4 | | misses the target on all matrices |
| no | Compiled library | at most 1.2 to 1.4 on large fronts | none | | |

Together for solid-a (E, from the rows above, 8 threads, 32 bit, graph order, blocked fused kernel): flops 2.1 times fewer, kernel 2.5 times, threads 5 times, about 25 times faster than today, at a little more than a third of the factor memory. This product has not been measured.

## Not checked
- Browsers: all numbers are from Node. Relaxed SIMD and shared memory in Firefox and Safari: N/A here.
- Threads are simulated, not built; the triangular solve on threads was not studied.
- Triangular solve in 32 bit WASM; the gain of AMD in eddy currents, heat harmonics and the equation interface.
- Planned but without a result here (stopped so that other jobs could run, or still waiting): ordering of solid-b-big; 32 bit error of solid-a; 32 bit error of solid-b; 32 bit error of piezo-a; 32 bit error of piezo-a-big; 32 bit error of wave-a; 32 bit error of wave-a-big; 32 bit error of wave-b; low rank of heat-a-big; low rank of piezo-a-big; low rank of wave-b-big.

## How to repeat
Matrices are captured, not stored in the repository: `node packages/core/bench/scale/capture.mjs --sim <name> --h <size factor> --out <file>` (3D waves with `--solver direct`). Then `order.mjs`, `single.mjs`, `lowrank.mjs <file> --solve 1e-6,1e-4,1e-3`, `whole.mjs <file> --runs 5 --save <json>`, `rates.mjs --part peak|fronts`, `threads.mjs`, `join.mjs`, `numbers.mjs --sims <names>`, `simulate.mjs <json> --kind b64f --sums 1,2,3.6,5.5,6.3 --slow 0.2 --barrier 20`, all with `node --no-warnings --max-old-space-size=1536` through `tools/slot.ts`.
