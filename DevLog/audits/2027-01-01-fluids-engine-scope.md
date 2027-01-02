# Audit: engine scope for laminar flow

| Field | Value |
|---|---|
| Date | 2027-01-01 |
| Audited | `DevLog/research/fluids/engine-scope.md` |
| Code | commit a0a07e2d, paths relative to `packages/` |
| How | Code read at each cited line; unknowns recounted from a formula; symbolic analysis repeated with an own mesh and pattern; one cooler strip solved in 3D (flow, then heat with the solid) with an own assembly and the `SparseLU` of the repo |
| Labels | MEASURED: run for this audit. ESTIMATED: from a stated rule |

**Verdict.** The code claims and all counts hold. The choice of element holds. The order of the work packages does not: the iterative 3D solver stands in front of targets that do not need it, and several gates can pass with a wrong solver.

## 1. What changes a decision

1. **Package 12 must not wait for package 11.** PK-1 and feng2024 fit a direct factor by the note's own section 3.5, but the table lets 3D heat start only after the iterative flow solver. No package covers direct 3D flow. Insert one: "3D steady flow and heat in the solid, direct", after package 1.
2. **PK-1 does not even need the blocked LU.** MEASURED: 8,068 flow and 8,503 heat unknowns, 10 flow factors and one heat factor with today's `SparseLU`, 13 s, 0.48 GB for the whole process. The blocked LU is needed for feng2024 at the finer mesh.
3. **Package 11 and the experiment of section 5.2 can move behind a later decision.** What only package 11 reaches: the full 30-row pass of colgan2023, and cubes above about 100,000 unknowns. Six rows of colgan2023 fit a direct factor (row 15). Whole coolers fit by neither route.
4. **"2 percent" is not met with a margin.** PK-1 in 3D: the stated mesh is about 2 % high in temperature at 1 LPM and about 2.5 % at the top flow. Use 6 cells across instead of 3: 16,429 unknowns, 0.31 GB. The lean feng2024 mesh owes its 0.0 % to errors that cancel.
5. **The heat balance is the real 3D risk.** With the computed flow the heat leaving differs from the heat put in by 1.2 % (1 LPM) and 2.5 % (top flow) on the stated mesh, against a proposed gate of 0.1 %. Settle the form of the convection term, or the correction for local mass error, in package 7 and not in 3D.
6. **The measured coolers can be reached, by a strip plus the conduction model.** But they are weak tests of a flow solver (section 3). They must not be the only gate of package 12.
7. **Periodic flow conditions are missing.** "Periodic cells" are the fallback of section 5.2 and a row of section 3.5, but no package and no name in section 4.2 covers a periodic flow with a given pressure drop, or a periodic temperature that rises along the flow. Either add the package or say "a strip of five or six rows, last row used", which needs nothing new.

## 2. Claims

| No. | Claim | Verdict | Evidence | Correction |
|---|---|---|---|---|
| 1 | Shape functions tri3, tri6, quad4, tet4, tet10, hex8; no quadratic quadrilateral or hexahedron | Right | `physics/src/common/lagrange.ts:13` | Add: a 6-node prism exists as a mesh cell (`common/mesh.ts:12`, `mesh/src/solid3d.ts`), without shape functions. Layer stacks cut every prism into 3 tetrahedra |
| 2 | P2 velocity with P1 pressure can use the meshes that exist, 2D, axisymmetric, 3D tetrahedra | Right, with a gap | Corner nodes first in tri6 and tet10 | Several boxes give hex8 with linear temperature for heat; they are cut into tet10 for elasticity or for a single refined box only (`physics/src/prepare.ts:255-313`). A channel with solid walls is several boxes, so flow must ask for the cut. Name it in the new package |
| 3 | Grading along the height is not reachable from a model file | Partly wrong | True inside one layer: `stack.ts:295` passes no smallest size. But every layer takes its own `nz` or `dz` (`geom/src/spec.ts:35`) | "Not inside one layer; a channel split into several layers gives a stepped grading today" |
| 4 | `SparseLU` exchanges rows, 24 bytes per entry of L, limit 1.07 GB | Right | `heat/lu.ts:11`, `:25`, `:73`: the diagonal is kept unless it is below 0.1 of the largest entry | MEASURED: the arrays take 1.25 to 1.3 times the 24-byte figure on two strips, and both copies exist while an array grows. Treat the figure as a lower bound |
| 5 | `FixedLU` needs every pivot > 0; LDL^T symmetric with perturbed pivots; Cholesky and multigrid need positive definite; GMRES products only | Right | `semi/lu.ts:49`; `ldlt.mjs:9-17`; `amg.mjs:182`; `gmres-real.mjs:31` | None |
| 6 | "A blocked LU needs no pivoting across fronts" | Shown in 2D only | Section 3.1 ran FL-03 alone | Say "on one 2D case". Repeat on a 3D strip before package 4 is designed |
| 7 | Heat stops when the velocity creates more than 1 % of the flow | Right in place, loose in words | `heat/general.ts:362`, `:409`. The sum is divided by largest speed x volume^(1-1/dim), not by the flow through the inlet | Write "1 % of a scale". For a long strip that scale is several times the flow, so the check is milder there |
| 8 | Unsymmetric heat always takes the scalar LU | Right | `heat/general.ts:294` | None |
| 9 | No cycle of sequential couplings; one two-way coupling per physics | Right, with one exception | `driver.ts:114`, `:137`; a piezoelectric solid in a fluid joins three physics (`driver.ts:109`) | Mention the exception: it is the pattern for a third partner |
| 10 | No flow name must be settled before 1.0.0 | **Confirmed** | DevLog-109 on branch `format-1`: unused entries removed, version of the site saved, plain message for newer files; the owner agreed. Names review M5, M6: `streamline`, `mu`, `generalized-alpha` are in the list to take out | The plan is agreed, not built (steps 4 to 9 open). If 1.0.0 ships without M5 and M6, the answer changes. Link this to the 1.0.0 checklist |
| 11 | Materials: water, air, no permittivity of water, `mu` read by nothing | Right | `materials/water.yaml`, `air.yaml`, `properties.ts:35`, `:50` | None |
| 12 | Other file and line references in sections 1, 3 and 4 | Right | Every reference with a line number in physics, core, mesh, spec and materials was opened and points at the named item. Files cited without a line were only checked to exist | None |
| 13 | Unknowns in section 3.5 | Right, all ten | Own formula: 8,068; 53,487; 253,827; 123,383; 126,945; 1,335,663; 519,395 and the heat counts | The heat count includes the held inlet nodes; unimportant |
| 14 | Whole coolers: 91 and 64 million, 360 million | Right | 360 strips x 253,827 = 91.4 million; 272 x 1,335,663 = 363 million | On the lean meshes 44 and 141 million. Same conclusion |
| 15 | colgan2023 needs an iterative solver | True for all 30 rows only | MEASURED (symbolic): six rows, lean: 103,907 flow unknowns, 1.5 GB (64-bit). Six rows, 6 x 8 x 40 per row: 267,183, 6.4 GB (64-bit), 3.9 GB (32-bit) | The note's own table has the heat of the last of five rows within 5 % of the average row (0.0908 against 0.382/4). Add the row "six rows, direct: fits" |
| 16 | Direct limit: about 58,000 unknowns in 2 GB, 97,000 in 4 GB for a cube | Right | Table below | The 32-bit column uses 1.6 x 4 bytes; the rule in `memory.ts:23` is 1.3, so that column is up to 20 % high |
| 17 | PK-1: 3 x 6 x 20 gives 2 % | Borderline | Section 2.2 | Use 6 x 6 x 20 |
| 18 | feng2024: the mesh suffices for 2 % | Not shown | Plan view alone +1.7 % for 6 x 24, before the depth is added. Lean: 4 x 12 +9.3 %, 4 x 24 0.0 %, 6 x 24 +1.7 %: not a converging series | Call the lean mesh "about 2 to 4 %, ESTIMATED". The finer one needs 32-bit flow at 3.7 GB of 4 and a heat solver beyond `SparseLU`: the margin is thin |
| 19 | Errors of the pressure drop, PK-1 plan view | Too small | The reference still moves: 6,896 to 6,931 Pa between the two finest meshes, 28,783 to 29,022 at the top flow. A uniform inlet against a wall has a corner singularity | Compare from a slice behind the inlet, or state the reference as not converged |
| 20 | feng2024 pass of 3.8 mm, 0.58 m/s, Re 129; PK-1 and colgan2023 Re | Right | Recomputed | None |

### 2.1 Symbolic run
Own mesh and numbering, order and analysis of the repo, memory rule of the note. Eight runs took 4 s together; the largest run of this audit (row 15, second mesh) used 0.94 GB.

| Mesh | Unknowns | Entries of L (million), audit / note | 64-bit (GB), audit / note | 32-bit (GB), audit / note |
|---|---|---|---|---|
| cube 8 | 11,529 | 4.4 / 4.4 | 0.22 / 0.22 | 0.14 / 0.14 |
| cube 12 | 40,285 | 28.0 / 28.8 | 1.18 / 1.22 | 0.70 / 0.72 |
| cube 16 | 97,169 | 100.9 / 101.9 | 4.03 / 4.00 | 2.28 / 2.27 |
| PK-1, 3 x 6 x 20 | 8,068 | 1.8 / N/A | 0.10 / 0.10 | 0.07 / 0.07 |
| feng2024 lean, 4 x 6 x 228 | 123,383 | 38.4 / N/A | 1.75 / 1.8 | 1.17 / 1.2 |
| feng2024 cell, 6 x 8 x 48 | 53,487 | 28.6 / N/A | 1.17 / 1.17 | 0.72 / 0.72 |
| PK-1, 6 x 6 x 20 | 16,429 | 6.4 / N/A | 0.31 / N/A | 0.19 / N/A |

`SparseLU` would also admit the lean feng2024 pass (0.92 GB flow, 0.90 GB heat against 1.07). About 33 GFlop per factor; the strips here ran near 1 GFlop/s, so about half a minute per factor (ESTIMATED).

### 2.2 PK-1 strip in 3D (MEASURED)
Half channel, half fin, 100 um base, 5.5 mm, water at 35 C, silicon 148 W/(m K), uniform flux into the base. No streamline-upwind term, unlike the heat solver of the repo. Resistance: mean base temperature above the inlet, over the flux.

| Flow cells | 0.79 m/s: pressure drop (kPa) | resistance (mm2 K/W) | heat out / in | 3.04 m/s: pressure drop | resistance | heat out / in |
|---|---|---|---|---|---|---|
| **3 x 6 x 20** (the note) | 7.978 | 13.260 | 1.012 | 33.57 | 8.456 | 1.025 |
| 6 x 6 x 20 | 8.006 | 13.077 | 1.000 | 33.90 | 8.342 | 1.013 |
| 3 x 12 x 20 | 7.983 | 13.207 | 1.009 | 33.72 | 8.417 | 1.053 |
| 3 x 6 x 40 | 7.989 | 13.242 | 1.010 | 33.61 | 8.403 | 1.026 |
| 4 x 8 x 30 | 7.998 | 13.155 | 1.005 | not run | | |

- Flow out over flow in: 1 to 8 digits, as the note says for 2D. The 4 x 8 x 30 run used a less exact inlet integral (flow 0.05 % low).
- Sum of the three separate refinements: resistance -1.9 % at 0.79 m/s, -2.4 % at 3.04; pressure drop +0.6 % and +1.6 %. The refined meshes are not converged either, so the true errors are somewhat larger.
- About a third of the resistance at 0.79 m/s is the warming of the water, which no mesh gets wrong. The error of the remaining part is about 3 %.
- The cells across the channel matter most, as the note expects.
- At 3.04 m/s the mesh 3 x 12 x 20 showed a local temperature overshoot in the water. The upwind term is needed there.

## 3. Can a strip reproduce a measured target?

"One strip cannot reproduce the measured temperatures" is right for a strip alone. "Tests of the flow part stay code to code" is too strong.

| Record target | Strip + conduction model | As a test of the flow solver |
|---|---|---|
| colgan2023, apparent heat transfer coefficient 96,000 / 98,000 / 104,000 W/(m2 K) | **Yes, directly.** Six staggered rows give it; the record lists it as the quantity a flow solver has to predict | Best of all: no conduction model in between. It is the authors' value from the mean of their sensors, so about 10 % is a fair tolerance (proposed here) |
| colgan2023, eight sensor means at 32 L/min | Yes. The conduction version is ready by the record. With a computed coefficient the mean is no longer circular | Weak: 20 % error in the coefficient moves the hot spot by 0.7 to 1.1 C (one-dimensional sum); the tolerance is 2.0 C |
| colgan2023, hot-spot resistance against velocity, 11 points, 10 % | Yes: one strip per velocity | Good: tests the trend with velocity |
| feng2024, mean rise 34.6 C and 51.5 C, 15 % | Possible, with the whole 22.8 x 24 mm finned area and the water beside the heater in the conduction model | Weak: one-dimensional sum 12.1 to 13.4 mm2 K/W against 10.8 measured; the authors' own model is 14 % high. Agreement or failure says little about the flow |
| Pressure drop, both | No | Manifold and slits not described; feng2024 fins explain 2.3 of 13.5 kPa. Bound only |

Proposed order: coefficient of colgan2023, then its resistance against velocity, then the sensors, then feng2024.

## 4. Packages and gates

| Package | Problem | Correction |
|---|---|---|
| 1, axisymmetric | Pipe flow has no radial velocity. The hoop term, the radial equation and the convection term can all be wrong and the gate passes | Add FC-07 (axisymmetric stagnation flow) and FC-09 (sphere in a sphere) of `closed-forms-and-textbook.md`; FC-01 for the weight |
| 1, all | FL-03 gate leaves out the pressure difference and the recirculation length that the case holds | Use all gates of the case |
| 4 | Gate is one 2D case; the purpose is 3D | Add a 3D strip against `SparseLU` (PK-1, 16,429 unknowns), 64-bit and 32-bit. State the peak memory |
| 5 | FL-04 gate leaves out the Strouhal number (6e-4) | Add it; run FC-05 and FC-06 first, they take seconds |
| 7 | Developed channel flow has parallel streamlines: the computed velocity has no local mass error, so the known risk is not tested | Add a case with a computed flow that turns: a staggered row, heat in against heat out. Decide the limit from it; 1e-3 is not met by the plain form at the meshes of section 3.5 |
| 11 | FL-44 gate names cD only | Add cL (2 %) and the pressure difference of the case |
| 12 | Gate is a measured cooler with 15 % tolerance | First FC-02 (duct friction and Nusselt number) and FC-19 (wall with conduction), then the strip against a finer mesh, then section 3 |
| 5.2 experiment | Straight ducts only. In developed duct flow the convection term vanishes, cells are cubes, and there is no fin tip. A pass would not carry over to long cells between staggered fins | Add a strip with staggered fins and cells of the real shape. Name what happens between 60 and 150 iterations; now neither pass nor stop |

Proposed order: 1, 2, 7 (with the turning case), new 3D direct package (PK-1 with `SparseLU`), 4, then feng2024 and six rows of colgan2023, then decide on 3 and 11. Packages 5, 6, 8, 9, 10 and 13 are not affected.

## 5. Not checked
- The FL-03 trials of the note (its sections 2.2 and 3.1) and its plan view runs were not repeated; the scripts were read. Published iteration counts (arXiv) were not opened: no network.
- No staggered strip was solved in 3D; rows 15 and 18 rest on the 2D table of the note and on symbolic runs.
- Whether FL-44 fits a direct factor at 2e-3 was not counted.
- Steady flow between staggered fins at Re 129 to 328 stays an assumption.
- The papers were not opened, only their records.
