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
