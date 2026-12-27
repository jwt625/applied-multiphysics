# Soltani 2007, silicon microdisk resonance spacing: blind result (2026-12-26)

**Pass under the frozen rule, but a weak test.** The measured spacing of 5.08 nm lies within 1.5 % of one of the five candidate radial orders (order 1, 5.080 nm). The paper does not say which order was measured. The simple slab-and-Bessel formula passes equally well.

| Radial order (m of middle mode) | Measured nm | Simulated nm | Error | Limit | Within |
|---|---|---|---|---|---|
| 1 (224) | 5.08 +/- 0.05 | 5.080 | 0.0 % | 1.5 % | **yes** |
| 2 (215) | | 5.162 | +1.6 % | 1.5 % | no |
| 3 (208) | | 5.217 | +2.7 % | 1.5 % | no |
| 4 (202) | | 5.260 | +3.5 % | 1.5 % | no |
| 5 (197) | | 5.281 | +4.0 % | 1.5 % | no |

**The 0.0 % agreement is partly luck.** The reading error is 1 % and the input errors are about 1 %.

**Which order was measured stays open.** Order 2 misses by only 0.1 points. It would pass at +1.2 % if evaluated at the centre of the measured dips (1530.35 nm), a choice made after the key was opened and not graded. It would also pass with a 5 nm thinner disk. The authors' label is order 2.

**Not graded**

| Item | Measured or paper | Simulated |
|---|---|---|
| Second family, order unknown | 5.25 nm | orders 1 to 10: 5.080, 5.162, 5.217, 5.260, 5.281, 5.356, 5.359, 5.413, 5.475, 5.501; orders 3, 4 and 5 are within 0.7 % |
| Order 2, m = 218, wavelength | 1520.188 nm (authors' label) | 1518.007 nm, -0.14 %; the label was chosen by the authors to match |
| Spacing at that mode | 5.1 nm (authors' simulation) | 5.050 nm, -1.0 % |

**Simple formula** (slab index of the stack, 2D disk, vertical wall): 5.083, 5.165, 5.221, 5.264, 5.285 nm for orders 1 to 5, within 0.07 % of the solver. Order 1 passes at +0.06 %. This case does not show an advantage of the full solver.

**Dispersion is included**: the index is taken at each resonance wavelength (agreement within 1e-4 nm). With the index held fixed the spacings are 5.26 to 5.47 nm for orders 1 to 5, 3.6 % higher, and every order misses.

**Solver tests with independent answers** (scipy, `reference.py`), same radius, azimuthal orders 192 to 232:
- Uniform disk with an air ring in a metal wall: spacing error at most 5e-6 nm, wavelength error at most 0.0023 nm.
- The real layer stack with dispersion, filling a metal cylinder: spacing error at most 0.0006 nm (0.012 %) and wavelength error 0.12 nm on the base mesh; 0.00005 and 0.008 nm on the halved mesh.

**Convergence** (orders 1, 3, 5; change of spacing): mesh halved at most 0.0006 nm; three larger windows at most 0.0002 nm; first-order elements on the finest mesh tried -0.002 nm and still approaching. Wavelengths move 0.05 to 0.10 nm with the halved mesh.

**Input sensitivity** (nearly the same for orders 1 to 5)

| Change | Spacing, nm | Wavelength, nm |
|---|---|---|
| thickness -5 / +5 nm | -0.043 / +0.042 | -6.8 / +6.6 |
| top oxide 0 / 60 nm instead of 30 | -0.023 / +0.017 | -3.0 / +1.6 |
| radius -/+ 20 nm | -/+ 0.0035 | -/+ 1.2 |
| 20 um at the bottom edge | -0.003 | -1.2 |
| vertical wall | -0.002 | -0.6 |
| silicon index -/+ 0.002 | -/+ 0.003 | -/+ 0.8 |
| oxide index +0.01 | +0.003 | +0.3 |

**Assumed** (`plan.md`, hashed before the first disk run): 20 um is the radius ("disk radius", blind file, p.4 and p.5), at the top edge; 85 deg wall; 30 nm top oxide; 293 K; TE-like = under half the electric energy in E_z. Radial order = 1 + sign changes of E_r along r; it equals the rank by wavelength for all nine modes found at m = 200.

**Record problems**
1. The second reader finds that the 1520.19 nm mode (Fig. 3b, shallow dip) and the 1520.2 nm dip (Fig. 3a, deep) are probably different resonances. The key still names the 5.08 nm family after 1520.19 nm. Its order is unknown.
2. "Any order that fits" is weak: orders 1 to 5 span 4 %, against a limit of 3 % in total width. Make it context, or fix the order first.
3. The spacing changes by 0.007 nm per nm of wavelength, so the target must state its wavelength range. The blind file gave only the scan range.
4. Top oxide thickness is not given and matters about half as much as the thickness error.

**Engine problems**
1. The spec allows azimuthal orders only up to 64 (`packages/physics/src/registrations.ts`, line 39), so a disk of this size cannot be run from a spec file. `run.ts` sets the order after preparation. The solver itself works at 232.
2. This solver reads only `eps_r`. The library oxide gives 3.9 there, the radio-frequency value, not the optical index squared. The permittivity was set by hand here.
3. No iteration of the index with wavelength, and no absorbing boundary: radiation loss and Q cannot be computed.

**Not checked:** radiation and the silicon substrate, the bus waveguide, temperature, silicon index data other than Li 1980, the paper itself.

**Files and cost:** the first valid result is `results-first.json`, unchanged since; all frozen hashes matched when the key was opened; `grade.ts` was written afterwards and only compares. Repeat from the repo root: `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/soltani2007/run.ts <stage>`, stages `index`, then `reference.py`, then `test`, `base`, `identify`, `convergence`, `sensitivity` (79, 124, 5, 251, 280 s; peak memory 954, 785, 495, 1149, 906 MB). Then `grade.ts`.
