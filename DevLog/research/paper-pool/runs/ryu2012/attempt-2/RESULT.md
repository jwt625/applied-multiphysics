# Copper via array in silicon, stress just below the surface

S.-K. Ryu, Q. Zhao, M. Hecker, H.-Y. Son, K.-Y. Byun, J. Im, P. S. Ho, R. Huang, Micro-Raman spectroscopy and analysis of near-surface stresses in silicon around through-silicon vias for three-dimensional interconnects, J. Appl. Phys. 111, 063513 (2012), doi 10.1063/1.3696980

**2 of 2 graded targets are within the limit.** The simple formula is within it for 2 of 2. Frozen 2026-12-26T15:16:58-08:00; key opened 2026-12-26T15:19:55-08:00.

The stress sum 0.2 um below the surface between two vias comes out at 70.1 MPa against 70 and 63 MPa measured. A formula for very deep vias at a free surface gives 72.0 MPa, so the limit of 15 MPa does not separate the 3D solution from it. The agreement within 0.2 % in the first span is partly luck: the measured points scatter from 60 to 85 MPa.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Mean of sigma_r + sigma_theta over the middle 30 um between two vias, 0.2 um deep, first span | MPa | 70 | measured | 70.135 | +0.19 | 15 MPa | pass | 72.043 | +2.92 |
| Same, second span | MPa | 63 | measured | 70.135 | +11.33 | 15 MPa | pass | 72.043 | +14.35 |
| Same mean at the surface | MPa |  |  | 72.234 |  |  | reported |  |  |
| Same mean 1 um deep | MPa |  |  | 61.951 |  |  | reported |  |  |
| Stress sum 0.5 um from the edge of the copper, 0.2 um deep | MPa |  |  | -120.02 |  |  | reported |  |  |
| Stress sum 1 um from the edge of the copper, 0.2 um deep | MPa |  |  | -7.0452 |  |  | reported |  |  |
| Stress sum 2 um from the edge of the copper, 0.2 um deep | MPa |  |  | 44.635 |  |  | reported |  |  |
| Stress sum 3 um from the edge of the copper, 0.2 um deep | MPa |  |  | 57.705 |  |  | reported |  |  |
| Stress sum 5 um from the edge of the copper, 0.2 um deep | MPa |  |  | 64.374 |  |  | reported |  |  |
| Stress sum 7.5 um from the edge of the copper, 0.2 um deep | MPa |  |  | 68.471 |  |  | reported |  |  |
| Stress sum 10 um from the edge of the copper, 0.2 um deep | MPa |  |  | 70.195 |  |  | reported |  |  |
| Stress sum 15 um from the edge of the copper, 0.2 um deep | MPa |  |  | 71.187 |  |  | reported |  |  |
| Stress sum 20 um from the edge of the copper, 0.2 um deep | MPa |  |  | 71.582 |  |  | reported |  |  |
| Same mean, single cell with free outer faces and the full expansion values | MPa |  |  | -22.304 |  |  | reported |  |  |

Simple formula: Surface of an endless array of very deep vias, same stiffness everywhere, no liner: sum = -2 E (difference in expansion) (temperature change) (area share) (1 + nu)/(1 - nu), the same everywhere between the vias. A free thin sheet gives half of it.


Uncertainty of the reference: Mean of sigma_r + sigma_theta over the middle 30 um between two vias, 0.2 um deep, first span: figure_read; scatter 60 to 85 MPa; stress resolution about 10 MPa; Same, second span: figure_read; scatter 52 to 75 MPa.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| one material throughout, held at the sides, free top: even stress | MPa | 263.25 | 263.25 | +4.7e-10 | 0.01 % |
| via through the whole height between smooth plates, same stiffness everywhere: even stress sum in the silicon (Goodier potential of a periodic array) | MPa | 63.95863 | 63.68658 | -0.4254 | 1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| span_1 | MPa | 71.79237, 69.01128, 70.13513 | +1.6285 % | 2 % |  |  |

## What the result depends on
| Change | span_1, % |
|---|---|
| H = 200 | +0.07 |

## Assumed
- Remembered before any solve: no measured value. Only the general finding of such work, that the near-surface stress differs from the plane-strain solution.
- Main run as written in the blind file: quarter cell of a 50 x 40 um array, four mirror planes, expansion relative to silicon, -270 K, free flat top, bottom held along its normal.
- The 10 um diameter is that of the copper; the 0.4 um oxide lies outside it and under it. Silicon therefore starts 5.4 um from the via axis.
- Mean over the middle 30 um: 30 evenly spaced points from 10.25 to 24.75 um from the via axis (the other half is its mirror image). No averaging over the laser spot.
- The second known answer was also solved on the mesh of level 1 before the freeze: 62.886 against 63.959 MPa, -1.7 %; on level 0.5, the mesh used, -0.4 %.
- Simple estimate: before the first solve the thin-sheet formula was written (36.0 MPa). The estimate for very deep vias, twice as large (72.0 MPa), was derived after attempt 1 was solved and before the key was opened. Both are reported.
- Attempt 1 read the line at a fixed height, so its run with 200 um of silicon looked 100 um too deep. In attempt 2 heights count from the surface. Main run, mesh, limits and inputs are the same; the key was closed.

## To note
- This is attempt 2. Reason given: The run with 200 um of silicon read the line at a fixed height, not below the surface; heights now count from the surface. Key not opened.. The earlier attempts are kept beside it.
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- No miss. An endless array gives one value for both spans; the measured spans differ by 7 MPa, less than their scatter. The thin-sheet formula written before the first solve gives 36.0 MPa and would miss both spans by 34 and 27 MPa; the deep-via formula was derived after attempt 1 was solved and before the key was opened. It matches the simulated surface value (72.2 MPa) within 0.3 %. That formula leaves out the liner, the finite depth and the stiffness difference, so it checks the size, not the last percent. The result rests on the array holding the cell at its size: a single cell with free outer faces gives -22.3 MPa. Not converged and for shape only: values closer than about 2 um to the copper (at 5.5 and 6 um from the axis they change by 22 and 16 MPa between the last two meshes). Not attempted: cubic silicon, plastic copper, laser spot averaging, the 0.1 um tantalum, a finite number of vias, the pitches swapped as the text has them. Attempt 1 has the same main values; only its run with 200 um of silicon read the wrong height.

## Gaps
- No paper-specific code.
- Points of a probe in an `expr` are plain numbers, not expressions in the parameters (`packages/eval/src/repro/setup.ts`, type `Extraction`), so a changed thickness silently moves them to another depth. The default direct solver took 1.66 GB at 67000 unknowns; `solver: amg-pcg` took 0.53 GB, and nothing suggests it.
- Engine note: mesh: layer stack 'cell' (7 layers), tet10 from prisms split by the minimum-index rule (P2 lift of the 2D tri6 mesh)
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 130-130, max relative residual 9.32e-11, 90117 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 144-144, max relative residual 9.72e-11, 270706 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 144-144, max relative residual 9.96e-11, 273568 DOF
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh warning: flat tetrahedra in layer 'base': min dihedral angle 0.90 deg (below 5 deg) in a cell 990 nm wide and 22.3 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'foot': min dihedral angle 3.03 deg (below 5 deg) in a cell 8.33 um wide and 400 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:via, dom:liner, dom:si) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'low': min dihedral angle 1.34 deg (below 5 deg) in a cell 990 nm wide and 15 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'mid': min dihedral angle 2.36 deg (below 5 deg) in a cell 990 nm wide and 8.5 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: mesh warning: flat tetrahedra in layer 'skin': min dihedral angle 1.14 deg (below 5 deg) in a cell 8.33 um wide and 150 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:via, dom:liner, dom:si) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 79-79, max relative residual 7.08e-11, 5650 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 127-127, max relative residual 9.29e-11, 16730 DOF
- Engine note: mesh warning: flat tetrahedra in layer 'skin': min dihedral angle 1.98 deg (below 5 deg) in a cell 4.5 um wide and 150 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:via, dom:liner, dom:si) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 89-89, max relative residual 6.33e-11, 11550 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 94-94, max relative residual 9.53e-11, 34746 DOF
- Engine note: mesh warning: flat tetrahedra in layer 'base': min dihedral angle 0.28 deg (below 5 deg) in a cell 990 nm wide and 72.3 um high; the cell is much taller than wide (in-plane cells refined below this layer's z cell height, possibly for another layer: the 2D mesh is shared by all layers). Remedy: more z cells in this layer (nz or dz), or less in-plane refinement over it
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 115-115, max relative residual 8.40e-11, 11550 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 127-127, max relative residual 8.47e-11, 34746 DOF

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 2 | 73.3 | 1716 | 2026-12-26T15:18:12-08:00 |
| converge | 3 | 42.7 | 1543 | 2026-12-26T15:18:19-08:00 |
| vary | 2 | 8.6 | 431 | 2026-12-26T15:18:24-08:00 |

Engine @amp/physics 0.0.1, commit a2888de, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/ryu2012/setup.yaml run` with the inputs in `attempt-2/inputs`.
