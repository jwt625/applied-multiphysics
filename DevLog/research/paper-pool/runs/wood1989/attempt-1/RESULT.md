# Steel and brass plates joined edge to edge and cooled, strain close to the joint

J. D. Wood, M. Y. Tsai, D. Post, J. Morton, V. J. Parks, F. P. Gerstle Jr., Thermal strains in a bimaterial joint: experimental and numerical analysis, SEM Spring Conference, SAND89-0815C (1989)

**4 of 4 graded targets are within the limit.** The simple formula is within it for 1 of 4. Frozen 2026-12-26T16:14:01-08:00; key opened 2026-12-26T16:15:26-08:00.

The simulation gives the strain along the joint in both metals and its decay away from it; the simple strip formula fails at three of the four points, so the finite width matters. The test does not need three dimensions: a sheet in plane stress gives the same four values within 0.005e-4. The limit is wide compared with the two values away from the joint (32 and 40 percent of them).

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Strain along the joint, steel, y/a = 0 | 1 | -0.00039 | measured | -0.00037226 | +4.55 | 0.00006 | pass | -0.00043042 | -10.36 |
| Strain along the joint, steel, y/a = 0.268 | 1 | -0.00015 | measured | -0.00012316 | +17.89 | 0.00006 | pass | -0.00024681 | -64.54 |
| Strain along the joint, brass, y/a = 0 | 1 | 0.000595 | measured | 0.00056374 | -5.25 | 0.00006 | pass | 0.00050558 | -15.03 |
| Strain along the joint, brass, y/a = -0.277 | 1 | 0.00019 | measured | 0.00020264 | +6.65 | 0.00006 | pass | 0.0003158 | +66.21 |
| Shear strain at the joint, steel (dux/dy + duy/dx) | 1 | -0.00025 | measured | -0.00017353 | +30.59 | 30 % | reported |  |  |
| Strain across the joint, steel, straight line to y = 0 | 1 | 0.00058 | measured | 0.00057944 | -0.10 | 30 % | reported |  |  |
| Shear strain at the joint, brass (dux/dy + duy/dx) | 1 | -0.00046 | measured | -0.00033341 | +27.52 | 30 % | reported |  |  |
| Strain across the joint, brass, straight line to y = 0 | 1 | -0.00104 | measured | -0.00084039 | +19.19 | 30 % | reported |  |  |
| Strain along the joint from the stresses, steel, y/a = 0 | 1 |  |  | -0.00036867 |  |  | reported |  |  |
| Strain along the joint from the stresses, steel, y/a = 0.268 | 1 |  |  | -0.00012315 |  |  | reported |  |  |
| Strain along the joint from the stresses, brass, y/a = 0 | 1 |  |  | 0.00054934 |  |  | reported |  |  |
| Strain along the joint from the stresses, brass, y/a = -0.277 | 1 |  |  | 0.00020275 |  |  | reported |  |  |
| Strain along the joint at half thickness, steel, y/a = 0 | 1 |  |  | -0.00037295 |  |  | reported |  |  |
| Strain along the joint at half thickness, steel, y/a = 0.268 | 1 |  |  | -0.00012342 |  |  | reported |  |  |
| Strain along the joint at half thickness, brass, y/a = 0 | 1 |  |  | 0.00056305 |  |  | reported |  |  |
| Strain along the joint at half thickness, brass, y/a = -0.277 | 1 |  |  | 0.00020295 |  |  | reported |  |  |
| Strain along the joint, sheet in plane stress, steel, y/a = 0 | 1 |  |  | -0.00037274 |  |  | reported |  |  |
| Strain along the joint, sheet in plane stress, steel, y/a = 0.268 | 1 |  |  | -0.00012328 |  |  | reported |  |  |
| Strain along the joint, sheet in plane stress, brass, y/a = 0 | 1 |  |  | 0.00056326 |  |  | reported |  |  |
| Strain along the joint, sheet in plane stress, brass, y/a = -0.277 | 1 |  |  | 0.00020307 |  |  | reported |  |  |
| Strain across the joint, sheet in plane stress, steel | 1 |  |  | 0.000097043 |  |  | reported |  |  |
| Strain across the joint, sheet in plane stress, brass | 1 |  |  | -0.00020562 |  |  | reported |  |  |

Simple formula: Long strip of two layers bent by the difference in expansion (Timoshenko 1925), plane stress; total strain e0 + k y from zero force and zero moment, less the free contraction of the metal. The real plates are as wide as both are high together, so the strip is not long.


Uncertainty of the reference: Strain along the joint, brass, y/a = -0.277: reading 0.2e-4; the two interface values differ by 9.85e-4 against 9.36e-4 from the expansion data, so 0.5e-4 closure; Shear strain at the joint, brass (dux/dy + duy/dx): reading 0.2e-4; fringe scatter not stated; Strain across the joint, brass, straight line to y = 0: 0.5e-4 stated by the authors.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| ex_steel_0 of a free block of one metal | 1 | 0 | 1.026848e-14 |  | 1e-7 |
| hx_steel_0 of a free block of one metal | 1 | 0 | -1.148273e-14 |  | 1e-7 |
| ey_steel_0 of a free block of one metal | 1 | 0 | -7.367248e-14 |  | 1e-7 |
| gxy_steel_0 of a free block of one metal | 1 | 0 | -1.086452e-13 |  | 1e-7 |
| ex_steel_0 of two metals held along x and z | 1 | 0.001656 | 0.001656 | -6.9e-10 | 1e-7 |
| hx_steel_0 of two metals held along x and z | 1 | 0.001656 | 0.001656 | -6.1e-10 | 1e-7 |
| ey_steel_0 of two metals held along x and z | 1 | -0.001352788 | -0.001352788 | -2.2e-11 | 1e-7 |
| ex_brass_0 of two metals held along x and z | 1 | 0.002591999 | 0.002591999 | -4.4e-10 | 1e-7 |
| hx_brass_0 of two metals held along x and z | 1 | 0.002591999 | 0.002591999 | -5.6e-10 | 1e-7 |
| ey_brass_0 of two metals held along x and z | 1 | -0.002553313 | -0.002553313 | -2.4e-10 | 1e-7 |
| ex_steel_0 of a long strip of two metals, Poisson ratios zero | 1 | -0.0004304227 | -0.0004304744 | +0.0120 | 0.000001 |
| hx_steel_0 of a long strip of two metals, Poisson ratios zero | 1 | -0.0004304227 | -0.0004301633 | -0.0603 | 0.000001 |
| ex_steel_0p268 of a long strip of two metals, Poisson ratios zero | 1 | -0.0002468119 | -0.0002468475 | +0.0144 | 0.000001 |
| hx_steel_0p268 of a long strip of two metals, Poisson ratios zero | 1 | -0.0002468119 | -0.0002468475 | +0.0144 | 0.000001 |
| ex_brass_0 of a long strip of two metals, Poisson ratios zero | 1 | 0.000505577 | 0.0005055253 | -0.0102 | 0.000001 |
| hx_brass_0 of a long strip of two metals, Poisson ratios zero | 1 | 0.000505577 | 0.0005052138 | -0.0718 | 0.000001 |
| ex_brass_0p277 of a long strip of two metals, Poisson ratios zero | 1 | 0.0003158002 | 0.0003157487 | -0.0163 | 0.000001 |
| hx_brass_0p277 of a long strip of two metals, Poisson ratios zero | 1 | 0.0003158002 | 0.0003157487 | -0.0163 | 0.000001 |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| ex_steel_0 | 1 | -0.0003728805, -0.0003716668, -0.0003722643 | -6e-7 1 | 0.00001 1 |  |  |
| ex_steel_0p268 | 1 | -0.0001245436, -0.0001231629, -0.0001231605 | 2.4e-9 1 | 0.00001 1 | 9.2 | -0.0001231605 |
| ex_brass_0 | 1 | 0.0005631193, 0.0005643329, 0.0005637354 | -6e-7 1 | 0.00001 1 |  |  |
| ex_brass_0p277 | 1 | 0.0002039349, 0.0002025863, 0.0002026378 | 5.2e-8 1 | 0.00001 1 |  |  |
| ey_steel_0 | 1 | 0.0003380743, 0.0005923517, 0.0005794448 | -2.1789 % | 2 % |  |  |
| ey_brass_0 | 1 | -0.0004952797, -0.0005416779, -0.0008403888 | +55.1455 % | 2 % | 2.7 | -0.0008953192 |
| gxy_steel_0 | 1 | -0.0001616149, -0.0002047353, -0.0001735301 | -15.2417 % | 2 % |  |  |
| gxy_brass_0 | 1 | -0.0002988901, -0.0002220862, -0.0003334111 | +50.1269 % | 2 % |  |  |

## What the result depends on
| Change | ex_steel_0, % | ex_steel_0p268, % | ex_brass_0, % | ex_brass_0p277, % | ey_steel_0, % | ey_brass_0, % | gxy_steel_0, % | gxy_brass_0, % |
|---|---|---|---|---|---|---|---|---|
| expansion of the steel 1 percent larger | -1.77 | -1.77 | -1.77 | -1.77 | -1.77 | -1.77 | -1.77 | -1.77 |
| expansion of the brass 1 percent larger | +2.77 | +2.77 | +2.77 | +2.77 | +2.77 | +2.77 | +2.77 | +2.77 |
| modulus of the steel 3 percent larger | -1.20 | -1.46 | +0.79 | +1.21 | -0.94 | -0.22 | -1.48 | +1.50 |
| modulus of the brass 3 percent larger | +1.21 | +1.47 | -0.79 | -1.20 | +0.92 | +0.20 | +1.49 | -1.48 |
| Poisson ratio of the brass 0.35 | -0.22 | -0.05 | +0.14 | -0.51 | +0.49 | +1.54 | +0.21 | -1.24 |
| temperature change 2 F smaller | -0.83 | -0.83 | -0.83 | -0.83 | -0.83 | -0.83 | -0.83 | -0.83 |
| measuring line 0.05 in closer to the edge | -0.93 | -4.51 | +0.61 | -4.01 | -26.84 | +66.74 | -13.96 | +41.86 |
| thickness 5 percent larger | +0.01 | -0.01 | -0.01 | -0.02 | +1.11 | -1.36 | +0.68 | +0.10 |

## Assumed
- Uniform cooling by 240 F, constant properties as printed, linear elastic, no stress at 310 F, perfect bond.
- The solder film is left out. Its possible 0.005 in was not run, because the blind file gives no elastic constants or expansion for it.
- Reading rule, fixed before the first solve: the stresses have no limit where the joint meets the free face. The graded strain along the joint does have one, because the displacement along the joint is regular there and equal in both metals. It is therefore taken from the displacement on the joint line itself over 0.1 in along x, less the free contraction of each metal. The two values at y = 0 then differ by exactly the difference in free contraction.
- The strain across the joint has no limit at y = 0. The reported number is a straight line through y = 0.04 in and 0.08 in carried on to 0, and depends on that choice. The shear strain is read the same way. Signs: x from the left edge along the joint, y up into the steel, shear = dux/dy + duy/dx.
- Changes in the inputs of 1 to 5 percent under "What the result depends on" are our choice, not ranges from the paper.
- Drawn geometry checked against the blind file before the first solve (quarter of 4.40 x 4.40 x 0.16 in, steel above, 2, 3 and 6 slices over half the thickness at the three mesh levels).
- The strip test was first run with free faces and a mesh of 0.8 cm at the joint and 4 slices. The four values at the joint then missed by 1.4e-5 to 1.7e-5, because the metals also shrink by different amounts through the thickness and that coarse mesh does not resolve it. The faces are now held flat in this test. Model, reading rule and limits are unchanged; the mesh study shows how much of this effect is left in the real case.
- No measured value of this paper was remembered.

## To note
- Mesh: ey_steel_0 still changes by -2.1789 % in the last refinement (accepted: 2 %).
- Mesh: ey_brass_0 still changes by +55.1455 % in the last refinement (accepted: 2 %).
- Mesh: gxy_steel_0 still changes by -15.2417 % in the last refinement (accepted: 2 %).
- Mesh: gxy_brass_0 still changes by +50.1269 % in the last refinement (accepted: 2 %).
- No miss. At the joint the measured strains are larger in size than the simulated ones, by 0.18e-4 in the steel and 0.31e-4 in the brass; cause open.
- The two values at the joint are not independent: in the simulation they differ by exactly the difference in free contraction, 9.36e-4, which is an input. The measured pair differs by 9.85e-4.
- The strain across the joint and the shear strain at the joint are not converged and are not graded. They come from stresses that grow without limit at the free face, read 0.04 and 0.08 in from the joint, where even the finest mesh (0.035 in) has only one or two cells. The close match of the strain across the joint in the steel (-0.1 percent) therefore proves nothing.
- Expansion matters most: 1 percent more in the brass changes all strains by +2.8 percent, 1 percent more in the steel by -1.8 percent. Thickness has no effect on the graded values.
- Not attempted: the solder film (no constants given), properties that change with temperature, yielding of the solder or the brass.

## Gaps
- Paper-specific code `hook.ts` (edit, extract ex_steel_0, extract ex_steel_0p268, extract ex_brass_0, extract ex_brass_0p277, extract gxy_steel_0, extract ey_steel_0, extract gxy_brass_0, extract ey_brass_0, extract hx_steel_0, extract hx_steel_0p268, extract hx_brass_0, extract hx_brass_0p277, extract ex_steel_0_mid, extract ex_steel_0p268_mid, extract ex_brass_0_mid, extract ex_brass_0p277_mid, extract ex_steel_0_plane, extract ex_steel_0p268_plane, extract ex_brass_0_plane, extract ex_brass_0p277_plane, extract ey_steel_0_plane, extract ey_brass_0_plane): strain is not an output field, and mesh levels above 1 do not reduce the number of slices of an extruded layer
- Both are given in the report of this batch; ENGINE-FEEDBACK.md was not edited.
- Engine note: mesh: layer stack 'plate' (2 layers), tet10 from prisms split by the minimum-index rule (P2 lift of the 2D tri6 mesh)
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 49-49, max relative residual 9.38e-11, 83831 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 78-78, max relative residual 9.42e-11, 288076 DOF
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested
- Engine note: mesh warning: flat tetrahedra in layer 'core': min dihedral angle 3.87 deg (below 5 deg) in a cell 19.6 mm wide and 1.22 mm high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:steel, dom:brass) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: mesh warning: flat tetrahedra in layer 'skin': min dihedral angle 2.58 deg (below 5 deg) in a cell 19.6 mm wide and 813 um high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:steel, dom:brass) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 19-19, max relative residual 7.63e-11, 1476 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 90-90, max relative residual 9.16e-11, 6742 DOF
- Engine note: mesh warning: flat tetrahedra in layer 'core': min dihedral angle 3.86 deg (below 5 deg) in a cell 9.88 mm wide and 610 um high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:steel, dom:brass) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 27-27, max relative residual 8.81e-11, 9715 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 73-73, max relative residual 8.36e-11, 38446 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 73-73, max relative residual 8.37e-11, 38446 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 73-73, max relative residual 8.39e-11, 38446 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 73-73, max relative residual 8.34e-11, 38446 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 73-73, max relative residual 8.12e-11, 38446 DOF
- Engine note: mesh warning: flat tetrahedra in layer 'core': min dihedral angle 4.05 deg (below 5 deg) in a cell 9.88 mm wide and 640 um high; the cell is much wider than tall (a thin layer under coarse in-plane cells). Remedy: mesh.refine on this layer's sketch domains (dom:steel, dom:brass) with h comparable to the z cell height, or a smaller mesh.size.hmax; the 2D mesh is shared by all layers, so thick layers over the refined area need more z cells (nz or dz) to stay well shaped
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 27-27, max relative residual 8.04e-11, 9715 DOF
- Engine note: linear solver (study setting 'amg-pcg'): amg-pcg, rtol 1e-10, 1 solve(s), iterations 67-67, max relative residual 8.53e-11, 38446 DOF

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 2 | 33.3 | 1573 | 2026-12-26T16:14:35-08:00 |
| converge | 3 | 37 | 1573 | 2026-12-26T16:14:45-08:00 |
| vary | 9 | 39.1 | 436 | 2026-12-26T16:15:22-08:00 |

Engine @amp/physics 0.0.1, commit 415ce3b, source 1c852cb7eab9, Node v23.7.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/wood1989/setup.yaml run` with the inputs in `attempt-1/inputs`.
