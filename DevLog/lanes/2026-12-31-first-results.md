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
