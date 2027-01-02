# Laminar flow: what has to be built in the engine

| Field | Value |
|---|---|
| Date | 2027-01-01 |
| Code read | commit a0a07e2d; paths are relative to `packages/` unless they start with `apps/` or `materials/` |
| Scope | `DevLog/DevLog-111-laminar-flow-scope.md`, steps 1 to 3 |
| Audit | `DevLog/audits/2027-01-01-fluids-engine-scope.md`, corrections worked in on 2027-01-01 |
| Labels | MEASURED: printed by a script run for this note. ESTIMATED: from a stated rule or a fit. PROPOSED: a choice, not a finding |

## 0. Answers first
| Question | Answer |
|---|---|
| Discretisation | Taylor-Hood: velocity P2, pressure P1, on the meshes that exist |
| Linear solver, 2D | Direct. The sparse LU that heat uses is enough to start, up to about 0.3 to 0.4 million unknowns |
| Linear solver, 3D | Direct. A cube ends near 60,000 (2 GB) to 100,000 unknowns (4 GB), long thin strips go further. That covers the strips worth solving (section 3.5) |
| Real coolers | One pass of the GH200 channel: fits today's sparse LU. One pass of feng2024 and six fin rows of colgan2023: fit. Whole coolers with every fin: fit by no route |
| Iterative 3D solver | An option with its own decision, last in the order (section 5.4). No target of steps 1 to 3 needs it |
| Largest missing pieces | A blocked LU for unsymmetric matrices; periodic flow conditions; a heat balance that holds with a computed velocity (section 3.6) |
| Model format before 1.0.0 | No flow name has to be settled, if 1.0.0 ships two general decisions of the format review that are agreed but not built (section 4.1) |
| First package after 1.0.0 | Steady 2D and axisymmetric flow (section 5.1) |

## 1. What exists
### 1.1 Elements, meshes, conditions
| Part | Where | For flow |
|---|---|---|
| Shape functions tri3, tri6, quad4, tet4, tet10, hex8, line2, line3 | `physics/src/common/lagrange.ts:13` | As it is. Corner nodes come first, so the P1 pressure uses the first 3 or 4 nodes of the P2 cell. No module pairs the two spaces yet |
| No quadratic quadrilateral or hexahedron; the 6-node prism is a mesh cell only | same; `physics/src/common/mesh.ts:12` | Flow in 3D runs on tetrahedra |
| Several boxes, as in a channel with solid walls | `physics/src/prepare.ts:255-311` | The grid of bricks is cut into tet10 for elasticity, and for one box. Flow, and heat with flow, must ask for the cut |
| Quadrature on triangles and tetrahedra | `physics/src/common/quad.ts:46`, `:65` | As it is. Convection on straight P2 cells is of degree 5; the symmetric tetrahedron rules reach 5 |
| Axisymmetry | mesh flag `axisym`; hoop term in `physics/src/coupled/assemble.ts:38` | Pattern to copy |
| Block assembly, one matrix slot per entry | `physics/src/common/scalar.ts:57`; `physics/src/coupled/assemble.ts:107`, `:145` | Pattern to copy; the pressure unknown sits on corner nodes only |
| Conditions along an oblique normal | `physics/src/coupled/frames.ts` | For slip and symmetry on oblique flat walls |
| Selections, expressions of space and time | `physics/src/common/mesh.ts`, `field.ts`, `ctx.ts` | As they are |
| 2D mesh: size field, growth 0.3, local refinement | `mesh/src/mesh2d.ts:212`, `:22` | Usable. Cells have about equal sides; **there is no boundary layer mesh** |
| 3D boxes: planes graded towards chosen faces | `mesh/src/boxgrid.ts:41`; split into tet10 in `physics/src/elastic/hex2tet.ts:18` | Good for straight channels: true refinement across the wall |
| 3D layer stacks | `mesh/src/stack.ts`; graded planes `mesh/src/layered.mjs:13` | Pins and curved walls. No grading inside one layer from a model file (`stack.ts:295`), but every layer takes its own `nz` or `dz` (`geom/src/spec.ts:35`): a channel split into several layers is graded in steps. None across the side walls |

### 1.2 Nonlinear and time stepping
| Part | Where | For flow |
|---|---|---|
| Newton, ramp of the load, GMRES with an old factor | `physics/src/semi/solver.ts:317`, `:402`, `:454` | The best pattern for flow. The class itself is tied to semiconductors |
| Newton with step halving | `physics/src/heat/general.ts:245`, `:321` | Pattern; scalar only |
| Newton with a mixed pressure, 2D plane strain | `physics/src/rubber/solver.ts`, `rubber/cells.ts` | Pattern; also the precedent for the third element of section 2 |
| Growing steps, BDF2 with unequal steps | `physics/src/heat/steps.ts:14`, `:72` | Reusable. The time loop itself is inside `heat/index.ts` (from `:406`) and is not shared |
| Step size chosen from an error estimate | none | Not needed for the gates |

### 1.3 Heat with a given velocity
| Fact | Where | Consequence |
|---|---|---|
| Streamline-upwind term with the full residual | `physics/src/heat/general.ts:4-7`, `:171` | Keep |
| Velocity is a function of position | `physics/src/heat/general.ts:31` | A computed flow needs a second form: nodal P2 values, evaluated in the cell |
| The run stops when the sum of mass errors passes 1 % of a scale: largest speed x volume^(1 - 1/dimension). For a long strip that scale is several times the flow, so the check is milder there | `physics/src/heat/general.ts:362`, `:409` | A coarse but valid flow is refused (section 2.2) |
| Unsymmetric heat always uses the scalar LU, in 3D too | `physics/src/heat/general.ts:294` | Limit about 90,000 temperature unknowns in 3D (section 3.3) |

### 1.4 Linear algebra: what each part needs from the matrix
| Part | Where | Needs | For flow |
|---|---|---|---|
| Blocked LDL^T, WASM fronts, 32-bit version | `core/src/la/ldlt.mjs:436`, header `:9-17`; `core/src/la/wasm/` | Symmetric; no row exchange; small pivots are perturbed and corrected by refinement | Stokes only, as a start value or preconditioner. Newton is unsymmetric |
| Blocked Cholesky | `core/src/la/sparse.mjs` | Symmetric positive definite | Blocks of a preconditioner |
| `FixedLU` | `physics/src/semi/lu.ts:8`, `:49` | Symmetric pattern, **every pivot > 0** | No: MEASURED, it stops on Taylor-Hood |
| `SparseLU` | `physics/src/heat/lu.ts:11`, `:25`, `:73` | Any values; partial pivoting; at most 1.07 GB at 24 bytes per entry of L. That figure is a lower bound: an array grows by doubling, with the old and new copy held together (`:44`) | **Works today.** One entry at a time in JavaScript, no blocks, no WASM |
| `EnvelopeLU` | `physics/src/wave2d/lu.ts:73` | Small complex systems | No |
| Orders and symbolic analysis | `core/src/la/graph-order.ts:378`, `core/src/la/sparse.mjs:678` | Symmetric pattern, values not used | As they are |
| GMRES, real, restarted | `core/src/la/gmres-real.mjs:31` | Products only | As it is; the preconditioner may change between iterations |
| Algebraic multigrid, scalar and block | `core/src/la/amg.mjs:185`, `amg-sa.mjs:339` | Symmetric positive definite | Pressure Laplacian and viscous part. Not a velocity block with strong convection |
| GPU solver | `physics/src/gpu/` | Symmetric elasticity on tet10 | Device and vector code only; flow needs its own kernels |

A blocked LU can use the same symbolic analysis. It stores L and U, so memory and operations double.

## 2. Discretisation
### 2.1 The three candidates
| | Taylor-Hood P2/P1 | P1/P1 with pressure and streamline stabilisation | P2 with bubble, P1 discontinuous pressure |
|---|---|---|---|
| Unknowns per mesh vertex, 2D / 3D (counted on regular meshes) | 9 / 25 | 3 / 4 | about 10 / 42, cell-internal ones removed |
| Same velocity nodes, 3D | 25 | 32 | |
| Order of the velocity error in L2 (theory, from memory, to be checked) | 3 | 2 | 3 |
| Mass | Exact in total, weak in each cell | Error in total and in each cell | Exact in each cell |
| Tuning | None for the Reynolds numbers in scope | Stabilisation formula and its constants | None |
| Already here | Meshes, P2 fields, plots | Meshes | 2D cell code for rubber |

### 2.2 Trial on case FL-03 (MEASURED)
Steady flow past a cylinder at Re 20, in a scratch script, with the mesher, elements, order and `SparseLU` of this repo.
Cell size `h`, `h/4` at the cylinder. Forces come from the residual at the wall nodes.
Reference: cD 5.579535, cL 0.010619. Gates: cD within 1e-3, cL within 1e-2.
"Heat check" is the quantity that `heat/general.ts:409` holds below 0.01. "Cell flux" is the sum of |net outflow| over all cells, divided by the inflow.

| Element | h (m) | Unknowns | cD | cL | Gate | Heat check | Cell flux | Out / in - 1 |
|---|---|---|---|---|---|---|---|---|
| P2/P1 | 0.04 | 10,107 | 5.579494 | 0.010509 | cL just misses (1.04 %) | 0.0121 refused | 0.059 | < 1e-14 |
| P2/P1 | 0.02 | 24,664 | 5.579542 | 0.010638 | pass | 0.0062 | 0.029 | < 1e-14 |
| P2/P1 | 0.01 | 70,471 | 5.579576 | 0.010622 | pass | 0.0031 | 0.015 | < 1e-14 |
| P1/P1 | 0.02 | 8,230 | 5.576104 | 0.013431 | cL misses | 0.0271 refused | 0.84 | -1.5e-3 |
| P1/P1 | 0.01 | 23,509 | 5.569653 | 0.009791 | both miss | 0.0151 refused | 0.50 | -1.5e-3 |
| P1/P1 | 0.005 | 78,331 | 5.578696 | 0.010765 | cL misses (1.4 %) | 0.0079 | 0.28 | -2.4e-4 |
| P2/P1, grad-div 0.1 m^2/s | 0.02 | 24,664 | 5.579741 | 0.010571 | pass | 0.0007 | 0.0009 | about 0 |
| P2/P1, grad-div 1 m^2/s | 0.02 | 24,664 | 5.579816 | 0.010432 | cL misses | 0.00015 | 0.0002 | about 0 |

- cD of P2/P1 does not fall steadily at the 1e-5 level (errors 7e-6, 1e-6, 7e-6). Not explained; far inside the gate.
- One stabilisation formula was tried for P1/P1, and its derivative was left out of Newton. A better one may do better.
- Grad-div cuts the local mass error about 9 to 40 times, costs accuracy in cL, and raises the fill of `SparseLU` 2.2 to 3.4 times.
- Only this case was run. FL-02, FL-41, FL-44 and the time-dependent cases were not.

### 2.3 Recommendation
**Taylor-Hood P2/P1, grad-div available but off.** It passes at 24,664 unknowns where P1/P1 misses at 78,331; the total flow is exact; meshes and plots exist.
Keep the discontinuous-pressure element as a fallback in 2D if the local mass error hurts the heat results. In 3D it costs too many unknowns.

## 3. Linear solver
### 3.1 Taylor-Hood without row exchange (MEASURED, FL-03)
| Trial | Result |
|---|---|
| LDL^T on the symmetric Stokes form | 19 to 148 perturbed pivots; relative residual 1.5e-4 to 9.7e-4 before refinement |
| LU without row exchange | Stops at a pivot |
| The same after adding eps x (pressure mass) / nu to the pressure diagonal; GMRES on the true matrix to 1e-10 | eps 1e-4: 5 to 8 iterations; 1e-6: 3; 1e-8: 2. Also with grad-div, and at Re 100 |
| Newton from the Stokes solution, Re 20 | 5 to 6 iterations |
| Newton from the Stokes solution, Re 100 | **Diverges** |
| Re 20 to 100 in three further steps | 6, 5, 5, 5 iterations, converges |

So on this one 2D case a blocked LU needs no pivoting across fronts. To be repeated on a 3D strip before that LU is designed. The solver needs a ramp in Reynolds number from the start.

### 3.2 Size of a direct factor
Counts are MEASURED with the existing order and analysis on box meshes (walls and inlet removed, outlet free).
Memory is ESTIMATED with the rule of `physics/src/common/memory.ts:18`, `:23`, `:58`, with L and U stored: 1.6 x 8 bytes for 64-bit, 1.3 x 4 bytes for 32-bit. Operations are for LU.

| Mesh, P2/P1 | Unknowns | Entries of L (million) | Operations (GFlop) | 64-bit (GB) | 32-bit (GB) | `SparseLU` (GB) |
|---|---|---|---|---|---|---|
| 2D 128 x 128 | 147,201 | 20.8 | 21 | 0.90 | 0.52 | 0.50 |
| 2D 180 x 180 | 291,241 | 30.6 | 24 | 1.52 | 0.92 | 0.73 |
| 2D 220 x 220 | 435,161 | 48.1 | 44 | 2.34 | 1.41 | 1.15, refused |
| 2D 256 x 256 | 589,313 | 68.1 | 72 | 3.24 | 1.94 | 1.63, refused |
| 3D 8 x 8 x 8 | 11,529 | 4.4 | 5 | 0.22 | 0.12 | 0.11 |
| 3D 12 x 12 x 12 | 40,285 | 28.8 | 80 | 1.22 | 0.62 | 0.69 |
| 3D 16 x 16 x 16 | 97,169 | 101.9 | 483 | 4.00 | 1.94 | 2.45, refused |
| 3D 20 x 20 x 20 | 191,781 | 280.1 | 2,092 | 10.5 | 4.89 | 6.72, refused |
| 3D 24 x 24 x 24 | 333,721 | 620.0 | 6,608 | 22.8 | 10.4 | 14.9, refused |
| 3D 24 x 24 x 6 | 78,823 | 56.5 | 154 | 2.27 | 1.17 | 1.36, refused |
| 3D 40 x 40 x 6 | 220,327 | 211.4 | 887 | 7.77 | 3.85 | 5.07, refused |
| 3D duct 96 x 8 x 8 | 137,457 | 92.0 | 207 | 3.56 | 1.87 | 2.21, refused |
| 3D P1/P1, 32 x 32 x 32 (same velocity nodes as 16^3) | 128,193 | 154.1 | 961 | 5.75 | 2.59 | 3.70, refused |

What fits (ESTIMATED, interpolated between the rows):

| Memory | 2D | 3D cube, 64-bit | 3D cube, 32-bit | 3D duct |
|---|---|---|---|---|
| 2 GB | about 370,000 | about 58,000 | about 99,000 | about 75,000 (64-bit) |
| 4 GB | above 589,000 | about 97,000 (16^3) | about 165,000 | about 150,000 (64-bit) |

Time (ESTIMATED): `DevLog/research/factor-study.md` gives 15.8 to 26.5 GFlop/s for symmetric fronts on one core. At 25 GFlop/s, 16^3 takes about 20 s per factor and 20^3 about 85 s, times about 5 Newton steps.

Two more limits: a WASM front is capped at 1 GiB (`core/src/la/wasm/front-real.mjs:204`) and the solve memory at 2 GiB (`core/src/la/wasm/solve-real.mjs:416`).

### 3.3 Heat in the same 3D model
P2 temperature on a cube with today's `SparseLU` (counts MEASURED, 24 bytes per entry): 20^3, 68,921 unknowns, 0.73 GB; 24^3, 117,649 unknowns, 1.57 GB, refused.
Larger blocks need the blocked LU (package 5), or an iterative unsymmetric heat solve. That gap exists already for a given velocity. Long strips go further: 112,879 unknowns take 0.90 GB.

### 3.4 Iterative solver for 3D (option, section 5.4)
| Preconditioner | Published iterations | Fit here |
|---|---|---|
| Pressure convection-diffusion (PCD) | [1], 2D cavity at 1.98e5 unknowns: 26, 44, 137 per Newton step at Re 10, 100, 1000 | **Try first.** Pressure Laplacian and mass can use the existing multigrid |
| Least-squares commutator (LSC) | [1], same case: 23, 38, 180 | Second; needs no extra pressure operator |
| SIMPLE | [1]: 515 in total at Re 10 to 1,185 at Re 200 | No |
| Augmented Lagrangian (strong grad-div) | [1], 3D: 3.5 to 7 at Re 10 to 5000 | Robust, but needs patch smoothers, a special transfer between meshes and another element |
| Block triangular with grad-div, equal order | [2]: bounds independent of the mesh (abstract only) | Not for P2/P1 as published |

[1] arXiv 1810.03315, an augmented Lagrangian preconditioner for the 3D stationary incompressible Navier-Stokes equations at high Reynolds number. Tables 3, 5, 6, 7 read. It gives no 3D numbers for PCD or LSC.
[2] arXiv 2407.07498.

The open point is the velocity block: convection makes it unsymmetric, and the existing multigrid is not made for that. The chip channels listed in `examples-packaging-atlas.md` lie mostly between Re 20 and 500, which is the favourable side; one design reaches 2400.

### 3.5 Real cooler slices
Question: does the smallest useful slice of a real cooler fit? Inputs: `examples-packaging-atlas.md` (PK-1) and the two records in `DevLog/research/paper-pool/K1/`.

| Case | Slice | Flow unknowns | Heat unknowns | Memory, iterative flow / heat (GB) | Memory, direct flow, 64 / 32-bit (GB) | Verdict |
|---|---|---|---|---|---|---|
| GH200 etched channel (PK-1) | Half channel, half fin, one pass | 16,429 | 13,243 | 0.2 / 0.2 | 0.31 / 0.17 | **Fits 4 GB**, direct |
| feng2024 | One periodic cell: half pitch, two fin rows, 0.8 mm, flow only | 53,487 | none | 0.47 / none | 1.17 / 0.64 | **Fits**, direct |
| feng2024 | Half pitch, one pass of 3.8 mm, flow per period stated | 253,827 | 178,687 | 1.9 / 0.8 | 6.1 / 3.3 | **Fits with little room**, direct in 32 bits; heat too needs the blocked LU |
| same, leaner mesh | | 123,383 | 112,879 | 0.9 / 0.5 | 1.8 / 1.1 | **Fits**, direct; error about 2 to 4 % (ESTIMATED) |
| same, if the pass is 1.9 mm | | 126,945 | 89,539 | 1.0 / 0.4 | 3.0 / 1.6 | **Fits**, direct |
| feng2024 | Quarter of the finned area, every fin | about 91 million | about 64 million | above 500 | | **Does not fit** |
| colgan2023 | Half pitch, six fin rows, lean mesh 4 x 6 x 32 per row | 103,907 | 95,095 | not needed | 1.5 / 0.9 | **Fits**, direct |
| same, mesh 6 x 8 x 40 per row | | 267,183 | 188,071 | not needed | 6.4 / 3.4 | **Fits with little room**, direct in 32 bits |
| colgan2023 | Half pitch, one pass of 25.1 mm, 30 fin rows | 1,335,663 | 938,791 | 9.4 / 3.6 | not counted | **Does not fit** |
| same, 30 rows, leaner mesh | | 519,395 | 474,487 | 3.6 / 1.9 | not counted | **Fits only reduced**, little room |
| colgan2023 | One chip site, 272 such strips | about 360 million | | | | **Does not fit** |

Counts of the strips are exact for the stated mesh (MEASURED; direct sizes from the symbolic analysis). The quarter and the chip site are multiples of a strip (ESTIMATED). Memory is ESTIMATED. On the lean meshes the whole coolers come to about 44 and 141 million, with the same verdict.

**What this means**
- One strip fits. Alone it does not give the measured temperatures: in feng2024 water passes outside the heater, and colgan2023 has hot spots.
- Six rows of colgan2023 stand for its 30. In the 2D trial below, the last of five rows gives a heat transfer 5 % under the average row; the pressure drop per row differs by 0.4 %. Use the last rows, or a periodic cell.
- Long thin strips suit a direct factor: the largest front stays near 2,000.
- PK-1 runs with today's `SparseLU`: flow and heat together 22 s and 0.35 GB for the whole process on the mesh 3 x 6 x 20, 149 s and 0.7 GB on 6 x 6 x 20 (MEASURED, busy machine).
- `SparseLU` also admits the lean strips (0.90 GB for feng2024 heat, limit 1.07), but at about 1 GFlop/s. The blocked LU makes them practical.

**What a strip can be held against**

| Target in the records | How | Worth as a test of the flow |
|---|---|---|
| colgan2023, apparent heat transfer coefficient 96,000 / 98,000 / 104,000 W/(m^2 K) at 32 / 34 / 38 L/min | Directly from the strip | Best: nothing in between. Authors' value from their mean sensor temperature; 10 % PROPOSED |
| colgan2023, hot-spot resistance against velocity, 11 points | One strip per velocity, then the conduction model | Good: the trend, 10 % as in the record |
| colgan2023, eight sensors at 32 L/min | Strip, then the conduction model; the mean is then a prediction | Weak: 20 % in the coefficient moves the hot spot by about 1 K, the tolerance is 2 K |
| feng2024, mean rise 34.6 and 51.5 K | The same, with the whole finned area and the water beside the heater | Weak: the authors' own model is 14 % high, the tolerance 15 % |
| GH200 channel | None: fluid, die and channel count unknown, and the two points at low flow break the heat balance | Geometry for a comparison of two solvers |
| Any measured pressure drop | No: manifold and slits are not described | An upper bound |

#### Geometry used
| | PK-1 | feng2024 | colgan2023 |
|---|---|---|---|
| Fluid half width, fin half width, depth (um) | 37.5, 37.5, 350 | 50, 50, 400 | 75, 37.5, 300 |
| Fins | Straight | Staggered, 400 um long, 60 degree tips, no gap | Staggered, 836 um long |
| Pass (mm) | 5.5, assumed in the atlas note; slits not given | 1.9 to 3.8, see below | 25.1 |
| Mean velocity (m/s) | 0.79 and 1.52 at 1 LPM for 200 and 104 channels; 0.24 to 3.04 over the range | 0.58 at 1 L/min, derived: six passes, 24 mm wide, half open | 1.18 |
| Re at 35 C | 135 and 260; 41 to 520 | 129 | 328 (about 240 at 20 C) |
| Missing, not guessed | Die thickness, fluid, number of channels | Slit shape | Fin tip angle and gap |

- **The colgan2023 record does not support a straight half channel.** Its fins are staggered in rows, so the slice is a half pitch. Tips of 65 and 140 um were both run, without a gap; the pressure drop differs by 11 %.
- feng2024, pass: the record gives "4 inlets, 3 outlets, 3.8 pitch". Six passes of 3.8 mm fill the 22.8 mm finned length, and the trial scales to 2.4 kPa over 3.8 mm against 2.3 kPa estimated in the record. So 3.8 mm is the likely inlet to outlet distance; not confirmed in the paper.
- Missing thickness changes the temperature, not the count: three cells through the base in any case.

#### Mesh for 2 percent
Plan view solved in 2D with P2/P1 flow and P2 heat (MEASURED). Depth is ignored, walls are at one temperature, water at 35 C.
"Heat" is ln(inlet / outlet mixed temperature difference), proportional to the mean Nusselt number. Errors are against the finest mesh of each case. For PK-1 that mesh is not converged in pressure drop (6,896 to 6,931 Pa between the two finest): the uniform inlet meets the wall in a singular corner. Its pressure errors are therefore too small; measure from a slice behind the inlet. Cells: across the fluid x along the flow.

| Case | Mesh | Pressure drop | Heat | Heat, last fin row |
|---|---|---|---|---|
| PK-1, Re 135, whole pass | 2 x 20 | -1.6 % | -1.3 % | |
| | **3 x 20** | -1.1 % | -0.3 % | |
| | 6 x 60 | -0.5 % | -0.1 % | |
| | 12 x 160 | 6.93 kPa | 1.509 | |
| PK-1, Re 260 / 520 | **3 x 20** | -1.4 / -2.0 % | -0.5 / -1.0 % | |
| feng2024, five rows, cells per row | 4 x 12 | +0.3 % | +9.3 % | +9.1 % |
| | 4 x 24, lean | -1.3 % | 0.0 %, by errors that cancel | +0.9 % |
| | **6 x 24** | -0.1 % | +1.7 % | +2.0 % |
| | 12 x 48 | 0.0 % | +0.3 % | +0.3 % |
| | 20 x 80 | 1.02 kPa | 0.670 | 0.165 |
| colgan2023, five rows, cells per row | 4 x 32, lean | -1.8 % | -3.3 % | +0.4 % |
| | 6 x 24 | -0.2 % | +0.9 % | +4.6 % |
| | **6 x 40** | -0.8 % | -1.2 % | +0.4 % |
| | 12 x 48 | -0.1 % | +0.2 % | +0.4 % |
| | 20 x 80 | 2.65 kPa | 0.382 | 0.0908 |

The five-row values run from the middle of the first row to the middle of the last.

Depth, from the cross-section with developed flow, heat in the fin and a 100 um base (MEASURED, P2, graded to floor and lid, silicon 148 W/(m K) assumed):

| Cells, width x depth | Friction, three geometries | Resistance base to water |
|---|---|---|
| 2 x 4 | +0.4 to 0.6 % | -0.1 to -0.3 % |
| 3 x 6 | about +0.1 % | -0.1 % |
| 12 x 32 | reference | reference |

PK-1 in 3D, flow then heat with the silicon, 0.79 m/s (MEASURED in the audit; its script was read and the first two rows were run again with the same result):

| Mesh | Pressure drop (kPa) | Resistance (mm^2 K/W) | Heat out / in |
|---|---|---|---|
| 3 x 6 x 20 | 7.978 | 13.26 | 1.012 |
| **6 x 6 x 20** | 8.006 | 13.08 | 1.000 |
| 3 x 12 x 20 | 7.983 | 13.21 | 1.009 |
| 3 x 6 x 40 | 7.989 | 13.24 | 1.010 |

- **PK-1 takes 6 x 6 x 20.** The three single refinements add up to -1.9 % in resistance on 3 x 6 x 20, and -2.4 % at 3.04 m/s, without margin for 2 percent. At 3.04 m/s even 6 x 6 x 20 leaves 1.3 % in the heat balance.
- **Why these meshes.** Temperature decides, not flow: water conducts heat poorly, and the thermal layer restarts at every fin tip. That sets the cells along a staggered row. A straight channel restarts once, so 20 cells of growing length cover 5.5 mm.
- Depth in the 3D count: 6 cells for PK-1 and the lean meshes, 8 for the others. For staggered fins no 3D run confirms 2 percent; the plan view of 6 x 24 alone is already 1.7 % off.
- Solid: 2 cells across the half fin, 3 through the base. Slits, lid and manifold are not counted. The count treats each strip as a box with one side wall, which is not exact at the fin tips.
- Cells along staggered fins are on average 17 to 26 um long and about 5 to 20 um wide, so an ordinary triangle mesh of the plan, extruded, may do. Not tried with the mesher here.

#### Memory of the iterative route
Assumed: 60 bytes per entry of the flow matrix (`physics/src/common/memory.ts:58`); 120 bytes per entry for one velocity operator with multigrid and for the pressure Laplacian, plus 0.1 GB (`physics/src/common/scalar.ts:281`); 64 stored vectors for GMRES. Heat: 120 bytes per entry, 0.1 GB, 64 vectors. Flow and heat one after the other, so the larger of the two counts. That rule was measured on symmetric problems only.

### 3.6 Heat balance with a computed velocity
The velocity of Taylor-Hood conserves mass in total, not in each cell. The heat solver takes u . grad T, so the heat that leaves differs from the heat put in by the integral of T div u.
Trial in 2D, staggered fins of feng2024 (five rows) and colgan2023, given flux into the fin walls, T measured from the inlet temperature, with the streamline-upwind term (MEASURED; the same without it to about 1 % of the heat put in):

| Case | Form of the convection term | Heat out above heat in | Mean wall temperature, error against 20 x 80 |
|---|---|---|---|
| feng2024, 4 x 24 | As it is | +2.7 % | +0.1 % |
| | Plus 1/2 T div u | -3.7 % | -3.1 % |
| | Plus T div u (conservative) | 0 by construction | -2.0 % |
| feng2024, 6 x 24 | As it is | +0.3 % | -0.9 % |
| | Plus 1/2 T div u | -1.9 % | -2.3 % |
| | Plus T div u | 0 | -1.4 % |
| feng2024, 12 x 48 | As it is | +0.2 % | -0.3 % |
| | Plus T div u | 0 | -0.5 % |
| colgan2023, 6 x 40 | As it is | +0.1 % | +0.2 % (against 12 x 64) |
| | Plus T div u | 0 | -1.2 % (against 12 x 64) |

- **A closed balance does not mean a better temperature.** A gate on the balance alone would pass the conservative form and miss its error.
- The conservative form also heats or cools water of uniform temperature, in proportion to T. It can only work with T measured from the inlet.

| Candidate | For | Against |
|---|---|---|
| As it is, imbalance reported | No change; best temperatures in the trial | Balance open by 0.1 to 3 % |
| Conservative, T from the inlet temperature | Balance exact | Temperature slightly worse; needs a reference temperature; several inlets at different temperatures are not covered |
| Grad-div in the flow solver | Cuts the cause (section 2.2) | Costs accuracy in the forces and more fill |
| Velocity corrected to zero divergence in each cell before heat uses it | Cuts the cause, flow untouched | New code; not tried |
| Half the correction | None | Worst of the three in the trial. Dropped |

**Experiment that chooses (size S, 2D, first task of package 4).** The remaining four on feng2024 and colgan2023 at three meshes each, and on FC-19. Three checks: balance, mean wall temperature against the finest mesh, water of uniform temperature with no heat.
Take the simplest one that gives, on 6 x 24 and 6 x 40, a balance within 0.5 % and a wall temperature within 1 %, and keeps the uniform temperature to 1e-8 of its value (PROPOSED). In the trial above the present form already meets the first two in 2D; the open point is 3D at high speed. Repeat the winner once on PK-1 in 3D at 3.04 m/s.

## 4. How it meets the rest
### 4.1 What must be settled before 1.0.0
**Nothing that is specific to flow.** Every item below is a new name; old files stay valid. This rests on two decisions of the format review (DevLog-109) that are not about flow. They are agreed, **not built yet**. If 1.0.0 ships without them, this answer changes, so they belong on the 1.0.0 checklist:

| Item | Needed before 1.0.0 | Why |
|---|---|---|
| A file states the version that wrote it, and an older site says so for unknown entries | Yes, agreed, open | Otherwise an older copy rejects a flow model with a misleading message |
| Entries that nothing reads are taken out: `streamline` plot, `mu` override, `generalized-alpha` | Yes, agreed, open | Otherwise their present shape becomes a promise. If they stay, `streamline` = `{expr, unit, count}` and `mu` in Pa*s are acceptable for flow |
| Solver words `auto`, `direct`, `iterative` instead of a method name | Helps | Flow will use another iterative method |
| One sentence in the format text: `alpha` is linear expansion, `mu` is dynamic viscosity | Helps | A fluid needs volumetric expansion; `alpha` must never be read as that (`materials/src/properties.ts:35`, `:50`) |

Conditions are registered per physics (`spec/src/registry.ts:133`), so `inlet` of heat does not block `inlet` of flow.

### 4.2 Names that can wait (PROPOSED)
| Kind | Names |
|---|---|
| Physics | `laminar-flow`; setting for Stokes flow (no convection) |
| Conditions | `inlet` (velocity, mean velocity or flow rate), `outlet` (pressure), `wall` (at rest or moving), `slip`, `symmetry`, `pressure-point`, `volume-force`; `periodic`: two matching sides, equal velocity, and either the pressure drop or the flow rate. In heat: equal temperature apart from a rise along the flow |
| Couplings | flow to heat, one way; heat and flow both ways with buoyancy; electric field to flow with wall mobility or zeta potential |
| Results | velocity, speed, pressure; drag and lift, flow rate, pressure drop, mass imbalance. `u` is displacement in elastic, `p` and `v` are used by acoustics (`physics/src/registrations.ts:139-148`), so settle these with care |
| Mesh | a key for layers at walls in `mesh` (`spec/src/schema.ts:318`) |
| Studies | `stationary` and `time` as they are. `startFrom` is read only by heat (`physics/src/driver.ts:78-81`); extend it |

### 4.3 Couplings
- Sequential couplings must not form a cycle (`physics/src/driver.ts:137`), so buoyancy is one two-way coupling, not two.
- A physics may be in only one two-way coupling (`physics/src/driver.ts:114`). One exception exists, a piezoelectric solid in a fluid (`:110`), and is the pattern for a third partner. Buoyancy together with another two-way heat coupling is refused until such a case is added.
- Flow to heat hands over nodal velocity. The heat model then needs no `flow` condition. Replace the 1 % stop by a reported imbalance for computed flows; the form of the convection term is settled in section 3.6.

### 4.4 Materials
| Need | State |
|---|---|
| Viscosity of water | `materials/water.yaml`: table 275 to 370 K every 5 K, 8.53742e-4 Pa*s at 300 K; source NIST WebBook |
| Viscosity of air | `materials/air.yaml`: table 200 to 650 K every 50 K, 18.57 uPa*s at 300 K, 0.10 MPa |
| Density against temperature | In both files. Buoyancy can use it directly |
| A physics that reads `mu` | None |
| Curves against temperature | `physics/src/heat/library.ts:14`, `:22` read only `k` and `cp`; extend to `mu` and `rho` |
| Relative permittivity of water | Missing; needed for electro-osmosis |
| Glycol mixtures, other coolants | Missing |
| Flow with cp(T) | Refused by heat (`physics/src/heat/index.ts:125`) |

### 4.5 Results and workbench
| Part | State |
|---|---|
| Arrows, surfaces, slices, line plots, integrals over boundaries | Exist; flow rate and mean pressure can be integrals |
| Streamlines | Named in the format (`spec/src/results.ts:158`), not drawn (`apps/web/src/lib/gfx/Graphics.svelte:391`). A tracer is new work |
| Drag and lift | New scalar from the residual at the wall nodes, as in the trial. More accurate than integrating the stress (from memory, to be checked) |
| Menus, icons, recipes, material list | `apps/web/src/lib/state/setup.ts:44`, `setup-recipes.ts`, `setup-materials.ts`, `open-items.ts`; `icons/map.ts`; `results/chains.ts`; `library/` |
| Registration | `physics/src/index.ts`, `registrations.ts`, `driver.ts`, `studies.ts:9`, `:27`, `prepare.ts`, `result-words.ts` |

## 5. Work packages
### 5.1 Needed for steps 1 to 3
Sizes: S small, M medium, L large. FL and CP: evaluation cases, with their own tolerances and **all** their gates. FC: closed forms in `closed-forms-and-textbook.md`. Tolerances marked * are PROPOSED.
Order as numbered. "Needs" names the packages that must be finished.

| No. | Package | Needs | Files | Gate | Size | What a visitor gets |
|---|---|---|---|---|---|---|
| 1 | Steady flow, 2D and axisymmetric: `SparseLU`, ramp in Reynolds number, slip, symmetry, forces on walls | 1.0.0 | new `physics/src/flow/` | FL-01, FL-03 (drag, lift, pressure difference, recirculation length), FL-41, FL-61. Axisymmetric: FC-01, FC-07, FC-09. Plane: FC-03 (torque), FC-07, FC-08 in both directions. Smooth cases 1e-4* and velocity order at least 2.5* | M | Nothing yet |
| 2 | Names, registration, menus, result words, viscosity from the material | 1 | section 4.5; `spec/src/`, `heat/library.ts` | FL-01, FL-03, FC-09 built through the workbench, same numbers as package 1 | M | Flow in channels, around bodies and in pipes: velocity, pressure, drag, pressure drop |
| 3 | Periodic flow, 2D first: given pressure drop or given flow rate | 1 | `physics/src/flow/`, pattern `coupled/periodic.ts` | One staggered fin cell (feng2024, colgan2023) against the last of ten rows: pressure drop per row and velocity profile 0.5 %*. Drop given, then the resulting flow rate given: same field to 1e-8*. Cell shifted by half a period: same answer* | M | One fin cell in place of a whole fin field |
| 4 | Flow to heat, one way; heat balance (section 3.6); periodic temperature with a rise along the flow | 2, 3 | `physics/src/couplings/`, `heat/`, `flow/` | FC-13, FC-14, FC-19 at 1e-3*. Staggered fins with computed flow: balance 0.5 %* **and** wall temperature 1 %* against a finer mesh **and** uniform temperature kept. Periodic cell against the last of ten rows 1 %* | M to L | Cooling by a computed flow in 2D: heat transfer and wall temperature |
| 5 | Blocked LU for unsymmetric matrices, WASM, 64 and 32-bit | 1 | `core/src/la/` | First task: section 3.1 repeated on the PK-1 strip. Then FL-03 and PK-1 (16,429 unknowns) against `SparseLU`, flow and heat, both precisions, 1e-8*; measured peak memory within 15 %* of the rule; at least 5 times faster* on PK-1 | M to L | Larger and faster models |
| 6 | **3D steady flow and heat in the solid, direct** | 1, 4; 5 for the finer strips | `physics/src/flow/`, `heat/`, `prepare.ts` (cut into tetrahedra) | Section 5.2 | L | One channel or fin strip of a chip cooler in 3D: pressure drop and heat transfer, ready for the 3D conduction model |
| 7 | Flow in time | 1, better after 5 | `physics/src/flow/`, time loop shared with `heat/` | First FC-05, FC-04 (phase), FC-06 (periodic box, needs 3). Then FL-43, and FL-04 with the Strouhal number | M | Vortex shedding, pulsed flow |
| 8 | Buoyancy, two-way | 4, 7 | `physics/src/couplings/` | FC-16 (sign and size), CP-01 at all three Rayleigh numbers, FC-17: critical Rayleigh number and both growth rates | M | Natural convection |
| 9 | Electro-osmosis; permittivity of water | 2; the value with two sources | `physics/src/couplings/`, `materials/` | CP-05, and the bend of section 5.3 at 1e-3* | S to M | Flow driven by an electric field in microchannels |
| 10 | Fluid properties that follow the computed temperature: viscosity and conductivity of water; for air also density, as an ideal gas | 4 for water, 8 for air; 6 for chip coolers | `physics/src/flow/`, `physics/src/couplings/` | Flow between a cold and a hot wall with viscosity from `water.yaml`: velocity and flow rate against the one-dimensional integral, 1e-4*. Constant properties: same answer as package 4 to 1e-8*. Air: small temperature difference gives the answer of package 8, 1e-3* | M | Right pressure drop in a cooler whose water warms up; natural convection with large temperature differences |
| 11 | Dissolved species carried by the flow, and binding at a wall: names and units over the present heat equation, a surface unknown with its own time, wall flux against time | 1.0.0 only, for straight channels with a given velocity; 4 for a computed flow; 6 for 3D | `physics/src/heat/`, a wrapper like `physics/src/moisture/` | `sensor-transport.md` section 5: flux to a strip 1 %*, balance 0.1 %*, well-mixed binding 1e-4*, binding with depletion 1 %* against a separate integral equation, then the pulse of Abadie 2019 | M | Molecules in a channel and their capture on a sensor. Called a validated photonic sensor only after Lynn 2019 is reproduced |

- Package 6 can start with `SparseLU`: the closed forms and PK-1 need nothing else.
- Packages 7, 8 and 9 do not hold up 5 and 6.
- The heated cube in 3D (CP-46) follows once packages 6 and 8 are done; the mesh study of CP-01 in package 8 fixes its limits, which are provisional until then.
- Package 10 was added on 2027-01-02, after the papers were read: four measured cases need it (paper pool, `F1`: leong1999 for air; qu2002, jung2019 and tuckerman1981 for water).
- FL-02 stays a comparison, not a gate: its table is less exact than FL-41 at Re 1000. Pipe flow alone is no gate for the axisymmetric form: it has no radial velocity.
- FL-04 in cost: 30 s at 0.01 s is 3,000 steps. At about 0.5 s per `SparseLU` factor (MEASURED at 24,664 unknowns on a busy machine) that is about 25 minutes with one factor per step (ESTIMATED; step size assumed). An old factor must serve over many steps.

### 5.2 Package 6: targets and gates
In this order. A wrong solver has to fail before a cooler is tried.

| Step | Case | Gate | What it catches | Solver |
|---|---|---|---|---|
| a | FC-02, ducts 1:1 and 4:1, flow along x, y and z in turn | Friction, Nu_H1 and Nu_T 0.5 %* | Viscous terms, hydraulic diameter, bulk temperature. **Blind to the convection term of the flow** | `SparseLU` |
| b | FC-20, Ethier-Steinman in a cube | Steady, its time derivative added as a force: velocity order at least 2.5*, 1e-3* on the finest mesh | A wrong index or sign in the 3D convection term | `SparseLU` |
| c | FC-19 as a slab, with the flow along each axis | 1e-3* | Flux between solid and water, with convection | `SparseLU` |
| d | PK-1, GH200 half channel, 6 x 6 x 20, 0.79 and 3.04 m/s, assumptions stated | Against a mesh halved in all directions where memory allows, else against three single refinements: resistance and pressure drop behind the inlet 2 %*. Balance as settled in section 3.6 | Mesh, entry region, heat in silicon. Also a case for a second solver | `SparseLU` |
| e | FL-44, cylinder in a duct | Drag 2e-3, lift 2e-2, pressure difference inside its bounds | Pressure and friction on a curved wall in 3D | 64-bit for drag, 32-bit for lift |
| f | One periodic fin cell, feng2024 | Against the last rows of a strip: 1 %* | Periodic conditions in 3D | Blocked LU |
| g | colgan2023, strip of six rows | Coefficient 96,000 / 98,000 / 104,000 W/(m^2 K) within 10 %*; then the resistance against velocity | Measured | Blocked LU |

**FL-44: unknowns (MEASURED counts, half the duct by symmetry; memory ESTIMATED).** The mesh is the plane mesh of the repo with cells of h, h/4 at the cylinder, swept over half the height.

| h (m) | Layers | Unknowns | 64-bit (GB) | 32-bit (GB) | `SparseLU` (GB) | The same plane mesh on the 2D case FL-03: drag, lift |
|---|---|---|---|---|---|---|
| 0.08 | 4 | 53,269 | 1.1 | 0.6 | 0.59 | -0.09 %, -50 % |
| 0.08 | 6 | 80,675 | 2.1 | 1.1 | 1.28, refused | the same |
| 0.06 | 6 | 112,161 | 3.2 | 1.6 | 1.94, refused | -0.01 %, -6.8 % |
| 0.04 | 6 | 179,060 | 5.7 | 2.9 | 3.57, refused | 0.00 %, -1.0 % |
| 0.04 | 8 | 239,912 | 9.5 | 4.6 | 6.16, refused | the same |

Drag should fit a 64-bit factor in 4 GB at about 112,000 unknowns. Lift needs about 180,000, which fits in 32 bits only. Both are read across from 2D, not solved in 3D: the number of layers is a guess.
A caution from the case file: the published solution on uniformly refined meshes is 0.18 % off in drag with 49,152 cells and 0.7 % with 6,144. If lift misses for want of memory, report it and keep drag and pressure as the gate.

### 5.3 A case for electro-osmosis that turns
CP-05 is a straight slit: flow and field never change direction. Add a channel with a bend: thin double layer, equal wall mobility everywhere, insulating walls, no pressure difference between the ends, no inertia.
Then u = mobility x electric field at every point (with the sign of the wall charge) and the pressure is constant. Reason: that velocity has no divergence and no Laplacian, has no component through an insulating wall, and equals the slip velocity there. It needs no reference solution. Ends: straight and far from the bend.

### 5.4 Options, each with its own decision
| Option | Size | What it adds | What it does not add |
|---|---|---|---|
| **Iterative 3D solver** | L, after an experiment of size S | All 30 rows of colgan2023 (519,000 to 1.3 million unknowns); short, wide 3D shapes above about 100,000 unknowns, such as bends, headers and inlets; finer FL-44; a 3D cavity (FB-01) | Whole coolers with every fin (91 to 360 million). Nothing for the strips and cells of package 6. No measured target that package 6 cannot reach |
| Streamlines | S to M | A tracer for arrows that exist today; useful from package 2 on. Gate: closed lines in FL-41 close | |
| Layers at walls in 2D | M | Fewer unknowns in thin boundary layers. Gate: FC-07 and FL-03, same error with fewer unknowns | |
| Glycol mixtures and other coolants | S | Real coolants; two checked sources per value | |
| Drag term for shallow channels (FC-11) | S | Thin gaps and fin fields in 2D | |
| Swirl around the axis (FC-21) | S to M | Turning lids and disks on a fixed mesh | Nothing for coolers |

**Experiment for the iterative solver**

| | |
|---|---|
| When | After package 6, and only if a wanted case does not fit a direct factor |
| Problems | (1) Strip of colgan2023, staggered fins, 6 and then 30 rows, cells of the real shape (long against wide), 1.18 m/s. (2) Duct with a 90 degree bend, Re 100 and 790. (3) Straight duct, only to find mistakes: developed flow has no convection term, so **a pass there counts for nothing** |
| Meshes | 104,000 and 267,000 unknowns against the direct answer, then at least 500,000 |
| Solver | GMRES on the Newton matrix; block triangular preconditioner; pressure by PCD, then LSC, with the existing multigrid; velocity by multigrid on the viscous part, then with a smoother that sees convection |
| Record | Iterations per Newton step, time per part, peak memory |
| Pass* | On (1) and (2): at most 60 iterations per Newton step, at most 1.3 times more per halving of h, 500,000 unknowns within 4 GB and 5 minutes on the owner's machine |
| Between* | 60 to 150 iterations: one more round on the velocity smoother. Then pass only if the time and memory limits above hold, whatever the count |
| Stop* | More than 150 iterations after PCD and LSC, or growth like 1/h, or memory not below that of the direct factor |
| If it stops | Nothing in steps 1 to 3 is lost |

## 6. Risks
| Risk | Sign | Answer |
|---|---|---|
| Newton diverges | Seen at Re 100 from Stokes | Ramp in Re and step halving in package 1 |
| No steady state exists | Cylinder flow at Re 100 sheds vortices; Newton still finds a steady solution | Say in the result that stability was not checked |
| Local mass error disturbs temperature | Heat balance open by up to 2.7 % in 2D, 1.3 % in 3D on the meshes proposed | First task of package 4 (section 3.6) |
| Thin wall layers without layered cells | Many unknowns in 2D | Option in section 5.4 |
| A strip is compared with a measurement it cannot represent | Water outside the heater in feng2024, hot spots in colgan2023, slits and manifold in every measured pressure drop | Use the strip for heat transfer only; do the rest in the conduction model |
| Side walls of pins in 3D | Layer stacks grade only along the height | Accept, or add cells in the sketch plane; decide on the periodic fin cell of package 6 |
| No outlet, pressure undetermined | Singular matrix (cavity) | `pressure-point`, and a check as in `physics/src/common/determined.ts` |
| Backflow at the outlet | Divergence in time-dependent runs | Longer outlet first, stabilised outlet later |
| 32-bit factors are needed for the finer strips and the lift of FL-44 | 64-bit takes 6 GB | Correct with GMRES in 64 bits; the peak memory gate of package 5 |
| Grad-div against the iterative solver | Velocity block becomes harder | Off in 3D |

**What would make step 3 not worth doing in a browser**
1. Only whole coolers count. A quarter of feng2024 needs about 91 million flow unknowns, one chip site of colgan2023 about 360 million. Strips and periodic cells need 16,000 to 270,000.
2. The coolers that matter run above the laminar range. The packaging atlas notes already say this of industrial pin-fin coolers at full load.
3. The blocked LU fails without row exchange on 3D strips, or its memory passes the estimate. Then only PK-1 and the lean strips remain.

A failed experiment on the iterative solver is no reason: steps 1 to 3 do not use it.

## 7. Not checked
- In 3D only the PK-1 strip was solved, with the audit's script. No staggered strip and no FL-44 was solved in 3D; their sizes are symbolic and their accuracy is read across from 2D. No iterative solver was tried.
- LU without row exchange was tried in 2D only.
- Periodic conditions add entries to the factor; the periodic cell was counted without them.
- Two of the four candidates of section 3.6 (grad-div, corrected velocity) were not tried for heat.
- The electro-osmosis case of section 5.3 is derived here, not run.
- Steadiness of the flow past staggered fins (Re 129 and 328) was assumed, with symmetry planes between the rows.
- The heat runs of section 3.5 used fixed water properties and walls at one temperature. The feng2024 and colgan2023 papers themselves were not opened, only their records.
- No speed of a blocked unsymmetric LU: it does not exist. Times assume symmetric front speeds.
- All timings come from a machine under load.
- Time-dependent, axisymmetric, buoyant and electro-osmotic flow were not tried.
- The scripts are scratch files and are not in the repo.
