# Flax laminate that bends with humidity, curvature at six water contents

M. Peron, A. Celino, F. Jacquemin, A. Le Duigou, Composites Part A 134, 105896 (2020), doi 10.1016/j.compositesa.2020.105896

**4 of 6 graded targets are within the limit.** The simple formula is within it for 4 of 6. Frozen 2026-12-27T02:55:20-08:00; key opened 2026-12-27T02:59:18-08:00.

The sign and the order of all six curvatures come out right; the four states from dry to 70 % humidity are within the limit, 90 % humidity and water are misses, both too strongly bent. A layered-beam formula gives the same six numbers to five digits, so this paper tests the given moduli and free strains, not the solver. The curve against time and the second laminate were not attempted.

## Measured against simulated
| Target | Unit | Reference | Kind | Simulated | Error, % | Limit | Result | Simple formula | Its error, % |
|---|---|---|---|---|---|---|---|---|---|
| Curvature, 0 % humidity (dry) | 1/mm | -0.0266 | measured | -0.029405 | -10.54 | 15 % or 0.004 1/mm | pass | -0.029405 | -10.54 |
| Curvature, 10 % humidity | 1/mm | -0.023 | measured | -0.021408 | +6.92 | 15 % or 0.004 1/mm | pass | -0.021408 | +6.92 |
| Curvature, 30 % humidity | 1/mm | -0.0199 | measured | -0.01712 | +13.97 | 15 % or 0.004 1/mm | pass | -0.01712 | +13.97 |
| Curvature, 70 % humidity | 1/mm | 0.0212 | measured | 0.023845 | +12.48 | 15 % or 0.004 1/mm | pass | 0.023845 | +12.48 |
| Curvature, 90 % humidity | 1/mm | 0.0476 | measured | 0.063162 | +32.69 | 15 % or 0.004 1/mm | miss | 0.063162 | +32.69 |
| Curvature, in water | 1/mm | 0.0701 | measured | 0.085347 | +21.75 | 15 % or 0.004 1/mm | miss | 0.085347 | +21.75 |
| Curvature, 30 % humidity, water content 2.4 % as plotted in Fig. 3b | 1/mm |  |  | -0.017133 |  |  | reported |  |  |
| Curvature in water, uniform content of 21.7 % after 350 min | 1/mm |  |  | 0.075569 |  |  | reported |  |  |

Simple formula: Two-layer beam (Timoshenko 1925) with the moduli along the strip; no width, no shear, no ends. It is the same mechanics as the section solved here.


Uncertainty of the reference: Curvature, in water: figure_read +/-0.0006; the paper states no measuring error.

## Known answers
| Test | Unit | Exact | Simulated | Error, % | Limit |
|---|---|---|---|---|---|
| two layers, Timoshenko 1925, other sizes and moduli | 1/mm | 0.006388881 | 0.006388881 | -1.6e-7 | 0.1 % |
| two layers, one ply 40 times stiffer, free strains of opposite sign | 1/mm | 0.009228968 | 0.009228968 | -6.1e-7 | 0.1 % |

## Mesh
| Target | Unit | Values at element size 2, 1, 0.5 | Last change | Accepted | Order | Extrapolated |
|---|---|---|---|---|---|---|
| k0 | 1/mm | -0.02940464, -0.02940464, -0.02940464 | -9.5e-6 % | 0.2 % |  |  |
| k10 | 1/mm | -0.02140754, -0.02140754, -0.02140754 | -9.4e-6 % | 0.2 % |  |  |
| k30 | 1/mm | -0.01712022, -0.01712022, -0.01712022 | -5.6e-6 % | 0.2 % | 0.76 | -0.01712022 |
| k70 | 1/mm | 0.02384473, 0.02384473, 0.02384473 | -3.5e-6 % | 0.2 % |  |  |
| k90 | 1/mm | 0.06316161, 0.06316162, 0.06316162 | +1.6e-6 % | 0.2 % | 1.3 | 0.06316162 |
| kw | 1/mm | 0.08534716, 0.08534716, 0.08534716 | +6.7e-6 % | 0.2 % |  |  |
| k30_c24 | 1/mm | -0.01713261, -0.01713261, -0.01713261 | +4.8e-6 % | 0.2 % |  |  |
| kw_part | 1/mm | 0.07556858, 0.07556858, 0.07556857 | -8.5e-6 % | 0.2 % | 1.5 | 0.07556857 |

## What the result depends on
| Change | k0, % | k10, % | k30, % | k70, % | k90, % | kw, % |
|---|---|---|---|---|---|---|
| nuT = 0.3 | +1.6e-5 | +1.6e-5 | -2.5e-6 | -8.9e-6 | -2.6e-6 | +6.7e-7 |
| nuT = 0.5 | +1.2e-5 | +2.1e-6 | -5.4e-6 | +8.1e-6 | -1.0e-6 | -5.4e-6 |
| t0 = 0.07[mm] | -1.16 | -0.96 | -0.85 | -0.67 | -0.74 | -1.25 |
| t0 = 0.08[mm] | +0.48 | +0.38 | +0.32 | +0.23 | +0.27 | +0.52 |
| dT = -0.02 | +2.17 | +3.01 | +3.77 | -2.72 | -1.03 | -0.75 |
| dT = 0.02 | -2.17 | -3.01 | -3.77 | +2.72 | +1.03 | +0.75 |
| dL = -0.02 | -2.17 | -3.01 | -3.77 | +2.72 | +1.03 | +0.75 |
| dL = 0.02 | +2.17 | +3.01 | +3.77 | -2.72 | -1.03 | -0.75 |
| L = 50 | +3.6e-6 | +1.0e-5 | +6.2e-6 | +1.5e-6 | -4.5e-6 | -5.0e-6 |
| L = 100 | -6.9e-5 | -4.4e-5 | -3.4e-5 | +2.6e-6 | +4.1e-5 | -1.3e-5 |
| width kept straight (plane strain) | -6.07 | -4.94 | -3.96 | -0.46 | -1.88 | -3.75 |

## Assumed
- No measured value of this paper is remembered by the runner.
- Free strain of each ply = value of the state minus the value at 50 % humidity; moduli at the content of the state, no history.
- Curvature from a circle through the middle line in the small-displacement limit in which the equations are solved. At these bending angles a circle through the linearly displaced points would be wrong.
- Six equal plies; Poisson ratio across the fibres 0.4; shear across the fibres E/(2 (1 + nu)).
- Plane strain change; the free strain is entered so that the strain along the strip of a ply held in width is right although its free strains along the strip and along the width differ.
- Content after 350 min in water is 70 % of 31.1 %, from D = 9.6e-7 mm^2/s, 0.46 mm, both faces (series solution of a plate), taken as uniform; free strains at that content interpolated between 9.36 and 31.1 %. An estimate, not graded.

## To note
- Blind: setup, limits and results were frozen before the key was in the working copy. The runner remembered no value of this paper.
- Misses: 90 % humidity (+0.0156 1/mm, 33 %; accepted 0.0071) and water (+0.0152 1/mm, 22 %; accepted 0.0105). Neither mesh, strip length nor solver explains them: two known cases and a separate layer-by-layer sum agree. The stated ranges of ply thickness, free strain and width condition move 90 % humidity by at most 2.7 % each.
- Thoughts written after the comparison, not tested, cause open:
  - Water: if the strip was not saturated after 350 min, the frozen side run with 21.7 % water gives 0.0756 1/mm, 8 % above the measured value. That run was made before the key, but as a report-only estimate; it does not turn the miss into a pass. Whether this strip had the same thickness as the others is not known.
  - 90 % humidity: with the printed diffusion coefficient the strip is almost saturated at 1440 min (0.0619 1/mm instead of 0.0632), so missing water uptake explains it only if uptake from air is slower than from water. The ratio of the moduli is near the value that gives the strongest bending, so an error in the moduli can lower the curvature, but only a large one. The curvature is proportional to the free strain difference; it would have to be about a quarter smaller.
  - Creep or lasting deformation of the wet plies under the swelling stress would also lower the curvature; the model is elastic.
- Bending is large (in water nearly a full circle over 70 mm); the curvature of a long strip in pure bending is still that of the small-displacement solution, apart from corrections of the order of the free strain.

## Gaps
- Paper-specific code `hook.ts` (extract k0, extract k10, extract k30, extract k70, extract k90, extract kw, extract k30_c24, extract kw_part): no extraction fits a circle or a parabola to a displaced line; the hook fits the curvature of the middle line
- Free strain is equal in all directions of one material. Negative swelling coefficients are accepted. A strip held in width needs a free strain converted by hand.
- A plain number given in a setup for a parameter that the model defines by an expression has no unit; the message then names the geometry entries that use it, not the parameter.
- Rows for ENGINE-FEEDBACK.md are left to the coordinator, because runners do not open that file.
- Engine note: mesh: level 1 = 1 nested uniform refinement(s) of the hFactor = 1 mesh
- Engine note: moisture 'mo': w0 is not used in a steady study
- Engine note: material 'Along': direction-dependent stiffness from the model, with the axes of the tensor along the model axes. List the material under crystals in the settings of physics 'solid' to turn it
- Engine note: material 'Across': direction-dependent stiffness from the model, with the axes of the tensor along the model axes. List the material under crystals in the settings of physics 'solid' to turn it
- Engine note: mesh: hFactor 2 is not a power of 1/2 (or no nested refinement for this cell type): re-meshed with scaled sizes, levels are not nested

## Run
| Step | Solves | Solve time, s | Peak memory, MB | Finished |
|---|---|---|---|---|
| run | 8 | 16 | 644 | 2026-12-27T02:55:37-08:00 |
| converge | 24 | 26.1 | 644 | 2026-12-27T02:55:50-08:00 |
| vary | 72 | 142.8 | 767 | 2026-12-27T02:58:10-08:00 |

Engine @amp/physics 0.0.1, commit 7550537, source 3f57b9bc9396, Node v24.24.0. Repeat: `node packages/eval/src/repro/cli.ts DevLog/research/paper-pool/runs/peron2020/setup.yaml run` with the inputs in `attempt-1/inputs`.
