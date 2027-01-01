# DevLog-101: every example rebuilt through the interface

| Field | Value |
|---|---|
| Date | 2026-12-31 |
| Status | Scope written; wave 0 starts |
| Branch | `rebuild-by-ui` (worktree), from 0.3.3 + #201 (c1109da2) |
| Sister work | DevLog-100 (bigger and faster solves) |
| Before this | DevLog-089 (creating a model, gaps 1 to 30), 097, 098, 099 |

## 1. Goal
Each of the 296 models in `sims/` (297 since 0.3.4; 282 have a card on the site, 15 have none: 9 helpers that a published model opens and 6 variants of evaluation cases) can be built by a visitor from the empty workbench with the visible controls alone, and gives the result of the original. What is missing is found, grouped by cause, and repaired.

So far three models were built this way: hot-arm actuator, grating coupler, beam with blocks (DevLog-089). 293 were never tried.

## 2. What counts as rebuilt
1. Start: New, empty model. Not allowed: YAML tab, opening a model file, a copy of an example, the agent panel, calls into the page's code.
2. Allowed: every visible control, also paste into tables and "Import outline" with points a visitor would have.
3. A list typed as code into a one-line field is not a pass. It is a gap.
4. The model means the same as the original: shapes, parameters, materials, conditions, couplings, mesh, studies, datasets, evaluations, plots. Comments and order are not compared. Other differences are listed by name, never ignored in silence.
5. It solves in the page, and every evaluated number agrees with the original solved in the same page within 1e-6 relative. Larger differences need a cause.
6. Every plot is made, and was looked at beside that of the original.
7. After a reload in the middle nothing is lost.

States per model: passed, passed with gaps (built, but by a detour), blocked (names the gap), not tried. A blocked model is not helped along by YAML and then counted.

## 3. Three ways of looking, because each one is blind somewhere
| Way | Finds | Misses |
|---|---|---|
| **Table of parts**: every kind of entry, setting and value form used in the 200 files against what the forms and menus offer | everything that has no control, for all models at once, without a browser | controls that exist but do not work or cannot be found |
| **Visitors**: agents who see only the page and a description of the model in words, and do not read the code or the YAML | what is hidden, unclear, slow or misleading | rare settings; costs much per model |
| **Builder**: one script that reads a model file and builds it by real clicks and typing (from `apps/web/scripts/build-by-hand.ts`, made for three models today) | faults in the sequence, wrong results, all 200 models, can be run again after each repair | whether a person would find the way: the script knows the code |

Visitors build two or three models per class. The builder builds all. Both are reported apart, so "200 built" is never read as "200 built by a person".

## 4. Classes
Grouped by dimension, physics and study of the files. Wave 0 assigns each of the 200 models to exactly one.

1. Guided light in 2D, with heat, voltage or current
2. Waves in 2D: ports, gratings, scattering, resonances, bands
3. Waves in 3D, driven: ports, antennas, lines
4. Resonators for waves, 3D and axisymmetric
5. Electrostatics, currents, circuits
6. Magnetics and eddy currents
7. Heat: stationary, time, harmonic
8. Solids: stress, thermal stress, contact, moisture, rubber
9. Vibration and elastic bands
10. Piezoelectric devices
11. Sound, and sound with solids
12. Semiconductors, general equation, several physics in a chain

## 5. Plan

### Wave 0: find out (5 agents)
| Job | Output |
|---|---|
| 0A Table of parts for all 200 models, classes, and the gaps that follow, each with the number of models it stops | `DevLog/research/interface-coverage.md` and the script behind it |
| 0B Builder for any model file: first geometry, materials, physics, study and solve; then results | `apps/web/scripts/rebuild/` |
| 0C to 0E Visitors, first round: 3 models each from classes 2, 5 and 6; 3, 7 and 10; 1, 8 and 11 | `DevLog/lanes/2026-12-31-visitor-*.md` |

**Gate 0.** The coordinator joins the three lists into one table of gaps (section 7), one row per cause and not per model. Order: work lost or wrong result first, then number of models stopped, then steps saved.

### Wave 1: repair what stops most models
One agent per group of gaps with its own files. Likely groups: entries and settings without a control; value forms (vectors, tables, functions of a variable, complex numbers); selections; results. The real groups come from gate 0.

### Wave 2: all 200 with the builder, class by class
Failures go to the gap table, not into exceptions in the script. Repairs and runs alternate until nothing is blocked. An entry that is right to leave out (for example a setting that only tests use) is named here with a reason.

### Wave 3: visitors again
New agents that did not see round one: two models per class, 24 in all. Steps and places of doubt are compared with round one.

### Wave 4: keep it so
- A fast test without a browser: every part used by a library model has a control. It fails when a new example or setting has none. CI stays under 5 minutes.
- The builder stays a tool run by hand before a release, on a sample.
- Independent audit, changelog, release. Skill for new examples updated.

## 6. Rules for repairs
- A repair serves the cause in all classes and not one model.
- Whatever can be created stands in the right-click menu and the "+" of its tree row; a toolbar button comes in addition.
- Every change is one tree operation with one Undo, also for the agent.
- Nothing is offered that the engine refuses, and nothing that it ignores.
- Short visible text, detail in tooltips, sharp corners, no codes or ids in the page.
- A gap in the engine goes to the coordinator, since DevLog-100 works there.
- A fault found in an original model is reported, not copied and not corrected on the side.

## 7. Gap table
Filled at gate 0. Columns: what is missing, cause, models stopped, found by (table, visitor, builder), owner, state.

## 8. Ownership
`apps/web/**` without `src/lib/engine/**`, and `packages/spec/**`. Runs over 10 s or 500 MB go through `../applied-multiphysics-solver/tools/slot.ts` (kind `shared`). Agents run no git commands.

## 9. Decisions of the coordinator, open to the owner's veto
- D1 Decided by the owner, 2026-12-31: all models are rebuilt. Those without a card get none. (Corrected 2026-12-31: the coordinator had said 96 were unlisted; 81 of these are published measured models, 15 have no card. They were in the build and opened by their address before, because published models open nine of them; that stays.) Their originals cannot be opened in the page, so their comparison needs a way of its own (builder's task). Where this document says 200, it means 296.
- D2 Sources, notes and descriptions are rebuilt in 10 models and not in 200: it is the same form each time.
- D3 Phase 5 of DevLog-089 (named selections, own model as a Play view) waits, unless the gap table asks for named selections.

## 10. Tasks
- [x] Scope
- [x] 0A Table of parts (`research/interface-coverage.md`)
- [ ] 0B Builder
- [ ] 0C, 0D, 0E Visitors, first round
- [ ] Gate 0: gap table
- [ ] Wave 1
- [ ] Wave 2: 12 of 297 built by the builder (pilot on 0.3.3)
- [ ] Wave 3
- [ ] Wave 4

## 11. Progress
- 2026-12-31 21:43 PST DevLog-089 to 099 and the script for three models read, scope written.
- 2026-12-31 22:14 PST Owner: the 96 unlisted models are rebuilt too, but not published. Passed to the table of parts and the builder.
- 2026-12-31 22:16 PST Table of parts finished, read from the code, nothing clicked: 210 of 296 models (137 listed, 73 unlisted) have a control for everything in calculation and results; 82 have no gap of any kind. 12 causes, none needs the engine. Largest: places for sources (128 models), saved views (99), lists of regions or complex numbers (20), crystal axes (19), direction-dependent material values (18), leaning walls (14), mirror parity (13). Coordinator ran the script (5 s, same totals) and read two causes in the code.
- 2026-12-31 22:55 PST Release 0.3.4 is live (#202): 282 of 282 cards at 1440 and 390 px, tes-chip-pulses and hot-arm-actuator solve on the site. Repair of the gaps from the coverage table started on branch `ui-gaps`, before the reports of the visitors, because its causes are read from the code and need no further finding. Order by models affected for the effort; leaning walls last.
- 2026-12-31 23:57 PST Builder finished (`lanes/2026-12-31-builder.md`): pilot on 13 models, 12 rebuilt by real clicks from New and solved, 60 numbers with difference 0 and equal plots; 4 of them needed values typed as code. Blocked: flat-guide-round-tube, because faces clicked for a refinement of an extruded body stop Compute ("matches no boundary", `packages/mesh/src/mesh2d.ts:222`, `packages/geom/src/model.ts:968`). Other faults of the application: mode `dispersion` refuses "on" (`packages/physics/src/modes/settings.ts:17`); New cannot give an empty model, 25 to 27 deletions (`lib/setup/Start.svelte`); exact camera directions cannot be typed (`GfxToolbar.svelte:110`). Doping, crystals, parity and tensors are in branch `ui-gaps`.
