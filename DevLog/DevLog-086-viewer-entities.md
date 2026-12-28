# DevLog-086: entities in the viewer

Started 2026-12-27. Goal: the pictures a simulation is shared with can be made in the workbench and are kept with the model: chosen faces highlighted with the rest as outline, a mesh cut open, slices with outlines, a radiation pattern. Gap list and progress: `DevLog/lanes/2026-12-27-viewer-entities.md`.

## Design
- **Topology** (post worker, once per mesh): every element face with its one or two cells and its boundary; geometric edges = chains of element edges where the set of adjacent boundaries is the same; points = ends of edges. Bodies, faces and named points keep the ids of the model. An edge or a point without a name of its own is written as the faces that meet there (`bnd:a ^ bnd:b`), so a saved view survives a new mesh.
- **View** (additive, contract C12): `views.geometry`, `views.mesh`, and `view` on a 2D or 3D plot group. Camera as direction, zoom and place relative to the model box, so it survives a parameter change. Display only: no result becomes stale, no result is computed again.
- **Drawing**: the shown surface = faces seen by exactly one kept cell, minus hidden faces, plus faces shown for themselves. Same arrays as the exterior surface today, so colour, deformation and probes work unchanged. The rest is one merged buffer (faint) or its edges (outline).
- **Whole elements**: a condition at the element centroid keeps or drops elements; nothing is cut through.

## Tasks
| # | Task | State |
|---|---|---|
| 1 | Gap list | done 2026-12-27 |
| 2 | Topology, visibility, picking: kernels and tests | done 2026-12-27 |
| 3 | View in the spec: schema, checks, contract | done 2026-12-27 |
| 4 | 3D drawing: outline, faint, highlight, parallel projection, grid | done 2026-12-27 |
| 5 | Interaction: levels, hover, click, box, list of entities, phone | done 2026-12-27 |
| 6 | Mesh view: colour, element condition, counts | done 2026-12-27 |
| 7 | 2D | done 2026-12-27 |
| 8 | Slices, isosurfaces, arrows of 3D plot groups; undeformed outline | done 2026-12-27 |
| 9 | Radiation pattern | done 2026-12-27 |
| 10 | Saved views on library models, previews, screenshots, timing | done 2026-12-27 |

## Limits
- A radiation pattern is drawn from a table over two swept angles; no solver gives a 3D far field yet.
- Copies of a cell in 2D: hiding works, clicking and selecting do not. The turned body of an axisymmetric model has no selection.
- While a field moves, arrows and isosurfaces are left out with a note, and the cursor does not pick.
- Isosurfaces of copies that differ by a phase: up to 27 copies. Slices and isosurfaces of copies with a phase show the colour quantity only.
- Streamlines, lines on edges and max / min markers of 3D plot groups are still not drawn; the picture says so.
- Views are display options. Cut planes, arrays, revolved and mirrored bodies as datasets for further plots are separate work.

## Where Graphics.svelte changed
- New: `viewBox`, `layers2`, `bnd2`, `goCamera`, `saveCamera`, `copies3`, `waveSlice`, `isoCopies`, `cutOn`, `normalOf`, `levelsOf`, `moveOf`, the effect that fills `gCuts`, `gArrows`, `gInfo`.
- Changed: `view2d` (mesh colours), `frameBox`, `regionColors`, `repeat3`, `layers3`, `isoNo`, `plain3`, the effect of the quick slice and isosurface.
- The selection, the visible parts and the edits of a view are in `view-state.svelte.ts` and `view-ops.ts`.

- 2026-12-27 14:36 PST: approved by the owner. Section, Parallel, Grid and Save camera of 3D views moved into one menu (`MoreMenu.svelte`), checked at 1440 and 390 px.
- 2026-12-27 14:36 PST: found by the owner: animated vibration modes in 3D coloured by magnitude bent to one side only. The shader used one amplitude, |cos phi|, for the colour and for the displacement (since 2026-11-06). The displacement now has its own amplitude with its sign; test in `driven-motion.test.ts`; seen at 0, 92, 180 and 276 deg on the lithium niobate block and the silicon cantilever.

## Corrections after the showcase pictures (2026-12-27 15:31 PST)
| Fault | Cause | Now |
|---|---|---|
| Mesh view and plots bent without being asked | 3D views bent whenever a displacement existed | `drawnDeformed` (motion.ts): a plot only with a deformation item (its fixed scale is used too), a field without a plot only when it is the displacement. Deform by hand holds for the plot it was chosen on. Vibration and warpage plots of seven library models got the item |
| "norm." beside 4.26e7 | nodes without a value (NaN) made the largest value NaN | they do not count |
| 1.09e-17 at the end of the colour bar | round-off printed | reads 0 where it is noise of the field itself: below 1e-12 of the largest value in a field of both signs or a mode scaled to 1. The small end of a field of one sign stays (corrected after the audit: carriers of 1e8 to 1e24 per m^3 read 0) |
| Tick labels cut at the left, axis through a bent shape | fixed margin, undeformed box | short labels, margin from the labels, room at the left when fitting, box of the drawn shape |
| Straight outlines on curved shapes | corner nodes only | two pieces through the middle node, also for mesh lines |
| Bands panel on the plot | overlay | the picture gets its own space (`beside.ts`: from the measured height of the toolbar and the size of the pane; next to the panel where the picture keeps 280 px, else below it); also S-parameters and far field |
| Revolve not offered | per-cell values, jumps between materials, part of the model solved | drawn with the values of each cell and only the solved cells |
| Sign of modes differs between solves | sign from the start vector | `shiftInvertEigen`: the first entry within 1 % of the largest is positive. The sign is the same for every solve on one mesh; on another mesh modes of a symmetric shape can come out with the other sign (audit: most modes of the aluminium plate over four meshes). Quick paper regression: 11 of 11 the same. Not for Hermitian (Bloch) and non-symmetric (fluid-solid) searches |

Tests: `apps/web/test/viewer-fixes.test.ts`, one more in `packages/physics/test/eigen.test.ts`. The panel layout is a function with a test over sizes and toolbar heights.
- 2026-12-27 15:37 PST: physics tests 490, web tests 333, all pass. Previews remade where the picture changed (17 models: sign, shape, or model file).
- 2026-12-27 17:12 PST: repairs after the audit. The driven plot of the lithium niobate block is bent again. A test now goes through every library model: a 3D plot of a solid has a deformation item or a stated reason to be flat (four: potential of the open modes of the PZT-4 cube, whose movement has no plot of its own, temperature of the hot-arm actuator, stress of the copper via and of the via array). Bands panel seen at 390, 760, 1024 and 1440 px, also with the animation bar open. Models that open with a curve (position sensor, two single-layer coils) show Revolve after "Field": no fault. Web tests 334, daily tests 1307, all pass; preview of the block remade.
- 2026-12-27 17:19 PST: the driven plot of the block was bent too much. Cause: the automatic scale took 10 % of the box around the whole mesh, here with 1.5 um of air around a block of 1 um (3.5 times too much, since before 0.2.6; the still picture already used the phase of the largest motion, not the real part). `motionScale` (motion.ts) takes the box of the cells where the displacement is solved and the largest movement over the whole period. In 2D the old box mixed x and y (two numbers per node read as three): scales of the eleven 2D library models with a deformation are now 0.41 to 0.77 of the old ones; other 3D plots are unchanged. The still picture and the start of Animate show the same phase.
- 2026-12-27 17:26 PST: previews of the four models whose picture changed remade (block, bonded beams, wheel, ring modulator disk). Complete web, post and spec tests run on the commit.
