# DevLog-094: slices, isosurfaces and moving surfaces of 3D fields drawn with the basis of the element

Started 2026-12-27 23:05. Branch `smooth-3d`.

## 1. The fault
The owner saw straight facets, creases and star shapes on a slice of a 3D wave model (tet10, about 4 cells per wavelength).
- Slices and isosurfaces (`apps/web/src/lib/post/solid3d.ts`, marching tetrahedra) used the values at the corners of a cell only. The six values at the middles of the edges were dropped, so a quadratic field was drawn as a linear one.
- Exterior surfaces that stand still already evaluate the quadratic basis of the face in every pixel. Surfaces that move or are repeated with a phase (gfx/repeat3d.ts) interpolate linearly on 4 triangles per face.
- A field with values per cell (stress at a material interface) lost its jump on slices: the averaged value at the node was used. An expression that jumps took the value of the first cell of each node.
- Slices of a vector length interpolated the length at the nodes; the probe takes the length of the interpolated vector.

## 2. Plan
- [x] One kernel in solid3d.ts gives the points of a cut: cell, weights of its nodes, triangles. Values, displacement and complex parts are then read at the same points with the shape functions.
  - Where the level function is linear in the cell (a plane through a straight cell), the cell is cut once, exactly, and the polygon is divided by the lattice pattern of `@amp/post` refine.mjs.
  - Otherwise (isosurface, curved cell) the reference cell is divided into r^3 tetrahedra per tetrahedron, the function is evaluated at their corners and the crossing on each edge is solved for, so the position follows the quadratic field and neighbouring cells meet without gaps.
- [x] Values per cell: the per-domain recovery of field2d.ts (`withPerDomain`) for 3D cells too; exterior surfaces read the same values.
- [x] Expressions on slices are evaluated at the drawn points in the cell of each point.
- [x] Moving and repeated surfaces: each face divided by the same pattern.
- [x] Cut planes of datasets (packages/post/src/plane.ts): the same pattern instead of one division in four.
- [x] Resolution: the existing "Smoothing r" of the Colours box (default 3), "Raw values" = undivided. At most 3e5 triangles per cut, as in 2D; the level goes down by itself.
- [x] No averaging over cells, nodal values unchanged. Creases between cells stay; their size is measured below.
- [x] Tests, times before and after, pictures.
- [x] Second task: "One period" for mode plots whose expression is a vector length written out.

## 3. Progress

2026-12-27 23:33. Slices, isosurfaces, moving surfaces and dataset cut planes done as planned.

Time to build a cut (post worker, one run each, Apple GPU, r = 3). Animations need no new cut per frame.

| model | cells | cut | before, ms | after, ms | triangles after |
|---|---|---|---|---|---|
| die-warpage-3d | 960 | slice | 0.8 | 6.6 | N/A |
| wave-ring (sector, 24 copies) | 5679 | slice | N/A | 9.9 | 2196 |
| half-wave-dipole | 6800 | slice | 0.5 to 1.6 | 6 to 6.7 (44 through curved cells, 19544 triangles) | 2448 |
| half-wave-dipole | 6800 | isosurfaces | 3.9 | 51 | 42185 |
| copper-via-array-surface-stress | 8229 | slice | 1.4 to 2.0 | 5 to 10 | 1899 to 7596 |
| microstrip-pair-to-wr10 | 25962 | slice | 0.9 | 8.7 | N/A |
| interposer-thermal-3d | 29676 | slice | 1.2 to 4.6 | 23 to 39 | up to 47664 |
| interposer-thermal-3d | 29676 | isosurfaces, 5 levels | 5.6 | 158 | 214471 |
| germanium-heater-length (largest listed) | 134424 | slice | 7 to 13 | 30 to 39 | 42336 |
| germanium-heater-length | 134424 | isosurfaces | 25 | 154 | 98622 |

Time per frame, median / 95 %: 16.7 / 17.6 ms before and after (die-warpage-3d under load, wave-ring over one period).

Creases that remain. The solution is continuous between cells, its slope is not. Jump of the slope across the faces between cells of one body, divided by the slope there, at the middle of the face (faces with a slope above 10 % of the 90 % value):

| model | value | median | 90 % of the faces below |
|---|---|---|---|
| half-wave-dipole | real part of E_z | 0.14 | 0.74 |
| microstrip-pair-to-wr10 | real part of E_z | 0.27 | 1.19 |
| interposer-thermal-3d | temperature | 0.000 | 0.011 |
| die-warpage-3d | u_z | 0.000 | 0.002 |

So the wave models still show creases: that is their mesh, and a finer mesh reduces them. Nothing is averaged to hide them.

Values that jump: in tsv-stress-3d the largest von Mises stress in the picture is 311 MPa instead of 273 MPa. The old picture averaged copper and silicon at the nodes of their common face; now each side has its own value, as the probe reads it.

Not done:
- Bodies of mirrored, revolved and chained datasets that move stay linear on 4 triangles per face: their triangles come in another order.
- Prism cells are not divided when they are curved or the level function is not linear in them.
- A plane exactly on the lower end of a body shows nothing, as before.
- Isosurfaces are shaded flat, per triangle.
- Expressions on the outer surface are evaluated at the nodes and follow the quadratic basis between them; on slices they are evaluated at every drawn point.

2026-12-27 23:40. Second task done. `waveOfLength` (gfx/dataset-picture.ts, with the recogniser that was there) finds the vector behind the expression; the view then treats it like normU. Expression values come in the unit of the plot item and the stored vector in SI, so the view has one more factor (`waveA`).

Plots that now offer "One period" first, then "Solved modes" (read from the animation bar of every plot in sims/ with a written-out length):
- displacement: aluminium-plate-in-plane-modes, ln-block-two-strips, plate-cell-two-phases, plate-cell-four-phases, pzt4-cube, pzt5a-disc-resonances, pzt5a-rod-resonances, silicon-cantilever-vibration, steel-bar-rectangular (4 plots), steel-bar-round, steel-shell-resonator (mode plot);
- electric field: cylinder-cavity, cylinder-cavity-qd, cylinder-cavity-axisym, dielectric-disk-cavity (2 plots).
Unchanged, because static: hot-arm-actuator, steel-shell-resonator (static plot).

Seen in the browser at 0, 60 and 90 degrees: aluminium-plate-in-plane-modes, pzt5a-rod-resonances, cylinder-cavity-axisym. Largest value 1, 0.5 and 0 on a scale that stays 0 to 1.
