# Audit: results of every study kept (branch `keep-studies`, commit d4371a2a against 0.3.6)

Independent audit, 2027-01-01, on a tree made with `git archive`. The auditor built none of it. Status: first round, page checks open (last section).

**Not ready.** One blocker with several ways to reach it: wrong values after an edit of an evaluation.

## Blocker: a sweep keeps values of an evaluation that was changed, without a mark
- Reproduce (`bragg-mirror-ports`): compute `sweep`, compute `s`, change the expression of the first item of `ev_sweep` from `w.S11_abs^2` to `w.S21_abs^2`, open `tbl_sweep`. On a coarse mesh four of five rows still show the reflectance, the row of the active point shows the transmittance (0.0249 becomes 0.9751). Nothing says "stale". The line plot keeps the old curve. With a tiny memory limit all rows, and the answer of the agent, stay old.
- The same happens to groups of the repeated study at the points of the sweep, and after another selection (`over`) or dataset.
- It also happens to a shown sweep while no point of it is shown ("model as written", or after a geometry edit).
- Cause: `apps/web/src/lib/workbench/Workbench.svelte:535` calls `followSweep` only when a sweep is shown; `session.svelte.ts:874-876` works on the shown sweep alone and returns when no solution is shown.
- Proposed repair (not tested): `followSweep` for every sweep that is kept or shown. Until a point has been read with the present groups, its changed items have no value and say why (`changedGroups().holds` against `readWith`), in tables, line plots, Sweep tab and agent.

## Smaller faults
1. `SweepPlot.svelte:15` draws `lastSweep`, kept or shown, and has no out-of-date mark. After an edit of a parameter and a solve of `s` it should show the curve of the old model beside fresh results. From reading the code; to be seen in the page. If it is seen, it belongs to the blocker.
2. When all points of a sweep fail while `s` has its own results, `showStudy('s')` sets the state to solved and clears the error (seen in Node). `Workbench.svelte` `bringBack` calls it when a plot of `s` is open, so the failure message should vanish. Repair: do not bring results back after a run that ended in an error.
3. `session.svelte.ts:982`: `showStudy` keeps the shown study, and so trims, before the requested study has left the kept list. With room for either study but not both, the requested sweep loses its fields and its point is solved again. Repair: take it out of the list first.
4. A table over two studies, one of them dropped, says "study 's' has no results yet" although its numbers are kept (`Bottom.svelte`, the table effect). No model of the library has such a table.
5. Changelog: "128 MB on touch devices" holds only where the browser names no memory; `keptLimit` asks for the named memory first, so a touch device that names 8 GB gets 512 MB. Write "where it names none 256 MB, on touch devices 128 MB".
6. Names of studies as ids in visible text: Sweep tab (`SweepPlot.svelte:61`), "over ..." in the table line (`Bottom.svelte:89`), the label of a point in line legends. Use the label of the study where it has one.
7. The lane log says that fields are dropped before the next solve starts. After a single solve the shown solution is still referred to by the session until the new one arrives, so that memory is not free during the solve.

## Passed
- `kept-studies.test.ts` and `study-results.test.ts`: exit 0.
- Random sequences on the real session in Node, coarse mesh, four studies with two sweeps over one of them, compared with a fresh solve of the present model: solve, pick a point, show, edit of a parameter, the geometry or a study, Undo, stop in the middle; limit usual, small and tiny. 32 sequences, 31273 values read, 0 wrong. With edits of evaluations as well: the blocker.
- Pairs of studies, six 3D models that the builder had not checked (`silicon-comb-pull`, `steel-bar-rectangular`, `plate-cell-two-phases`, `tethered-ln-plate-heat`, `stretched-film-ring-in-tube`, `tethered-silicon-guide-cell`): 30 pairs, 252 reads, 0 faults.
- Byte count: 373632 against 369528 bytes counted by hand for a sweep with three points held, 124544 against 123176 for a single study; the small rest are plain lists.
- The shown solution was never one without fields in these sequences.

## Not checked yet
Waiting for a place on the machine: type check, production build, smoke, all pages at 1440 and 390 px, Sweep tab after an edit, GIF export, long legends, "solved 0.0 ms", reload in the page. Not planned so far: whole web test suite, memory in the browser, probes, cut lines and compare after dropping, switch of the model and back.

# Second pass: 3c8155c4 (repair 7279608e joined with 0.3.9)

Status 2027-01-01 07:36 PST: **ready at a571419e.** 3c8155c4 was not ready for the two small faults below; a571419e repairs both. No wrong value was found at either commit.

## Found at 3c8155c4, repaired in a571419e
1. A table over two studies whose fields are both in memory names its rows by the code of the run ("0e7e090e", "ace936f0"). With one of them dropped the rows read "s" and "Second wavelength". Seen at 1440 and 390 px. Cause: `apps/web/src/lib/workbench/Bottom.svelte:118` reads the studies one by one, with their names, only when one is dropped. Repair (not tested): also when `runs.length > 1`.
2. The changelog says that the message of a failed sweep stays. It does not when the last point ends as "unavailable" (wavelengths of -1 and -2 um): after the plot of `s` is opened, Messages loses its entry (the count is gone) and Progress shows the failed points above "Solved in 444 ms". Cause: `apps/web/src/lib/workbench/session.svelte.ts:1048` keeps the message for the state `error` only. Repair (not tested): for `unavailable` keep the joined `reasons`.

Seen in the page at 1440 and 390 px with the source files of a571419e: the rows read "s" and "Second wavelength", with both studies in memory and with one dropped; after the plot of `s` is opened, Messages and Progress say "The last run failed: study s: must be > 0 m (got -0.000002 m)".

## Smaller, may wait
- Long legends are cut: "real part (sweep: theta = 60 deg, f0 = 8", so the value of the point is not readable at either width.
- "sweep, 5 rowsstale": no blank before the mark in the line of the table. Changed in a571419e, not looked at again.
- With several dropped studies that kept no table, only the last one is named (from reading `Bottom.svelte:114`).
- The row of a probe does not say which study it was read in (dataset "-"). Not compared with 0.3.9.

## Passed
Random sequences, agent tests and smoke ran at 3c8155c4, the page checks of probes, cut lines and models and the builds with the source files of a571419e.
- Blocker of the first pass: repaired. The steps of the first pass, in Node and in the page at 1440 and 390 px: beside the results of `s`, all five rows follow the new expression, Undo brings the old ones back. With a new selection the points without fields say N/A, with the reason.
- Random sequences in Node with edits of expression, unit, selection, dataset, material and parameter, Undo, Redo and stop, compared with a fresh solve: 60 sequences, 133533 values, 0 wrong; 267 missing, each with a reason.
- Sequence of 0.3.8 in the page (sweep, "model as written", expression, unit, selection, Undo): right at both widths.
- Fields dropped, then an edited evaluation: single numbers are new, field values are N/A with the reason.
- Smaller faults 1, 3 and 4 of the first pass are repaired: mark in the Sweep tab, needless dropping, table with a dropped study. Fault 2 is repaired with a571419e.
- Pairs of studies: 87 models, all 75 two-dimensional ones with several studies and 12 in 3D: 376 pairs, 3193 reads, 0 faults. In `thin-nitride-strip-top-oxide` the sweep `sweep_top` finds no guided mode on the coarse test mesh, so only part of it was compared. Most of these ran before a571419e, which does not touch what they read.
- Agent package: 79 tests pass. Smoke: `bragg-mirror-ports`, `microactuator-legs-in-gas`, `bent-tapered-steel-strip` pass.
- No page errors. GIF of one period is right in the four frames looked at. The bar never said "solved 0.0 ms". After a reload there are no results, as before.
- Probes: a click where the fields of `s` are dropped adds no row; earlier rows stay, and the same point gives the same value before and after. A probe pinned then goes to the sweep that is shown, with its value only at the points that are held.
- Cut line (`anti-reflection-glass-wedges`): the same picture beside the sweep and after `s` is solved again; with the fields dropped no line, the reason and a button to compute.
- Another model and back: the page loads again, no results are carried over, a new solve gives the same table.
- Production build with base path: exit 0. Build with test hooks and base path: exit 0, base check 30 of 30.

## Not checked
- Pairs of studies in the other 3D models (51 of 63, `bow-tie-antenna` and the one after `coupled-coplanar-resonator-filter` were stopped by the memory limit of the guard). Six of them passed in the first pass, on the earlier commit.
- Type check and the whole web test suite were run by the coordinator, not by this audit.
- Memory in the browser, compare after dropping, GIF of a sweep.
