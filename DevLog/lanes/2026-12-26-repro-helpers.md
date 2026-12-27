# Lane E: shared run helpers for paper reproductions (`packages/eval/src/repro/`)

Part of DevLog-082. Started 2026-12-26 14:17 PST.

## Plan
Command: `node packages/eval/src/repro/cli.ts <setup.yaml> <step>`, steps `check | freeze | run | converge | vary | compare | report`.

| File | Job |
|---|---|
| `setup.ts` | setup format `amp-repro/0`: types, reading, validation with plain messages |
| `model.ts` | build a model from file or inline text, params, `set` edits; simple formulas |
| `solve.ts` | one solve in its own process: memory watcher, mode choice (`rankModes`), values, run record |
| `jobs.ts` | groups equal solves, starts the process, keeps finished solves on disk (resume) |
| `attempt.ts` | hashes, freeze, numbered attempts, key guard |
| `compare.ts` | the only module that opens the key; limits, interpolation of swept curves |
| `report.ts` | RESULT.md skeleton; record through `buildRecord` of `packages/eval/scripts/measured-record.ts` |
| `cli.ts` | the steps |

Decisions
- Each solve is a separate process: peak memory is then that solve's, and a runaway solve can be stopped.
- The setup is written blind, so it names a key entry by target number and row, never a value. If the measured x values are withheld too, a target is a swept curve and is interpolated at compare time (as laer2015 did).
- A key entry that cannot be found after the key is open is fixed in a separate map file; the frozen setup is not touched and the report says so.
- Freezing again after the key was opened is possible but is marked as not blind.
- Files of an attempt: `attempt-N/{freeze,run,converge,vary,comparison,record}.json`, `RESULT.md`, `inputs/` (copies), `solves/`.

Proof: laer2015 (sweep, slopes, ladder) and steel bar I-12b in a scratch folder, 1e-6 relative.

## Log
- 2026-12-26 14:29 PST: built and proven. 51 comparisons with the finished runs (laer2015 widths, slopes, mode score, 4 meshes, 10 changes; steel bars I-12b and A11, 4 meshes each; the widths and slopes counted for two attempts): largest relative difference 4e-12. No paper-specific code in any of the three setups; the shape rule finds the cube's first twisting mode (41967 Hz) that the first hand-written picker missed.
- Tests: `packages/eval/test/repro.test.ts`, 8; whole package 119 of 119; type check clean. Guide: `DevLog/research/paper-pool/HOWTO-reproduce.md`, its example was run as printed.
- Not covered, needs a hook: model changes that depend on an earlier solve (cai2019: bound mode first, then the leaky one near it), sampled fields, evaluation items of a model's results, resonance search, overtone numbering by sign changes, exact solutions that need a root search. Not redone: laer2015 cases that change the geometry (no pillar, substrate); they need a second model file or `edit`.
- The curve interpolates between swept points; its error is not estimated separately.
- A change to a used `sims/` or `materials/` file after a freeze stops the run by design; the frozen `sims/` copy is in `attempt-N/inputs`, materials are hashed only.

### 2026-12-26 14:57 PST: faults found by the first papers
Check of the finished runs (curtis1938, kukkadapu2026, heldenfels1952, mueller2019, yang2021, wei2023, loi2018, phinney2009, xie2013, krupka2006, simons1993; 13 setups): the key equals the source record for each, every compared cell is the right one, every verdict follows from the frozen limit. The rows `[value, uncertainty]` are those of loi2018; there the default would have taken the uncertainty, and the runner gave the column. Label only: the 36 heldenfels1952 rows say "derived" but are measured, read from a plot.

Changed (setups frozen before stay valid; 346 rows of these runs recomputed, no reference or verdict differs):
- A row with more than one possible value stops with a list of its cells (numbers from 0 and their type). No default to the last cell.
- The places in the key are checked for form in `check`, and in `compare` before the opening is recorded. The key file is read by the program for this; only problem texts leave the function. No message repeats a value or row name of the key.
- Key places: `mean` over rows, a list of columns, plain lists through `compute_at` of the blind file, `nth` for rows with one name.
- `mesh.limit_abs`; `%` as a unit; `c.level` in hooks; extract kind `position` (equals the hook of phinney2009 to 1e-10 um); "measured (read from a plot)" and `figure_read` count as measured.
- Open: a reference computed from several key values other than a mean (difference, change with width); `simple` of a hook is still called for combined targets.
