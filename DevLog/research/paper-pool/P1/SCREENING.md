# Scout P1: passive waveguides, bends, crossings, mode converters, polarisation

Date: 2026-12-26. Source: photonics atlas tables and local papers. No simulation was run. Hand estimates are marked in each record.

## Funnel

| Step | Count |
|---|---|
| Components in the four classes | 3285 (2794 fabricated, 491 design) |
| Papers behind them | 1331 |
| Papers with at least one measured or figure-read metric | 902 |
| Papers with three or more kinds of measured metric | 194 |
| Papers with local text and PDF | 1307 (24 without; not looked up on the NAS) |
| Titles, abstracts or excerpts read | about 120 |
| Papers read in depth | about 30 |
| Records written | 16: 14 of grade A or B, 2 of grade C |

Text screens over all local papers looked for measured group index, dispersion, birefringence, leakage, metal loss, bend loss, taper loss and roughness, and for papers that state agreement with a model.

## Accepted

| Record | Grade | Readiness | Reason |
|---|---|---|---|
| bauters2013-thin-sin-birefringence-leakage | A | now | Measured birefringence at two nitride thicknesses, plus TM leakage |
| dulkeith2006-si-wire-group-index | A | now | Imaged cross-section, both polarisations, wide band |
| soldano1994-inp-metal-clad-splitter | A | now | Every layer and index stated; loss and phase |
| fujisawa2017-si-clothoid-bend | A | gap | Four bend shapes with chip statistics; needs 3D driven waves |
| zhu2011-al-si-plasmonic-slot | B | now | 12 aluminium points, imaged cross-sections |
| turner2006-si-dispersion-widths | B | now | Dispersion sign change against width |
| kitoh1995-silica-offset-bends | B | now | Weak guidance, radius and offset sweeps; overlap done outside the engine |
| kiyat2004-soi-rib-polarization-coupler | B | now | Birefringent supermodes; S-bend coupling integrated by hand |
| cai2019-ln-buried-oxide-leakage | B | now | Anisotropic substrate leakage against oxide thickness |
| boes2019-ln-lateral-leakage | B | now | TE to TM lateral leakage edge |
| hu2009-ln-wire-group-index | B | now | Z-cut lithium niobate, both polarisations; weak gate |
| li2014-flexible-glass-photonics | B | gap | Bending to strain to resonance; needs strain to mode coupling |
| sanchis2007-si-angled-crossing | B | gap | Five angles, three ports; needs 3D driven waves |
| kim2014-si-tilted-mmi-crossing | B | gap | Paper model is 2D; tilted ports next to absorbers not checked by a run |
| fukuda2008-offaxis-rotator | C | now | Overcladding not stated; taper rotation unknown |
| bellegarde2018-si-roughness-loss | C | gap | Loss floor unknown; needs a roughness scattering post-process |

Readiness was checked in the mode solver, coupling and 2D wave source files and in existing sims, not by running these cases.

## Next-best reserves

| Paper | DOI | Why not accepted yet |
|---|---|---|
| fukuda2006 | 10.1364/oe.14.012401 | Silicon wire polarisation splitter, fully sized; close to kiyat2004, and the TE cross port depends on 3 um bends (3D) |
| pruessner2024 | 10.1364/oe.519590 | Nitride rotator with length and spacer sweeps; maximum rotator width given only as a bound; 3D propagation |
| lomonte2021 | 10.1038/s41467-021-27205-8 | Measured metal absorption (about 5 dB/cm) and drive voltage (15.5 V, 1.7 mm); electrode height above the guide and oxide thickness missing, and loss is exponential in them |
| jean2019 | 10.1109/jstqe.2019.2933788 | Slow light: measured band-edge shift 2.63 and 2.55 nm per nm of period against 2.90 and 2.75 simulated; unexplained offset of tens of nm; needs 3D Bloch modes |
| xu2021b | 10.1364/oe.437868 | Width-dependent leakage null; rare-earth oxide index not found in the text; the paper simulation is COMSOL |
| vlasov2004 | 10.1364/opex.12.001622 | 0.086 dB at 1 um and 0.013 dB at 2 um radius; same cross-section as the existing bend case; useful as its measured comparator |
| veiga2026 | 10.1109/jlt.2026.3651821 | Nitride with measured roughness; pair with bellegarde2018 |
| huang2013 | 10.1364/oe.21.012790 | Copper slot polariser; copper optical constants unknown |
| dai2012c | 10.1364/oe.20.013425 | TM0 to TE1 conversion in ribs; good simulated index maps, measured part not read; 3D propagation |
| sun2008a | 10.1364/oe.16.011682 | Vertical taper loss mostly roughness and absorption |
| john2012 | 10.1109/lpt.2012.2189762 | Birefringence attributed to film stress; stress not given and index refitted |
| johnson2020 | 10.1364/oe.381304 | Crossing at 43 mdB; needs 3D, read only in part |

## Rejected after reading

- holmes2005 (10.1109/lpt.2005.859987): etched-trench rotator; trench shape not sized and a length offset is fitted.
- elshaari2016 (10.1109/jphot.2016.2561622): the coefficients are fitted to the same data.
- sinobad2018 (Optica 5(4), 360, 2018): dispersion is calculated only.
- Screened from abstracts only and set aside: bauters2011, xia2006a, morichetti2007, dumon2004, sparacin2005, cardenas2009, cheng2012, adar1994, song2016a, song2020, samusenko2016, sacher2017, sacher2018, chee2012, hoessbacher2014, ma2018, yan2017, debnath2017, melloni2010, zhang2009, guan2014.

## Already covered by other scouts

luo2018 and riemensberger2012 (P3), raghunathan2010 and hosseini2015 (P4). A P1 draft for luo2018 was removed for this reason. hosseini2015 is recorded by both K4 and P4: count it once.

## Leads for other scouts

- P2: dhoore2016, seok2016, chee2012, antelius2011 (couplers and splitters).
- P3: jin2018, siddharth2024, huang2015a (resonator dispersion).
- P4: shim2026 (10.1021/acsphotonics.6c00117), nedeljkovic2014, chu2005.
- P5: lomonte2021 drive voltage, valdez2022.
- K4: soganc2013 (10.1364/oe.21.016075), mojumder2026.

## No usable paper found

- Polymer waveguides with both a stated cross-section and a measured passive target.
- Stress-induced birefringence with measured film stress.
- Splitter-rotators whose measured spectrum can be predicted without 3D propagation.
- Slow light without 3D Bloch modes.
- Absolute propagation loss: roughness data exist, but the loss floor is not separated.

## Requests

- No missing PDF blocks a record. Wanted from authors or companion papers: overcladding of fukuda2008, electrode height of lomonte2021, film stress for john2012.
