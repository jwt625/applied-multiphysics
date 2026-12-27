# DevLog-072: solids and meshing (chunk 4, lane 4)

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | in progress |
| Owns | `packages/geom/**`, `packages/mesh/**`, `packages/physics/src/{elastic,coupled}/**`, `validation/solids/**`, new tests and models |
| Base | 5b59c0b |

## 1. Scope, in order of use for paper runs

- [x] A. direction-dependent elasticity with crystal orientation; rollers along a normal; reaction forces
- [x] B. box grids: cell size along z, edge grading, nested levels
- [x] C. edges on layer stacks; displacement as an expression; NAFEMS LE10 model (FV52 stays pending, see section 4)
- [x] D. names of vibration modes; example model; contract text

## 2. Equations

**Stiffness.** Voigt order xx, yy, zz, yz, xz, xy with engineering shear strains; C in the crystal frame, turned with R (columns = crystal axes in the model frame): c'_ijkl = R_ia R_jb R_kc R_ld c_abcd. Orientation per material in the physics settings: `crystals: [{material, x: [1,1,0], z: [0,0,1]}]`, two of the model axes given as directions in the Cartesian axes of the tensor (for cubic crystals the usual direction indices), or the existing form cut / propagation / rotation.

| Model | Stress and strain | Condition |
|---|---|---|
| 3D | sigma = C (eps - e0 m), m = (1,1,1,0,0,0) | none |
| plane strain | rows and columns xx, yy, xy of C; the stress-free strain also acts along z: beta_I = C_I1 + C_I2 + C_I3; sigma_zz from row zz | C couples in-plane strain to neither yz nor xz, else the section would warp: stop |
| plane stress | D = inverse of the xx, yy, xy block of the compliance S = C^-1; beta = D (1,1,0) | none |
| axisymmetric | (r, z, phi, rz) from the frame (x = r, y = phi, z = axis) | C unchanged by any turn about the axis, else stop |

C must be positive definite, else stop. A material enters with its tensor when it is listed in `crystals` or when the model itself gives C. A library crystal that is not listed stays isotropic with E and nu, and a note says so.

**Roller along n.** u . n = 0 on every node of the boundary. At nodes with such a condition the displacement is expressed in an orthonormal frame Q whose first directions span all held directions of that node; K' = Q_a^T K_ab Q_b, F' = Q_a^T F_a. n: the coordinate axis as before; the normal of a flat oblique boundary; or `normal` in the settings. Curved boundary without `normal`: stop.

**Reaction forces.** r = K u - F over all nodes with the unconstrained matrix, F with loads and stress-free strain. The force of the support on the body, per condition; at a node held by several conditions r is split along the held directions. Switched on with `reactions: true`; scalars `Rx_<condition>` etc., and the total. 2D per unit thickness (times `thickness` when given), axisymmetric: axial force over the full circle.

**Box grids.** Per axis, target size h(x) = smallest of the plain cell sizes p (inside the plain cell and within p of it) and the source sizes h_i (within h_i of a refined face, or inside a refined box), each growing away from there by g = min(`size.grading`, ln 1.3) per length; n = ceil(integral dx / h) cells between two box planes, placed at equal parts of the integral. No new cell is then larger than a plain cell that it overlaps, and neighbours differ by at most 1.3; across a box plane the size at the plane is lowered until they do. An axis without an active source keeps the plain planes. Levels: every interval halved.

**Edges of a layer stack.** `edg:<2D boundary>.<layer>.bottom|top` and `edg:<2D point>.<layer>`, names built like the caps and points. Segments in `Mesh.edges`, refined with the cells.

**Mode names.** Along the longest axis of inertia the displacement is fitted per slice by a rigid motion of the slice (mass weighted). Shares of the kinetic energy: axial shift = lengthwise, sideways shift and tilt = bending, turn about the axis = twisting, remainder = deformation of the cross-section. Flat bodies: share of the motion normal to the plate.

## 3. Tests and tolerances, fixed before the first run

| Test | Reference | Tolerance |
|---|---|---|
| bar pulled along [100], [110], [111], [123] | E = 1 / S'11 and transverse strains from the closed cubic formula | 1e-9 (the exact field is linear) |
| isotropic C against E, nu; 3D, plane strain, plane stress, axisymmetric | the isotropic path | 1e-10 |
| plane stress with C turned 30 degrees | closed off-axis modulus | 1e-9 |
| guided waves in a (001) silicon plate along [100] and [110] | through-thickness collocation, own Python code, checked against the Rayleigh-Lamb equation | 1e-4 at the finest of 3 levels, order > 3 |
| body turned by 30 degrees on oblique rollers | the same body unturned | 1e-9 |
| sum of reactions + sum of loads | 0 | 1e-9 of the load (direct solver), 1e-6 (iterative) |
| SM-05, SM-22 | case files | 5e-3, 1e-2 |
| hash and tag hash of every existing model (369 entries at two mesh factors) | before the lane | equal |
| graded box: conforming, volume, nested | exact | 1e-12 |
| condenser with graded edges | uniform fine grid | listed with the result |

## 4. Progress

- 2026-12-26 23:33 PST: Read code, wrote baseline mesh hashes of all models (369 entries, 0 errors). Plan above written before code.
- 2026-12-26 23:47 PST: Part A done. Reference `validation/solids/plate_waves.py`: spectral Galerkin over the thickness (24 terms), partial waves and Rayleigh-Lamb agree to 3e-11. Plate waves of 10 modes: largest error 3.7e-5 along [100] and 4.1e-5 along [110] at the finest of 3 levels, order 3.9 (limit 1e-4, order > 3). Closed forms, isotropic limit, turned body and reactions pass within the limits of section 3 (`packages/physics/test/solids-anisotropic.test.ts`, 2 s). 37 elastic models solved before and after the change at mesh factor 2: fields, scalars and steps bitwise equal.
- Decisions: the plane-wave reference uses Galerkin instead of collocation (same role, symmetric matrices). `refuseUnusedStiffness` now guards only the acoustic-structure run; the test that expected an error for a stated C now expects a solution with a note.
- Limits: stress-free strain equal in all directions; coupled studies refuse `crystals` in the elastic physics, `reactions` and oblique rollers; reaction at a node shared by several supports is split along their directions, earlier conditions first.
- 2026-12-26 23:56 PST: Part B done. Condenser with an open electrode edge against its conformal map (`packages/physics/test/solids-box-grid.test.ts`): graded grid 280 cells 0.25 %, its nested level 2240 cells 0.11 %; uniform grid 8000 cells 0.84 %, 64000 cells 0.42 %. The conformal map replaced the uniform fine grid as reference. Grids stay hex8 where they were (heat, electrostatics on box lists, a later wave solver); elasticity and single boxes with second-order elements get tetrahedra.
- Limit: a refined face refines the whole plane through the grid (tensor-product grid).
- 2026-12-27 00:19 PST: Correction after the independent audit of part A. The property `compliance` was ignored by coupled studies when E and nu were given too. Piezoelectric runs now use its inverse, turned by the orientation of the coupling (uniform strain of a cube, 1e-9); acoustic-structure and optomechanical runs stop. A coupled run that uses a tensor while the model also gives E or nu says so. All other readers of E and nu searched: plain, modal and axisymmetric elasticity already use the tensor. A roller and a non-zero displacement along the same axis at the same node now stop; before, the displacement won without a message. Not changed: `fixed` together with a non-zero displacement at the same node still follows the displacement.
- 2026-12-27 00:37 PST: Correction after the independent audit of part B. A refinement dropped the neighbour ratio of 1.3 that the plain grid has along x and y, so it could make the grid coarser away from the refined face (electrode 0.02 m wide on 1 m: 12 cells along x fell to 5). Now the plain grid limits the cell sizes everywhere; test over 40 random sets of boxes and all three directions (`box-graded.test.ts`). The ratio of 1.3 now also holds along z when a refinement acts there. New figures of the condenser, in place of those above: 396 cells 0.20 %, their halving 3168 cells 0.09 %; the uniform grids are unchanged (8000 cells 0.84 %, 64000 cells 0.42 %). A `size.grading` above 0.3 gives a note; the first cell at a face is not larger than `h`.
- 2026-12-27 00:22 PST: Part C, edges of layer stacks. Rims, vertical lines and circles are found at every level (`solids-edges.test.ts`); force along a loaded edge equals the load to 1e-9. NAFEMS LE10 (SM-22) passes: -5.635, -5.493, -5.423 MPa at three levels, extrapolated about -5.355 against -5.38 MPa, limit 1 %. The approach is slow and of first order because the edge that carries the plate is a line support.
- Thick square plate (SM-05) stays pending. With the support on the lower edges, as its source states it, mode 4 is 44.83, 43.61 and 43.11 Hz at three levels against 45.897 Hz: a line cannot hold a 3D solid, the frequency keeps falling. Separate check, not the benchmark: the same plate held along its side faces against exact 3D frequencies (`square_plate` in `validation/solids/plate_waves.py`), 8 modes within 4.1e-3 (first limit guess 2e-3 at a coarser mesh, now 5e-3 with 2 m cells).
- The engine now says when a support on edges or points of a 3D solid carries load, and in every eigenfrequency study with such a support. Stops against rigid motion that carry nothing stay silent.
- Mode names: free bar 1 x 0.1 x 0.06 m, lengthwise 2498.7 Hz against 2500, twisting 1265.5 Hz against 1262.1 of rod theory, first bending 304.5 and 496.7 Hz, 1.3 and 3.4 % below the thin-beam formula, as shear lowers it. Example `silicon-cantilever-vibration`: first frequency 688.46 kHz at the finer mesh, between narrow-beam (687.94) and wide-plate (689.29) theory with the Young modulus along [110].
- Limits: edges only in layer stacks; local mesh size at points of the 2D sketch of a stack is not possible; mode names are a reading aid from shares of the kinetic energy, no result depends on them.
- 2026-12-27 00:44 PST: Displacement `uz` beside `ux` was dropped in axisymmetric and 2D elasticity, also in coupled runs (found by a blind run). It is now the axial component in axisymmetry and stops in 2D; a third load component that is not zero stops too. Support forces already used `Rz`. Search of all models, cases and kept run inputs for a `uz` or a third load component in a model that is not 3D: none, so no published result is affected.
- 2026-12-27 01:13 PST: Corrections after the independent audit of part C.
  - Supports on lines are now also named in piezoelectric runs (stationary and eigenfrequency), in acoustic-structure runs, and when one condition holds a face and an edge. An edge of a face that is itself held stays silent. Optomechanical runs are axisymmetric and have no such supports.
  - Mode names were wrong for a tuning fork and for a strip clamped along its long side. Names are now given only where shape and support prove them: the whole surface lies on one box or one round or elliptic bar or disc, one material, bars free or held at their ends, plates free or held at their edge, at least 90 % of the kinetic energy in one kind of motion (plates: 80 % shared by the whole thickness). All other modes have only number and frequency. Test bodies without names: tuning fork, strip, ridge and slab clamped at the bottom, L beam, two beams, paddle, bar of two materials.
  - `nafems-le10` has its comparison row: -5.635 against -5.38 MPa on the opening mesh, outside the limit of 1 % there, so card and workbench say that the result needs refined meshes. The browser smoke now evaluates probes in 3D models, which it skipped before.
  - Limit: a layered body of one material gets no names, since its inner boundaries are not told apart from slits.
  - Checks: tests geom 58, mesh 34, spec 66, eval 138, agent 79, physics 385, web 239, no failure; type checks pass; 369 mesh hashes, 37 elastic and 9 coupled models bitwise equal to part C or its baseline (01:25 PST).
- 2026-12-27 01:52 PST: Second correction of part C. A 2D cantilever of 1 mm x 100 nm had 0 Hz and the name "rigid motion"; the fault is in the frequencies, not in the names, and is described in DevLog-033 section 7. With that fix carried over, oblique rollers included, the names follow (`bending`, 81.0 Hz against 80.8). The law of a crystal in plane strain builds its record in a function without a loop, because some versions of V8 mix up numbers of records made behind a loop.
  - Checks on Node 24.24.0: spec 66, physics 391, eval 138, web 239, no failure; type checks pass. Results equal bit for bit to the state before, on the same Node version (02:13 PST).
