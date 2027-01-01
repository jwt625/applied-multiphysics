# Audit: interface round 3, parts C and D

Independent audit of `ui-gaps-4` at 4eaffe47 against release 0.3.9. The auditor built none of it. Repairs that were in the worktree but not committed at the time were not looked at.

**Verdict: not ready.** Two blockers, both in the mesh estimate. Everything else can be released, with the smaller points below fixed now or listed for the next round.

## Blockers

### 1. The estimate misses meshes that fill the memory
`apps/web/src/lib/engine/mesh-estimate.ts`, `meshEstimate`.

| Model | Estimate | Real mesh |
|---|---|---|
| Start-page block 40 x 20 x 10 mm, body refined to 0.25 mm | 512 | 512000 |
| Same block, 0.1 mm | 512 | 8 million (calculated) |
| Same block, 50 um | 512 | 64 million (calculated) |
| Extrusion, top face refined to 0.1 mm | 13140 | 450873 |
| Cylinder, top face refined to 0.2 mm | 9975 | 145845 |
| `mesh.size.maxLayerAspect` set | 3120 | 601692 |

- Geometries of boxes only return before the refinements are read, and the box mesher has no limit of its own.
- Faces named `.top` and `.bottom` are counted as a line, not as an area.
- `maxLayerAspect` is not read. No library model uses it.
- Fix, not tried: per axis the cells of the refined part, then the product; top and bottom as an area; the smaller of cell size and aspect times thickness in each layer.

### 2. The estimate refuses a library model
`ladder-line-resistance`, its own study "Width of the lines":

| Width | Estimate | Real mesh |
|---|---|---|
| 0.3 um | 10.5 million | 75472 |
| 0.5 um | 3.8 million | 45894 |

- Confirmed in the browser: 2 of the 6 points end as "unavailable", 4 are solved. No "Compute anyway" is offered, because a sweep with some solved points ends as solved (`session.svelte.ts`, end of `computeSweep`).
- Likely cause: the area of shapes that are only cut out or intersected is counted.
- Fix, not tried: no estimate for 2D without layers, since the 2D mesher stops by itself at 1 million points; or the area of the result. Offer "Compute anyway" for a sweep with refused points.

## Smaller points

1. **A typed word moves to another entry.** `Picking.typed` (`workbench/picking.svelte.ts`) is kept by place in the list. Type an unknown name in `sym_y`, then delete `sym_x` above it, or delete `sym_y` itself: the list then says "face_bottom of solid: nonsense is no name of a part", about an entry that is right. Undo brings it back to the right entry. Compute is not blocked, but the list opens. Fix: keep the word by the entry, and drop it with its entry.
2. **A value with its own unit typed over a formula.** In a field that holds a formula and a unit, "5 um" is stored as the formula "5 um" with the unit um, which is an area. The check reports it ("expected a quantity in m, got m^2"). `ui/FieldEditor.svelte`, the branch for `expr` and `unit`. Release 0.3.9 stored 5 um by its code. Fix: a number with its own unit goes through `quantityFromText`.
3. **Type names of the file still visible**: "heat + elastic" in the top bar (`Workbench.svelte`, about line 807), "heat" and "elastic" beside the physics under a study, "ht, heat" and "solid, elastic" in the fields From and To of a coupling (`ui/names.ts`), "std1 (stationary)" in the field Data, and the address of the entry, such as "/studies/0", in the head of the form.
4. **Two words for one thing**: the tree says "Parameter sweep", the form and the menu "Parametric sweep".
5. The permission of "Compute anyway" is kept for a single study, but not for a sweep: by the code, the next Compute of the same sweep asks again.

## Checked and right

- 297 library models at their own sizes: none asked. 114 start-page models (every space, physics, single coupling and study): none asked. 566 values of shipped sweeps: only the two above asked. 320 ends of parameter ranges: only the same model asked.
- "Compute anyway" with the keyboard builds the mesh; the same model is not asked again; after an edit it is asked again; after Undo it is not.
- 297 models: the text comes back byte for byte after an edit and Undo; run keys and meshes equal those of 0.3.9.
- 88 delete operations on extrusions and turned bodies (plain, and "take it out of the selections"): no name of a layer or part left, Undo exact. 55 deletions of materials, 15 in models with directions: no fault. This covers the merged places in `edit-ops` and `delete-uses`.
- Typing back what is shown in 12028 fields of all models gives the same value. Only 6 whole lists of assumptions differ; they have a form of their own and are not typed there.
- The red name goes with "drop it".
- List for a finer mesh: Enter takes and drops, the focus stays on the row, End and Home work. In a condition that takes faces, a body row is refused with the reason.
- A second surface in a 3D plot switches the volume off; one Undo restores the text exactly.
- A new cut point has no made-up place, the list says "no points yet", and Compute still solves.
- Physics menu, tree and form heads use the same plain names.
- Type check clean, 750 of 750 web tests, plain build and build with hooks pass.

## Correction to the audit of 0.3.9

That report said that a cell size along z on a single cylinder is ignored without a note. Compute refuses it with a message.

## Not checked

- "Compute anyway" in Play: no Play model reaches the limit, and no run was made. The answer that an agent gets was read in the code only.
- A convergence study whose finer levels go above the limit.
- The direction of the camera typed in the form, a parameter name refused while it is typed, and the line about flat bodies that lie in each other were not run in the browser.
- On a phone only the first view and the start page were opened, no forms.
- Opening another model from the library: read in the code only. It loads a new workbench, so a typed word should not go along.
- Memory and time of a mesh built with "Compute anyway": the runs were stopped after the start.

# Second pass: the repairs at 39d18f19

Merge of 0.3.10 and 0.3.11 on top of the repairs (621a6a51), 2027-01-01. Type check, web tests and mesh tests were run by the coordinator and not repeated here.

**Verdict: ready.** Both blockers and the smaller points 1 to 5 of the first pass are repaired. Three small faults are left; none gives a wrong result or fills the memory.

## Left

1. **"Compute anyway" can end in an error that says nothing.** The start-page block with a cell size of 0.13 mm is asked ("about 22 million elements"). The button then ends with "Invalid array length" (`packages/physics/src/common/mesh.ts`, `boxMesh`), after about 3.5 s and at most 2.5 GB in Node. In the browser the error is the same, also for one point of a sweep. Other 3D models meet the limits of their meshers: boxes at 2 million nodes ("raise max_nodes"), extrusions at 500000 points of the sketch ("raise maxVertices"), neither of which a visitor can set. Fix: where the count is above such a limit, say so and offer no button.
2. **A very fine face of boxes is left out of the count** when the length of the axis over the cell size at the face is above 200000 (`countBoxes` in `packages/mesh/src/count.ts`): the short cut counts nothing for a source without thickness. 10 mm cube, cells 0.13 mm, growth 0.1, one face at 0.01 um: counted 2.7 million, real 5.8 million, not asked. Coarser cube (1 mm): 1000 against 11700 to 20900. The limit of 2 million nodes still stops larger ones. Fix: add about ln(h / h of the face) / growth planes for each such source.
3. **The count can take long with many refined circles**: 225 separate circles in an extrusion 13 s, 900 circles 68 s, both above the limit, so this is the wait before the question. Where the mesh is built the count is short beside it: 16 x 16 vias in a plate 2.6 to 4.8 s against 59 to 100 s. In the library the longest is 1.4 s, beside 1.2 s for the mesh itself (`clustered-hole-resonator`).

## Checked

- 24 shapes of my own (boxes, L shape, far apart boxes, plates with holes, rings, patches, combs, rods, turned bodies; refinements, growth, smallest size, layer aspect): 22 could be built. Box grids counted exactly, the others 0.94 to 1.43 times the real number, and a thin ring 13.8 times (11958 against 864, far below the limit). A very thin ring with few layers was counted low, 2390 against 30720.
- Box of 10 mm with cells of 1 um down to 1e-6 um: counted in at most 14 ms and 38 MB. 500 copies of a box with 150000 planes: 63 ms. More than 2000 copies are refused by the geometry.
- 297 models: same meshes, run keys and texts as release 0.3.11, byte for byte. All 24 own shapes have the same mesh, or the same error, as the release.
- A model that builds in the release is never stopped for good: it is asked, and the button builds it. A block with 0.24 mm (3.5 million tetrahedra) and with 0.2 mm (6 million) is asked and its mesh is built; the solve was not run.
- Sweep with a refused point, beside the kept results of another study: two points solved, "1 of 3 points not computed" with the button. The other study is solved again and the sweep stays; the button is not shown for the other study. The button by keyboard runs all points with the permission, Compute again keeps it, an edit ends it.
- Typed words: go along when the entry above is deleted, after Undo, after a new name and after a move; gone with their own entry.
- Typed over a formula with a unit: "5 um", "5um", "0.4 um + 0.1 um", "2*a" and "a" take the place of value and unit; "3*0.1", "2*H/R" and plain numbers keep the unit; "5 K" is reported.
- Enter in the list for a finer mesh: passed in the first pass, and its code is unchanged since.
- No type name of the file was found in the visible text of the workbench for a model with two physics. Forms show "ht, Heat transfer" and "std1 (Steady state)".
- The join with 0.3.10 and 0.3.11: `GfxFoot`, `SweepPlot`, `CHANGELOG`, `Workbench`, `session` and `open-list` read; both sides are kept.

## Convergence levels

Not asking is right. Each finer level is planned from the solved one and left out above 1 million unknowns or 2 GB (`post/mesh-study.ts`), and the first level is asked like any Compute. By these limits a level cannot fill the page; this is from the code, no run was made.

## Correction to the first pass

"The box mesher has no limit of its own" was wrong for boxes with refinements: that mesher stops at 2 million nodes, in the release too. The two calculated rows (8 and 64 million) would have ended in its error and not filled the memory. The estimate of 512 for 512000 cells was wrong all the same.

## Not checked

- "Compute anyway" in Play and the answer to an agent: code only.
- A full solve after "Compute anyway": meshes only.
- Forms on a phone.
- The sweep of `ladder-line-resistance` and the builder's 928 sweep points and start-page models were not run again. By the code a flat model is never asked, which settles the sweep.
