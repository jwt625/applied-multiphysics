# Scout K2 screening: package mechanics

Date: 2026-12-26. Source: advanced-packaging-atlas papers and talks, read locally. No simulation was run; hand estimates only.

## Funnel

| Step | Count |
|---|---|
| Papers in the atlas | 300 (7606 metric rows) |
| Papers with a metric in warpage, mechanical, adhesion or reliability | 196 (warpage 913, reliability 787, mechanical 459, adhesion 111 rows) |
| Text keyword screen | about 312 reference folders and 58 talk decks |
| Skimmed (text snippets) | about 100 |
| Read in substance | about 28, page images viewed for about 17 |
| Accepted | 10 (B 5, C 5, A 0) |

The raised aim of 10 to 15 grade A or B records is not met: 5 qualify. A second pass over about 55 more papers and talks added one. Most publish warpage without the stack, the polymer data or the units.

No grade A: no paper prints every polymer property together with a stress-free temperature.

## Accepted

| Record | DOI | Grade | Why |
|---|---|---|---|
| godbole2026-glass-core-sequential-rdl-warpage | 10.1109/ECTC51846.2026.00103 | B | Five measured build-up steps, full material table |
| lee2026-glass-package-diagonal-warpage | 10.1109/TCPMT.2025.3614186 | B | Measured diagonal warpage, full material table, bond line missing |
| noma2024-fcbga-core-stiffener-matrix | 10.1109/ECTC51529.2024.00265 | B | Four cores, five stiffeners, two temperatures |
| (held privately) | N/A | B | Held privately: source marked restricted |
| (held privately) | N/A | B | Held privately until the journal paper is read |
| haneda2024-tsv-proximity-piezoresistance | 10.1109/ECTC51529.2024.00218 | C | Stress to resistance; stress-free temperature and doping missing |
| saito2024-molded-wafer-process-warpage | 10.1109/ECTC51529.2024.00322 | C | Three layouts by seven steps; mold relaxation data missing |
| okazaki2025-abf-package-warpage-temperature | 10.1109/ECTC51687.2025.00148 | C | Warpage curve 50 to 250 C; core laminate data missing |
| zou2026-deep-tsv-copper-protrusion | 10.1109/TCPMT.2026.3708099 | C | Blind and through copper pumping; copper yield data missing |
| lyu2025-tsv-aspect-ratio-raman | 10.1109/ECTC51687.2025.00071 | C | Raman stress at three depths; stress-free temperature missing |

## Already modelled in the packaging atlas (its validation/RESULTS.md); not proposed again

| DOI | State there |
|---|---|
| 10.1109/ECTC51909.2023.00091 | Lid and supercarrier warpage: 25 C missed (251 against 64 um), hot coplanarity passed; substrate CTE undisclosed |
| 10.1109/ECTC.2011.5898527 | TSV interposer: no-lid paper model reproduced (+1.8 %, plausibility only), lid case missed |
| 10.1109/ECTC51909.2023.00155 | 100 mm 2.5D package: wrong sign; cure shrinkage not modelled |
| 10.1109/ECTC51529.2024.00155 | 120 mm module, existing case SM-42: steel ring missed, copper ring trend passed |
| 10.1109/ECTC51687.2025.00178 | Glass core with vias: bare case untestable (undisclosed asymmetry), sign passed with chips |
| 10.4071/2380-4505-2020.1.000042 | Fan-out panel: untestable (carrier, large deflection) |
| 10.1109/ECTC51909.2023.00135 | Silicon-interposer package: indeterminate; substrate CTE needs calibration |

## Rejected after reading or skimming

| DOI | Reason |
|---|---|
| 10.1109/ECTC51529.2024.00321 | 515 x 510 mm molded panel on three glasses. Bow grows from 1.4 to 7.1 mm in post-mold cure and has the wrong sign for the high-CTE glass in an elastic laminate, so cure shrinkage or relaxation decides it. Lead for K4 |
| 10.1109/ECTC51909.2023.00178 | Copper pad expansion against pad volume: pad diameter and depth per point, dielectric and temperature range missing |
| 10.1109/TCPMT.2026.3672227 | Four-die 102 mm package with copper ring, warpage at each assembly step. Closest reserve: properties are only in the companion paper (request below) |
| 10.1109/ECTC51909.2023.00151 | Blanket mold on silicon: ranking opposite to elastic mismatch; units missing on the bars. Lead for K4 |
| 10.1109/ECTC51846.2026.00153 | Mold on soda glass panels, drift over days: glass thickness and mold modulus missing. Lead for K4 |
| 10.23919/ICEP-IAAC64884.2025.11003038 | Glass against organic core: stack asymmetry undisclosed |
| 10.1109/ECTC51529.2024.00392 | Oxide and nitride on build-up film: warpage only called negligible |
| 10.1109/3DIC63395.2024.10830178 | Thick polymer on wafer: film modulus and CTE missing |
| 10.1109/ECTC51529.2024.00396 | Glass wafer bow by step: film thickness and stress missing |
| 10.1109/IEDM45625.2022.10019499 | Thick oxide warpage: film stress missing |
| 10.1109/ECTC51529.2024.00258, 10.1109/EPTC59621.2023.10457670, 10.1109/ECTC51906.2022.00053, 10.1109/ECTC51529.2024.00227, 10.1109/ECTC51846.2026.00096 | Film stress or stack missing |
| 10.1109/ECTC51529.2024.00076, 10.1109/ECTC51909.2023.00048 | Bond energy given, blade and crack-length data not |
| 10.1109/ECTC51909.2023.00190, 10.1109/ECTC51906.2022.00072, 10.1109/IEDM45741.2023.10413829 | Adhesion normalised or without raw load data |
| 10.1109/ECTC51846.2026.00156, 10.1109/ECTC51846.2026.00050 | Bending strength: test geometry missing |
| 10.1109/ECTC51846.2026.00424 | Die shear strength: a material property, not a prediction |
| 10.1109/ECTC51846.2026.00274 | Board-level shock and vibration: pass or fail only |
| 10.1109/ECTC51846.2026.00074 | Glass via liners: pass or fail only |
| 10.1109/TCPMT.2025.3538554 | Micromirror interposer: source of asymmetry not given |
| 10.1109/ECTC51687.2025.00049 | Solder self-alignment: belongs to K4, which holds it |
| 10.1109/EPTC59621.2023.10457909 | 600 mm panel: property ranges only |
| 10.4071/001c.129513 | Molded 200 mm wafers, warpage 1.1 to 1.7 mm: die size and pitch, die attach and expansion above Tg missing; one compound changes sign, which the authors link to moisture |
| 10.1109/ECTC51909.2023.00180, 10.1109/ECTC51529.2024.00051 | Bridge packages: relative simulated values |
| 10.1109/ICEPT59018.2023.10492317, 10.1109/EPTC59621.2023.10457652 | Die shift normalised |
| 10.1109/ESTC60143.2024.10712129, 10.1109/ECTC51906.2022.00108, 10.1109/ECTC51909.2023.00175, 10.1109/ECTC51687.2025.00027, 10.1109/ECTC32696.2021.00315, 10.4071/001c.147115, 10.1109/ECTC51909.2023.00235, 10.1109/ECTC51906.2022.00232, 10.1109/ECTC51687.2025.00026, 10.1109/ECTC32696.2021.00033 | Normalised results or coded materials |
| 10.1109/ECTC51846.2026.00012, 10.1109/ECTC51846.2026.00073, 10.1109/ECTC51906.2022.00142, 10.1109/ECTC51909.2023.00150 | Skimmed by table and keyword only; inputs looked insufficient |

### Second pass

| Source | Reason |
|---|---|
| 10.4071/001c.74775 | Two-chiplet bridge module, about -4 um at room temperature to +7 um at 260 C: mold properties and thickness missing |
| 10.1109/IEDM45741.2023.10413759 | Segmented polymer film stress: segment geometry missing, process changed at the same time |
| 10.1109/ECTC51906.2022.00179 | Wafer bow with 3 um oxide: film stress missing, so only a back-calculation |
| 10.1109/ECTC51909.2023.00307 | Thin chip with buried copper mesh, bow 77 um: mesh coverage missing |
| 10.1109/ECTC51529.2024.00021 | Heated AFM of copper pads: dimensions and axes undisclosed |
| 10.1109/ECTC51846.2026.00130 | Copper expansion after 400 C: conditions coded |
| 10.1109/ECTC51906.2022.00057 | Copper protrusion set by polishing, not by temperature |
| 10.1109/ECTC51909.2023.00240, 10.1109/ECTC51687.2025.00323, 10.1109/ECTC51846.2026.00024, 10.1109/ECTC51529.2024.00128, 10.1109/ECTC51846.2026.00183, 10.1109/ECTC51529.2024.00017, 10.1109/ECTC51687.2025.00060, 10.1109/ECTC51846.2026.00187 | Hybrid-bond process or metrology, no expansion against geometry |
| 10.1109/ECTC32862.2020.00185, 10.1109/ECTC51909.2023.00023, 10.1109/EPTC53413.2021.9663896, 10.1109/ECTC51846.2026.00356, 10.1109/ECTC51906.2022.00240 | Die shift or panel distortion set by mold flow, cure or process |
| 10.1109/ECTC51846.2026.00176, 10.1109/ECTC51909.2023.00154, 10.1109/ECTC51529.2024.00011, 10.1109/ECTC51529.2024.00207, 10.1109/ECTC51906.2022.00008, 10.1109/EPTC67330.2025.11392108, 10.1109/ECTC51909.2023.00266, 10.1109/ECTC51846.2026.00134, 10.4071/001c.147214, 10.1109/ECTC51906.2022.00140, 10.1109/TCPMT.2021.3111345, 10.1109/TCPMT.2026.3740312, 10.1109/ECTC51529.2024.00153, 10.1109/ECTC51909.2023.00274 | Material or stack data missing |
| Talk, Lau, solder joint reliability (IEEE REPP 2024) | Warpage of a substrate on an organic carrier from 30 to 260 C: carrier stack missing. Cycling lives need a creep-fatigue model |
| Talk, Martinez, drop-induced degradation (IEEE REPP 2025) | 1000 g drop with measured board strain (about +1500 to below -1000 microstrain): board size, thickness, supports and pulse width missing |
| Talk, Chivukula, silicon microchannels (IEEE REPP 2026) | Package warpage with and without channels: substrate and stiffener data missing |

## Reserves, best first

1. 10.1109/ECTC51529.2024.00218 (haneda2024, C): decay with distance does not depend on the missing amplitude.
2. 10.1109/ECTC51687.2025.00148 (okazaki2025, C): needs one laminate data sheet.
3. 10.1109/TCPMT.2026.3672227 (not recorded): needs the companion paper below.
4. 10.1109/ECTC51529.2024.00322 (saito2024, C), 10.1109/TCPMT.2026.3708099 (zou2026, C), 10.1109/ECTC51687.2025.00071 (lyu2025, C).
5. 10.4071/001c.129513, 10.4071/001c.74775, 10.1109/IEDM45741.2023.10413759 (rejected; authors could supply the inputs).

## Topics with no usable paper

- Raw blade-test or four-point-bend data (load, crack length, beam size): only reduced energies.
- Glass-core cracking: only simulated energy release rates (secondary target in the godbole2026 record).
- Modal, drop or vibration response: one drop talk has a measured strain trace but no board dimensions.
- X-ray stress around vias.
- Solder fatigue life with an absolute cycle axis: Lee has no failure by 2000 cycles, Noma a plot without cycle numbers.
- Lid against stiffener with disclosed materials.
- Hybrid-bond pad expansion as a function of pad size.

## Requests (not held locally)

- P. Wu et al., TCPMT 16(2) 319-329, 10.1109/TCPMT.2025.3602869: material data for the 102 mm four-die package. Would likely lift it to an accepted record.
- Data sheet for the MCL-E-795G core laminate: main input missing for okazaki2025.
- Relaxation data for the mold compound in saito2024 (authors).

## Leads for others

- K4 (cure shrinkage, viscoelasticity): 10.1109/ECTC51529.2024.00321, 10.1109/ECTC51909.2023.00151, 10.1109/ECTC51846.2026.00153.
- Materials work: 10.1016/J.MEE.2003.09.012 (microtensile copper), 10.1016/j.microrel.2013.07.100 and 10.1080/09540910010331428 (solder), 10.1016/j.ijadhadh.2011.10.007 (adhesive cure and relaxation), 10.1109/JMEMS.2009.2039697 (silicon elasticity), 10.1109/ECTC51846.2026.00074 (measured liner CTE and modulus), Table II of 10.1109/TCPMT.2025.3614186 (glass, build-up film, adhesives, board).

## Engine notes from the records

- One reference temperature per thermal-expansion coupling and one alpha per material. Every package here has two or more stress-free temperatures. An equivalent secant alpha per material works for one end state; a per-domain reference temperature would be cleaner.
- Missing and needed most often: layer activation, viscoelasticity, large deflection, copper plasticity, orthotropic laminates.
