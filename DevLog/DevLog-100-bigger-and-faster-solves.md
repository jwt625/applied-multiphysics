# DevLog-100: bigger models and faster solves in the browser

| Field | Value |
|---|---|
| Date | 2026-12-31 |
| Status | Scope written; wave 0 (measuring) starts. Built so far: only the guard `tools/slot.ts` |
| Branch | `solver-scale` (worktree), from 0.3.3 + #201 (c1109da2) |
| Sister work | DevLog-101 (every example rebuilt through the interface) |
| Earlier solver work | DevLog-045, 054, 060 |

Marks: F = read in code or measured here; T = target, a choice, not a prediction; H = hypothesis that wave 0 has to confirm or reject.

## 1. Goal
Solve much larger models in one browser tab, with much less memory and time per solve, with the same answers. No server, no installation.

| Target (T) | From | To |
|---|---|---|
| Largest 3D solid (stationary) | 352,760 unknowns, 46 s, 1.55 GB, iterative; 90,489 direct (F, DevLog-060 s.3.1) | 2,000,000 unknowns in at most 4 GB |
| Largest 3D heat solve | 333,186 unknowns, 19.9 s, 1.44 GB, iterative (F, DevLog-060 s.3.6) | 3,000,000 in at most 4 GB |
| Largest 3D wave solve, driven | N/A, wave 0 measures it | 4 times the unknowns in the same memory |
| Time of a 3D direct factor | one core (F) | at least 5 times faster on 8 fast cores |
| Peak memory, same model and same answer | 0.3.3 | at most half, for 3D models with a direct factor |
| Sweep over frequency | each point factors anew, up to 4 points at once (F) | at least 5 times faster for 50 points of a driven 3D model |
| The 200 library models | 0.3.3 | median at least 2 times faster; none more than 10 % slower |

A missed target is reported as missed. It is not rewritten.

## 2. Where we stand (F)
- **One core per solve.** Workers are used for sweep points only (`apps/web/src/lib/engine/pool.ts`, at most 4). There are no threads and no shared memory in `packages/`.
- **The site is already allowed to use threads**: `_headers` sends COOP and COEP, which shared memory needs.
- **Sweep points share a budget of 2 GB per page** (`PAGE_BYTES` in `pool.ts`). This is our number, not a limit of a browser. A single solve has no budget: it runs until an allocation fails.
- **All factors are 64 bit**, except that the coarse part of the two-level wave solver is computed in 64 bit and stored in 32 (`em3d/twolevel.ts`).
- **The ordering is minimum degree (AMD)** for solids, heat, electrostatics and for eigenvalue problems (`analyze(pat)` without options). Nested dissection exists (`la/order3d.mjs`), but only `la/pmg.mjs` uses it, which no physics imports. DevLog-060 s.3.6 already names the fill of AMD as the cause of a 2.5 GB factor.
- **Driven 2D waves, eddy currents and heat harmonics factor in plain JavaScript**: `makeFactor(null, ...)` means `'blocked'`, and nothing calls `setDefaultFactor`. The WASM kernel exists, and 3D waves use it.
- **A frequency sweep keeps the factor only when the matrix is unchanged** (`wave2d/kernel.ts`).
- **The assembly can outweigh the solve**: 18.8 s of 46 s at 352,760 unknowns, with 64 integration points where 4 are enough for straight cells (DevLog-060 s.3.4, built as an option, off).
- **Each matrix is held several times**: full pattern, restricted copy, slot map, and a copy in WASM memory.

## 3. What carries over from running large language models
| There | Here | Gain aimed at |
|---|---|---|
| Tensor parallel: one matrix product split over devices | One dense front split into blocks over threads that share memory | time of the large fronts |
| Expert or pipeline parallel: separate parts on separate devices | Separate branches of the elimination tree, each on its own thread | time of the many small fronts |
| Data parallel | Assembly by groups of elements; sweep points | time |
| Quantization | Factor in 32 bit, a few correction steps in 64 bit until the 64 bit residual is reached | half the factor memory, twice the SIMD width |
| Low-rank weights | Off-diagonal blocks of large fronts stored as low-rank products | memory and work of 3D factors |
| KV cache: do not compute again what is known | Keep ordering, symbolic factor and factor; use the factor of a neighbouring frequency as preconditioner | sweeps, sliders |
| Speculative decoding: a cheap draft, then a check | Answer from a coarse mesh, 32 bit or an interpolated sweep; the full residual accepts or rejects it | sweeps, sliders, first picture |
| Distillation | Reduced model from a few solved frequencies; error estimate at all others | sweeps of 50 points and more |
| Offloading layers to slower memory | Finished fronts go to the browser's private disk or to another worker's memory; each is needed once forward, once backward | size of direct solves |
| Sharding over devices | The body is cut into parts, one per worker with its own memory; only the interfaces meet | size beyond one 4 GB memory |
| Kernels written for the cache, on the GPU | Matrix-free operators and dense blocks on WebGPU, 32 bit inside, 64 bit correction outside | time; memory without stored matrices |
| Continuous batching | One scheduler that knows the memory need of each job and fills the machine | sweeps, no crashed tabs |

The likeness ends at one point: a factorization has a strict order of dependence and needs 64 bit answers. So each cheap step is paired with a check in 64 bit, and a failed check falls back to the slower path.

## 4. More memory in a browser
Every line is H until wave 0 has measured it in Chrome, Edge and Firefox here, and stated a source for Safari and phones.

1. More than one WASM memory of up to 4 GB: one per worker, or several per module.
2. 64 bit WASM memory, with the price of its slower bounds checks measured.
3. Shared buffers outside WASM for data that kernels touch rarely.
4. GPU buffers: do they count against the tab?
5. The private file system of the browser with synchronous access in workers: write and read speed, quota.
6. Ending a worker to give its memory back at once. This already works in the pool.
7. Needing less: no copies, 32 bit, 32 bit indices in compressed form, matrix-free.

The limit per page becomes a measured budget per device and not one fixed number. Before Compute the page knows the need of a model from its symbolic factor, chooses a method that fits, and says so.

## 5. Plan

### Wave 0: measure before building (4 agents)
| Job | Question | Output |
|---|---|---|
| 0A Cost ledger | Time per stage, unknowns, factor size and peak memory of all 200 library models. Which stages and which models matter? | `DevLog/research/solver-ledger.md` + a script that can be resumed |
| 0B Browser limits | Section 4, measured, with a small page that can be run again on other devices | `DevLog/research/browser-memory.md` |
| 0C Factor study | AMD against nested dissection; flop rate of today's kernels against what one core can do; tree and front parallelism by simulation on real matrices; 32 bit accuracy and low-rank share of real fronts | `DevLog/research/factor-study.md` |
| 0D GPU study | Dense front update and matrix-free operator on WebGPU in the browser against WASM; transfer cost; size from which it pays | `DevLog/research/gpu-study.md` |

**Gate 0.** The coordinator orders waves 1 to 4 by measured share of time and memory. An idea whose upper bound in the study is under 1.3 times in both time and memory for its target class is dropped, with its number.

**Gate 0, decided 2026-12-31 23:53 PST** from `research/solver-ledger.md` (342 of 361 studies, 5,261 s), `factor-study.md` and `gpu-study.md`. Time per class: driven 3D waves 43 %, modes of 3D solids 14 %, modes of 3D waves 10 %, driven 3D solids 10 %, 3D heat and potentials 7 %, all 2D 13 %. Studies with several points hold 70 %.
| Order | Work | Why | State |
|---|---|---|---|
| 1 | Driven 3D waves: fields and factors reused between frequencies, lists of frequencies on several workers, products in WASM | 43 % of the time; lists of frequencies (27 %) use one worker today, parameter sweeps up to 4 | in work |
| 2 | Orders and corrected 32 bit factors | factor and triangular solves 40 %; memory 3 to 4 times less together (from the factor study, not measured together) | in work |
| 3 | Solids on the GPU from the cells | size: 0.5 GB per 2 million unknowns (E); linear solve 7 to 16 times faster | starts now |
| 4 | Modes: orthogonalization and joining of children in WASM, fused kernels | 16 to 24 % of the time | after 2 |
| 5 | Threads over branches and split fronts; one budget for cores and memory with the workers of a sweep | 3.3 to 5 times (simulated) for single large solves; no gain where a sweep fills the cores | after 2 |
| 6 | Assembly and stresses | 11 %; most of a run once the solve is fast | after 3 |
| 7 | Fronts to disk, page with need of memory before Compute | size | last |
Warning from the ledger: the median study gets only 1.39 times faster even if factor and triangular solves cost nothing. Small models do not gain; the aim is the long and the large ones.

### Wave 1: less work on one core
- 1A Ordering: nested dissection on the matrix graph, without coordinates, chosen per matrix by the smaller factor.
- 1B Kernels: cache-blocked dense update for real and complex, 32 and 64 bit; WASM factor for 2D waves, eddy currents and heat harmonics.
- 1C 32 bit factor with 64 bit correction; rule for falling back.
- 1D Assembly: integration points matched to the element, no copies of matrices, matrices freed before the factor.

### Wave 2: all cores
- 2A Thread pool: shared memory, fixed split of the work, one-thread path when the page is not isolated. New folder `packages/core/src/la/par/`.
- 2B Factor and triangular solve on the tree and inside fronts.
- 2C Assembly, matrix products and smoothers on threads.
- 2D Scheduler: one budget for cores and memory, shared by sweeps, solves and pictures.

### Wave 3: larger than one memory
- 3A Matrix-free operators and multigrid for solids, heat and electrostatics.
- 3B Finished fronts to disk or to other memories.
- 3C Low-rank blocks in large fronts.
- 3D Cutting the body into parts, one worker each. Waves need their own interface conditions; if 3B and 3C reach the target, 3D is dropped.
- 3E WebGPU for what study 0D names.

### Wave 4: sweeps and the page
- 4A Sweeps: symbolic factor once, neighbouring factor as preconditioner, reduced model with error estimate.
- 4B Page: need of memory and time before Compute, method chosen and named, stop that works at any moment, a clear message in place of a crashed tab.
- 4C Ledger again on all 200 models, independent audit, release.

Each wave ends merged, usable alone, with its own table of before and after. Releases go by version bump.

## 6. Rules for correct answers
1. The result does not depend on the number of threads: the split of the work is fixed by the matrix and not by who is free. Test: 1, 2, 4 and 8 threads give the same bytes.
2. Arithmetic is 32 bit wherever the answer allows it (owner, 2026-12-31: 6e-8 is more than enough, models are seldom within 1 % of reality). What counts is the error of the answer, which is the rounding error times the condition number. So each solve computes one 64 bit residual and one correction; the size of the correction is the estimate of the error. Below 1e-6 relative the solve ends; above, it corrects again, then iterates with the factor as preconditioner, then factors in 64 bit. Tighter on request of the study, and for numbers that are small differences of two solves (index change by heat, frequency shift, coupling rates).
3. New default against 0.3.3 on the same mesh: every evaluated number of every library model within 1e-5 relative; larger differences need a named reason. No stored reference is replaced before the difference is explained (skill `check-regression`).
4. Eigenvalue solves keep the count check of DevLog-060, and no mode may be missing.
5. Every fast path has a fallback that is tested by switching the feature off: no threads, no SIMD, no GPU, no disk quota.
6. Speed is reported from `timing` slots only: median of at least 5 runs, smallest and largest beside it, old and new in turn.

## 7. Keeping this computer usable
24 GB, 8 fast and 4 slow cores, 13 GB of disk free on 2026-12-31 (F).
- Every run over 10 s or 500 MB goes through `node tools/slot.ts`. It allows 10 GB and 5 jobs together, one big job (up to 8 GB) at a time, and stops a job above its own limit, or when less than 12 % of memory or 3 GB of disk is free. Timing runs are alone.
- This replaces the 2 GB rule of `brief-rules.md` for `big` and `timing` slots in this work only.
- Steps towards a size limit double at most, and the next size is estimated first. No test searches for a crash by allocating until it fails.
- Disk tests write at most 2 GB, and delete their files.

## 8. Ownership
`packages/core/**`, `packages/physics/**`, `apps/web/src/lib/engine/**` belong to this work. DevLog-101 owns the rest of `apps/web` and `packages/spec`; a need across this line is sent to the coordinator. Agents run no git commands.

## 9. Decisions of the coordinator, open to the owner's veto
- D1 Default solver changes may move results in the last digits (rule 3). Without this, neither a better ordering nor 32 bit is possible. Owner, 2026-12-31: 32 bit accuracy is enough; limits loosened to rules 2 and 3.
- D2 Kernels stay written with the encoder in the repository, without a compiled library, unless study 0C shows a gap of more than 2 times that we cannot close.
- D3 Chrome, Edge and Firefox on a computer are the target. Safari and phones must work with the fallback and are not tuned.

## 10. Tasks
- [x] Scope
- [x] Guard for heavy jobs, tested: limit, alone, waiting
- [x] 0A Cost ledger (19 heavy studies and timings still run)
- [ ] 0B Browser limits
- [x] 0C Factor study
- [x] 0D GPU study
- [x] Gate 0
- [ ] Wave 1
- [ ] Wave 2
- [ ] Wave 3
- [ ] Wave 4

## 11. Progress
- 2026-12-31 21:43 PST Code and DevLog-045, 054, 060 read, scope written, guard built and tried.
- 2026-12-31 21:48 PST Owner on accuracy: 6e-8 is more than enough. Limits changed from a residual of 1e-10 and agreement of 1e-8 to an error of 1e-6 and agreement of 1e-5. Passed to the factor and GPU studies.
- 2026-12-31 22:03 PST Owner: compare the most accurate models in 32 and 64 bit, "and if they look decent then adapt 32 bit for everything". Trial through a load hook (factor, update stack and triangular solves in 32 bit arrays; assembly, eigenvalue search and evaluation in 64), Node 24, evaluation cases, largest relative change of any evaluated number against 64 bit:

  | Model (case) | 32 bit alone | corrected until the correction is below 1e-7 | rounds |
  |---|---|---|---|
  | cylinder-cavity-qd, axisymmetric (RF-21) | no result in 120 s; 4.2e-9 with the search tolerance at 1e-6 | 5.8e-15 (one round) | 1 |
  | heated-wire (CP-03) | 8.7e-4, case fails | 7.7e-12 | 2 |
  | joule-wire (LIB-25) | 1.6e-4 | 1.4e-13 | 2 |
  | bimetal-strip (LIB-16) | 5.3e-2 | 5.0e-12 | 3 |
  | hadley-rib-wo02 (LIB-23) | 1.8e-13 | 3.9e-16 (one round) | 1 |
  | egg-in-changing-water (LIB-06) | refused by the residual check | 9.7e-15 | 2 |
  | bragg-mirror-ports (WO-71) | 1.9e-3, case fails | 4.2e-11 | 3 |
  | au-air-spp (WO-80) | 1.6e-6, case fails | 1.5e-12 | 4 |
  | micro-coax-superconducting (EM-61) | refused by a current check | 8.2e-14 | 2 |
  | tsv-stress-3d (PK-02) | 1.1e-3 | 1.1e-10 | 2 |
  | die-warpage-3d (PK-06) | wrong sign, case fails | 7.8e-9 | 5 |

  dispersion-reactor is fifth by accuracy but uses none of these factors, so it says nothing. One round alone is not enough (bimetal-strip 2.3e-3, die-warpage-3d 1.9). Real positive systems used conjugate gradients with the 32 bit factor as preconditioner, the others plain correction. Speed was not measured: the trial ran JavaScript kernels.
- Decision D4: 32 bit factors everywhere, with correction until it is below 1e-7 and a fallback to 64 bit; never 32 bit alone for a result. Work item 1C starts now on branch `solver-32bit`, ahead of gate 0.
- 2026-12-31 22:07 PST Eigenvalue trials finished: with the search tolerance at 1e-6 and no correction, box-acoustics agrees within 1.1e-9 and pzt4-cube within 1.4e-8. cylinder-cavity (3D, 36,832 unknowns) did not finish in 150 s in any 32 bit mode; cause unknown, given to work item 1C. Disk fell to 4.3 GB because the system swapped 7 GB; limits of the guard lowered from 14 GB and 6 jobs to 10 GB and 5.
- 2026-12-31 22:45 PST Factor study finished (`research/factor-study.md`). Order of wave 1 from it: (1) AMD and the WASM factor for driven 2D waves, eddy currents, heat harmonics and the equation interface; (2) dissection on the matrix graph for 3D; (3) 32 bit factors with correction (in work since 22:10); (4) memory of the 64 bit factor; (5) fused multiply-add and joining of children in WASM. Wave 2 must split large fronts: branches alone stop at 2.7 times.
  Dropped: cache blocking alone (at most 1.05 times), a compiled library (at most 1.4), `order3d.mjs`, dissection in 2D. Later, not now: low-rank blocks (at most 1.4 times less memory).
  Open from it: 32 bit error of eight matrices; they are covered by the gates of the 32 bit work on whole models. Work on orders: branch `solver-orders`.
- 2026-12-31 22:55 PST Fault of the coordinator: after the order of waiting in the guard was rewritten at about 22:33, jobs that already waited kept the older rules and were passed over, the oldest for 48 minutes. All 33 waiting jobs were started again. The rules now stand in `tools/slot-rules.ts` and waiting jobs load them again when they change. Timing runs come in blocks of 10 minutes, then the others have the machine for 10. Tried with 10 competing jobs.
- 2026-12-31 23:06 PST GPU study finished (`research/gpu-study.md`). Solids with tet10 on the GPU, stiffness from the cells, one 64 bit correction: linear solve 7 to 16 times faster at the same error, 47,000 to 335,000 unknowns; whole run about 2.6 times (estimate), because stresses and levels remain. To be built. Stored matrices on the GPU: dropped. Dense fronts on the GPU: not now.
  Ledger, first look at 166 of 200 models (307 studies, 3,986 s in all): driven waves in 3D take 50 % of the time (sweeps 33 %, single frequencies 17 %), mostly iterations, factor and triangular solves. Solids and heat at rest hardly count in the library; for them the gain is size, not time. So sweeps of waves (4A) move from the last wave to now: branch `solver-waves`.
- 2026-12-31 23:35 PST Disk fell to 3.6 GB and the guard started nothing from about 23:20 on. Deleted: throwaway browser profiles and matrices of the two finished studies (1 GB). Limits now: 8 GB for all jobs together, start above 4.5 GB of free disk, stop below 3 GB as before.
  The GPU timings of about 22:50 may be somewhat too slow: runs of the work on orders went beside them, outside the guard. The decision does not depend on it (7 to 16 times).
- 2026-12-31 23:44 PST Disk has room again (another session moved pictures away). Guard back to 10 GB together and 6 GB of free disk to start.
- 2026-12-31 23:53 PST Gate 0 decided (section 5). Found in the code: sweeps of a parameter already run on up to 4 workers in the browser, which neither the ledger nor the plan had counted. Time left, estimate from the pace of this evening: solver 20 to 35 hours, interface 10 to 18 hours, side by side.
- 2027-01-01 03:13 PST State of the parts.
  - Cost table: 360 of 361 studies, 15 of 15 benchmark timings (`research/solver-ledger.md`). Driven 3D waves 48 % of the time, solids 22 %, modes of 3D waves 8 %.
  - Browser study closed (`research/browser-memory.md`): no browser refused memory below the limit of the test (Chrome, Edge 6 GB, Firefox 5.5 GB). First door: one shared 32 bit memory up to 4 GB and 8 threads; need computed and compared with a budget before the solve; each solve in workers that are ended afterwards. Not tested: Safari, phones.
  - Sweeps of 3D waves (`solver-waves`): 1.8 to 3.6 times less time on 8 of 9 sweeps, S within 5.5e-7; in audit. Older fault found: the reduced sweep checks S only, radiated power of tapered-slot-antenna at 4.5 GHz 0.821 instead of 0.798 W; being repaired.
  - Orders (`solver-orders`): half-wave-dipole 7.4 to 4.9 s and 999 to 679 MB, pzt4-cube 8.0 to 6.0 s; coupled-coplanar-resonator-filter 12 % slower, reason being looked for. Joined with the sweeps on `solver-next`.
  - 32 bit (`solver-32bit`): ln-disk-on-tethers 58.5 to 39.1 s, resonator-in-shell-under-water 36.5 to 23.0 s; last comparison runs. Joins `solver-next` after that.
  - Solids on the GPU (`solver-gpu`): whole run 1.9 to 6.5 times faster on six solids, answers within 2e-8, 407,646 unknowns in 2.4 s in Chrome; in audit.
- 2027-01-01 03:40 PST: reduced sweep of 3D waves corrected (`solver-waves`, 9032f852): each combined field is checked in the equations of its frequency (residual at most 1e-5), else the frequency is solved in full. tapered-slot-antenna at 4.5 GHz: 0.798 W, before 0.821 W; its sweep saves no solves any more. Builder's tests pass; added to the running audit. Open: the level "Largest gain" of that model in `solver-levels.json`.
- 2027-01-01 04:25 PST: orders and wave sweeps joined (`solver-next`, b60fc7a1). Blocker for release: footprint() of the wave sweeps promises 854 MB for slot-antenna-board, the process peaks at about 1.7 GB; it decides on the second worker in the page. Being measured.
  - 32 bit closed by its builder (`solver-32bit`, ab2018bf): `auto` is the default and takes 32 bit only where it pays. Builder's comparison: 212 of 215 cases, no verdict changes, largest difference 3.5e-6 (WO-73), up to 1.6 times faster in 3D, peak 4 to 35 % lower; 2D mostly stays 64 bit. Most cases ran before the last changes of the rule. Open: MEAS-072, 073, 074, the daily set on the final code; not converted: lossy guide modes, heat/lu, semi/lu, semiconductor blocks, periodic inner blocks. Joins `solver-next` after the memory question; the audit is made on the joined branch.
  - GPU solids, audit so far: no wrong answer; an endless wait when the browser never answers, and a lost solver record when one run replaces another. Being repaired. `precision.ts` keeps its record in the module too: same risk, to be solved the same way.
- 2027-01-01 04:43 PST: results of every study kept under a memory limit: built (`keep-studies`, d4371a2a; builder: 710 web tests, 103 of 138 models with several studies read without a fault), audit started. Second interface round: audit ready, being released as 0.3.7.
- 2027-01-01 05:00 PST: audit of the 3D wave sweeps (`solver-waves`, 908cd1aa): results right (S within 6.7e-7 of main, 17 evaluation cases unchanged, combined powers and gain within 1.7e-5), not ready because of memory: curled-horn-on-board 2882 MiB in the page with one worker (main 2165), footprint() 900 MB where 1393 are used. Repair on `solver-next`. Also hold() for frequencies solved in full (power off by up to 7.7e-5 W), repair on `solver-waves`. Main to now: tapered-slot-antenna 388 to 198 s, smooth-pattern-filter 125 to 98, pixel filter 147 to 88, coupled-coplanar-resonator-filter 12.6 to 15.5.
  - GPU solids: third fault, answers accepted without looking at the final residual; repair with a check on the CPU. 0.3.6 does not lose the solver record.
  - Kept study results: audit found old values after an edit of an evaluation; in repair.
- 2027-01-01 05:11 PST: release 0.3.8 is live (#207): a sweep shown without a point kept the values of an evaluation changed afterwards; found by the audit of `keep-studies`, repaired alone in `followSweep`, test `sweep-reread.test.ts` fails on 0.3.7. 718 web tests; live 282 of 282 cards at 1440 and 390 px, kirsch-plate and bragg-mirror-ports solve. The sequence itself was run in Node, not in the live page; the 20 example pictures were not compared. `keep-studies` has the full repair and replaces this one when merged.
  - GPU solids, first audit round complete (`DevLog/audits/2027-01-01-gpu-solids.md` on `solver-gpu`): three blockers in repair, no wrong answer from a healthy device (54 of 55 hard cases, 42 on the device), processor path the same bits as 0.3.6 in 153 studies. Residual rule confirmed on 84 models; without it 12 of 28 altered readbacks were accepted wrong, with it none.
- 2027-01-01 06:54 PST
  - GPU solids: second audit on 94aec3a8 ready, no blockers; 28 of 28 altered readbacks right, 9 of 10 library runs on the device. Joined with 0.3.9 as release 0.3.10 (pull request open, gates repeated on the joined code).
  - 3D wave sweeps: memory of one worker back within main (curled horn 2306 to 2556 MB against 2589 in Node with the page's pool; page not repeated yet), orders and sweeps joined (2f66d17e), 32 bit merge started. Slot antenna and two coax launchers lose the second worker (2 GB limit).
  - Kept study results: repair after the audit committed (7279608e), joined with 0.3.9; second audit next. Found on the way: in sweep tables every row showed the frequency of the chosen point (since 0.3.6).
  - Open: the processor path's stress is off by up to 9e-3 for a slender beam whose support moves far under a small load (found by the GPU audit).
- 2027-01-01 08:00 PST Release 0.3.10 is live (#208): 3D solids on the graphics processor. Gates on the joined code: type check, core 110, physics 813, web 741, 20 of 20 pictures, Chrome 4 of 4, CI (a test of principal stresses asked for equal bits, which x64 does not give: now round-off below 1e-14). Measured cases after 0.3.9 and 0.3.10 together: 74 run, 0 moved (MEAS-059 through its paper, 41 of 41 values the same). Kept study results: second audit ready; release 0.3.11 in its checks.
- 2027-01-01 08:07 PST Release 0.3.11 is live (#209): results of every study stay side by side. 759 web tests, 20 of 20 pictures, CI; live 282 of 282 cards at both widths, two models solve.
- 2027-01-01 08:08 PST Correction to the line above: the first live check was stopped by the guard at 2.04 of 2 GB before the two solves; repeated with 3 GB, result below.
  - bragg-mirror-ports solved 9.37 s 
  - kirsch-plate solved 2.86 s 
  - ok
