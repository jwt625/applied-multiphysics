# Layered silicon cantilever with an end plate, first three bending resonances

Z. Liu, J. Chen, X. Zou, Modeling the piezoelectric cantilever resonator with different width layers, Sensors 21, 87 (2021), doi 10.3390/s21010087

**2 of 2 graded targets are within the limit.** The simple formula is within it for 2 of 2. Frozen 2026-12-26T16:26:57-08:00; key opened 2026-12-26T16:29:37-08:00.

Input check, not a test of the solver: both graded ratios agree (+0.03 % and +0.11 %), but a uniform beam formula without the plate is also within the 1.5 % limit. The three frequencies themselves come out 4.3 % high (reported only), all by nearly the same factor.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Bending resonance 1 out of the plane | kHz | 11.463 | measured | 11.951 | +4.26 | 5 % | reported | 12.164 | +6.11 |
| Bending resonance 2 out of the plane | kHz | 72.208 | measured | 75.307 | +4.29 | 5 % | reported | 76.23 | +5.57 |
| Bending resonance 3 out of the plane | kHz | 202.7 | measured | 211.54 | +4.36 | 5 % | reported | 213.44 | +5.30 |
| Second over first bending resonance | 1 | 6.299 | measured | 6.3011 | +0.03 | 1.5 % | pass | 6.2669 | -0.51 |
| Third over first bending resonance | 1 | 17.68 | measured | 17.7 | +0.11 | 1.5 % | pass | 17.547 | -0.75 |

Simple formula: Uniform layered beam 1100 um long without the plate, Euler-Bernoulli with the neutral axis of the layered section (simple.py). Its ratios are 6.267 and 17.55 for any uniform beam, so the graded ratios test inputs, not the solver.


Uncertainty of the reference: Bending resonance 3 out of the plane: printed digits; quality factor 1411; Third over first bending resonance: below 0.1 % from the printed digits.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| uniform beam with Poisson ratio 0, bending mode 1, against the thin-beam formula | kHz | 12.9717 | 12.97077 | -0.0071 | 0.2 % |
| uniform beam with Poisson ratio 0, bending mode 2, against the thin-beam formula | kHz | 81.29223 | 81.25125 | -0.0504 | 0.2 % |
| uniform beam with Poisson ratio 0, bending mode 3, against the thin-beam formula | kHz | 227.6206 | 227.3474 | -0.1200 | 0.2 % |

## Mesh
| Target | Unit | Values at element size 1, 0.7, 0.48 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| f1 | kHz | 11.95597, 11.95212, 11.95146 | -0.0055 % | 0.1 % | 5 | 11.95134 |
| f2 | kHz | 75.34001, 75.31173, 75.30702 | -0.0063 % | 0.1 % | 5.1 | 75.30621 |
| f3 | kHz | 211.6665, 211.5619, 211.5438 | -0.0085 % | 0.1 % | 5 | 211.5406 |

## What the result depends on
| Change | f1, % | f2, % | f3, % | r21, % | r31, % |
|---|---|---|---|---|---|
| no end plate | +2.13 | +1.52 | +1.13 | -0.60 | -0.98 |
| plate 80 um | +1.87 | +1.32 | +0.96 | -0.54 | -0.89 |
| plate 100 um | -2.09 | -1.31 | -0.86 | +0.81 | +1.26 |
| t_si = 9.5 | -4.45 | -4.48 | -4.49 | -0.02 | -0.04 |
| t_si = 10.5 | +4.45 | +4.48 | +4.49 | +0.02 | +0.03 |
| uc = 10 | -1.78 | -1.79 | -1.79 | -0.01 | -0.01 |
| element size 20 um | -4.0e-3 | -4.7e-3 | -0.01 | -6.9e-4 | -2.4e-3 |

## Mode choice
Rule: `"per target, see the setup"`. Best score 0.997 to 1; 3 of 3 choices are clear.

## Assumed
- plate at the free end 90 x 90 um, bare silicon, read from a photograph; the three films end 1010 um from the root
- ideal clamp, isotropic constants as printed, one metal strip 30 um wide, no chromium, no piezoelectric effect, no initial stress, vacuum
- no published value of this paper was remembered by the runner

## To note
- This is attempt 2. Reason given: Finest mesh of attempt 1 needed more than 2 GB and gave no result. Mesh levels changed, slices tied to the level. No resonance of the real beam was seen and the key was closed.. The earlier attempts are kept beside it.
- The simple formula is within the limit wherever it was given, so these limits do not show that the simulation is better.
- The common offset of +4.3 % is the size that a silicon layer 0.5 um thinner than designed would give (-4.5 %, ratios unchanged). An undercut at the clamp acts the same way (-1.8 % for 10 um). The measurement cannot tell them apart here; cause open.
- The plate size, read from a photograph, moves the ratios by -0.9 to +1.3 % for 10 um, more than the error found. Agreement to 0.1 % is therefore partly luck.
- Between the attempts the memory was tested on the same beam without the clamp; only its 0 Hz motion was read.
- Not checked: the several metal strips, the chromium, anisotropic silicon, the shape of the real anchor.

## Gaps
- Paper-specific code `hook.ts` (edit): The mesh levels of the command do not scale the number of slices through an extruded layer unless the level is a power of 1/2, which needs more than 2 GB here.
- 3D eigenmodes with the direct solver: about 1.5 GB at 111000 unknowns.
- Not added to ENGINE-FEEDBACK.md: outside the files of this run.
- Engine note: mesh: hFactor 0.48 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh: layer stack 'stack' (4 layers), tet10 from prisms split by the minimum-index rule (P2 lift of the 2D tri6 mesh)
- Engine note: mesh warning: flat tetrahedra in layer 'ox': min dihedral angle 0.52 deg (below 5 deg) in a cell 11.9 um wide and 100 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_ox) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'aln': min dihedral angle 1.29 deg (below 5 deg) in a cell 11.9 um wide and 250 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_aln) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'al': min dihedral angle 2.57 deg (below 5 deg) in a cell 11.9 um wide and 500 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_al) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: eigen: the check that no mode was missed did not run: the model is too large for it. A mode may be absent from the list; compare with a coarser mesh or another search frequency
- Engine note: mesh warning: flat tetrahedra in layer 'ox': min dihedral angle 0.60 deg (below 5 deg) in a cell 24.4 um wide and 200 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_ox) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'aln': min dihedral angle 1.49 deg (below 5 deg) in a cell 24.4 um wide and 500 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_aln) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'al': min dihedral angle 2.97 deg (below 5 deg) in a cell 24.4 um wide and 1 um high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_al) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh: hFactor 0.7 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh warning: flat tetrahedra in layer 'ox': min dihedral angle 0.76 deg (below 5 deg) in a cell 16.6 um wide and 200 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_ox) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'aln': min dihedral angle 1.90 deg (below 5 deg) in a cell 16.6 um wide and 500 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_aln) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'al': min dihedral angle 3.78 deg (below 5 deg) in a cell 16.6 um wide and 1 um high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_al) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'ox': min dihedral angle 0.76 deg (below 5 deg) in a cell 16.4 um wide and 200 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_ox) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'aln': min dihedral angle 1.90 deg (below 5 deg) in a cell 16.4 um wide and 500 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_aln) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'al': min dihedral angle 3.77 deg (below 5 deg) in a cell 16.4 um wide and 1 um high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_al) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'ox': min dihedral angle 0.76 deg (below 5 deg) in a cell 16.7 um wide and 200 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_ox) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'aln': min dihedral angle 1.90 deg (below 5 deg) in a cell 16.7 um wide and 500 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_aln) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'al': min dihedral angle 3.78 deg (below 5 deg) in a cell 16.7 um wide and 1 um high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_al) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'ox': min dihedral angle 1.06 deg (below 5 deg) in a cell 11.7 um wide and 200 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_ox) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'aln': min dihedral angle 2.64 deg (below 5 deg) in a cell 11.7 um wide and 500 nm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:s_aln) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 1 | 29.2 | 1538 | 2026-12-26T16:27:27-08:00 |
| converge | 3 | 48.4 | 1538 | 2026-12-26T16:27:47-08:00 |
| vary | 8 | 114.9 | 1137 | 2026-12-26T16:29:32-08:00 |

Engine @amp/physics 0.0.1, commit 415ce3b, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/liu2020/setup.yaml run` with the inputs in `attempt-2/inputs`.
