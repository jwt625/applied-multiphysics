# P3 screening: resonators, wave mixing, wave mechanics

Date: 2026-12-26. Page numbers in records are PDF pages.

## Funnel

| Step | Count |
|---|---|
| photonics-atlas components / metric rows | 14117 / 93897 |
| Components in the topic classes | 2333, from 1010 papers |
| Papers with 2 or more geometry values and a measured non-geometry metric | 652 |
| Text files searched in the three atlases | 4233 |
| Second pass: ranked by script for measured-against-simulated statements | 634 of the 652 |
| Skimmed for dimensions and conditions | about 85 |
| Read (main text; key figures as page images where used) | 21, plus 10 read in part |
| Accepted | 15 (13 grade B, 2 grade C, no grade A) |

Class counts (components): resonator.ring 1090, photonic_crystal 261, disk 141, coupled_rings 55, bragg 52, other 37; frequency_converter.shg 138, other 125, sfg_dfg 26; laser.comb 236; amplifier.parametric 49; nonreciprocal.isolator 89, circulator 26, other 8.

Text hits (papers over the keyword threshold): optomechanics 66, Brillouin 38, acousto-optic or surface acoustic wave 27, piezoelectric 47, bistability 46, magneto-optic 42. Useful acoustic and optomechanical papers were all in the photonics atlas.

Checks: cases CP-08 (Chan 2012) and CP-42 (Eichenfield 2009) already exist, so optomechanical crystals were not proposed again. Engine readiness was read from module headers, coupling code and sims. No simulation was run, so "now" means that the needed terms exist in code.

## Accepted

| Record | Grade | Reason |
|---|---|---|
| tian2020-hbar-sin-photonics | B | Full layer table, about 230 measured modes; thicknesses may have been adjusted |
| laer2015-si-nanowire-brillouin | B | Frequency, Q and coupling measured on one small cross-section |
| liu2026m-sic-microdisk-breathing-mode | B | Three radii, elastic inputs given |
| riemensberger2012-sin-ring-dispersion | B | Dispersion for four radii, two modes, with and without coating; index curves not tabulated |
| luo2018-ln-shg-phase-matching | B | Phase matching from 19 to 90 C; slope is the gate |
| jiang2020-ln-nanobender | B | Complete beam section; displacement inferred from gap closure |
| pruessner2016-mems-index-tuning | B | Index against gap; mechanical half lacks net film stress |
| xu2008a-si-ring-1p5um | B | Measured mode spacing; radiation Q is simulated only |
| kittlaus2020-aln-soi-saw-transducer | B | Fifteen acoustic frequencies over six pitches on a fully dimensioned stack; AlN constants from literature |
| koyaz2026-ln-backward-phase-matching | B | Unfitted phase-matching wavelength over 14 widths; index formula is the main unknown |
| ye2019-sin-ring-dispersion-sections | B | Two sections with opposite dispersion sign and stated error; overlaps riemensberger2012 in physics |
| soltani2007-si-microdisk-mode-families | B | Mode spacings of radial families; labels came from the authors' simulation |
| kervazo2025-alumina-ring-460nm | B | Complete geometry and index table; material slope not given |
| pintus2017-ceyig-ring-electromagnet | C | Four physics, but the reported coil field is about 0.42 of a hand estimate |
| jin2018-pzt-tuned-sin-ring | C | Film constant and undercut uncertain |

## Read and not accepted

| Paper | DOI | Reason |
|---|---|---|
| kittlaus2016 | 10.1038/nphoton.2016.112 | Good companion to laer2015: silicon membrane 160 nm x 3 um with 80 nm x 1 um ridge, 4.35 GHz measured, 4.41 simulated. Crystal direction not found; bulk <100> and <110> velocities differ by 8 % |
| bi2011 | 10.1038/nphoton.2011.270 | Shift 18.2 +/- 0.7 pm measured at 1542 nm; garnet window length is in a supplement not held |
| wang2018 (Optica) | 10.1364/optica.5.001438 | Two poled lithium niobate guides, 4.1 um period: about 1511 nm at 1440 nm width and about 1622 nm at 1380 nm width; etch depth not found |
| tien2011a | 10.1364/oe.19.011740 | Garnet-bonded ring under a cylinder magnet, 0.1 nm maximum shift; magnet strength not given |
| du2018 | 10.1021/acsphotonics.8b01257 | 44 +/- 4 pm shift; layer thicknesses are in a supplement not held |
| chauhan2021 (partly read) | 10.1038/s41467-021-24926-8 | Brillouin shift 25.11 GHz at 674 nm in a 20 nm nitride core; set almost entirely by oxide sound speed |
| wang2013 | 10.1364/oe.21.019029 | Slot Bragg bandwidths measured, but lithography rounding reduces corrugation by an unknown amount |
| gyger2020 | 10.1103/physrevlett.124.013902 | Photoelastic constant fitted to the gain; nitride stiffness sets the frequency |
| takahashi2007 (partly read) | 10.1364/oe.15.017206 | Q limited by disorder; needs 3D open optical eigenmodes |
| ye2024 (partly read) | 10.1364/cleo_si.2024.stu4p.3 | Surface-wave Brillouin peaks at 8.34, 8.06 and 7.88 GHz for 0, 20 and 40 degrees; film 400 nm, etch 200 nm. Travelling phonon at the optical wavevector is not supported in 2D; waveguide width not confirmed |
| pernice2012a (partly read) | 10.1364/oe.20.012261 | AlN ring spacing 1.9 nm at 1550 nm and 1.1 nm at 770 nm; two-digit values |
| donzella2015 (partly read) | 10.1364/oe.23.004791 | Segmented-core rings, spacing 4.92 and 4.96 nm; needs 3D periodic optical modes |
| shao2016 (partly read) | 10.1364/oe.24.001865 | 49-layer mirror cavity; layer thicknesses not tabulated |
| liu2019f (partly read) | see atlas reference | Transducer period of the measured device unclear |
| carpenter2020 | see atlas reference | Nonlinear coefficient, losses and coupling fitted |
| barclay2005 (partly read) | see atlas reference | Thermal resistance and lifetimes fitted to the bistability curves |
| xin2024 (partly read) | see atlas reference | Phase-matching offset calibrated out |
| cai2019 (partly read) | see atlas reference | Loss mixes roughness and substrate leakage |
| poot2014 (partly read) | see atlas reference | Film stress only estimated |

## Skimmed only, not chosen

These were judged from dimension sentences and abstracts, not from a full reading; some may deserve a second look.

- krause2012, winger2011: stress or key dimensions not found.
- jiang2019a: optomechanical crystal, too close to CP-08 and CP-42.
- shao2019: acoustic device; stack or crystal details incomplete in the text skimmed.
- koyaz2024, jaramillo2023, theurer2020, wu2018, cheng2022, shi2013, reniers2019, furst2010, borselli2006: circuit fits, missing sections or no solver-level target.
- hosseini2015, wang2022d: stress-optic tuning, same limits as jin2018.
- yan2020, zhang2019c, shoji2012, tien2011a, ghosh2012a: magneto-optic, less complete than pintus2017.
- seidler2013, deotare2009, kuramochi2010, asano2017, tabatabavakili2017: photonic-crystal cavities, 3D, hole-size error dominates.
- wang2017a, luo2019a, pernice2012b, bruch2018, furst2010, nikolai2025, umeki2010, yu2005, guarino2007: harmonic generation or electro-optic rings; luo2018 had the clearest temperature data.
- borselli2005, rokhsari2004, lee2012, li2012c, boeck2010, herr2014a, abdulla2011, stanfield2019, kenning2025, poulsen2025: roughness-limited Q, fitted loss, or incomplete inputs.
- kono2007, kharel2016: theory or simulation only.

## No usable paper found

- Thermal bistability with independently known absorption and thermal resistance.
- Photonic-crystal band edge or cavity wavelength with measured hole size good enough for a tight gate.
- Forward quasi-phase matching with a complete section and no fitted offset (backward matching is covered by koyaz2026).
- Radiation-limited Q against radius as a measurement; only simulated values were found.

## Next-best reserves (not graded A or B today)

1. kittlaus2016: B once the waveguide direction on the wafer is confirmed.
2. bi2011: B once the garnet window length is known; needs the magneto-optic term.
3. wang2018 (Optica): B once the etch depth is known.
4. du2018: B once the layer thicknesses are known; needs the magneto-optic term.
5. ye2024: needs travelling-wave elastic modes; waveguide width to confirm.
6. pernice2012a: possible B with a loose tolerance.

Already in the pool from other scouts: hosseini2015 (K4, P4), stanfield2019 (P4), pruessner2016 (P4 as well as here).

## Requests

- bi2011 supplement (10.1038/nphoton.2011.270): garnet window length. Would lift it to B.
- pintus2017, its ref. 25: earlier electromagnet design. Would settle the field discrepancy.
- riemensberger2012: authors' ellipsometry curves for nitride and HfO2.
- kittlaus2016: waveguide direction on the wafer.

## Leads for other scouts

- P4 (thermo-optic): lee2007; the red-shift half of pintus2017.
- P5 (electro-optic): guarino2007.
- pruessner2016 is also in P4; both records kept for the coordinator to merge.
- Engine backlog drawn from these records, by number of cases served: photoelastic plus boundary perturbation of a 2D guided mode (laer2015, jin2018, kittlaus2020a, kittlaus2016); elastic absorbing layer (laer2015, liu2026m); frequency-domain piezoelectric response (tian2020, kittlaus2020a); magneto-optic perturbation (pintus2017, bi2011); electrostatic force with pre-stress (pruessner2016).
