# Tian 2020, HBAR on silicon nitride photonics: blind result (2026-12-26)

**Main run: miss.** Of four graded values one passes. The frequencies are solved correctly (exact cases and an independent formula agree to 3e-6), so the miss comes from the inputs, mainly the sound velocity of the oxide.

| Target | Measured | Main run (`materials/` values) | Error | Limit | Result | Variant: blind-file velocities | Result |
|---|---|---|---|---|---|---|---|
| Maxima of local spacing, GHz | 1.35, 1.85, 2.35, 2.85, 3.35, 3.80, 4.20, 4.58 | 1.416, 1.943, 2.471, 2.993, 3.486, 3.910, 4.309, 4.769 | +0.066 to +0.189 | 0.07 | **miss** (1 of 8) | 1.345, 1.846, 2.350, 2.850, 3.334, 3.767, 4.143, 4.550 | pass (8 of 8, worst -0.058) |
| Local spacing, peak to peak below 3.5 GHz, MHz | 0.7 (17.1 to 17.8) | 0.530 (17.379 to 17.909) | -0.170 | 0.15 | **miss** | 0.609 | pass (-0.091) |
| Deviation from equal grid at 1.2 GHz, MHz | -5.5 | -6.38 | -0.88 | 2 | pass | -8.68 | miss (-3.18) |
| Deviation at 4.9 GHz, MHz | -9.5 | -4.57 | +4.93 | 2 | **miss** | -7.67 | pass (+1.83) |
| Mean spacing, MHz | 17.515 | 17.661 | +0.83 % | none | context | 17.619 (+0.59 %) | context |

The deviation at 3.0 GHz is zero by definition and is not counted. S11 depth and envelope were not simulated. The variant's velocities come from the authors' model table and may be adjusted to the data, so its agreement is weak evidence. The one-dimensional formula gives the same values and the same passes and misses in every run.

**Not independent** (authors' thicknesses, AlN 0.92, SiO2 5.44, Si 231.5 um, run once after the key was opened): with blind-file velocities mean 17.509 MHz, maxima within 0.019 GHz, peak to peak 0.588; deviations -8.42 (miss) and -7.44 (miss by 0.06 beyond the limit). With `materials/` values: mean 17.549, maxima 1 of 8, peak to peak 0.507, deviations -6.44 (pass) and -4.35 (miss).

**Method.** Piezoelectric eigen solver, 2D strip 0.1 um wide, zero lateral displacement, free top and bottom. Parallel resonances: Mo grounded, Al floating with no net charge. Mode number = sign changes of the displacement through the thickness. 227 modes (57 to 283) in 1 to 5 GHz, contiguous; every search window passed the solver's inertia count, the windows overlap, and the formula has the same count.

**Exact cases.** Free silicon plate, overtones 54 to 282: frequency within 2.1e-6, spacing within 1.5e-5. AlN plate, overtones 4 to 18, open and short circuit: within 1.3e-6; the open-to-short shift within 1.1 %.

**Convergence** (main run, error of the worst single spacing against the formula): 0.61 kHz, then 0.04 kHz on the nested finer mesh. Structured mesh, order 2, h 0.4 / 0.2 / 0.1 um: 336 / 24 / 1.4 kHz. Order 1, h 0.1 / 0.05 / 0.025 um: 295 / 68 / 17 kHz.

**Sensitivity** (one at a time)

| Input | Mean, MHz | Maximum near 2.99 GHz | Peak to peak, MHz | Deviation 1.2 / 4.9 GHz, MHz |
|---|---|---|---|---|
| base | 17.661 | 2.993 | 0.530 | -6.4 / -4.6 |
| Si 225 / 235 um (assumed) | 18.039 / 17.299 | 2.993 / 2.993 | 0.551 / 0.509 | -6.4 / -4.6; -6.1 / -4.3 |
| SiO2 thickness -5 / +5 % (assumed) | 17.689 / 17.628 | 3.138 / 2.859 | 0.482 / 0.535 | -4.3 / -5.3; -8.3 / -7.3 |
| SiO2 velocity -2 / +2 % | 17.643 / 17.676 | 2.938 / 3.048 | 0.559 / 0.469 | -8.0 / -5.2; -5.0 / -5.0 |
| SiO2 velocity 5640 instead of 5944 m/s | 17.626 | 2.850 | 0.610 | -8.7 / -7.7 |
| AlN thickness -5 / +5 % (assumed) | 17.664 / 17.659 | 3.001 / 2.984 | 0.493 / 0.548 | -6.2 / -4.5; -6.5 / -4.5 |
| Al or Mo thickness +/- 10 % (assumed); Al velocity | within 0.002 | within 0.003 | within 0.01 | within 0.2 |
| AlN constant-field stiffness 403 GPa | 17.663 | 2.999 | 0.494 | -6.3 / -4.6 |
| kt2 5.5 % | no change: no field in open circuit | | | |
| series instead of parallel resonances | 17.660 | 2.986 | 0.546 | -6.4 / -4.5 |

Where a maximum crosses 3.5 GHz the peak-to-peak value moves to the previous oscillation (SiO2 thinner, SiO2 faster, AlN thinner, AlN stiffer).

**Assumed:** Si normal [100]; oxide E 73 GPa, nu 0.16 (a paper's model input, not a film measurement) with bulk silica density; Mo and AlN from the blind file; no damping; no nitride waveguide; room-temperature constants. Lateral AlN and Mo constants are fillers that cannot enter this problem (changed once: no effect).

**Record problems**
1. Deviation: the paper's grid step is 17.515 MHz, which is not the end-to-end mean of its own points (they fall by 4 MHz from 1.2 to 4.9 GHz). A model re-referenced to its own mean is compared with a differently tilted curve. Checked after the key: the depth of the curve at 3.0 GHz below the line from 1.2 to 4.9 GHz, which no grid step changes, is 7.5 measured, 5.5 main, 8.2 variant. A better target.
2. "One oscillation below 3.5 GHz" does not say which.
3. The Si orientation is not listed as missing.
4. The oxide velocity decides the result. Its range of +/- 2 % does not include the `materials/` value (+5.4 %).

**Engine and library problems** (none blocking): no driven piezoelectric response; one roller condition cannot cover two parallel sides; mechanical data are missing for Mo, AlN and Si3N4 (so the nitride case was not run); the oxide density is N/A; aluminum E and nu give 5859 m/s against 6300 m/s in the paper (no visible effect here). A free plate reports a residual near 1 because of its zero-frequency mode.

**Before the key:** setup, plan and scripts were hashed (`frozen.json`), the first valid result is `first-result.json`, nothing was changed after. I had a vague memory of a spacing near 17.5 MHz for this device; it was not used. A wrong root bracket in the exact short-circuit check was fixed before the freeze.

Repeat from the repo root: `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/tian2020/run.ts <stage>`; stages exact, base, convergence, sensitivity, withheld took 21, 42, 136, 399, 45 s; peak resident memory 1443 MiB (convergence). Then `uv run --no-project python DevLog/research/paper-pool/runs/tian2020/compare.py`.
