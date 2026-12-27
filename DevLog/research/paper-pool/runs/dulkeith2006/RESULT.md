# Dulkeith 2006, silicon strip group index: pilot result (2026-12-26)

**TE: miss under the frozen rule (all six points within 2 %). Five pass; 1485 nm misses by 0.19 percentage points. TM (secondary): pass at 1250-1350 nm.** Nothing was tuned.

| Mode, wavelength | Measured n_g | Simulated | Error | Limit | Result |
|---|---|---|---|---|---|
| TE 1270 nm | 4.16 | 4.181 | +0.51 % | 2 % | pass |
| TE 1485 nm | 4.17 | 4.261 | +2.19 % | 2 % | **miss** |
| TE 1500 nm | 4.23 | 4.269 | +0.93 % | 2 % | pass |
| TE 1550 nm | 4.23 | 4.298 | +1.60 % | 2 % | pass |
| TE 1620 nm | 4.33 | 4.342 | +0.28 % | 2 % | pass |
| TE 1631 nm | 4.37 | 4.349 | -0.47 % | 2 % | pass |
| TM 1250 / 1300 / 1350 nm | about 5.0 | 5.034 / 5.048 / 5.008 | +0.7 / +1.0 / +0.2 % | 5 % | pass |
| TM 1480 / 1510 nm | about 4.2 | 4.466 / 4.240 | +6.3 / +1.0 % | none | context |
| TE dispersion, 1475-1630 nm | 4400 ps/nm/km | 1993 | -55 % | none | context; the record says the authors calculate about 2000 |

TM substrate loss (1 um oxide on silicon): 0.010, 0.68, 4.5, 24, 105, 349 dB/cm at 1300, 1400, 1450, 1500, 1550, 1600 nm. Consistent with the TM signal ending near 1500 nm (no detection threshold given).

**Convergence** (n_g; TE at 1270, 1550, 1631 nm, TM at 1250, 1350, 1510 nm). Three nested meshes (20k, 81k, 326k unknowns): last step at most 0.002 %. Window 1.5 and 2 times larger: at most 0.0005 %. Energy formula against the wavelength derivative of n_eff: within 0.003 %. Leakage at 1500 nm: 0.14 % over one refinement.

**Input sensitivity** (change of n_g, %)

| Input | TE 1270 | TE 1550 | TE 1631 | TM 1250-1350 | TM 1510 |
|---|---|---|---|---|---|
| width +10 nm (-10 nm is opposite) | -0.33 | -0.56 | -0.63 | -0.2 to -0.1 | +0.5 |
| height +5 nm | -0.05 | -0.02 | 0.00 | -0.6 to +0.5 | +4.9 |
| silicon index +0.01 | +0.23 | +0.23 | +0.23 | +0.3 to +0.5 | +1.2 |
| 85 deg walls, 525 nm at half height | -0.03 | -0.06 | -0.08 | -0.4 to -0.2 | -0.2 |
| 85 deg walls, 525 nm at top / bottom | -0.65 / +0.68 | -1.12 / +1.14 | -1.27 / +1.27 | -0.6 / -0.2 to +0.1 | +0.7 / -1.3 |
| 50 nm oxide mask left on top | -0.19 | -0.22 | -0.22 | -1.5 to -0.5 | +5.1 |
| oxide permittivity 2.13, constant | -0.04 | -0.11 | -0.15 | -0.6 to -0.4 | -0.9 |
| material dispersion left out | -4.8 | -3.3 | -3.0 | -4.5 to -3.8 | -2.7 |

**Assumed:** 293 K (not in the paper); vertical walls; mask removed; air above; silicon from Li 1980 and oxide from Malitson (`materials/`); substrate left out of the n_g runs (adding it moves TM n_g by about 0.1 % or less, 1300-1600 nm).

**Setup correction before any result:** the first run stopped because the silicon equation needs a temperature. 293 K was added and the inputs were hashed again (`frozen-attempt1.json`, `frozen.json`). Limits did not change.

**Record problems.** It was sufficient to simulate from. To fix:
1. No temperature entry in `missing`.
2. The height at which 525 nm was measured is not listed. With 85 deg walls it moves TE by up to 1.3 %, the largest geometric effect here.
3. No tolerance for the 80 um arm difference. n_g scales as its inverse, so 1 % there is 1 % in every measured value.
4. The 1485 nm target is a low cluster at the edge of the laser range in the Fig. 3 inset (checked after the run; the reading is right). Its 0.04 scatter is half of the 2 % limit. A band average would be a sounder target than single points.
5. The 2 % limit is weak mid-band: without material dispersion 1550 nm would still pass (4.156, -1.8 %); 1270 and 1631 nm would miss.

**Engine problems** (nothing blocking)
1. A named alternative index equation can be chosen for the dispersion slope but not for the index itself, so the index comes from the interpolated table and the slope from the equation (effect on n_g below 0.03 %).
2. When that equation lacks a temperature, the error says no slope exists; the real cause is only in the preparation notes.

Repeat, from the repo root: `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/dulkeith2006/run.ts <stage>`, stages `base`, `convergence`, `sensitivity`, `leakage` (39, 95, 108, 132 s on 2026-12-26). Data: `results-<stage>.json`.
