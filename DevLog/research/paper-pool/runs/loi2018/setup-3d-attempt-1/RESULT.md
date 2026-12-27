# Laser coupon on bare silicon, end effect of the 0.5 mm length

R. Loi et al., Thermal Analysis of InP Lasers Transfer Printed to Silicon Photonics Substrates, J. Lightwave Technol. 36(24), 5935-5941 (2018), doi 10.1109/JLT.2018.2881179

**0 of 0 graded targets are within the limit.** Frozen 2026-12-26T14:40:07-08:00; key opened 2026-12-26T14:45:47-08:00.

Nothing is graded here. Heat flow along the 0.5 mm laser lowers the bare-silicon value from 38.6 to 35.9 K/W (-7 %). With closed ends the 3D mesh gives 38.55 K/W, the cross-section model 38.59 K/W: the coarser 3D mesh is good to 0.1 %.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Silicon, no attach layer, middle of the laser in 3D | K/W |  |  | 35.851 |  |  | reported |  |  |
| The same, silicon cut off at the laser ends (no heat flow along the laser) | K/W |  |  | 38.553 |  |  | reported |  |  |


## Known answers
None: The case with closed ends is the cross-section problem, whose own known answer is in setup.yaml; both are solved here on the same 3D mesh.

## Mesh
| Target | Unit | Values at element size 2, 1.4, 1 | Last change, % | Order | Extrapolated |
|---|---|---|---|---|---|
| bare_3d | K/W | 35.80713, 35.81765, 35.8513 | +0.0939 | 3.8 | 35.86449 |
| bare_3d_ends_closed | K/W | 38.45896, 38.50947, 38.55271 | +0.1123 | 0.28 | 38.99008 |

## What the result depends on
Not run.

## Assumed
- Silicon 2 mm long and 2 mm wide, laser in the middle, coupon as long as the laser, insulated end faces
- Other inputs as in setup.yaml

## To note
- Step 'vary' was not run.
- Only the bare-silicon row was solved. The silicon length (2 mm) and a coupon exactly as long as the laser are assumptions.

## Gaps
- No paper-specific code.
- None.
- Engine note: mesh: layer stack 'half' (4 layers), tet10 from prisms split by the minimum-index rule (P2 lift of the 2D tri6 mesh)
- Engine note: mesh warning: flat tetrahedra in layer 'inner': min dihedral angle 0.05 deg (below 5 deg) in a cell 139 nm wide and 75 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'end': min dihedral angle 0.16 deg (below 5 deg) in a cell 139 nm wide and 25 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'near': min dihedral angle 0.97 deg (below 5 deg) in a cell 1.64 um wide and 33.3 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'far': min dihedral angle 0.15 deg (below 5 deg) in a cell 1.64 um wide and 217 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.92e+5 flop/DOF < 3e+5): direct (Cholesky), 37835 DOF
- Engine note: mesh: layer stack 'half' (2 layers), tet10 from prisms split by the minimum-index rule (P2 lift of the 2D tri6 mesh)
- Engine note: linear solver (study setting 'auto'; auto: direct factor 8.77e+4 flop/DOF < 3e+5): direct (Cholesky), 23387 DOF
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh warning: flat tetrahedra in layer 'inner': min dihedral angle 0.06 deg (below 5 deg) in a cell 164 nm wide and 75 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'end': min dihedral angle 0.19 deg (below 5 deg) in a cell 164 nm wide and 25 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'near': min dihedral angle 0.96 deg (below 5 deg) in a cell 1.68 um wide and 33.3 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'far': min dihedral angle 0.15 deg (below 5 deg) in a cell 1.68 um wide and 217 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.27e+5 flop/DOF < 3e+5): direct (Cholesky), 17378 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 5.55e+4 flop/DOF < 3e+5): direct (Cholesky), 11414 DOF
- Engine note: mesh: hFactor 1.4 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh warning: flat tetrahedra in layer 'inner': min dihedral angle 0.06 deg (below 5 deg) in a cell 154 nm wide and 75 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'end': min dihedral angle 0.18 deg (below 5 deg) in a cell 154 nm wide and 25 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'near': min dihedral angle 1.22 deg (below 5 deg) in a cell 2.14 um wide and 33.3 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'far': min dihedral angle 0.19 deg (below 5 deg) in a cell 2.14 um wide and 217 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: linear solver (study setting 'auto'; auto: direct factor 1.21e+5 flop/DOF < 3e+5): direct (Cholesky), 24153 DOF
- Engine note: linear solver (study setting 'auto'; auto: direct factor 5.34e+4 flop/DOF < 3e+5): direct (Cholesky), 15249 DOF

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 2 | 4.1 | 467 | 2026-12-26T14:40:11-08:00 |
| converge | 6 | 8.9 | 467 | 2026-12-26T14:40:17-08:00 |

Engine @amp/physics 0.0.1, commit adfc765, source 817f1b882542, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/loi2018/setup-3d.yaml run` with the inputs in `setup-3d-attempt-1/inputs`.
