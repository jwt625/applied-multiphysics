# GPU study: WebGPU for the finite element solver

| Field | Value |
|---|---|
| Date | 2026-12-31 |
| Job | 0D of DevLog-100 (study only, no change to engine source) |
| Code | `packages/rt/bench/fem/` |
| Status | finished |

Marks: T = measured in a `timing` slot, median of at least 5 runs, [smallest-largest]; L = measured while other jobs ran; E = estimate. Errors, iterations and bytes do not depend on load. Machine: Apple M4 Pro (16-core GPU, 24 GB), Chrome 159 headless, Node v24.24.0. The adapter is the real GPU (apple, metal-3, no fallback). Nothing here was run on another GPU or browser.

## Decisions
| Use | Decision | Pays from | Gain of the kernel | Gain of the whole solve |
|---|---|---|---|---|
| Solids with tet10: multigrid CG, product from the cells, whole cycle on the GPU, one or two 64 bit corrections on the CPU | **Build** | below 47,000 unknowns (smallest size measured; lower limit not measured) | 34 to 78 times (WASM product) | linear solve at the same error 7 to 14 times at 50,000 and 11 to 16 times at 330,000 unknowns (T); assembly to stresses about 2.6 times at 320,785 (E, section 3) |
| The same with the matrix stored on the GPU | Do not build | - | 9 to 15 times | product 3 to 5 times slower than from the cells, 6 times the memory, and the rounding of the matrix spoils the answer (section 4) |
| Coarse levels on the CPU | Do not build | - | - | 134 ms against 39 ms at 49,790 unknowns: each step waits for a round trip |
| Dense fronts of the direct solver | Do not build now | one front with transfers: about 1,000 rows against one core, 2,000 to 4,000 against 8 threads in 32 bit | up to 1058 GFlop/s real, 1872 complex | none at 50,000 unknowns; at 330,000 to 360,000 1.1 to 1.7 times over 8 threads with transfers, 1.35 to 2.6 times if the top of the tree stays on the GPU (E) |
| Edge elements of order 2, product from the cells | Later, only as part of the two-level wave solver | product: below 46,000 unknowns | 24 to 27 times today's JavaScript product, 14 times less memory | not measured: N/A. The direct coarse solve stays on the CPU |

Order of work that follows: graph order, 32 bit factor and threads (factor study) for the direct solver; GPU for solids; fronts on the GPU only if models above 300,000 unknowns still need a direct factor after that.

## 1. Dense fronts (T)
Update F -= L W^T, lower half, m/2 pivots and m/2 trailing rows. "With transfers" includes upload, download and mapping.

| Front m | Real, on the GPU: ms, GFlop/s | Real, with transfers | Complex, on the GPU | Complex, with transfers | One core today, GFlop/s | One core 32 bit fused, GFlop/s |
|---|---|---|---|---|---|---|
| 256 | 0.38, 6 | 0.82, 3 | 0.44, 19 | 0.97, 9 | N/A | N/A |
| 512 | 0.48, 35 | 1.15, 15 | 0.65, 102 | 1.15, 58 | 23 | 42 |
| 1024 | 0.82, 164 | 1.87, 72 | 2.2, 244 | 4.7, 114 | 25 | 53 |
| 2048 | 3.5, 306 | 4.3, 249 | 4.0, 1072 | 8.2, 526 | 21 | 62 |
| 4096 | 8.1, 1058 | 15.9, 540 | 18.4, 1872 | 37.2, 924 | N/A | N/A |

Transfers, up / down in ms: 4 B 0.04 / 0.16; 64 KB 0.06 / 0.16; 1 MB 0.32 / 0.22; 16 MB 2.6 / 0.89; 64 MB 9.0 / 3.2.

Front factored on the GPU in panels of 32, rows/pivots, ms (today's engine on one core): 256/128 2.7 (0.6); 512/256 5.1 (2.1); 1024/512 3.7 (14.0); 2048/1024 10.6 (116); 2048/2048 9.9 (139); 4096/2048 19.5, 1027 GFlop/s. About 0.3 ms per 32 pivots is waiting, so small fronts lose. Largest entry error 3e-7.

Whole factor from the front sizes (E; graph order, rates above, 8 threads = 32 bit fused times 5.05 from the factor study; assembly of children, memory and transfer of the finished factor not included):

| Model | Unknowns | Largest front | Seconds: one core today / 8 threads 32 bit / plus GPU with transfers / plus GPU, top kept there |
|---|---|---|---|
| die-warpage-3d | 49,790 | 2,860 | 1.86 / 0.13 / 0.13 / 0.13 |
| tsv-stress-3d | 47,446 | 1,757 | 0.80 / 0.06 / 0.06 / 0.06 |
| half-wave-dipole, complex | 46,358 | 1,464 | 1.19 / 0.09 / 0.09 / 0.09 |
| die-warpage-3d | 334,812 | 11,077 | 92.9 / 6.1 / 4.6 / 3.3 |
| tsv-stress-3d | 320,785 | 6,941 | 32.4 / 2.2 / 2.0 / 1.6 |
| microwave-oven-box, complex | 363,776 | 8,608 | 107 / 6.8 / 4.0 / 2.6 |

## 2. Product of a tet10 solid (T)
ms; bytes per unknown. "Cells" computes the stiffness from corner gradients, exact on straight cells; results are collected per node in a second pass. Coloring needs no result buffer, but 40 passes.

| Model | Unknowns | WASM 64 bit | JavaScript 64 bit | GPU stored 3x3 blocks | GPU cells, gather | GPU cells, coloring |
|---|---|---|---|---|---|---|
| die-warpage-3d | 49,790 | 1.64; 958 | 2.68 | 0.193; 367 | 0.036; 58 | 0.316; 20 |
| tsv-stress-3d | 47,446 | 2.17; 893 | 2.58 | 0.186; 385 | 0.064; 60 | 0.54; 21 |
| die-warpage-3d | 334,812 | 11.5; 997 | 19.7 | 0.79; 375 | 0.147 [0.144-0.166]; 60 | 0.43; 21 |
| tsv-stress-3d | 320,785 | 10.5; 957 | 17.0 | 0.80; 385 | 0.147; 61 | 0.44; 21 |

GPU products differ from the 64 bit product by about 1e-7. Gather is the choice: fastest, and 60 bytes are no limit.

## 3. Whole solve at the same error (T)
Both sides are stopped when the displacement is within 1e-6 and the largest stress error within 1e-5 of a 64 bit solution with a much smaller residual. GPU: CG with the engine's multigrid levels, Chebyshev smoothing (degree 2), dense inverse on the last level; then 64 bit residual on the CPU, one correction on the GPU.

| Model | Unknowns | Today, ms (iterations) | GPU, ms (iterations first + correction) | Gain | Stress error today / GPU |
|---|---|---|---|---|---|
| die-warpage-3d | 49,790 | 543 [527-545] (49) | 38.9 [38.7-40.3] (36+20) | 14 | 7.0e-6 / 1.1e-6 |
| tsv-stress-3d | 47,446 | 146 [144-147] (15) | 21.6 (12+4) | 6.8 | below 1e-5 / 1.9e-7 |
| die-warpage-3d | 334,812 | 5690 [5640-5770] (81) | 345 [338-349] (68+16) | 16 | 9.2e-6 / 4.2e-6 |
| tsv-stress-3d | 320,785 | 1160 [1140-1160] (17) | 104 [102-121] (12+8) | 11 | 7.4e-6 / 7.2e-8 |

- The GPU column uses the stored matrix for the 64 bit residual. Without any stored matrix (residual from the cells in JavaScript): 44.7, 383 and 155 ms at 49,790, 334,812 and 320,785.
- Memory on the GPU: 242 to 271 bytes per unknown in all, so about 0.5 GB at 2 million (E). Today 1.55 GB at 352,760 unknowns (DevLog-060), 4.4 kB per unknown.
- Setup that remains: corner matrix straight from the cells 6.5 / 49 / 51 ms (equal to the matrix route to 1e-14), levels on the CPU 189 / 547 / 482 ms, GPU setup 104 to 164 ms at 330,000. At 50,000 the GPU setup took 350 to 520 ms because the last level (about 780 unknowns) is inverted with plain JavaScript; it needs the engine's dense factor or one more level.
- Whole run, `tsv-stress-3d` at 320,785: today assembly 3036, setup 965, solve 2621, stresses 1926 ms, 2.75 GB at the peak (one run in a timing slot, stopped at 1e-11). With the solve stopped at the new target: 7.1 s. GPU without stored matrix: 0.05 + 0.48 + 0.16 + 0.16 + 1.93 = 2.8 s, **about 2.6 times** (E; the load vector and cell geometry are not in the sum, meshing is in neither). After that stresses are 70 % of the run and the levels 17 %.

## 4. How far 32 bit gets
32 bit alone on the GPU, one 64 bit residual at the end:

| Model | Displacement error | Largest stress error | 64 bit relative residual | Size of the first correction |
|---|---|---|---|---|
| die-warpage-3d, 49,790 | 4.2e-7 | 1e-3 | 1.6e-3 | 4.4e-7 |
| die-warpage-3d, 334,812 | 1.7e-6 to 1.9e-6 | 2.3e-3 | 4.7e-3 | 1.8e-6 |
| tsv-stress-3d, 47,446 | 1.1e-7 | 9e-6 | 2.4e-5 | 1.1e-7 |
| tsv-stress-3d, 320,785 | 1.1e-7 | 2.7e-5 | 6.7e-5 | N/A |

- 32 bit alone is not enough: stresses miss 1e-5 on three of four. One correction reaches the target on all four; two give 1e-11 in displacement and 1e-10 in stress.
- The residual alone misleads (1e-3 at an error of 4e-7). The size of the correction is the usable check.
- Rounding a stored stiffness is the real danger. With everything else in 64 bit (`rounding.mjs`) it changes the plate by 8.1e-3 and the via cell by 1.4e-6, because the rows no longer cancel for a rigid motion. On the GPU the stored matrix stops at 2e-2 (stress 0.57) and needs 3 rounds to reach 2e-6. If the 3x3 diagonal block of each node stays in 64 bit and takes up the rounding of its row, the change is 1.4e-6 and 2.2e-9. A 32 bit factor should be made from a matrix treated this way, or be followed by 64 bit corrections.

## 5. Edge elements of order 2, complex (T)
Product only, no solve. ms; bytes per unknown.

| Model | Unknowns | Engine (JavaScript) | GPU stored rows | GPU from the cells | Error |
|---|---|---|---|---|---|
| half-wave-dipole | 46,358 | 2.32; 832 | 0.358; 501 | 0.095; 60 | 1.3e-7 |
| microwave-oven-box | 363,776 | 18.0; 854 | 1.56; 514 | 0.675; 62 | 1.8e-7 |

Curved sides straightened, test material, no boundary conditions. A whole solve needs the smoother and the coarse direct solve of the two-level method; how many iterations survive in 32 bit near a resonance is open.

## 6. Limits
- The adapter allows buffers and bindings of 4,294,967,292 bytes, if asked for. Without asking: 256 MiB per buffer, 128 MiB per binding, 8 storage buffers. The kernels use at most 5 storage buffers, and their largest buffer (120 bytes per cell, about 28 per unknown) passes 128 MiB only above 4 million unknowns (E). The values of a stored matrix would pass it near 400,000 (E).
- No submission came near 100 ms: the longest batch was 17 ms with 4 iterations and 31 to 34 ms with 8, at 334,812 unknowns. On a GPU ten times slower the batch must be 1 or 2 iterations (E): the batch length should follow the measured time. Browser watchdog times were not tested: N/A.
- The Node route (`packages/rt/src/node-gpu.ts`) works as it stands: product 0.127 ms at 49,790 unknowns, error 1.0e-7 (L).

## 7. Same numbers on every device
32 bit results differ in the last digits between devices: the order of sums and the use of fused multiply-add are left to the driver. Seen here (L): on the software adapter of Chrome the products also agree with the 64 bit product to about 1e-7, and with the coarse levels on the CPU the 32 bit iteration stops at the same floor as on the real GPU (6e-7 in displacement on the plate at 49,790 unknowns). Direct comparison of two finished answers: real GPU and software adapter, same solve with the coarse levels on the CPU, same iteration counts on both. The answers differ by 7.4e-8 relative on the plate (one correction) and by 9.8e-13 on the via cell (stopped at a residual near 6e-11); 0 of 49,790 and 2 of 47,446 numbers are equal to the last bit. Stress errors against the 64 bit solution 1.5e-6 and 3.6e-6 on the plate.

What follows for stored references: an answer from the GPU can never be compared byte by byte, not even between two GPUs. The 64 bit correction bounds the difference by the stopping error (1e-6 in displacement, 1e-5 in evaluated numbers), so references are compared with that tolerance, or are made on the CPU path, which stays the reference and the fallback where there is no GPU.

On the software adapter the coarse cycle on the GPU is wrong (the iteration stalls at an error of 0.77), although products are right; on the real GPU every level agrees with the 64 bit cycle to 4e-7. It was narrowed down to the product with stored sparse rows on the first coarse level: the step back to that level is off by 2.3e-2 and its matrix by 4.9e-4, the other three parts are right to 4e-7. Why is open. A release needs a check at the start (one cycle against the CPU) and must fall back to the CPU, and must refuse a software adapter.

## Not checked
Other GPUs, Safari, Firefox, Edge; watchdog times; curved cells (the exact product holds for straight cells only; curved ones need more points or a stored remainder); nearly incompressible materials, contact, plasticity; a whole wave solve; sums of children on the GPU; how the browser counts GPU memory against the tab; sizes below 46,000 and above 364,000 unknowns; why the sparse row product fails on the software adapter; the engine's own whole run on the large plate (entry withdrawn, so the whole-run estimate rests on the via cell alone). The bench files are not in a `tsconfig` and were not typechecked.

## Seen in the engine
- `packages/physics/src/common/scalar.ts`, `SpdSolver.pcg`: uses the JavaScript product although the WASM one exists. With it the solve is 10 to 15 % shorter (543 to 459, 146 to 129, 1160 to 1040 ms).
- `packages/physics/src/em3d/twolevel.ts`, `multiply`: complex product in JavaScript, no WASM version.

## Repeat
`node prep.ts <sim> <size factor> <folder>` (solids: `die-warpage-3d`, `tsv-stress-3d`), `node prep-em.ts <sim> <size factor> <folder> <GHz>`, then `node run.ts --data <folder> --profile <empty folder> 'product:{"name":"plate50","runs":7}'` and the other tasks of `page.mjs`; `fronts.mjs`, `rounding.mjs`, `node-check.ts` for the rest. All through `tools/slot.ts`.

## Plan
Accuracy target (owner, 2026-12-31): error of the solution below 1e-6 relative, evaluated numbers within 1e-5 of the 64 bit solve. Both solvers are stopped at the same error, measured against a 64 bit solution with a much smaller residual.
1. Real library meshes exported by a Node script (`prep.ts`): plate `die-warpage-3d` at about 50,000 and 350,000 unknowns, matrix, load, interpolation, element data. Check of the exported matrix against the engine's own answer.
2. One page (`page.mjs`) in headless Chrome with a new profile runs all measurements and returns JSON; the same file runs in Node through `node-gpu.ts` where possible.
3. Dense update, real and complex; whole partial factor of a front that stays on the GPU; transfers and mapping; against today's kernel and against a cache-blocked kernel written for the comparison (64 and 32 bit).
4. Solid: stored 3x3 blocks, and matrix-free with gather pass and with coloring; against the engine's sparse product.
5. Whole solve: (a) 32 bit alone on the GPU with one 64 bit residual at the end, how far it gets; (b) with 64 bit outer corrections, how many reach the target. Chebyshev smoothing, coarse levels on the CPU and, if it pays, on the GPU; against today's solver on the same matrix at the same error.
6. Edge elements of order 2, complex, matrix-free product.
7. Same solve on the real GPU and on the software adapter: do the answers differ, and by how much at the target?
8. Limits from the adapter; no submission above 100 ms; no test that tries to hang the GPU.

## Log
- 2026-12-31 21:50 PST Engine code and DevLog-060 read, plan written; accuracy target changed by the owner and taken into the plan.
- 2026-12-31 21:57 PST Exporter, page and runner work. Headless Chrome 159 gives the real GPU (apple, metal-3, no fallback adapter). All three GPU products agree with the 64 bit product to 1e-7. First untimed look at 49,790 unknowns: matrix-free product 0.08 ms, WASM product 1.9 ms.
- 2026-12-31 22:01 PST First solves at 49,790 unknowns (plate): 32 bit alone reaches 4e-7 of the displacement when the operator is matrix-free, but stops at 2e-2 when the same matrix is stored in 32 bit. Largest stress error of the matrix-free one is 1e-3, so the target is checked on displacement (1e-6) and stress (1e-5) together.
- 2026-12-31 22:02 PST Whole solve at 49,790 unknowns, not yet a timing run: about 45 ms on the GPU with one 64 bit correction, about 700 ms today, both below 1e-5 in stress. Larger meshes next.
- 2026-12-31 22:26 PST Cause of the 2e-2 found with everything else in 64 bit (`rounding.mjs`): rounding the stored stiffness to 32 bit alone changes the plate by 8.1e-3 and the via cell by 1.4e-6. If the diagonal block of each node stays 64 bit and takes up the rounding of its row, the plate is off by 1.4e-6 and the via by 2.2e-9. This concerns every 32 bit factor too, not only the GPU.
- 2026-12-31 22:26 PST The software adapter (SwiftShader) gives right products but a wrong coarse cycle on the GPU; with the coarse levels on the CPU it converges like the real GPU. Cause still open. Timing runs wait for a free machine.
- 2026-12-31 22:40 PST The timing run of the 334,812 unknown plate (22:36 to 22:37) was disturbed by another job; its numbers are discarded and the run is repeated.
- 2026-12-31 22:50 PST The plate timing was repeated alone on the machine; only the repeated numbers are in the tables.
- 2026-12-31 23:06 PST Real GPU and software adapter compared on finished answers; results and decisions written.
