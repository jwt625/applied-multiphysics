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
