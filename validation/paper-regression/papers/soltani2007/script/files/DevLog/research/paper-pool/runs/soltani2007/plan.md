# Plan and assumptions, fixed before the first disk run (2026-12-26)

Inputs: `../blind/soltani2007-si-microdisk-mode-families.yaml` and `materials/` only. No measured value was known or remembered.

- **20 um is the radius**: blind file, geometry line "disk radius, 20 um" (p.4 and p.5). Taken at the top silicon edge (its `missing` entry).
- Silicon 225 nm thick, 85 deg wall (stated as a lower bound), 30 nm oxide on top (range 0 to 60 nm), oxide below, air above and beside. No silicon substrate, no waveguide.
- Closed metal window, r = 10 to 22 um, 1.2 um above and below the silicon-oxide interface. Radiation is not modelled.
- Silicon: Li 1980 equation at 293 K (`li1980_eq22`), smooth, because the table has 50 to 100 nm steps here. Oxide: the library default (Malitson). Vacuum wavelengths.
- **Polarisation**: TE-like = less than half of the electric energy in E_z.
- **Azimuthal order** m is imposed. **Radial order** = 1 + sign changes of E_r along r in the middle half of the silicon thickness, points below 10 % of the peak ignored. Check: it must equal the rank by falling wavelength among TE-like modes of one m (`identify`).
- **Dispersion**: the index is taken at the resonance wavelength itself. Solve, move the index wavelength, solve again until both agree within 1e-4 nm. The same modes are also solved with the index held fixed; the difference is the part of the spacing that comes from material dispersion.
- **Spacing**: five consecutive m, the middle one nearest 1531.5 nm (centre of the 1518 to 1545 nm scan); mean over the four intervals.
- Orders 1 to 5 are graded. Orders 6 to 10 are predictions for the family of unknown order and are not graded.
- **Grading rule**: the paper does not label the families, so a measured spacing passes if at least one of the orders 1 to 5 is within the key's limit; the nearest order is named. This is a weak test if the limit exceeds the spread between orders; that will be stated.
- **Simple formula**: slab index of the same stack in a 2D disk of radius 20 um (Bessel functions, air outside), `reference.py`; judged by the same rule.
- Solver tests passed before freezing: `results-test.json`.
