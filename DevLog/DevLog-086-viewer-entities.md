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
| 2 | Topology, visibility, picking: kernels and tests | |
| 3 | View in the spec: schema, checks, contract | |
| 4 | 3D drawing: outline, faint, highlight, parallel projection, grid | |
| 5 | Interaction: levels, hover, click, box, list of entities, phone | |
| 6 | Mesh view: colour, element condition, counts | |
| 7 | 2D | |
| 8 | Slices, isosurfaces, arrows of 3D plot groups; undeformed outline | |
| 9 | Radiation pattern | |
| 10 | Saved views on library models, previews, screenshots, timing | |
