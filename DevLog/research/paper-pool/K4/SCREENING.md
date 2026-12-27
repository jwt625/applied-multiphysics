# K4 screening: process physics, less common couplings, optical packaging

Written 2026-12-26. Every number quoted here is from the paper named; hand checks are closed-form, no simulation was run.

## Funnel
- Texts keyword-screened: 4280 (packaging 311, photonics 3736, electro-optic 233).
- Packaging papers with three or more keyword hits per theme: moisture 1, cure 2, underfill or mould flow 14, bond wave 6, thermocompression or laser bonding 24, reflow or self-alignment 14, copper diffusion, creep or grain growth 20, plating 84, thinning 33, migration or corrosion 15, viscoelastic 8, optical packaging 17.
- Records written: 24. Grade A 1, B 21, C 2. `hosseini2015` is also in P4, so this folder adds 21 unique A or B papers: 16 `now`, 5 `gap`.

## Accepted
| Record | Grade | Readiness | Physics |
|---|---|---|---|
| sadeghinia2012-epoxy-cure-shrinkage | A | gap | cure, shrinkage, relaxation |
| (held privately) | B | gap | forced convection, gas lens |
| motalab2012-sac305-anand-creep | B | gap | viscoplastic solder |
| griffith2012-locos-oxidation-waveguide | B | gap | oxidation, moving boundary |
| krause2012-stressed-tether-accelerometer | B | gap | prestressed eigenfrequency |
| hosseini2015-pzt-stress-optic | B | gap | piezo stress to index (duplicate of P4) |
| (held privately) | B | now | optical force |
| huang2019-thermorefractive-noise | B | now | thermal noise from heat impedance |
| kim2020-polymer-phase-shifter-transient | B | now | heat, frequency response |
| eaton2005-laser-writing-heat-accumulation | B | now | pulsed moving laser heating |
| mueller2019-pdms-cavity-shrinkage | B | now | cure shrinkage as eigenstrain |
| loi2018-transfer-printed-laser-thermal | B | now | laser die thermal resistance |
| guha2013-tio2-athermal-ring | B | now | thermo-optic modes |
| malik2014-germanium-midir-undercut-heater | B | now | 3D heat, suspended island |
| sun2025-sic-ring-heater | B | now | heat, conductive slab as fin |
| maeder2022-lnoi-platinum-heater | B | now | side heating of lithium niobate |
| densmore2009-folded-spiral-switch | B | now | shared heater, 59 waveguides |
| lin2022-spiral-and-straight-switch | B | now | shared heater, repeat with TE light |
| gao2023-heater-width-comparison | B | now | heater width sweep |
| atabaki2010-microheater-frequency-response | B | now | heater bandwidth |
| schall2016-graphene-heater-ring | B | now | graphene heater |
| dong2010-trenched-ring-heater | B | now | ring heater, trenches |
| lesueur2025-solder-self-alignment | C | gap | surface tension |
| yang2025-abf-moisture-uptake | C | gap | moisture diffusion |

Ten of the `now` records are thermo-optic heaters. They are separate papers with different stacks, but they add depth, not breadth.

Differences with other scouts, for the auditor to settle:
- P4 rejected Atabaki 2010 because static tuning in Fig. 4a and Fig. 5a disagree and cladding properties were fitted. The record here excludes static tuning and the fitted values and uses only times, bandwidth and heater temperature.
- P3 rejected Krause 2012 because the film stress was not found. It is stated in the paper's appendix (800 MPa).

## Rejected
Process:
- 10.1109/EPTC59621.2023.10457652, 10.1109/ICEPT59018.2023.10492317: die shift normalised to an undisclosed value.
- 10.1109/ECTC51846.2026.00356: die shift; chiplet size and film shrinkage missing (K2 rejected it too).
- 10.1109/ECTC.2015.7159568: self-alignment process window only.
- 10.1109/EPTC62800.2024.10909809, 10.1109/EPTC59621.2023.10457912, 10.1109/TCPMT.2025.3557232, 10.1109/ECTC51846.2026.00208, .00115: plating without bath, flow or additive kinetics.
- 10.1109/ECTC51906.2022.00038: electroless copper in a channel; flow and rates missing.
- 10.1109/ECTC51846.2026.00034, 10.1109/ECTC51529.2024.00153: laser-assisted bonding without spot size, wafer thickness or chuck contact.
- 10.1109/ECTC51846.2026.00365, 10.1109/TCPMT.2023.3312037, 10.1109/ECTC51846.2026.00012: underfill with relative times or no viscosity.
- 10.1109/ECTC51846.2026.00119: solder resist; measured 41 K improvement against about 8 K from the stated inputs.
- kihara1996: fibre dopant diffusion; flame temperature unknown and curve fitted to the same data.
- 10.1063/1.93615, schmidt1974, jackel1982: diffusivity fitted from the same depths.
- luo2011: oxidation temperature missing.

Optics, thermal and mechanics:
- abdulla2011: cantilever pull-in; a hand estimate gives about 25 V against 4.9 V measured for 60 um, and the paper does not resolve why.
- Foundry heaters without layer data: bahadori2017 (design-kit device), celo2016 (oxide thicknesses missing), masood2014 (heater height and spacing only in a micrograph; 38-45 us times unexplained), piyush2026 (generic foundry stack).
- zheng2020a, sattari2019: simulated only. corbett2017: review.
- bi2011: magnetic garnet ring; length of the garnet window is only in the supplement.
- xing2015a, pfeifle2012, notaros2022: liquid crystal anchoring or layer data missing.
- gu2007, yan2018: photonic crystal heaters; slow-light length and slab extent not closed.
- parra2020: buried oxide thickness not stated (time constant scales with its square); would be grade C.
- rokhsari2004, carmon2004: fitted thermal constants. gao2022: inverse extraction.
- janz2013, vos2007: binding kinetics missing. measor2009: no force or flow data. inoue1997: ray optics only.
- poulsen2025, nagai2018, papon2019, xie2016, wang2022d, jin2017: key dimensions missing or in a supplement.
- zheng2020, chen2022c, ros2022, snyder2013a: temperature only simulated. qi2026: no geometry.
- shao2019, jiang2019a: already screened by P3. 10.1109/ECTC51846.2026.00103: already in K2.

## Reserves, best first
1. alferness1982 (10.1109/JQE.1982.1071390): titanium diffusion, mode sizes against width. C now, B once diffusion and index data are held.
2. barazani2023 (10.1109/JLT.2023.3292341): thermal actuator stroke and pull-in. C; shuttle and spring sizes missing, needs k(T), large rotation and electrostatic force.
3. yang2024b, murray2015: more folded-heater switches, near duplicates of densmore2009.
4. parra2020: usable for drive power if the oxide thickness is obtained.
5. grottke2020: electrostatic slot phase shifter, three devices; arm sizes to be found.
6. bi2011: with its supplement; needs the same gyrotropic mode solver as pintus2017.
7. pruessner2007, wang2019f, han2015, govdeli2024: one or more dimensions missing.

## Topics with no usable paper
Bond-wave dynamics, vapour pressure, mechanics of wafer thinning, outgassing, corrosion and ion migration, mould flow with real numbers, fibre shift during cure, stress birefringence with a stated film stress.

## Leads for other scouts
- K1: marinins2022, umeta2025, matsuyama2026, sysak2007; loi2018 here may overlap.
- K2 or K3: 10.1016/j.mee.2003.09.012, 10.1016/j.microrel.2013.07.100.
- P3 and P4: pruessner2016 is recorded by both; the stated 100 MPa gives about 1.2 MHz against 2.3 measured, about 400 MPa would be needed.
- Materials atlas: Glassbrenner and Slack 1964 (10.1103/PhysRev.134.A1058), measured k(T) of silicon and germanium.

## Requests
- Korotky et al. 1982 (reference 13 of alferness1982, DOI not known) and Fukuma and Noda, Appl. Opt. 19, 591 (1980).
- Supplements of bi2011 (10.1038/nphoton.2011.270), wang2022d, papon2019, xie2016, wang2019f.
- lesueur2025: solder bridge size and pad count. yang2025: second film thickness and unit of the diffusivity.

## Unread, for a second pass
Named by a text ranking but not read beyond the abstract:
- Heaters: rosa2016, yang2015, chang2026a.
- Phase-change materials: zhang2017e, zheng2018, zhou2023d.
- Diffusion and gain: dagostino2015 (first pages read: loss, no diffusion profile seen), brinkmann1994, bruske2017.
- Magneto-optic: zhang2017, pintus2019. Liquid crystal: iseghem2022.
- Packaging optics: lin2023a, gradkowski2023, mu2026, henry1989, 10.1109/ECTC51846.2026.00389.
- Lasers and nonlinear heating: seki1996, sun2017c, lake2016, winger2011.
- Film stress: wu2020d, pfeiffer2018a, ma2026b.
- Other: camus2020, jung2021, kawachi1983, kenning2025, lee2012.

## Not done
- No engine run and no external check of assumed ranges marked "(assumed)".
- Licences are mostly unknown; check before redistributing any figure data.
