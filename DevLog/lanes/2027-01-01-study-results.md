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

# Step 2: results of every study kept
Base: release 0.3.6 (branch `keep-studies`), carried over by hand onto the repairs of its audit.

## Rules
- Limit for fields and meshes of the studies that are not shown: a sixteenth of the memory that the browser names, at most 512 MB; where it names none 256 MB, on a touch device 128 MB. These shares are choices. The evidence on devices is in the research note on browser memory (quarter of the named memory for the solver, pages on phones ended at about 1.5 GB). The shown study comes on top; a shown sweep has its own limits as before.
- Dropped first: the fields of the study not used for longest. They are dropped before the next solve starts. Since they are plain arrays, the browser frees them seconds later and not at once (same note), so for that time both can be in memory.
- What stays: single numbers, tables read before, and of a sweep the values of every point. The plot then says "its fields were dropped to save memory, its numbers and tables stay" with the button of that study. A point of a sweep is solved again when it is shown, as before.
- A point of a sweep stands for the study it repeats, always with the label of the point, when that study has no results of its own on the present mesh, or when the visitor picked the point (list above the picture, row in the settings, animation, agent). "Model as written" goes back to the study's own results. One rule for all readers: `Session.answers` for the shown solution, `Session.resultsFor(study)` for a named study.
- `showStudy(study)` brings a kept run into view; the workbench calls it when a plot of that study comes into view and no run goes on. A failed or stopped run leaves the others.
- An edit under `studies` marks only the studies it changes and those that name them; all other edits mark all. After another geometry or mesh nothing is read on the old mesh.

## Every place that reads results, and the study it uses
| Place | Study |
|---|---|
| Table tab (`workbench/Bottom.svelte`) | each study that the table reads, `resultsFor`; row per point for a sweep |
| Pinned probe (`Bottom.svelte`, `pin`) | the solved study (names the dataset of the new item, no value is read) |
| Line plots (`gfx/Plot1D.svelte`, `results/plot-data.ts` `plot1dData`) | per item the study of its dataset, `resultsFor`; a point is named in the legend |
| Live line plots (`plot-data.ts` `growsLive`, `liveRun`) | the study that is being solved |
| 2D and 3D field, marks, lines, arrows, slices, probe, hover (`gfx/Graphics.svelte`) | the shown run (`runOf`, `answers`); refused when the dataset is of another study |
| Value marks of the 2D quick view (`Graphics.svelte`, `headlines`) | `answers` |
| Opening field of the quick view (`openingItem`) | `answers`; other studies name the quantity only |
| Cut planes, edges, mirrored bodies (`gfx/DatasetView.svelte`) | the shown run (`runOf`) |
| Pictures and GIFs | what is drawn |
| Headline numbers (`ui/Headlines.svelte`) | `answers`; the label of the point is in the tooltip |
| Headline number of Play (`play/HeroHead.svelte`) | the solved study (Play has no sweeps) |
| Accuracy levels (`post/accuracy.ts`), mesh convergence (`session.svelte.ts` `meshValues`) | study of the shown run, with the repeated study at a point |
| Values kept per sweep point (`evalPoint`, `followSweep`) | the sweep and the study it repeats, at that point |
| Sweep curve tab (`SweepPlot.svelte`) | the shown sweep, else the one shown last; named there |
| Modes, mesh, memory, convergence tabs | the shown run, no dataset |
| Agent (`results/eval-host.ts`) | study of the dataset, `resultsFor`; the answer names study and point |
| Names offered in expression fields (`results/session-names.ts`) | `answers` |
| First plot and table (`state/first-results.svelte.ts`), templates of new plots (`plot-ops.ts`) | the solved study, the sweep first |
| Steps offered and run state (`workbench/Settings.svelte`) | study of the node, `resultsFor` |
| "Compared" and "Measured" tabs | recorded numbers from files |

## Progress of step 2
- 2027-01-01 02:29 PST Started on 0.3.6, merged by hand.
- 2027-01-01 02:38 PST One rule for points of a sweep written, tests extended.
- 2027-01-01 02:56 PST The pair check found that the legend cut off the label of the point for long names; repaired.
- 2027-01-01 03:02 PST The type check found seven faults. Six were places that took the name of one study and now got a list; they would have used the first study of the model. They ask for the solved study itself now (`ownStudy`).
- 2027-01-01 03:04 PST In the page the bar said "solved 0.0 ms" when a kept sweep came back; repaired.

## Checks of step 2
- Type check of the whole app in one run: 0 errors (03:16). Web tests: 710 pass, 0 fail (run ended 04:21).
- Real page at 1440 and 390 px, `bragg-mirror-ports` with its whole sweep of 33 points computed by the button (11.0 s and 9.8 s): field and table of the repeated study per point with label; another point picked; the study computed by itself, sweep kept; a point picked beside it and back; fields dropped (limit made tiny), the message, its button, tables still there. No page errors.
- Ordered pairs of studies, coarse meshes, sweeps cut to 2 points: 103 of the 138 models with several studies, 452 pairs and 128 points of sweeps, 3858 reads, 0 faults. One sweep (`thin-nitride-strip-top-oxide`, `sweep_top`) does not solve on the coarse mesh. The other models, all 3D, were not checked.
- Memory in the page (`bent-tapered-steel-strip`, Chrome, after garbage collection, arrays outside the heap): 46 MB when opened, 55, 64 and 73 MB after one, two and three studies, 55 MB with the limit set to 1.28 MB. The heap stayed at 53 to 58 MB.
- Agent tests and the test of the test command: 86 pass, 0 fail.
