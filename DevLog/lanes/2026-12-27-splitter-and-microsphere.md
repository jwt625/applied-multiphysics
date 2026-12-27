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
