# Fan probe from a metal guide to a line on a chip: two faults corrected

Model: `sims/fan-probe-guide-to-chip-line.yaml`. Branch `fan-probe-fixed`.

## Faults
1. The wall condition named numbered side pieces (`bnd:hole.right.<layer>#2`). In the layers of the chip that piece covers more than meant: metal closed half of the opening for the chip in the guide wall.
2. The fan ended in a point where it meets the strip. The strip keeps its full width of 0.15 mm down to the fan.

## Plan
- [x] The guide outline becomes a polygon with a side of its own for each part of the slotted wall: below the chip, over the chip width, above the chip. No `#n` names.
- [x] The fan outline gets the strip width at its foot.
- [x] Picture of the mesh and of the metal faces before solving; table of area, box and neighbours of each face.
- [x] Mesh series, one direction at a time; second build frozen; new numbers in description, assumptions, sweep, card picture.
- [x] Same table for the other models with numbered face names.
- [x] Proposal for a warning on walls between two solved regions.

## Log
- 2026-12-28 16:30: numbered face names of eight models checked by length or area, box and the regions on both sides: car-radar-echo, chip-warpage-2d, hot-arm-actuator, coax-to-round-flat-guide, drilled-cavity, ln-plate-in-water, loop-gap-resonator, tethered-silicon-block. Every selected piece is the one meant. In the five wave models no wall lies between two solved regions, and every outside face of the solved regions has a condition (in car-radar-echo except the outer ends of the absorbing layer).
- 2026-12-28 17:08: corrected. The guide is a polygon, its sides are e0 end wall, e1, e2 (over the chip), e3, e4 port, e5; at the foot of the fan the edge belongs to the fan, so the wall over the strip is named by strip.left. The sum of the areas found this: the wall has to be 67.54 mm2 and the piece over the strip in the opening 0.28 mm2; without strip.left 0.29 and 0.04 mm2 were missing. Drawn before the first solve: opening free over the full chip width, strip at full width down to the fan.
- Mesh: with the opening really open, the field at its rim decides. Cells of 0.05 mm drawn (stretched six times along the line) at the gaps only gave S21 -5.89 dB; with cells of 0.07, 0.05, 0.025 and 0.0125 mm at the opening it is -6.70, -6.67, -6.72 and -6.80 dB. New size `h_slot` 0.07 mm. Refining other sizes alone did not show this as clearly; gap cells or the stretch factor moved S21 by 0.34 and 0.38 dB, the rest by 0.06 dB or less.
- Published mesh: 131 000 unknowns, 8 s, 1.6 GB. S11 -1.41 dB at -13.6 deg, S21 -6.66 dB at -92.4 deg, 5.8 % leaves through the slot. Mesh with 244 000 unknowns: -1.38 dB, -13.9 deg, -6.77 dB, -91.7 deg, 5.9 %. Seven single changes stay within these differences or below 0.09 dB in S21. Box 3 mm instead of 2.5: 0.07 dB.
- End wall (mm: line / back / slot): 0.6: 0.49 / 0.40 / 0.10; 0.8: 0.60 / 0.25 / 0.14; 1.0: 0.64 / 0.20 / 0.16; 1.2: 0.60 / 0.24 / 0.15; 1.4: 0.46 / 0.42 / 0.12; 1.6: 0.22 / 0.72 / 0.06; 1.8: 0.02 / 0.98 / 0.01; 2.0: 0.05 / 0.93 / 0.02. Below 0.5 mm the end wall would cut the fan.
- Metal in the slot over the strip: 4.3 % still reach the line (4.6 % on a finer mesh), on the underside of the strip through the open lower half.
- The same state in a mesh series, because the comparison is made with it: S21 -13.66 dB on the published mesh, -13.17 dB with 243 000 unknowns; S11 -0.20 and -0.22 dB. The phase of S11 turns by +6 degrees with a finer fan edge and by -8 degrees with finer cells at the opening, together by +0.5. The finest cells at the opening (0.0125 mm, 286 000 unknowns) give -11 degrees and S21 -12.94 dB: this state converges slowly, 0.7 dB is its mesh error. The published model opens with the slot open.
- Solver: `solver: direct` is set. Several places of the end wall need a factor just above 0.75 GB, where the automatic choice changes to the iterative solver, and that one stalls on the coarse outer cells (residual 1e-3 after 400 steps).

## Proposal: tell which walls lie between two solved regions (not built)
Seen over the 29 models with 3D waves: 11 have a wall between two solved regions, all meant (thin metal sheets, vias, the outer conductor of a coaxial line). A plain warning would therefore appear in 11 correct models. Two steps:
1. A solver note per wall condition, no warning: total area, and the area between two solved regions, with the names of the largest pieces. Every number needed exists when the wall condition is read; the table over all of them took 33 s including meshing. In the first version of this model it would have shown metal of 0.28 mm2 across the opening of 0.56 mm2.
2. A check in the tests of the library, not in the engine: a wall that selects a numbered piece (`#n`) lying between two solved regions has to be named in a short list with its reason. No model needs an entry on 2026-12-28.
