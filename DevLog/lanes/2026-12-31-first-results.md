# First plot and table after a solve (gap 28)

Lane of DevLog-099, branch `first-results`, from version 0.3.3.

## Plan, 2026-12-31 18:49 PST
1. Measure: `build-by-hand.ts hot-arm-actuator` on the unchanged state; count the steps from the first Compute to all plots and tables of the original.
2. Operation `first results` (new file in `apps/web/src/lib/results/`): from the model, the solution and the shown picture one patch: solution dataset when there is none, a plot of each solved physics, an evaluation group with a table, for steps or a sweep a line plot of the table. Scalars are the ones the solver returned; minimum and maximum are those of the shown quantity. What the evaluator refuses is left out before the patch is applied.
3. Entry: an offer near the result after such a solve (can be dismissed), and a tool in the menus of Plots and Evaluations.
4. The agent gets it through the tree operations.
5. Tests: one small model per study type, in Node; a broader run in a script outside CI.
6. Trial again with the entry, same plots and tables; number reported as it is.
7. Look at 1440 and 390 px: 3D static, 2D frequency, modes.

## Progress
- 2026-12-31 18:53 Measured on the unchanged state, 1440 px: 227 steps in all, PASS. Compute is step 157, so 70 steps lead from the first solve to all plots and tables (the first trial counted 55: names and labels of the entries were added since). Of the 70, 20 type an id or a label, so 50 are left without names.
- Design: the scalars come from the solution, the plots of the other physics from the recipes of the start page (`state/setup-recipes.ts`), the shown picture from `quickViewPatch`. Each made entry is evaluated before the operation; what gives no finite value is left out. The agent asks for it with `edit_tree` add, type `plot-and-table` under `/results`.
- 2026-12-31 19:11 Built and wired: offer row under the picture, menus of Plots and Evaluations, tree operation, agent. Trial at 1440 px, PASS both times, 4 numbers compared, 0.0 %: 51 steps from the first solve with the ids and labels of the original typed (208 in all), 23 with the names that were made (180 in all). Made beyond the original: T_min, Q_total, mises_max, u_max, V_max, V_min; they stay.
- The step limit of the trial (230) is as before. The trial now changes what was made into the entries of the original and compares entry by entry.
- Sweeps: the points keep only their numbers, so groups added later are read again (`followSweep` in session.svelte.ts). Points whose fields were let go have the single values of the solver; the largest and smallest value stay N/A until the point is shown.
- Agent: net change of the tool definitions 0 B (17,196 B before and after); the text of `edit_tree` was shortened by what was added.
- Looked at hot arm (3D static), duct (2D frequency), square core (modes) and niobium line (sweep) at 1440 and 390 px.
- 2026-12-31 19:19 Broad run, mesh 3 times coarser, without a shown picture: 296 models, 500 studies kept, 0 with a fault; 3 studies not solved on the coarse mesh, 2 models stopped after 60 s. Found on the way and fixed: showing a sweep point that had to be solved again failed after a group was added (the run text took the new results).
- `pnpm check` exit 0; web 622, spec 77, agent 79 tests pass. Trial again after the last edits: 51 and 23 steps, PASS.
- Not checked: the agent's call in a browser (only in a test with a stand-in for the solution), the trial at 390 px.

## Repairs after the audit, 2026-12-31 20:04
Each fault was reproduced in a test first (8 tests failed before the repair).
1. No largest or smallest value of the field of a mode. Left out for the same reason: the power of a mode as normalised, the voltage of a free electrode per mode, and the solver's own `_max`, `_min` of mode fields.
2. Of an eigenvalue study a table has the shown mode only ("Main numbers of mode 1") and stands on its step; the plain name goes where the numbered one exists. The numbers of the other modes are in the Modes tab, no longer in the kept table. Replaced, see "All modes in the kept table" below.
3. A curve within 1e-6 of the largest value of an earlier one at all points is left out of the line plot. Over a sweep all solved points are compared, not the shown one only.
4. Band structures: lowest and highest frequency of the first six bands instead of single points.
5. Parameters with the name of a result are not offered in expression fields: checked with the evaluator, for single values by the names of the solution.
6. Labels use the words of `result-words.ts`.
7. The input of an expression field is a combobox: open or shut, its list and the chosen row (`ui/combo.ts`).
8. A DOI with a broken character stays plain text.
The check script has these rules for every model, and `--picture` hands over the first field as the shown picture.
- 2026-12-31 20:18 Broad run with the new rules and a shown picture, mesh 3 times coarser: 296 models, 501 studies kept, 0 with a fault; 3 not solved on the coarse mesh, 1 model stopped after 60 s. `pnpm check` exit 0; web 661, spec 77, agent 79 tests pass. Trial at 1440 px: 51 and 23 steps, PASS. Tool definitions of the agent 17,197 B.

## All modes in the kept table, 2026-12-31 20:25
Decision: a person who keeps a mode study finds every solved mode in the table.
- A row for each mode is not possible without a change of the evaluator: a group of single values gives one row, and a numbered value cannot be read for the mode of the row (`ewg.teFraction` with `steps: all`: unknown variable, only `teFraction_0`, `teFraction_1` exist).
- So: one row, and a column for each value of each mode, named with the number of the mode from 1 as in the Modes tab (`mode2_neff`; tip "Effective index of mode 2"). Frequencies or indices of all modes come first, then the other values mode by mode. No eigenvalue column. Modes at 0 Hz stay. A quantity has one unit for all modes.
- Light and motion in one study are counted in one list, as in the Modes tab; of the pairs only the coupling rate is kept (`g0_mode1_mode6`), not its parts.
- The largest and smallest value of a steady field beside the modes has its own table: in the same one it would bring in the eigenvalue of a single mode.
- Still left out: what hangs on the normalised amplitude. Band structures unchanged.
- The check script requires the eigenvalue of every solved mode under its number; 3 new tests failed before the change.
- 2026-12-31 20:41 Broad run with a shown picture, mesh 3 times coarser: 296 models, 501 studies kept, 0 with a fault; 3 not solved on the coarse mesh, 1 model stopped after 60 s. `pnpm check` exit 0; web 663, spec 77, agent 79 tests pass. Both mode tables looked at, 1440 and 390 px: the page does not grow, a wide table scrolls inside its pane. Open: a study with many modes gives a wide table (90 modes: 90 columns or more).
