# K1 screening: package thermal and cooling

Date: 2026-12-26. Source: advanced-packaging-atlas (300 papers), local text and PDFs. No simulations were run.

## Funnel

| Step | Papers |
|---|---|
| Papers in the atlas | 300 |
| With a thermal or power metric, or a thermal parameter | 113 |
| With a thermal metric marked measured (many are process or reliability values) | 58 |
| Second text screen for measurement signatures (313 text files), kept | 32 |
| Shortlisted | about 32 |
| Read in full or nearly so | 19 |
| Accepted | 6 (2 grade B, 4 grade C, none grade A) |

The brief suggested 8 to 12. The rest of the shortlist has no measured temperature, or lacks the input that sets it.

## Accepted

| Record | Grade | Engine | Reason |
|---|---|---|---|
| colgan2023-wafer-scale-microchannel | B | now (h given); gap for flow | Full layer stack, 8 sensor positions, 3 flow rates, site statistics |
| feng2024-staggered-fin-embedded-cooling | B | gap (flow solver) | Full fin geometry, temperature and pressure at 2 flow rates |
| hsu2020-info-os-theta-jc | C | now | Contact resistance missing; known miss in the sibling atlas |
| wu2025-cowos-r-indium-tim | C | now | Contact resistance fitted by the authors and not disclosed; sensor pattern remains |
| gupta2025-glass-interposer-tgv-pitch | C | now | Board copper layout and heater shape missing |
| zhao2026-backside-power-self-heating | C | now | Dielectric stack and heater cross-section missing |

## Rejected

| Paper | DOI | Reason |
|---|---|---|
| Lien 2024, micropillar direct liquid cooling | 10.1109/ectc51529.2024.00164 | Pillar pitch, coolant gap and sensor position missing. Best candidate if those are obtained: many power against flow curves and hot-spot maps |
| Lien 2025, liquid cooling on package | 10.1109/ectc51687.2025.00131 | Coolant gap not given and changes by 160 to 190 um with warpage; micropillar curve is simulation |
| Jiang 2026, direct liquid cooling | 10.1109/ectc51846.2026.00092 | Pillar dimensions not given |
| Dogruoz 2026, microchannel cold plate | 10.1109/ectc51846.2026.00156 | Commercial processor; power map and die thickness undisclosed |
| Zhang X. 2026, two-phase cooling | 10.1109/ectc51846.2026.00096 | Boiling onset; outside single-phase scope |
| Lee S.D. 2025, pulsating heat pipe | 10.1109/eptc67330.2025.11392132 | Two-phase oscillating flow |
| Zhao X. 2023, manifold microchannel | 10.1109/itherm55368.2023.10177502 | Channel counts and areas missing; h units inconsistent |
| Suzuki 2026, interface film | 10.1109/ectc51846.2026.00119 | Reported 41 C difference is about 5 times a one-dimensional estimate (about 8 C); setup not explained |
| Ku 2025, ASTM D5470 on RDL coupons | 10.1109/ectc51687.2025.00055 | Good statistics (24.295 +/- 0.140 and 23.533 +/- 0.169 C mm2/W, 10 specimens each), but layer thickness and copper pattern undisclosed |
| Ren 2023, transient heating | 10.1109/iedm45741.2023.10413759 | Heater contact, base plate and film coefficient unknown |
| Zhang Z. 2025, carbon nanotube vias | 10.1109/iedm50572.2025.11353487 | Heater power, contact and nanotube k unknown |
| Leech 2026, laser-assisted bonding transient | 10.1109/ectc51846.2026.00034 | About 250 C between pyrometer and thermocouple across a silicon wafer is not a conduction result; sensor contact dominates |
| Lee S.Y. 2023, HBM molded underfill | 10.1109/ectc51909.2023.00151 | Only a 14 C relative change; power and bump counts undisclosed |
| Kim K. 2023, hybrid-bonded HBM | 10.1109/ectc51909.2023.00179 | Relative resistance only, probably simulated |
| Lin P.-Y. 2025, interface material | 10.1109/ectc51687.2025.00187 | Bond line and coverage measured, no thermal measurement |
| Ahmed 2026, co-packaged optics | 10.1109/ectc51846.2026.00176 | Stack undisclosed |
| Rip 2024, thermocompression bonding | 10.1109/ectc51529.2024.00311 | Bond-head geometry missing |
| Choi 2024, laser-assisted bonding | 10.1109/ectc51529.2024.00153 | Absorptance and beam data missing |
| Jiang 2026, board-level reliability chamber | 10.1109/ectc51846.2026.00274 | Chamber lag only; no thermal mass data |
| Victor 2026; Li 2026; Misawa 2024 | 10.1109/ectc51846.2026.00065; 10.1109/ectc51846.2026.00117; 10.1109/estc60143.2024.10712002 | Simulated or computed temperatures only |
| Victor 2023 | 10.1109/ectc51909.2023.00302 | Simulated temperatures only |
| Yang 2026 (two papers); Lau 2023 | 10.1109/ectc51846.2026.00243; 10.1109/ectc51846.2026.00115; 10.1109/eptc59621.2023.10457612 | Process or fabrication only |

## Topics with no usable paper

- Transient thermal impedance or structure functions.
- Jet impingement with measured data and geometry.
- ASTM D5470 with a disclosed specimen stack.
- Absolute resistance of hybrid-bond against microbump layers.
- Absolute temperatures in an HBM stack.
- Lidded against lidless with disclosed geometry.

## Requests (not held)

- Supplement of 10.1109/tcpmt.2025.3533388 (Tables I and III), and the board copper layout.
- References 6 and 15 of 10.1109/ectc51846.2026.00336 (stack thickness and thin-film conductivities).
- Pillar pitch and coolant gap for 10.1109/ectc51529.2024.00164.
- Layer thicknesses for 10.1109/ectc51687.2025.00055.

## Leads for other scouts

- Electrical: Zhao P. 2026 (via resistance and capacitance); Zhang Z. 2025 (via capacitance, about 0.5 pF).
- RF: Gupta 2025 (coplanar line and through-glass via S-parameters to 40 GHz).
- Warpage and stress: Zhao X. 2023 (bonding stress).
