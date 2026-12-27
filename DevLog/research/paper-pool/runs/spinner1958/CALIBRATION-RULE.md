# Fit of the shear modulus, fixed before any solve (2026-12-26 16:08 PST)

- Input (measured, from the blind file, not graded): first torsional resonance 9797 Hz of the square bar, 3.150 x 3.150 x 15.202 cm, density 7.814 g/cm3.
- Model: sims/steel-bar-rectangular.yaml, study twist_odd only, cells 2, mesh level 0.25 (8 elements over half the edge). The second resonance (study twist_even) is not solved here.
- Mode: largest overlap with a section that turns as sin(pi z / L), z from mid-length (ux = -y sin, uy = x sin).
- At fixed Poisson ratio every frequency goes with sqrt(G), so G = G0 (9797 / f0)^2 from one solve, E = 2 G (1 + nu). No other data are used.
- Main run nu = 0.285. The same for nu = 0.27 and 0.29, used only in the sensitivity run.
- Published values of this paper remembered by the runner: none. The bars of this paper are of the same laboratory as steel-bars (Spinner 1960); its results were not opened.
