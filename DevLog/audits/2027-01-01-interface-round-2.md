# Audit: second round of the interface (pull request 205)

Independent auditor, built none of it. Base: release 0.3.6 (2c85e36e). Audited: 32fde7c2, and the fix commit 30bec207. Finished 2027-01-01 04:38. Own clean trees and builds; nothing in the worktree changed except this file.

**Verdict: ready.** No open blocker.

## Faults found, both fixed in 30bec207 and checked again

| Fault | File | Check after the fix |
|---|---|---|
| No picture when a cylinder stands before two boxes that lie in each other (7 of 890 random models) | `apps/web/src/lib/engine/picture.ts`, `pictureMesh` | 890 of 890 drawn, every pair named, the mesher for Compute refuses each overlap |
| Bodies with faces in one plane (sketches of one layer): the second click added the body behind instead of changing to it, because the order of the two faces was rounding | `apps/web/src/lib/post/scene.ts`, `pick` | 300 places with 12 shifted rays each: order changed at 249 before, at 0 now. Browser at 1440 and 390 px: front, behind, none |

## What ran

| Point | Result |
|---|---|
| Mesh bytes, old against new | 297 models, orders 1 and 2, 594 meshes: all the same. Not repeated after the fix: `pictureMesh` is called in `runner.worker.ts` only for runs that make a mesh and no solve; a solve takes the mesh of `prepareRun` |
| Pictures, old against new | 297 models: the same bytes (on 32fde7c2) |
| Refined faces, made-up bodies | extruded, holed, stacked, leaning, bent, turned, mixed; single faces, several at once, faces shared by two bodies: 320 refinements, mesh conforming, volume and names kept |
| Refined faces, models of the library | 93 models, 349 refinements, all refused before; 309 finer, 0 faults. The other 40 are walls that seem to be finer than the size asked for (not checked one by one) |
| Full Compute with a clicked face, browser, 1440 and 390 px | ring with a known solution over 100 K, largest error: extruded 0.118 K before, 0.0038 K after; turned 0.063 K before, 0.024 K after |
| Delete | 297 models, 5982 entries: 4135 deleted, each Undo gives the text back byte for byte; 1847 refused with a reason. Emptied selections are reported as unfinished, except 12 of conditions that are switched off |
| Delete in the browser, 1440 and 390 px | 3 models and a small one: nothing left, one Undo, Compute refuses the emptied lists |
| Overlap in the browser | flat, boxes, layer at 1440 px, layer at 390 px: both drawn, no solution from it, the same after reopening |
| Empty model | exact for 14 of 29 choices. Built by hand and solved for 12: 2D acoustics, currents, solid, electrostatics, modes, driven waves, equation; axisymmetric electrostatics; 3D acoustics, solid, heat; and 2D heat at 390 px by touch, 300 to 400 K |
| Keyboard | Enter, Tab, Escape, arrows, End, 24 letters while picking; M, G, H, A, O after it: 0 faults |
| Repo scripts | picking faults and drawing pass. Start page: 2 lines fail, the same 2 on release 0.3.6 (see below) |
| Gates on 32fde7c2 | `pnpm check`; tests web 714, mesh 64, geom 90, spec 77; content scan of 43 files |
| Gates on 30bec207 | 8 overlap tests; build, private check 1952 files, nothing found; smoke 4 of 4 models; base check 30 of 30 |

## Small points, not needed for the release

1. `state/delete-uses.ts`, `usesOf`: deleting an extrusion or a turned body leaves names of its bodies, such as `dom:space.turn`, in materials and physics (60 of 89 in the library), and the menu does not count them. Collect also names whose second part is the id of the turned body or of a layer.
2. `packages/mesh/src/spec.ts`: a refinement on a single cylinder body does nothing and says nothing. Same as before.
3. Flat overlap: the line under the picture says the body on top and, beside it, the raw name of another one ("small ... dom:big").
4. `apps/web/scripts/start-check.ts`, lines 112 to 114, types the crystal axes into one text field; the form now has a "+" for a row. The script is out of date, the page works.

## Not checked

- 15 empty models were not opened. 2D circuit and 3D moisture were opened but not solved: the script that fills the forms cannot type the node pairs and the moisture values. The circuit form itself has a box for each node and a list to add a value.
- Landing links, the smoke run of the Play pages, the check of open items, and the full test suites on the fix commit.
- Delete, refined faces and keyboard were checked in the browser on 32fde7c2 only. The fix changes which face a click takes where two lie in one plane; clicking was checked again on the fixed build with overlaps and the two repo scripts.
- Not every picture was looked at: about a third of them, at full size. No internal codes seen except point 3.
