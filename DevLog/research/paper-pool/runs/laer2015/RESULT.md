# Silicon wire on an oxide pillar, width-breathing mode (Van Laer, Nature Photonics 2015)

Run 2026-12-26 with the repo engine, 2D plane strain. **All 4 measured frequencies pass the 3 % limit; the 364 nm point passes by only 0.1 point.** A one-line formula also passes all four, with a similar average error (1.2 % against 1.3 %), so the measured frequencies do not show that the simulation is better. Two targets were not attempted because the engine lacks the features: mechanical Q and Brillouin coupling (optical overlap).

| Target | Width, nm | Reference | Simulated | Error, % | Limit, % | Verdict | Closed form (error, %) |
|---|---|---|---|---|---|---|---|
| Frequency, GHz | 364 | 11.6 | 11.263 | -2.90 | 3 | pass | 11.712 (+0.97) |
| Frequency, GHz | 412 | 10.3 | 10.077 | -2.17 | 3 | pass | 10.348 (+0.46) |
| Frequency, GHz | 454 | 9.2 | 9.204 | +0.04 | 3 | pass | 9.391 (+2.07) |
| Frequency, GHz | 501 | 8.4 | 8.380 | -0.24 | 3 | pass | 8.510 (+1.30) |
| Width slope, MHz/nm | 450 | 19.2 (paper's simulation) | 19.44 | +1.2 | 10 | pass | 21.05 (+9.7) |
| Height slope, MHz/nm | 450 | 2.3 (paper's simulation) | 2.288 | -0.5 | 10 | pass | 0 (no height in the formula) |

Values at the measured widths are interpolated from a 15 nm sweep saved before the key was opened. The slopes compare with another simulation of the same model, not with a measurement.

**Model.** x = [1-10] across the wire, y = [001] up, z = [110] along the wire. Cubic stiffness 166 / 64 / 79 GPa (from the paper), rotated; model-frame C11 = 194 GPa. Plane strain at zero wavevector; the cross-section is a crystal mirror plane, so out-of-plane motion decouples. Wire surfaces free, pillar base rigidly fixed, no loss. Mode rule, fixed before the run: largest mass-weighted projection on u_x = sin(pi x / w). The winner scored 0.86 to 0.96, the next mode under 0.09, so the choice was never close.

**Closed form.** f = sqrt(C'/rho) / (2w), C' = C11' - C12^2 / C11: a thin plate, no height, no pillar. The simulation adds the finite-height reduction (3.8 % at 364 nm, 1.5 % at 501 nm), the height slope, and the pillar effect.

**Convergence.** Four nested meshes, 4.6 thousand to 277 thousand unknowns: 9.28156, 9.28148, 9.28145, 9.28143 GHz at 450 nm. Last change 1.4e-4 %.

**Input sensitivity** (450 nm wire, 9.281 GHz, one change at a time)

| Change | Frequency, % |
|---|---|
| wire axis [100] instead of [110] | -8.51 |
| width -10 / +10 nm | +2.13 / -2.05 |
| isotropic silicon (library average) | +1.48 |
| pillar width 30 / 60 / 124 nm | +0.15 / +0.48 / +1.33 |
| height -10 / +10 nm | +0.23 / -0.26 |
| pillar height 50 / 150 / 200 nm | +0.20 / -0.11 / -0.23 |
| no pillar | -0.14 |
| sidewall 85 / 80 deg, same mid-height width | +0.04 / +0.07 |
| silicon stiffness from `materials/` | +0.08 |
| oxide substrate 1.0 x 0.5 / 2.0 x 1.0 / 3.0 x 1.5 um, outer edges fixed | +0.00 / -0.14 / -0.04 |

If the quoted width is the top or bottom face, the 454 nm result becomes 9.02 / 9.40 GHz at 85 deg and 8.83 / 9.61 GHz at 80 deg; the 80 deg values would miss. With a finite substrate the mode mixes with substrate modes (score down to 0.83), so those shifts scatter with the box size instead of converging. They stay under 0.15 %.

**Assumed.** Pillar height 100 nm; vertical sidewalls; width at mid-height; bulk fused silica for the pillar (73 GPa, 0.16, 2200 kg/m^3) because `sio2-thermal-oxide` has no density; silicon density 2329 kg/m^3 at 25 C.

**Not fully blind.** The blind file gives one answer away: the locator of the frequency target reads "9.2 GHz also in the text". I read it before writing the setup, and I also knew this paper's approximate frequency. No input was tuned to it; stiffness and sizes come from the blind file.

**Not attempted**
- Q against pillar width: no elastic absorbing layer.
- Brillouin coupling: no photoelastic plus moving-boundary overlap for a waveguide cross-section. The optical mode was not computed.

**Record problems.** (1) The leaked 9.2 GHz above; `make_blind.py` should strip locators. (2) The 3 % frequency limit cannot separate the simulation from the plate formula. (3) The slope target is a paper simulation, so it is only a cross-check.

**Engine problems.** (1) Anisotropic elasticity is reachable only through the piezoelectric coupling, which needs a dummy electrostatics node, a ground and a permittivity. (2) No built-in way to pick a mode by shape; `run.ts` does it. (3) Expressions reject literal lengths ("-hp - 250 nm"), so extra parameters are needed. (4) The run prints a note about silicon thermal expansion, which it does not use.

**Changes after the first result.** Setup and case list unchanged (hashes in `frozen.txt`). An earlier attempt stopped at validation, before any solve, on an unquoted comma in a description (`frozen-attempt1.txt`). Two later attempts stopped in the sensitivity list; `run.ts` was fixed for the library-stiffness and substrate cases and for the closed-form value of the isotropic case. The width sweep is identical to `first-result.json`. `compare.ts` was written after the key was opened and solves nothing.

**Repeat:** `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/laer2015/run.ts` (198 s; the largest substrate case takes 65 s), then `node DevLog/research/paper-pool/runs/laer2015/compare.ts`.
