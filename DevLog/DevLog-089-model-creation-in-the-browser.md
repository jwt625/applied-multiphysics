# DevLog-089: creating a model from nothing in the browser

Date: 2026-12-27. Branch `model-creation`. Sections 1 to 7 are the scope, written before any code; progress of the build stands at the end. Read and measured on version 0.2.6 (commit 2c3f646).

## Result

- **No model can be created from nothing in the interface today.** There is no empty model, and no way to add a parameter, a study, a coupling, a mesh size or a mesh refinement. All three trial models needed the YAML tab for each of these they use.
- **With those pieces inserted by hand, all three models were finished in the interface and give the result of the original**: two exactly, one within 0.02 percent on the reflection and 0.05 percent on the radiated power.
- **The engine is ahead of the interface.** Of the 30 gaps below, four need new engine or model-file work and a fifth (12) needs it in part; for the other 25 the engine already has what is needed.
- **One fault loses work now, in the released version**: with a folder selected in the tree, adding a second entry to it replaces the whole page by "500 Internal Error" (gap 1). It should be repaired before anything else in this document.
- Proposed: one repair step and five phases. Phase 1 (start, save, and add everything) removes all YAML from the three trials.

## 1. The three models and how they were built

| | Model | Why this one |
|---|---|---|
| A | `hot-arm-actuator`: silicon actuator heated by a current | 3D; three physics in a chain (currents, heat, solid) with two couplings; 12 conditions on 25 named faces; 12 parameters |
| B | `si-grating-coupler-2d`: optical grating | 2D waves; two ports, absorbing layers, 30 periods in one outline of 124 points; frequency study and a 16-point sweep; five cut lines, 9 evaluated numbers, 3 plots |
| C | `beam-with-blocks-bands`: one period of a beam with blocks | parametric outline of 16 points, extruded; periodic sides; vibration modes and a band study; two plots of different modes |

Method: the finished file was read like a paper, then rebuilt in the workbench by a script that only clicks and types in the page (window of 1600 x 1000). No agent panel, no import. When something was impossible, the smallest piece was inserted in the YAML tab and noted.

How it was counted:
- *Action*: one click or one choice from a list. *Typed value*: one field filled in. Detours and repeats are included, so the numbers are those of a first attempt.
- *JSON text*: a list typed as code into a one-line field of the form. It is counted apart: it is allowed by the interface, but it is not a way for a person.
- *Share not possible*: share of the values in the original file that have no control. Counted by value and not by line, because one line of these files holds between one and several hundred values.

| | A | B | C |
|---|---|---|---|
| Actions | 104 | 134 | 74 |
| Typed values | 107 | 124 | 61 |
| Lists typed as JSON text | 2 | 4 (3,900 characters, nearly all one outline) | 3 (560 characters) |
| Insertions in the YAML tab | 8 | 4 | 4 |
| Values in the model (without sources and notes) | 265 | 574 | 195 |
| Not possible in the interface | 54 (20 %) | 72 (13 %) | 46 (24 %) |
| Only as JSON text | 3 (1 %) | 249 (43 %) | 40 (21 %) |
| Not possible, with sources, assumptions and open points | 44 % | 24 % | 36 % |
| Reached the end | yes | yes | yes |
| Result, built / original | tip -7.719 / -7.719 um; hottest point 630.96 / 630.96 K | S11 0.07184 / 0.07183 at 1.55 um; radiated power 0.34122 / 0.34104 W/m at 1.65 um (other element order in the mesh) | first ten frequencies identical (613.69 Hz ... 62,835 Hz); band edges 21,105.4 and 45,704.2 Hz identical |

A needed eight insertions because the smallest possible piece was tried each time. In substance they are the same everywhere: the start, the parameters, the mesh size or refinement, the study, the couplings.

### What happened, step by step

| Step | A | B | C |
|---|---|---|---|
| Start | No "new". An example cannot be emptied either: studies, couplings, parameters and mesh have no Delete, and features and physics refuse to go while these name them. YAML | YAML | YAML |
| Parameters | An empty Parameters node shows an empty panel. 12 inserted | 18 inserted. The four defined by a formula cannot be edited afterwards | 9 inserted |
| Geometry | Six boxes in 48 steps with Duplicate. The first size has to be typed as `["D8","D9","D11"]`; `[D8, D9, D11]` and `352, 352, 20 um` are refused with "invalid value (undefined)" | Outline of 124 points pasted into a field of 200 px. Rectangles and the difference work well | Outline and the layer list as JSON text. The sketch cannot be seen until it is extruded |
| Preview | Nothing is drawn before a mesh size exists, and the mesh node cannot be added. The picture kept showing the example the page was opened with | New shapes appear outside the picture; Fit is needed | Same as A: the page showed the former model beside the new tree |
| Materials | Values work. A click on a body to choose it left the material and opened the geometry | Worked | Worked |
| Conditions | Names of the faces typed from the entity list. The list says `anc_t.zmax`, the field wants `bnd:anc_t.zmax` | Typed; edges found with the filter of the list | Typed; the picture says `shape.e3 in layer full`, the field wants `bnd:shape.e3` |
| Couplings | YAML. **Without them the model solves, says "solved", and gives 300 K everywhere and no movement, without a word** | none | none |
| Mesh | hmax by YAML | grading typed; three refinements by YAML | grading typed; two refinements by YAML |
| Study | YAML; Compute without one says "no study in the spec" | YAML; then the sweep editor worked well, but reported "added sweep: 1 points" for 16 | YAML; wavevectors as JSON text |
| Results | Page lost once (gap 1). A new global value starts with `ec.ec.P`, which is not valid | End points of a drawn line take numbers only; a parameter typed there is dropped without a message. A copied integral keeps a boundary list that is then refused | Worked; 13 fields for five frequencies |
| Keep it | Only as a link of about 9,600 characters that opens on top of the example it was started from. Reloading the page loses everything, without a question | same | same |

What worked well and should stay: Duplicate and rename in the tree (references follow), expressions with parameters and units in nearly every field, the tooltips with the value in SI units, undo over everything, the sweep editor, the result templates, and messages of the engine such as "heat: nothing fixes the temperature: ... add one of these conditions".

## 2. Gaps

Kind: **B** blocker, **S** slow, **U** unclear, **W** wrong. Size: **S** one or two files; **M** several files with tests; **L** a new component or a change of the model file. Cause: *interface* = the engine can do it; *engine* = it cannot. The toolbar with icons, the place of the add button and the right-click menu are work of the branch `visual-language` (DevLog-088) and not listed. Web files are under `apps/web/src/lib/`.

| # | What | Where it hurt | Kind | Cause and place | Size | Needs |
|---|---|---|---|---|---|---|
| 1 | The page crashes and the model is lost when a second entry is added while its folder is selected (Datasets, Physics, Materials) | A; repeated on an unchanged example | W, B | interface: the effect in `workbench/Settings.svelte` that opens changed groups calls `diffPatch(was.value, value)`; for a list whose length changed it throws "root replacement is not an edit" (`state/diff.ts`) | S | |
| 2 | No empty model; no choice of dimension | A B C | B | interface: `routes/workbench/+page.svelte` accepts only ids of `sims.ts` | M | |
| 3 | Nothing is saved; reload loses the model without a question; no file download or open | A B C | B | interface: `state/model.svelte.ts` holds the text in memory; a link holds the difference to an example (`state/diff.ts`) | M | 2 |
| 4 | Parameters cannot be added, renamed, deleted, given a unit, a range or a text; formulas cannot be edited | A B C | B | interface: `ui/ParamSlider.svelte` shows a formula as text; `state/edit-ops.ts` knows no parameters | M | |
| 5 | Studies cannot be added or deleted (only sweeps can) | A B C | B | interface: `ADD_PARENTS` and `editTarget` in `state/edit-ops.ts`; the study types are registered | S | |
| 6 | Couplings cannot be added or deleted | A | B | interface: same place; `packages/physics/src/couplings/` states from, to and needs of each type | S | |
| 7 | Physics that could be coupled are solved apart, without a word | A | W | interface: no check compares the physics of a study with the couplings that exist | S | 6 |
| 8 | Mesh size and refinements cannot be added | A B C | B | interface: `state/tree.ts` leaves out `size` and `refine` when they are absent; no add entry | S | |
| 9 | Folders for missing blocks are not in the tree, so nothing can be added to them | A | B | interface: `state/tree.ts` (known since DevLog-051 O2) | S | |
| 10 | A click in the view does not fill a selection; it opens the geometry instead | A B C | S | interface: `fromView` in `workbench/Workbench.svelte`; level, box and shift selection exist (`gfx/view-state.svelte.ts`), the field is plain text (`ui/FieldEditor.svelte`) | M | |
| 11 | Names in the view and the list differ from what the field takes | A C | U | interface: `gfx/labels.ts`; `ui/FieldEditor.svelte` | S | 10 |
| 12 | No picture of the geometry without a mesh, a mesh size, and a complete model | A C | B | interface: Geometry view draws the mesh; `@amp/geom` gives the exact 2D shapes without one, solids would need their own surface | L | |
| 13 | The picture keeps the former model when the new one cannot be drawn; the view does not follow new shapes | A B C | W | interface: `workbench/session.svelte.ts` keeps the last mesh | S | |
| 14 | One unfinished entry stops everything; its message lies over the middle of the picture and catches clicks | A C | S | interface: `buildMesh` needs a valid model; `gfx/GfxStatus.svelte` | M | 12 |
| 15 | Vectors and lists must be typed as JSON text when empty; a wrong form is refused as "invalid value (undefined)" | A B C | U | interface: widgets `vector` and `snippet` in `schema/form.ts` and `ui/FieldEditor.svelte` | S | |
| 16 | No table for points of an outline or for layers of a stack | B C | S | interface: `ui/FieldEditor.svelte` falls back to JSON | M | |
| 17 | Nothing can be drawn: no rectangle, outline or line with the mouse, no snapping, no handles | B C | S | interface: the view has cut line and cut point; handles exist for four models of the Play page (`play/heroes.ts`) | L | 12, 16 |
| 18 | No repetition: 30 periods are 124 points | B | S | **engine**: no array, move, rotate or mirror feature in `packages/geom/src/spec.ts` (Repeat in the view and dataset arrays copy the picture, not the shape) | L | |
| 19 | No import of an outline | B | S | **engine**: no reader in `packages/geom` | M | 16 |
| 20 | No difference, union or rounding of solids; one extrusion per model; boxes with an extrusion are refused | not needed in A to C | B for others | **engine**: `geometryFromSpec` (boxes, cylinders, one stack) | L | |
| 21 | No named selections; six bodies are typed five times in A | A B | S | **engine**: the model file has none | M | 10 |
| 22 | The library material is a free text `materials/<id>`; a wrong id gives a list of all ids on Compute | materials test | U | interface: the library is loaded (`materials.ts`) and has a search page | S | |
| 23 | What is missing is said only on Compute, as text in a bottom tab without a way to the entry | A, five small tests | U | interface: `reasons` in `workbench/Bottom.svelte` are plain text; the engine check runs before any mesh and could run on every edit | M | |
| 24 | Expressions are typed blind: no list of result names, parameters or functions | A B C | U | interface: names are in `RESULT_NAMES` of `@amp/physics` | M | |
| 25 | Wrong templates: `ec.ec.P` with several physics; a boundary list that a line dataset refuses | A B | W | interface: case `global` of `evalItemTemplate` in `results/plot-ops.ts` adds the physics name twice; `over` is not removed when the dataset changes | S | |
| 26 | A formula in a vector with one unit is dropped without a message | B | W | interface: `Number(s)` gives "not a number" in `ui/FieldEditor.svelte` | S | 15 |
| 27 | A sweep reports "1 points" for 16; a rename is lost when the next field is filled within 0.1 s | A B | W | interface: `workbench/SweepEditor.svelte` counts after the draft was reset; `renameNodePatch` is built from data that change meanwhile | S | |
| 28 | A finished solve has no plot or table; each is five or more steps, one entry at a time | A B C | S | interface: Save as plot group exists for the shown picture; nothing makes a table of the main numbers | M | 24 |
| 29 | Options that cannot work are offered: plane stress in 3D, 12 shapes at the same level | A C | U | interface: the check of the engine is not used for the lists | S | |
| 30 | Sources, assumptions and open points are read only | A B C (13 to 29 % of all values) | S | interface: `listing` in `workbench/Settings.svelte` | M | 4 |

Gap 18 to 21 and the solids part of 12 are the engine or model-file work. Limits of the physics that the original A names itself (properties that depend on temperature as a typed table, large deflection, radiation between surfaces) are not part of creating a model and are left out.

## 3. How it should work

All of this uses the parts of DevLog-088: `Tool`, `PopTool`, `ToolGroup`, the tree menu, grey with a reason, tooltip after 1 s, sharp corners, tokens for colours.

**Start.** The model picker gets a first row, New (plus icon). It opens a small panel: four icons (2D, axisymmetric, 3D, copy of the open model), below them the physics that can be solved in that dimension, as icon buttons, several at once. Create makes the model with the folders, an automatic mesh size, one study for the chosen physics and the couplings that exist between them, listed so that each can be taken out. Nothing physical is filled in. Undo steps back to the empty model.

**Own models.** The picker shows a group Yours above the examples: name, dimension, time of the last change. Saved in the browser after each operation, with the last 50 operations for undo. Icons for download, open a file, rename, delete. The address gets `?own=<id>`. A link still carries the whole model.

**Tree.** All folders are always there; an empty one is grey and opens its add menu on click. Parameters, studies, couplings, mesh size and refinements get the same operations as shapes and physics: add, duplicate, rename, delete, in the menu of DevLog-088 and through `applyTreeOp`, so that the agent gets them too.

**Parameters.** One table: name, value or formula, unit, value in SI, text in the tooltip. The slider appears on the row under the pointer. Enter in the last row starts a new one. In any field, typing an unknown name offers "add parameter w_rib" in the list below the field, with the unit the field expects.

**Selections.** A selection field shows small tags (one per body or face, short name, cross to remove) and a crosshair button. With the crosshair on, or right after a condition was added, the view is in picking mode for that field: the level is set by what the field accepts, a click adds or removes, box and shift work as today, faces that other conditions of this physics hold are hatched, Esc or Enter ends. The settings stay on the condition. A small menu at the field: all, all outside faces, rest (not used yet), same as another entry. Pointing at a tag lights the face, pointing at a face lights its tag. Typing stays possible, with or without `bnd:`.

**Drawing.** In the Geometry view of a 2D model or a sketch: a tool group Draw with line, rectangle, circle, polygon. Clicks snap to points, edges, the axes and a grid; the length and angle stand at the pointer and can be typed, also as a formula. The result is an ordinary shape in the tree. Selected shapes show handles; a handle on a value that is a parameter changes the parameter, one on a formula is grey and says why. Points and layers are tables (x, y or thickness, sketches, divisions) with paste from a spreadsheet; the row under the pointer lights up in the view.

**Array.** A shape "array" with input, count (a number or a formula) and step (x, y, z). Model B becomes a slab, one groove and an array. Names of the copies follow the rule `<shape>.<n>.<edge>`, so conditions survive a change of the count except for copies that are gone, and these are listed.

**What is missing.** One counter beside Compute: a green tick, or a number. A click lists what is left in plain words ("heat needs k of material plate"), each line leads to the field. The check runs after each edit without a mesh. The picture is always drawn from what is complete; an unfinished entry is outlined in amber in the tree and left out, the text over the picture goes away. When two solved physics have a coupling that is not used, a line says so and has an add button; it can be dismissed and does not stop a solve.

**Results.** After the first solve of a study without plots, the shown picture and the main numbers are offered as one entry, "keep as plot and table". An expression field opens a list by physics (name, plain word, unit) on a click or on Ctrl+Space, with parameters and functions behind it.

## 4. Order of work

Each phase is useful alone. Counting as in section 1 (actions and typed values together, JSON text not allowed from phase 3 on). The limits are goals derived from the counts measured here plus the parameter, study and coupling entries that were inserted; they are not measurements.

| Phase | Content | Gaps | Size | Done when |
|---|---|---|---|---|
| 0 Repair | The faults that lose work or mislead | 1, 13, 25, 26, 27 | S | The crash test fails on 0.2.6 and passes; adding to every folder while it is selected works; after an edit that cannot be drawn no former model is shown |
| 1 Start, save, add everything | New, own models, all folders, parameters, studies, couplings, mesh entries, empty vectors | 2 to 9, 15 | L | A, B and C are built with no YAML in at most 300, 340 and 210 steps (JSON text still allowed for outlines, layers and wavevectors); the page is reloaded in the middle and nothing is lost; A without couplings says so |
| 2 Pick and see | Picking for fields, names, geometry picture without mesh, unfinished entries, the list of what is missing | 10 to 12, 14, 22, 23, 29 | L | A in at most 230 steps with no name of a body or face typed; five incomplete models each lead to the field in one click |
| 3 Draw and repeat | Tables, drawing, handles, array, import of an outline | 16 to 19 | L | B and C with neither YAML nor JSON text in at most 260 and 200 steps; B with 60 periods by changing one value |
| 4 Results and expressions | Expression list, first plot and table, notes and sources | 24, 28, 30 | M | From the first solve to the plots and tables of A in at most 25 steps, 55 in the trial |
| 5 Pass it on | Named selections, own model as a Play view (section 7), proposal of an own model for the library | 21 | M | A model built from New is opened from a link as a Play view with sliders, on another computer, in at most 5 steps |

Phases 2 and 3 can run side by side after phase 1; both change `gfx/Graphics.svelte`, so one of them owns that file at a time. Phase 0 and the operations of phase 1 do not depend on DevLog-088; the New panel, the parameter table and everything in the toolbar should start after it is merged.

**Tests.** The three builds of this document become end-to-end scripts that only click and type, one per model, with the step count in the output. They run by hand before a release, not in CI (limit of 5 minutes). In CI: unit tests of the new operations with undo and rename, like `e5-edit-ops.test.ts`.

## 5. Left out on purpose

- Booleans, rounding and free placement of solids (gap 20): a solid modeller is a project of its own. Boxes, cylinders and one stack of layers carry the library today.
- Import of 3D shapes.
- Constraints between lines of a sketch. Formulas with parameters do this job here.
- A step-by-step assistant. New plus the list of what is missing does the same without a second way of working.
- Accounts, a server for models, working on one model together.
- Building on a phone. Viewing and sliders stay.

## 6. Decisions for the owner

**Decided 2026-12-27: all five as recommended; phases 0 and 1 start now.** Gap 1 is repaired and live since 0.2.7.

1. **Where own models are kept.** Recommendation: in the browser, plus a file to download and open. No account and no server; clearing the browser data deletes them, so the picker says when a model has no downloaded copy.
2. **May an unfinished entry be part of a model?** Recommendation: yes. It is kept, left out of picture and solve, and listed as missing. The alternative, a form that adds the entry only when complete, forbids picking faces for it in the view.
3. **Array as a shape in the model file, or as copies written out.** Recommendation: a shape of its own, although it changes the model file and the naming rules. Written-out copies would give B its 124 points again and no count to change.
4. **Are couplings switched on by New?** Recommendation: yes, visibly listed. Two physics chosen together are nearly always meant to be coupled, and the silent uncoupled solve of A is the worst trap found.
5. **Generated Play views: half to twice the value when a model states no range?** Recommendation: only where the model builds over that range, marked as "not a stated range" (section 7).

Status 2026-12-27 16:19: scope written. Next: answers to section 6, and the repair of gap 1 as a change of its own.

- [ ] Phase 0 repair (gap 1 done, 0.2.7)
- [ ] Phase 1 start, save, add everything
- [x] Phase 2 pick and see (built and checked 2026-12-30, not merged: waits for the look of the owner)
- [x] Phase 3 draw and repeat (0.3.3; DevLog-097 and DevLog-098). The goals for steps are missed: B 302 of 260, C 243 of 200
- [x] Phase 4 results and expressions (DevLog-099). The goal of 25 steps is met with made names (23), missed with typed ones (51)
- [ ] Phase 5 pass it on

### What was checked and what was not

- Run: the three originals and the three rebuilt models, all solved in the browser; the crash on an unchanged example; five incomplete models; 23 models on the drag mesh; a geometry check of all 194 model files. All on a development server in a headless browser, on a computer busy with other work.
- Not run: the released build (gap 1 comes from code that it contains, but it was not triggered there), other browsers, touch, opening the long links, renaming a dataset that a plot uses, the unit tests (no code was changed).
- The builder was a script that knew the code. A person needs more steps, and no time for a person was measured.
- Pictures and the log of every step: `<scratch>/model-creation/pics/` and `m1.jsonl`, `m2.jsonl`, `m3.jsonl` beside it. They are not in the repository.

## 7. Play views for more models

**The Play page already works for models that are not on its list.** Opened by address on the development server, `/play/joule-wire` and `/play/tsv-stress-3d` came up with sliders, picture and result numbers, with no set-up by hand. What holds the others back is the list `HEROES` in `lib/sims.ts`, from which the pages are generated. Handles, focus, mirror and accuracy in `play/heroes.ts` are extras; a model without them still works. Dragging was measured in the workbench, which uses the same solve path, not on these two pages.

### How many models follow a slider

Measured: time from the input to the result on the drag mesh (sizes doubled), median of 4 steps after the first, 23 models of 23 kinds of problem. The computer was loaded by other work (load average 18 to 29), so the times are more likely too long than too short.

| Median | Measured models |
|---|---|
| up to 0.3 s (12) | nafems-t3 26 ms, kirsch-plate 44, cylinder-cavity-axisym 51, tsv-stress-3d 80, steel-bar-rectangular 146, joule-wire 170, hybrid-bond-pad 173, phc-square-rods-lower 182 (not listed in the library), acoustic-duct 189, bragg-mirror-ports 198, interposer-thermal-3d 249, micro-coax-superconducting 272 |
| 0.3 to 1 s (9) | heat-plate-fin 344, silicon-diode 362, bimetal-strip 377, doped-si-heater-rib 403, eddy-hollow-cylinder 429, helmholtz-coil 541, cpw-sapphire 692, hadley-rib-wo02 769, pzt4-cube 822 |
| over 1 s (2) | tfln-mzm-eo 1,396, ln-fbar-2d 2,646 |

The limits 0.3 s and 1 s are a choice: below the first the picture follows the hand, below the second it follows with a delay.

**Estimate** for the 179 listed models, giving each the time of the measured model of the same physics, dimension and study: about 60 up to 0.3 s, about 72 between 0.3 and 1 s, about 10 over 1 s, and 37 of kinds that were not measured (N/A). So **about 130 of 179 would qualify at 1 s**. The weakest part is the 30 mode solves of waveguides, which rest on one model whose slowest step took 1.36 s. The real number should come from a script that times each model once, not from this estimate.

### Ranges of the sliders

- Stated in the model: 24 ranges in 15 models, for 1,692 numeric parameters in the listed models. 31 models have a parameter that a study sweeps; 41 have one or the other.
- Everything else gets half to twice the value today (`state/params.ts`), which is a choice of the interface without a source.
- Measured on the listed models: each numeric parameter alone at 0.5, 0.75, 1.5 and 2 times its value, 6,644 cases. The check of the model or the geometry refuses 234 (3.5 %). 1,503 of 1,661 parameters pass all four; 63 of 179 models have at least one that does not. One geometry takes about 20 ms, so the limits can be searched when a list is generated, or in the browser before the first drag.
- Building is not the same as making sense: an outside temperature of 294 K gets a slider from 147 to 588 K.

Proposal, in this order: the stated range; the span of the swept values; else the part of half to twice the value in which the model builds, drawn with a dashed track and the tooltip "not a stated range". Temperatures in kelvin and material values get no slider without a stated or swept range. Nothing found by the search is written into the model file.

### What fails when a parameter changes

| What | Measured | Answer |
|---|---|---|
| Geometry or model refused | 26 of 436 steps in the 23 models, 14 of them in tfln-mzm-eo (shapes overlap) | Limits from the search above; at the limit the slider stops and says why |
| Study refused | 2 steps in ln-fbar-2d: an electrode no longer touches the film | The engine check without a mesh (gap 23) belongs to the search |
| Colour range | the largest value changed by 0.35 to 3.9 times | Hold the range during a drag, fit on release, and a lock |
| Several parameters moved together | not measured | Keep the last good picture, marked as such, with a way back to the last good values |
| Names of faces that change with the geometry | not measured | Part of the timing script |

### Result number and first picture

The first entry of the model's own evaluations, as the page does today, with the others below it. 10 listed models have no evaluation; they get the first number the solver reports. The first picture should be the first plot of the model: `joule-wire`, a heating problem, opens on the voltage. The list at the right shows each number twice (`ht.T_max` and `T_max`), which should be one.

### From an own model to a Play view

A Play icon in the workbench opens the open model as it is, saved or not. In the Play page an edit button shows a tick, a range and the order for each parameter, and a choice of the main number and the first plot. These choices are kept in the model file as one small block, so a link carries them. Handles come from the geometry where a size or a position is one plain parameter (width of a rectangle, radius of a circle); all others stay made by hand.

### Size, test and place

| Step | Content | Size | Place |
|---|---|---|---|
| 1 | A timing script writes the list of models that qualify, with the measured time; pages for all of them; first plot, single numbers, held colour range | M | After phase 0; needs none of the other phases. The picker of the Play page from the UI round shows the list |
| 2 | Ranges by the order above, limits by search, reason at the limit | M | After step 1 |
| 3 | Own models, the block with the choices, handles from the geometry | M | Phase 5; needs own models from phase 1 and handles from phase 3 |

Done when: every model on the generated list opens as a Play view; a script moves each slider to both ends and none ends without a picture or a stated reason; the median of a drag step is at most 1 s for each on the computer of the test; and model A, built from New, becomes a Play view in at most 5 steps.

## 8. Building phases 0 and 1

Owner, 2026-12-27: "yes, start phases 0 and 1 with your recommendations". The five recommendations of section 6 hold. Gap 1 is repaired by its own change (0.2.7).

### Step 1: operations and storage, below the interface

- **Entries left out** (`packages/spec/src/active.ts`). `enabled: false` on geometry features and conditions. One function makes the copy of the model without them, used by the check, the mesh and the run, so that none of them can disagree. A reference to a disabled shape is an error that says so.
- **Unfinished entries.** An entry with an error stays in the model. For a run, what the study does not read (other physics, other studies, results) is left out and named. What it does read (shapes, materials, mesh, parameters, its physics and their conditions) stops the run with the list. Leaving out a condition the visitor added would answer another question; disabling it is the way to say so. For the picture of the geometry unfinished shapes are left out and named.
- **Tree operations** (`state/edit-ops.ts`): parameters, studies, couplings, mesh size and refinements beside features, materials, physics and conditions; move and disable; rename of results nodes. One patch each, through `applyTreeOp`; the agent tool gets the same list.
- **Parameters in expressions** are renamed where the schema says a field is a quantity or an expression, never in names of options or texts. The values of all other parameters must be the same after a rename, else it is refused.
- **Couplings not used**: a notice when a study solves two physics that a registered coupling could connect and none does.
- **Edits in a row** are built from the newest state of the model, not from the one the form was drawn with (gap 27).
- **Empty model** (`state/new-model.ts`) and **own models** (`state/own-models.ts`): one record per model in the browser storage, written at once and synchronously, since a page that closes gives no time for more. The text of the model is always readable by itself in the record. Storage full, blocked, two tabs, a record of a newer version and a damaged record each have a state and a test.

### Progress
- 2026-12-31 00:09. Final state. All materials (`setup-check.ts --materials`): 3720 choices, 685 solve at once, 3035 say what is missing and solve once it is typed, 0 faults. Normal run: 93 choices, 0 faults. Web tests 579 of 579; `start-check.ts` at 1440 and 390 px and `keep-check.ts` pass. The interface smoke was not run on this state. `build-by-hand.ts`, on an earlier build: hot-arm-actuator and si-grating-coupler-2d pass; beam-with-blocks-bands did not finish (time limit), result unknown.
- The count beside Compute was seen above zero at 390 px right after typing: it follows about 140 ms later, before the solve ends. The check waits for it now; the page was right.
- 2026-12-27 16:38 Plan of step 1 written.
- 2026-12-27 17:02 Step 1 built.
  - Operations: `state/edit-ops.ts` (dispatch, shapes, materials, physics, conditions), `state/block-ops.ts` (parameters, couplings, mesh, studies, move, switch off), `state/edit-base.ts` (shared). The agent tool `edit_tree` has the same operations (up, down, toggle; from and to for couplings); the size of its definitions stays under the limit.
  - Tests: `apps/web/test/block-ops.test.ts` (each operation is one entry, Undo gives the text back byte for byte, Redo the data; one parameter renamed in every third library model), `packages/physics/test/active-entries.test.ts` (switched off and unfinished entries up to the solved values), `field-values.test.ts`, `own-models.test.ts`, additions in `e7-edits`, `tree`, `tree-menu`, `params`.
  - Coupling notice over all 194 library models: none has it, and every study of them runs as before.
  - In the browser: an empty 2D model filled from the tree to a solved study of currents and heat, first without and then with the coupling; refused with the list while two values were missing; edits made at the same moment (two renames, a deletion, an addition) all kept; a sweep of 4 points reported as 4.
  - The form showed an error page when a parameter without a value got one. The cause is gap 1; its repair (0.2.7) covers this case too. It is not on this branch yet and was put in only for the check.
- Not done, known: an entry added to a list written as `[]` is written on one line of the model file; to be laid out anew at the download (step 2). A renamed parameter moves to the end of its block. The library of a material, its values and the choice of places on the picture still need the YAML text or typed names (phases 2 and 3).
- 2026-12-27 17:13 Full physics test suite run once: 500 of 500 pass.

### Step 2: the interface

Owner's decision passed on by the coordinator, 2026-12-27: the form for material values moves from phase 2 into this step, so that models A, B and C need no YAML at all. Places are still typed by name; choosing them in the picture stays in its later phase.

- **New** (`own/NewTool.svelte`, `state/new-model.ts`): name, space, physics, couplings between them, one study, all without values. Study types that cannot solve the chosen physics are grey with the reason. New also adds an empty mesh size, because the engine has no size of its own; it is listed as missing. Copy of the open model and model file are in the same panel.
- **Yours** (`own/OwnList.svelte`, `own/store.svelte.ts`): in the model picker, with date, file or no file, download, rename, delete after a question. Address `?own=<id>`; a link to send holds the whole text (`#m=`).
- **Saving**: after each operation; during a drag at intervals; at `pagehide`. Leaving the page takes over a value that is still being typed, and the browser asks while that is being written.
- **Parameter table** (`workbench/ParamTable.svelte`). The slider keeps the range it had at the start of a drag.
- **Material form** (`workbench/MaterialForm.svelte`, `state/material-ops.ts`): library material, own values, origin and source of each, stated once for all or one by one. The origin is stored where the materials of the examples have it (`provenance.values`). Without an origin the value is used and marked. Rows without a value are those that the physics reads (`engine/props-in-use.ts`).
- **Messages** also lists what a solved answer leaves out, such as a missing coupling.

Two scripts are run by hand, not in CI, against a dev server:
- `apps/web/scripts/build-by-hand.ts <origin> <model>` builds A, B or C from New by clicks and typing, reloads the page in the middle, compares the model and all numbers of its tables with the original, and counts the steps.
- `apps/web/scripts/keep-check.ts <origin>` closes, reloads and kills the page in the middle of a drag, a solve, a rename and a typed value; two tabs; storage full and blocked; records that are damaged or newer; files and links.

### Progress of step 2
- 2026-12-27 18:12 Step 2 built. main (0.2.7) merged first; a parameter without a value that is given one while it is selected works in the browser.

| Built from New, no YAML | Steps at 1440 px | Steps at 390 px | At most | Numbers compared with the original |
|---|---|---|---|---|
| A, hot arm | 209 | 235 | 300 | 5, all equal as shown (tip -7.718551 um, 630.9636 K) |
| B, grating coupler with sweep | 288 | 321 | 340 | 26, all equal as shown |
| C, beam with blocks | 156 | 180 | 210 | 12, all equal as shown (613.6911 Hz; 21,105.36 and 45,704.18 Hz) |

  A step is one click, one choice or one typed value. Lists typed as code: A 1, B 1 (the outline, 3,845 characters), C 3. The page was reloaded once in the middle of each build and the model was the same. Not rebuilt: texts of parameters, sources of the parameters, assumptions, and the outline of the undeformed shape, which is set in the picture. A without its couplings says so under Messages and Progress.
  - keep-check: all checks pass, among them the page closed 0, 5, 20 and 60 ms after a rename, and killed 1.2 s after the last step of a drag. A page killed sooner can lose the last moment of a drag; that was not measured.
  - Web tests 370 of 370; type check without errors.
  - Found and repaired on the way: a rename was refused in an unfinished model when the new name was part of a word in a message ("si" in "missing"); the slider of a new parameter ran away during a drag, because its range followed the value; New offered a frequency study first for heat.
- Known: a duplicate keeps all settings of its source, so a duplicated port is driven too until that is taken out. The deformation plot can be added only after a first solve. Solving the band structure of C took 40 s in the headless browser, and one of its processes reached 2 GB.
- 2026-12-27 18:22 The finished interface branch and main with it (#22) merged; only the changelog conflicted. Repeated on the merged state: A at 1440 and 390 px, B and C at 1440 px (same steps, same numbers), keep-check, web tests 372 of 372, type check.

### Repairs after the audit of step 2
- 2026-12-27 19:08 main (0.2.8) merged; the lines of this change stand under "Unreleased" again. Repaired:
  - **Deleted in another tab** (`state/own-models.ts` `elsewhere`, `own/store.svelte.ts`, `own/OwnBar.svelte`): said as such, with "Keep it". "Show the other state" looks again before it loads anything, and a reload of a last copy asks first.
  - **Second link in one tab** (`own/follow-link.ts`): an address that differs only after the "#" opens its model. A question only when the open model is saved nowhere; "No" gives the former address back.
  - **Switched off** (`switchedOff` in `packages/spec/src/active.ts`): shapes, and conditions of the physics the study solves, are a quiet note beside the result. Bar with 400 K and 250 K: 325 K in the middle; one switched off: 400 K and the note.
  - **Forms**: a bare number takes the unit it had, else that of the other components, else the one the box states; a 0 always. One point without the outer brackets. Names in selections are offered (`ui/names.ts`, `ui/NameBox.svelte`); shapes and physics are lists to choose from. No patterns and no "unknown variable" in tooltips.
  - **Results**: a new entry that reads a solution dataset adds one when there is none for the solved study, in the same operation.
  - **Drafts** (`own/drafts.svelte.ts`): text of the YAML tab and edits of a library model are kept for the tab of the browser. After a reload they are in place; when the example is opened anew the original shows and the edits are offered. Closing the tab drops them. Where the browser keeps nothing, it asks.
  - **Own material values**: another value gives up the origin of the former one. Where the origin was stated for the whole material, this value becomes "Not known". "Own choice" stays.
  - **Saving with 20 models**: a record is read again only when its text in the storage changed. The index is in memory and not stored, so it cannot disagree with the records. 2.4 to 8.9 ms per save with 20 copies of model A (Node, not the browser).
  - A 3D or axisymmetric solid gets the only form of the equations that fits; the two EM cavity tiles have different names.
- 2026-12-27 19:19 Checked on the repaired state: type check; web tests 380 of 380, physics 501, spec 74, agent 79, geom 59, mesh 36, post 44, core 103, materials 71, rt 16, eval 152, all pass; keep-check 50 of 50 (19 new); quick smoke 4 of 4; A, B and C built again at 1440 px in 208, 288 and 155 steps with the numbers of the originals.

### Derived datasets, sources of parameters, transducers
- 2026-12-27 19:52 main merged three times (#24, 0.2.9 with #26, #25). Built on it:
  - **Sources of parameters** (`state/origins.ts`, `OriginFields.svelte`): one rule and one wording with the own material values. It works on every edit of a value (table, slider, handle in the picture, YAML text, agent), so a new way to change a value needs nothing of its own. The same value, a text or a range keep the source. A drag is still one operation, and Undo brings value and source back; for that the log merges steps that also touch the sources (`packages/spec/src/oplog.ts`).
  - Stating a source or a text no longer marks the result as out of date (`session.svelte.ts` `onEdit`); it did so before.
  - **Forms**: lists of plain entries (planes of a mirror, crystal axes, photoelastic constants, moisture values, recombination) have one row per value, with the names of the materials to choose from. Points on a revolved body have three boxes. Stress components are typed as "all", "off" or names. Menu texts say what an entry makes, without file notation.
  - **One solution dataset**: a plot and a shortcut are built from the newest state inside the edit queue, so two quick clicks share it. Tested in both orders.
- By hand in the browser, 3D from an empty page: symmetry plane, Compute, Mirror by the toolbar, a second plane added and deleted, the mirror deleted with its plot and brought back; then repeating sides, Compute, Repeat cells, four copies without phase. One solution dataset each time.
- Known: a plot of the displacement components of a solid cannot be evaluated any more once the sides repeat, because that study gives real and imaginary parts under other names; the plot says so and has to be added again.
- C grew in the library by an array, a cut line and a line plot. By hand it now takes 219 steps at 390 px, above the 210 set for the earlier model; its 12 numbers are equal to the original.

## 9. Building phase 2, pick and see

Plan, 2026-12-30 19:21. Branch `create-pick` from main at e87720ca. Gaps 10, 11, 12, 14, 22, 23 and 29.

### Operations
- One new operation `select` in the tree operations (interface and agent tool `edit_tree`): the place of a selection and its whole list of names. The interface works out the new list from a click, the agent gives it. One entry of the log each, so Undo takes back one click. The names are those of the geometry kernel, so they hold when a dimension changes.
- A name of the drawing that the kernel does not have (edges and corners of boxes) is not stored; the picture says why.
- A numbered piece of a cut face (`#2`) can mean another piece once the number of pieces changes. The list of what is missing then asks for a look at it.

### Screens
- **Selection field**: names as tags with a cross; crosshair button; "All"; a small menu with the rest that no other entry holds and "same as" another entry. Typing stays possible.
- **Picking**: starts by itself after an entry with an empty selection is added, or by the crosshair. The settings stay on the entry. A click takes or drops, again at the same place takes the one behind, the box takes several, Esc ends. For faces, a switch lets a click on a body take its free outside faces. After Duplicate the first click replaces the copied selection.
- **Phone**: the picture opens with a bar that says what is taken, and Done leads back.
- **Picture without a mesh size**: a size from the extent of the model, for the picture only. A shape that cannot be built is left out and named; nothing covers the picture.
- **What is missing**: a number beside Compute opens one list for the chosen study; each line leads to its field in one click. It also has what no check said before: a body without a material, a library material that does not exist, a selection that names nothing drawn, no fixed place.
- **Choices that cannot work** are grey with the reason, in the lists of a field and in the menu for shapes.

### Checks
Trial A in at most 230 steps without a typed name of a body or face; B and C as before; five incomplete models led to the field in one click each; keep-check, smoke, tests, and one new model by hand.

### What was built
| Gap | Built | Where in `apps/web/src/lib` |
|---|---|---|
| 10 pick in the picture | crosshair, tags with a cross, click, box, part behind, body to its free faces, Esc, touch bar | `workbench/picking.svelte.ts`, `state/pick.ts`, `ui/SelectionField.svelte`, `gfx/PickBar.svelte` |
| 11 names | lasting names of the kernel, offered as "All", the rest, or the same as another entry | `state/select-ops.ts`, `post/kernel-names.ts` |
| 12 picture without a mesh | own size from the extent, unfinished shapes left out and named | `engine/picture.ts` |
| 14, 29 what is missing | one list for the chosen study, one click to the field | `state/open-items.ts`, `workbench/open-list.svelte.ts`, `workbench/OpenTool.svelte` |
| 22 unfinished entries | amber when not filled in, red when wrong | `ui/FieldEditor.svelte` |
| 23 choices that cannot work | grey with the reason | `state/options.ts` |

### Decisions
- **Lasting names.** The kernel cuts the side of a cylinder into `bnd:cyl.side.z1` and so on where bodies meet it. The parent `bnd:cyl.side` is stored when it stands for the picked part alone, because the count behind `.z` changes with the heights of other bodies.
- **What does not last** is said in the interface: edges and corners of boxes have no name in the kernel and cannot be picked; a piece `#2` of a cut face can become another piece, and the list asks for a look at it.
- The agent sets the whole list. Adding and taking away single names was left out: it would be a second way to do the same.
- The definitions of the agent's tools grew to 17,083 bytes; the limit in the test went from 17,000 to 17,200.
- Clicks made while a new mesh is read are kept and carried out in their order.
- Outside the seven gaps: a new deformation plot starts with the displacement of the solid.

### Progress of phase 2
- 2026-12-30 21:14 Built and checked on the state with main at da94b77a (#190).

| Built from New | Steps at 1440 px before | after | at 390 px before | after | At most | Numbers compared with the original |
|---|---|---|---|---|---|---|
| A, hot arm | 229 | 230 | 259 | 273 | 230, phone 270 (missed by 3) | 5, all equal as shown |
| B, grating coupler with sweep | 288 | 304 | 321 | 346 | 340, phone 380 | 26, all equal as shown |
| C, beam with blocks | 224 | 241 | 258 | 277 | 240 (missed by 1), phone 280 | 12, all equal as shown |

  "Before" is main on the same day, with all names of bodies and faces typed; "after" has none typed. The step counts did not fall: a typed list of names was one step, and every click in the picture is one. Two results miss their limit: C at 1440 px takes 241 steps of at most 240, and A at 390 px takes 273 of at most 270 (230 plus the 40 allowed on a phone). The other four keep theirs. `build-by-hand.ts` ends with FAIL for the two, although all their numbers are equal.
  - Seven incomplete models each lead to their field in one click, at 1440 and 390 px (`apps/web/scripts/open-items-check.ts`).
  - keep-check, interface smoke (21 of 21), web tests 542, spec 76, agent 79, type check without errors.
  - A model that is no example, an aluminium plate with a pin, built by hand at both widths before the last merge: 395.66 to 397.01 K; the balance of heat by hand gives a mean of 396.56 K.
  - Found by the checks and repaired: a typed part of a name was dropped without a word; Tab from Compute no longer reached the results; the trial script chose the wrong wave for the plots of C since the numbers of modes count from 1.
- Known: B at 390 px stopped twice with "top is nowhere to be clicked" on an earlier build and passed on the last one; the cause was not found. On a phone every pick needs Done to come back. The layers of an extrude are still typed as code (phase 3).
- 2026-12-30 21:28 After the first look: the picture shows one message only; the lines of the list say what is not chosen ("heat1: no body selected yet", "T missing", "give exactly one of values or wavelengths") without names of settings from the file; "give one of" counts as not filled in (amber) while none is given and as wrong (red) with too many, and its line leads to the first of the fields. Seven incomplete models lead to their field at both widths. The limits of the trials are the original ones again.
- 2026-12-30 21:47 Repairs after the review of the pull request. All eleven faults and the suspected race were confirmed first; each has a test that failed before (`apps/web/test/picking-faults.test.ts`, in the browser `apps/web/scripts/pick-faults-check.ts`).
  - The axis r = 0 of an axisymmetric model is not offered as a face, and a click on it says why.
  - Picking belongs to its entry, not to its place in the list: after Undo or a move it goes on in the same entry, and it ends if the entry is gone. A click still being worked out when picking ends or goes to another entry is dropped.
  - A click that takes nothing leaves the selection of a duplicated entry as it was. A name that stands twice is shown once. The last name taken out of an optional selection removes the field.
  - Overlapping shapes: the count, the marking and the message follow what the names really cover, and the rest leaves out a body that another material holds.
  - A condition that is switched off holds no face.
  - H and O while picking no longer hide or isolate a body selected earlier.
  - The agent's operation takes only places that are selections, only names of the right kind and only names that exist; it lists what exists. While no geometry is drawn it says that the names were not checked.
  - The list of what is missing comes from what the study needs: a physics without a body, a parameter without a value and a 3D model without a mesh size are now listed.
  - Options that work are no longer grey: an open potential, a lumped port. A setting that needs another one first names it. Known: where another setting must be taken out first, the option is still grey with that reason.
  - Library check: 295 models with 504 studies, none reported as incomplete.
- Not done, for a later change: one shape that cannot be built, placed before 30 others, leaves the picture empty (`engine/picture.ts`); moving over a list of names can block up to 0.6 s in a model with very many faces (`chirped-finger-transducer`); the note "counted anew" is set but not shown (`workbench/open-list.svelte.ts`).
- The button for a new model shows the word "New", at 390 px too, without another row in the bar. The list that opens from the model name already began with "New model" and opens the same dialog.

## 10. Start page with steps

Owner, 2026-12-30, after opening /workbench, getting the plate with a hole and not finding the "+": "make it show a model creation landing page, and help navigate the user to setup default configs step by step thru geom, physics/multiphysics, materials, and solver types." This replaces the point "A step-by-step assistant" of section 5 and the New panel of section 3.

Plan, 2026-12-30 21:45. Branch `create-start`, stacked on `create-pick`.

### Design (first preview; replaced on 2026-12-30, see "Simplified" below)
- **One page to create.** /workbench without a model in the address opens it, and so do "+ New" and "New model". It also continues an own model, opens a file and leads to the examples.
- **No second editor.** The page is the workbench with one panel, Setup, in place of the tree and the settings. The model behind it is an ordinary model from the first moment, with the same picture, picking, forms, list of what is missing, undo and saving. Leaving the panel at any time shows the same model in the full workbench.
- **Complete from the start.** The model holds a working default for every step (3D block, heat, aluminium, steady state, one plot), so Next only shows the next part of it. `state/setup.ts` builds the default model of a choice (space, shape, physics, couplings, study).
- **A changed choice** is a merge of three models: the default of the old choice, the model as it is, the default of the new one. What the visitor changed stays where its entry still exists; names of faces follow their role (first end, second end, outside) from shape to shape. What cannot stay is named. One operation, so Undo takes it back.
- **Example values** are parameters with the origin "Own choice" and the source "Example value". The tag "example" reads that origin; an edit of the value drops it by the rule that exists since section 8. Material values come from the library only.
- **Saved** under Yours from the first change on; the step stands in the address (`setup=`), so a reload comes back to it. A page that was only looked at leaves nothing behind.

### Target
From /workbench to a solved default model in at most 4 clicks (Next, Next, Next, Compute), nothing typed. Another choice of space, shape, physics or study: one click each.

### Order
1. Preview for the owner: all four steps for 3D heat up to Compute.
2. After his feedback: every combination of space and physics that the lists offer, with defaults through to Compute, by a script in Node (solves, finite values, plot not empty); couplings; browser tests at 1440 and 390 px.

### Simplified (2026-12-30 22:14)
Owner after trying the preview: "start page too complex. empty shape is not selectable. No need to have add conditions etc. Materials selection should have a search. Last start page should have "create model" instead of "compute."" and "very simple bare three or four step selection for the basic and high level configs."
- The page holds only choices: space and shape; one physics and switches for couplings, each of which brings its other physics; one material, found by search; the study type. No values, conditions, mesh, picture or tools of the workbench.
- "Create model" writes the model once, with example conditions and values, keeps it under Yours and opens the workbench, not solved. The merge of models, the forms and the tint of held faces are gone.
- What has no example that solves is grey, with the reason as tooltip. A change that makes an earlier choice impossible replaces it and says so in one line. With Empty every physics can be chosen, for nothing is filled in.
- Choices last in the tab, the step stands in the address; browser Back goes one step back.
- Cause of "empty shape is not selectable": the change of the shape put the old geometry back whenever the new choice had no shape.

### After the review and the owner's second look (2026-12-30 23:04 to 2026-12-31)
- **Three tiles.** Owner on step 1: only 2D, axisymmetric and 3D, no shapes. Each space starts with one shape (rectangle, cylinder, block); a solid with a fluid on it only for the coupling of solid and sound (`setup-shapes.ts`). The start page makes no model without a shape any more; `keep-check.ts` and `build-by-hand.ts` open one as a file.
- **A material never blocks anything.** Owner: "missing material properties is not a hard locker". No material, study or physics is greyed or taken away for a value; moisture and rubber can be chosen, with "Own values" in place of a usual material. Studies and physics that the solver cannot do in the space are not shown. What a material lacks is a warning on its row and in the Study step.
- **The missing list** (`engine/props-in-use.ts`, `libraryGaps`) finds, on one square or cube of each material and before any mesh: values that are absent, outside their range of temperature or frequency, an index for light only, no permeability, a stiffness matrix where E and nu are read, values that depend on the direction where one number is taken, crystal axes that are not set, losses in a study without them, and the laws of a semiconductor. Text: name, symbol, unit, reason. Each line leads to the field, which the form opens for it.
- **Check.** `scripts/setup-check.ts` types a test value at each place the list names and solves; a refusal that the list did not announce is a fault. Normal run: every choice with its usual material and one other. `--materials` runs all materials, in parts; `--write` makes the notes of the page from it (`setup-materials.ts`). In `test/setup.test.ts` the list is empty for every study of the library models.
- Moisture together with heat is not offered: the solver takes moisture at one uniform temperature, and the example of heat has two.
- No permeability of any library material is sourced, so 3D and axisymmetric modes of electromagnetic waves and magnetics ask for it. Nothing was written into the materials.
- Gap of the engine, not changed: a 2D band structure of electromagnetic waves takes no permittivity from the library, and has no setting for it as 3D has (`permittivity: low-frequency`).
- Known: si-wire-on-pillar has a piezoelectric coupling without coefficients on purpose. With several materials this is a note, with one material a missing value.
- The search for waves starts at 1 GHz, below the lowest mode of silicon in the example (2.45 GHz); before, 10 GHz left out the lowest ones.
- 3D band structures: mesh 1.5 times coarser and 4 instead of 6 wavevectors.
- The choices are kept from the first moment, so those of an earlier model no longer come back. Create model, Back, Create model opens the first model again if it was not changed.
- Steps are plain buttons. "Create model" stands on the last step only.
- The library material in the workbench is a text field with search (`MaterialBox.svelte`), not a list. The search (`state/material-search.ts`) is the one of the start page: name, id, formula, usual names.
- `build-by-hand.ts` counts from the opened file, without the choices of the start page and without deleting its material. The counts are therefore not comparable with those of 22:53: hot-arm-actuator 225 of 230, si-grating-coupler-2d 302 of 340.

### Progress
- 2026-12-30 22:53. Final code: 190 combinations solve, 45 say why not, none fails (282 s). Web tests 563 of 563; interface smoke 16 of 16, with a new check of the start page; `start-check.ts` and `keep-check.ts` pass. `build-by-hand.ts`: the three models come out with the numbers of the originals (largest difference 0.0 %). Two of them miss their step limit: hot-arm-actuator 233 of 230, beam-with-blocks-bands 244 of 240. Cause: the material preselected on the start page has to be deleted before the model's own one is added. Taking the same entry over (Library: none, own values only) would save about one step by count, not run, so it does not close the gap; the misses stay open and the limits as they were.
- 2026-12-30 22:33. All combinations in Node (`scripts/setup-check.ts`): 190 solved, 45 say why not, 4 failed: a piezoelectric solid in a fluid. That pair of couplings is no longer offered together. Reasons that are said: no values in the library (moisture, rubber); sound at a frequency only in 2D; an axisymmetric solid not at a frequency; thermal expansion not at a frequency; bands need two flat faces opposite each other. Not offered because no example exists: thermo-optic, electro-optic, optomechanical, axisymmetric piezoelectric.
- Found on the way: an entry could not have the same id as the model. A model "solid" made on the start page could not have a physics "solid". The id of the model is now a name of its own.
- Known, not changed: `checkModes` in `apps/web/scripts/plot-check.ts`, lines 66-67, reports a fault for kx and ky of every band structure, for models of the library too (phc-square-rods-bands). It compares the filled lines of a column with the number of values; a wavevector is one value (`packages/physics/src/wave2d/bands.ts`, line 193) but stands on the line of each saved mode. Measured on the band example of the start page (2D rectangle): "shows 12 of 6 values of kx", with 12 saved modes. The check looks wrong, not the table. `setup-check.ts` leaves these two columns out.
- 2026-12-30 22:23. Simplified page built; `apps/web/scripts/start-check.ts` passes at 1440 (mouse, keys) and 390 px (touch).
- 2026-12-30 21:54. Preview built. 3D heat from /workbench to a solved model: 4 clicks, nothing typed, nothing missing, at 1440 and 390 px in a headless browser. In Node the defaults of heat, solid, currents and electrostatics solve in steady state with finite values on all eight shapes. Joule heating in a cylinder gives 308 K in the middle; V^2 sigma/(8 k) by hand gives a rise of 8 K.
- Not done: defaults for the other physics and for frequency, mode and band studies; browser tests; the scripts that use the old New panel; the changelog line.

## 11. Small faults of sections 9 and 10

Plan: confirm each known fault by a test or a measurement first, then repair only what is real.

### Progress
- 2026-12-31 14:00 Branch `loose-ends-033`, from main at 0.3.2.

| Known fault | Confirmed | Done |
|---|---|---|
| One shape that cannot be built, before 30 others, empties the picture | yes: the search stopped after 24 shapes; two unfinished shapes emptied it too | `engine/picture.ts`: each shape is first looked at by itself, and one that is refused only beside others is looked for among up to 400 tries instead of 24; a solid of size 0 counts too; what is wrong is left out and named, with the shapes made from it. A sketch that an extrude uses takes the extrude along, and the other sketches are drawn flat |
| Moving over a list of names blocks the page | yes, with less than the 0.6 s noted: `chirped-finger-transducer` (221 faces) had no task over 50 ms on this machine. With all outside faces of a condition taken: 604 names in `silicon-guide-between-metal-guides` (1670 faces) 194 ms, 370 names in `coupled-coplanar-resonator-filter` (983 faces) 77 ms | `gfx/view-ops.ts`: one table of names per mesh in place of a search through all faces for each name; `workbench/picking.svelte.ts`: what the stored names stand for is worked out once, not at each move. After: no task over 50 ms over the names in both models |
| The note "counted anew" is set but not shown | no: in `chip-warpage-2d` a new block on the substrate splits its top, and the list shows "the pieces of sub.top were counted anew; look if the right one is chosen" for both conditions | nothing changed |
| `checkModes` reports kx and ky of band structures | yes: "24 of 16 values of kx" in `phc-square-rods-bands` | `scripts/plot-check.ts` compares the line of each saved mode with the wavevector of its point of the path, so a wrong value is found too; the exception in `scripts/setup-check.ts` is gone. All 13 models with band structures and the 6 band choices of the start page: no fault |
| `beam-with-blocks-bands` by hand, result unknown | passes, twice: 237 of 240 steps at 1440 px, all 12 numbers equal to the original. The time limit did not come back; what caused it on the earlier build is not known. First the script stopped three times of three right after its reload, because it read the names of the faces before the picture was drawn again | `scripts/build-by-hand.ts` waits for the picture after the reload; step limits as they were |
| 2D band structures take no permittivity from the library | yes | setting `permittivity: low-frequency` of `emw-2d` (`wave2d/spec.ts`, `prepare.ts`), also for eigen and frequency studies. Same numbers as the value typed by hand, TM and TE. The five models with 2D eigen or band studies give the same numbers, fields and notes bit for bit |

- 2D has only the one value of the setting: `optical` is what a 2D study with a frequency does by itself. A library loss stops a band structure, as in 3D.
- Found, not changed: the settings of `signal` in `chirped-finger-transducer` say "names no part of the drawn geometry" for `bnd:f1.bottom` and others, although the picture marks them, and the tags are squeezed to nothing. `workbench/Settings.svelte`, line 105, lists the names and parents of the parts without their `ancestors`.
- Not changed: boxes that overlap are refused by the mesh, not by the geometry, and the picture stays empty with that message.
- Not changed: the start page asks for a typed permittivity for 2D band structures; with the new setting it could take the library value, as in 3D.
- 2026-12-31 14:10 Checks: web tests 582, spec 76, agent 79, physics 792, all passed; type check without errors, `setup-check.ts` for all bands and all 2D waves without a fault, `pick-faults-check.ts` passes at 1440 px.
