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
