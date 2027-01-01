# Results of several studies side by side (lane, DevLog-101)

Base: branch `study-results`, release 0.3.5. Owns `apps/web/src/lib/workbench/session.svelte.ts`, `sweep-evals.ts`, `lib/results`, `lib/post`, `lib/state/study-results.ts` and the places that read them, `CHANGELOG.md` (Unreleased). Not touched: engine packages, `lib/setup`, `lib/schema`, `lib/ui`.

## Cause
`runStudies` (`lib/results/api.ts`) names the studies that a run answers for. It names three kinds besides the solved one: the study that a solved sweep repeats, every sweep over the solved study, and every other sweep over the same study. So one solve of `s` counts as the sweep (the table gets one row with the values of `s`), and the last point of the sweep counts as `s`. An unknown name falls back to the first study. The session also keeps one run only, and drops the sweep when a single study is solved.

## Plan
1. Release 1, alone: a run answers for its own study and no other. Every reader asks that one rule (tables, line plots, 2D and 3D, evaluations, headline numbers, agent). Where a study has no result: a plain sentence and the button that computes it. Tests per route that fail on the code of 0.3.5; program check over all ordered pairs of studies of the library on coarse meshes.
2. Results of every solved study are kept. Tables and line plots read the run of their study; a 2D or 3D plot brings the run of its study into view. Fields have a budget that follows the device, the study not used for longest gives its fields first; numbers and tables stay.
3. Clicks at 1440 and 390 px, memory before and after, tests, changelog.

## Library
138 of 297 models have more than one study: 70 with 76 sweeps (no sweep over a sweep, no combined dataset), 68 without. In 4 models two sweeps repeat the same study.

## Progress
- 2027-01-01 00:40 PST Code read, cause found, list of models made by a script. Plan written.
- 2027-01-01 00:47 PST Step 1 written. New test on the real session (`test/session-host.ts`): on the code of 0.3.5 it fails on every route (tables, single evaluations, values on datasets and nodes, 2D and 3D, marks, line plots, agent, points of a sweep, headline numbers; line plots only when the single study is solved first), now it passes.
- 2027-01-01 01:45 PST Step 1 checked, handed over for release alone. Step 2 is written but not part of this change; it follows separately.

## Checks of step 1
- Web tests, run in three parts: 700 pass, 0 fail. After a later type-only correction of `test/session-host.ts`, `study-results.test.ts` was run again: 19 pass. `packages/eval/test/tests-command.test.ts`: 7 pass.
- Type check in parts (session and results with tests; Bottom, SolveStudy, GfxStatus, Plot1D; Workbench): 0 errors, 1 warning. The check of the whole app in one run needs more than 2 GB and was not completed.
- Ordered pairs of studies, coarse meshes, sweeps cut to 2 points: 88 of the 138 models with several studies, 378 pairs, 2939 reads, 0 values of a wrong study. One sweep (`thin-nitride-strip-top-oxide`, `sweep_top`) does not solve on the coarse mesh. The other 50 models were not checked.
- Page at 1440 and 390 px with `microactuator-legs-in-gas` (two plain studies): tables, line plot and 3D map show their own study or "no results yet" with the button, no page errors. Computing a sweep by its button was not clicked (over 2 GB); the Node tests cover it.
