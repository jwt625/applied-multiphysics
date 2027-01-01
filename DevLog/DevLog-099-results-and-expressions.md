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
- [ ] Expression list
- [ ] First plot and table
- [ ] Sources and notes
- [ ] Merge, steps of the three trials, full suite
- [ ] Independent audit

Progress of each part: `lanes/2026-12-31-expression-list.md`, `lanes/2026-12-31-first-results.md`, `lanes/2026-12-31-notes-editing.md`.
