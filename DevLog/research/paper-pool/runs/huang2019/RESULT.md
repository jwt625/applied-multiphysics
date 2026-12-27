# Huang 2019, thermorefractive noise of SiN rings: blind result (2026-12-26)

All four graded points (1 THz ring) are within the 30 % limit; the largest error is +18 %. Method, setup and hashes were saved before the first noise run (finished 13:05 PST; one mode-only solve at 13:01 checked that the model file loads); the key was opened at 13:13 PST, and no simulated value changed afterwards. No measured value was remembered.

**Exact case.** Gaussian weight in a uniform medium, whole chain: noise density within 0.24 % of the closed form from 0.1 to 30 MHz (0.06 % at 1 MHz). Weighted-temperature variance kB T^2 / C: within 0.01 % from the discretised weight; the integral over the spectrum agrees to 0.1 %, but it is not independent, because the transform starts from that same variance.

| Ring, frequency | Measured (Hz/sqrt(Hz)) | Simulated | Error | Limit | Verdict | Ring formula (error) |
|---|---|---|---|---|---|---|
| 1 THz, 0.1 MHz | 112 | 131.9 | +18 % | 30 % | pass | 123.9 (+11 %) pass |
| 1 THz, 1 MHz | 45 | 42.3 | -6 % | 30 % | pass | 64.1 (+43 %) miss |
| 1 THz, 3 MHz | 23 | 23.0 | 0 % | 30 % | pass | 43.4 (+89 %) miss |
| 1 THz, 10 MHz | 12 | 13.0 | +9 % | 30 % | pass | 25.0 (+108 %) miss |
| 88 GHz, 0.1 / 1 MHz | 26.5 / 9.9 | 38.7 / 12.4 | +46 / +25 % | none | report only | +37 / +90 % |
| 99 GHz, 0.1 / 1 MHz | 38 / 11.3 | 41.1 / 13.2 | +8 / +17 % | none | report only | +1 / +77 % |

Readings carry +-7 %. The record's short conversion (nitride dn/dT only) changes the simulated values by at most 5 %; same verdicts.

**Simple formula.** The published infinite-bath ring formula was written from memory before the key, with the vertical half width in its time constant (half width = sqrt(2) x rms width of the mode). It fails three of four points. The paper, read afterwards, uses the radial half width there; that gives +8, +25, +46, +33 % (two misses). The second reader, by eye from the paper's own curve, has it at +15 to +30 %, so the verdict depends on how the half widths are defined, which the paper does not say. An exact Gaussian in uniform nitride gives -56 to +51 %, in uniform oxide +26 to +69 %.

**Convergence** (1 THz ring, 0.1 to 10 MHz). Mesh level 1 to 2: 0.04 %. Half time step: 0.12 %. Time span 0.1 / 1 / 10 ms: 0.01 %. Model width, silicon 50 to 525 um, optical window: under 0.01 %.

**Inputs, one at a time** (1 THz ring, change of the noise at 0.1 / 1 / 10 MHz)

| Input | Change |
|---|---|
| Nitride k 2 W/(m K) | +18 / +24 / -15 % (0.1 MHz becomes a miss, +38 %) |
| Nitride k 10 | +3 / +10 / +5 % |
| Core width 1.5 um | +11 / +16 / +4 % (0.1 MHz becomes a miss, +31 %) |
| Core width 3 um | -16 / -17 / -13 % |
| TM instead of TE | -3 / -5 / -9 % |
| Oxide under core 2 um | +3 / 0 / 0 % |
| Oxide under core 4 um | 0 % |
| Wall 75 / 85 deg | +-2 % |
| Bath 295 / 310 K | -2 / +3 % |
| Oxide dn/dT 0.8 to 1.2e-5 | under 0.5 % |
| Axisymmetric heat | under 0.01 % |
| Axisymmetric heat and bent mode | 0 / +2 / +5 % |
| Two-sided density instead of one-sided | -29 % (1 MHz would miss, -34 %) |

The base (chip thickness) has no effect from 0.1 MHz up. For the 88 GHz ring no width from 1.5 to 3 um reaches the 0.1 MHz value: 3 um still gives 32.5 (+23 %). The two rings differ by 1.43 in the measurement at 0.1 MHz and by 1.06 in the model, so length alone does not explain it.

**Assumed.** 2.0 um width for all rings; radii 237.5 and 267.5 um; TE; 3 um oxide under the core, bulk silica properties; oxide dn/dT 1.0e-5 1/K; 300 K; straight guide; one-sided density; no heat into air; no thermal expansion or photothermal noise.

**Record problems.** The 20 GHz ring (radius stated) is missing. Mode half-width definitions are not stated in the paper. A 30 % limit is wide: a uniform-oxide Gaussian passes it at 10 MHz.

**Engine problems** (none blocked the run). No harmonic heat study. No command for a mode-weighted heat source: the script calls the packages directly and passes the mode intensity per triangle. The mode solver takes no axisymmetric mesh; the mesh was shifted by the radius instead. The heat solver has one fixed time step per run, so the script chains runs. The record's note that the source must be a stand-in is outdated for this route.

**Script changes.** After the first result, the mesh label in `run.mjs` was changed to a valid hash, because the axisymmetric runs stopped on it (first attempt is in the logs). Hence `run.mjs` no longer matches `setup.sha256`; the edit touches only the axisymmetric branch, and the baseline was reproduced to all printed digits. `compare.mjs` was written after the key.

**Cost.** About 11 min in all; largest process 1.64 GB (mesh level 2), baseline 0.9 GB. The convergence, input and ring groups overlapped for a few minutes by mistake; each stayed under 2 GB, their sum was not measured.

Repeat: `nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/huang2019/run.mjs exact first converge vary ring simple`, then `compare.mjs`.
