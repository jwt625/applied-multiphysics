# DevLog-099: results and expressions (phase 4 of model creation)

Started 2026-12-31 18:48 PST, from version 0.3.3. Scope: gaps 24, 28 and 30 of DevLog-089, section 2; design in its section 3, "Results". Owner, 2026-12-31: "start phase 4".

## Goal
From the first solve to the plots and tables of the hot-arm actuator in at most 25 steps; 55 in the first trial. Counted by `apps/web/scripts/build-by-hand.ts`, actions and typed values together. The limit stays as it is, also when it is missed.

## Parts
| Part | Gap | Content | Branch |
|---|---|---|---|
| Expression list | 24 | Every field that takes an expression opens a list by physics: name, plain word, unit; parameters and functions behind it. Opens by a click or Ctrl+Space, filters while typing, inserts at the cursor | `results-expressions` |
| First plot and table | 28 | After a solve of a study without plots, the shown picture and the main numbers are offered as one entry, "Keep as plot and table". One operation, one Undo | `first-results` |
| Sources and notes | 30 | Sources, assumptions and open points can be added, changed and deleted in forms instead of being shown as code | `notes-editing` |

## Rules for all three
- Nothing is offered that the evaluator refuses: names come from the physics of the study and the dataset in hand, not from a second list kept by hand.
- Whatever can be created stands in the right-click menu and "+" of its tree row (`state/tool-entries.ts` and its test).
- Every change goes through the tree operations, so Undo and the agent have it too.
- No new files of the model format unless a part cannot do without; then it is said here first.
- Only 1440 and 390 px are checked; the phone needs no building comfort, but nothing may overlap or run over.

## Tasks
- [x] Expression list
- [x] First plot and table
- [x] Sources and notes
- [x] Merge, steps of the three trials, full suite
- [x] Independent audit

Progress of each part: `lanes/2026-12-31-expression-list.md`, `lanes/2026-12-31-first-results.md`, `lanes/2026-12-31-notes-editing.md`.

## State, 2026-12-31 20:41 PST
- The three parts are merged on `results-expressions`. An independent audit found eight faults, none a blocker; all are repaired, each with a test that failed before (list in the lane file of the first results).
- Goal of 25 steps from the first solve to the plots and tables of the hot arm: 23 with the names that are made, **missed with 51** when the ids and labels of the original are typed too. Before this phase 70, counted the same way.
- Whole trials at 1440 px, audit: hot arm 208 of 230, grating 300 of 340, beam with blocks 243 of 240 (missed, the same as in 0.3.3). Hot arm at 390 px 251 of 270. All numbers equal to the originals.
- Mode studies: the kept table is one row with the values of every mode, because the evaluator cannot read a numbered value for the mode of its own row. A row per mode would need a change of the evaluator; not done.
- Open: 64 older test files have no recorded run time in `packages/eval/scripts/slow-tests.json`, so the test of the planner is near its edge; refresh on an idle machine.
- Not checked: a real screen reader, a real phone, sweeps over mode studies in the browser.
