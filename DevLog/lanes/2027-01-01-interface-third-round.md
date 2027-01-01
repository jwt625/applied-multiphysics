# Third round of the workbench interface (lane, DevLog-101)

Base: branch `ui-gaps-3`, on top of the second round. Sources: the reports of two visitors who built six models by clicking, and points 6 to 10 of `2027-01-01-interface-second-round.md`. Not touched: `lib/results`, `lib/post`, `workbench/session.svelte.ts`, `gfx/Plot1D.svelte`, `packages/core`, `packages/physics`.

## Plan
Each point: reproduce in the browser, repair the cause, unit test, click at 1440 and 390 px. Hand back after A and B.

A. Wrong or stopped without a word
1. Typed names: a name that several kinds of parts have (`tsv.edge` is a wall and a line) is never chosen silently; the field offers each with its kind, and a tag says its kind where the short name alone does not. A refinement takes no line (`packages/spec`), since no mesher does. A mesh that cannot be built for Compute is said in the list of what is missing, not only under the picture.
2. New evaluations: with more than one body the list starts empty, as for a condition; the same for an edge dataset. One body is taken as it is.
3. The same body twice: a name whose parts are all in the list is not added again; the name of the whole replaces its parts.
4. Library field: emptied and left means no library material.
5. A single cylinder: refinement, growth, smallest size and budget of the mesh count as for stacks.
6. "Same in all directions" with unequal components: one empty box, and a word about what the new value leaves out.
B. Dead ends
1. Everything greyed says why at once on hover and on a tap (one rule in `ui/Tip.svelte`), and the reason of sketches says what to do.
2. Rows of a material whose body no physics has yet: what the physics of the model read.
3. Start page: "Own values" as a material.
4. Sweep: another parameter brings its own value and unit.
C. Points 6 to 10 of the second round. D. Estimate the cells before a mesh of extreme size and ask.

## Progress
- 2027-01-01 02:49 PST Start; code and reports read.
- 2027-01-01 02:54 PST Code of A and B is in; unit tests of the touched files pass (tool-entries 4, picking 10, array-ops 9, setup 16, setting-groups 5, tensor-value 5, fx-sweep 5, plot-ops 7, hand-built 7, refine-faces 6). Type check, all tests, the comparison of all models and the clicks wait for a slot.

## For the lane of the results
- `lib/results/plot-ops.ts`, `fieldsOf`, the part without a solution: Deformation, Arrow Surface and Streamline are greyed until a solve although the displacement is known from the model. Proposed (not tried):
  `const solid = ph.find((x) => want.has(str(x.id)) && x.type === 'elastic'), move = solid ? exprOf(str(solid.id), 'u') : null;`
  `return { phys, field: ..., vector: move, move, scalar: ... };`
- `evalItemTemplate`, `over()`: it gives the first body. The workbench empties it when there are several (`lib/state/first-choice.ts`); the same rule inside `over()` would make that file shorter: `{ over: several ? [] : [dom] }`.
- 2027-01-01 03:09 PST Seen in the browser on the second round: a typed tsv.edge is stored as the line; a new average has the first body and adds the second to it; a single cylinder has the same mesh with and without a refinement; "same in all directions" leaves no field for the value; a material without a physics has no rows; the sweep keeps the value of the parameter before; a greyed button answers after more than half a second. Type check: 0 errors.
- 2027-01-01 03:25 PST Checks on A and B: web tests 721 pass, mesh 65, spec 77; 297 models open and are written back unchanged; the mesh of the picture is the same as in the second round for all 297, the mesh with its refinement for the 80 refined 3D models; build done. Clicked at 1440 and 390 px. Found in the pictures: an unclear name offered longer names too (now only the ones called so), and a long name ran out of its button.
- 2027-01-01 03:26 PST Added by the coordinator to A, from the report of a third visitor: A0 the directions of poled and cut materials on the start page (first of all); A7 names typed as they are shown; A8 a refinement with a line (done with A1); A9 "all 40" shows the list; A10 the list of entities from the selection field.
- 2027-01-01 03:29 PST The steps of A and B pass at both widths after the two repairs (0 faults). Cause of the turned crystal: the start page lays the crystal axis from electrode to electrode (setup-recipes.ts, ALONG), and its electrodes are the ends along x; whoever moves the electrodes keeps the axis along x. Without an entry the axes are those of the model, so in a 2D section the axis points out of it.
  Repair: one table of the materials with directions (state/crystal-axes.ts) for the start page and for a library material chosen later; the usual direction is normal to the plate (z in 3D, y in a section), the electrodes of the start page go to its two faces; silicon is a (100) wafer with <110> along x; the direction stands in words in the form with a list to change it, and on the start page.
- 2027-01-01 03:32 PST Written: directions of materials (A0), names as shown (A7), "show all" opens the list and only "take all" adds (A9), "list" beside a selection field and "List" in the bar of the picture open the list of entities, whose rows go into the field (A10). `lu.top` and `tsv.edge` in a refinement are one repair: the schema takes no line there, so the name has one meaning. Runs of every example with the seven materials that have directions, and of all materials with the piezoelectric examples, wait for a slot.

## Direction of each material on the start page, before and after
Words as the form shows them. "not chosen": the solver stopped, and the list of what is missing asked for it or for other values. Materials of the library that are not listed have no value that depends on the direction and is read by a physics of the start page.

| Material | Space | Before | After | Physics |
|---|---|---|---|---|
| pzt-4 | 3d | not chosen | Polarisation along z | elastic, moisture+elastic, heat+elastic, electrostatics, emw |
| pzt-4 | 3d | Polarisation along x | Polarisation along z | electrostatics+elastic |
| pzt-4 | 2d | not chosen | Polarisation along y | elastic, moisture+elastic, heat+elastic, electrostatics |
| pzt-4 | 2d | Polarisation along x | Polarisation along y | electrostatics+elastic |
| linbo3-congruent | 3d | not chosen | C axis along z (z-cut) | elastic, moisture+elastic, heat+elastic, electrostatics, emw |
| linbo3-congruent | 3d | C axis along x, crystal x along y | C axis along z (z-cut) | electrostatics+elastic |
| linbo3-congruent | 2d | not chosen | C axis along y (z-cut) | elastic, moisture+elastic, heat+elastic, electrostatics |
| linbo3-congruent | 2d | C axis along x (x-cut) | C axis along y (z-cut) | electrostatics+elastic |
| linbo3-congruent | 2d | not chosen | C axis along x (x-cut) | em-modes |
| litao3 | 3d | not chosen | not chosen | emw |
| litao3 | 2d | not chosen | C axis along x (x-cut) | em-modes |
| aln | 3d | not chosen | not chosen | emw |
| aln | 2d | not chosen | C axis along y (c-plane) | em-modes |
| sic-4h | 3d | not chosen | not chosen | emw |
| sic-4h | 2d | not chosen | C axis along y (c-plane) | em-modes |
| sapphire | 3d | not chosen | C axis along z (c-plane) | elastic, moisture+elastic, heat+elastic, electrostatics, emw |
| sapphire | 3d | C axis along x, crystal x along y | C axis along z (c-plane) | electrostatics+elastic |
| sapphire | 2d | not chosen | C axis along y (c-plane) | elastic, moisture+elastic, heat+elastic, electrostatics |
| sapphire | 2d | C axis along x (a-plane) | C axis along y (c-plane) | electrostatics+elastic |
| silicon | 3d | average over all directions | (100) wafer, <110> along x | elastic, moisture+elastic, heat+elastic |
| silicon | 3d | crystal x along y, y along z, z along x | (100) wafer, <110> along x | electrostatics+elastic |
| silicon | 2d | average over all directions | (100) wafer, <110> along x | elastic, moisture+elastic, heat+elastic |
| silicon | 2d | crystal x along y, y along z, z along x | (100) wafer, <110> along x | electrostatics+elastic |
- 2027-01-01 04:27 PST Seven step files pass at 1440 and 390 px (0 faults): names, forms, greyed entries, start page, directions, list of entities, the line that leads to a direction not chosen. The runs over the materials are cut to the seven with directions, on the coordinator's word; for the others the piezoelectric examples keep their notes from before, since the entry of their axes is written as before (now along the plate normal). `engine/picture.ts` and `post/scene.ts` are not touched here.

## For part C, from the audit of the second round (after the word of the coordinator)
- `state/delete-uses.ts`, `usesOf`: names such as `dom:space.turn` stay after their extrusion or turned body is deleted; collect also names whose second part is the turned body or a layer.
- A refinement on a single cylinder: done in A5 here.
- Flat bodies that overlap: the line under the picture names two different bodies, one as raw `dom:big`.
- `apps/web/scripts/start-check.ts`, lines 112 to 114: out of date; repair and run to the end.
- 2027-01-01 05:00 PST A and B done. Web tests 730 pass, type check 0 errors, build done. Examples of the start page: 84 solved again in the last run, 0 faults; notes written anew. Not solved again after the last change: the piezoelectric examples with the materials that have no directions (notes kept), and the cube of the third visitor. Open: a typed name that stays red is not in the list of what is missing; C and D wait.
- 2027-01-01 05:11 PST Audit: silicon with its own C said "average over all directions", solved along the axes of the model. `state/crystal-axes.ts` now reads per physics and study where the solver looks (`axesReads`), and writes the choice to a place that the solver accepts. `test/crystal-axes-solver.test.ts` compares the words, and every offered choice, with `stiffnessInUse`, `electrostaticsCrystals` and `crystalsOf` over all models with eight sets of own values, entries at each place, studies together and alone. On the state before: 5168 disagreements; now none. Also wrong before: models with angles at the coupling, which said the axes of the model. Not compared: waves in 3D (`emw`). Known limit of the engine: a piezoelectric pair, the solid alone and the field alone in one model have no common place for the entry; then the words stay "not chosen"
- 2027-01-01 05:19 PST Audit, second part. `settleAxes` runs after every edit of the tree that touches physics, couplings, studies or materials, and after every change of a material value: a pair keeps one entry, an entry without a stiffness tensor goes (or moves beside the solid), a physics that reads the material for the first time takes the direction that is there, or the usual one. A saved model with two entries says so in the list of what is missing. The test goes through orders of nine steps and back with Undo. List of entities: one row is reached with Tab, arrows, Page, Home, End, Enter; "show all" and "take all" count names. For the solver lane, not touched here: `electrostaticsCrystals` in `packages/physics/src/electrostatics/aniso.ts` speaks of a 2D section also for a 3D piezoelectric pair; text that holds for both: `beside a piezoelectric solid, and in a 2D section, crystals take cut (crystal axis along model y) and propagation (along z); two of x, y, z stand at the solid`
- 2027-01-01 05:34 PST Clicks found one more order: a body given later to a physics or a material that is there already. `placesAxes` in `state/material-ops.ts` lists the fields after which the directions are settled, now with both selections; test added in `crystal-axes.test.ts`. Before this last edit: web tests 734 pass, type check 0 errors, list by keyboard 0 faults at 1440 px.
- 2027-01-01 05:56 PST After the last edit: type check 0 errors, 28 tests of the directions, blocks and hand-built models pass, clicks over the orders 0 faults at 1440 and 390 px (coupling last, solved, Undo, coupling away, solved, second solid, fused silica). The list by keyboard was clicked at 1440 px only.

## Plan for C and D (branch `ui-gaps-4`, from 2027-01-01 05:04 PST)
Not touched: `gfx/Graphics.svelte`, `lib/results`, `lib/post`, `workbench/session.svelte.ts`, `gfx/Plot1D.svelte`, `packages/core`, `packages/physics`.
- Audit: names of the bodies of a deleted extrusion or turned body, and of its layers, are taken out with it and counted; the line under overlapping flat bodies names one body; `start-check.ts` follows the form for directions and runs to the end.
- 6. A surface added to a plot that has one is the one that is drawn: the other is switched off in the same operation. A cut point from the menu starts without a place.
- 7. Names of physics, studies, couplings as on the start page, in menus, forms and the tree, with the type on hover; messages say the entry and the field, not a place in a file.
- 8. Words for the choice "on", a typed camera direction, choices or a hint for azimuthal orders, columns of a table plot, leaning walls, copies of an array, angles and path steps.
- 9. A parameter name that exists is refused at its row while it is typed. Names of results before a solve: what is missing for ports goes into the log for the lane of the results.
- 10. Lists and values with a unit read as they are typed.
- A typed name that stays red is in the list of what is missing.
- D. The number of cells is estimated from the sizes before a mesh. Above a limit the picture takes a size of its own and Compute asks first.
- 2027-01-01 05:26 PST C and D written; unit tests of the touched files pass. Type check, clicks and the run over all models follow.

### Left to other lanes (exact lines, not tried)
- Ports before a solve, lane of the results and the solver. `resultNames` in `results/expression-names.ts` lists `sureResults(kind, study, dims, couplings)` from `packages/physics/src/result-words.ts`, and `SURE` has no row for S parameters, since their names depend on the ports of the model. After `const sure = ...` in `resultNames`: for `em-freq`, `emw` and `acoustics` with a `frequency` study and conditions of type `port`, take the indices of the ports that are on and add `S<i><j>` for every pair of i and j to `sure.scalars`; `say(n)` has the words for them. Keep the note "More names after Compute of ...", since names with modes (`S<i><j>_<p><q>`) come with the solve.
- Deformation, Arrow Surface and Streamline before a solve, lane of the results. They are greyed in `plotItemTemplate` of `results/plot-ops.ts`, since `fieldsOf` returns `vector: null, move: null` without a solution. In its last lines: `const u = p?.type === 'elastic' && runs === 'stationary' ? exprOf(phys, 'u') : null;` with `runs` the type of the study that solves `p`, then `vector: u, move: u` in the return. Only the stationary solid is sure to have `u` (row of `SURE`); a frequency study has `u_re` and `u_im`.
- 2027-01-01 06:34 PST C and D checked. Web tests 741 pass; 297 models are written back unchanged and their picture meshes are the same as on `ui-gaps-3`; build and its private check done. `start-check.ts` runs to the end: 115 checks at 1440 and 390 px, all pass. Clicks at both widths: second surface, cut point, names in menus and headings, lists and formulas as typed, existing parameter name, red name in the list and "drop it", columns, dispersion, camera direction, deleted extrusion, overlapping flat bodies, mm to um. The clicks led to three repairs: "Compute anyway" also stands over the picture of the geometry and the mesh, the unit beside a formula is narrow, and a start value that a time study needs is said by its name. Not clicked: "Compute anyway" itself (a run above 3 million elements), the hints on hover.
- 2027-01-01 07:12 PST Two faults of the 0.3.9 audit. (1) `gfx/EntityList.svelte`: the row that holds the keys is kept by its name; while a new mesh takes the rows away the list itself holds the keys (Enter then drops the row), and the row has them again when it is back. By keyboard at 1440 px in 2D and 3D, with a pause and at once: Enter takes, Enter drops, Tab and Shift Tab, arrow down, Enter takes the next one; Enter in the picture ends the choice. (2) `size.hmaxZ` on a single cylinder is not ignored by Compute: heat, solids and 3D waves, with a refinement and without, stop with "size.hmaxZ sets the cell size along z of geometries made of boxes only". A note in `unusedMeshSettings` would never be reached, so `prepare.ts` is unchanged and `cylinder-refine.test.ts` holds the refusal. Hints on hover read in the browser: azimuthal orders, phase, leaning walls, copies of an array; the changelog line said "in the empty field" and now says "on hover", without path steps (that table has its own text).
- 2027-01-01 07:18 PST Web tests 750 pass, type check 0 errors, cylinder-refine and prepare-materials 9 pass. "Compute anyway" clicked at 1440 and 390 px with the limit lowered to 300 elements in the served file only: asks, solves 4021 elements (highest 320 K, as held at the edge), does not ask again for the same model, asks for another size, and lets a sweep of two points through.
- 2027-01-01 07:43 PST Blockers of the audit of parts C and D. Chosen way: the meshers count themselves. `countFromSpec` (new `packages/mesh/src/count.ts`) runs the real preparation of each mesher (names of refinements, layer sizes, size field) and stops where the building would start: a grid of boxes gives the cells between its real planes, a sketch the integral of its size field over the areas that are left after cuts. No second copy of the rules. Flat models are not estimated, their mesher stops at 500000 vertices; it now also stops before the points of a very fine edge fill the memory.

| Model | Estimated | Built |
|---|---|---|
| block; refined body; refined face; growth 0.1 | 8000; 64000; 1750; 2900 | the same |
| block with hmin; cells along z; two blocks with a gap | 8000; 20000; 10000 | the same |
| array of refined blocks | 5000 | 5100 |
| cylinder; refined side; refined top | 9384; 53882; 120120 | 9120; 53076; 116676 |
| extrusion, refined top or body; refined wall | 114315; 74637 | 112482; 78579 |
| thin layer, aspect 10; stack with a strip | 28579; 60099 | 28368; 71214 |
| plate with a wide cut; common part of two plates | 9377; 15242 | 13764; 14610 |
| turned body; refined wall | 41702; 277715 | 41211; 293538 |
| size from a parameter | 73162 | 73413 |

  All 297 models: 0.34 to 2.56 times the built number (the lowest are flat ones with thin lines, which are no longer asked about). None of them is asked, nor any of the 928 points of their sweeps, nor a start-page model; the largest estimate is 111852. A sweep with points that were too large says so over the picture with "Compute anyway"; all points run again, and the permission holds for the same model, also for a point that is solved again alone. `session.svelte.ts` is unchanged. Finer levels of a convergence study are not asked about: they are planned by memory and unknowns. An agent is told of the button, also for points of a sweep.
- Smaller points: a typed word goes along with its entry and away with it; "5 mm" or "2*w" typed over a formula with a unit takes the place of both; names of physics and studies in the top bar, under a study, in couplings and in fields of results; "Parametric sweep" everywhere; the address of an entry stands in the hover of its name. `.set .hdr` has it as `data-at`, which the two click scripts now read.
- 2027-01-01 08:02 PST Checked: web tests 759 pass, mesh tests 65 pass, type check 0 errors, 297 models written back unchanged, their meshes the same as on main (0.3.9). Clicked at 1440 and 390 px with the limit lowered in the served file only: sweep with one point too large, Play with the 3D cavity, a convergence study of three levels, an agent's run of a study and of a sweep, typed word, value over a formula, names. Not done: a built site.
- 2027-01-01 08:22 PST Two points of the second audit pass. (1) The limit of each mesher is an error of its own, `MeshLimit` (new `packages/mesh/src/limit.ts`), thrown by the code that holds the limit: 2 million nodes in `boxgrid.ts`, 500000 points in `mesh2d.ts` and `cdt2d.mjs`, and 2^27 numbers in `boxMesh` of the physics, which is 13421772 elements in one block. The count asks the same code, so a mesh that is above is refused with its number, the limit and "use a larger element size", without "Compute anyway", in the workbench, in Play, for points of a sweep and to an agent. For a sketch the count is an estimate: where the mesher sets more points than it expects, the button can still end, in the same words. (2) `countBoxes` lists the real planes up to a million along an axis (before: whenever length over the finest cell was above 200000), and above that takes the integral of the size field. The cube of 10 mm with cells of 0.13 mm and a face at 0.01 um: counted as built, 966427 cells, 5.8 million tetrahedra for the solve.
- 2027-01-01 08:29 PST Checked: web tests 780 pass, mesh tests 65 pass, physics tests that use `boxMesh` or `hexToTet10` 296 pass, type check 0 errors, picture meshes of 297 models the same as on main. Clicked at 1440 and 390 px: one study at 0.13 mm, sweeps with and without a point that can be allowed, an agent's study and sweep, Play with the limit lowered in the served file only. Not done: a built site, a block built just below 13421772 elements, a grid of boxes near 2 million nodes split into tetrahedra, a solve at these sizes.
