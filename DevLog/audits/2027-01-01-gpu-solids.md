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

# Round two: repaired version

| Field | Value |
|---|---|
| Audited | commit 2cdfda36 (release 0.3.8 merged in), then the last repairs in 94aec3a8 |
| Time | 2027-01-01 05:26 to 06:31 PST |
| Verdict | **Ready to merge.** The three blockers of round one are repaired, none is left |

## The three blockers, run again
1. **Wrong numbers from the device:** 28 of 28 altered readbacks end in a right answer, on both commits.
2. **Waits without an end:** no answer to the request for a device: processor after 5.2 s, next solve at once. Silence in compiling, in `popErrorScope` or in reading: processor after 30 s, and the device is not asked again. The same in Chrome. Stop during each of the 44 waits of one solve, and during the request: the run ends within 25 ms, the next solve is right.
3. **Two runs in one worker, Chrome:** record of the solver there in 6 of 6 (two models, second Compute after 120, 250 and 400 ms).

## New code
- `packages/core/src/turn.ts`: a run stopped while it waits never begins and does not let others pass; a run that fails frees the next one. A run that starts another run waits for ever. The comment there says so, and nothing in the repository does it.
- **Limit of 5 s for the start:** 12 new starts of Chrome with Compute as soon as the page allowed it, 4 of them with six busy processes: adapter and device together 2.0 to 18.0 ms. Slower computers: not measured.
- **Found on 2cdfda36, repaired in 94aec3a8:** (a) the fresh residual was compared with the fresh one before; two at round-off never passed, so a stiffness contrast of 1e6 and a moved beam 1:400 went to the processor after 7 rounds. (b) The same when all support forces are zero. No wrong value in either. Both stay on the device now.
- Still given to the processor, with a note: beams 1:500 and longer held at one end, cells stretched 1:50, contrast 1e6 with a Poisson ratio of 0.45, and the library model glass-panel-buildup-step.
- **Moved support:** compared with the same body at rest, the device is off by at most 6.7e-6 of the largest stress in 30 slender beams (one of them solved on the processor), the processor by up to 9.2e-3 when the movement is large against the load. That weakness of the processor path is older than this change.
- **Edges that carry load:** on 2cdfda36 the note could be missing on the device; displacement and largest stress were the same to 6e-13. In 94aec3a8 the device named every loaded edge that the processor named in 23 cases, and a few with very small forces that the processor does not. Not a blocker. The new test fails on 2cdfda36, as it should.

## Other checks
- **Library models, device, 94aec3a8 against 2cdfda36:** 10 runs, other notes the same, fields within 4.2e-8 of the largest value, 9 on the device on both commits. Support forces that are zero by balance are rounding in both.
- **Tiny part on a large block,** not finished in round one: 4 sizes, within 3.1e-7.
- **Measured cases, 2cdfda36:** the 20 left: 15 the same, 4 within 2.5e-11, MEAS-059 not repeated, because its values come from the run of the paper. MEAS-053, -052, -038 and -037 give the same differences on release 0.3.8 (8.1e-7, 2.1e-10, 1.4e-10, 4.3e-11), so this change is not their cause. These runs never use the device.
- **Processor path:** 6 models, 10 studies, same bits as release 0.3.8.
- **Gates, 2cdfda36:** type check, all tests of core, physics, mesh, post and web, build with private check. **94aec3a8:** type check, build with private check, tests of the device, the solid and edge supports and `geom3d`.
- **Chrome, 2cdfda36:** four models at 1440 and one at 390 pixels, pictures and log right; no WebGPU, no adapter, failing adapter, device destroyed: processor with a note; sweep of 8 on one and four workers right. **Firefox, 94aec3a8:** 3 of 3 starts on the processor with a note. The missing answers of round one came from the test, which used one profile twice.

## Timing, whole run, 94aec3a8
Alone on the machine, Node, median of 5, ms.

| Model | Unknowns | Processor | Graphics processor | Factor |
|---|---|---|---|---|
| hot-arm-actuator | 75,675 | 1323 | 674 | 1.96 |
| flexure-gripper | 101,205 | 1051 | 448 | 2.35 |
| folding-table-load | 131,371 | 2296 | 926 | 2.48 |

The entry in `CHANGELOG.md` gives the times of round one. They are within 3 % of these, and "1.9 to 2.5 times" holds.

## Not checked
Chrome on 94aec3a8; MEAS-059 and the complete set of papers; Safari, phones, slower computers and other graphics processors; a real loss or lack of memory of a device; sizes above 131,371 unknowns.

# Round three: fallback by chance

| Field | Value |
|---|---|
| Audited | commit b057a841, against release 0.3.12, each in a clean copy |
| Time | 2027-01-01 09:54 to 10:06 PST |
| Verdict | **Ready.** No blocker |

- **Wrong answer accepted:** none. 28 of 28 altered readbacks right. A kernel that keeps the answer far too early, or after the first step, ends on the processor with a note; one that never keeps it still gives a right answer.
- **Difficult bodies:** 43 cases, 6 solves each with the clock at 0.01 to 30 times its speed: beams to 1:2000, plates to 1:500, stiffness contrast to 1e9, crystals close to incompressible, soft foot, small foot, flat cells, no supports. On this commit each case goes the same way all 6 times and gives the same bits. On 0.3.12, 6 cases went both ways. No case left the device. Where a beam now stays on it, the difference to the processor is the same as in the solves that 0.3.12 accepted.
- **Longer before the processor takes over:** yes, for beams held at one end that do not fit. 240,000 unknowns, beam 1:800: 3.3 to 4.0 s, before 2.3 to 2.4 s, processor alone 2.0 s. Small ones 0.3 to 0.7 s, before 0.2 to 0.5 s. It always ended: at most 7 rounds of 600 steps.
- **Told error:** for slender beams near the limit it can be smaller than the difference to the processor: 9.9e-6 told, 3.7e-5 found for a beam 1:400 with 120,000 unknowns. The same on 0.3.12. There the processor is the one that is off: its support force misses the load by 3.9e-5, that of the device by 6.4e-12.
- **Chrome 159:** four models (gripper, table, hot arm, via array), 20 solves each in four new browsers, two of them with a changed clock: the same bits every time. Stop during a solve ends at once and the next solve is right; a second Compute keeps its solver record; a device destroyed in the solve ends on the processor with a note.
- **Node:** device destroyed at 7 places and between solves, refused buffers, bad kernels, Stop, two at once: all right.
- **Small remark:** the check `rel > 1e6` in `solid-cg.ts` still looks only at the last step of a batch, so a rise above it in between could be seen or missed by chance. Not seen in any case.

Whole run, Node, median of 5, two series each, ms:

| Model | Processor, 0.3.12 | Processor, b057a841 | Graphics, 0.3.12 | Graphics, b057a841 |
|---|---|---|---|---|
| hot-arm-actuator | 1324, 1340 | 1339, 1325 | 679, 731 | 700, 714 |
| flexure-gripper | 1049, 1056 | 1064, 1051 | 451, 484 | 461, 474 |
| folding-table-load | 2303, 2319 | 2338, 2333 | 931, 961 | 953, 967 |

No loss: the two commits differ by less than two series of the same commit.

Not checked: other graphics processors and browsers, measured cases and papers, type check and the complete tests.
