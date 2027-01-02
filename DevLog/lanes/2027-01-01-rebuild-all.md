# All 297 example models rebuilt through the visible interface (DevLog-101, wave 2)

Files: `apps/web/scripts/rebuild/` (except `coverage.ts`), `apps/web/scripts/build-by-hand.ts`, this log. Nothing in the application is changed: a fault of the page is a finding.

## Plan, 2027-01-01 07:20 PST
1. Script brought up to the present page: start from "Empty model"; forms that have several shapes, values under names, circuit and doping rows, number lists, pairs of words; direction-dependent material values by symmetry and components; direction list of a material; saved views typed in their boxes; selections by clicks, else by the list with a filter.
2. Six models of different classes as a proof, flat-guide-round-tube among them.
3. Batch (`rebuild/batch.ts`): one browser, a fresh page per model, one JSON line per model, resumable, time limit per model, dry run without a browser.
4. All 297, about 30 diverse ones first. Solving by decision D4: of the models whose run key equals the original's one in five per class, and every model with another run key.
5. Four states: passed, passed with gaps, blocked, script cannot.
6. Gap table by cause.

## Log
- 08:00 Script rewritten for the present page: `build.ts` is now the batch (one browser, a fresh page per model, `first`, `all`, `class:4`, `--dry`, `--solve`, `summary`), `causes.ts` holds the findings that a person has judged. Type check clean. Self-comparison of all 297 files: no difference, 297 different keys; a changed mesh size changes key and comparison, a changed title neither.
- "Run key" here: a key over everything that enters mesh and solution (parameters, shapes, materials, physics, couplings, mesh, studies; quantities as the numbers the engine reads, formulas also as text, selections as the parts they stand for, order of entries kept). The key that the engine stamps on a run also holds title, sources and results, so it differs always.
- Proof: nafems-t3, devsim-diode-1d (solved, 3 numbers, difference 0), flat-guide-round-tube (blocked in the pilot), tfln-mzm-eo: same model and equal key, nothing typed as code. ln-fbar-2d and line-between-capacitors: two limits of the script, repaired.
- Selections: the first two of each model are clicked in the picture, the others taken from the lists of the field or typed by name.
- 08:49 First 40 models (three or more of each class, 08:01 to 08:49): 34 the same as their file, one of them by a detour; 2 stopped by the page; 4 ended their run at the 2 GB limit. Faults of the script found and repaired: surplus physics in a new study, unit "1" counted as a difference, the wrong "Add" button, a unit typed where the property has none, selections in rows compared by name.
- 08:53 tes-chip-pulses passes with one set of names typed everywhere (`--names`): the check before a solve compares names, not parts.
- 09:21 Memory, peaks per model (26 models): small ones 1.25 to 1.5 GB, of it about 400 MB software drawing, 200 to 380 MB the script, 350 to 400 MB the page, the rest the browser. No growth from model to model with a browser of its own for each. Six more runs ended at 2 GB; five of these were computing when memory was last written down. From 09:22 on: `big --gb 3`, parts of 13 minutes, as the coordinator decided.
- Plots of 11 solved models looked at beside the original: no difference. In both, the button of another plot ("1D: peak") covers the words "solver notes" at the foot of the picture.
- 09:24 Half the pace by the owner's wish: parts of 13 minutes, each followed by a pause as long as the part.
- 12:32 The page server of a part was stopped by another agent at 12:32:04. ln-block-two-strips, which ran then, had ended as "passed" all the same; its result is taken out and it is built again.
- 13:56 163 models have a result: 155 passed, 5 passed with gaps, 3 blocked; 8 more ended their run at the memory limit. 30 solved beside the original, every number equal (limit 1e-6). Plots compared by pixels: different in 4 models, looked at. ln-cantilever-metal-films: same field, other direction of view, because the script had turned the picture while picking; devsim-diode-1d: text only; ln-folded-bender: one plot, same field by eye; egg-in-changing-water: the missing cut plane.
- 18:04 All 297 run once on the page of 0.3.9 (the page of this worktree). Two more limits of the script repaired: a level named by the layer above it, and Compute for the study that a plot shows.
- 18:09 to 22:09 On a build of 0.3.15, with "Memory for solving" at 4 GB: the ten models that had passed the memory limit, then the twelve that were stopped or needed a detour. The build was made in the scratch folder from commit 20da3ce5.
- The first three models on 0.3.15 took 400 to 440 s instead of 45 to 75 s. That was the script, which waited for a line of the Settings header that is gone; after the repair they take as long as before. Times of 18:20 to 21:33 say nothing about the page.

## Result, 2027-01-01 22:10 PST
Judged on 0.3.9; eight large models on 0.3.15 only.

| Class | Models | Same | Same by a detour | Stopped by the page | Not judged | Solved beside the original |
|---|---|---|---|---|---|---|
| 1 Guided light in 2D | 52 | 52 | 0 | 0 | 0 | 11 |
| 2 Waves in 2D | 23 | 23 | 0 | 0 | 0 | 5 |
| 3 Waves in 3D, driven | 20 | 19 | 0 | 1 | 0 | 4 |
| 4 Resonators | 12 | 10 | 2 | 0 | 0 | 2 |
| 5 Electrostatics, currents, circuits | 19 | 18 | 0 | 1 | 0 | 4 |
| 6 Magnetics | 18 | 18 | 0 | 0 | 0 | 4 |
| 7 Heat | 32 | 28 | 3 | 1 | 0 | 6 |
| 8 Solids | 28 | 25 | 1 | 0 | 2 | 5 |
| 9 Vibration | 21 | 20 | 0 | 1 | 0 | 4 |
| 10 Piezoelectric devices | 38 | 36 | 0 | 2 | 0 | 8 |
| 11 Sound | 19 | 19 | 0 | 0 | 0 | 4 |
| 12 Semiconductors, general equation, chains | 15 | 15 | 0 | 0 | 0 | 3 |
| All | 297 | 283 | 6 | 6 | 2 | 60 |

- On 0.3.15 the six with a detour and half-wave-dipole pass without one; five stay stopped: egg-in-changing-water, ln-silicon-bender, transducer-into-silicon-plate, rutile-cpw-quarter-wave, steel-bar-rectangular.
- Not judged: die-warpage-3d and glass-panel-buildup-step. Both pass 4 GB right after the menu entry for a line graph, most likely in the first Compute, which that entry needs; page and workers take 2.9 GB when memory was last written down (also with the setting at 2 GB). What in the page takes it was not looked into.
- Solved: 60 models, 917 numbers, largest difference 0 (limit 1e-6). coplanar-rings has no evaluated number, only its plot was compared. ln-silicon-bender, transducer-into-silicon-plate and rutile-cpw-quarter-wave have another key and cannot be solved as built.
- Nothing typed as code. No lost work: each finished model was reloaded halfway and was unchanged. Steps per model: median 264, largest 1261.

## Gaps by cause
| Cause | Kind of entry | Models | Place | Smallest repair | Cost to a visitor | On 0.3.15 |
|---|---|---|---|---|---|---|
| A parameter with the value 0 takes no slider range | parameters | 4 | `workbench/ParamTable.svelte:62-67` | keep the first end until the second is typed | another value first, then the range, then 0: 2 more entries and both ends again per parameter | repaired |
| A choice is grey for a reason that is not its own | shapes, studies | 2 | `state/options.ts:16-20, 44-49` | compare the reasons of the engine only if they could be read before the trial | the shape is not drawn until a study exists; go back to it | repaired |
| A crystal direction cannot be taken out: an emptied box becomes 0 | solids, piezoelectric | 2, stopped | `ui/FieldEditor.svelte:72` | take the field out when all its boxes are empty | the model cannot be solved | open |
| Parts opened up in a mesh view cannot be given | saved view | 1, stopped | `workbench/SavedView.svelte:24` | show the field when elements are drawn | none found | repaired |
| The check before a solve compares names, not parts | heat | 1 | `packages/physics/src/common/ctx.ts:141-148`, `heat/spec.ts:246-247` | give the check the drawn parts | all selections with one set of names | repaired |
| No cut plane on a Revolution dataset | results, axisymmetric | 1, stopped | `results/plot-ops.ts:228` | allow it, as line 284 does for 3D plots | none found | open |
| Cut and propagation of a crystal of a physics are each refused because the other is missing | electrostatics | 1, stopped | `state/options.ts:23-28`, `packages/physics/src/elastic/crystal.ts:28` | take "belong together" as a reason that asks for another field | none found | open |
| Surface, slice and volume are grey for a solved vibration mode: "no field to plot (Compute first)" | results, solids | 1, stopped | `results/plot-ops.ts:113, 122-126, 310` | start with the size of the vector | likely: add them before the solve (the first plot of this model was made so; not tried for the others) | open |

Smaller: an error of the page (no effect seen) while cut and propagation are along one axis for a moment, `state/crystal-axes.ts:57`; the button of another plot covers "solver notes" at the foot of the picture; an item of a switched-off group offers only "Enable".
In an original: tapered-slot-antenna shows `bnd:board.edge.plate`, a name that stands for no drawn part.

## Not checked, and limits
- Sources, notes and descriptions are not rebuilt (D2 wants ten models with them): open.
- At most two selections per model are clicked in the picture (468 in all); the others come from the lists of the field, 319 by typed names. Rows of long tables are pasted by a made paste event.
- Each gap is counted for the models that need it in the order of this script; another order can meet more, above all for the last cause of the table.
- Plots: differences by pixels looked at, and ten of the others by eye.
- After the last repairs of the script the 275 models that had passed were not run again.
