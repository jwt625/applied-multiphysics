# Lane B: measured examples in the dashboard

Contract: `DevLog/DevLog-082-measured-examples-loop.md`. Owns `apps/web/` and this file.

## Plan
- [x] `src/lib/measured/record.ts`: pure reader of `amp-measured/0`: shape check with reasons, pass counts per model, condition -> param patch. Unit tested in Node.
- [x] `src/lib/measured/files.ts`: lazy raw glob of `eval/measured/*.json` (malformed JSON is reported, not a build failure). Counts for the landing and the picker are computed at prerender from the same files (`+page.server.ts`), so no request and no layout shift; full records load when a model is opened.
- [x] Catalog: `catalog-measured.ts` (id, plain title, category, physics, dimension, tags). No numbers and no pass state typed: `withMeasured` fills them, "no result" without a record.
- [x] Evidence filter "Measured" (then "all pass" / "with misses") in landing and picker, across the physics categories; no duplicated entry. A tag with the count (e.g. 1/4) on each card and row, same size for pass and miss.
- [x] Workbench: bottom tab "Measured", open by default for these models; table condition / measured / simulated / error / limit / result; row click sets the params (one undoable edit, params of other rows go back to the model's values) and the study; "i" popover with citation, DOI link, assumptions (from the model's `assumptions`), known issues, run date.
- [x] Previews for the new models; tests; base-path build; screenshots at desktop and phone width; check that nothing of the private set is in the build.

## Log
- 2026-12-26 14:02 PST: plan written; originals copied to the session scratch folder. No record or model of lane A exists yet.
- 2026-12-26 14:15 PST: first pass done and served locally (port 47461, frozen copy of the build outside the repo). 9 models of 8 papers have entries, previews and tables.
  - Counts use graded values whose reference is a measurement; the authors' own simulations and calculated references are listed under their own heading and never counted.
  - Assumptions come from the spec's `assumptions` and from the "Assumed: ..." sentence in the comment block at the top of the sims file.
  - A value computed from several solves (no params, no study in the record) cannot be set by a row click; the tooltip says so.
  - Phone: the pane switcher was cut off for models with several physics or studies; the toolbar now grows and the physics label is hidden there. Tabs use a fill instead of an underline for the active state.
  - Checks: `pnpm check` 0 errors; base-path check 27/27 (hooked build, before the last two small edits); private set: 0 hits in the build. `pnpm test` 155/156: the shipped-records test fails on purpose until the entries below exist.
- 2026-12-26 14:37 PST: second pass done, release candidate built from a copy of the tree with the 79 tracked sims and the 17 models of the 16 records, served locally on port 47467 (47461 keeps the first pass).
  - Opening view of a measured model: the first entry of `results.plots` that reads the solved study, line plots included (`firstPlotForStudy`). Convention for new measured sims: list the plot of the measured quantity, or the closest field, first.
  - 2D view: a field is drawn only where its physics is solved (domain mask; the zero fill no longer enters the colour range). Found on the way: a new coefficient texture overwrote the mask texture in the renderer; fixed by selecting its texture unit first.
  - 2D view: a static field of a mode solve (temperature, voltage) is shown in its own unit, no longer normalized like a mode. Leaky modes open on the lowest-loss mode. Length unit follows the framed region.
  - Line plots: eigenmode displacement normalized; coordinates on x in the length unit of the line.
  - Region of interest for heaters, ring, strip, rib, both modulators, coplanar line (`heroes.ts` FOCUS).
  - Previews of measured models show the opening view of the workbench (`scripts/previews.ts`).
  - Cards wrap their tags. Tree marks the shown plot with a fill. Rows without a setting say so in the row.
  - Pending values are counted apart ("4/4, 4 pending"), never as pass or miss; the reason is in the row tooltip.
  - Checks: `pnpm check` 0 errors, `pnpm test` all pass, base-path check 27/27, one browser solve per study of all 17 models, 0 private hits.
- 2026-12-26 15:28 PST: third pass (five more papers, six models) and the library filters.
  - Phone: each measured row puts its condition on its own line, the values below; the Result column is on screen at 360 and 390 px for all 23 models.
  - A click on a measured resonance shows that mode (nearest eigenvalue within 0.5 % of the recorded value); before, the plot group kept its fixed step. The Modes table does the same.
  - A table graph over a parametric study is drawn against the swept parameter for all points (`plot-data.ts`); previews wait for the whole sweep.
  - Filters: `src/lib/library/filters.ts` + `FilterBar.svelte`, used by the landing page and the picker. Physics, Dimension, Example type, Result; OR inside, AND between and with the search; counts per option. Landing URL: `q`, `physics`, `dim`, `type`, `result` (comma-separated). The page had no filter parameters before. The eval-class and engine-module filters of the picker are gone (the search still finds module names and case ids).
  - Example type: `src/lib/library/example-types.ts` only. Taken from the `form` of the references of the eval cases and the sims headers; `test/filters.test.ts` fails when a listed model has none or disagrees with its cases. "Measured data" only where a measured value is graded.
  - `scripts/e2e-smoke.ts`: a model that opens on a line plot passes when a curve is drawn; it fails when neither map nor curve is shown.
  - 2026-12-26 15:31 PST: `FilterBar.svelte` takes `defs`, `counts` and `countTip`, so the Materials pages can use it. Checks on a clean tree with finished models only: `pnpm check` 0 errors, 163 tests pass, base-path check 27/27, smoke of the 23 measured models 23/23 and landing pass, filters checked in the browser at 1440, 390 and 360 px, private check clean.
- 2026-12-26 16:25 PST: icons on the cards, 17 more measured models, one release.
  - Icons: `src/lib/icons/` (`map.ts` is the one map, `Icon.svelte`, `PhysicsIcons.svelte`, `svg/`), inlined at build. Card layout 3 (Wentao's choice): physics icons in coupling order on a plate in the lower right corner of the preview, result tag and dimension below. Line plots and `hot-arm-actuator` are drawn smaller, above the plate (`landing/previews.ts` `abovePlate`). Same icons in picker rows, workbench title and hover card (`library/HoverCard.svelte`, one per page, also on keyboard focus, not on touch). `FilterBar` options take an optional `icon`.
  - Measured view: Blind / Not blind headings and a link between the two silicone models, `later_findings` behind the "i", limits always with a unit ("0.7 ksi", "0.2 points", "0.35 abs.").
  - A row click also picks the mode when the study has no plot group; a field of a study with one physics is drawn only where that physics is solved.
  - `openingStudy` is stated whenever a model has more than one study. Sims changed: `pzt5a-disc-resonances` (search from 50 kHz, first radial mode), `folded-channel-acoustic-cell` (field plot first, not the 41-point sweep), `al-si-plasmonic-slot` (plot names the first mode, which is the graded one). Regions of interest for seven models (`play/heroes.ts`).
  - Example types: textbook removed from `cpw-sapphire` and `micro-coax-lgeom`; "No reference" is now "No graded reference". Phone header no longer wider than the screen.
  - Checks on a clean tree from the last commit plus these files: type check 0 errors, 180 tests, base-path check 30/30 without a logs folder, 18 models and landing smoke pass, 113 cards at 1440, 390 and 360 px without a wrap, private check clean.
- 2026-12-26 17:03 PST: second release, cases 036 to 053 (18 papers, 25 new models, 17 of them listed; `steel-bar-rectangular` existed).
  - Helper models: `src/lib/library/helpers.ts` (`HELPER_OF`). A model that only supplies some values of a table is in the catalog but has no card and is not in the picker or the totals. Main and helper show the same table and count; rows of the other model link to it ("own model").
  - Values solved with the clamped and with the unclamped crystal are one point, within the limit only when both are (`pointsOf` in `record.ts`): 4 of 7 for the visible-light modulator, computed and tested, the same on card, hover card, filter, picker and measured tab.
  - Known issue is always written out above the table, with "not strictly blind" where it applies; such a record comes first. Later findings carry their date and "not blind". Rows with other inputs stand under "Variation with other inputs, not the result".
  - `time` in `catalog-measured.ts`: a line in the measured tab, the hover card and the Compute tooltip for tables that took over a minute.
  - One set of result words: "within limits", "outside limits", "not graded", "pending", "run error", "not compared"; with a count "7/9 within limits"; rows "within limit" / "outside limit". Open values: "4/4, 4 pending".
  - From the audit of the first release: graded rows never stand under "Not blind", dated findings of 033 to 035, error tooltip with the absolute value, filter "Axisymmetric (axisym)", record test reads later findings. Card titles use up to two lines and no longer repeat the coupling that the icons show; none is cut at 1440 px, four long ones at 390 px.
  - The two failing tests: `measured-facts.ts` was older than the new records, and the reader of assumptions did not know "Assumed (remark): ...". Expected values untouched.
  - Case 017 solved again with the 15:53 defaults of `pzt5a-disc-resonances`: 17 of 17, every value identical to the record.
  - Plot order changed (opening view) in `folded-spiral-heater-switch`, `visible-ln-mzm-oxide-gap`, `nitride-loaded-ln-mzm` and their unclamped partners; line plot `E_line` added to `inp-multimode-coupler-overlap`.
- 2026-12-26 17:23 PST: two requests of Wentao for the second release.
  - Source link: GitHub mark (`src/lib/ui/GitHubMark.svelte`, Octicons, MIT, `NOTICE`) in the headers of the examples and Materials pages, now also on phones in Materials.
  - Compute opens the Progress tab at once, on a phone the panel too (`session.startSeq`: Compute button, case-value button, agent runs; not edits or drags). Once per run: a tab picked meanwhile stays, and nothing switches at the end. Progress ends with "Solved" or the reason of a failed run.
  - Tests: `test/controls.test.ts`, and `controls` in `scripts/e2e-smoke.ts`.

## Adding a model
Checked against measured data:
1. `sims/<id>.yaml` with `# eval: [...]` and the record in `eval/measured/` (`sims` names the model). List the plot of the measured quantity first in `results.plots`.
2. One line in `src/lib/library/catalog-measured.ts`: category and tags (a shorter title if the one of the sims file is long).
   Over a minute for all values: add `time`. A model that only supplies part of a table: a line in `helpers.ts`.
3. `pnpm measured`: reads title, physics, dimension, couplings, cases and example type, builds, makes the missing previews.

Other models: a catalog entry, one line in `example-types.ts` (type) and one in `REFERENCES` there, then the previews (`scripts/previews.ts`). A new physics needs an icon: file in `icons/svg/`, entry in `icons/map.ts`. `test/icons.test.ts` names what is missing.
