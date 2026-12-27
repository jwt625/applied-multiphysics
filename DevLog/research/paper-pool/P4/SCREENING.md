# P4 screening: thermal, mechanical and phase-change tuning of photonics

Date: 2026-12-26. Sources: photonics-atlas component and metric tables, local paper text and PDFs. No simulations were run. Sensitivities and sanity checks in the records are hand estimates.

## Funnel

| Step | Count |
|---|---|
| Component rows / metric rows screened by script | 14,117 / about 93,900 |
| Papers with a topic class or a thermal or mechanical tuning metric | 916 |
| of these, with a measured or figure-extracted topic metric | 591 |
| Papers in the phase-shifter and MEMS-switch classes | 326 |
| of these, measured / measured with at least 3 geometry values | 240 / 153 |
| Text checked by keyword | about 60 |
| Shortlist | 37 |
| Main text read (some only skimmed: Kita and the three laser papers) | 31 |
| Key figure pages viewed as images | 15 papers |
| Accepted | 11 (A 1, B 9, C 1) |

## Accepted

| Paper | Why |
|---|---|
| Seo 2025 | Complete inputs; cut versus full slab; power, crosstalk and time from six devices |
| Jacques 2019 | Metal and doped-silicon heaters on one process; crosstalk 5 to 135 um |
| Sysak 2011 | Laser thermal impedance with a tabulated stack; grade C because total silicon thickness is missing |
| (held privately) | Silicide heater in the slab; width sweep on two samples |
| Yong 2021 | Suspended 3D bridge with flat twin; four wavelengths; five dies |
| Zhu 2019 | High-conductivity block and trench, two-by-two |
| Raghunathan 2010 | Athermal waveguide; sign change of the shift |
| Pruessner 2016 | Moving bridge, index against gap; pull-in as second stage |
| Stanfield 2019 | Piezoelectric disk and ring; full layer table; mechanical frequency can run now |
| Hosseini 2015 | Stress-optic shifter; actuator coefficient measured separately |
| Rios 2022 | Sb2Se3 phase per length in two rings |

## Shortlisted, not accepted

| Paper (DOI) | Reason |
|---|---|
| Atabaki 2010 (10.1364/OE.18.018312) | Paper is inconsistent: about 34 GHz/mW in Fig. 5a, but Fig. 4a reads about 0.9 nm/mW (110 GHz/mW); cladding k and cp are fitted to the time response |
| Djordjevic 2013 (10.1364/OE.21.013958) | First reserve. TiO2 thermo-optic coefficient measured separately; slopes for 5 widths; same physics as Raghunathan, and voids and etch depth uncertain |
| Guo 2024 (10.1109/JLT.2024.3510855) | Second reserve. Mid-infrared heater, 9 dies, 29.9 mW at 2.35 um; heater thickness, top oxide and k values not given |
| Limongi 2026 (10.1088/1361-6439/ae8c47) | Third reserve. Nitride heaters at 810 and 1550 nm, 12 devices each; trench distance not given, and it controls the answer |
| Nedeljkovic 2014, 3.8 um heater | Oxide thickness uneven, k missing |
| Teng 2009, Guha 2013 | Same physics as Raghunathan; Guha assumes the TiO2 coefficient |
| Sun 2010 (10.1364/OE.18.008406) | Undercut depth, strut size and platinum k unknown; Yong covers the physics |
| Kita 2021 | Skimmed only; heat-sink geometry incomplete |
| Abdulla 2011 (10.1364/OE.19.015864) | Best pull-in data (4 lengths, 3 cantilevers each); film modulus missing, and the authors suggest charge build-up because pull-in occurs where their model rules it out |
| Poot 2014 (10.1063/1.4864257) | Side-gap electrostatic shifter; metal stress and real gaps unknown, model 3 times the measured curvature |
| Ikeda 2010 | Phase set by path length; index is fitted from the data |
| Jin 2018 (10.1364/OE.26.003174) | PZT on nitride ring; undercut varies 75 to 200 um around the ring; Hosseini is cleaner |
| Wang 2022 (PZT on nitride ring) | Waveguide and actuator widths only in the supplement |
| Delaney 2021 | Laser-written Sb2Se3; switched area per pixel and rib width not in the main text; Rios is cleaner |
| Zheng 2020 (10.1002/adma.202001218) | GST on a PIN heater; optical constants and interface resistance only in the supplement |
| Loi 2019 (10.1109/JQE.2019.2958365) | Transfer-printed laser, 116 K/W measured; epitaxial layers and via geometry missing |
| Faugeron 2012, Xiang 2022, Lu 2024 (lasers) | Thermal resistance given, layer stack or submount not |

Shortlisted but not read beyond keywords: Masood 2014, Densmore 2009, Murray 2015, Parra 2020, Sattari 2019, Grottke 2020.

## No usable paper found

- Ferroelectric nonvolatile shifters: response set by domains or charge, no thermal or mechanical prediction.
- Phase-change kinetics (pulse to switched fraction): inputs sit in supplements.
- Integrated-laser self-heating with a complete stack: none; Sysak is the closest.
- Pull-in with a complete mechanical input set: none.
- MEMS switch fabrics: measured, but spring and stress data are not complete in what was read.

## Requests (not held)

- Sysak 2011 refs. 8 and 9 (device fabrication and epitaxial structure): total silicon thickness, substrate thickness.
- Supplement of 10.1186/s43074-022-00070-4: heater doping geometry and thermal model.
- Supplement of 10.1002/adma.202001218: GST optical constants and interface resistance.
- Abdulla PhD thesis or the cited nitride film paper: film modulus.
- Yong ref. 4: nitride index at 445 to 561 nm.

## Engine gaps seen

- Electrostatic force on a solid with a moving gap, pull-in, film pre-stress.
- Stress-optic coupling from elastic to waveguide modes.
- Piezoelectric coupling in axisymmetric geometry; static deformation to optical resonance shift.
- Averaging a 3D temperature field into a 2D mode (chunk 4).

## Leads for other scouts

- P5: thin-film lithium niobate, lithium tantalate, BTO and GaAs electro-optic papers found under the ferroelectric class.
- P6: Dong 2010, Kim 2025, Hu 2026, Wang 2016 (heaters formed by junctions or carrier devices).
