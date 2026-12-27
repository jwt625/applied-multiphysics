# Extraction group M2: devices, packaging heat, superconducting lines, coils

2026-12-26, 13:15 to 13:33 PST. 12 papers read as listed in each record; 14 records (13 cases, 1 data record with two CSV files). No solver was run. "Now" means the features exist by reading the code. Hand estimates are in each record.

| Paper | Block | Record | Grade | Readiness | Main missing input |
|---|---|---|---|---|---|
| Goppl 2008 | B | goppl2008-cpw-resonator-frequency | B | now | permittivities at 20 mK (small effect) |
| Goppl 2008 | B | goppl2008-finger-capacitor-q | B | now | ground distance at the fingers (photographed for 4 pairs and 1 pair, inferred for the rest) |
| Kukkadapu 2026 | B | kukkadapu2026-lvdt-nonlinearity | B | now | turns ratio (absolute response only) |
| Kukkadapu 2026 | B | kukkadapu2026-voicecoil-force | B | now, with magnet and force handled outside the solver | turns per coil (absolute force only) |
| Karimelahi 2017 | A | karimelahi2017-ring-contact-rc | B | gap: small-signal admittance (resistance); capacitance alone chunk4 | lateral spread of the contact implant |
| Fretwurst 2017 (S3-06) | A | fretwurst2017-mosfet-body-effect | B | gap: gate contact on oxide | none large; oxide charge cancels in the shift |
| Mallik 2010 (S3-10) | A | mallik2010-encapsulated-wire-pulse | B | gap: two-way electro-thermal transient with sigma(T) | thermal properties of the mould compound |
| Shoemaker 2023 | A | shoemaker2023-gan-tlm-self-heating | C | now | thermal contact between die and stage |
| Lundh 2019 (S3-17) | A | lundh2019-gan-pulse-heating | C | now | width of the heat source, transition layer, mounting |
| Savidis 2015 | A | savidis2014-3d-thermal-coupling | C | now | board, air path, dielectric thicknesses |
| Tarter 2012 | A | tarter2012-stacked-test-chip | C | now | convection coefficients, board and substrate k |
| Sattari 2023 | A | sattari2022-sintered-dieattach | C | now | copper plate thickness, sintered joint thickness |
| Cappelluti 2006 | A | cappelluti2005-pin-diode | C | gap: transient carriers, traps, circuit | lifetime without platinum, doping profiles, circuit |
| Stavitski 2008 | A | stavitski2008-silicide-contact | data, usable | gap: contact resistance condition | measurement temperature |

Count of the record files after the corrections of 2026-12-26: 14 records; grade B 7, C 6, data 1; readiness now 9, gap 5. Each changed record ends with a dated line under `changes`.

Minutes: about 17 in total, about 1.4 per paper. The papers were read in parallel, so no per-paper times exist.

## Does a formula already pass?

| Record | Formula | Result |
|---|---|---|
| goppl2008-cpw-resonator-frequency | conformal partial capacitance | fails: 7 % low against a 3 % tolerance. Solver test |
| goppl2008-finger-capacitor-q | interdigital capacitor | fails: factor 2.6 bracket. Solver test |
| kukkadapu2026, both | sum over current loops | passes. Input test, although the first needs 0.1 % field accuracy |
| karimelahi2017 | sheet resistances, parallel-plate junction | passes 25 % for the single values (capacitance at -22 %), fails for the rise from 350 to 800 nm (+37 %) |
| fretwurst2017 | body-effect formula | passes 15 % narrowly (11 to 14 % low). Input test |
| mallik2010 | adiabatic wire; wire with mould conduction | first fails after 40 us for gold, second (small numerical model) passes |
| shoemaker2023 | half space plus film | passes 10 %, while the mounting is unknown |
| tarter2012, chip difference | thickness over k | passes; nothing else is tested |

## Engine additions

1. Two-way electro-thermal transient with sigma(T), k(T), cp(T) and a time-dependent voltage: Mallik. k(T) alone also improves Shoemaker, Savidis and Lundh, which stay C for missing inputs.
2. The planned drift-diffusion solver: Karimelahi, and Fretwurst if a gate contact on oxide is added to its interface.
3. Permanent-magnet domain and force output: removes the outside steps for Kukkadapu.
4. Contact resistance conditions, thermal and electrical: convenience for the stacks here; needed to use the Stavitski data.
5. Transient carriers with traps and a circuit: only Cappelluti, and that paper also lacks inputs.

For five of the six C records the missing input, not the engine, is the limit; Cappelluti lacks both.

## Conflicts found in the papers

- Goppl: inductance and capacitance per length do not match the printed line dimensions by 4 to 5 %.
- Kukkadapu: absolute force from the printed dimensions is 22 to 42 % above both measurement and the authors' simulation; the cause is not known.
- Stavitski: text and Fig. 3(a) give different dopings for one PtSi value; the row now uses the figure (1.5e26 m^-3).
- Tarter: 69.1 and 69.71 K/W for the same quantity; powers of 0.89 to 1.12 W are implied.
- Sattari: the order of the two temperature changes "with and without" grease (48.38 and 28.12 K, p.9) looks swapped. Not used.
- Mallik: 89 A in Table 1 and 86.4 A in the caption of Fig. 3 for the same gold wire.

## Further experiments, not extracted

- Goppl: transmission spectra and quality factor against temperature. Kukkadapu: absolute response, once turns are known.
- Karimelahi: optical linewidths, modulation bandwidth. Mallik: pulse trains, aluminium wire. Savidis: eight more heater conditions, fan cooling.
- Lundh: normalised response of a second GaN transistor and an AlGaN-channel one at 1.6 W/mm (Fig. 9). Sattari: structure functions. Cappelluti: merged Schottky diode.

## Not checked

- Supplements, companion papers and cited sources (for example the source of the Goppl permittivities).
- Licences beyond the copies and the download list. No text-and-data-mining statement was looked up.
- Figure values were read once, by eye. Pages not named as images in a record were read as text only, among them Sattari Figs. 16 to 18, Savidis Fig. 7 and Fretwurst Fig. 2.
- Material values marked as assumed in the estimates (mould compound, GaN heat capacity, magnet conductivity, metals up to melting) come from general knowledge and need sources before any run.
- Whether the planned eddy-current solver covers the axisymmetric magnet of Kukkadapu.
