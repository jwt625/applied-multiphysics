# Voltage inside conductors, 2026-12-27

Task: in the thick microstrip the voltage line drops to 0 inside the strip, which is at 1 V. Show the potential of the conductor where it is known, otherwise a gap, never a false 0.

## Cause

Metal bodies are usually left out of the electrostatic solve; their walls are the electrode. The nodes inside kept the 0 the vector starts with. Lines, points, averages and extremes read those nodes. Next to the wall the element mixes 1 V and 0 V, so values such as 0.4 and -0.12 V appeared too. The 2D map was right: it leaves unsolved domains grey.

## Repair

`packages/physics/src/electrostatics/index.ts`, after capacitances and all other numbers are made, so that they cannot change: a body left out of the solve gets the potential of its wall, if the whole wall towards the solved region is electrode at one potential. In every other body the nodes are empty (NaN): a gap in the line, no value at a point.

## What was affected

All 27 models with electrostatics solved before and after (mesh size doubled):

- 1,261 scalars (capacitance, impedance, half-wave voltage, frequencies): same bits.
- Evaluation tables: same.
- Lines that change: microstrip-thick, 6 of 200 and 50 of 300 points, now 1 V. tfln-mzm-pushpull, the first of 200 points, on the wall: 0.9999999999999953 to 1 V.
- Ten models held zeros inside a metal at 1 V: cu-tsv-rc, microstrip-thick, ln-on-sapphire-mzm-4um, tfln-mzm-7um-gap, tfln-mzm-eo, tfln-mzm-pushpull, nitride-loaded-ln-mzm and visible-ln-mzm-oxide-gap (both also unclamped). A line or point that a visitor puts there was wrong.
- No shipped model has a body with an unknown potential.
- Published numbers: no evaluation case and no input of a finished paper run reads the voltage at a point, on a line or as an integral. They use it in colour maps only.

The electro-optic coupling skips cells outside the electrostatics, so the modulators do not depend on these nodes.

## Open: other physics

Heat, currents, solids and the displacement of the piezoelectric solver are filled with 0 at nodes outside their domains in the same way (0 K, 0 V, no displacement). The voltage of the piezoelectric solver has no value there, so it shows a gap already. No line plot or point value of the 183 models reads a field there (checked on every one, parametric studies left out), so nothing shown today is wrong. A line that a visitor draws across such a border can show it. The general repair belongs in the reader of fields: no value outside the domains of the physics.

## Progress

- 2026-12-27 05:51 PST: Repair and test made; both tests fail without it (0.06 V inside the strip).
- 2026-12-27 05:53 PST: Values of the 27 models compared.
- 2026-12-27 06:05 PST: Web type check clean, tests of post, web, eval and physics pass (Node 24.24.0). Line plot looked at on the local build at 1440 and 390 px.
