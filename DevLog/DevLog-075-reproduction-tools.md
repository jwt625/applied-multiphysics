# DevLog-075: reproduction and evaluation tools (chunk 4, lane 7)

Started: 2026-12-26 23:50 PST, base 5b59c0b. Scope: DevLog-083 sections 4 and 5.1 lane 7. Files: `packages/eval/**`, `packages/post/**`, `validation/paper-regression/**`, one skill, root `package.json` (scripts). The CI file is unchanged.
Written before any code of this lane and before its first run.

## 1. Plan

- [x] A. Test suite: measure every test file and every test, list the slowest, everyday command, complete command unchanged and in CI
- [x] B. Regression command: accepted values, daily step, continue a stopped run, faults found in step 0
- [x] C. Snapshot taken over, brought to the engine of 5b59c0b, differences recorded with their reasons
- [x] D. One result from two solves (two arms)
- [x] E. Temperature of a 3D solve on a mode cross-section
- [x] F. Overlap of two modes, with a sideways shift
- [x] G. Peak memory in the record of an evaluation run
- [x] H. Skill for the regression after an engine change

### A. Tests
- `packages/eval/scripts/tests.ts` starts every test file in its own process, several at once across packages, longest first. It reports wall time, processor time (much less sensitive to other load than wall time) and peak memory.
- Everyday command: all tests except those on a written list of slow ones; of these a changing part runs each day, so that every slow test runs again within a fixed number of days. The names left out are printed. Tests that are new or unknown to the list always run.
- Complete command: `pnpm test`, unchanged, also in CI.
- No test file is edited for speed.
- Comparison: the complete suite one file at a time, twice, gives the scatter of the baseline; the everyday command is compared with it by processor time and wall time.

### B, C. Regression
- The frozen numbers of a paper stay as they are. `manifest.json` (field `accepted`) and the folder `accepted/` hold for each run whose numbers moved on purpose the new numbers, the engine version, the largest change and the reason. A regression run compares with the accepted numbers where there are some, else with the frozen ones, and always reports the distance from the frozen ones too. So an unchanged engine gives "nothing moved", and one changed number is visible.
- `accept --from <report> --reason <text> <run>`: the only way to write them; refuses a run without a finished report, and a changed verdict unless `--verdict` is given.
- `daily`: a small choice of quick papers that together use every physics type of the set, within a few minutes.
- `--continue <folder>`: skips what that folder already finished on the same engine.
- Known faults to fix: a phantom empty column in CSV results (jacques2019), memory limits of two older scripts, a script that the engine now refuses by design (moldover1988).

### D. Two arms
Phase change of a push-pull device with half-wave voltages times length a and b of its arms, each computed as if both arms were equal (phase per volt and length pi/(2a) from each arm of a, likewise b):
`V L = 2/(1/a + 1/b)`; from index changes per volt of the arms, `V L = lambda/(2(|dn_A| + |dn_B|))`. General form: one target solves the same extraction for named arms (own parameters or model edits) and joins the numbers by an expression.

### E. Section of a 3D field
Point of the section (x, y) to 3D: `P = origin + x u + y v`, u and v orthonormal. Values come from the element functions of the 3D mesh, so a linear field is exact. Nodes of the section outside the 3D mesh are an error that says how many and where, unless a value for them is given.

### F. Overlap
`eta = |int a . conj(b) dA|^2 / (int |a|^2 dA int |b|^2 dA)`, a and b transverse electric fields (complex when the solution holds imaginary parts), b moved by (dx, dy).
Closed form for fields exp(-r^2/w1^2), exp(-r^2/w2^2) at distance d: `eta = (2 w1 w2/(w1^2 + w2^2))^2 exp(-2 d^2/(w1^2 + w2^2))`.

## 2. Tests and limits (written before the first run)

| Test | Reference | Limit |
|---|---|---|
| snapshot rerun on an unchanged engine | its own earlier run | same bits |
| regression with an altered number | the altered size | must be reported, exit code 2 |
| linear temperature on linear and quadratic tetrahedra, tilted plane | the linear function | 1e-12 relative |
| quadratic temperature on quadratic tetrahedra | the function | 1e-12 relative |
| overlap of Gaussian fields: equal, shifted, different widths | closed form above | 1e-4 on the fine mesh, error falls with refinement |
| overlap with complex phase factor | unchanged | 1e-12 |
| xu2020, both ribs moved 0.3 um the same way | stored 2.890220851169612 V cm (joined by hand) | 1e-6 |
| renaud2023, ribs moved 0.3 um, clamped and unclamped | 2/(1/a + 1/b) of the stored single solves 0.5993566765684782 and 0.6159466885600684; 0.571177757817304 and 0.5868545825676428 V cm | 1e-6 |
| two equal arms | the single solve | 1e-12 |
| everyday test command | complete suite | about one minute on a quiet machine |

The two paper results are known answers: they show that the handwork is gone. They are no new evidence.

Note after the run: the mesh of the Gaussian overlap test was not fixed in the plan. First version (corner averages) gave 8.6e-4, then a corrected recovery of the corner values gave 1.18e-4 with 160 cells over 16 um. The test now uses 38, 75 and 150 cells over 12 um; the limit of 1e-4 is as planned.

## 3. Results: tests

Complete suite, one file at a time, on a machine with other work on it (load 9 to 13):

| Run | Files | Tests | Failed | Wall | Processor time |
|---|---|---|---|---|---|
| complete, 1 at once, first | 177 | 1,085 | 0 | 363 s | 476 s |
| complete, 1 at once, repeated | 178 | 1,093 | 0 | 379 s | 486 s |
| everyday, 4 at once | 178 | 1,051 (46 slow ones left out) | 0 | 66 s | 269 s |
| everyday, 4 at once, final state, four runs | 179 | 1,055 (46 slow ones left out) | 1 in the first run (section 6), then 0, 0, 0 | 52, 52, 58, 63 s | 266 to 285 s |

| complete, `pnpm test` as CI runs it, final state | 179 | 1,101 | 0 | about 6 min | not measured |

Tests above 2 s in both complete runs: time of the second over the first run between 0.86 and 1.23, median 1.01.

Slowest tests (seconds, first and repeated run). The complete list of the 55 tests above 1 s (261 s of 379 s) is `packages/eval/scripts/slow-tests.json`.

| File | Test | 1 | 2 |
|---|---|---|---|
| mesh mesh.test.ts | refineUniform 3D, tet4 and curved tet10 cylinder | 30.4 | 30.1 |
| physics bloch-bands.test.ts | tutorial rods TM, band edges | 29.0 | 29.3 |
| physics geom3d.test.ts | blind via under a cap layer | 17.5 | 17.5 |
| physics prepare-materials.test.ts | tfln-mzm-eo, library dispersion | 14.9 | 13.7 |
| eval repro.test.ts | one result from two solves (new) | - | 11.4 |
| physics modes-dispersion.test.ts | G-TFLN group index | 9.0 | 9.8 |
| physics photonic-tfln.test.ts | CP-43 push-pull | 8.5 | 8.9 |
| eval measured-repeat.test.ts | MEAS-009 | 7.9 | 7.5 |
| physics bloch-bands.test.ts | empty lattice TM | 6.2 | 6.2 |
| eval measured-repeat.test.ts | MEAS-002 | 6.0 | 6.3 |
| eval measured-repeat.test.ts | MEAS-045 | 5.7 | 5.4 |
| physics bloch-bands.test.ts | empty lattice TE | 5.6 | 6.0 |
| eval repro.test.ts | a derived value | 5.3 | 5.1 |
| eval repro.test.ts | whole run | 5.0 | 4.8 |
| post r1-gates.test.ts | R1 gates 1-6 | 4.9 | 5.0 |
| physics photonic-tfln.test.ts | CP-44 device 2 | 4.8 | 4.4 |

## 4. Results: two arms

Limit 1e-6 against the values put together by hand (`packages/eval/scripts/two-arm-check.ts`, 74 s):

| Paper | Joined (V cm) | By hand (V cm) | Difference |
|---|---|---|---|
| xu2020 | 2.890220851169612 | 2.890220851169612 | 0 |
| renaud2023, clamped | 0.6075384480806957 | 0.6075384480806956 | 2.2e-16 |
| renaud2023, unclamped | 0.5789100579425464 | 0.5789100579425464 | 0 |

## 5. Results: regression

Engine of 5b59c0b (version 2110abd9f0e2), stored in the snapshot. Papers are solved with their frozen inputs, including frozen material files.
Step 0 had repeated all 68 paper runs on engine group 1 (version a6c1bb5bd971): 53 same bits, the others in the list below. For the engine of 5b59c0b, 26 runs were repeated here: those that had moved, and a sample of optical and thermo-optic models, because the later edits touch the refractive index and the loss tangent. The remaining runs were not repeated on 5b59c0b itself.

Same bits as frozen on 5b59c0b (13): densmore2009, jacques2019, krupka2006 (attempt 2), lin2022, nelan2022, renaud2023, sacher2014, schall2016 (attempts 2 and 3), seo2025, sun2025, xu2020, zhu2019.

New reference numbers (13 runs). No verdict changed.

| Run | Largest relative change | Where | Cause |
|---|---|---|---|
| godbole2026 | 8.0e-7 | edge position | tetrahedra rule |
| liu2020/attempt-2 | 3.7e-7 | f1 | tetrahedra rule |
| spinner1958 | 2.3e-10 | one frequency | tetrahedra rule |
| wood1989 | 3.2e-10 | brass, 0.277 | tetrahedra rule |
| wei2023/setup-maps | 1.8e-11 | map value | tetrahedra rule |
| malik2014 | 4.8e-12 | temperature | tetrahedra rule |
| wei2023/attempt-1 | 3.1e-12 | gap, one variation | tetrahedra rule |
| guo1990 | graded 2.1e-6; ungraded: list one mode shorter (6 values), later entries move up by one | disc modes 26 to 30 | tetrahedra rule |
| steel-bars | frequencies below 1e-7; twist share of two nearly equal modes 0.12 to 0.69 | one bar | tetrahedra rule |
| phinney2009 | 3.4e-2 | position at mesh level 2 only | slices follow the mesh level |
| ryu2012/attempt-2 | 1.9e-3 | span_1 at mesh level 2 only | slices follow the mesh level |
| loi2018/setup-3d | 1.8e-4 | bare_3d at mesh level 2 only | slices follow the mesh level |
| moldover1988 | 5 values of one side check missing, other numbers same bits | whole section under pressure | the engine refuses an undetermined displacement |

**The causes are shown, not assumed** (all with the engine of 5b59c0b):

| Edit taken back | Runs | Result |
|---|---|---|
| tetrahedra rule only (`AMP_TET_QUADRATURE=collapsed`) | the nine runs with this cause | same bits as frozen |
| tetrahedra rule and slices | loi2018, phinney2009, ryu2012 | same bits as frozen |
| slices only | loi2018, phinney2009, ryu2012 | 5.8e-13, 6.8e-11, 3.4e-9: what the tetrahedra rule adds |

The material values of 69ec490 and d2ad216 move none of these numbers: with the two edits above taken back, and the new material code still in place, every number returns to the frozen one. They act on measured cases that read the present library (step `merge`); those records were made again in the same commits.
No difference without a known cause is left, and none was taken over without one.

**Does it reproduce itself?** guo1990, liu2020, loi2018, wood1989 and curtis1938 repeated against the accepted numbers: same bits, exit 0. `verify`: every file as recorded.

**Does one command show a real change?** Vacuum permittivity raised by 1.0e-4 for a trial (undone after it), then `stage ingerly2019 kittlaus2020 heldenfels1952`: ingerly2019 1.1e-4 and kittlaus2020 1.0e-4 moved, the purely mechanical heldenfels1952 same bits, exit 2. The engine from before 2026-12-26 (`--engine 1c852cb7eab9`) gives the frozen numbers of guo1990 and wood1989 bit for bit.

**`daily`:** 11 runs, same bits, 175 s with one at a time, load 8. Not covered: `emw-2d`.

## 6. Open finding: a mode missing once

In one run of the short command (2026-12-27 01:38 PST, load about 16) the test "em-modes without coupled inputs is the plain path" of `packages/physics/test/photonic.test.ts` failed: the same model solved twice in one process gave two modes once (2.4472, 1.7713) and only the second one the other time. No warning came with it. The same state passed `pnpm test` minutes before. Repeats of that file: 0 failures in 12 alone and 32 with 4 at once; the test by itself 8 of 8. This lane changed nothing in `packages/physics`.
Then 100 more with 4 at once: 1 failure, so the fault is real, at about 1 % under load. To repeat it, in `packages/physics`, 4 at once, 100 times: `node --max-old-space-size=1536 --test-skip-pattern="G-TO1 Si strip" test/photonic.test.ts`. Next step: some hundred repeats each with `--no-maglev`, `--no-use-osr` and without; a clean series with one of them points to the compiler.
Cause not found. A fault of the compiler in Node 23.7 is possible (DevLog-054 and DevLog-079 hold two such cases), but not shown. It matters because a lost guided mode would be a silent wrong answer.

## 7. Limits

- Section of a 3D field and overlap are library functions of `packages/post`; no spec field or workbench control uses them yet.
- Overlap uses the scalar product of the transverse electric fields, not the power form with the magnetic field: good for modes of similar polarisation and index, no full facet model (no reflection, no index step).
- The mode fields are constant per triangle; the corner values are recovered. The error falls with the square of the element size where the field is smooth, slower at corners and index steps.
- Joined arms assume that the arms do not influence each other (separate solves).
- Peak memory is the peak of the whole process, so cases that run in one process share it.
- The everyday test command leaves out most tests above 1 s on a given day; every one runs within 7 days. A merge needs `pnpm test`.

## 8. Progress

- 2026-12-26 23:52 PST: Plan written. Working copy at 5b59c0b.
- 2026-12-27 00:01 PST: Built: section of a 3D field, mode overlap, joined targets, accepted numbers, daily and continue steps, peak memory, test command, skill. First complete test run one file at a time: 1,085 tests in 177 files, 363 s, 476 s of processor time, 0 failed. Second run for the scatter is running.
- 2026-12-27 00:15 PST: Baseline repeated, list of slow tests written, everyday command 66 s. Two-arm check passes. Engine of 5b59c0b (version 2110abd9f0e2) stored in the snapshot, `verify` clean. Papers without a result on this engine are being repeated.
- 2026-12-27 01:19 PST: 26 paper runs repeated on 5b59c0b, causes tested by taking single edits back, 13 new references accepted. Condition of the coordinator built in: the short test command names itself incomplete and refuses to run on CI.
- 2026-12-27 01:25 PST: A second `snapshot` changes only the date in the manifest. Trial change found by one command. Complete suite, as CI runs it, is running.
- 2026-12-27 01:41 PST: Complete suite 1,101 of 1,101. One failure in a run of the short command, see section 6; more repeats are running.
- 2026-12-27 01:46 PST: Short command three times more: 0 failed, 52 to 63 s. The lost mode came back once in 100 repeats. Patch made.
- 2026-12-27 03:19 PST: Three weak spots from the audit fixed. (1) A grading script that fails gives status `failed` and exit 1, and `accept` refuses the run; before it was only a note, and unchanged numbers read `same`. Tried on xu2020 with a broken `compare.ts`, alone and with one stored verdict flipped: `failed`, exit 1 both times. (2) A second `accept` keeps the earlier acceptances with date, reason, engine and numbers (`accepted/<run>/earlier-<n>/`, `earlier` in the manifest); `verify` covers them. (3) Element types without shape functions here (hex20, prism6) stop with their name instead of "outside the model"; the engine has no hex20 elements. Test added for a linear vector field on a section tilted about two axes: every component within 4e-10 (the limit) on values of some hundred. Checked with Node 24.24.0.
- 2026-12-27 03:22 PST: Two messages made plainer. (1) Tables are paired by column name; new and missing columns are named in the report, only a missing one counts as a change. The "moved, infinite" of jacques2019 in the audit came from the table reader before 5b23cec: the present reader gives difference 0 on the same tables (152 and 144 values). (2) A file that a script does not find is named by its path in the folder of the run, before it was cut off. For cai2019 and huang2019 it was the answer key, which the audit copy did not hold. Such a run is now `failed`; with the key huang2019 reads `same`. huang2019 has no pass or fail rows ("report only"), so 0 graded is right.
- 2026-12-27 05:55 PST: Order of equal modes. steel-bars differed from the accepted numbers in two twist shares of bar A11, a cube with two twisting modes of equal frequency: since 4d2b10e modes are sorted by eigenvalue, and the script records the share of whichever comes first. New rule `unordered` in `scripts.ts` leaves these four shares out and says so in the report; the sum over the pair cannot be formed, because the result file holds only one of the two. steel-bars accepted again (frequencies agree to 3.3e-15, 43 of 43 pass), the earlier acceptance is kept. A paper whose table has no pass or miss now reads `no verdicts` instead of `0 graded` (huang2019). The number of graded values counts only verdicts of simulated values (steel-bars 43, before 98: marks and reported values were counted too). Memory value of huang2019 raised from 900 to 1,300 MB: its solve reached 1,580 MB and was stopped at 1,550. CI also runs `deploy/worker.test.mjs`.

## Time budget of the CI job "test" (2026-12-28)
- 2026-12-28 00:46 PST: a run was cancelled at 3 min 1 s although every step had passed. Two causes: 45 test files had no recorded time, counted as free and all started first (one takes over 20 s); and files that had started ran on past the 80 s, which counted from the start of the tests and not of the job.
- Now a file starts only if its recorded time, scaled by how slow the machine has been so far, fits what is left until second 125 of the job. Order: test files that changed, tests of changed packages, the others; the cheapest first in each group. What is left out is printed, and so are files without a recorded time. A run in which no file fits fails. The limits of the jobs are unchanged (3 + 2 min).
- Times of the 45 files measured and added to the list; `--write-slow` now keeps the entries of files that are not in the run. 34 tests over 0.5 s are new in the list of slow tests, so CI leaves them out; `pnpm test` runs them.
- Tried on this machine as if the steps before the tests had taken 73 s, as on the cancelled runner (`--since`, `--slower`): 1.9 times the recorded times, end at second 125, 235 of 253 files; 2.9 times, 128 s, 197 files; 4.2 times, 125 s, 148 files. The cancelled runner took about 3.5 times and ran 44 files.
