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
