# Lane: multimode splitter in both directions, and two wires under a glass disc

Branch `splitter-and-microsphere`. Started 2026-12-27 13:48 PST.

## Asked
1. Silicon multimode splitter in 2D with two bent output guides: fed from the single guide, from both guides in phase, and out of phase. Power budget per case.
2. Glass disc of a few wavelengths with two small conducting wires just below it, plane wave over a swept direction: scattered and total field, far field, and the same without the disc.

## Present before
Modal ports with S-parameters, scattered-field plane wave, absorbing layers, conducting walls, far field (scattering width). Tests against the series of a dielectric and a conducting cylinder exist (`wave2d-scatter.test.ts`).

## Plan
- [x] Ports: several driven at once, each with power and phase; field = sum of the port solutions. Results `P_in`, `P_out_<i>` (reported modes), `P_rest` (radiated, other modes, absorbed).
- [x] Measure whether two ports that meet on the symmetry line are good enough for the odd drive; if not, one port line with two modes.
- [x] Plane wave: several directions as steps of one study, one factorisation; far field per direction.
- [x] Open circular boundary: first-order condition of a cylindrical wave; the far-field band must stay inside a domain that is not a box.
- [x] Two circles that touch in one point: does the mesher take it.
- [x] Tests: slab mode and bend, reciprocity between the directions, power balance, superposition, cylinder series with the circular boundary and over directions.
- [x] Two models with the views: field over one period and over the direction, scattered and total, log of |E|, far field.
- [x] Checks: existing results bit-identical, daily regression, previews, README count, browser.

## Progress
- 2026-12-27 14:14 PST: engine and models done.
  - Port line that runs into absorbing layers (existing solver): strongly damped line modes were sorted in front of the guided ones, and the sign of rounding in beta^2 could turn a weakly guided mode into an incoming wave. Fixed: propagating modes come first, and a nearly real mode leaves in the direction of its power. Before: the second mode of a 0.4 um guide (index 1.13) was lost for some layer thicknesses, and the power coming back out of phase jumped between 0.048 and 0.145 of the power fed (prototype, index 3.5). After: 0.0479 to 0.0483 over twelve settings of mesh, layer and height.
  - Two ports that meet on the symmetry line against one common port line: at most 0.0001 of the power fed. No common line needed.
  - Ports driven together: superposition of the port solutions. `P_out_<i>`, `P_rest` are given for a single drive too.
  - Plane wave: `directions`, 13 directions of the disc in about 11 s in the browser (one factorisation).
  - Absorbing circle: `center`. Around a thin wire the returned wave falls from 3.2 to 0.08 percent (circle at 1.5 wavelengths). Around a dielectric cylinder of one wavelength the total scattering width is 2.3 percent off (first-order condition), so the published disc uses absorbing layers.
  - Two circles that touch in one point: the mesher takes them as they are; two cells of 2.9 deg at the contact.
  - Splitter, silicon 3.4767 in air. Fed from the single guide: 0.4869 per output, 0.026 radiated. Both guides in phase: 0.971 back through the single guide. Out of phase: 0.171 leaves through the second, weakly guided mode of the single guide, 0.063 comes back, 0.766 is radiated. Finer mesh (45 and 100 nm): these change by at most 0.0007.
  - Disc: forward scattering width 116.3 um (finer mesh 116.1), wires alone 0.387 um.
- Found, not changed: polygon edges that meet at an angle of about 2 deg can get an extra vertex 0.3 nm before the corner (tolerance of the edge intersection in `packages/geom/src/arrangement.ts`), which gives a sliver cell and a mesh warning. The bends use 44 pieces, where it does not happen.
- Not here: motion over one period and over the direction (branch `plot-array-animate`); the plots are saved on `Hz_re`, `Ez_re`, `Ez_sc_re` with all steps, which that branch plays.
- 2026-12-27 14:20 PST: checks. `pnpm check` clean; tests of physics, spec, post, web, agent, eval pass; 18 existing driven models give the same fields and scalars bit for bit (new names `P_out_<i>`, `P_rest` only); daily regression 11 of 11 the same; both models run and looked at in the browser, every study.
- 2026-12-27 14:38 PST: corrections after the independent check (branch `splitter-and-disc-fixes`).
  - Order of the line modes: changed only on port lines with absorbing layers. A wave counts as not guided when most of |phi|^2 lies in the layers or in the space open to them (the part of the line, from the layers inwards, where it does not fall off). Guided waves come first. A driven port without a guided wave is refused; before, a film below cutoff drove a radiation wave (neff 1.448) and reported `P_out_2` = 0.996. On lines without layers the order is by Re(beta^2) again: a guide of index 2 - 0.3j beside air gives "fundamental mode not propagating" and no fields.
  - `P_out_<i>` sums guided waves only, with a note. Guide of 0.1 wavelengths with a rod beside it: `P_rest` = 0.1362 for 1, 2, 4 and 8 modes (before 0.136, 0.129, 0.100, 0.097).
  - `center` on or outside the absorbing boundary is refused, off the middle gives a note; `power` on a port that is not driven is refused; a note when two modes of a port line share their wavenumber.
  - Two background media, or another medium at the absorbing or an open boundary: readiness gives the sentence of the run (`wave2d/sides.ts`, from the geometry and the values in the model). A library material beside stated values other than vacuum is left to the run, since readiness reads no library.
  - Accuracy of the absorbing circle stands in the description and the tooltip of `scattering`.
- Limit: a guided wave close to cutoff has a long tail that reaches the end of the absorbing layers. Its beta gets a small imaginary part of either sign, so its own transmission can read slightly above 1: about 1e-4 for most cases tried, 2e-4 to 8e-4 at an effective index within 0.002 of the air (guide 0.25 wavelengths long). More air and thicker layers reduce it.
- 2026-12-27 14:46 PST: mesher, slivers beside a corner. The arrangement did merge points within its tolerance (1e-9 of the model size), but two copies of one side of a bend, equal up to rounding, crossed 0.85 pm beside their common corner, 58 times that tolerance. A computed crossing of two lines within 1000 tolerances of their common end is now taken as that end (`packages/geom/src/arrangement.ts`). First-order meshes of all 194 library models: same hash. A stricter rule (no second crossing at all) would change `tfln-mzm-pushpull`, so it is not used; the extra vertex 0.3 nm before a corner named above is farther away than the new limit and stays.
- 2026-12-27 14:46 PST: 24 driven studies, the 18 older models and both new ones, give the same fields and scalars bit for bit after the corrections of the ports.
- 2026-12-27 15:03 PST: second check by the auditor: both port faults fixed. A sweep that crosses a cutoff now keeps the steps that guide a wave, with a note and zero fields for the others; a study without any guiding step is refused.
