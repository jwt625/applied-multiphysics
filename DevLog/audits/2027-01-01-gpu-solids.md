# Audit: 3D solids on the graphics processor

| Field | Value |
|---|---|
| Audited | commit 1c9d0aea, branch solver-gpu, on release 0.3.6 (2c85e36e) |
| Time | 2027-01-01 03:13 to 05:06 PST |
| Auditor | built none of it; own clean trees of both commits, Node 24.24, Chrome 159, Firefox 162, Apple graphics processor |
| Verdict | **Not ready to merge.** Three blockers, all with a small repair. No wrong answer from a healthy device |

## Blockers
1. **A device that returns wrong numbers can give a wrong answer that is accepted.** `packages/physics/src/gpu/solid-solve.ts`, lines 66 to 67. The 64 bit residual is computed after each correction but does not decide, unless the study sets its own tolerance. Shown in Node with altered readback after the device had passed its check: all zeros was accepted with an error of 100 %, residual 1 and the note "expected relative error 0.0e+0"; the largest entry missing each time gave an error of 26 times the answer, residual 13. In all 12 of 28 altered cases were accepted with an error above 1e-6.
   Repair: after line 67 do another round unless rel <= 1e-5 and rel <= 0.05 of the round before, or rel < 1e-13. Tried in a copy: all 28 right. Healthy models, 84 solves: largest accepted rel 6.6e-6, largest ratio 5.4e-3, one extra round in 5 of them, none given up.
2. **It can wait for ever.** Only `mapAsync` has a limit of 30 s (`gpu/device.ts` line 74). No limit for the request of adapter and device (lines 130 to 133), for `prepare` (line 57) and for `popErrorScope` (`gpu/solid-cg.ts` line 126). Shown in Node for the request and for `popErrorScope`: no answer after 45 s, where the test stopped. Not seen in a browser. After 30 s of silence the device also stays in use, so the next solve waits 30 s again (30.4 and 30.5 s measured).
   Repair: one helper with a limit around every wait for the device; a silence marks the device as faulty and destroys it.
3. **A run that replaces another one loses its solver record.** Second Compute 120, 250 or 400 ms after the first, flexure-gripper in Chrome: `run.solver` missing in 3 of 3; release 0.3.6 keeps it in 3 of 3. The state of a run in `common/scalar.ts` and `common/convergence.ts` holds for one run at a time, and a solve that waits for the device lets the next run start in between. Results were right.
   Repair: `apps/web/src/lib/engine/runner.worker.ts`, the call of `run` in `ctx.onmessage`: start a run only when the one before has ended, and register its signal to stop before it waits.

## Smaller faults
- The size of the largest stress is taken once, after the first round (`solid-solve.ts` line 62). When a support moves far and the stress is small it is much too large. Block of 2 m moved by 1 m under 1 kPa: stress wrong by 1.2e-5 of its largest value, processor 9.3e-7, the note says 6.7e-10. Above 1e-6 only for such unusual cases. Repair: take it again from the final displacement before accepting.
- The expected error in the note is often smaller than the real difference (1.1e-11 said, 4.3e-7 found against the processor for a needle 1:200; there the processor is the worse one: the force of the support misses the load by 7e-7, on the device by 1e-10).
- Zero load: the note says "-1 corrections" (`elastic/on-gpu.ts` line 62).
- Messages of the browser reach the user as they are, for example "[Invalid ShaderModule (unlabeled)]" (`on-gpu.ts` line 69).
- The limit from which a support on an edge counts as loaded is 1e-5 of the largest force, 1e-9 on the processor (`elastic/index.ts` line 283), so that note can be missing. Not shown with a model.

## What ran
- **Correctness:** attack list of 55 cases, 54 finished, 42 of them solved on the device; sizes 882 to 60,000 unknowns, against the processor: Poisson ratio -0.89 to 0.4999, crystals, thin plates, needle, contrast 1e4 to 1e9, separate bodies, heat, curved cells, body forces, moved supports, nm to km. The last, a tiny part on a large block, was cut off by the memory limit of the run. Where stress or forces are not zero by balance, displacement, stress and support forces agree within 7.4e-7, except the moved support above. Forces that are zero by balance are rounding (0.04 N beside 142 MPa on about 1 m^2). Cases without enough supports stop with the same message, 4 of 4.
- **Not in the list:** point loads and springs, which this solid solver has no input for; supports on edges or points.
- **Way back, Node:** device destroyed at 7 places, between solves and with two runs at once; buffer refused, `createBuffer` failing, model larger than a buffer, kernel that does not compile, gives NaN or computes wrongly; Stop at 5 moments; three runs at once. Each ended with the answer of the processor (same bits) and a note, a right answer, or the stop.
- **Way back, Chrome:** no WebGPU, no adapter, adapter that fails, device destroyed in the solve: 4 of 4 on the processor with a note, no error. Firefox without a window: two models on the processor, no page error; one earlier start of the second model gave no answer in 100 s and the repeat worked, cause N/A.
- **Repeated solves:** 50 in a row. Node: all buffers destroyed, worst error 6.2e-10. Chrome: whole browser 1.40 GB after 7 and 1.47 GB after 50, its graphics process 150 MB. Eight solves on one worker and on four: 4.3 and 2.1 s, all right.
- **Processor path:** 97 library models with solids or piezoelectric solids, 153 studies, both commits: fields, scalars, modes and notes have the same bits. Six studies first differed in one note, the memory estimate, which depends on the memory in use; it was left out and they were the same. Some models ran on a mesh 2 or 4 times as coarse.
- **Regression:** daily 11 papers, 8 the same, 3 within 2.6e-8; two of the three were repeated on 0.3.6 and give the same differences there. Measured cases: 54 of 74 when stopped for this report, 35 the same, 19 within 8.1e-7, none moved. Those 19 were not repeated on 0.3.6.
- **Page:** four models by one click at 1440 and one at 390 pixels, pictures right; log and record name the solver. Longest gap between two pictures 44 ms.
- **Gates:** `pnpm check` exit 0; tests of core, physics, post and web without a failure (web 701); build with private check clean; scripts 13.73 to 13.81 MB, 3.75 to 3.78 MB compressed.

## Timing, whole run
Alone on the machine, Node, median of 5, ms. The times of the builder in brackets.

| Model | Unknowns | Processor | Graphics processor |
|---|---|---|---|
| hot-arm-actuator | 75,675 | 1338 (1331) | 693 (694) |
| flexure-gripper | 101,205 | 1049 (1146) | 445 (462) |
| folding-table-load | 131,371 | 2312 (2373) | 917 (946) |

Times of the repaired rule: N/A, the run was stopped in the queue.

## Not checked
The repaired version; 20 measured cases and the complete set of papers; Safari, phones and other graphics processors; a real loss or lack of memory of a device; the browser's software adapter; sizes above 131,371 unknowns.
