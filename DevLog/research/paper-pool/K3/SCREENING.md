# K3 screening: package electrical physics

Source: the advanced packaging atlas and the papers held with it. Date: 2026-12-26.
Paper references below are DOI suffixes: `ectc`, `tcpmt`, `eptc`, `estc`, `iedm`, `3dic`, `vlsi...` and `tmtt` take the prefix `10.1109/`; `001c.` takes `10.4071/`.

## Funnel

| Step | Count |
|---|---|
| Metric rows in the atlas | 7,606 |
| Rows in electrical and power delivery | 1,295 (682 measured), from 141 papers |
| Papers after a wider keyword search | 150 (124 with measured rows) |
| Held papers ranked by electrical content of their text | 311 |
| Papers skimmed (sentences with electrical values, or figure pages) | about 120 |
| Papers read closely, with the relevant figures as images | about 25 |
| Records written | 15: 11 grade B, 4 grade C, no grade A |

Seven papers whose text layer is garbled or whose values are only in figures were checked as page images. None gave a B record.
The 59 conference slide decks held with the atlas were only counted for keywords; they are secondary sources.

## Accepted

| Record | Main target | Grade | Readiness | Model needed |
|---|---|---|---|---|
| ingerly2019-foveros-tsv-rc | TSV resistance and capacitance | B | now | axisymmetric |
| zhang2025-parylene-tsv-capacitance | TSV capacitance | B | now | axisymmetric |
| thomas2022-cryogenic-bond-link | bond link resistance vs temperature | B | now | 3D conduction |
| watanabe2025-tsv-cavity-suppression | cavity resonance with and without TSVs | B | now | 2D or 3D eigenmode |
| do2025-rdl-trace-self-heating | self-heating ratio of two trace shapes | B | now | 2D section |
| krupka2006-silicon-dielectric-resonator | HE111 frequency, energy fractions, Q | B | now | axisymmetric eigenmode |
| takano2024-glass-cpw-tgv-loss | coplanar line loss on glass | B | chunk4 | 2D section; via loss needs 3D driven EM |
| vijaykumar2022-vialess-glass-interconnect | transition insertion loss | B | gap | 3D driven EM |
| yu2022-ferrite-solenoid-glass | inductance and resistance | B | gap (DC resistance now) | 3D magnetics |
| yu2024-solenoid-balun-glass | balun band and loss | B | gap | 3D driven EM |
| chen2026-w-band-glass-patch | patch resonance near 90 GHz | B | gap | 3D driven EM with radiation |
| avula2025-dual-core-spiral | inductance | C | now | core lateral size missing |
| nishida2023-prepreg-stripline-loss | stripline loss | C | chunk4 | 2D section; line section missing |
| nair2026-differential-cpwg-loss | differential line loss to 65 GHz | C | chunk4 | 2D section; polyimide loss and pad loss missing |
| oh2025-stitch-chip-transition | transition S-parameters | C | gap | 3D driven EM |

### Roughness and trace shape
- Smooth sputter-seeded metal on glass (coplanar line, balun, patch): roughness is secondary. Estimated at up to 0.2 dB of 1.7 dB for the coplanar line.
- Lines on build-up film or prepreg: roughness is comparable to the claimed agreement. This is one reason the prepreg case is grade C.
- Fine lines at 65 GHz: a smooth-metal hand estimate falls 0.3-0.5 dB short of measurement on all three widths, so roughness, polyimide loss and pads cannot be separated. Hence grade C.
- Trace shape is the subject of the self-heating case, not a nuisance, because both section areas were measured.

## Reserves, in order (all would be grade C today)

| Paper | Measured | What is missing |
|---|---|---|
| ectc51687.2025.00060 | hybrid-bond chain 45 and 58 mohm/link, Kelvin 20 and 22 mohm | line width inside the link (2 or 4-6 um) |
| ectc51909.2023.00009 | TSV Kelvin 26.3 / 21 / 16.8 mohm at 11 / 12 / 13 um | pad stack and tap layout; 14-25 % above the bulk estimate |
| ectc51846.2026.00218 | bond links 0.29-1.1 ohm at 5-1 um pitch | line and barrier thickness |
| ectc51846.2026.00375 | embedded inductor 99 and 60 nH, 5.4 and 3.8 mohm | layer gap, core thickness; permeability was fitted |
| ectc51687.2025.00076 | capacitor loop 1.24 nH | finger layout |
| vlsitechnologyandcir46783.2024.10631441 | slit via about 5.3 ohm, buried rail about 27 ohm/um, link about 16 ohm (Mo, figure_read) | via width profile and Kelvin tap layout; tip width uncertain by about 2x |
| vlsitechnologyandcir46783.2024.10631478 | capacitor about 500 fF/um2, sheets 80 and 40 ohm/sq, 3 ns at 10 um via spacing | definition of the time constant and via layout; the 3 ns may be calculated |
| ectc51906.2022.00053 | chain of 77 pads and 700 TSVs about 3.7 ohm (figure_read), equal to the authors' calculation | wiring thickness, length and pad sheet resistance |
| iedm50572.2025.11353855 | 8-layer capacitor 125.9 nF/mm2 | nothing geometric, but it is a one-line formula with fitted permittivity |
| estc55720.2022.9939446 | 39 GHz patch array, 37.5-40.5 GHz, 8.8 dBi | patch dimensions, only in its reference (EuCAP 2022, "Compact Wideband Antenna-in-Package Based on PCB Technology for 39 GHz 5G mmWave Applications") |
| 001c.147214 | line heating from 130 to 180 / 230 C | copper thickness and heat path |

## Rejected

| Paper | Reason |
|---|---|
| tcpmt.2025.3533388 | line loss not monotonic with length; via and pad sizes only in the supplement |
| ectc51906.2022.00244 | contact extent only bracketed (16-45 ohm); film resistivities not given |
| 3dic63395.2024.10830178 | loss per length inconsistent |
| ectc51529.2024.00093 | gap, ground vias and via wall missing |
| ectc51846.2026.00336 | dimensions not tabulated |
| ectc51846.2026.00123, tcpmt.2026.3736233 | parasitics near the measurement floor; die internals missing |
| ectc51846.2026.00202 | dimensions and permeability missing |
| ectc51909.2023.00333 | no line geometry |
| ectc51909.2023.00316, ectc51909.2023.00274 | resistivity or contact resistance fitted to the target |
| ectc51846.2026.00062, iedm45741.2023.10413759 | specific contact resistance extracted from the chain; nothing left to predict |
| tcpmt.2025.3540665, tcpmt.2026.3650893 | dominated by contact resistance |
| ectc51846.2026.00209 | via resistance thousands of times above bulk; process defect |
| ectc51529.2024.00057 | measured about 5 times theory, or dimensions missing |
| ectc51846.2026.00130, ectc51529.2024.00334, iedm45741.2023.10413829, ectc51909.2023.00190, 001c.147203, 001c.74748, estc60143.2024.10712002 | dimensions missing |
| ectc51906.2022.00323, ectc51909.2023.00252, ectc.2016.201, ectc51846.2026.00035, ectc51909.2023.00302, ectc51906.2022.00332, ectc51846.2026.00199 | electrical results simulated only, or mostly |
| ectc51909.2023.00230 | the atlas already found it untestable |
| ectc51687.2025.00007 | electromigration at 50 mA and 300 C, line thickness missing |
| ectc51687.2025.00323, vlsitechnologyandcir46769.2022.9830182 | resistance or loss axes have no numbers |
| ectc51909.2023.00219 | 0.33 ohm per link, but section image has no scale |
| ectc51529.2024.00096 | via values set by etch residue, or given as an upper bound only |
| ectc51846.2026.00034 | 110-170 GHz transmission without line geometry |
| eptc59621.2023.10457670 | chain resistance without line dimensions |
| ectc51906.2022.00176 | normalised values only |
| 001c.147108, ectc51909.2023.00298 | no usable electrical data |
| ectc51529.2024.00218 | already recorded by scout K2 |
| ectc51846.2026.00389 | existing build-up-film microstrip loss case |
| eptc67330.2025.11392620 | bridge coplanar line at 56 GHz, already simulated in the atlas |

## Topics with no usable paper
- Fusing current: none.
- Electromigration lifetime against current density and temperature with full geometry: none.
- Crosstalk measured on a line set with stated geometry: none.
- Time-domain reflectometry: none measured with geometry.
- Power-delivery impedance: capacitor papers only, no complete network.
- Dielectric extraction: one paper (silicon resonator); none on package polymers.

## Leads for other scouts
- Thermal: iedm50572.2025.11353487 (annular TSV with transients).
- Moisture: itherm55376.2025.11235616.
- Photonics: ectc51846.2026.00110 (polymer waveguide crosstalk), ectc51529.2024.00227 (evanescent coupling loss vs offset), ectc51846.2026.00106 and ectc51529.2024.00023 (glass waveguide loss; not assessed).

## Requests
- Supplement of 10.1109/TCPMT.2025.3533388 (via and pad sizes).
- N. Watanabe et al., ECTC 2025, pp. 1363-1368 (DOI N/A in the citing paper).
- X. Sun et al., ECTC 2022, pp. 7-11 (DOI N/A in the citing paper).
- Datasheets at frequency: ABF GL-103 permittivity; polyimide and alkali-free glass permittivity and loss tangent.
- From authors: magnetic core lateral size (Avula), dimensioned line section (Nishida), pad de-embedding and polyimide loss (Nair Gourikutty).

## Not read closely
A second pass can start here. These held papers were ranked by a text search for electrical values, and the higher-ranked ones were skimmed; none was read closely by this scout. Ordered by electrical content, highest first; yield is expected to be low.

ectc51529.2024.00125, tcpmt.2025.3628798, ectc51687.2025.00141, ectc.2013.6575597, tcpmt.2026.3740312, ectc51687.2025.00052, ectc51846.2026.00110,
ectc51846.2026.00183, physrev.134.a1058, ectc51846.2026.00106, ectc51906.2022.00072, ectc32696.2021.00033, ectc51687.2025.00015, ectc51529.2024.00023,
ectc51906.2022.00179, ectc51846.2026.00119, ectc51909.2023.00174, 001c.74770, 2380-4505-2020.1.000042, ectc51529.2024.00229, ectc51687.2025.00226,
eptc59621.2023.10457612, ectc51687.2025.00047, ectc51846.2026.00187, ted.2025.3574287, ectc51846.2026.00019, ectc51529.2024.00051, ectc51846.2026.00024,
001c.94484, ectc51687.2025.00326, ectc51687.2025.00356, ectc51846.2026.00065, ectc51846.2026.00115, ectc51846.2026.00208, ectc51846.2026.00243,
ectc51909.2023.00108, eptc59621.2023.10457729, eptc67330.2025.11392276, eptc67330.2025.11392196, ectc51687.2025.00009, eptc67330.2025.11392593,
iwlpc52010.2020.9375855, ectc.2019.00095, ectc51909.2023.00235, eptc67330.2025.11392132, ectc.2019.00-29, ectc32862.2020.00185, ectc51529.2024.00076,
ectc51529.2024.00088, ectc51529.2024.00128, ectc51529.2024.00133, ectc51529.2024.00392, ectc51687.2025.00142, ectc51687.2025.00378, ectc51846.2026.00096,
ectc51846.2026.00194, ectc51846.2026.00198, ectc51846.2026.00204, ectc51846.2026.00416, ectc51906.2022.00038, ectc51906.2022.00140, ectc51906.2022.00180,
ectc51906.2022.00240, ectc51906.2022.00303, ectc51909.2023.00053, ectc51909.2023.00091, ectc51909.2023.00240, eptc53413.2021.9663896, eptc62800.2024.10909809,
estc60143.2024.10712070, icep-iaac64884.2025.11002988, tcpmt.2021.3123384, tcpmt.2024.3443855, tcpmt.2025.3557232, tcpmt.2025.3610036, tcpmt.2026.3672227,
001c.74577, ectc51529.2024.00227, ectc51529.2024.00311, ectc51846.2026.00051, ectc51909.2023.00150, itherm55368.2023.10177502, ectc.2011.5898527,
ectc51529.2024.00017, ectc51687.2025.00359, ectc51846.2026.00356, ectc51846.2026.00424, eptc62800.2024.10909935, ectc51846.2026.00346, ectc51909.2023.00268,
001c.129513, 001c.147288, ectc51687.2025.00063, ectc51846.2026.00050, ectc51906.2022.00008, ectc51909.2023.00324, icep61562.2024.10535612,
ectc51529.2024.00049, ectc51529.2024.00094, ectc51687.2025.00014, ectc51906.2022.00309, ectc51909.2023.00008, ectc51909.2023.00135, estc60143.2024.10712091,
estc60143.2024.10712129, 1.333965, ectc51687.2025.00012, eptc56328.2022.10013262, iedm45625.2022.10019499, ectc32696.2021.00166, ectc51846.2026.00176,
ectc51906.2022.00031, ectc51529.2024.00064, ectc51687.2025.00028, ectc51909.2023.00266, ectc51687.2025.00090, ectc51687.2025.00233, ectc51906.2022.00181,
ectc51909.2023.00153, isscc49663.2026.11409081, tcpmt.2025.3538554, 001c.129733, ectc51529.2024.00144, ectc51687.2025.00284, ectc51846.2026.00302,
ectc51906.2022.00057, ectc51909.2023.00307, icep58572.2023.10129695, ectc51529.2024.00153, ectc51846.2026.00134, icep55381.2022.9795565, 001c.74775,
ectc51529.2024.00170, ectc51846.2026.00227, ectc51906.2022.00232, icep-iaac64884.2025.11003038, ectc51529.2024.00164, ectc51529.2024.00321,
ectc51529.2024.00396, ectc51909.2023.00175, ectc51909.2023.00180, ectc51909.2023.00331, icep-iaac64884.2025.11002958, vlsitechnologyandcir65830.2026.11577543,
ectc51529.2024.00106, ectc51687.2025.00097, ectc51687.2025.00131, ectc51909.2023.00048, ectc51909.2023.00154, eptc59621.2023.10457918, ectc32696.2021.00125,
ectc51687.2025.00026, ectc51906.2022.00218, ectc51909.2023.00155, eptc62800.2024.10909836, estc60143.2024.10712019, j.mee.2003.09.012,
vlsitechnologyandcir65830.2026.11577374, ectc51687.2025.00178, ectc51906.2022.00106, ectc51906.2022.00136, ectc51909.2023.00023, eptc67330.2025.11392176,
ectc51687.2025.00027, ectc51687.2025.00187, eptc62800.2024.10909872, eptc67330.2025.11392108, iedm50572.2025.11353491, physrev.161.756, ectc51529.2024.00092,
ectc51529.2024.00258, ectc51846.2026.00008, ectc51846.2026.00140, eptc59621.2023.10457912, iwlpc52010.2020.9375887, ectc32696.2021.00174, ectc51687.2025.00061,
ectc51846.2026.00073, ectc51846.2026.00074, ectc51846.2026.00156, ectc51906.2022.00061, ectc51909.2023.00151, tcpmt.2021.3111345, ectc51529.2024.00155,
ectc51906.2022.00142, ectc51529.2024.00021, ectc51529.2024.00151, ectc51906.2022.00113, ectc51909.2023.00179, ectc32696.2021.00315, ectc51846.2026.00117,
icep-iaac64884.2025.11002987, ectc51687.2025.00051, ectc51687.2025.00095, ectc51687.2025.00158, ectc51846.2026.00012, ectc51906.2022.00108,
ectc51909.2023.00178, icep58572.2023.10129684, jmems.2009.2039697, tcpmt.2023.3312037, ectc51529.2024.00011, ectc51529.2024.00207, ectc51687.2025.00062,
ectc51906.2022.00135, 001c.147115, ectc51529.2024.00013, ectc51846.2026.00092, ectc51846.2026.00274, icep61562.2024.10535587, 001c.129764,
ectc51909.2023.00094, vlsitechnologyandcir65830.2026.11577576, 09540910010331428, ectc51529.2024.00087, ectc51687.2025.00048, ectc51687.2025.00055,
ectc51846.2026.00153, ectc51846.2026.00365, eptc59621.2023.10457652, eptc59621.2023.10457909, icept59018.2023.10492317, iedm19573.2019.8993659,
j.microrel.2013.07.100
