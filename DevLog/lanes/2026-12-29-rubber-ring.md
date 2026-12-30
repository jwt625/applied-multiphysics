# Rubber ring pressed into a groove: large deformation, rubber law, contact with friction

Branch `rubber-ring`. Started 2026-12-29 21:53 PST. Target 99 of DevLog-085. Plan written 21:56 PST, before any code.

## What the engine has
- `elastic` is linear (small strain); no large deformation, no rubber law, no contact. Stationary studies give one state; a parametric study solves every point alone, so it cannot carry the history that friction needs.
- To use: P2 triangles, block patterns, sparse LDL^T, GMRES with a preconditioner, curves of the iterations, `param` steps with a unit (single values named `<name>_<step>` are read per step already), deformation of plots at true scale.
- Geometry and mesh take a circle that touches its walls in single points (tried: three points, edge split there, no warning).

## Design
1. New physics type `hyperelastic` with files of its own (`packages/physics/src/rubber/`). `elastic` is not touched, so linear results cannot move.
2. Formulation: total Lagrangian, plane strain, first Piola-Kirchhoff stress. Mooney-Rivlin with isochoric invariants, W = C10 (J^(-2/3) I1 - 3) + C01 (J^(-4/3) I2 - 3) + K/2 (J - 1)^2.
3. Locking: displacement P2 plus a cubic bubble, pressure linear and discontinuous per cell (Crouzeix-Raviart pair, stable), term p (J - 1) - p^2/(2K). Bubble and pressure are eliminated per cell; unknowns are the displacements at the mesh nodes, the matrix has the pattern of linear elasticity.
4. Contact: nodes of the deformable edge against rigid walls. A wall is a set of boundaries of a body that is not part of the physics; each line facet is a straight piece or, through its three nodes, an exact arc, so distance, normal and curvature are exact. Weights of the three-point rule on the edge (1/6, 2/3, 1/6), so a constant pressure on a flat wall is met exactly. Normal pressure: penalty with augmentation (Uzawa) until the change of the contact force is below 1e-4 of the force.
5. Friction: Coulomb, stick and slip by return mapping on the arc length along the wall, history from the last accepted step, same penalty and augmentation. Tangent consistent; its unsymmetric part (slip) goes through GMRES with the symmetric factor as preconditioner.
6. Load path: `path: {param, values}` in the stationary study. The parameter takes the values one after the other in one solve; wall movement and prescribed displacements read it. Newton with line search; a step that fails is halved, down to 1/64; two good ones in a row double it.
7. Rigid motion before contact holds the body: a very soft spring to the last accepted state (its share of the forces is checked and told).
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
