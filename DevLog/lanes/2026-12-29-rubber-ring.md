# Rubber ring pressed into a groove: large deformation, rubber law, contact with friction

Branch `rubber-ring`. Started 2026-12-29 21:53 PST. Target 99 of DevLog-085. Plan written 21:56 PST, before any code.

## What the engine has
- `elastic` is linear (small strain); no large deformation, no rubber law, no contact. Stationary studies give one state; a parametric study solves every point alone, so it cannot carry the history that friction needs.
- To use: P2 triangles, block patterns, sparse LDL^T, GMRES with a preconditioner, curves of the iterations, `param` steps with a unit (single values named `<name>_<step>` are read per step already), deformation of plots at true scale.
- Geometry and mesh take a circle that touches its walls in single points in some positions only; in the model it failed ("interface segments could not be recovered"). Ring and walls are therefore drawn 0.1 mm apart and the setting `start` closes the gap.

## Design
1. New physics type `hyperelastic` with files of its own (`packages/physics/src/rubber/`). `elastic` is not touched, so linear results cannot move.
2. Formulation: total Lagrangian, plane strain, first Piola-Kirchhoff stress. Mooney-Rivlin with isochoric invariants, W = C10 (J^(-2/3) I1 - 3) + C01 (J^(-4/3) I2 - 3) + K/2 (J - 1)^2.
3. Locking: displacement P2 plus a cubic bubble, pressure linear and discontinuous per cell (Crouzeix-Raviart pair, stable), term p (J - 1) - p^2/(2K). Bubble and pressure are eliminated per cell; unknowns are the displacements at the mesh nodes, the matrix has the pattern of linear elasticity.
4. Contact: nodes of the deformable edge against rigid walls. A wall is a set of boundaries of a body that is not part of the physics; each line facet is a straight piece or, through its three nodes, an exact arc, so distance, normal and curvature are exact. Weights of the three-point rule on the edge (1/6, 2/3, 1/6), so a constant pressure on a flat wall is met exactly. Normal pressure: penalty with augmentation (Uzawa) until the change of the contact force is below 1e-4 of the force.
5. Friction: Coulomb, stick and slip by return mapping on the arc length along the wall, history from the last accepted step, same penalty and augmentation. Tangent consistent; its unsymmetric part (slip) goes through GMRES with the symmetric factor as preconditioner.
6. Load path: `path: {param, values}` in the stationary study. The parameter takes the values one after the other in one solve; wall movement and prescribed displacements read it. Newton with line search; a step that fails is halved, down to 1/64; two good ones in a row double it.
7. Rigid motion before contact: a very soft spring (1e-5 of the shear modulus) that is centred again at every correction of the contact forces, until its share of the forces is below 1e-8.
8. Results per step: u, Cauchy stresses, von Mises, mean pressure, contact pressure and friction along the edge; force of each wall, contact width, largest pressure.

## Format
- physics `hyperelastic`: settings model (plane-strain), thickness (optional).
- conditions: `contact` (wall, move, friction), `fixed`, `roller`, `displacement`, `free`.
- material properties `C10`, `C01`, `bulk_modulus`.
- study `stationary`: `path`. A physics that does not read it refuses the study.

## Tests against closed forms
Law: uniaxial, equibiaxial, simple shear, tangent by finite differences. Solver: plane-strain tension, quadratic Newton, thick-walled cylinder, constant pressure on a flat wall, no locking at K/G 100 to 10^5, line contact of a cylinder (Hertz), stick and slip of a pressed block.

## Left out
Contact between two deformable bodies, axisymmetric and 3D rubber, sharp inner corners of a wall within one condition (a rounded corner or two conditions), follower pressure loads, viscosity, inertia.

## Log
- 22:57 PST. Engine: law, cells, walls, contact, path. Findings on the way:
  - Eliminating bubble and pressure with pivots of mixed units (Pa and 1) at millimetre size made the matrix unsymmetric by 1e-4, and a ring without friction did not converge. Symmetric scaling before the elimination: 2e-16.
  - A pressure read from nodal reactions at the corners of a curved edge is wrong; the cylinder test uses the work of the nodal forces.
  - A tolerance for "just touching" in every iteration gave a cycle of two states at 3.5e-8; it now holds for the first iteration of a load only.
- Tests against closed forms (`rubber.test.ts`, `rubber-model.test.ts`), limits: law 1e-12; tangent 1e-6; stretched sheet 1e-6 with quadratic Newton; thick-walled cylinder 4e-3 on 4 x 6 squares, the same at K/G 1e3 and 1e5; pressed plate, pressure 2e-5; sliding block 1e-6. Round bar between plates (Hertz, no friction, travel 0.5 to 2 % of the radius): approach within 0.4 %, largest pressure within 2 %, half width within one cell.
- Model `rubber-ring-in-groove`, friction 0.3, travel 0.2 mm. Five meshes (inside 0.1 and 0.05 mm, surface 0.06 to 0.0075 mm): force on the lid 600.92 to 601.13 N/m, friction force 89.78 to 89.98 N/m, largest pressure 1.0719 to 1.0721 MPa. From 0.05 mm on the published mesh is within 0.2 % for the force, 0.4 % for the friction force and 0.4 % for the pressure. Below 0.03 mm the contact is a few cells wide: up to 0.7 %, 7 % and 2 %; the first step (0.001 mm) up to 13 %.
- Contact width: read from nodes, plus or minus one node distance (0.015 mm). Single points of the surface pressure scatter by up to 2 % because the mesher splits part of the cells on the circle in halves.
- Steps halved: 0.01 % (force), 0.08 % (friction force). Bulk modulus 1.7 GPa: +1.3 % and +2.9 %. No friction: 537.9 N/m. Gap in the drawing 0.05 instead of 0.1 mm: no change beyond the mesh.
- In the page: 18 s, 0.4 GB (renderer process, sampled twice a second), 6234 triangles, 19 128 unknowns, 21 steps. All five plots and the convergence curve looked at.
- Not done: contact of two soft bodies, axisymmetric and 3D rubber, self contact, mesh study above 0.2 mm of travel.
- 23:09 PST. Complete suite: 304 files, 1985 tests, one failure (four records without the prefix for shared numbers), repaired and that test repeated, not the whole suite. Web tests 524 pass, `pnpm check` 0, daily regression 11 papers, none moved, browser smoke of the model passes, card picture equal to the first plot. The build is frozen for the comparison, not compared.
- 23:20 PST. Slider for the travel had no effect, because the path of the study sets `travel`. New parameter `press` (0.05 to 0.4 mm) is the last step of the path. Solved: 0.05 mm 100.1 N/m, 0.1 mm 238.0 N/m, 0.2 mm 601.0 N/m (unchanged), 0.4 mm 1743.6 N/m, 0.4 mm with friction 0.6 1833.6 N/m; steps half as long to 0.4 mm: 1743.1 N/m. No mesh study above 0.2 mm.
