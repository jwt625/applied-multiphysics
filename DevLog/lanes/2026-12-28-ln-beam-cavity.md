# Lithium niobate beam with a cavity: engine parts, then a small model

Lane started 2026-12-28 13:41 PST. Follows `2026-12-28-ln-mirror-cell.md`.

## Plan
1. Turned crystals for light in a closed cavity (eigen study). The matrices of the periodic cell already take a tensor per mesh cell; the cavity gets the same. Exact reference: a metal box of a uniaxial crystal, turned with its crystal.
2. Half turn about the film normal: solve half the body, one class of modes at a time. The sides of a sector (`periodic` with `m`) are the frame for it: two sectors, m = 0 or 1. New: two sectors in the mesh, light, crystals that the turn leaves alike, and a potential that changes sign with the crystal.
3. A short beam of own design with a varying period, its confined light and its confined vibration.

## Progress
### 2026-12-28 13:44 PST, turned crystals in a closed cavity
- `solveCavity` takes `tensors` as the periodic cell does; the model path reads `crystals`. Driven waves still refuse them.
- With a crystal the unknowns are eliminated by cutting through the mesh cells (`em3d/order.ts`). Without one nothing changes.

| Test | Reference | Error |
|---|---|---|
| metal box, crystal and box turned together, 6 waves | ordinary and extraordinary waves in closed form | 6.4e-3 with 3 boxes per side, 4.9e-4 with 6 |
| any axis in a metal box | the periodic solver without periodic sides | under 1e-8 |
| search from below against search at a frequency; iterative against direct | each other | under 1e-8; 1e-7 |
- Checks: complete suite 273 files, 1843 tests, 0 failed; 506 web tests; types 0; daily regression 11 papers, 8 the same, 3 within the allowed difference, 0 moved.
- Correction after the first checks: the closed box refused the library index of a crystal (only stated permittivities worked). It now reads both indices at the search frequency; test added.

### 2026-12-28 13:59 PST, half turn about the film normal
- Condition: `periodic` with `m` on the whole cut through the axis. Two sides on one line are a half turn about the middle of that line; the drawing needs a corner there. m = 0: the field repeats after the turn, m = 1: it changes sign.
- Mesh: `turnedSides` takes two sectors; both sides get the same nodes and diagonals as for other sectors.
- Light: an edge or a face and its image have one unknown up to the sign; on the axis the field along it is held for m = 1. Real matrices, direct solver.
- Vibrations with a potential: x and y change sign with the turn. With the crystal axis X along the turn (three-fold group 3m) the turn reverses only the piezoelectric tensor, so the potential takes the opposite sign of the motion. This is read from the tensors; a crystal that the turn changes in another way is refused.
- A plain solid with m = 1 may now reach the axis when there are two sectors.
- Refused: other sectors for light and with a potential, bands and frequency studies, further periodic conditions, absorbing layers, terminals without a given voltage, a cut that is selected in part.
- Drawing: an array of two copies gives the whole. The potential is refused there when its sign differs from that of the motion.

| Test (beam with two unlike halves, a hole, air, crystal at 135 degrees) | Whole body | Difference |
|---|---|---|
| light, both classes, 8 waves each | mesh of the half and its turned copy | under 1e-8 |
| vibrations with potential, 10 modes each, 2 + 4 motions without strain | the same | under 1e-7 |
| plain solid | the same | under 1e-7 |
- Checks: complete suite 275 files, 1850 tests, 1 failed (a record without `...FRESH` in `coupled/periodic.ts`, corrected, that test and those of the half turn and of periodic piezoelectric bodies pass after it); daily regression 11 papers, 0 moved.

### 2026-12-28 14:40 PST, small beam with a cavity
- Model `ln-beam-cavity`: seven cells, periods 0.6, 0.6, 0.55, 0.5, 0.55, 0.6, 0.6 um, holes 0.38 x 0.8 um, crystal Z in the film at 45 degrees to the beam. Half the beam with the half turn: light with m = 0, vibrations with m = 1.
- Page: light 16 s and up to 1564 MB, vibrations 5 s and up to 745 MB.

| Confined wave | Model | Finer mesh | Larger box | Two more cells |
|---|---|---|---|---|
| light | 190.07 THz | 190.07 (168 086 unknowns) | 189.66 | 191.51 |
| vibration | 2.772 GHz | 2.723 (67 209 unknowns) | 2.777 | 2.775 |

- Search among vibrations: many are near the middle with seven cells but spread with nine (such as 2.16 GHz, m = 0); the one at 2.77 GHz, m = 1, keeps 96 % of its motion in the three middle cells in both.
- Drawing: two turned copies are now drawn from values evaluated in the copy. The fast way for rows of cells refused x and y components and moved the copy of a wave that changes sign the wrong way.

### 2026-12-28 14:52 PST, half a body without an electrode
- Per connected dielectric the ties are joined with their signs (`holdPotentials`). A body that the cut ties to its own negative has no free constant and is not held. Two pieces tied to each other are free by one constant, with opposite signs when the tie has them; the mean is taken with these signs.
- Test, both classes against the whole body, frequencies within 1e-7 and the largest potential of single modes within 1e-5: material on the axis, a hole there, and two pieces that the cut ties to each other. With the signs left out the test fails.
- Checks on the base of 0.2.20: complete suite 1856 tests passed, 1 failed (the preview was older than the new material values; made again, then all web tests pass); daily regression 11 papers, 0 moved; types 0; model solved in the browser.
