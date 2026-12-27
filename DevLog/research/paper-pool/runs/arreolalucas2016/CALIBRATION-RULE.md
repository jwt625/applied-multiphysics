# Fit of E and nu, fixed before any solve (2026-12-26 16:02 PST)

- Input (measured, from the blind file, not graded): 731, 1632, 1740, 2634, 3445, 3580 Hz = the six lowest in-plane modes in rising order.
- Model: sims/free-plate-in-plane-modes.yaml, 32 elements across the width (cells 8, mesh level 0.25), only 9 modes requested (3 at 0 Hz + 6), so no higher mode is seen.
- The k-th computed mode above 0 Hz is paired with the k-th measured one. No pairing by shape.
- Misfit: sum over the six modes of (f_computed / f_measured - 1)^2, all weights equal.
- E enters as sqrt(E) and is solved exactly for each nu; nu is searched from 0.25 to 0.49 in steps of 0.02, then +/- 0.02 around the best in steps of 0.005, then +/- 0.005 in steps of 0.001. nu is kept to 0.001, E to 0.01 GPa.
- If the best nu lies at an end of the range it is kept and reported.
- The pair is then written into setup.yaml and frozen before modes above the sixth are solved.
- Published values of this paper remembered by the runner: none.
