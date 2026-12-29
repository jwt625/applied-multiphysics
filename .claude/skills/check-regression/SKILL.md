---
name: check-regression
description: Find out which finished results an engine or material change moves - quick daily check, measured cases, all finished papers, reasons for every difference, new reference numbers. Use after an edit in packages/{core,geom,materials,mesh,physics,post,spec}, after a merge of engine lanes, before a release that touches the engine, or when a newly finished paper run must join the set. Not for running a new paper (run-blind), not for the record of a measured case (publish-measured), and not for a change in apps/web only.
---

# What did this change move?

Goal: every number of every finished paper and measured case is either the same as before or has a written reason. A verdict that changes is never accepted without the owner knowing.

Data: `validation/paper-regression/` (frozen inputs and results, engine versions, accepted numbers). Background: `DevLog/DevLog-083-chunk-4-start.md` section 4, `DevLog/DevLog-075-reproduction-tools.md`.

`R` below stands for `nice -n 10 node --no-warnings packages/eval/src/regress/cli.ts`, from the repo root.

## Which step when

| When | Command | Time |
|---|---|---|
| while you work | `pnpm test:daily` | about 1 min on a quiet machine |
| after an engine edit | `R daily --jobs 2` | under 3 min (175 s with one job) |
| before a merge | `R merge --jobs 3` | 10 to 30 min |
| end of a stage, before an engine release | `R stage --jobs 3` in the background | about 1 h |
| a paper moved | `R moved --from <report.json>` | minutes to an hour |

- `daily`: a few quick papers that together use most physics types; it prints the types it does not cover. If your change is in one of those, name the papers: `R stage <paper> <paper>`. The 2D wave study is not in it (its shortest paper takes 7 min); `packages/physics/test/wave2d-stored.test.ts` compares three library models with stored numbers in 2 s.
- `merge`: measured cases with the inputs of the working tree. `stage` and `moved`: papers with their frozen inputs, so a changed material file shows in `merge` only.
- `pnpm test:daily` leaves slow tests out (each runs within 7 days) and says how many. It is for local work only. Before a merge or a release, and on CI, the complete suite runs: `pnpm test`. Never report "all tests pass" from the short command.
- Stopped or cut off: `R stage --continue logs/regression/<folder>`.
- One heavy process set at a time. Do not edit `packages/` meanwhile: each paper copies the engine when it starts. The command refuses while paper runs are active.

## Reading the result
Exit 0: nothing moved. 2: a number or verdict moved. 1: a run failed or an input was altered.

| Status | Meaning | Do |
|---|---|---|
| same | same bits | nothing |
| within | at most 1e-6 | expected only where summation order, solver or integration rule changed |
| moved | more than that, or another mode number | find the cause |
| verdict changed | pass became miss or the reverse | stop, find the cause, tell the owner |
| failed | the engine now refuses the input, memory, a crash, or the paper's grading script failed (then the verdicts are not known, even if every number is the same) | read `solve.log` or `grade.log` in the folder of the run; such a run cannot be accepted |

Shares between 0 and 1 of the engine (`ezFraction`, `teFraction`, `pmlFraction`; list `SHARE` in `common.ts`) count as the same when the old and the new value are both at most 1e-12, in runs with a setup file; no other quantity has such a floor.

A `*` means: compared with accepted numbers; the distance from the frozen ones stands at the end of the line.

## Finding the cause
1. Engine or input? `R stage <paper> --engine <version of the snapshot>` solves with an older engine and the same inputs; an older version is compared with the frozen numbers, not with the accepted ones.
2. Which edit? Repeat each paper that moved with one edit taken back at a time: the end of its line must read `0.0e+0 from frozen`. Switches exist for some edits, e.g. `AMP_TET_QUADRATURE=collapsed R stage <paper>`. For others: copy `packages/`, take the edit back there, add it with `R snapshot --snapshot <scratch copy of the snapshot> --engine-tree <copy>` and solve with `--snapshot <scratch copy> --engine <version>`.
3. Mode numbers: nearly equal modes may mix differently while the frequencies stay. Compare frequency and shape, not the number.
4. Allowed sizes per kind of change: DevLog-083 section 4.3. A lane that says "no effect on this physics" must show `same`.

## Taking new numbers
Only when the cause is known and wanted. Shown, not guessed: the numbers go back when that one edit is taken back. Without a known cause the difference stays open and is not accepted.
```
R accept --from logs/regression/<folder>/report.json --reason "<what changed in the engine and why these numbers move>" <paper>/<attempt> ...
R verify
R stage <the same papers>          # must now say: same
```
- One reason per cause: call it once per group of papers. The reason is read by people who do not know the change.
- Accepting a paper again keeps the earlier numbers and reasons: `accepted/<run>/earlier-<n>/` and `earlier` in the manifest. `verify` checks them too.
- A changed verdict needs `--verdict`, after the owner was told. Published results stay the blind ones; frozen files are never edited.
- Measured cases have their own records: `measured-record.ts` (publish-measured), in the same commit as the change.
- Commit `manifest.json` and `accepted/` together with the engine change.

## New finished papers
`R snapshot` adds runs that were compared since, and their inputs. Then `R verify`. Take the snapshot before the next engine edit, or the old inputs may be gone. `--engine-tree <folder with packages/>` also stores an engine version.

## Known traps
- A result file with a new column, or a changed warning text, is not a moved number.
- Numbers near zero are measured on the scale of their limit; error columns of older scripts on the scale of 1.
- Values that depend on which of two modes with equal frequency comes first are no result: the rule `unordered` in `packages/eval/src/regress/scripts.ts` names them with the reason, and the report says how many were left out. Not for modes that are only close: those stay compared.
- Four older script folders have no grading: numbers are compared, verdicts are not.
- moldover1988 is repeated with one changed line, because the engine refuses a side check without support since 2026-12-26.
- Values that a measured case takes from a paper run are reported as "not repeated" by `merge`: use `stage` for that paper.

## Report
One table: status counts, each moved paper with largest change, place, cause and verdict; what was not run. Under 250 words.
