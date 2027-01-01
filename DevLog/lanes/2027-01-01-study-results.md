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
- Dropped first: the fields of the study not used for longest. The choice is made before the next solve starts. After a single solve the shown solution is still referred to until the new one arrives, and plain arrays are freed seconds later and not at once (same note), so for that time both can be in memory.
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
| Values kept per sweep point (`readPoint`, `followSweep`) | the sweep and the study it repeats, at that point; handed out by `Session.present` only |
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

# Step 2, repair after the audit
Fault: after a change of an evaluation, a sweep that was kept, or shown without a point, went on showing values of the old one, without a mark. `followSweep` worked on the shown sweep only, and only with a solution in view. Main (0.3.6) has the second half of it.

## Rule
A kept value is shown only if what it was read from is what the model says now: item (expression, unit, selection, method, steps), group, the datasets under it, and the values of the params that these name. `state/read-from.ts` decides; sweeps pass through `presentEvals` in `Session.present` on their way to every reader, tables of a dropped study through `keptTables`. There is no second way to these values.
- Each point keeps its readings with what they were read from (the last 12 versions of an item), so Undo makes the old ones right again without the fields.
- Changed items are read again at every point of every sweep, shown or kept: with its fields, or from the single numbers of the solver where the item needs no field. Else there is no value, and table, curve and agent say that the study has to be computed again.
- A param that only evaluations name does not put results out of date. Results that are up to date are now read with its present value, also those of single studies; before, they stayed with the old value and had no mark.
- After a change of the model the old values stay, all marked as out of date, now in the Sweep tab too.

## Also repaired
- A failed run keeps its message when kept results are shown; they are not brought back by themselves after it.
- `showStudy` takes the study out of the list before it looks at the limit.
- A table over several studies shows the kept rows of a dropped one (`mergeTables`).
- Labels of studies instead of their names in the Sweep tab, the line of the table and the legends.

## Progress of the repair
- 2027-01-01 05:02 PST Written, with tests in `test/changed-evaluations.test.ts`.
- 2027-01-01 05:23 PST These tests pass on the repair and fail on d4371a2a. They found two faults of the repair itself (single numbers were not read again without fields; a column took the empty unit of a point without a value).
- 2027-01-01 06:34 PST In the page: a table over a sweep with a column for the frequency showed that of the chosen point in every row, also in 0.3.6. Repaired (`tableOverSweep`).

## Checks of the repair
- `test/changed-evaluations.test.ts`: 9 pass on the repair, 9 fail on d4371a2a (06:39). Four states of a sweep (kept with fields, kept without, shown without a point, shown at a point), six changes of evaluations, each at once, after reading again, and after Undo, against a second session that solves the changed model.
- Type check of the whole app: 0 errors (06:44). Web tests: 719 pass, 0 fail (ended 06:47).
- Page, `bragg-mirror-ports` with 5 points, 1440 px (06:48, final code) and 390 px (06:34, before the mark in the Sweep tab was moved and the frequency column repaired): all five rows change with the expression, Undo, mark after a change of the model, message for points without fields. No page errors. The open curve brought the sweep back into view, so the state "kept beside `s`" was checked in Node only.
- Not checked: the table over two studies in the page (only the function that joins them), the message of a failed sweep in the page, agent package tests after the repair, the pair check over the library, production build, smoke, other browsers.
