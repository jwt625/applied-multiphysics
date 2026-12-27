# Values outside the solved domains, 2026-12-27

Task: heat, currents, solids and the piezoelectric solver fill nodes outside their domain with 0, so a line or point drawn by a visitor can show a false 0 K, 0 V or no displacement. Repair in the reader of fields; no change to solver output, no graded number may move.

## Where it happens

What the solvers leave at the nodes and cells outside, counted on a coarse mesh:

| Solver | Outside its domains | Models that have such cells |
|---|---|---|
| heat | T: the start value of the solve, a boundary temperature (300 K in the actuator), else 0 K | microactuator-legs-in-gas (3D, study without gas) |
| currents | V 0; E, J and Q empty | cu-tsv-rc, si-microheater-to (E, J, Q) |
| solids, also modes | u 0 | ln-fbar-2d, membrane-air, undercut-ring-modulator-disk-vibration, sic-microdisk-breathing, gaas-microdisk-om |
| piezoelectric | u 0; V empty | ln-fbar-2d, aln-plate-resonator-six-fingers, aln-stack-overtones, si-wire-on-pillar, aln-on-soi-surface-waves |
| acoustics | p, v empty | membrane-air, cylinder-array-straight-channel |
| moisture | C, w 0 | package-moisture-warpage |
| mode solver | E, H 0 | 16 models with metal or a heater beside the light |
| electrostatics | potential of the electrode, or empty where it is not known | none left |

What a visitor sees before this change:

- Line and point: 0 inside the unsolved part. In the elements beside the border the 0 mixes with the value of the wall (for a temperature: between 0 K and 300 K, with overshoot).
- Table: the same 0 as a number.
- Integral: the sum over the solved part, plus the false mix where elements share nodes. Mean: divided by the whole region, so too small. Minimum: 0.
- 2D view: unsolved domains are plain grey, right for fields of one physics; the pointer still shows 0 there, and a map of an expression of two physics draws the fill.
- 3D view: the surface, slices and level surfaces draw the fill, and the colour range starts at 0.
- Copied tables and lines, and the tools of the agent, take the values from the same reader.

## Rule

The domains come from the model: the selection of the physics the field belongs to. A point outside them has no value. A point on a shared border is read from the solved side. Integrals and means over a region that is partly outside stop with a message that names the domains. Minimum and maximum use the points that have a value. Fields of the electrostatic solver are taken as they are, because it states itself where the potential is not known.

The same rule holds in the 3D view: surface, slices and level surfaces of the solved domains only, and the colour range comes from them. The pointer says "is not solved here". The mode solver is included: metal beside the light is left out of the solve, and its map leaves it grey already.

## Second round: values of a neighbour, and time

A border point has the value of the solved side, but a region without the field must not borrow it. Every operator was tried on domains and boundaries that touch a solved domain (si-microheater-to, membrane-air, microactuator-legs-in-gas, visible-ln-mzm-oxide-gap):

| Operator | Region without the field that touches a solved one | Time on 75,354 cells, before the reader and now |
|---|---|---|
| Integral, mean over domains | message; quadrature points lie inside the cells | 174 and 205 ms |
| Integral, mean over boundaries | message; a facet with one solved side is read there | 11 and 14 ms |
| Max, min over domains | message; was the neighbour's value until this round | 14 and 15 ms |
| Max, min over boundaries | message; was the value at an end that touches a solved domain until this round | 2 and 5 ms |
| Max, min, line plot and points over an edge | message, no value; was the value at an end that touches a solved domain until this round | not timed |
| Max, min over a cut line or points | the points as a line plot shows them, so a point exactly on the border counts | 18 and 19 ms |
| Integral, mean over a line | message with the share of the length | 11 and 13 ms |
| Point, probe, table | value of the solved side on the border, else "not defined here" | 1 ms |
| Values of a map | empty at nodes that no solved cell has | 6 and 20 ms |

Ends of boundaries and edges: a field that differs from cell to cell (ewg.Ex, a slope) was read there in any solved cell that touches the node, not in the one beside the boundary. The least ewg.Ex over the lower window boundary of si-microheater-to was -5.2e-4 V/m, its own cells have -1.5e-4 V/m (mesh three times coarser, mode field in the unit of the solver). Points of boundaries and edges now carry their facet and are read in its solved cell.

On the largest model (tfln-mzm-eo, 140,368 cells, ewg.Ex): integral and mean over the whole model 350 and 461 ms (message), max and min 24 and 21 ms, over boundaries at most 6 ms, one first integral over a boundary 148 ms, line 5 to 13 ms, point 1 ms, map 24 ms.

Tables and the tools of the agent use these operators. Cause of the long times (32 s for a maximum, 1 s for a map): each point outside searched the whole neighbourhood for a solved cell. Now a point is searched only if a solved cell has all nodes of the corner, edge or face it lies on; the points found are the same to the last bit in all 29 models.

## Checked

- Shipped values: every table, line plot, marker and drawn expression of all 183 models, read before and after on the same solution (coarse mesh, first and last step for maps, parametric studies left out): none differs. 29 models have a field that is not solved everywhere. Nodal values of plain fields differ outside (0 before, empty now) and at nodes on the border, which are read from the solved side.
- With the former reader the four model tests fail (heat, currents, solid, piezoelectric).
- Local build at 1440 and 390 px: a line from the copper through the liner ends at the liner, the pointer and a probe there say so, a mean over copper and liner gives a message instead of a number, the legs without gas stand alone in 3D from 26.9 to 266 degC.

## Limits

- Lines of heat flux in the 2D view are still traced over all cells.
- A field that is constant up to rounding fills the height of a line plot with rounding noise, without tick labels. This was so before; a line that no longer crosses into the fill now shows it more often.
- A solution whose fields carry no physics name, in a study of several physics, is read as before.

## Progress

- 2026-12-27 06:29 PST: Reader, views and tests done; comparison of the affected models without a difference in what is shipped.
- 2026-12-27 06:58 PST: Type check of the repo and tests of web, post, eval and physics pass (Node 24.24.0). Plot check of 183 models: 0 errors, 0 not solved.
- 2026-12-27 07:41 PST: Second round done: extremes, edges and ends of boundaries, time of maps, wording above 99 %.
- 2026-12-27 07:58 PST: Type check, web 268, post 37, eval 151 and physics 419 tests pass; plot check of 183 models 0 errors; class A without SM-22 18 pass, 11 pending. Shipped tables, line plots, marks and drawn expressions of 183 models: none differs.
